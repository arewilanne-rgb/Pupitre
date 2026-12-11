// 3.29.37 : un projet portable (archive .zip) fait sur un autre appareil retrouve ses banques importées, alors que
// chaque import tire un nouvel identifiant de banque : relien par contenu (contentHash), instrument par rang (_iN).
// Données : la vitrine ASHVÁR « Cendres » et les trois banques ASHVÁR (ébauche 3).
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.NM||'/opt/node22/lib/node_modules')+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www'),ZIPS=process.env.ASHVAR_ZIPS||'/home/claude/work/ashvar3',PROJECT=process.env.ASHVAR_PROJECT||'/home/claude/work/vitrine2/ASHVAR-Cendres-projet.zip';
const T={'.js':'text/javascript','.json':'application/json','.css':'text/css','.html':'text/html','.wasm':'application/wasm'};
const server=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);const m=u.match(/^\/zip\/(\w+)$/);if(m)return fs.createReadStream(path.join(ZIPS,'ASHVAR-ebauche3-'+m[1]+'.zip')).pipe(r);if(u==='/project')return fs.createReadStream(PROJECT).pipe(r);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end();}r.setHeader('Content-Type',T[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(r);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});const p=await (await b.newContext()).newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto('http://127.0.0.1:'+server.address().port+'/');await p.waitForTimeout(2500);
const r=await p.evaluate(async()=>{const D=await import('/js/decent-staged.js'),PA=await import('/js/daw/projectarchive.js'),A=await import('/js/audio.js'),S=await import('/js/daw/song.js'),st=await import('/js/state.js'),{inst}=await import('/js/instruments.js');
 st.updateSettings(s=>{s.bankAutoLevel=false;});
 const file=async()=>new File([await(await fetch('/project')).blob()],'ASHVAR-Cendres-projet.zip');
 const before=await PA.readProjectArchive(await file(),A.ensureAudio?.()||null);
 for(const v of ['spectre','sifflement','abime'])await D.installDecentStaged(new File([await(await fetch('/zip/'+v)).blob()],'ASHVAR-ebauche3-'+v+'.zip'));
 const after=await PA.readProjectArchive(await file(),A.ensureAudio?.()||null);
 const bank=after.project.song.tracks.filter(t=>/^pk_/.test(t.inst));const resolved=bank.every(t=>inst(t.inst)&&!inst(t.inst).missing);
 const names=bank.map(t=>t.name+' → '+inst(t.inst)?.nom);
 const ev=S.songEvents({...after.project.song,tracks:after.project.song.tracks.filter(t=>/Spectre|Bourdon/.test(t.name))},{from:28,to:44});
 const buf=await A.renderOffline(ev.map(e=>({...e,beat:e.beat-28})),66,14,48000,null,{raw:true,mastering:[]});let peak=0;for(const v of buf.getChannelData(0))peak=Math.max(peak,Math.abs(v));
 return{missingBefore:before.missing.length,relinkedBefore:before.relinked,missingAfter:after.missing.length,relinked:after.relinked,resolved,names,peak:+peak.toFixed(3),tracks:after.project.song.tracks.length};});
console.log(JSON.stringify(r,null,1));
const ok=r.missingBefore===3&&r.missingAfter===0&&r.relinked>=5&&r.resolved&&r.names.some(n=>/Spectre - Voix/.test(n))&&r.names.some(n=>/Abîme - Voix/.test(n))&&r.peak>0.01&&!errors.length;
console.log(errors.length?'errors '+JSON.stringify(errors):'',ok?'PASS projet portable relié aux banques de l’appareil':'FAIL projet portable');await b.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.stack);process.exit(1);});


