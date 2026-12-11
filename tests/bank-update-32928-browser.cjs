// 3.29.28 : mise à jour des banques Decent déjà installées, dans l'appli réelle (rechargements compris) :
//  - réimporter la même banque ne crée plus de doublon ; un scan l'ignore tant qu'elle est à jour ;
//  - banque d'avant 3.29.28 (sans table des sons) : mise à jour depuis son fichier d'origine (la mise à jour sans
//    fichier de ces banques est vérifiée par bank-legacy-32928), mêmes identifiants,
//    boutons de même nom gardés (même après permutation), interface reconstruite, aucun fichier temporaire restant ;
//  - banque récente devenue « ancienne » : mise à jour sans fichier, depuis les sons déjà copiés (Felt & Fog : salles comprises).
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.NM||'/opt/node22/lib/node_modules')+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www'),SIMPLE=process.env.SIMPLE_ZIP||'/home/claude/work/simplebank/Simple.zip',FF=process.env.FELTFOG_ZIP||'/home/claude/work/ffzip/FeltFogFREE-3IR.zip';
const T={'.js':'text/javascript','.json':'application/json','.css':'text/css','.html':'text/html','.wasm':'application/wasm'};
const server=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/simple')return fs.createReadStream(SIMPLE).pipe(r);if(u==='/ff')return fs.createReadStream(FF).pipe(r);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end();}r.setHeader('Content-Type',T[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(r);});
// helpers injected in the page
const H=`window.T={
 db:()=>new Promise((res,rej)=>{const q=indexedDB.open('pupitre-packs',1);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);}),
 async record(id){const d=await T.db();return new Promise(r=>{const q=d.transaction('packs').objectStore('packs').get(id);q.onsuccess=()=>r(q.result);});},
 async put(rec){const d=await T.db();return new Promise((r,j)=>{const t=d.transaction('packs','readwrite');t.objectStore('packs').put(rec);t.oncomplete=r;t.onerror=()=>j(t.error);});},
 async keys(){const d=await T.db();return new Promise(r=>{const q=d.transaction('files').objectStore('files').getAllKeys();q.onsuccess=()=>r(q.result.map(String));});},
 async packIds(){const d=await T.db();return new Promise(r=>{const q=d.transaction('packs').objectStore('packs').getAll();q.onsuccess=()=>r(q.result.map(x=>x.id+(x.pending?':pending':'')));});},
 async level(id){const A=await import('/js/audio.js');const b=await A.renderOffline([{inst:id,midi:60,beat:0,dur:1,vel:.7,opts:{bus:'u'+Math.random()}}],60,2,48000,null,{raw:true,mastering:[]});let e=0;const d=b.getChannelData(0);for(const v of d)e+=v*v;return +(10*Math.log10(e/d.length+1e-20)).toFixed(1);},
 file:async(u,n)=>new File([await(await fetch(u)).blob()],n)};`;
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
const url='http://127.0.0.1:'+server.address().port+'/';const open=async()=>{await p.goto(url);await p.waitForTimeout(2500);await p.evaluate(H);};
await open();const out={};
// A-C : installation, réimport, scan
out.install=await p.evaluate(async()=>{const I=await import('/js/bank-import.js'),P=await import('/js/packs.js');
 const r1=await I.installAnyBank(await T.file('/simple','Simple.zip'),()=>{}),pk=r1.meta;
 const r2=await I.installAnyBank(await T.file('/simple','Simple.zip'),()=>{});
 const r3=await I.installAnyBank(await T.file('/simple','Simple.zip'),()=>{},{skipExisting:true});
 return{id:pk.id,inst:pk.instruments[0].id,reader:pk.decentSource.reader,files:Object.keys(pk.decentSource.files).length,controls:pk.instruments[0].controls.map(c=>c.id+':'+c.label),reimport:r2.reason||(r2.updated?'updated':'installed'),scan:r3.reason,packs:P.installedPacks().length};});
// D : banque « d'avant 3.29.28 » : sans table des sons, ancien lecteur, boutons permutés, sans interface
await p.evaluate(async id=>{const rec=await T.record(id);delete rec.decentSource.files;rec.decentSource.reader=undefined;delete rec.decentSource.reader;const I=rec.instruments[0];const swap={c0:'c1',c1:'c0'};for(const c of I.controls)c.id=swap[c.id]||c.id;for(const r of rec.manifest[I.sample].regions)for(const q of r.ctl||[])q.c=swap[q.c]||q.c;delete I.ui;delete I.fidelity;await T.put(rec);},out.install.id);
await open();
out.old=await p.evaluate(async id=>{const S=await import('/js/decent-staged.js'),I=await import('/js/bank-import.js'),P=await import('/js/packs.js');const pk=P.installedPacks().find(x=>x.id===id);
 const before=pk.instruments[0].controls.map(c=>c.id+':'+c.label);
 const r=await I.installAnyBank(await T.file('/simple','Simple.zip'),()=>{},{replaceId:id});
 return{outdated:S.decentOutdated(pk),updatable:S.decentUpdatable(pk),before,updated:!!r.updated,reload:!!r.reload};},out.install.id);
