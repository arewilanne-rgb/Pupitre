// Exercise the real base64 BridgeTransport in Chromium, with the JNI size guard.
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright');
const root=path.resolve(__dirname,'..');
const server=http.createServer((q,r)=>{const n=q.url.split('?')[0];if(n==='/')return r.end('<body>Bridge limit regression</body>');r.setHeader('Content-Type','text/javascript');const file=n.startsWith('/baseline/')?path.join(root,'tests/fixtures/transport32911',n.slice(10)):path.join(root,'app/src/main/assets/www',n);fs.createReadStream(file).on('error',()=>{r.statusCode=404;r.end()}).pipe(r)});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});try{
const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port);const result=await page.evaluate(async()=>{
 const results=[];
 for(const url of ['/baseline/native-audio.js','/js/native-audio.js']){
  const api=await import(url),packets=[],faults=[];
  const bridge={engineStart:()=>JSON.stringify({ok:true,sampleRate:48000}),engineState:()=>JSON.stringify({frames:0,ended:[]}),engineNow:()=>0,engineStop:()=>{},engineSubmit:s=>{const raw=atob(s);packets.push(raw.length);return raw.length>16*1024*1024?'commande trop volumineuse':'';}};
  const c=new api.NativeAudioContext({},new api.BridgeTransport(bridge)),keep=[];c.addEventListener('enginefailure',e=>faults.push(e.detail.error));
  for(let i=0;i<24;i++){const b=new AudioBuffer({length:240000,sampleRate:48000}),src=c.createBufferSource();b.getChannelData(0)[0]=.25;src.buffer=b;src.connect(c.destination);src.start(.1);keep.push(src,b);}
  // No manual flush: automatic microtask must also send the final incomplete batch.
  await Promise.resolve();results.push({url,packets,faults,stats:c.healthStats().transfers});await c.close();
 }
 return results;
});assert.deepEqual(result[0].faults,['commande trop volumineuse']);assert.deepEqual(result[1].faults,[]);assert.ok(result[1].packets.length>1);assert.ok(Math.max(...result[1].packets)<4*1024*1024);assert.equal(result[0].packets.reduce((a,b)=>a+b,0),result[1].packets.reduce((a,b)=>a+b,0));fs.writeFileSync(path.join(root,'reports/transport-3.29.12/bridge-browser.json'),JSON.stringify({pass:true,results:result},null,2));console.log('PASS actual base64 bridge, old limit reproduced, bounded automatic flushing');
}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exit(1)});


