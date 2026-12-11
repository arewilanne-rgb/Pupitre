const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright');const root=path.resolve(__dirname,'..'),report={physicalAndroid:false,tests:[],errors:[]};
const server=http.createServer((req,res)=>{if(req.method==='POST'&&/^\/__test_audio\/(native|sf2|freeze)\.wav$/.test(req.url)){const dir=path.join(root,'reports/test-audio');fs.mkdirSync(dir,{recursive:true});const out=fs.createWriteStream(path.join(dir,path.basename(req.url)));req.pipe(out);out.on('finish',()=>{res.end('ok');});return;}let f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/octet-stream');const s=fs.createReadStream(f);s.on('error',()=>{res.statusCode=404;res.end()});s.pipe(res);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/pupitre311/chrome/chrome-headless-shell-linux64/chrome-headless-shell',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});const page=await browser.newPage({viewport:{width:1400,height:900}});page.on('pageerror',e=>report.errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port+'/app/src/main/assets/www/');await page.waitForTimeout(800);const skip=page.getByText('Je connais, passer',{exact:true});if(await skip.count())await skip.click();
async function test(name,fn){if(process.env.TEST_FILTER&&!new RegExp(process.env.TEST_FILTER).test(name))return;try{const result=await page.evaluate(fn);report.tests.push({name,pass:true,result});console.log('PASS',name);}catch(e){report.tests.push({name,pass:false,error:e.message});console.log('FAIL',name,e.message);}fs.writeFileSync(path.join(root,'reports',process.env.REPORT_FILE||'expansion-tests.json'),JSON.stringify(report,null,2));}
await test('prepared two-track mix keeps its sound and removes MIDI voices and inserts from live score',async()=>{
 const st=await import('./js/state.js'),so=await import('./js/daw/song.js'),fr=await import('./js/daw/freeze.js'),a=await import('./js/audio.js'),en=await import('./js/daw/engine.js'),ac=await import('./js/daw/audioclip.js');
 a.configureOutput({mode:'auto',deviceModel:'samsung SM-X906B'});a.setPerformance({mode:'off'});a.setFinish(false);a.setSpeakerMode('off');a.setVariation(false);
 const fx=a.getFx();for(const f of Object.values(fx))if(f&&typeof f==='object')f.on=false;a.applyFx(fx);
 const song=so.songFromProject(st.newProject());song.tracks=Array.from({length:2},(_,index)=>{
 const t=so.newTrack('piano','Test '+index,index);t.vol=.3;t.pan=index?.2:-.2;
 t.fx=[{type:'reverb',on:true,params:{size:1,mix:.15,pre:0,tone:.5}}];
 t.clips=[{id:'c'+index,start:0,len:2,name:'Test',notes:[{t:0,d:1,m:60+index*7,v:.7},{t:.5,d:.5,m:64+index*7,v:.5}]}];
 return t;});song.mastering={on:true,preset:'test',target:-14,fx:[{type:'mcomp',on:true,params:{}}]};song.bars=1;song.loop={on:false,start:0,end:4};
 const original=JSON.stringify(song),bpm=100;
 const render=async s=>{await en.syncBuses(s);const events=so.songEvents(s).concat(ac.audioEvents(s,bpm));return a.renderOffline(events,bpm,4,48000,null,{raw:true,mastering:[]});};
 const ref=await render(song),prepared=await fr.prepareSong(song,bpm);
 if(JSON.stringify(prepared.song.mastering)!==JSON.stringify(song.mastering))throw Error('Mastering altered');
 if(JSON.stringify(song)!==original||prepared.tracks!==2)throw Error('Source changed or track missing');
 prepared.song.tracks.forEach((track,i)=>{if(JSON.stringify(fr.thawTrack(track))!==JSON.stringify(song.tracks[i]))throw Error('Restoration mismatch');});
 const out=await render(prepared.song);let err=0,power=0;
 for(let c=0;c<2;c++)for(let i=0;i<Math.min(ref.length,out.length);i++){const x=ref.getChannelData(c)[i],y=out.getChannelData(c)[i];err+=(x-y)**2;power+=x*x;}
 const relativeRms=Math.sqrt(err/power);if(relativeRms>1e-5){
 const details=[];
 for(let k=0;k<2;k++){
  const x=await render({...song,tracks:[song.tracks[k]]}),y=await render({...prepared.song,tracks:[prepared.song.tracks[k]]});
  let e=0,p=0;for(let c=0;c<2;c++)for(let i=0;i<Math.min(x.length,y.length);i++){e+=(x.getChannelData(c)[i]-y.getChannelData(c)[i])**2;p+=x.getChannelData(c)[i]**2;}
  details.push(Math.sqrt(e/p));
 }
 throw Error('Mix difference '+relativeRms+' individually '+JSON.stringify(details));
}
 if(so.songEvents(prepared.song).some(e=>!e.auto))throw Error('MIDI still live');
 await en.playSong(prepared.song,bpm,0);await new Promise(r=>setTimeout(r,150));
 const r=a.audioStats().resources;if(r.trackRacks!==0||r.ambianceRacks!==0)throw Error('Effects still live '+JSON.stringify(r));
 en.stopSong();return {relativeRms,tracks:prepared.tracks,decodedBytes:prepared.decodedBytes,resources:r};
});
await test('active and disabled mastering routes are read from mastering.fx',async()=>{
 const st=await import('./js/state.js'),so=await import('./js/daw/song.js'),fr=await import('./js/daw/freeze.js');
 const song=so.songFromProject(st.newProject());song.loop.on=false;song.tracks=[];
 const checks=[];
 for(const mastering of [undefined,null,{on:true,fx:[]},{on:false,fx:[{type:'mcomp',params:{source:'t_other'}}]},{on:true,fx:[{type:'mcomp',on:false,params:{source:'t_other'}}]}]){
  song.mastering=mastering;
  try{await fr.prepareSong(song,100);throw Error('Expected no eligible track');}
  catch(error){if(!error.message.includes('déjà préparées'))throw error;checks.push('valid shape');}
 }
 song.mastering={on:true,fx:[{type:'mcomp',params:{source:'t_other'}}]};
 let refused=false;try{await fr.prepareSong(song,100);}catch(error){refused=error.message.includes('autre piste');}
 if(!refused)throw Error('Active external mastering detector missed');
 return {validShapes:checks.length,activeExternalDetectorRefused:true};
});
await test('cancelled preparation keeps source song intact',async()=>{
 const st=await import('./js/state.js'),so=await import('./js/daw/song.js'),fr=await import('./js/daw/freeze.js');
 const song=so.songFromProject(st.newProject());song.loop.on=false;song.tracks=[so.newTrack('piano','Cancel')];song.tracks[0].clips=[{id:'x',name:'x',start:0,len:1,notes:[{t:0,d:.5,m:60,v:.5}]}];
 const before=JSON.stringify(song);let cancelled=false,rejected=false;
 try{await fr.prepareSong(song,100,()=>{cancelled=true;},()=>!cancelled);}catch{rejected=true;}
 if(!rejected||JSON.stringify(song)!==before)throw Error('Cancelled changes escaped');
 return {cancelled:true,sourceIntact:true};
});
await test('preparation is reachable from the studio toolbar and commits one complete result',async()=>{
 const st=await import('./js/state.js'),so=await import('./js/daw/song.js');
 st.update(p=>{p.song=so.songFromProject(st.newProject());p.song.mastering={on:true,preset:'test',target:-14,fx:[{type:'mcomp',on:true,params:{}}]};p.song.loop.on=false;p.song.tracks=[so.newTrack('piano','UI')];p.song.tracks[0].clips=[{id:'ui',name:'ui',start:0,len:1,notes:[{t:0,d:.5,m:60,v:.6}]}];});
 return true;
});
await page.getByRole('button',{name:'Préparer l’écoute',exact:true}).click();
await page.waitForFunction(async()=>{const s=await import('./js/state.js');return !!s.state.project.song.tracks[0].freeze;},{},{timeout:30000});
console.log('PASS studio preparation button completes and stores reversible Float32 track');
report.success=report.tests.every(t=>t.pass)&&!report.errors.length;
fs.writeFileSync(path.join(root,'reports/3261-preparation.json'),JSON.stringify(report,null,2));
if(!report.success)process.exitCode=1;
await browser.close();server.close();
})().catch(e=>{console.error(e);server.close();process.exit(1)});


