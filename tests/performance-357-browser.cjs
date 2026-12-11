const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert');
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright');
const root=path.resolve(__dirname,'..'),www=path.join(root,'app/src/main/assets/www');
const server=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);if(u==='/bench.html'){r.setHeader('Content-Type','text/html');return r.end('<html><body>Mark real audio</body></html>');}const p=u==='/fixture.dspreset'?path.join(root,'tests/fixtures/decent/violin-experiments-1.0.1.dspreset'):u.startsWith('/media/')?path.join(root,'tests/fixtures/mark',u.slice(7)):path.join(www,u==='/'?'index.html':u);r.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.html')?'text/html':p.endsWith('.json')?'application/json':'application/octet-stream');fs.createReadStream(p).on('error',()=>{r.statusCode=404;r.end();}).pipe(r);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']}),page=await browser.newPage(),tests=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
const test=async(name,fn)=>{try{const result=await page.evaluate(fn);tests.push({name,pass:true,result});console.log('PASS',name,JSON.stringify(result));}catch(e){tests.push({name,pass:false,error:e.stack});console.log('FAIL',name,e.message);}};
try{await page.goto('http://127.0.0.1:'+server.address().port+'/bench.html');
await test('PCM worker preserves each Float32 bit for all supplied stereo files',async()=>{
 const {tryWorkerWave,waveWorkerStats}=await import('/js/pcm-decode-client.js');
 const {decodePcmWave}=await import('/js/pcm-wave.js');
 const results=[];
 for(const path of ['Aggressive Bows/Aggressive Bows G3.wav','Aggressive Bows/Ex. Aggressive Bows G3.wav','IRs/A Bit Roomy 2.wav']){
  const blob=await(await fetch('/media/'+path)).blob();
  const bytes=await blob.arrayBuffer();
  const baseline=decodePcmWave(bytes,(numberOfChannels,length,sampleRate)=>new AudioBuffer({numberOfChannels,length,sampleRate}));
  const result=await tryWorkerWave(blob,path);
  if(result?.sampleRate!==baseline.sampleRate || result.length!==baseline.length)throw Error('Format mismatch');
  for(let channel=0;channel<2;channel++){
   const a=new Uint32Array(baseline.getChannelData(channel).buffer), b=new Uint32Array(result.getChannelData(channel).buffer);
   if(!a.every((sample,i)=>sample===b[i]))throw Error('Channel mismatch '+channel);
  }
  results.push({frames:result.length,channels:2,sampleRate:result.sampleRate});
 }
 if(waveWorkerStats().completed!==3)throw Error('Worker did not run');
 return {results,worker:waveWorkerStats()};
});
await test('bank registration builds only indexes actually queried, including after replacement',async()=>{
 const s=await import('/js/samples.js'),idx=await import('/js/region-index.js');
 await s.loadManifest();
 const entry=()=>({mapped:true,defaultArt:'sus',regions:[{id:'r0',art:'sus',lokey:40,hikey:60,lovel:0,hivel:127}]});
 const entries=Object.fromEntries(Array.from({length:82},(_,i)=>['probe'+i,entry()]));
 const baseline=idx.regionIndexStats().builds;
 s.addManifest(entries);
 if(idx.regionIndexStats().builds!==baseline)throw Error('Eager indexing');
 if(s.regionPool('probe0',50,.5).length!==1)throw Error('Missing region');
 const replacement=entry();replacement.regions[0].hikey=45;
 s.addManifest({probe0:replacement});
 if(s.regionPool('probe0',50,.5).length)throw Error('Stale region');
 return {registered:82,eagerBuilds:0,buildsAfterTwoDistinctLookups:idx.regionIndexStats().builds-baseline};
});
await test('unsupported worker falls back to the caller without consuming source',async()=>{
 const b=new Blob([new Uint8Array(300000)]);
 const Native=window.Worker;
 try{window.Worker=class{constructor(){throw Error('Unavailable')}};
 const m=await import('/js/pcm-decode-client.js?blocked');
 if(await m.tryWorkerWave(b,'a.wav')!==null || (await b.arrayBuffer()).byteLength!==300000)throw Error('Lost fallback');
 return m.waveWorkerStats();
 }finally{window.Worker=Native;}
});
await test('export releases its own protected samples and retains live score pins',async()=>{
 const s=await import('/js/samples.js'),a=await import('/js/audio.js');
 const ctx=a.ensureAudio(),controller=new AbortController();
 const note=(inst,midi)=>({inst,midi,beat:0,dur:1,vel:.7,opts:{}});
 await s.preloadEvents(ctx,[note('piano',60)],{},0,false,0,{signal:controller.signal});
 const live=s.cacheInfo().pinned;
 if(live<1)throw Error('No live score protection');
 await a.renderOffline([note('vc',55),note('vc',64)],60,1,48000,null,{raw:true,mastering:[],tailSeconds:.2});
 const after=s.cacheInfo().pinned;
 if(after!==live)throw Error('Export replaced score pins');
 controller.abort();if(s.cacheInfo().pinned!==0)throw Error('Expired live pins');
 return {livePins:live,afterExport:after,afterAbort:s.cacheInfo().pinned};
});
await page.goto('http://127.0.0.1:'+server.address().port+'/');
await test('studio starts, compact diagnostic opens and full report retains history and timings',async()=>{
 const d=await import('/js/diagnostics.js');
 d.openDiagnostics();
 await new Promise(r=>setTimeout(r,600));
 const report=await d.diagnosticSnapshot();
 if(report.appVersion!=='3.25.7'||!report.playbackHistory||!report.audio.timings)throw Error('Incomplete export');
 if(!document.body.innerText.includes('RAM système disponible')||document.body.innerText.includes('"hardwareXrunsMeasured"'))throw Error('Diagnostic display');
 return {version:report.appVersion,fullHistoryAvailable:true};
});
if(errors.length || tests.some(t=>!t.pass))process.exitCode=1;
}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exit(1);});


