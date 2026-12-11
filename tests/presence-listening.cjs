const fs=require('fs'),path=require('path'),http=require('http');
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright');
const root=path.resolve(__dirname,'..'),www=path.join(root,'app/src/main/assets/www');
const server=http.createServer((q,r)=>{let f=path.join(www,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';r.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.json')?'application/json':f.endsWith('.html')?'text/html':'application/octet-stream');const s=fs.createReadStream(f);s.on('error',()=>{r.statusCode=404;r.end();});s.pipe(r);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});const page=await b.newPage();let errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log('PAGE_ERROR',e.message)});await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForTimeout(800);const results=[];
async function test(name,fn,arg){try{const v=await page.evaluate(fn,arg);results.push({name,pass:true,result:v});console.log('PASS',name,JSON.stringify(v));return v;}catch(e){results.push({name,pass:false,error:e.message});console.log('FAIL',name,e.message);}}

const dest=path.join(root,'reports/presence-listening');fs.mkdirSync(dest,{recursive:true});
for(const scene of ['Piano','Cordes','Orchestre'])for(const mode of ['off','natural']){
 const result=await page.evaluate(async({scene,mode})=>{
 const a=await import('./js/audio.js'),p=await import('./js/performance.js'),w=await import('./js/wav.js');p.configurePerformance({mode});a.setFinish(false);a.setSpeakerMode('off');a.setStage(true);a.applyFx({reverb:{on:false},delay:{on:false},chorus:{on:false},eq:{on:false},drive:{on:false},filter:{on:false},comp:{on:false}});
 const ev=[];const add=(inst,midi,beat,dur,vel,variant,bus)=>ev.push({inst,midi,beat,dur,vel,opts:{variant,bus,expr:true,legato:'leg',perfSeed:inst+':'+beat+':'+midi,perfPhrase:[[0,.4],[.6,.95],[1,.45]],dynamicCurve:[[0,.4],[.65,.8],[1,.4]]}});
 if(scene==='Piano'){[57,60,64,69,67,64,62,60,53,57,60,65,64,60,59,57].forEach((m,i)=>add('piano',m,i*.65,1.3,.45+.18*Math.sin(Math.PI*i/16),null,'piano'));}
 if(scene==='Cordes'){[69,71,72,76,74,72,71,69].forEach((m,i)=>add('vln1',m,i*1.4,1.44,.65,'solo','solo'));[45,48,41,43].forEach((m,i)=>add('vc',m,i*2.8,2.8,.48,'solo','bass'));}
 if(scene==='Orchestre'){[ [57,60,64],[53,57,60],[48,52,55],[55,59,62] ].forEach((ch,j)=>{ch.forEach(m=>add('vln1',m+12,j*3,3,.55,'chambre','strings'));add('vc',ch[0]-12,j*3,3,.6,'chambre','bass');ch.forEach((m,i)=>add('piano',m,j*3+i*.3,2,.6,null,'piano'));add('cor',ch[1],j*3+.4,2.6,.55,null,'horn');add('fl',ch[2]+12,j*3+1,1.8,.58,'solo','flute');});}
 const buf=await a.renderOffline(ev,72,13,44100,null,{mastering:[],raw:true});let sum=0,peak=0;for(let c=0;c<buf.numberOfChannels;c++)for(const x of buf.getChannelData(c)){sum+=x*x;peak=Math.max(peak,Math.abs(x));}const rms=Math.sqrt(sum/(buf.length*buf.numberOfChannels)),gain=Math.min(.065/Math.max(rms,1e-9),.85/Math.max(peak,1e-9));for(let c=0;c<buf.numberOfChannels;c++){const d=buf.getChannelData(c);for(let i=0;i<d.length;i++)d[i]*=gain;}window.demo=w.encodeWav(buf);return{scene,mode,originalRms:rms,appliedGain:gain,peak:peak*gain,bytes:window.demo.length};},{scene,mode});
 const filename=scene+'-'+(mode==='off'?'Reference':'Presence')+'.wav',out=fs.openSync(path.join(dest,filename),'w');for(let i=0;i<result.bytes;i+=262144){const bytes=await page.evaluate(i=>Array.from(window.demo.slice(i,i+262144)),i);fs.writeSync(out,Buffer.from(bytes));}fs.closeSync(out);results.push(result);console.log(filename,result.bytes);
}
fs.writeFileSync(path.join(dest,'measurements.json'),JSON.stringify(results,null,2));
await b.close();server.close();})().catch(e=>{console.error(e);process.exit(1)});

