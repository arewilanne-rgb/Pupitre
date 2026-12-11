const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert');
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright');
const root=path.resolve(__dirname,'..'),www=path.join(root,'app/src/main/assets/www');
const server=http.createServer((q,r)=>{
 const u=decodeURIComponent(q.url.split('?')[0]),old=u.startsWith('/baseline/'),rel=old?u.slice(10):u;
 if(rel==='/bench.html'||rel==='bench.html'){r.setHeader('Content-Type','text/html');return r.end('<body>Clock regression</body>');}
 const fixture=path.join(root,'tests/fixtures/357',rel),file=old&&fs.existsSync(fixture)?fixture:path.join(www,rel);
 r.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':'application/octet-stream');
 fs.createReadStream(file).on('error',()=>{r.statusCode=404;r.end();}).pipe(r);
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 const records=[];
 try{
  for(const baseline of [true,false]){
   const page=await browser.newPage();
   await page.goto('http://127.0.0.1:'+server.address().port+(baseline?'/baseline':'')+'/bench.html');
   const value=await page.evaluate(async baseline=>{
    const a=await import('./js/audio.js');a.setEngine('synth');const context=a.ensureAudio();await context.resume();
    let audio=context.currentTime,baselineReads=0;Object.defineProperty(context,'currentTime',{configurable:true,get:()=>audio});
    a.transport.play(Array.from({length:80},(_,i)=>({inst:'piano',midi:60,beat:1+i*.05,dur:.04,vel:.2})),{bpm:60,length:30,loop:false});
    a.transport.tick();
    audio+=5;a.transport.tick();
    await new Promise(r=>setTimeout(r,50));
    const result={playing:a.transport.playing,sameContext:a.audioCtx()===context,oldState:context.state,idx:a.transport.idx,output:a.outputInfo()};
    if(a.transport.playing)a.transport.stop();
    return result;
   },baseline);
   records.push({baseline,value});
   if(baseline){assert.equal(value.sameContext,true);assert.equal(value.playing,true);assert.equal(value.idx,80);}
   else{assert.equal(value.sameContext,false);assert.equal(value.playing,false);assert.equal(value.output.recoveries.length,1);assert.equal(value.output.recoveries[0].action,'pause-and-recreate');}
   await page.close();
  }
  console.log('PASS old transport drains overdue events after clock jump; new transport pauses before dispatch');
  fs.writeFileSync(path.join(root,'reports/358-catchup.json'),JSON.stringify({physicalAndroid:false,records},null,2));
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exit(1)});


