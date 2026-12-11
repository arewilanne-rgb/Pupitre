// 3.26.26 : compensation des aigus, réserve automatique, salle partagée, regroupement des réverbérations, fondus des clips
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const server=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');await page.waitForTimeout(1500);
const r=await page.evaluate(async()=>{const A=await import('/js/audio.js'),PR=await import('/js/fx-presets.js'),AU=await import('/js/daw/fx-audit.js'),st=await import('/js/state.js'),S=await import('/js/daw/song.js'),F=await import('/js/fxrack.js');const out={};
 // 1. perte mesurée de l'interpolation (44,1 kHz lus à 48 kHz) et correction du filtre
 const loss=async f=>{const N=44100,b=new AudioBuffer({length:N,sampleRate:44100,numberOfChannels:1}),d=b.getChannelData(0);for(let i=0;i<N;i++)d[i]=Math.sin(2*Math.PI*f*i/44100);const c=new OfflineAudioContext(1,48000,48000),s=c.createBufferSource();s.buffer=b;s.connect(c.destination);s.start();const y=(await c.startRendering()).getChannelData(0);let re=0,im=0,n=0;for(let i=2000;i<38000;i++){re+=y[i]*Math.cos(2*Math.PI*f*i/48000);im+=y[i]*Math.sin(2*Math.PI*f*i/48000);n++;}return 20*Math.log10(2*Math.hypot(re,im)/n);};
 const k=A.hfShelfCoefs(48000,1),c=new OfflineAudioContext(1,128,48000),iir=c.createIIRFilter(k.b.map(x=>x/k.a[0]),k.a.map(x=>x/k.a[0]));const fr=[1000,4000,8000,10000,12000,14000,16000];const mag=new Float32Array(fr.length),ph=new Float32Array(fr.length);iir.getFrequencyResponse(new Float32Array(fr),mag,ph);
 out.hf={};for(let i=0;i<fr.length;i++){const l=await loss(fr[i]);out.hf[fr[i]]={perte:+l.toFixed(2),apres:+(l+20*Math.log10(mag[i])).toFixed(2)};}
 // 2. réserve automatique
 A.ensureAudio();const was=A.transport.playing;A.transport.playing=true;A.injectHeadroomForTests(4);const h1=A.headroomDb();A.injectHeadroomForTests(2);const h2=A.headroomDb();for(let i=0;i<10;i++)A.injectHeadroomForTests(0.1);const h3=A.headroomDb();A.setAutoHeadroom(false);const h4=A.headroomDb();A.setAutoHeadroom(true);A.transport.playing=was;out.head=[h1,h2,h3,h4];
 // 3. salle partagée : la traîne suit la salle choisie, à l'export comme à l'écoute
 A.setEngine('synth');A.setTrackTone('tb',{rev:.6});
 const tail=async()=>{const buf=await A.renderOffline([{inst:'vc',midi:48,beat:0,dur:1,vel:.9,opts:{bus:'tb'}}],120,8,48000,null,{mastering:[],raw:true});const L=buf.getChannelData(0);let e=0,p=0;for(let i=0;i<L.length;i++)p=Math.max(p,Math.abs(L[i]));for(let i=Math.floor(2.2*48000);i<Math.floor(3.5*48000);i++)e+=L[i]*L[i];return {e:+e.toExponential(2),p:+p.toFixed(3)};};
 out.origin=await tail();const ad=PR.effectPresets('spaceverb').find(x=>x.id==='strings-adagio');await A.setSendRoom(ad.params);out.adagio=await tail();out.statsRoom=A.audioStats(false).sendRoom;await A.setSendRoom(null);out.back=await tail();A.setTrackTone('tb',null);
 // 4. regroupement : deux pistes avec chacune leur réverbération Studio
 const fx=(type,p={})=>({id:S.uid('fx'),type,on:true,params:{...F.defaultParams(type),...p}});
 st.update(pr=>{const s=S.emptySong(null);const a=S.newTrack('vc','Violoncelles'),b=S.newTrack('vla','Altos');a.fx=[fx('spaceverb',{mix:.3})];b.fx=[fx('spaceverb',{mix:.4})];s.tracks=[a,b];pr.song=s;});
 const before=AU.auditMix(st.state.project.song,st.state.project),pool=before.issues.find(i=>i.fix?.kind==='pool-reverbs');
 if(pool)st.update(pr=>AU.applyAuditFix(pr,pool.fix));const s2=st.state.project.song;out.pool={found:!!pool,bulk:pool?.fix.bulk,fx:s2.tracks.map(t=>t.fx.length),rev:s2.tracks.map(t=>+(t.tone?.rev||0).toFixed(3)),room:!!s2.sendRoom?.params,after:AU.auditMix(s2,st.state.project).issues.filter(i=>i.fix?.kind==='pool-reverbs').length};
 // 5. fichier projet : la salle partagée survit à l'enregistrement
 const PF=await import('/js/daw/projectfile.js');const bytes=PF.projectBytes(st.state.project),txt=typeof bytes==='string'?bytes:new TextDecoder().decode(bytes),back=PF.parseProject(txt);out.file=JSON.stringify(back.song.sendRoom?.params)===JSON.stringify(st.state.project.song.sendRoom.params);
 return out;});
console.log(JSON.stringify(r));
const hfOk=Object.entries(r.hf).every(([f,x])=>Math.abs(x.apres)<=0.35)&&r.hf[14000].perte<-2.5;
const headOk=r.head[0]===-1.5&&r.head[1]===-2.25&&r.head[2]===-1.75&&r.head[3]===0;
const roomOk=r.adagio.e>r.origin.e*1.5&&Math.abs(r.back.e-r.origin.e)/r.origin.e<0.25&&r.back.e<r.adagio.e/10&&r.statsRoom===true&&r.adagio.p<1.2;
const poolOk=r.pool.found&&r.pool.bulk===false&&r.pool.fx.every(n=>n===0)&&r.pool.rev.every(v=>v>0.2)&&r.pool.room&&r.pool.after===0;
const ok=hfOk&&headOk&&roomOk&&poolOk&&r.file&&!errors.length;
console.log({hfOk,headOk,roomOk,poolOk,errors});console.log(ok?'PASS son 3.26.26':'FAIL son 3.26.26');await browser.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


