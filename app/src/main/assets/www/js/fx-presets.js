import {defaultParams} from './fxrack.js';
const P=(id,name,params)=>({id,name,params});
const BANK={
 abyss:[
 P('nebuleuse','Nébuleuse',{mode:'nébuleuse',decay:8,density:.8,mod:.4,rate:.35,tone:9000,mix:.35}),
 P('cathedrale','Cathédrale infinie',{mode:'nébuleuse',size:1.6,decay:14,density:.85,mod:.25,tone:6500,pre:60,mix:.35}),
 P('galaxie','Galaxie lointaine',{mode:'galaxie',decay:20,density:.7,mod:.6,rate:.3,tone:7000,pre:40,mix:.4}),
 P('aurore','Aurore boréale',{mode:'galaxie',decay:12,density:.75,mod:.5,rate:1.2,tone:11000,width:1,mix:.38}),
 P('trounoir','Trou noir',{mode:'trou noir',decay:60,density:1,mod:.35,rate:.2,tone:3500,lowcut:160,mix:.45}),
 P('abysse','Abysse sous-marine',{mode:'trou noir',decay:25,density:.9,mod:.8,rate:.15,tone:2500,lowcut:90,mix:.5}),
 P('echo','Écho cosmique',{mode:'écho cosmique',decay:6,density:.25,mod:.3,rate:.4,tone:6000,mix:.3}),
 P('tunnel','Tunnel',{mode:'écho cosmique',size:.5,decay:4,density:.5,mod:.2,tone:5000,mix:.28}),
 P('cristal','Cristal',{mode:'cristal',decay:6,density:.85,mod:.2,rate:.5,tone:14000,mix:.3}),
 P('brume','Brume du matin',{mode:'cristal',size:1.4,decay:3,density:.9,mod:.3,tone:5000,lowcut:200,mix:.25}),
 P('strings-halo','Halo de cordes',{mode:'nébuleuse',size:1.2,decay:9,density:.85,mod:.3,rate:.25,tone:6500,lowcut:250,pre:60,width:1,mix:.18}),
 P('infini','Nappe infinie',{mode:'nébuleuse',size:1.3,decay:60,density:1,mod:.3,tone:8000,mix:.45})],
 spaceverb:[
 P('drumroom','Room batterie rock',{model:'pièce',decay:.7,pre:8,early:.65,highDecay:.55,lowcut:180,mix:.19,duck:2}),
 P('close','Studio proche',{model:'pièce',decay:.4,pre:4,early:.65,diffusion:.55,mix:.15}),
 P('solo','Plaque pour solo',{model:'plaque',decay:1.8,pre:32,highDecay:.65,mix:.24,duck:5}),
 P('snare','Plaque caisse claire',{model:'plaque',decay:1.1,pre:14,lowcut:240,highcut:8500,mix:.23}),
 P('piano','Piano en salle',{model:'salle',decay:2.2,pre:28,lowDecay:.7,highDecay:.7,mix:.24,duck:3}),
 P('strings','Cordes de cinéma',{model:'salle',decay:3.2,pre:38,lowDecay:.8,highDecay:.6,width:1.1,mix:.27,duck:2}),
 P('chamber','Chambre chaleureuse',{model:'chambre',decay:1.4,pre:18,lowDecay:1,highDecay:.5,mix:.25}),
 P('dark','Salle sombre',{model:'salle',decay:3.8,pre:22,highDecay:.3,highcut:5500,mix:.27}),
 P('arena','Rock grande scène',{model:'salle',decay:2.6,pre:45,early:.65,highcut:9500,mix:.23,duck:7}),
 P('ambient','Nuage ambient',{model:'ambiante',decay:7,pre:60,diffusion:1,mod:.45,highDecay:.8,width:1.2,mix:.43,duck:4}),
 P('clear','Réverbération discrète',{model:'chambre',decay:.9,pre:22,lowcut:220,mix:.12,duck:6}),
 P('longplate','Plaque ample',{model:'plaque',decay:3.4,pre:25,diffusion:.95,mod:.22,mix:.3}),
 // 3.26.25 : salles pensées pour les cordes (pré-délai qui garde l'attaque de l'archet, graves courts qui ne bavent pas,
 // aigus qui s'assombrissent comme dans une vraie salle, largeur généreuse, retrait léger pendant les traits rapides)
 P('strings-epic','Cordes épiques',{model:'salle',decay:3.6,pre:38,early:.45,diffusion:.88,lowDecay:.75,highDecay:.62,lowcut:200,highcut:8500,mod:.18,width:1.25,mix:.3,duck:2,duckRelease:450}),
 P('strings-emotion','Cordes émotion',{model:'salle',decay:2.8,pre:28,early:.35,diffusion:.85,lowDecay:.85,highDecay:.55,lowcut:160,highcut:7500,mod:.22,width:1.1,mix:.27,duck:1}),
 P('strings-adagio','Adagio cathédrale',{model:'ambiante',decay:6.5,pre:45,early:.25,diffusion:.95,lowDecay:.7,highDecay:.55,lowcut:220,highcut:7000,mod:.3,width:1.3,mix:.34,duck:1.5,duckRelease:700}),
 P('strings-ostinato','Ostinato épique',{model:'salle',decay:2.2,pre:22,early:.55,diffusion:.8,lowDecay:.7,highDecay:.65,lowcut:250,highcut:9000,mod:.12,width:1.15,mix:.24,duck:4,duckRelease:250}),
 P('strings-solo','Violon solo lyrique',{model:'plaque',decay:2.4,pre:40,early:.3,diffusion:.9,lowDecay:.7,highDecay:.7,lowcut:300,highcut:9500,mod:.2,width:1,mix:.26,duck:3,duckRelease:400}),
 P('strings-cello','Violoncelle chaleureux',{model:'chambre',decay:2,pre:24,early:.4,lowDecay:.9,highDecay:.5,lowcut:140,highcut:7000,mod:.15,width:1.05,mix:.25,duck:1.5})],
 peq:[P('mud','Nettoyer les bas-médiums',{f2:300,g2:-2.5,q2:1.1,lowcut:55}),P('relief','Relief & Présence',{f1:220,g1:1.5,q1:.9,f2:480,g2:-1.2,q2:1.4,f3:3500,g3:2.2,q3:1.1}),P('voice','Présence douce',{f2:350,g2:-1.5,f3:3000,g3:1.5,q3:.7,output:-.5}),P('bass','Basse lisible',{f1:80,g1:1.5,q1:.7,f2:250,g2:-2,f3:1000,g3:1,lowcut:30,output:-1}),P('guitar','Guitare dans le mix',{lowcut:85,f2:400,g2:-2,f3:2200,g3:1.5,output:-1}),P('strings','Cordes sans dureté',{f3:3200,g3:-1.5,q3:1,f4:7000,g4:1,q4:.6,output:-.5}),P('resonance','Résonance sous contrôle',{f2:400,r2:5,q2:3,threshold:-30}),P('deess','Aigus dynamiques',{f4:6500,r4:6,q4:1.6,threshold:-30,attack:3,release:130}),P('drums','Batterie claire',{lowcut:30,f1:80,g1:1.5,f2:350,g2:-2,f3:3500,g3:1,output:-1})],
 studiocomp:[P('bass','Basse régulière',{threshold:-25,ratio:4,attack:20,release:160,makeup:1,scHP:40}),P('drums','Batterie qui respire',{threshold:-20,ratio:3,attack:28,release:160,makeup:.5,scHP:110}),P('parallel','Batterie parallèle',{threshold:-32,ratio:8,attack:12,release:120,mix:.32,scHP:90}),P('piano','Piano souple',{threshold:-23,ratio:2,attack:35,release:320,knee:10}),P('strings','Cordes maîtrisées',{threshold:-20,ratio:1.7,attack:45,release:400,knee:12}),P('glue','Colle légère',{threshold:-18,ratio:1.5,attack:30,release:300,knee:9}),P('punch','Attaque préservée',{threshold:-23,ratio:4,attack:40,release:120,detect:'crête'}),P('duck','Pompage rythmique',{threshold:-30,ratio:6,attack:3,release:240,detect:'crête',scHP:25})],
 studiodelay:[P('slap','Slapback guitare',{div:'1/16',pattern:'simple',fb:.1,mix:.19,duck:2,highcut:4200}),P('solo','Solo rock pointé',{div:'1/8.',pattern:'ping-pong',fb:.33,mix:.22,duck:7}),P('quarter','Écho à la noire',{div:'1/4',pattern:'simple',fb:.3,mix:.2,duck:4}),P('triplet','Triolet léger',{div:'1/8T',pattern:'ping-pong',fb:.3,mix:.21}),P('three','Trois têtes vintage',{div:'1/8',pattern:'trois têtes',fb:.3,mix:.2,highcut:3800,diffusion:.15}),P('post','Post-rock diffus',{div:'1/4.',pattern:'trois têtes',fb:.55,mix:.32,duck:6,diffusion:.65}),P('clear','Répétitions derrière le jeu',{div:'1/8.',fb:.4,mix:.24,duck:12,duckRelease:400}),P('short','Espace court',{div:'1/16',pattern:'simple',fb:.25,mix:.12,lowcut:300,highcut:5000}),
  // 3.26.27 : échos de musique de film. Les répétitions se retirent pendant les notes (duck) et reviennent dans les silences ; aigus et graves coupés pour rester derrière la mélodie.
  P('epic-wide','Épique large',{div:'1/4.',pattern:'ping-pong',fb:.38,mix:.2,duck:8,duckRelease:500,lowcut:300,highcut:5000,diffusion:.35,mod:.15}),
  P('epic-ostinato','Ostinato épique',{div:'1/8.',pattern:'ping-pong',fb:.3,mix:.16,duck:5,duckRelease:200,lowcut:400,highcut:6000}),
  P('horn-call','Appel de cor lointain',{div:'1/2.',pattern:'simple',fb:.3,mix:.2,duck:6,duckRelease:600,lowcut:250,highcut:3500,diffusion:.45,mod:.1}),
  P('trailer-hit','Impact de bande-annonce',{div:'1/4',pattern:'simple',fb:.25,mix:.14,duck:0,lowcut:150,highcut:2500,diffusion:.2}),
  P('emotion','Émotion',{div:'1/4',pattern:'ping-pong',fb:.42,mix:.18,duck:10,duckRelease:600,lowcut:250,highcut:3800,diffusion:.5,mod:.25}),
  P('adagio-echo','Adagio suspendu',{div:'1/2',pattern:'trois têtes',fb:.5,mix:.22,duck:6,duckRelease:900,lowcut:220,highcut:3200,diffusion:.7,mod:.3}),
  P('piano-memory','Piano souvenir',{div:'1/8.',pattern:'ping-pong',fb:.45,mix:.2,duck:9,duckRelease:500,lowcut:300,highcut:3000,diffusion:.3,mod:.35}),
  P('choir-halo','Halo de chœur',{div:'1/4.',pattern:'trois têtes',fb:.55,mix:.2,duck:4,duckRelease:700,lowcut:350,highcut:4500,diffusion:.8,mod:.2}),
  P('dream','Rêve flottant',{div:'1/1',pattern:'ping-pong',fb:.6,mix:.24,duck:3,duckRelease:1200,lowcut:400,highcut:2800,diffusion:.85,mod:.45})],
 studiolimit:[P('safe','Marge naturelle',{gain:0,ceiling:-1.5,release:250}),P('gentle','Finition douce',{gain:2,ceiling:-1,release:300}),P('rock','Rock maîtrisé',{gain:3,ceiling:-1,release:160}),P('export','Export avec réserve',{gain:0,ceiling:-2,release:220})],
 reverb:[P('room','Petite pièce',{size:.7,pre:8,tone:.55,mix:.18}),P('hall','Salle de concert',{size:3.2,pre:30,tone:.6,mix:.27})],
 delay:[P('short','Écho court',{div:'1/16',fb:.14,mix:.16,pingpong:'non'}),P('rock','Pointé rock',{div:'1/8.',fb:.32,mix:.23})],
 echo:[P('slap','Bande courte',{time:120,fb:.15,wow:.12,mix:.18}),P('vintage','Bande vintage',{time:380,fb:.4,wow:.4,tone:3000,mix:.25}),P('nostalgia','Bande nostalgique',{time:450,fb:.45,wow:.3,tone:2500,mix:.18})],
 chorus:[P('subtle','Épaisseur légère',{rate:.4,depth:.25,mix:.16}),P('wide','Chorus années 80',{rate:.7,depth:.6,mix:.32})],
 flanger:[P('soft','Balayage doux',{rate:.12,depth:.4,fb:.25,mix:.2}),P('jet','Réacteur',{rate:.25,depth:.75,fb:.6,mix:.4})],
 phaser:[P('vintage','Phase vintage',{rate:.2,depth:.65,fb:.3,mix:.3}),P('slow','Mouvement lent',{rate:.06,depth:.45,fb:.2,mix:.2})],
 tremolo:[P('pulse','Pulsation douce',{div:'1/8',depth:.35}),P('stereo','Mouvement stéréo',{div:'1/4',depth:.55,stereo:'gauche-droite'})],
 autofilter:[P('slow','Respiration lente',{freq:1800,depth:.3,rate:.1,q:1.2}),P('funk','Filtre funk',{freq:900,depth:.6,rate:2,q:4})],
 drive:[P('warm','Chaleur discrète',{amount:.08,tone:7000,mix:.35}),P('grit','Grain rock',{amount:.4,tone:5000,mix:.6})],
 lofi:[P('tape','Souvenir doux',{bits:10,tone:7000,mix:.22}),P('game','Console rétro',{bits:6,tone:4200,mix:.5})],
 amp:[P('clean','Clair brillant',{model:'clair',gain:.25,mid:1,treble:2,cab:'1x12'}),P('crunch','Crunch rock',{model:'crunch',gain:.45,mid:2,treble:1,cab:'4x12'})],
 fuzz:[P('vintage','Fuzz vintage',{fuzz:.35,tone:3200,mix:.65}),P('octave','Fuzz octave',{fuzz:.55,tone:4000,octave:'oui',mix:.7})],
 wah:[P('funk','Funk en croches',{div:'1/8',low:350,high:2300,q:6,mix:.7}),P('slow','Wah lente',{div:'1/2',low:300,high:1800,q:4,mix:.5})],
 eq:[P('clear','Clarté douce',{cut:60,lowmid:-2,himid:1,high:1}),P('warm','Chaleur',{low:1.5,high:-1})],
 limiter:[P('safe','Garde-fou',{drive:0,ceiling:-1.5}),P('dense','Présence',{drive:2,ceiling:-1})],
 autopan:[P('slow','Panorama lent',{div:'1/1',depth:.3}),P('pulse','Alternance rythmique',{div:'1/8',depth:.6})],
 ringmod:[P('metal','Métal subtil',{freq:120,mix:.2}),P('robot','Robot',{freq:80,mix:.65})],
 vibrato:[P('light','Vibrato léger',{rate:5.2,depth:.1}),P('cassette','Cassette instable',{rate:1.1,depth:.25})],
 widener:[P('narrow','Largeur discrète',{width:.25,time:10}),P('wide','Nappe large',{width:.65,time:18})],
 comp:[P('soft','Compression douce',{threshold:-20,ratio:2,makeup:-1}),P('punch','Rock régulier',{threshold:-24,ratio:4,makeup:0})],
 shimmer:[P('glow','Halo léger',{size:4,shimmer:.25,mix:.23}),P('sky','Ciel scintillant',{size:7,shimmer:.5,mix:.4})],
 transient:[P('attack','Attaque nette',{attack:.3,sustain:-.1,gain:-1}),P('soft','Attaque douce',{attack:-.3,sustain:.1,gain:0})],
 gate:[P('pulse','Pulsation souple',{pattern:'croches',depth:.65,smooth:15,len:.8}),P('gallop','Galop de film',{pattern:'galop',depth:.8,smooth:8,len:.7})],
 meq:[P('clarity','Mix plus clair',{mud:-1.5,presence:.5,air:.7}),P('warm','Mix chaleureux',{low:.8,air:-.7,tilt:-.3})],
 glue:[P('gentle','Colle discrète',{threshold:-12,ratio:'1,5:1',attack:'30 ms',release:'0,6 s',makeup:0}),P('rock','Bus rock',{threshold:-16,ratio:'2:1',attack:'30 ms',release:'0,3 s',makeup:1})],
 mbcomp:[P('balanced','Tenue équilibrée',{threshold:-18,ratio:1.5}),P('bass','Grave contenu',{threshold:-22,ratio:2.2,low:-.8})],
 exciter:[P('air','Air discret',{freq:6500,drive:.2,mix:.12}),P('detail','Détail',{freq:4500,drive:.35,mix:.2})],
 tape:[P('warm','Bande subtile',{drive:.15,warmth:.45,mix:.5}),P('vintage','Bande chaude',{drive:.4,warmth:.65,mix:.7})],
 imager:[P('safe','Stéréo naturelle',{width:1,mono:120}),P('wide','Largeur maîtrisée',{width:1.2,mono:150})],
 mlimit:[P('safe','Marge naturelle',{gain:0,ceiling:-1.5,release:'auto'}),P('rock','Présence rock',{gain:2,ceiling:-1,release:'auto'})]
};
// 3.29.26 : réglages pensés pour un instrument. Chaque preset garde son identifiant (les scènes et les projets s'y
// réfèrent) ; « for » dit à quels instruments il s'adresse. Une piste de violon voit d'abord ceux des violons,
// puis ceux de toutes les cordes. Dosages prudents : l'effet soutient l'instrument sans le noyer.
export const TARGETS={
 piano:'Piano',violons:'Violons',violoncelles:'Violoncelles et contrebasses',cordes:'Cordes (tous pupitres)',
 bois:'Bois',cuivres:'Cuivres',choeur:'Chœur et voix',harpe:'Harpe et cordes pincées',
 cloches:'Célesta, cloches et mallets',tambours:'Tambours',guitare:'Guitare',nappes:'Nappes et synthés'};