await open();
out.afterOld=await p.evaluate(async([id,inst])=>{const P=await import('/js/packs.js'),S=await import('/js/decent-staged.js');const pk=P.installedPacks().find(x=>x.id===id),I=pk.instruments[0],regs=pk.manifest[I.sample].regions;
 const att=I.controls.find(c=>c.label==='Attack');
 return{fid:!!I.fidelity&&!!(await import('/js/instruments.js')).inst(I.id)?.fidelity,packs:P.installedPacks().length,sameInst:I.id===inst,controls:I.controls.map(c=>c.id+':'+c.label),attackLinked:regs.every(r=>(r.ctl||[]).some(q=>q.c===att.id&&q.p==='ENV_ATTACK')),ui:!!I.ui&&I.ui.controls.every(q=>I.controls.some(c=>c.id===q.id)),reader:pk.decentSource.reader,files:Object.keys(pk.decentSource.files||{}).length,outdated:S.decentOutdated(pk),
  stray:(await T.keys()).filter(k=>!k.startsWith(id+'/')).length,records:await T.packIds(),level:await T.level(I.id)};},[out.install.id,out.install.inst]);
// F : Felt & Fog importé, marqué ancien, mis à jour sans fichier (sons et salles relus sur place)
out.ff=await p.evaluate(async()=>{const I=await import('/js/bank-import.js');const r=await I.installAnyBank(await T.file('/ff','Felt & Fog FREE.zip'),()=>{});const rec=await T.record(r.meta.id);rec.decentSource.reader='3.29.27';for(const i of rec.instruments)delete i.fidelity;await T.put(rec);return{id:r.meta.id,n:r.meta.instruments.length,ids:r.meta.instruments.map(i=>i.id)};});
await open();
out.ffUpdate=await p.evaluate(async id=>{const S=await import('/js/decent-staged.js'),P=await import('/js/packs.js');const pk=P.installedPacks().find(x=>x.id===id);const t0=performance.now();const r=await S.updateDecentPack(pk,()=>{});return{updated:!!r.updated,seconds:+((performance.now()-t0)/1000).toFixed(1),notices:(r.meta.notices||[]).length};},out.ff.id);
await open();
out.ffAfter=await p.evaluate(async([id,ids])=>{const P=await import('/js/packs.js'),S=await import('/js/decent-staged.js');const pk=P.installedPacks().find(x=>x.id===id);const I=pk.instruments.find(i=>/Hoffmann/.test(i.nom)),e=pk.manifest[I.sample];
 const M=await import('/js/bank-manager-ui.js');const box=M.bankManagerSection();const buttons=box?[...box.querySelectorAll('button')].map(b=>b.textContent).filter(t=>/Mettre à jour|Relire/.test(t)):[];
 return{fid:pk.instruments.every(i=>i.fidelity),buttons,sameIds:JSON.stringify(pk.instruments.map(i=>i.id))===JSON.stringify(ids),reader:pk.decentSource.reader,outdated:S.decentOutdated(pk),irs:e.regions.filter(r=>r.art==='__ir').length,conv:(e.dfx?.chain||[]).filter(c=>c.type==='conv').length,level:await T.level(I.id),packs:P.installedPacks().length,records:(await T.packIds()).length};},[out.ff.id,out.ff.ids]);
console.log(JSON.stringify(out,null,1));
const i=out.install,o=out.old,a=out.afterOld,f=out.ffUpdate,g=out.ffAfter;
const ok=i.reader==='3.29.28'&&i.files===3&&i.reimport==='Déjà à jour'&&/déjà importée/.test(i.scan||'')&&i.packs===1
 &&o.outdated&&o.updatable&&o.updated&&o.reload
 &&a.fid&&a.packs===1&&a.sameInst&&JSON.stringify(a.controls)===JSON.stringify(o.before)&&a.attackLinked&&a.ui&&a.reader==='3.29.28'&&a.files===3&&!a.outdated&&a.stray===0&&a.records.length===1&&a.level>-60
 &&f.updated&&g.fid&&g.sameIds&&g.reader==='3.29.28'&&!g.outdated&&g.irs>=1&&g.conv>=1&&g.level>-60&&g.packs===2&&g.records===2&&g.buttons.filter(t=>t==='Relire la banque').length===2&&!errors.length;
fs.mkdirSync(path.resolve(__dirname,'../reports/3.29.28'),{recursive:true});fs.writeFileSync(path.resolve(__dirname,'../reports/3.29.28/bank-update-32928-browser.json'),JSON.stringify({...out,errors},null,1));
console.log(errors.length?'errors '+JSON.stringify(errors):'',ok?'PASS mise à jour des banques':'FAIL mise à jour des banques');await b.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.stack);process.exit(1);});


