const fs=require('fs'),path=require('path'),http=require('http');
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright');
const root=path.resolve(__dirname,'..'),www=process.env.PUPITRE_WWW||path.join(root,'app/src/main/assets/www');
const server=http.createServer((q,r)=>{let f=path.join(www,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';r.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.json')?'application/json':f.endsWith('.html')?'text/html':'application/octet-stream');const s=fs.createReadStream(f);s.on('error',()=>{r.statusCode=404;r.end();});s.pipe(r);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});const page=await b.newPage();let errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log('PAGE_ERROR',e.message)});await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForTimeout(800);const results=[];
async function test(name,fn,arg){try{const v=await page.evaluate(fn,arg);results.push({name,pass:true,result:v});console.log('PASS',name,JSON.stringify(v));return v;}catch(e){results.push({name,pass:false,error:e.message});console.log('FAIL',name,e.message);}}


const dest=path.join(root,'reports/violin-listening');fs.mkdirSync(dest,{recursive:true});
for(const playing of ['reference','lie-corrige','portamento']){
 const meta=await page.evaluate(async playing=>{const a=await import('./js/audio.js'),w=await import('./js/wav.js');a.setFinish(false);a.setSpeakerMode('off');a.setStage(false);a.setVariation(false);a.applyFx({reverb:{on:false},delay:{on:false},chorus:{on:false},eq:{on:false},drive:{on:false},filter:{on:false},comp:{on:false}});const ev=[79,81,84,84,76,79,84,81].map((midi,i)=>({inst:'vln1',midi,beat:i*.7,dur:.75,vel:.65,opts:{bus:'linked-listening',variant:'solo',legato:playing==='portamento'?'port':'leg',expr:false}}));const b=await a.renderOffline(ev,65,6.5,44100,null,{raw:true,mastering:[],performance:{mode:playing==='reference'?'off':'natural',violinColor:'classic',humanize:0,vibrato:0}});let sum=0,peak=0;for(let c=0;c<b.numberOfChannels;c++)for(const x of b.getChannelData(c)){sum+=x*x;peak=Math.max(peak,Math.abs(x));}const rms=Math.sqrt(sum/(b.length*b.numberOfChannels)),gain=Math.min(.065/rms,.85/peak);for(let c=0;c<b.numberOfChannels;c++){const d=b.getChannelData(c);for(let i=0;i<d.length;i++)d[i]*=gain;}window.bytes=w.encodeWav(b);return{playing,rms,gain,peak:peak*gain,length:window.bytes.length};},playing);
 const file=path.join(dest,'legato-'+playing+'.wav'),fd=fs.openSync(file,'w');for(let pos=0;pos<meta.length;pos+=262144)fs.writeSync(fd,Buffer.from(await page.evaluate(pos=>Array.from(window.bytes.slice(pos,pos+262144)),pos)));fs.closeSync(fd);results.push(meta);console.log(file);
}
fs.writeFileSync(path.join(dest,'mesures-legato.json'),JSON.stringify(results,null,2));await b.close();server.close();})().catch(e=>{console.error(e);process.exit(1)});


