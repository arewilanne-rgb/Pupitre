const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict'),cp=require('child_process');
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www'),results=[];
const server=http.createServer((q,r)=>{const n=decodeURIComponent(q.url.split('?')[0]);if(n==='/test.html')return r.end('<body>Native sample preparation</body>');r.setHeader('Content-Type',n.endsWith('.js')?'text/javascript':'application/json');fs.createReadStream(path.join(www,n)).on('error',()=>r.end('{}')).pipe(r)});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
try{for(const scenario of ['prepared','join_in_progress','close_in_progress','submit_failure','codec','song_preload']){
 const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port+'/test.html');
 const result=await page.evaluate(async scenario=>{
  const {NativeAudioContext,RecordingTransport,BridgeTransport}=await import('/js/native-audio.js');
  const b64=u=>btoa(String.fromCharCode(...u));
  if(scenario==='codec'){
   const packets=[],transport=new BridgeTransport({engineSubmit:s=>{packets.push(s);return '';},engineAnalyser:()=>packets[0]});
   const bytes=new Uint8Array(16384);for(let i=0;i<bytes.length;i++)bytes[i]=(i*79)&255;
   const to=Object.getOwnPropertyDescriptor(Uint8Array.prototype,'toBase64'),from=Object.getOwnPropertyDescriptor(Uint8Array,'fromBase64');
   const fastAvailable=typeof bytes.toBase64==='function';transport.submit(bytes);const fastFloats=transport.analyser(0,4096);
   Object.defineProperty(Uint8Array.prototype,'toBase64',{configurable:true,value:undefined});Object.defineProperty(Uint8Array,'fromBase64',{configurable:true,value:undefined});
   try{transport.submit(bytes);const fallback=transport.analyser(0,4096);if(packets[0]!==packets[1]||new Uint8Array(fallback.buffer).some((v,i)=>v!==new Uint8Array(fastFloats.buffer)[i]))throw Error('codec bytes changed');}
   finally{if(to)Object.defineProperty(Uint8Array.prototype,'toBase64',to);else delete Uint8Array.prototype.toBase64;if(from)Object.defineProperty(Uint8Array,'fromBase64',from);else delete Uint8Array.fromBase64;}
   return {fastAvailable,bytesIdentical:true};
  }
  const t=new RecordingTransport(48000),c=new NativeAudioContext({},t),length=100003;
  const buf=c.createBuffer(2,length,48000);for(let ch=0;ch<2;ch++){const d=buf.getChannelData(ch);for(let i=0;i<length;i++)d[i]=.1*Math.sin(.1+.1*ch+i*(.13+.04*ch));}
  if(scenario==='song_preload'){
   const s=await import('/js/samples.js'),ins=await import('/js/instruments.js'),w=await import('/js/wav.js');await s.loadManifest();
   const wav=w.encodeWav(buf),fetchOld=window.fetch;window.fetch=(url,...args)=>String(url).includes('native-preload-fixture')?Promise.resolve(new Response(wav)):fetchOld(url,...args);
   s.addManifest({native_prepare_fixture:{keys:[60],mapped:true,defaultArt:'sus',regions:[{id:'r0',root:60,lokey:60,hikey:60,lovel:0,hivel:127,art:'sus',file:'native-preload-fixture.wav',frames:length,sampleRate:48000,channels:2,bitDepth:24}]}});
   ins.registerInstrument({id:'native_prepare_inst',sample:'native_prepare_fixture',nom:'Fixture',fam:'rares',range:[0,127],comfort:[48,84]});
   const events=[{inst:'native_prepare_inst',midi:60,beat:0,vel:.5}];
   await s.preloadEvents(c,events,{},0,false,0,{pin:false});if(c.healthStats().transfers.preparedBuffers)throw Error('instrument browsing copied native buffers');
   await s.preloadEvents(c,events,{},0,false,0,{pin:true});const sample=s.getSample('native_prepare_fixture','r0',true);if(!sample)throw Error('sample missing');
   const before=c.healthStats().transfers.synchronousBuffers,source=c.createBufferSource();source.buffer=sample.buf;
   if(c.healthStats().transfers.synchronousBuffers!==before||c.healthStats().transfers.preparedBuffers!==1)throw Error('preload did not warm selected native PCM');
   await c.close();return {selectedSamplePrepared:true,instrumentBrowsingExcluded:true};
  }
  if(scenario==='submit_failure'){let submits=0;const original=t.submit.bind(t);t.submit=data=>{if(++submits===3)throw Error('transfer fixture');original(data);};}
  const preparing=c.prepareBuffer(buf);
  if(scenario==='close_in_progress'||scenario==='submit_failure'){
   if(scenario==='close_in_progress')await c.close();let rejected=false;try{await preparing;}catch(e){rejected=e.name==='AbortError';}
   if(!rejected||c.healthStats().transfers.pending!==0)throw Error('preparation did not stop cleanly');await c.close();return {rejected,pending:0};
  }
  const duplicate=c.prepareBuffer(buf);if(duplicate!==preparing)throw Error('duplicate preparation');
  let source;
  if(scenario==='join_in_progress'){source=c.createBufferSource();source.buffer=buf;}
  await preparing;
  const messagesBefore=t.messages.length;
  if(!source){source=c.createBufferSource();source.buffer=buf;}
  source.connect(c.destination);source.start(0);c._flush();
  const log=t.log(),frames=Math.ceil(length/128)*128,expected=new Float32Array(frames*2);for(let ch=0;ch<2;ch++)expected.set(buf.getChannelData(ch),ch*frames);
  const encode=u=>{let text='';for(let i=0;i<u.length;i+=16384)text+=String.fromCharCode(...u.subarray(i,i+16384));return btoa(text);};
  const stats=c.healthStats().transfers;if(stats.pending||stats.preparedBuffers!==1||stats.synchronousBuffers||stats.encodedBytes!==length*2*4)throw Error('transfer accounting '+JSON.stringify(stats));
  const out={stats,messagesBefore,log:encode(log),expected:encode(new Uint8Array(expected.buffer)),frames};await c.close();return out;
 },scenario);
 if(result.log){const dir=path.resolve(__dirname,'../build/native-prepare-tests');fs.mkdirSync(dir,{recursive:true});const log=path.join(dir,scenario+'.bin'),pcm=path.join(dir,scenario+'.f32');fs.writeFileSync(log,Buffer.from(result.log,'base64'));
  cp.execFileSync(process.env.PWA_RENDER,[log,''+result.frames,pcm]);assert.ok(fs.readFileSync(pcm).equals(Buffer.from(result.expected,'base64')),'prepared PCM changed');delete result.log;delete result.expected;result.nativePCMExact=true;
 }
 results.push({scenario,pass:true,...result});await page.close();
 }
 console.log(JSON.stringify(results,null,2));if(process.env.RESULTS)fs.writeFileSync(process.env.RESULTS,JSON.stringify(results,null,2));
}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exit(1)});


