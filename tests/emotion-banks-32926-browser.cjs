// 3.29.26 : DK Solo Cello Spurs (Pianobook, converti de Kontakt : sustain="2", CC1/CC11 en « labeled_knob ») et
// Erhu (Pianobook : vibrato LFO, glissando, étouffement monophonique avec silencingDecay). Vrais presets, WAV de synthèse.
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.NM||'/opt/node22/lib/node_modules')+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const ZIPS={dk:process.env.DK_ZIP||'/home/claude/work/dk/DKSoloCelloSpurs.zip',erhu:process.env.ERHU_ZIP||'/home/claude/work/erhu/Erhu.zip'};
const T={'.js':'text/javascript','.json':'application/json','.css':'text/css','.html':'text/html','.wasm':'application/wasm'};
const server=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);const z=/^\/zip\/(\w+)$/.exec(u);if(z){r.setHeader('Content-Type','application/zip');return fs.createReadStream(ZIPS[z[1]]).pipe(r);}if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end();}r.setHeader('Content-Type',T[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(r);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto('http://127.0.0.1:'+server.address().port+'/');await p.waitForTimeout(2000);
const r=await p.evaluate(async()=>{const D=await import('/js/decent-staged.js'),A=await import('/js/audio.js');const out={};
 const rms=(b,from,to)=>{let e=0,n=0;for(let c=0;c<b.numberOfChannels;c++){const d=b.getChannelData(c);for(let i=Math.floor(from*b.sampleRate);i<Math.min(d.length,to*b.sampleRate);i++){e+=d[i]*d[i];n++;}}return Math.sqrt(e/Math.max(1,n));};
 for(const [key,name] of [['dk','DK Solo Cello Spurs.zip'],['erhu','Erhu.zip']]){
  const blob=await(await fetch('/zip/'+key)).blob(),res=await D.installDecentStaged(new File([blob],name)),I=res.meta.instruments[0],s=res.meta.manifest[I.sample];
  const render=async(controls={})=>{A.setTrackControls('t-'+key,controls);return A.renderOffline([{inst:I.id,midi:62,beat:0,dur:2,vel:.8,opts:{bus:'t-'+key}},{inst:I.id,midi:65,beat:1.5,dur:2,vel:.8,opts:{bus:'t-'+key}}],60,6,48000,null,{raw:true,mastering:[]});};
  const base=await render();let bad=0,peak=0;for(let c=0;c<base.numberOfChannels;c++)for(const v of base.getChannelData(c)){if(!Number.isFinite(v))bad++;peak=Math.max(peak,Math.abs(v));}
  const row={controls:(I.controls||[]).map(c=>c.label+(c.cc!=null?' [CC'+c.cc+']':'')),regions:s.regions.length,bad,peak:+peak.toFixed(3),choke:s.regions.find(x=>x.decentChoke)?.decentChoke||null,sustain:[...new Set(s.regions.map(x=>x.sustain))]};
  const dyn=(I.controls||[]).find(c=>/^Dynamics/.test(c.label));
  if(dyn){const lo=await render({[dyn.id]:0}),hi=await render({[dyn.id]:1});row.dynamicsDb=+(20*Math.log10(rms(hi,.2,1.4)/rms(lo,.2,1.4))).toFixed(1);}
  // étouffement : la 1re note doit s'éteindre en ~0,2 s après l'arrivée de la 2e (à 1,5 s), pas en 5 ms
  if(row.choke)row.overlapRms={'1.50-1.55':+rms(base,1.505,1.55).toFixed(4),'1.75-1.80':+rms(base,1.75,1.80).toFixed(4)};
  // 3.29.27 : Erhu : vibrato de l'auteur (LFO de hauteur) et glissement, réglables sur la piste
  if(key==='erhu'){const vib=(I.controls||[]).find(c=>c.label==='Vibrato'),glide=(I.controls||[]).find(c=>/Glissement/.test(c.label));row.vibratoDefault=vib?.d;row.glideDefault=glide?.d;
   const diff=(a,b)=>{let e=0;const x=a.getChannelData(0),y=b.getChannelData(0);for(let i=0;i<Math.min(x.length,y.length);i++)e+=(x[i]-y[i])**2;return Math.sqrt(e/x.length);};
   const plain=await render({}),vibed=await render({[vib.id]:1});row.vibratoDiff=+diff(plain,vibed).toFixed(4);
   const g0=A.audioStats(false).authorGlides||0;await render({[glide.id]:.5});row.glides=(A.audioStats(false).authorGlides||0)-g0;}
  out[key]=row;}
 return out;});
console.log(JSON.stringify(r,null,1));
const ok=r.dk.regions===114&&!r.dk.bad&&r.dk.peak>.01&&r.dk.controls.some(c=>/Dynamics.*CC1/.test(c))&&r.dk.controls.some(c=>/Expression.*CC11/.test(c))&&r.dk.sustain.every(x=>x<=1)&&Math.abs(r.dk.dynamicsDb)>3
 &&r.erhu.regions>=90&&!r.erhu.bad&&r.erhu.peak>.01&&r.erhu.choke?.decay===.2&&r.erhu.vibratoDefault===0&&r.erhu.vibratoDiff>.001&&r.erhu.glides>=1&&!errors.length;
fs.mkdirSync(path.resolve(__dirname,'../reports/3.29.26'),{recursive:true});fs.writeFileSync(path.resolve(__dirname,'../reports/3.29.26/emotion-banks-32926-browser.json'),JSON.stringify({...r,errors},null,1));
console.log(errors.length?'errors '+JSON.stringify(errors):'',ok?'PASS violoncelle et erhu':'FAIL violoncelle et erhu');await b.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.stack);process.exit(1);});