// Presets déjà présents, rattachés à leur instrument
const TAGS={
 abyss:{'strings-halo':['cordes']},
 spaceverb:{drumroom:['tambours'],snare:['tambours'],piano:['piano'],strings:['cordes'],'strings-epic':['cordes'],'strings-emotion':['cordes'],'strings-adagio':['cordes'],'strings-ostinato':['cordes'],'strings-solo':['violons'],'strings-cello':['violoncelles']},
 peq:{bass:['violoncelles'],guitar:['guitare'],strings:['cordes'],drums:['tambours']},
 studiocomp:{piano:['piano'],strings:['cordes'],drums:['tambours'],parallel:['tambours']},
 studiodelay:{slap:['guitare'],solo:['guitare'],'epic-ostinato':['cordes'],'horn-call':['cuivres'],'trailer-hit':['tambours'],'piano-memory':['piano'],'choir-halo':['choeur']},
 amp:{clean:['guitare'],crunch:['guitare']},fuzz:{vintage:['guitare'],octave:['guitare']},wah:{funk:['guitare'],slow:['guitare']},
 gate:{gallop:['cordes']},autofilter:{slow:['nappes']},widener:{wide:['nappes']}};
const I=(f,id,name,params)=>({id,name,params,for:[f],byInstrument:true});
const INST={
 studiodelay:[
  I('piano','piano-felt','Piano feutré intime',{div:'1/8.',pattern:'simple',fb:.28,mix:.13,duck:10,duckRelease:600,lowcut:350,highcut:2600,diffusion:.4,mod:.2}),
  I('piano','piano-arpeggio','Arpèges qui scintillent',{div:'1/8',pattern:'ping-pong',fb:.35,mix:.16,duck:6,duckRelease:300,lowcut:400,highcut:5000,diffusion:.2,mod:.1}),
  I('piano','piano-ambient','Piano néo-classique suspendu',{div:'1/4.',pattern:'trois têtes',fb:.55,mix:.2,duck:5,duckRelease:900,lowcut:300,highcut:3200,diffusion:.75,mod:.3}),
  I('violons','violin-solo','Violon solo qui chante',{div:'1/4',pattern:'ping-pong',fb:.3,mix:.14,duck:12,duckRelease:700,lowcut:450,highcut:4500,diffusion:.55,mod:.15}),
  I('violons','violins-spiccato','Spiccato rebondi',{div:'1/8',pattern:'ping-pong',fb:.22,mix:.12,duck:4,duckRelease:150,lowcut:500,highcut:6500,diffusion:.1}),
  I('cordes','strings-pizz','Pizzicati en écho',{div:'1/8.',pattern:'ping-pong',fb:.32,mix:.18,duck:2,duckRelease:200,lowcut:400,highcut:5000,diffusion:.15}),
  I('violoncelles','cello-lament','Violoncelle lointain',{div:'1/2',pattern:'simple',fb:.25,mix:.12,duck:12,duckRelease:900,lowcut:200,highcut:2800,diffusion:.6,mod:.1}),
  I('bois','flute-air','Flûte aérienne',{div:'1/4.',pattern:'ping-pong',fb:.35,mix:.16,duck:9,duckRelease:600,lowcut:500,highcut:5500,diffusion:.5,mod:.2}),
  I('bois','woodwind-pastoral','Bois pastoral',{div:'1/8.',pattern:'simple',fb:.2,mix:.1,duck:8,duckRelease:400,lowcut:400,highcut:4500,diffusion:.3}),
  I('cuivres','brass-valley','Fanfare dans la vallée',{div:'1/4',pattern:'simple',fb:.22,mix:.12,duck:6,duckRelease:400,lowcut:300,highcut:3000,diffusion:.3}),
  I('cuivres','trumpet-alone','Trompette solitaire',{div:'1/2',pattern:'ping-pong',fb:.35,mix:.16,duck:10,duckRelease:800,lowcut:400,highcut:3500,diffusion:.5,mod:.1}),
  I('choeur','voice-solo','Voix solo éthérée',{div:'1/4.',pattern:'ping-pong',fb:.4,mix:.18,duck:10,duckRelease:800,lowcut:400,highcut:4000,diffusion:.65,mod:.25}),
  I('harpe','harp-cascade','Cascade de harpe',{div:'1/8.',pattern:'ping-pong',fb:.42,mix:.2,duck:3,duckRelease:300,lowcut:350,highcut:5500,diffusion:.35,mod:.15}),
  I('cloches','celesta-snow','Célesta sous la neige',{div:'1/8.',pattern:'ping-pong',fb:.5,mix:.22,duck:3,duckRelease:400,lowcut:600,highcut:7000,diffusion:.5,mod:.2}),
  I('tambours','taiko-canyon','Taikos dans le canyon',{div:'1/4',pattern:'simple',fb:.2,mix:.12,duck:2,duckRelease:200,lowcut:100,highcut:2200,diffusion:.4}),
  I('guitare','guitar-ambient','Guitare atmosphérique',{div:'1/4.',pattern:'ping-pong',fb:.5,mix:.25,duck:6,duckRelease:700,lowcut:300,highcut:4000,diffusion:.6,mod:.3}),
  I('nappes','pad-wash','Nappe qui s’étire',{div:'1/2.',pattern:'trois têtes',fb:.6,mix:.25,duck:2,duckRelease:1200,lowcut:250,highcut:4000,diffusion:.85,mod:.35})],
 delay:[
  I('piano','piano','Piano doux',{div:'1/8.',fb:.3,tone:2800,pingpong:'oui',mix:.14}),
  I('violons','violin','Violon chantant',{div:'1/4',fb:.28,tone:3800,pingpong:'oui',mix:.13}),
  I('bois','flute','Flûte lointaine',{div:'1/4.',fb:.3,tone:4200,pingpong:'oui',mix:.14}),
  I('cuivres','brass','Cuivres dans la vallée',{div:'1/4',fb:.22,tone:2600,pingpong:'non',mix:.12}),
  I('choeur','choir','Chœur suspendu',{div:'1/2',fb:.4,tone:3200,pingpong:'oui',mix:.16}),
  I('harpe','harp','Harpe en cascade',{div:'1/8.',fb:.4,tone:5000,pingpong:'oui',mix:.18}),
  I('cloches','celesta','Célesta scintillant',{div:'1/8',fb:.45,tone:6500,pingpong:'oui',mix:.2})],
 echo:[
  I('piano','piano-tape','Piano cassette',{time:420,fb:.35,wow:.35,tone:2200,mix:.16}),
  I('violons','violin-tape','Violon nostalgique',{time:520,fb:.3,wow:.2,tone:2800,mix:.13}),
  I('choeur','voice-tape','Voix souvenir',{time:480,fb:.38,wow:.25,tone:2400,mix:.15}),
  I('cloches','music-box','Boîte à musique ancienne',{time:360,fb:.45,wow:.5,tone:3000,mix:.22}),
  I('guitare','guitar-tape','Guitare sur bande',{time:300,fb:.4,wow:.3,tone:2600,mix:.2})],
 spaceverb:[
  I('piano','piano-intimate','Piano intime (chambre)',{model:'chambre',decay:1.6,pre:12,early:.5,diffusion:.8,lowDecay:.9,highDecay:.55,lowcut:90,highcut:9000,mod:.1,width:1,mix:.2,duck:2,duckRelease:400}),
  I('piano','piano-neoclassic','Piano néo-classique',{model:'salle',decay:3.4,pre:20,early:.35,diffusion:.9,lowDecay:.75,highDecay:.5,lowcut:150,highcut:7000,mod:.2,width:1.2,mix:.3,duck:3,duckRelease:600}),
  I('piano','piano-concert','Piano de concert',{model:'salle',decay:2.4,pre:30,early:.5,diffusion:.85,lowDecay:.8,highDecay:.7,lowcut:80,highcut:12000,mod:.1,width:1.1,mix:.22,duck:1}),
  I('bois','woodwinds','Bois en salle',{model:'salle',decay:2.2,pre:30,early:.45,diffusion:.85,lowDecay:.8,highDecay:.65,lowcut:200,highcut:9500,mod:.12,width:1,mix:.24,duck:2}),
  I('bois','flute-solo','Flûte solo aérée',{model:'plaque',decay:2.6,pre:35,early:.3,diffusion:.9,lowDecay:.7,highDecay:.75,lowcut:350,highcut:10000,mod:.2,width:1.1,mix:.26,duck:3,duckRelease:450}),
  I('cuivres','brass-hall','Cuivres en salle',{model:'salle',decay:2.8,pre:20,early:.6,diffusion:.8,lowDecay:.7,highDecay:.55,lowcut:150,highcut:7500,mod:.1,width:1.15,mix:.25,duck:2}),
  I('cuivres','horn-distant','Cors lointains',{model:'salle',decay:3.6,pre:15,early:.25,diffusion:.9,lowDecay:.75,highDecay:.45,lowcut:180,highcut:5500,mod:.15,width:1.3,mix:.38,duck:0}),
  I('choeur','choir-cathedral','Chœur en cathédrale',{model:'ambiante',decay:5.5,pre:35,early:.3,diffusion:.95,lowDecay:.7,highDecay:.55,lowcut:220,highcut:8000,mod:.25,width:1.3,mix:.33,duck:1}),
  I('choeur','voice-solo','Voix solo proche',{model:'plaque',decay:1.9,pre:45,early:.3,diffusion:.9,lowDecay:.7,highDecay:.7,lowcut:250,highcut:10000,mod:.15,width:1,mix:.22,duck:5,duckRelease:400}),
  I('harpe','harp','Harpe chatoyante',{model:'salle',decay:2.6,pre:25,early:.4,diffusion:.9,lowDecay:.8,highDecay:.75,lowcut:150,highcut:11000,mod:.18,width:1.2,mix:.27,duck:1}),
  I('cloches','mallets','Célesta et cloches',{model:'salle',decay:3,pre:20,early:.35,diffusion:.9,lowDecay:.7,highDecay:.8,lowcut:300,highcut:12000,mod:.15,width:1.25,mix:.28,duck:1}),
  I('tambours','taiko','Tambours de film',{model:'salle',decay:2.2,pre:10,early:.7,diffusion:.75,lowDecay:.6,highDecay:.5,lowcut:60,highcut:6000,mod:.05,width:1.2,mix:.22,duck:0})],
 reverb:[
  I('piano','piano','Piano en salle',{size:2.2,pre:20,tone:.5,mix:.22}),
  I('cordes','strings','Cordes de cinéma',{size:3.5,pre:35,tone:.5,mix:.28}),
  I('bois','woodwinds','Bois en salle',{size:2.4,pre:28,tone:.6,mix:.22}),
  I('cuivres','brass','Cuivres en salle',{size:3,pre:18,tone:.45,mix:.24}),
  I('choeur','choir','Chœur en église',{size:5,pre:30,tone:.45,mix:.32}),
  I('harpe','harp','Harpe lumineuse',{size:2.8,pre:20,tone:.65,mix:.25}),
  I('tambours','drums','Tambours en salle',{size:2,pre:10,tone:.4,mix:.18})],
 abyss:[
  I('piano','piano-haze','Piano dans la brume',{mode:'cristal',size:1.1,decay:5,density:.85,mod:.25,rate:.3,tone:6000,lowcut:250,width:.9,pre:30,mix:.2}),
  I('violons','violin-dream','Violon dans un rêve',{mode:'nébuleuse',size:1.2,decay:7,density:.85,mod:.3,rate:.3,tone:6000,lowcut:350,width:1,pre:50,mix:.22}),
  I('cuivres','horn-mist','Cor dans le brouillard',{mode:'nébuleuse',size:1.4,decay:10,density:.9,mod:.2,rate:.2,tone:4000,lowcut:200,width:1,pre:30,mix:.28}),
  I('choeur','choir-heaven','Chœur céleste',{mode:'nébuleuse',size:1.5,decay:12,density:.9,mod:.3,rate:.25,tone:7000,lowcut:300,width:1,pre:40,mix:.3}),
  I('harpe','harp-stars','Harpe étoilée',{mode:'galaxie',size:1.2,decay:9,density:.75,mod:.45,rate:.4,tone:9000,lowcut:300,width:1,pre:25,mix:.25}),
  I('cloches','bells-space','Cloches dans l’espace',{mode:'cristal',size:1.3,decay:10,density:.8,mod:.35,rate:.4,tone:11000,lowcut:400,width:1,pre:20,mix:.3}),
  I('tambours','drums-thunder','Tonnerre lointain',{mode:'trou noir',size:1,decay:6,density:.95,mod:.15,rate:.2,tone:2500,lowcut:60,width:1,pre:10,mix:.2})],
 shimmer:[
  I('piano','piano-light','Piano lumineux',{size:5,shimmer:.2,interval:'octave',tone:6000,pre:40,mix:.18}),
  I('violons','violin-sky','Violons vers le ciel',{size:6,shimmer:.3,interval:'octave',tone:7000,pre:50,mix:.22}),
  I('cuivres','horn-glory','Cors en gloire',{size:6.5,shimmer:.2,interval:'quinte',tone:5000,pre:35,mix:.2}),
  I('choeur','choir-angels','Chœur angélique',{size:7,shimmer:.35,interval:'octave',tone:6500,pre:45,mix:.28}),
  I('harpe','harp-fairy','Harpe féerique',{size:5.5,shimmer:.4,interval:'quinte',tone:8000,pre:30,mix:.25}),
  I('cloches','celesta-star','Célesta étoilé',{size:6,shimmer:.45,interval:'deux octaves',tone:9000,pre:30,mix:.25})],
 chorus:[
  I('piano','piano-wide','Piano élargi',{rate:.3,depth:.15,mix:.12}),
  I('cordes','strings-ensemble','Pupitre plus fourni',{rate:.25,depth:.2,mix:.15}),
  I('choeur','choir-thick','Chœur plus nombreux',{rate:.35,depth:.3,mix:.2}),
  I('harpe','harp-dream','Harpe rêveuse',{rate:.4,depth:.25,mix:.18}),
  I('guitare','guitar-shimmer','Guitare chatoyante',{rate:.8,depth:.4,mix:.3}),
  I('nappes','pad-lush','Nappe soyeuse',{rate:.5,depth:.55,mix:.35})],
 tremolo:[
  I('piano','piano-pulse','Piano qui palpite',{div:'1/8',depth:.25,stereo:'volume'}),
  I('cordes','strings-pulse','Cordes pulsées',{div:'1/16',depth:.45,stereo:'volume'}),
  I('cloches','vibra-motor','Vibraphone à moteur',{div:'libre',rate:4.5,depth:.3,stereo:'volume'}),
  I('guitare','guitar-surf','Guitare surf',{div:'1/8T',depth:.5,stereo:'volume'}),
  I('nappes','pad-pulse','Nappe pulsée',{div:'1/8',depth:.6,stereo:'gauche-droite'})],
 gate:[
  I('cordes','strings-ostinato','Ostinato de cordes haché',{pattern:'doubles',depth:.75,smooth:6,len:.7,mix:1}),
  I('cuivres','brass-stabs','Cuivres syncopés',{pattern:'syncopé',depth:.85,smooth:5,len:.65,mix:1}),
  I('choeur','choir-pulse','Chœur haché',{pattern:'croches',depth:.7,smooth:12,len:.75,mix:1}),
  I('nappes','pad-trance','Nappe rythmique',{pattern:'trance',depth:.8,smooth:6,len:.6,mix:1})],
 autofilter:[
  I('piano','piano-underwater','Piano sous l’eau',{type:'passe-bas',freq:700,depth:.4,rate:.08,q:1.5}),
  I('cordes','strings-swell','Cordes qui respirent',{type:'passe-bas',freq:2500,depth:.35,rate:.12,q:.9}),
  I('choeur','choir-wind','Chœur dans le vent',{type:'passe-bande',freq:1200,depth:.5,rate:.15,q:1.5})],
 drive:[
  I('piano','piano-warm','Piano chaud',{amount:.06,tone:6000,mix:.3}),
  I('violoncelles','cello-grit','Violoncelle âpre',{amount:.15,tone:5000,mix:.3}),
  I('cuivres','brass-bite','Cuivres mordants',{amount:.18,tone:6500,mix:.35}),
  I('tambours','drums-weight','Tambours plus lourds',{amount:.25,tone:4500,mix:.4})],
 tape:[
  I('piano','piano','Piano sur bande',{drive:.2,warmth:.6,mix:.6}),
  I('cordes','strings','Cordes vintage',{drive:.15,warmth:.5,mix:.5}),
  I('choeur','voice','Voix sur bande',{drive:.18,warmth:.55,mix:.5})],
 lofi:[
  I('piano','piano-lofi','Piano lo-fi',{bits:10,tone:5000,mix:.3}),
  I('cloches','music-box','Boîte à musique usée',{bits:9,tone:4500,mix:.35})],
 vibrato:[
  I('piano','piano-detuned','Piano de cassette',{rate:.9,depth:.12}),
  I('cloches','music-box','Boîte à musique qui flotte',{rate:1.3,depth:.15})],
 widener:[
  I('piano','piano','Piano plus large',{width:.3,time:12}),
  I('cordes','strings','Cordes plus larges',{width:.4,time:16}),
  I('choeur','choir','Chœur plus large',{width:.5,time:18}),
  I('harpe','harp','Harpe plus large',{width:.4,time:12})],
 autopan:[
  I('harpe','harp-sway','Harpe qui se balance',{div:'1/1',depth:.2}),
  I('cloches','bells-sway','Cloches qui tournent',{div:'1/2',depth:.3})],
 transient:[
  I('piano','piano-soft','Piano adouci',{attack:-.35,sustain:.15,gain:0}),
  I('piano','piano-clear','Piano plus défini',{attack:.25,sustain:-.05,gain:-.5}),
  I('cordes','strings-bow','Attaque d’archet',{attack:.2,sustain:0,gain:-.5}),
  I('cordes','strings-pizz','Pizzicati nets',{attack:.4,sustain:-.2,gain:-1}),
  I('cuivres','brass-soft','Cuivres plus doux',{attack:-.25,sustain:.1,gain:0}),
  I('harpe','harp','Harpe articulée',{attack:.2,sustain:.1,gain:-.5}),
  I('tambours','drums-punch','Tambours percutants',{attack:.5,sustain:-.15,gain:-1.5})],
 peq:[
  I('piano','piano-clarity','Piano clair sans boue',{lowcut:35,f2:250,g2:-2,q2:1,f3:2500,g3:1,q3:.8,f4:10000,g4:1,q4:.7,output:-.5}),
  I('piano','piano-felt','Piano feutré plus présent',{f2:300,g2:-1.5,q2:1,f3:1800,g3:1.5,q3:.9,f4:9000,g4:-1,q4:.7,output:-.5}),
  I('violons','violins-silk','Violons soyeux',{lowcut:150,f2:500,g2:-1,q2:1,f3:2800,g3:-1,q3:1.2,r3:3,threshold:-28,f4:9000,g4:1.5,q4:.6,output:-.5}),
  I('violoncelles','cello-warm','Violoncelles chaleureux',{lowcut:45,f1:120,g1:1,q1:.8,f2:280,g2:-1.5,f3:1500,g3:1,q3:.9,f4:7000,g4:-1,output:-.5}),
  I('bois','woodwinds','Bois présents',{lowcut:120,f2:400,g2:-1,f3:3000,g3:1,f4:10000,g4:1,output:-.5}),
  I('cuivres','brass','Cuivres sans dureté',{lowcut:60,f2:350,g2:-1.5,f3:1500,g3:1,q3:1,f4:3500,r4:4,q4:1.5,threshold:-26,output:-.5}),
  I('choeur','choir','Chœur clair',{lowcut:120,f2:300,g2:-2,f3:3000,g3:1,f4:6500,r4:5,q4:1.5,threshold:-28,output:-.5}),
  I('harpe','harp','Harpe définie',{lowcut:60,f2:350,g2:-1.5,f3:2500,g3:1,f4:8000,g4:1.5,output:-.5}),
  I('cloches','celesta','Célesta sans piqûre',{lowcut:250,f3:3500,g3:-1.5,r3:3,threshold:-28,f4:9000,g4:1}),
  I('tambours','drums-film','Tambours de film',{lowcut:30,f1:60,g1:2,q1:.8,f2:400,g2:-3,f3:3000,g3:1,output:-1})],
 eq:[
  I('piano','piano','Piano clair',{cut:40,lowmid:-2,himid:1,high:.5}),
  I('violons','violins','Violons sans aigreur',{cut:150,lowmid:-1,himid:-1.5,high:1}),
  I('violoncelles','cellos','Violoncelles ronds',{cut:45,low:1,lowmid:-1.5,himid:1}),
  I('bois','woodwinds','Bois aérés',{cut:120,lowmid:-1,himid:1,high:.5}),
  I('cuivres','brass','Cuivres moelleux',{cut:60,lowmid:-1.5,himid:1,high:-1}),
  I('choeur','choir','Chœur aéré',{cut:120,lowmid:-2,himid:1,high:1}),
  I('harpe','harp','Harpe brillante',{cut:60,lowmid:-1.5,high:1.5})],
 studiocomp:[
  I('piano','piano-felt','Piano feutré égal',{threshold:-26,ratio:2.5,attack:20,release:250,knee:10,makeup:1}),
  I('violons','violin-solo','Violon solo présent',{threshold:-24,ratio:2.2,attack:30,release:300,knee:10,makeup:1}),
  I('violoncelles','cello','Violoncelle tenu',{threshold:-24,ratio:2,attack:35,release:350,knee:12,makeup:.5}),
  I('bois','woodwinds','Bois réguliers',{threshold:-22,ratio:1.8,attack:30,release:250,knee:10}),
  I('cuivres','brass','Cuivres tenus',{threshold:-20,ratio:2.5,attack:25,release:220,knee:8}),
  I('choeur','choir','Chœur stable',{threshold:-24,ratio:2,attack:40,release:400,knee:12,makeup:.5}),
  I('harpe','harp','Harpe égale',{threshold:-22,ratio:2,attack:25,release:220,knee:8}),
  I('tambours','taiko','Tambours puissants',{threshold:-18,ratio:4,attack:30,release:150,detect:'crête',scHP:60})],
 comp:[
  I('piano','piano','Piano régulier',{threshold:-24,ratio:2,makeup:0}),
  I('cordes','strings','Cordes maîtrisées',{threshold:-20,ratio:1.8,makeup:-1}),
  I('choeur','choir','Chœur stable',{threshold:-22,ratio:2,makeup:-1}),
  I('tambours','drums','Tambours contenus',{threshold:-18,ratio:4,makeup:-1})],
 exciter:[
  I('piano','piano','Piano plus aéré',{freq:6500,drive:.12,mix:.08}),
  I('violons','violins-air','Air des violons',{freq:7000,drive:.15,mix:.1}),
  I('choeur','choir-air','Souffle du chœur',{freq:7500,drive:.18,mix:.12}),
  I('harpe','harp','Harpe scintillante',{freq:6000,drive:.2,mix:.12})],
 phaser:[I('nappes','pad-slow','Nappe qui tourne',{rate:.05,depth:.5,fb:.25,mix:.25})]
};
// Instruments d'une piste → familles de réglages, de la plus précise à la plus large
const IDS={
 piano:['piano','pianodroit','pr_piano','pianofm'],
 violons:['vln1','vln2','pr_violins','pr_violin_solo','pr_legato_violin','fiddle'],
 violoncelles:['vc','cb','cbjazz','pr_cello_solo','pr_cellos','pr_legato_cello'],
 cordes:['vla','epicstrings'],
 cuivres:['herobrass','braam','tbfall','tbbuzz'],
 choeur:['epicchoir','siffleur'],
 harpe:['hp','harpeceltique','koto','dantranh','kalimba','cymbalum','psalterion'],
 guitare:['guit','guitf','guitelec','basselec'],
 cloches:['celesta','boite','vibra','marimba','glock','xylo','crotales','cloches','clochesmain','arbrecloches','glissglock','carillon','cristal','verre','vibarchet','balafon','steel'],
 tambours:['timp','taiko','toms','wartoms','tenors','epicdrum','grossecaisse','pr_bassdrum','epicperc','impact','trailerhit','marchsnare','cc','batterie','tambourcadre','darbouka','latines'],
 bois:['panflute','shakuhachi','ocarina','flbec']};
