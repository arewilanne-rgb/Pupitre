// 3.26.29 : lecture légère : réverbérations d'insert remplacées par un envoi dans une salle partagée (une seule salle),
// rack complet rétabli à l'arrêt de la lecture légère, export intact ; diagnostic : résumé des effets du morceau
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const server=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--autoplay-policy=no-user-gesture-required']});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');await page.waitForTimeout(1500);
const r=await page.evaluate(async()=>{const A=await import('/js/audio.js'),st=await import('/js/state.js'),E=await import('/js/daw/engine.js'),S=await import('/js/daw/song.js'),F=await import('/js/fxrack.js'),D=await import('/js/diagnostics.js');const wait=ms=>new Promise(r=>setTimeout(r,ms));const out={};
 A.setEngine('synth');A.setLightPlayback('off');
 const fx=(type,p={})=>({id:S.uid('fx'),type,on:true,params:{...F.defaultParams(type),...p}});
 st.update(pr=>{const s=S.emptySong(null);s.tracks=['vc','vla','fl'].map((inst,i)=>{const t=S.newTrack(inst,'P'+i);t.clips=[S.newClip(0,4,[{m:55+i*4,t:0,d:4,v:.8}])];t.fx=[fx('peq'),fx('spaceverb',{mix:.3})];return t;});s.bars=4;pr.song=s;});
 const ids=st.state.project.song.tracks.map(t=>t.id);
 await E.playSong(st.state.project.song,st.state.project.bpm,0);await wait(400);
 out.normal=ids.map(id=>A.lightRackInfo(id));
 A.setLightPlayback('on');await wait(200);out.light=ids.map(id=>A.lightRackInfo(id));
 out.render=!!(await A.renderOffline([{inst:'vc',midi:48,beat:0,dur:1,vel:.8,opts:{bus:ids[0]}}],120,4,48000,null,{mastering:[],raw:true}));out.stillLight=A.lightRackInfo(ids[0]).light;
 A.setLightPlayback('off');await wait(200);out.back=ids.map(id=>A.lightRackInfo(id));E.stopSong();
 const snap=await D.diagnosticSnapshot();out.diag={v:snap.version,tracks:snap.project?.tracks?.length,fx:snap.project?.tracks?.[0]?.fx,audit:Array.isArray(snap.project?.audit?.issues),json:JSON.stringify(snap.project).length};
 return out;});
console.log(JSON.stringify(r));
const send=Math.sin(.3*Math.PI/2);
const ok=r.normal.every(x=>x.rack===2&&!x.light)&&r.light.every(x=>x.rack===1&&x.light&&Math.abs(x.send-send)<.05&&x.room)&&r.render&&r.stillLight&&r.back.every(x=>x.rack===2&&!x.light&&!x.room)&&r.diag.v===5&&r.diag.tracks===3&&r.diag.fx.includes('spaceverb')&&r.diag.audit&&!errors.length;
console.log(ok?'PASS salle de lecture légère':'FAIL salle de lecture légère',errors);await browser.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


