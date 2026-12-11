// 3.28.3 : « Banque seule ou dans le morceau ? » : deux rendus d'une piste (sans / avec traitement), même volume ;
// fiche technique des banques ; vérification des effets : console colorée et compression empilée.
const fs=require('fs'),path=require('path'),http=require('http');
const {chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const root=path.resolve(__dirname,'..'),www=path.join(root,'app/src/main/assets/www'),base=path.join(root,'build/base-assets');
const server=http.createServer((req,res)=>{const rel=decodeURIComponent(req.url.split('?')[0]);
 if(rel==='/test.html'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><html lang="fr"><link rel="stylesheet" href="/css/app.css"><body><div id="app"></div></body></html>');}
 const file=[path.join(www,rel),path.join(base,rel)].find(p=>fs.existsSync(p)&&fs.statSync(p).isFile());if(!file){res.statusCode=404;return res.end('missing');}
 res.setHeader('Content-Type',rel.endsWith('.js')?'text/javascript':rel.endsWith('.css')?'text/css':rel.endsWith('.json')?'application/json':'application/octet-stream');fs.createReadStream(file).pipe(res);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 const page=await browser.newPage({viewport:{width:980,height:780}});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port+'/test.html');
 const r=await page.evaluate(async()=>{
  const A=await import('/js/audio.js'),st=await import('/js/state.js'),S=await import('/js/daw/song.js'),E=await import('/js/daw/engine.js'),C=await import('/js/daw/compare-ui.js'),FX=await import('/js/fx.js'),AU=await import('/js/daw/fx-audit.js'),B=await import('/js/bank-config.js'),imp=await import('/js/bank-import.js'),w=await import('/js/wav.js'),I=await import('/js/instruments.js'),SM=await import('/js/samples.js');
  A.setEngine('hd');st.updateSettings(s=>{s.tutorialDone=true;s.autoClean=false;});await SM.loadManifest();const out={};
  // morceau : piano (son fourni) avec effets de piste, console « Film épique », mastering
  const song=S.emptySong(null),t=song.tracks[0];t.inst='piano';t.name='Piano';
  t.clips=[S.newClip(0,16,Array.from({length:12},(_,i)=>({m:[60,64,67,72][i%4],t:i,d:1,v:.7})))];
  t.fx=[{id:'f1',type:'abyss',on:true,params:{mix:.4}},{id:'f2',type:'drive',on:true,params:{amount:.4,tone:5000,mix:.6}}];
  song.mastering={on:true,preset:'',target:-14,fx:[{id:'m1',type:'glue',on:true,params:{}},{id:'m2',type:'mbcomp',on:true,params:{}},{id:'m3',type:'mlimit',on:true,params:{}}]};
  const film=FX.presetFx('film');film.reverb={...film.reverb,on:false};
  st.update(p=>{p.song=song;p.bpm=100;p.fx=film;});A.applyFx(film);await E.syncBuses(st.state.project.song);
  const res=await C.renderComparison(st.state.project.song,t.id,100);
  const dB=b=>{let e=0,n=0;for(let c=0;c<b.numberOfChannels;c++){const d=b.getChannelData(c);for(const x of d){e+=x*x;n++;}}return 10*Math.log10(e/n+1e-12);};
  // après égalisation, les deux versions ont le même volume ; leurs timbres diffèrent nettement
  const M=await import('/js/daw/automaster.js'),la=M.analyzeBuffer(res.A).lufs+20*Math.log10(res.ga),lb=M.analyzeBuffer(res.B).lufs+20*Math.log10(res.gb);out.levelGap=+(la-lb).toFixed(2); // volume intégré BS.1770
  const corr=(x,y)=>{const a=x.getChannelData(0),b=y.getChannelData(0),n=Math.min(a.length,b.length);let s=0,ea=0,eb=0;for(let i=0;i<n;i++){s+=a[i]*b[i];ea+=a[i]*a[i];eb+=b[i]*b[i];}return s/Math.sqrt(ea*eb+1e-20);};
  out.corr=+corr(res.A,res.B).toFixed(3);out.events=[res.eventsA,res.eventsB];
  // A ne contient ni la saturation ni la réverbération : la queue après la dernière note est courte
  const tail=b=>{const d=b.getChannelData(0),from=Math.floor((12*0.6+0.6)*44100);let e=0;for(let i=from;i<Math.min(d.length,from+44100);i++)e+=d[i]*d[i];return 10*Math.log10(e+1e-20);};
  out.tailA=+tail(res.A).toFixed(1);out.tailB=+tail(res.B).toFixed(1);
  out.proc=C.processingOf(st.state.project.song,t,st.state.project);
  // le rendu sans console n'a pas laissé la console coupée pour l'export suivant
  const ex=await A.renderOffline(S.songEvents({...st.state.project.song,tracks:[t]},{from:0,to:4}),100,4,22050,null,{mastering:[],raw:true,tailSeconds:.2}),ex2=await A.renderOffline(S.songEvents({...st.state.project.song,tracks:[t]},{from:0,to:4}),100,4,22050,null,{mastering:[],raw:true,tailSeconds:.2,console:false});
  out.consoleBack=Math.abs(dB(ex)-dB(ex2))>0.3||corr(ex,ex2)<0.99;
  // vérification des effets
  const a=AU.auditMix(st.state.project.song,st.state.project),texts=a.issues.map(i=>i.fix?.kind).filter(Boolean);
  out.audit=texts;st.update(p=>AU.applyAuditFix(p,a.issues.find(i=>i.fix?.kind==='console-color-off').fix));const fx2=FX.normalizeFx(st.state.project.fx);out.colorOff=!fx2.chorus.on&&!fx2.drive.on&&fx2.comp.on;
  // fiche technique : un seul son étiré, une nuance, sons courts
  const ctx=new OfflineAudioContext(1,22050,44100),b=ctx.createBuffer(1,22050,44100);for(let i=0;i<b.length;i++)b.getChannelData(0)[i]=.2*Math.sin(i*.05);
  const xml='<DecentSampler name="Archets courts"><groups><group><sample path="tone.wav" rootNote="60" loNote="36" hiNote="84"/></group></groups></DecentSampler>';
  const r=await imp.installAnyBank({name:'Archets courts.dspreset',size:xml.length,arrayBuffer:async()=>new TextEncoder().encode(xml).buffer,resolveSample:async()=>w.encodeWav(b)});
  const J=I.inst(r.meta.instruments[0].id);J.fam='cordes';const ts=B.techSheet(J,SM.sampleMeta(J.sample));out.tech={score:ts.score,w:ts.warnings.map(x=>x.k),roots:ts.roots,layers:ts.layers};
  return out;});
 console.log(JSON.stringify(r));
 const ok=Math.abs(r.levelGap)<0.1&&r.corr<0.9&&r.tailB-r.tailA>10&&r.proc.some(x=>/effets de piste/.test(x))&&r.proc.some(x=>/console du morceau : .*chorus/.test(x))&&r.proc.some(x=>/mastering/.test(x))&&r.consoleBack&&r.audit.includes('console-color-off')&&r.audit.includes('console-comp-soft')&&r.colorOff&&r.tech.score==='limitée'&&['single','layers','short'].every(k=>r.tech.w.includes(k))&&!errors.length;
 console.log(ok?'PASS comparaison et fiche technique':'FAIL comparaison et fiche technique',errors);await browser.close();server.close();process.exit(ok?0:1);
})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