const NAMES=[[/piano|felt|feutr|keys|upright/i,'piano'],[/violin|violon|fiddle/i,'violons'],[/cello|violoncelle|contrebasse|double ?bass/i,'violoncelles'],[/string|cordes|viola|alto/i,'cordes'],
 [/harp|harpe|koto|guzheng|zither|cithare/i,'harpe'],[/choir|chœur|choeur|voice|voix|vocal|chant/i,'choeur'],[/horn|\bcor\b|cors|trumpet|trompette|trombone|tuba|brass|cuivre/i,'cuivres'],
 [/flute|flûte|oboe|hautbois|clarinet|bassoon|basson|woodwind|bois/i,'bois'],[/celesta|célesta|glock|bell|cloche|music ?box|mallet|vibra|marimba/i,'cloches'],
 [/drum|taiko|timpan|timbale|tom|perc/i,'tambours'],[/guitar|guitare/i,'guitare'],[/pad|nappe|drone|synth/i,'nappes']];
const FAM={cordes:'cordes',bois:'bois',cuivres:'cuivres',voix:'choeur',synthe:'nappes',pincees:'harpe',percu:'tambours'};
export function targetsOf(instrument){
 if(!instrument||instrument.missing)return [];
 let t=Object.keys(IDS).find(k=>IDS[k].includes(instrument.id));
 if(!t)t=NAMES.find(([r])=>r.test(instrument.nom||''))?.[1];
 if(!t)t=FAM[instrument.fam];
 if(!t)return [];
 return (t==='violons'||t==='violoncelles')?[t,'cordes']:[t];
}
export function effectPresets(type){
 const base=defaultParams(type),tags=TAGS[type]||{};
 const list=[P('default','Réglage initial',base),...(BANK[type]||[]).map(x=>({...x,...(tags[x.id]?{for:tags[x.id]}:{})})),...(INST[type]||[])];
 return list.map(x=>({...x,params:JSON.parse(JSON.stringify({...base,...x.params})),...(x.for?{for:[...x.for]}:{})}));
}
// Cahier « niveau, dynamique et relief » (lot 5) : profil EQ léger « Relief & Présence » des banques acoustiques
// de base (cordes, piano, vents, chœurs) : assise 220 Hz, creux anti-carton 480 Hz, cloche de présence 3,5 kHz.
// Identifiant « ip_ » : remplacé d'un préréglage à l'autre et retiré par « Origine », comme les autres effets
// posés par un préréglage d'instrument ; les effets posés soi-même ne sont jamais touchés.
const RELIEF_FAMS = ['cordes', 'bois', 'cuivres', 'voix', 'claviers'];
export function presenceReliefFx(){
 return [{ id: 'ip_relief', type: 'peq', on: true, params: { f1: 220, g1: 1.5, q1: .9, f2: 480, g2: -1.2, q2: 1.4, f3: 3500, g3: 2.2, q3: 1.1 } }];
}
export function wantsPresenceRelief(I){
 return !!I && !I.pack && !I.stack && RELIEF_FAMS.includes(I.fam);
}
// Ordre d'affichage pour une piste : d'abord ses réglages, puis les généraux, puis les autres instruments
export function presetGroups(type,instrument){
 const all=effectPresets(type),mine=targetsOf(instrument),groups=[];
 const own=all.filter(p=>p.for?.some(f=>mine.includes(f))).sort((a,b)=>mine.indexOf(a.for.find(f=>mine.includes(f)))-mine.indexOf(b.for.find(f=>mine.includes(f))));
 if(own.length)groups.push({id:'mine',label:'Pour '+(instrument?.nom||TARGETS[mine[0]]),presets:own});
 groups.push({id:'general',label:'Général',presets:all.filter(p=>!p.for)});
 for(const k of Object.keys(TARGETS)){const l=all.filter(p=>p.for?.[0]===k&&!own.includes(p));if(l.length)groups.push({id:k,label:TARGETS[k],presets:l});}
 return groups;
}


