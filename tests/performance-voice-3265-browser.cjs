// 3.26.5 : voix « Réalisme & émotion » allégées (couches de poids nul non créées, vibrato et résonances partagés par
// la note, gains unitaires supprimés). Le son doit être identique à la 3.26.4 (référence : tests/fixtures).
const fs=require('fs'),path=require('path'),http=require('http');
const pw=process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright';
const {chromium}=require(pw);
const root=path.resolve(__dirname,'..'),www=path.join(root,'app/src/main/assets/www');
const server=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);if(u==='/bench.html'){r.setHeader('Content-Type','text/html');return r.end('<body>3.26.5</body>');}
 const file=u.startsWith('/fixtures/')?path.join(root,'tests',u):path.join(www,u);r.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':'application/octet-stream');fs.createReadStream(file).on('error',()=>{r.statusCode=404;r.end();}).pipe(r);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']}),page=await b.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/bench.html');
 const r=await page.evaluate(async()=>{
  const NEW=await import('/js/performance-voice.js'),OLD=await import('/fixtures/performance-voice-3264.js'),P=await import('/js/performance.js');
  P.configurePerformance({...P.performanceSettings(),mode:'natural',resonance:.6,vibrato:.7,dynamics:.8});
  async function run(mod,kind,vel,opts,nl,art){const sr=48000,c=new OfflineAudioContext(2,sr*4,sr);
   const base=Float32Array.from({length:sr*3},(_,i)=>(Math.sin(i*2*Math.PI*261.6/sr)+.3*Math.sin(i*2*Math.PI*523.2/sr+1))*.3*Math.min(1,i/400));
   const centres=nl===1?[vel]:Array.from({length:nl},(_,k)=>(k+.5)/nl);
   const choices=Array.from({length:nl},(_,k)=>{const buf=c.createBuffer(1,base.length,sr),d=buf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=base[i]*(1+k*.2)*(k%2?Math.cos(i*1e-4):1);return{region:{art,root:60,tune:0,pan:k===2?.3:0},sample:{buf},centres,index:k,weight:P.layerWeights(centres,vel)[k]};});
   const out=c.createGain();out.connect(c.destination);const v={out,nodes:[]};let nodes=0;const B=BaseAudioContext.prototype,orig={};for(const k of ['createGain','createBiquadFilter','createOscillator','createStereoPanner','createBufferSource']){orig[k]=B[k];B[k]=function(...a){nodes++;return orig[k].apply(this,a);};}
   try{mod.nativeVoice(c,v,choices,{profile:{kind,rel:.3,lvl:.5},solo:true},'x',62,.1,2,vel,opts,(vv,src)=>{vv.nodes=src;});}finally{for(const k in orig)B[k]=orig[k];}
   const res=await c.startRendering();return {ch:[res.getChannelData(0),res.getChannelData(1)],nodes};}
  const cases=[['strings',.5,{expr:true},3,'sus'],['strings',.15,{expr:true},3,'sus'],['piano',.55,{},3,'sus'],['piano',.9,{},2,'sus'],['strings',.7,{expr:true,art:'cresc'},3,'sus'],['choir',.4,{},1,'sus'],['strings',.6,{},1,'stac'],['strings',.6,{},2,'pizz'],['drum',.8,{},1,'sus']];
  const out=[];for(const [k,v,o,n,art] of cases){const A=await run(OLD,k,v,o,n,art),N=await run(NEW,k,v,o,n,art);let d=0,p=0,mx=0;for(let ch=0;ch<2;ch++)for(let i=0;i<A.ch[ch].length;i++){const x=A.ch[ch][i]-N.ch[ch][i];d+=x*x;p+=A.ch[ch][i]**2;mx=Math.max(mx,Math.abs(x));}
   out.push({kind:k,layers:n,art,maxDiff:mx,relRms:p?Math.sqrt(d/p):0,nodesBefore:A.nodes,nodesAfter:N.nodes});}
  return out;});
 let pass=true;for(const x of r){const ok=x.maxDiff<2e-6&&x.nodesAfter<=x.nodesBefore;pass=pass&&ok;console.log(ok?'PASS':'FAIL',JSON.stringify(x));}
 const before=r.reduce((n,x)=>n+x.nodesBefore,0),after=r.reduce((n,x)=>n+x.nodesAfter,0);console.log('nœuds',before,'→',after);
 fs.writeFileSync(path.join(root,'reports/performance-voice-3265-browser.json'),JSON.stringify({version:'3.26.5',at:new Date().toISOString(),pass,cases:r,nodesBefore:before,nodesAfter:after,errors},null,2));
 await b.close();server.close();process.exit(pass&&!errors.length?0:1);})().catch(e=>{console.error(e);process.exit(1);});


