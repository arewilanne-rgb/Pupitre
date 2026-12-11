// Compare the original 3.29.9 preparation and the trim in BOTH real renderers.
// This checks PCM preservation; it is not a physical tablet timing measurement.
const fs=require('fs'),path=require('path'),http=require('http'),cp=require('child_process'),{chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'reports/review-claude-3.29.10'),tmp=path.join(root,'build/claude-review'),results=[];fs.mkdirSync(tmp,{recursive:true});
const server=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);if(u==='/test'){r.setHeader('Content-Type','text/html');return r.end('<body>PCM trim comparison</body>');}const file=u.startsWith('/baseline/')?path.join(root,'tests/fixtures/claude-review-3299',u.slice(10)):path.join(root,'app/src/main/assets/www',u);r.setHeader('Content-Type','text/javascript');fs.createReadStream(file).on('error',()=>r.end('{}')).pipe(r);});
const cases=[{frames:645377,loopStart:40212,loopEnd:171024,loopCrossfade:24000,offset:120000},{frames:575202,loopStart:40212,loopEnd:148438,loopCrossfade:24000,offset:12000},{frames:553702,loopStart:56684,loopEnd:136010,loopCrossfade:48000,offset:0}].flatMap((r,i)=>[.5,1,2**(5/12)].map(rate=>({...r,rate,name:'Bowed '+(i+1)+' rate '+rate,sampleRate:48000}))).concat([{frames:645377,loopStart:40212,loopEnd:171024,loopCrossfade:24000,offset:120000,rate:1.01,sampleRate:96000,name:'96kHz source, 48kHz output'}]);
const metrics=(a,b)=>{let se=0,sr=0,peak=0;for(let i=0;i<a.length;i++){const d=a[i]-b[i];se+=d*d;sr+=a[i]*a[i];peak=Math.max(peak,Math.abs(d));}return{rmsRelativeDB:10*Math.log10(Math.max(se,1e-30)/Math.max(sr,1e-30)),peak,bitExact:Buffer.from(a.buffer,a.byteOffset,a.byteLength).equals(Buffer.from(b.buffer,b.byteOffset,b.byteLength))};};
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port+'/test');
for(const p of cases){try{const data=await page.evaluate(async p=>{
 const Old=await import('/baseline/mapped-loop.js'),New=await import('/js/mapped-loop.js'),N=await import('/js/native-audio.js'),frames=144000,rate=48000;
 const enc=bytes=>{let s='';for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(s);};const outputs=[];
 for(const native of [false,true])for(const trim of [false,true]){
  const rec=native?new N.RecordingTransport(rate):null,c=native?new N.NativeAudioContext({},rec):new OfflineAudioContext(2,frames,rate),raw=c.createBuffer(2,p.frames,p.sampleRate);
  for(let ch=0;ch<2;ch++){const d=raw.getChannelData(ch);for(let i=0;i<d.length;i++)d[i]=.2*Math.sin(i*(.0137+ch*.002))+.03*Math.sin(i*.071);}
  const prepared=(trim?New:Old).mappedLoop(c,raw,{...p,loopMode:'loop_continuous'}),src=c.createBufferSource();src.buffer=prepared.buffer;src.loop=true;src.loopStart=prepared.start/p.sampleRate;src.loopEnd=prepared.end/p.sampleRate;src.playbackRate.value=p.rate;src.connect(c.destination);src.start(.01,(p.offset-(prepared.base||0))/p.sampleRate);src.stop(2.7);
  if(native){c._flush();outputs.push({native:true,trim,bytes:prepared.buffer.length*8,log:enc(rec.log())});}
  else{const rendered=await c.startRendering(),both=new Float32Array(frames*2);both.set(rendered.getChannelData(0));both.set(rendered.getChannelData(1),frames);outputs.push({native:false,trim,bytes:prepared.buffer.length*8,pcm:enc(new Uint8Array(both.buffer))});}
 }return{frames,outputs};
 },p);
 const buffers=data.outputs.map((x,i)=>{if(!x.native)return Buffer.from(x.pcm,'base64');const file=path.join(tmp,'case'+i+'.bin'),dst=path.join(tmp,'case'+i+'.f32');fs.writeFileSync(file,Buffer.from(x.log,'base64'));cp.execFileSync(process.env.PWA_RENDER,[file,String(data.frames),dst,'48000']);return fs.readFileSync(dst);});
 const floats=b=>new Float32Array(b.buffer,b.byteOffset,b.length/4),web=metrics(floats(buffers[0]),floats(buffers[1])),native=metrics(floats(buffers[2]),floats(buffers[3]));const pass=web.peak<1e-5&&native.peak<1e-5&&web.rmsRelativeDB< -80&&native.rmsRelativeDB< -80;
 const result={name:p.name,pass,oldBytes:data.outputs[0].bytes,newBytes:data.outputs[1].bytes,reduction:data.outputs[0].bytes/data.outputs[1].bytes,chromium:web,native};results.push(result);console.log(pass?'PASS':'FAIL',JSON.stringify(result));
 }catch(e){results.push({name:p.name,pass:false,error:e.message});console.log('FAIL',p.name,e.message);}}
 await browser.close();server.close();fs.writeFileSync(path.join(out,'pcm-render-comparison.json'),JSON.stringify({physicalAndroid:false,originalBowedAudio:false,results,success:results.every(x=>x.pass)},null,2));if(results.some(x=>!x.pass))process.exitCode=1;
})().catch(e=>{console.error(e);server.close();process.exitCode=1});


