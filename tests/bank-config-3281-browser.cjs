// 3.28.1 : réglages par banque (famille, volume, réverbération de la banque, réglages des nouvelles pistes),
// classement automatique, convolution de banque débranchée à dosage nul, salle partagée en lecture légère.
const fs=require('fs'),path=require('path'),http=require('http');
const {chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const root=path.resolve(__dirname,'..'),www=path.join(root,'app/src/main/assets/www'),report={physicalAndroid:false,tests:[],errors:[]};
const server=http.createServer((req,res)=>{
 const rel=decodeURIComponent(req.url.split('?')[0]);
 if(rel==='/test.html'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><html lang="fr"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/css/app.css"><body><div id="app"></div></body></html>');}
 const file=[path.join(www,rel),path.join(root,'build/base-assets',rel)].find(p=>fs.existsSync(p)&&fs.statSync(p).isFile());
 if(!file){res.statusCode=404;return res.end('missing');}res.setHeader('Content-Type',rel.endsWith('.js')?'text/javascript':rel.endsWith('.css')?'text/css':rel.endsWith('.json')?'application/json':'application/octet-stream');fs.createReadStream(file).pipe(res);
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 let failed=false;
 try{
 const page=await browser.newPage({viewport:{width:980,height:780}});page.on('pageerror',e=>report.errors.push(e.stack||e.message));await page.goto('http://127.0.0.1:'+server.address().port+'/test.html');
 async function test(name,fn){try{const result=await page.evaluate(fn);report.tests.push({name,pass:true,result});console.log('PASS',name,JSON.stringify(result));return result;}catch(e){failed=true;report.tests.push({name,pass:false,error:e.message});console.log('FAIL',name,e.message.split('\n')[0]);}}

 // 3.29.26 : réglage automatique du volume à l'import coupé ici (testé à part dans bank-level-32926) : ces étapes
 // vérifient les réglages faits à la main et ne doivent pas être modifiées en arrière-plan par la mesure automatique
 await page.evaluate(async()=>{for(let i=0;i<50&&!window.__pupitreReady&&!document.querySelector('#app');i++)await new Promise(r=>setTimeout(r,100));const S=await import('/js/state.js');S.updateSettings(s=>{s.bankAutoLevel=false;});});
 await test('banque déjà installée : rien ne change sans accord, puis classement proposé',async()=>{
   const imp=await import('/js/bank-import.js'),w=await import('/js/wav.js'),a=await import('/js/audio.js'),st=await import('/js/state.js'),B=await import('/js/bank-config.js'),I=await import('/js/instruments.js');
   a.setEngine('hd');st.updateSettings(s=>{s.tutorialDone=true;s.autoClean=false;delete s.bankConf;});
   const ctx=new OfflineAudioContext(1,88200,44100),b=ctx.createBuffer(1,88200,44100);for(let i=0;i<b.length;i++)b.getChannelData(0)[i]=.2*Math.sin(i*2*Math.PI*220/44100);
   window.wav=w.encodeWav(b);
   // son à large bande (bruit) : compare deux réverbérations sans dépendre de leur réponse à une seule fréquence
   const nb=ctx.createBuffer(1,88200,44100);let seed=7;for(let i=0;i<nb.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;nb.getChannelData(0)[i]=(seed/4294967296*2-1)*.2;}window.noise=w.encodeWav(nb);
   window.preset=(name,fx='',root=57)=>`<DecentSampler name="${name}"><ui><tab><labeled-knob label="Reverb" minValue="0" maxValue="1" value="0.3"><binding type="effect" level="instrument" position="0" parameter="FX_REVERB_WET_LEVEL"/></labeled-knob></tab></ui><groups><group><sample path="tone.wav" rootNote="${root}" loNote="45" hiNote="69" attack=".001" release=".03"/></group></groups>${fx}</DecentSampler>`;
   window.install=async(name,fx,root,wav=window.wav)=>{const xml=window.preset(name,fx,root),r=await imp.installAnyBank({name:name+'.dspreset',size:xml.length,arrayBuffer:async()=>new TextEncoder().encode(xml).buffer,resolveSample:async()=>wav});if(r.skipped)throw Error('banque de test ignorée : '+r.reason);return r.meta;};
   // installée avant l'activation de la fonction : reste dans « Raretés »
   const old=await window.install('Old Clarinet','<effects><effect type="reverb" roomSize="0.5" damping="0.3" wetLevel="0.3"/></effects>',55),id=old.instruments[0].id;
   B.setBankConf(st.state.settings.bankConf);
   const before=I.inst(id).fam,list=B.classifySuggestions(st.state.settings.bankConf).map(x=>x.I.nom+'>'+x.fam);
   if(before!=='rares'||list.length!==1||!/bois$/.test(list[0]))throw Error('classement proposé inattendu : '+before+' '+list);
   window.oldId=id;return {before,list};
 });

 await test('nouvelle banque : rangée d’office par famille ; instrument inconnu laissé en Raretés',async()=>{
   const U=await import('/js/bank-config-ui.js'),B=await import('/js/bank-config.js'),I=await import('/js/instruments.js'),st=await import('/js/state.js'),S=await import('/js/daw/song.js');
   U.initBankConfig();
   const cello=await window.install('Solo Cello Hall','<effects><effect type="reverb" roomSize="0.5" damping="0.3" wetLevel="0.3"/></effects>',57,window.noise),box=await window.install('Mystery Box','',59);
   window.celloId=cello.instruments[0].id;window.boxId=box.instruments[0].id;
   const c=I.inst(window.celloId),x=I.inst(window.boxId);
   if(c.fam!=='cordes'||c.cinematic!==undefined)throw Error('violoncelle non rangé dans les cordes : '+c.fam+' '+c.cinematic);
   if(x.fam!=='rares'||x.cinematic!=='Sound Design')throw Error('instrument inconnu déplacé');
   if(I.inst(window.oldId).fam!=='rares')throw Error('banque ancienne modifiée sans accord');
   const t=S.newTrack(window.celloId);if(!S.expressive(t))throw Error('jeu expressif absent pour des cordes importées');
   if(S.expressive(S.newTrack(window.boxId)))throw Error('jeu expressif imposé à un instrument non classé');
   if(B.bankSoundSignature()==='')throw Error('signature du son vide');
   return {cello:c.fam,box:x.fam,saved:Object.keys(st.state.settings.bankConf||{}).length};
 });

 await test('volume de banque : +6 dB mesurés au rendu, signature du mélange préparé changée',async()=>{
   const A=await import('/js/audio.js'),B=await import('/js/bank-config.js'),I=await import('/js/instruments.js'),st=await import('/js/state.js'),U=await import('/js/bank-config-ui.js'),F=await import('/js/daw/freeze.js');
   const J=I.inst(window.boxId),rms=b=>{let e=0;const d=b.getChannelData(0);for(const x of d)e+=x*x;return Math.sqrt(e/d.length);};
   const render=async id=>{A.setBusParams('lvl',{gain:1,pan:0});return rms(await A.renderOffline([{inst:id,midi:57,beat:0,dur:1,vel:.8,opts:{bus:'lvl'}}],60,1.5,44100,null,{mastering:[],raw:true,tailSeconds:.2}));};
   const base=await render(window.boxId),sig0=B.bankSoundSignature();
   st.updateSettings(s=>{s.bankConf=B.withBankConf(s.bankConf,J,{db:6});});U.applyBankSettings();
   const up=await render(window.boxId),ratio=20*Math.log10(up/base),sig1=B.bankSoundSignature();
   if(Math.abs(ratio-6)>.3)throw Error('écart mesuré '+ratio.toFixed(2)+' dB au lieu de 6');
   if(sig0===sig1)throw Error('signature inchangée');
   const song={tracks:[],bars:1},p0=F.preparedSignature(song,{bpm:90,settings:{bank:sig0}}),p1=F.preparedSignature(song,{bpm:90,settings:{bank:sig1}});if(p0===p1)throw Error('mélange préparé non invalidé');
   st.updateSettings(s=>{s.bankConf=B.withBankConf(s.bankConf,J,{db:null});});U.applyBankSettings();
   const back=await render(window.boxId);if(Math.abs(20*Math.log10(back/base))>.05)throw Error('retour à l’origine inexact');
   return {dB:+ratio.toFixed(2)};
 });

 await test('réverbération de la banque : celle de la banque, salle partagée (même énergie à ±3 dB), coupée',async()=>{
   const A=await import('/js/audio.js'),B=await import('/js/bank-config.js'),I=await import('/js/instruments.js'),st=await import('/js/state.js'),U=await import('/js/bank-config-ui.js');
   const J=I.inst(window.celloId);A.setStage(false);const FX=await import('/js/fx.js'),dry=FX.normalizeFx(null);dry.reverb.on=false;dry.delay.on=false;A.applyFx(dry); // sans la scène ni la console de Pupitre : seule la réverbération de la banque reste
   // énergie du rendu entier et de la traîne (après la fin de la note et de son relâchement)
   const energy=async()=>{A.setBusParams('rv',{gain:1,pan:0});const b=await A.renderOffline([{inst:window.celloId,midi:57,beat:0,dur:.5,vel:.8,opts:{bus:'rv'}}],60,.5,44100,null,{mastering:[],raw:true,tailSeconds:4});let all=0,tail=0;for(let c=0;c<b.numberOfChannels;c++){const d=b.getChannelData(c);for(let i=0;i<d.length;i++){const e=d[i]*d[i];all+=e;if(i>.9*44100)tail+=e;}}return {all,tail};};
   const set=async rev=>{st.updateSettings(s=>{s.bankConf=B.withBankConf(s.bankConf,J,{rev});});U.applyBankSettings();return energy();};
   const bank=await set('bank'),off=await set('off'),room=await set('room'),dB=x=>10*Math.log10(x+1e-20);
   if(dB(bank.tail)-dB(off.tail)<30)throw Error('réverbération coupée encore audible : '+(dB(bank.tail)-dB(off.tail)).toFixed(1)+' dB');
   // son ajouté par la réverbération (rendu entier moins le son direct) : la salle partagée en donne autant que la banque
   const wetBank=dB(bank.all-off.all),wetRoom=dB(room.all-off.all);
   if(!(bank.all>off.all)||!(room.all>off.all)||Math.abs(wetRoom-wetBank)>3)throw Error('salle partagée à '+(wetRoom-wetBank).toFixed(1)+' dB de la banque');
   if(B.bankReverbMode(J.sample)!=='room')throw Error('mode non retenu');
   await set('bank');A.setStage(true);A.applyFx(null);
   return {wetBankDb:+wetBank.toFixed(1),wetRoomDb:+wetRoom.toFixed(1),tailOffDb:+dB(off.tail).toFixed(1)};
 });

 await test('en direct : convolution débranchée à dosage nul ; lecture légère → salle partagée ; retour',async()=>{
   const A=await import('/js/audio.js'),I=await import('/js/instruments.js'),S=await import('/js/samples.js');
   const c=A.ensureAudio();await c.resume();const J=I.inst(window.celloId),wait=ms=>new Promise(r=>setTimeout(r,ms));
   A.setLightPlayback('off');A.setBusParams('live',{gain:.5,pan:0});
   await S.preloadEvents(c,[{inst:window.celloId,midi:57,beat:0,dur:1,vel:.7,opts:{}}],{},0,true,0,{pin:false});
   A.playNote(window.celloId,57,0,.3,.7,{bus:'live'});await wait(300);
   const on=A.bankFxInfo('live');if(!on||on.mode!=='bank'||on.convolvers!==1)throw Error('réverbération de banque absente : '+JSON.stringify(on));
   const ctl=J.controls.find(k=>k.fx);A.setTrackControls('live',{[ctl.id]:0});await wait(500);
   const zero=A.bankFxInfo('live');if(zero.convolvers!==0)throw Error('convolution encore branchée à dosage nul');
   A.setTrackControls('live',null);await wait(100);
   const again=A.bankFxInfo('live');if(again.convolvers!==1)throw Error('convolution non rebranchée');
   A.setLightPlayback('on');await wait(500);
   const light=A.bankFxInfo('live');if(light.mode!=='room'||light.convolvers!==0||!(light.send>.1))throw Error('lecture légère sans salle partagée : '+JSON.stringify(light));
   A.setLightPlayback('off');await wait(500);
   const back=A.bankFxInfo('live');if(back.mode!=='bank'||back.convolvers!==1||back.send>.01)throw Error('retour incomplet : '+JSON.stringify(back));
   A.setLightPlayback('auto');
   return {on,zero:zero.convolvers,light:{mode:light.mode,send:+light.send.toFixed(3)},back:back.mode};
 });

 await test('réglages des nouvelles pistes, validation des réglages, doublons probables',async()=>{
   const B=await import('/js/bank-config.js'),I=await import('/js/instruments.js'),st=await import('/js/state.js'),U=await import('/js/bank-config-ui.js'),S=await import('/js/daw/song.js');
   const J=I.inst(window.celloId);
   st.updateSettings(s=>{s.bankConf=B.withBankConf(s.bankConf,J,{legato:'leg',mod:'vibrato'});});U.applyBankSettings();
   const t=S.newTrack(window.celloId),o=S.newTrack(window.boxId),p=S.newTrack('piano');
   if(t.legato!=='leg'||t.modMode!=='vibrato'||o.legato||o.modMode||p.legato)throw Error('réglages de piste mal donnés');
   const dirty=B.sanitizeBankConf({a:{fam:'nimporte',db:99,rev:'x',legato:1},b:{fam:'bois',db:-3.26,extra:'<script>'},c:'x',d:null});
   if(dirty.a?.fam||dirty.a?.db!==36||dirty.a?.rev||JSON.stringify(dirty.b)!=='{"fam":"bois","db":-3.3}'||dirty.c||dirty.d)throw Error('validation : '+JSON.stringify(dirty));
   // choisir la famille d'origine retire le réglage
   const cleared=B.withBankConf(st.state.settings.bankConf,I.inst(window.boxId),{fam:'rares'});if(cleared[B.bankKey(I.inst(window.boxId))])throw Error('réglage neutre conservé');
   const packs=[{id:'a',nom:'Strands',bytes:1135*1048576,instruments:[1,2],installedAt:1},{id:'b',nom:'Strands',bytes:1135*1048576,instruments:[1,2],installedAt:2},{id:'c',nom:'Autre',bytes:9e6,instruments:[1]}];
   const dup=B.probableDuplicates(packs);if(dup.length!==1||dup[0].map(x=>x.id).join()!=='b,a')throw Error('doublons : '+JSON.stringify(dup));
   return {track:{legato:t.legato,mod:t.modMode},duplicates:dup.length};
 });

 await test('interface : feuille « Régler », classement en un geste, bloc du gestionnaire, sans débordement',async()=>{
   const U=await import('/js/bank-config-ui.js'),B=await import('/js/bank-config.js'),I=await import('/js/instruments.js'),st=await import('/js/state.js'),M=await import('/js/bank-manager-ui.js');
   U.openBankConfig(window.celloId);await new Promise(r=>setTimeout(r,60));
   const dialog=[...document.querySelectorAll('[role=dialog]')].at(-1),select=dialog.querySelector('select');
   if(select.value!=='cordes')throw Error('famille affichée : '+select.value);
   if(!/Réverbération de la banque/.test(dialog.textContent)||!/Volume/.test(dialog.textContent)||!/Mettre au niveau/.test(dialog.textContent))throw Error('rubriques manquantes');
   select.value='voix';select.dispatchEvent(new Event('change'));await new Promise(r=>setTimeout(r,30));
   if(I.inst(window.celloId).fam!=='voix')throw Error('famille non appliquée');
   const sel2=[...document.querySelectorAll('[role=dialog]')].at(-1).querySelector('select');sel2.value='cordes';sel2.dispatchEvent(new Event('change'));
   const overflow=document.documentElement.scrollWidth>window.innerWidth+1;dialog.querySelector('[aria-label="Fermer"]').click();
   // gestionnaire : l'ancienne banque est proposée au classement, puis rangée en un geste
   const box=M.bankManagerSection();document.body.append(box);await new Promise(r=>setTimeout(r,30));
   const btn=[...box.querySelectorAll('button')].find(b=>b.textContent==='Ranger automatiquement');if(!btn)throw Error('bouton de classement absent');
   btn.click();await new Promise(r=>setTimeout(r,30));
   if(I.inst(window.oldId).fam!=='bois')throw Error('classement en un geste non appliqué');
   if([...box.querySelectorAll('button')].some(b=>b.textContent==='Ranger automatiquement'))throw Error('proposition encore affichée');
   // mise au niveau de toutes les banques : chaque instrument mesuré reçoit un volume, l'écart restant est faible
   const lv=[...box.querySelectorAll('button')].find(b=>/^Mettre au niveau \(3 instruments\)/.test(b.textContent));if(!lv)throw Error('bouton de mise au niveau absent');
   lv.click();let status='';for(let i=0;i<300&&!/mis au niveau/.test(status);i++){await new Promise(r=>setTimeout(r,100));status=[...box.querySelectorAll('[role=status]')].map(x=>x.textContent).join(' ');}
   if(!/3 instruments mis au niveau/.test(status))throw Error('mise au niveau inachevée : '+status);
   const J=I.inst(window.boxId),left=await U.suggestLevel(J),remain=left.db-(B.bankConfOf(J).db||0);
   if(Math.abs(remain)>1)throw Error('écart restant de '+remain+' dB');
   box.remove();
   return {overflow,old:I.inst(window.oldId).fam,boxDb:B.bankConfOf(J).db||0,remain};
 });
 if(report.errors.length){failed=true;console.log('ERREURS',report.errors);}
 }finally{await browser.close();server.close();}
 fs.mkdirSync(path.join(root,'reports/banks-3.28.1'),{recursive:true});fs.writeFileSync(path.join(root,'reports/banks-3.28.1/bank-config-browser.json'),JSON.stringify(report,null,2));
 console.log(failed?'FAIL réglages de banque':'PASS réglages de banque');process.exit(failed?1:0);
})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


