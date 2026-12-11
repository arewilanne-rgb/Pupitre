// Reproduction : vraie cartographie Bowed 01 (936 zones, étouffements), sons synthétiques partagés ; jeu au clavier simulé.
const fs=require('fs'),path=require('path'),http=require('http'),{chromium}=require((process.env.NM||process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES)+'/playwright');
const root=process.env.ROOT||path.resolve(__dirname,'..'),preset=process.env.PRESET||'01_Bowed Effigy.dspreset';
const server=http.createServer((q,r)=>{const url=decodeURIComponent(q.url.split('?')[0]);if(url==='/test'){r.setHeader('Content-Type','text/html');return r.end('<!doctype html><body><div id="app"></div></body>');}const f=path.join(root,url.startsWith('/fixtures/')?'tests/fixtures/bowed-effigy/'+url.slice(10):'app/src/main/assets/www/'+url);r.setHeader('Content-Type',url.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(f).on('error',()=>{r.statusCode=404;r.end();}).pipe(r);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(/warn|error/.test(m.type()))console.log('LOG',m.text().slice(0,200));});await page.goto('http://127.0.0.1:'+server.address().port+'/test');
const r=await page.evaluate(async({preset,scenario})=>{
 const ST=await import('/js/state.js'),D=await import('/js/decent.js'),S=await import('/js/decent-staged.js'),Z=await import('/js/zip-write.js'),W=await import('/js/wav.js'),A=await import('/js/audio.js'),I=await import('/js/instruments.js'),SM=await import('/js/samples.js');await ST.initStore();
 A.setEngine('hd');await SM.loadManifest();
 // Note-lifecycle test: supply ample simulated quota for the eight deduplicated synthetic sources.
 Object.defineProperty(navigator.storage,'estimate',{configurable:true,value:async()=>({quota:64*1073741824,usage:0})});
 const text=await(await fetch('/fixtures/'+encodeURIComponent(preset))).text(),doc=D.parseDecentXml(text),root=doc.documentElement;
 // chaque fichier de l'auteur → un des 8 sons synthétiques (6 s, boucle comme l'original), cartographie inchangée
 const paths=[...new Set([...root.querySelectorAll('sample')].map(s=>s.getAttribute('path')))],files=[{name:'x.dspreset',data:''}],c=new AudioContext();
 const waves=[];for(let k=0;k<8;k++){const b=c.createBuffer(2,288000,48000);for(let ch=0;ch<2;ch++){const d=b.getChannelData(ch);for(let i=0;i<d.length;i++)d[i]=.05*Math.sin(2*Math.PI*(110+k*30)*i/48000);}waves.push(W.encodeWav(b));}await c.close();
 paths.forEach((p,i)=>files.push({name:p,data:waves[i%8]}));
 for(const s of root.querySelectorAll('sample')){for(const k of ['end','loopStart','loopEnd','loopCrossfade','start'])if(s.hasAttribute(k)){const v=+s.getAttribute(k);s.setAttribute(k,String(Math.min(k==='end'?287999:k==='loopEnd'?280000:k==='loopCrossfade'?4800:k==='start'?24000:20000,v)));}}
 for(const g of root.querySelectorAll('group'))if(g.hasAttribute('start'))g.setAttribute('start','24000');
 for(const p of new Set([...root.querySelectorAll('binding[parameter="FX_IR_FILE"]')].map(x=>x.getAttribute('translationValue')))){if(!files.some(f=>f.name===p)){const ir=new AudioBuffer({length:4800,numberOfChannels:1,sampleRate:48000});ir.getChannelData(0)[100]=.5;files.push({name:p,data:W.encodeWav(ir)});}}
 files[0].data=new XMLSerializer().serializeToString(doc);
 const t0=performance.now(),res=await S.installDecentStaged(new File([await Z.zipBlob(files)],'Bowed.dslibrary')),out={installMs:Math.round(performance.now()-t0),instruments:res.meta.instruments.map(x=>x.nom)};
 const legato=res.meta.instruments.find(x=>/Legato/.test(x.nom))||res.meta.instruments[0];out.inst=legato.nom;
 const ctx=A.ensureAudio();await ctx.resume();A.setBusParams('bw',{gain:1,pan:0});
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),notes=[],late=[];
 const press=(m,v=.7)=>{const t=performance.now(),rel=A.holdNote(legato.id,m,v,{bus:'bw'});return rel;};
 // préchargement des hauteurs jouées (comme le clavier ouvert)
 if(!scenario.includes('cold')){const pitches=[55,57,59,60,62,64,67];await SM.preloadEvents(ctx,pitches.flatMap(m=>[.3,.7,.95].map(vel=>({inst:legato.id,midi:m,beat:0,dur:2,vel,opts:{bus:'bw'}}))),{},0,true,0,{pin:false});}
 if(scenario.includes('slow')){window.reviewSlowSequence=0;const ab=Blob.prototype.arrayBuffer;Blob.prototype.arrayBuffer=function(){return new Promise(r=>setTimeout(r,120+(++window.reviewSlowSequence%4)*60)).then(()=>ab.call(this));};}
 A.audioStats(false);const st0=A.audioStats(false).late;
 const stuck=async label=>{await wait(scenario.includes('slow')?4000:1800);const n=A.activeVoices();let sound=0;try{const an=ctx.createAnalyser();}catch(_){}out[label]=n;if(n)A.silence(0.01);await wait(100);};
 // A. phrase liée : la note suivante enfoncée avant de relâcher la précédente
 {let prev=null;for(const m of [60,62,64,62,60]){const r=press(m);await wait(350);if(prev)prev();await wait(30);prev=r;}await wait(300);prev();await stuck('A_legatoPhrase');}
 // B. trille rapide avec chevauchements
 {let prev=null;for(let i=0;i<14;i++){const r=press(i%2?62:60,.6);await wait(70);if(prev)prev();prev=r;}await wait(60);prev();await stuck('B_trill');}
 // C. accord : trois touches presque ensemble, relâchées dans le désordre
 {const a=press(60),b=press(64),c2=press(67);await wait(600);b();a();c2();await stuck('C_chord');}
 // D. relâcher dans le désordre : la première note (déjà étouffée) relâchée après la seconde
 {const a=press(60);await wait(300);const b=press(62);await wait(300);b();await wait(200);a();await stuck('D_reverseRelease');}
 // E. même note rejouée vite
 {for(let i=0;i<6;i++){const r=press(60,.5+.08*i);await wait(90);r();await wait(40);}await stuck('E_repeat');}
 // F. relâchement pendant l'attaque (note très courte)
 {for(const m of [57,59,60,62]){const r=press(m);await wait(15);r();await wait(50);}await stuck('F_shortTaps');}
 {const S=A.audioStats(false);out.lateStats=S.late;out.caughtUp=S.caughtUp||0;out.coldNotes=S.coldNotes||0;out.loops={trimmed:S.mappedLoops.trimmed,trimmedMB:+(S.mappedLoops.trimmedBytes/1048576).toFixed(1),copiedMB:+(S.mappedLoops.copiedBytes/1048576).toFixed(1)};}
 return out;},{preset,scenario:process.env.SCEN||''});
const passed=['A_legatoPhrase','B_trill','C_chord','D_reverseRelease','E_repeat','F_shortTaps'].every(k=>r[k]===0)&&!errors.length;const report={physicalAndroid:false,originalBowedAudio:false,scenario:process.env.SCEN||'warm',result:r,errors,success:passed};const dir=path.join(root,'reports/review-claude-3.29.10');fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'stuck-'+(process.env.SCEN||'warm')+'.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));await browser.close();server.close();if(!passed)process.exitCode=1;})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


