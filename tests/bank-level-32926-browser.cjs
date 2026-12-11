// 3.29.26 : « Mettre au niveau » visait le piano intégré pour les claviers et les raretés (−38 LUFS à vélocité 0,7,
// 15 dB sous les cordes) et plafonnait à +18 dB : une banque Pianobook discrète restait basse ou était même baissée.
// Cible commune de l'orchestre, mesure des débuts de notes, +30 dB possibles, réglage automatique à l'import.
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.NM||'/opt/node22/lib/node_modules')+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www'),ZIP=process.env.QUIET_ZIP||'/home/claude/work/ffzip/FeltFogQuiet.zip';
const T={'.js':'text/javascript','.json':'application/json','.css':'text/css','.html':'text/html','.wasm':'application/wasm'};
const server=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/archive')return fs.createReadStream(ZIP).pipe(r);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end();}r.setHeader('Content-Type',T[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(r);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto('http://127.0.0.1:'+server.address().port+'/');await p.waitForTimeout(2500);
const r=await p.evaluate(async()=>{const D=await import('/js/decent-staged.js'),A=await import('/js/audio.js'),C=await import('/js/bank-config.js'),U=await import('/js/bank-config-ui.js'),S=await import('/js/state.js'),{inst}=await import('/js/instruments.js');
 const res=await D.installDecentStaged(new File([await(await fetch('/archive')).blob()],'Felt & Fog quiet.zip'));
 // 3.29.27 : niveaux comparés sur l'attaque (1,5 s), la fenêtre de la mesure : depuis les vrais bus d'envoi, la queue de
 // réverbération de synthèse ne gonfle plus le niveau moyen de Felt & Fog
 // réglage automatique à l'import (1,5 s puis une mesure par preset)
 const t0=performance.now();let conf={};while(performance.now()-t0<120000){conf=S.state.settings.bankConf||{};if(res.meta.instruments.every(I=>C.bankConfOf(inst(I.id)).db))break;await new Promise(r=>setTimeout(r,1000));}
 const dbs=res.meta.instruments.map(I=>C.bankConfOf(inst(I.id)).db||0);
 const I=inst(res.meta.instruments.find(i=>/Hoffmann/.test(i.nom)).id);
 const level=async()=>{const buf=await A.renderOffline([{inst:I.id,midi:60,beat:0,dur:2,vel:.7,opts:{bus:'lv'}}],60,3,48000,null,{raw:true,mastering:[]});let e=0;const d=buf.getChannelData(0),n=Math.floor(1.5*48000);for(let i=0;i<n;i++)e+=d[i]*d[i];return 10*Math.log10(e/n);};
 const vc=inst('vc');const ref=await A.renderOffline([{inst:'vc',midi:48,beat:0,dur:2,vel:.7,opts:{bus:'lv'}}],60,3,48000,null,{raw:true,mastering:[]});let e=0;const d=ref.getChannelData(0).subarray(0,Math.floor(1.5*48000));for(const v of d)e+=v*v;
 const again=await U.suggestLevel(I);
 return{dbs,hoffmannDb:C.bankConfOf(I).db,levelAfter:+(await level()).toFixed(1),celloLevel:+(10*Math.log10(e/d.length)).toFixed(1),again:{db:again.db,capped:again.capped,target:+again.target.toFixed(1)},range:C.DB_RANGE};});
console.log(JSON.stringify(r));
const ok=r.dbs.every(x=>x>=20&&x<=36)&&r.range===36&&Math.abs(r.again.db-r.hoffmannDb)<=1&&r.levelAfter>r.celloLevel-8&&!errors.length;
fs.mkdirSync(path.resolve(__dirname,'../reports/3.29.26'),{recursive:true});fs.writeFileSync(path.resolve(__dirname,'../reports/3.29.26/bank-level-32926-browser.json'),JSON.stringify({...r,errors},null,1));
console.log(errors.length?'errors '+JSON.stringify(errors):'',ok?'PASS niveau des banques':'FAIL niveau des banques');await b.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.stack);process.exit(1);});


