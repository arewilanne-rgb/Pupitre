// 3.26.28 : lecture légère = une couche de nuance par note (même niveau en puissance), export intact ;
// garde de stabilité : coupures persistantes après agrandissement du tampon → lecture légère tout de suite ;
// « Vérifier les effets » : réverbération de la console + salles de pistes → correction proposée (hors Tout corriger)
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const server=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--autoplay-policy=no-user-gesture-required']});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');await page.waitForTimeout(1500);
const r=await page.evaluate(async()=>{const PV=await import('/js/performance-voice.js'),A=await import('/js/audio.js'),st=await import('/js/state.js'),AU=await import('/js/daw/fx-audit.js'),T=await import('/js/daw/templates.js'),E=await import('/js/daw/engine.js'),S=await import('/js/daw/song.js');const out={};const wait=ms=>new Promise(r=>setTimeout(r,ms));
 // 1. une note à deux couches de nuance (piano, nuance entre les deux centres)
 const ctx=new AudioContext();const buf=ctx.createBuffer(2,ctx.sampleRate*2,ctx.sampleRate);for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(let i=0;i<d.length;i++)d[i]=Math.sin(i*.03)*.2*Math.exp(-i/30000);}
 const note=(light)=>{PV.setLightPerformance(light);let sources=0;const orig=ctx.createBufferSource.bind(ctx);ctx.createBufferSource=()=>{sources++;return orig();};
  const v={out:ctx.createGain()};v.out.connect(ctx.destination);const region=k=>({id:k,root:60,art:'sus',tune:0});
  const choices=[0,1].map(i=>({region:region(i+1),sample:{buf},centres:[.3,.8],index:i,weight:i?.4:.6}));
  PV.nativeVoice(ctx,v,choices,{decay:true,profile:{kind:'piano'}},'test',62,ctx.currentTime+.5,1,.55,{bus:'t'+Math.random()},(vv,s)=>{vv.nodes=s;});
  ctx.createBufferSource=orig;return sources;};
 const before=PV.performanceMetrics.lightLayers||0;out.normal=note(false);out.light=note(true);out.saved=(PV.performanceMetrics.lightLayers||0)-before;PV.setLightPerformance(false);
 // niveau : la couche gardée reçoit la somme en puissance des poids (cos² + sin² = 1)
 // 2. garde de stabilité : coupures qui continuent pendant le morceau après l'agrandissement → légère tout de suite
 A.setEngine('synth');st.update(pr=>{const s=S.emptySong(null);const t=S.newTrack('vc','Vc');t.clips=[S.newClip(0,8,[{m:48,t:0,d:4,v:.8}])];s.tracks=[t];s.bars=8;pr.song=s;});
 A.configureOutput({platform:'android',mode:'auto',autoStable:false});const c=A.ensureAudio();const box={n:0};Object.defineProperty(c,'playbackStats',{configurable:true,get:()=>({underrunEvents:box.n})});
 A.setLightPlayback('off');A.setLightPlayback('auto');await E.playSong(st.state.project.song,st.state.project.bpm,0);await wait(300);
 A.playbackHealthForTests();box.n=3;A.playbackHealthForTests();out.pending=A.outputInfo().autoStable&&A.outputInfo().requestedLatencyHint===0.1;out.lightBefore=A.lightPlayback().auto;
 box.n=8;A.playbackHealthForTests();out.lightNow=A.lightPlayback().auto;E.stopSong();A.setLightPlayback('off');A.setLightPlayback('auto');await wait(600);A.playbackHealthForTests();await wait(150);A.configureOutput({mode:'auto',autoStable:false});
 // 3. modèle Néo-classique : réverbération de la console sur des pistes qui ont déjà leur salle
 const tpl=T.templateSong('neoclassique');st.update(pr=>{pr.song=tpl.song;pr.fx=tpl.fx;});
 const a=AU.auditMix(st.state.project.song,st.state.project),fix=a.issues.find(i=>i.fix?.kind==='console-reverb-off');out.console={found:!!fix,bulk:fix?.fix.bulk};
 if(fix)st.update(pr=>AU.applyAuditFix(pr,fix.fix));out.console.off=st.state.project.fx.reverb.on===false;out.console.after=AU.auditMix(st.state.project.song,st.state.project).issues.some(i=>i.fix?.kind==='console-reverb-off');
 return out;});
console.log(JSON.stringify(r));
const ok=r.normal===2&&r.light===1&&r.saved===1&&r.pending&&r.lightBefore===false&&r.lightNow===true&&r.console.found&&r.console.bulk===false&&r.console.off&&!r.console.after&&!errors.length;
console.log(ok?'PASS lecture légère et garde':'FAIL lecture légère et garde',errors);await browser.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


