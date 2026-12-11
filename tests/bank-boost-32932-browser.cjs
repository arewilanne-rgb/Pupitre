// 3.29.32 : banque très basse à attaques saillantes (type piano feutré Pianobook) : avant, le gain était bridé par la
// crête (« limité pour garder les attaques ») et l'instrument restait bien en dessous de l'orchestre. Le renfort
// (compression douce + limiteur + écrêtage doux) laisse la mise au niveau atteindre l'orchestre sans saturer la banque
// (crête mesurée ici sans le mastering ni son limiteur final, scène comprise).
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.NM||'/opt/node22/lib/node_modules')+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www'),ZIP=process.env.SPIKY_ZIP||'/home/claude/work/spiky/Spiky.zip';
const T={'.js':'text/javascript','.json':'application/json','.css':'text/css','.html':'text/html','.wasm':'application/wasm'};
const server=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/archive')return fs.createReadStream(ZIP).pipe(r);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end();}r.setHeader('Content-Type',T[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(r);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto('http://127.0.0.1:'+server.address().port+'/');await p.waitForTimeout(2500);
const r=await p.evaluate(async()=>{const D=await import('/js/decent-staged.js'),A=await import('/js/audio.js'),C=await import('/js/bank-config.js'),U=await import('/js/bank-config-ui.js'),S=await import('/js/state.js'),M=await import('/js/daw/automaster.js'),{inst}=await import('/js/instruments.js');
 S.updateSettings(s=>{s.bankAutoLevel=false;});
 const res=await D.installDecentStaged(new File([await(await fetch('/archive')).blob()],'Spiky Felt.zip'));const I=inst(res.meta.instruments[0].id);
 const play=async()=>{const ev=[48,55,62,69].map((m,i)=>({inst:I.id,midi:m,beat:i*1.5,dur:1.2,vel:1,opts:{bus:'bb'+Math.random()}}));const buf=await A.renderOffline(ev,60,7,48000,null,{raw:true,mastering:[]});let peak=0;for(let c=0;c<buf.numberOfChannels;c++)for(const v of buf.getChannelData(c))peak=Math.max(peak,Math.abs(v));return{lufs:+M.analyzeBuffer(buf).lufs.toFixed(1),peakDb:+(20*Math.log10(peak)).toFixed(1)};};
 const apply=conf=>{const next=C.withBankConf(S.state.settings.bankConf,I,conf);S.updateSettings(s=>{s.bankConf=next;});C.setBankConf(next);};
 const old=await U.suggestLevel(I,{allowBoost:false});apply({db:old.db,boost:null});const before=await play();
 const now=await U.suggestLevel(I);apply({db:now.db,boost:now.boost||null});const after=await play();
 return{target:+now.target.toFixed(1),own:+now.own.toFixed(1),old:{db:old.db,capped:old.capped,...before},now:{db:now.db,boost:now.boost,capped:now.capped,...after},boosts:A.audioStats(false).bankBoosts||0,conf:C.bankConfOf(I)};});
console.log(JSON.stringify(r,null,1));
const ok=r.old.capped&&r.now.boost&&r.conf.boost===true&&r.now.lufs>r.old.lufs+6&&Math.abs(r.now.lufs-r.target)<4&&r.now.peakDb<=1.5&&!errors.length;
fs.mkdirSync(path.resolve(__dirname,'../reports/3.29.32'),{recursive:true});fs.writeFileSync(path.resolve(__dirname,'../reports/3.29.32/bank-boost-32932-browser.json'),JSON.stringify({...r,errors},null,1));
console.log(errors.length?'errors '+JSON.stringify(errors):'',ok?'PASS renfort des banques basses':'FAIL renfort des banques basses');await b.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.stack);process.exit(1);});


