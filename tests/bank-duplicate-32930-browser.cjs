// 3.29.30 : cas réel signalé : banque importée en 3.29.26, puis « réimportée » en 3.29.27 comme le demandait la fiche
// (deuxième copie, celle des pistes reste ancienne). La mise à jour de l'ancienne copie n'est plus bloquée par l'autre.
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.NM||'/opt/node22/lib/node_modules')+'/playwright');
const NEW=path.resolve(__dirname,'../app/src/main/assets/www'),OLD=process.env.OLD_WWW||'/tmp/s26/app/src/main/assets/www',MID=process.env.MID_WWW||'/tmp/s27/app/src/main/assets/www';
const ZIPS={erhu:process.env.ERHU_ZIP||'/home/claude/work/erhu/Erhu.zip'};
let www=OLD;const T={'.js':'text/javascript','.json':'application/json','.css':'text/css','.html':'text/html','.wasm':'application/wasm'};
const server=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.startsWith('/zip/'))return fs.createReadStream(ZIPS[u.slice(5)]).pipe(r);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end();}r.setHeader('Content-Type',T[path.extname(f)]||'application/octet-stream');r.setHeader('Cache-Control','no-store');fs.createReadStream(f).pipe(r);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});const ctx=await b.newContext();const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
const url='http://127.0.0.1:'+server.address().port+'/';const open=async()=>{await p.goto(url);await p.waitForTimeout(2500);};
await open();
const old=await p.evaluate(async()=>{const I=await import('/js/bank-import.js'),V=await import('/js/version.js');const out={version:V.APP_VERSION,packs:{}};
 for(const [k,n] of [['erhu','Erhu.zip']]){let r;try{r=await I.installAnyBank(new File([await(await fetch('/zip/'+k)).blob()],n),()=>{});}catch(e){out.failed=(out.failed||[]).concat(k+': '+e.message);continue;}out.packs[k]={id:r.meta.id,ids:r.meta.instruments.map(i=>i.id),files:!!r.meta.decentSource?.files};}
 return out;});
www=MID;await open();
const mid=await p.evaluate(async()=>{const I=await import('/js/bank-import.js'),V=await import('/js/version.js'),P=await import('/js/packs.js');const r=await I.installAnyBank(new File([await(await fetch('/zip/erhu')).blob()],'Erhu.zip'),()=>{});return{version:V.APP_VERSION,id:r.meta?.id,fid:!!r.meta?.instruments?.[0]?.fidelity,packs:P.installedPacks().length,reason:r.reason||null};});
www=NEW;await open();
const res=await p.evaluate(async old=>{const S=await import('/js/decent-staged.js'),P=await import('/js/packs.js'),V=await import('/js/version.js'),Z=await import('/js/external-archive.js'),{normalizePath}=await import('/js/sfz.js');
 const hex=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');
 const out={version:V.APP_VERSION,packs:{}};
 for(const [k,info] of Object.entries(old.packs)){const pk=P.installedPacks().find(x=>x.id===info.id);const row={outdated:S.decentOutdated(pk),updatable:S.decentUpdatable(pk)};
  const leg=await S.legacyDecentFiles(pk);row.mapped=Object.keys(leg.files).length;row.missing=leg.missing.length;row.skippedLayers=leg.skippedLayers;
  // vérité : empreinte du vrai fichier de l'archive pour chaque chemin retrouvé
  const zip=await Z.openExternalZip(await(await fetch('/zip/'+k)).blob()),byPath=new Map(zip.entries.map(e=>[normalizePath(e.name).toLowerCase(),e]));const shaOfKey=new Map();for(const I of pk.instruments)for(const r of pk.manifest[I.sample].regions)shaOfKey.set(I.sample+'/'+r.id,r.sha256);
  let ok=0,bad=[],nofile=0;for(const [path,key] of Object.entries(leg.files)){const e=byPath.get(path.toLowerCase());if(!e){nofile++;continue;}const truth=await hex(await zip.read(e));if(truth===shaOfKey.get(key))ok++;else bad.push(path);}
  row.verified=ok;row.wrong=bad.length;row.wrongEx=bad.slice(0,3);row.notInZip=nofile;
  try{const r=await S.updateDecentPack(pk,()=>{});row.updated=!!r.updated;}catch(e){row.error=e.message;}out.packs[k]=row;}
 return out;},old);
await open();
const after=await p.evaluate(async old=>{const P=await import('/js/packs.js'),S=await import('/js/decent-staged.js'),A=await import('/js/audio.js'),{inst}=await import('/js/instruments.js');const out={packs:P.installedPacks().length};
 for(const [k,info] of Object.entries(old.packs)){const pk=P.installedPacks().find(x=>x.id===info.id);const I=inst(pk.instruments[0].id);
  const b=await A.renderOffline([{inst:I.id,midi:60,beat:0,dur:1.5,vel:.7,opts:{bus:'lg'+k}}],60,2.5,48000,null,{raw:true,mastering:[]});let e=0;const d=b.getChannelData(0);for(const v of d)e+=v*v;
  out[k]={sameIds:JSON.stringify(pk.instruments.map(i=>i.id))===JSON.stringify(info.ids),fidelity:pk.instruments.every(i=>i.fidelity),reader:pk.decentSource.reader,files:Object.keys(pk.decentSource.files||{}).length,outdated:S.decentOutdated(pk),level:+(10*Math.log10(e/d.length+1e-20)).toFixed(1)};}
 return out;},old);
const r={old,mid,res,after};console.log(JSON.stringify(r,null,1));
const ok=old.version==='3.29.26'&&Object.values(old.packs).every(x=>!x.files)&&res.version!=='3.29.26'
 &&Object.values(res.packs).every(x=>x.outdated&&x.updatable&&x.missing===0&&x.wrong===0&&x.verified===x.mapped-x.notInZip&&x.verified>0&&x.updated)
 &&mid.version==='3.29.27'&&mid.packs===2&&mid.fid&&mid.id!==old.packs.erhu.id&&after.packs===2&&Object.keys(old.packs).every(k=>after[k].sameIds&&after[k].fidelity&&after[k].reader==='3.29.28'&&!after[k].outdated&&after[k].files>0&&after[k].level>-70)&&!errors.length;
fs.mkdirSync(path.resolve(__dirname,'../reports/3.29.30'),{recursive:true});fs.writeFileSync(path.resolve(__dirname,'../reports/3.29.28/bank-duplicate-32930-browser.json'),JSON.stringify({...r,errors},null,1));
console.log(errors.length?'errors '+JSON.stringify(errors):'',ok?'PASS mise à jour malgré une copie réimportée':'FAIL mise à jour malgré une copie réimportée');await b.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.stack);process.exit(1);});


