// Assistant guidé. Une proposition reste en mémoire jusqu'à l'action explicite « Garder ».
import { h, svg, ICONS, sheet, toast, seg } from '../ui.js';
import { state, update, saveToCarnet } from '../state.js';
import { transport } from '../audio.js';
import { playSong, stopSong, setFocus, refreshScore } from './engine.js';
import { mapProgression, getKey } from '../theory.js';
import { forEachPart } from '../parts.js';
import { findClip, METERS, meterOf, syncMeter } from './song.js';
import { analyzeSong, sourcePhrase, motifPlan, harmonyProposals, harmonyLinePlan, orchestrationPlan, alignPlan, starterPlan, rhythmPlan, rhythmPicks, suggestRhythmInst, VARIATIONS, HARMONIES, ORCHESTRATIONS, STARTERS, RHYTHM_FEELS } from './composition.js';
import { inst } from '../instruments.js';
import { pickInstrument, previewInstrument } from '../sons.js';

export function openComposer({clipId=null,trackId=null,onApplied=()=>{}}={}) {
  stopSong();setFocus(null);
  const base=JSON.parse(JSON.stringify(state.project.song)),baseKey=state.project.keyId,baseBpm=state.project.bpm;
  const source=sourcePhrase(base,clipId,trackId),report=analyzeSong(base,baseKey,clipId,trackId);
  let startMeter=base.meter||'4/4';
  let alive=true,plan=null,section='home',audition=0,playingSide=null;
  // instrument du rythme : choisi par l'utilisateur, proposé d'après l'instrument de la phrase
  let rhythmInst=suggestRhythmInst(base,source?.track.id),orchRhythm='auto';
  const cleanup=()=>{if(!alive)return;alive=false;audition++;stopSong();setFocus(null);syncMeter(state.project.song);refreshScore(state.project.song);document.removeEventListener('transport',syncPreview);};
  const syncPreview=()=>{document.querySelectorAll('.composer-audition').forEach(b=>{const on=transport.playing&&b.dataset.preview===playingSide;b.classList.toggle('playing',on);b.setAttribute('aria-pressed',String(on));});};
  document.addEventListener('transport',syncPreview);
  const closeSheet=sheet('Composer pas à pas',(body,close)=>{
    body.classList.add('composer-body');
    const btn=(name,fn,cls='')=>h('button',{class:'btn '+cls,onclick:fn},name);
    const card=(name,help,fn,icon=ICONS.wand)=>h('button',{class:'composer-choice',onclick:fn},svg(icon),h('div',{},h('b',{},name),h('span',{},help)));
    const choose=fn=>{stopSong();setFocus(null);try{plan=fn();section='preview';draw();}catch(e){toast(e.message||'Proposition impossible');}};
    async function preview(side) {
      const ticket=++audition;
      stopSong();setFocus(null);playingSide=side;
      const s=side==='original'?base:plan.song;
      const start=plan.start,end=Math.min(plan.end,start+64);
      const previewSong=JSON.parse(JSON.stringify(s));previewSong.loop={on:false,start,end};
      // S'assurer que la lecture d'essai finit à la limite de la phrase, puis restaure les bus.
      previewSong.tracks.forEach(t=>{t.clips=t.clips.filter(c=>c.start<end&&c.start+c.len>start).map(c=>({...c,len:Math.min(c.len,end-c.start)}));});
      previewSong.bars=Math.max(1,Math.ceil(end/meterOf(previewSong).beats-1e-9));
      const bpm=side==='original'?baseBpm:(plan.bpm||baseBpm);
      const button=body.querySelector('[data-preview="'+side+'"]');
      if(button)button.textContent='Chargement…';
      try {await playSong(previewSong,bpm,start,()=>{if(alive){refreshScore(state.project.song);draw();}});}
      catch(e){toast('Lecture impossible : '+(e.message||'audio'));}
      if(alive&&ticket===audition){if(button)button.textContent=side==='original'?'Écouter l’original':'Écouter la proposition';}
    }
    function apply() {
      if(!plan)return;
      stopSong();setFocus(null);
      if(plan.replaces&&base.tracks.some(t=>t.clips.some(c=>c.audio||c.notes.length)))saveToCarnet(state.project.name || 'Avant nouvelle idée');
      update(p=>{
        if(plan.keyId&&plan.keyId!==p.keyId){const from=getKey(p.keyId),to=getKey(plan.keyId);forEachPart(p,d=>{d.prog=mapProgression(d.prog||[],from,to);d.voicings=null;});p.keyId=plan.keyId;}
        p.song=plan.song;if(plan.bpm)p.bpm=plan.bpm;if(plan.replaces)p.name=plan.title;
      });
      const target=plan.sourceId||clipId||source?.clip.id;
      close();onApplied(target);toast('Proposition gardée. Annuler permet de revenir.', 'gold');
    }
    // pastilles d'instruments pour le rythme ; withAuto : « Selon le style » et « Aucun »
    function instChips(current,set,withAuto) {
      const wrap=h('div',{class:'composer-rhythm'});
      const chip=(v,label,extra='')=>h('button',{class:'snd-var'+(current===v?' on':'')+extra,onclick:()=>{set(v);const I=inst(v);if(I&&!I.missing)Promise.resolve().then(()=>previewInstrument(I)).catch(()=>{})}},label);
      if(withAuto)wrap.append(h('div',{class:'snd-vars compact'},chip('auto','Selon le style'),chip('none','Aucun rythme')));
      const picks=rhythmPicks(),all=picks.flatMap(g=>g.ids);
      picks.forEach(g=>wrap.append(h('div',{class:'composer-rgroup'},h('span',{class:'rg-lab'},g.group),h('div',{class:'snd-vars compact'},g.ids.map(id=>chip(id,inst(id).nom))))));
      const other=current&&!['auto','none'].includes(current)&&!all.includes(current)?inst(current):null;
      wrap.append(h('div',{class:'snd-vars compact'},other?chip(current,other.nom):null,
        h('button',{class:'snd-var ghost',onclick:()=>pickInstrument('Instrument du rythme',id=>{set(id);},{current:withAuto?null:current})},'Autre instrument…')));
      return wrap;
    }
    function draw() {
      if(!alive)return;
      body.innerHTML='';
      const panel=body.closest('.sheet');if(panel)panel.scrollTop=0;
      if(section!=='home')body.append(btn('← Choisir autre chose',()=>{stopSong();section='home';plan=null;draw();},'ghost small'));
      if(section==='home'){
        body.append(h('p',{class:'composer-intro'},'Commence par une idée, écoute-la, puis améliore-la. Tu gardes le contrôle à chaque étape.'),
          h('div',{class:'composer-steps'},h('span',{},'1 · Choisir'),h('span',{},'2 · Écouter'),h('span',{},'3 · Garder')));
        if(source)body.append(h('p',{class:'composer-source'},'Phrase choisie : ',h('b',{},source.clip.name||'Clip'),' · '+source.clip.notes.length+' notes'));
        else body.append(h('p',{class:'composer-source'},'Pour transformer une phrase existante, touche d’abord un clip avec des notes.'));
        const grid=h('div',{class:'composer-choices'});
        grid.append(card('Créer une première idée','Choisis une ambiance : le thème et l’accompagnement sont prêts à écouter.',()=>{section='start';draw();}),
          card('Développer ma phrase','Transforme ton motif, ajoute des voix ou un accompagnement.',()=>{section='develop';draw();}),
          card('Comprendre mon morceau','Repère les notes difficiles à jouer et l’équilibre de l’orchestre.',()=>{section='analyze';draw();},ICONS.book));
        body.append(grid);
      }else if(section==='start'){
        body.append(h('h4',{},'Quelle ambiance te donne envie ?'),h('p',{class:'sheet-text'},'Une idée de huit mesures, soit huit petites unités musicales. Le morceau actuel sera remplacé seulement si tu gardes la proposition ; une copie ira dans le carnet.'));
        body.append(h('p',{class:'sheet-text'},'Mesure :'),seg(METERS.map(m=>({value:m.id,label:m.id})),startMeter,v=>{startMeter=v;}),h('p',{class:'fine'},'Choisis la mesure avant l’ambiance : 3/4 valse, 6/8 balancé, 5/4 asymétrique…'));
        body.append(h('div',{class:'composer-choices'},STARTERS.map(s=>card(s.name,s.help,()=>choose(()=>starterPlan(base,s.id,startMeter))))));
      }else if(['develop','orchestrate','rhythm','voices','vary','adjust'].includes(section)){
        if(!source?.clip.notes.length){body.append(h('p',{class:'sheet-text'},'Sélectionne une phrase contenant des notes, ou crée d’abord une première idée.'),btn('Créer une première idée',()=>{section='start';draw();},'primary'));return;}
        if(section==='develop'){
          body.append(h('p',{class:'sheet-text'},'Quelle partie de ta phrase veux-tu améliorer ? Une étape à la fois.'),h('div',{class:'composer-choices'},
            card('Ajouter un accompagnement','Choisis des instruments qui soutiennent ton thème.',()=>{section='orchestrate';draw();}),
            card('Ajouter un rythme','Choisis l’instrument qui joue le rythme : il s’adapte à ta phrase, à ses accords et au tempo.',()=>{section='rhythm';draw();},ICONS.metro),
            card('Trouver des accords','Écoute deux suites d’accords qui suivent ta mélodie.',()=>{try{plan=harmonyProposals(base,baseKey,clipId,trackId);section='harmonies';draw();}catch(e){toast(e.message)}}),
            card('Ajouter une autre voix','Une deuxième ligne répond au thème, ou deux lignes forment un petit ensemble.',()=>{section='voices';draw();}),
            card('Transformer ma phrase','Change son sens, sa vitesse ou ses nuances.',()=>{section='vary';draw();}),
            card('Ajuster mes notes','Essaie des notes plus proches de la gamme, des accords ou du registre.',()=>{section='adjust';draw();})));
        }else if(section==='orchestrate'){
          body.append(h('h4',{},'Quel accompagnement ?'),h('p',{class:'sheet-text'},'Le thème est conservé. Les nouvelles pistes ajoutent le rythme, la basse et les couleurs.'),
            h('p',{class:'sheet-label'},'Qui joue le rythme ?'),
            instChips(orchRhythm,v=>{orchRhythm=v;draw();},true),
            h('div',{class:'composer-choices'},ORCHESTRATIONS.map(s=>card(s.name,s.help,()=>choose(()=>orchestrationPlan(base,baseKey,clipId,trackId,s.id,orchRhythm==='auto'?undefined:orchRhythm==='none'?null:{instId:orchRhythm},baseBpm))))));
        }else if(section==='rhythm'){
          body.append(h('h4',{},'Qui joue le rythme ?'),
            h('p',{class:'sheet-text'},'Percussion ou instrument mélodique : le rythme utilise ses sons et sa tessiture, suit les accords de ta phrase, s’allège si la mélodie est chargée ou rapide, et relance à la fin de la phrase.'),
            instChips(rhythmInst,v=>{rhythmInst=v;draw();},false),
            h('h4',{},'Quel caractère ?'),
            h('div',{class:'composer-choices'},RHYTHM_FEELS.map(f=>card(f.name,f.help,()=>choose(()=>rhythmPlan(base,baseKey,clipId,trackId,rhythmInst,f.id,baseBpm)),ICONS.metro))),
            h('p',{class:'fine'},'Après avoir gardé la proposition, touche le clip puis « Grille rythmique » pour régler chaque son.'));
        }else if(section==='voices'){
          body.append(h('h4',{},'Combien de nouvelles voix ?'),h('div',{class:'composer-choices'},HARMONIES.map(s=>card(s.name,s.help,()=>choose(()=>harmonyLinePlan(base,baseKey,clipId,trackId,s.id))))));
        }else if(section==='vary'){
          body.append(h('h4',{},'Une autre version de ta phrase'),h('p',{class:'sheet-text'},'Chaque idée peut être écoutée avant de remplacer la phrase.'),h('div',{class:'composer-choices'},VARIATIONS.map(s=>card(s.name,s.help,()=>choose(()=>motifPlan(base,baseKey,clipId,trackId,s.id))))));
        }else{
          body.append(h('h4',{},'Rapprocher les notes'),h('p',{class:'sheet-text'},'Ce sont des essais, pas des corrections obligatoires. Une note différente peut être expressive.'),h('div',{class:'composer-choices'},
            card('Suivre la gamme','Une gamme est la famille de notes de ta tonalité.',()=>choose(()=>alignPlan(base,baseKey,clipId,trackId,'scale'))),
            card('Suivre les accords','Un accord est un groupe de notes jouées ensemble.',()=>choose(()=>alignPlan(base,baseKey,clipId,trackId,'chords'))),
            card('Adapter le registre','Garde les mêmes notes à une octave jouable pour l’instrument.',()=>choose(()=>alignPlan(base,baseKey,clipId,trackId,'range')))));
        }
      }else if(section==='harmonies'){
        const options=plan;
        body.append(h('p',{class:'sheet-text'},'Ces propositions utilisent tes notes et leurs durées. Écoute-les : plusieurs harmonies peuvent convenir à une même mélodie.'));
        options.forEach((p,i)=>body.append(card('Proposition '+(i+1),p.chords.join(' → '),()=>{plan=p;section='preview';draw();})));
      }else if(section==='preview'){
        body.append(h('h4',{class:'composer-title'},plan.title),h('p',{class:'sheet-text'},plan.summary));
        if(plan.added.length)body.append(h('div',{class:'composer-parts'},plan.song.tracks.filter(t=>plan.added.includes(t.id)).map(t=>h('span',{style:{'--tc':t.color}},t.name))));
        plan.warnings.forEach(w=>body.append(h('p',{class:'composer-advice'},w)));
        body.append(h('p',{class:'fine'},plan.end-plan.start>64?'L’écoute présente les 16 premières mesures ; la proposition complète est conservée.':'Écoute avant de choisir. Aucune modification n’est encore enregistrée.'),
          h('div',{class:'composer-listen'},
            h('button',{class:'btn composer-audition',dataset:{preview:'original'},onclick:()=>preview('original')},svg(ICONS.play),'Écouter l’original'),
            h('button',{class:'btn composer-audition accent',dataset:{preview:'proposed'},onclick:()=>preview('proposed')},svg(ICONS.play),'Écouter la proposition'),
            btn('Arrêter',()=>{stopSong();setFocus(null);refreshScore(state.project.song);})),
          h('div',{class:'row-end'},btn('Garder cette proposition',apply,'primary')));
      }else if(section==='analyze'){
        body.append(h('h4',{},'À écouter et à vérifier'),h('p',{class:'sheet-text'},'Ces repères donnent des pistes d’amélioration, sans imposer un style. Une note inhabituelle peut être un choix musical.'),
          h('div',{class:'composer-metrics'},h('span',{},h('b',{},report.tracks),' pistes'),h('span',{},h('b',{},report.noteCount),' notes'),h('span',{},h('b',{},report.outside),' hors registre')));
        if(!report.noteCount)body.append(h('p',{class:'composer-advice'},'Ton morceau est vide. Crée une première idée ou dessine des notes dans un clip.'));
        else if(!report.issues.length)body.append(h('p',{class:'composer-advice'},'Aucun problème évident de registre ou de respiration détecté. Écoute ensuite les transitions et la place de chaque instrument.'));
        report.issues.forEach(i=>body.append(h('p',{class:'composer-advice'},i.text)));
        if(report.families.length){body.append(h('p',{class:'sheet-label'},'Place des familles d’instruments'));report.families.forEach(f=>body.append(h('div',{class:'composer-balance'},h('span',{},f.name),h('meter',{min:0,max:1,value:f.ratio}),h('span',{class:'mono'},Math.round(f.ratio*100)+' %'))));body.append(h('p',{class:'fine'},'Estimation d’après les durées, nuances et volumes MIDI ; ce n’est pas une mesure acoustique.'));}
        if(source)body.append(btn('Adapter le registre de mon clip',()=>choose(()=>alignPlan(base,baseKey,clipId,trackId,'range'))));
      }
    }
    draw();
  },{onClose:cleanup});
  return ()=>{closeSheet();cleanup();};
}


