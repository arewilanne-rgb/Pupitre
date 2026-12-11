// 3.29.27 : interface de l'auteur (Felt & Fog FREE) : boutons placés, couleurs, couverture réduite, validation des styles,
// molette déplaçable. Archive : presets réels, WAV de synthèse, image de fond de test (FELTFOG_IMG_ZIP).
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.NM||'/opt/node22/lib/node_modules')+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www'),ZIP=process.env.FELTFOG_IMG_ZIP||'/home/claude/work/ffzip/FeltFogFREE-img.zip';
const T={'.js':'text/javascript','.json':'application/json','.css':'text/css','.html':'text/html','.wasm':'application/wasm'};
const server=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/archive'){r.setHeader('Content-Type','application/zip');return fs.createReadStream(ZIP).pipe(r);}if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end();}r.setHeader('Content-Type',T[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(r);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto('http://127.0.0.1:'+server.address().port+'/');await p.waitForTimeout(2000);
const r=await p.evaluate(async()=>{const D=await import('/js/decent-staged.js'),P=await import('/js/daw/author-panel.js'),K=await import('/js/packs.js');
 const blob=await(await fetch('/archive')).blob(),res=await D.installDecentStaged(new File([blob],'Felt & Fog FREE.zip'));const m=res.meta;
 const H=m.instruments.find(I=>/Hoffmann/.test(I.nom)),ui=H.ui;let live=[],done=[];
 const panel=P.authorPanel(H,H.controls,()=>({}),{show:(c,x)=>Math.round(x*100)+' %',live:(c,x)=>live.push([c.id,x]),done:(c,x)=>done.push([c.id,x]),redraw:()=>{}});
 const host=document.createElement('div');host.style.cssText='position:fixed;left:0;top:0;width:900px;z-index:99999;background:#111;padding:8px';host.append(panel.el);document.body.append(host);
 await new Promise(r=>setTimeout(r,200));
 // vraie vue de la piste (daw.js) : interface de l'auteur puis liste à un appui
 const W=await import('/js/daw/daw.js'),view=W.instrumentControls({id:'t-ff',inst:H.id,fx:[]},H),host2=document.createElement('div');host2.append(view);document.body.append(host2);
 // 3.29.31 : vue par défaut = panneau rangé (cartes de couches et de rôles), puis Liste, puis Plan de l'auteur
 const click=t=>[...host2.querySelectorAll('button')].find(b=>b.textContent===t)?.click();
 const trackView={panel:!!host2.querySelector('.ip-panel'),layerCards:host2.querySelectorAll('.ip-layer').length,ipKnobs:host2.querySelectorAll('.ip-knob').length,sections:[...host2.querySelectorAll('.ip-card-head b')].map(b=>b.textContent),listRows:host2.querySelectorAll('.inst-ctl-row').length};
 click('Liste');trackView.afterList=host2.querySelectorAll('.inst-ctl-row').length;trackView.panelAfter=!!host2.querySelector('.ip-panel');click('Plan de l’auteur');trackView.plan=!!host2.querySelector('.author-panel');click('Panneau');try{localStorage.removeItem('pupitre.instView');}catch{}host2.remove();
 const kn=host.querySelector('.author-knob'),rc=kn.getBoundingClientRect();
 return{placed:ui.controls.length,total:H.controls.length,labels:ui.labels.length,cover:(ui.cover||'').slice(0,23),coverKB:Math.round((ui.cover||'').length/1024),bgColor:ui.bgColor||null,
  valid:K.validAuthorUi(ui,H.controls),badRejected:!K.validAuthorUi({...ui,bgColor:'red;background:url(x)'},H.controls),cells:host.querySelectorAll('.author-cell').length,toggles:host.querySelectorAll('.author-toggle').length,menus:host.querySelectorAll('.author-menu').length,
  knob:{x:rc.x+rc.width/2,y:rc.y+rc.height/2,w:Math.round(rc.width)},trackView,fid:H.fidelity.reproduced.filter(t=>/Interface/.test(t))};});
await p.mouse.move(r.knob.x,r.knob.y);await p.mouse.down();await p.mouse.move(r.knob.x,r.knob.y-60,{steps:6});await p.mouse.up();
r.afterDrag=await p.evaluate(()=>document.querySelector('.author-knob').getAttribute('aria-valuenow'));
fs.mkdirSync(path.resolve(__dirname,'../reports/3.29.27'),{recursive:true});await p.screenshot({path:path.resolve(__dirname,'../reports/3.29.27/author-panel.png'),clip:{x:0,y:0,width:920,height:480}});
console.log(JSON.stringify(r,null,1));
const ok2=r.trackView.panel&&r.trackView.layerCards===3&&r.trackView.sections.includes('Salle et effets')&&r.trackView.ipKnobs>=20&&r.trackView.plan&&!r.trackView.panelAfter&&r.trackView.afterList===r.total&&r.valid&&r.badRejected&&r.placed>=10&&r.cells>=10&&r.toggles>=1&&r.menus>=1&&r.cover==='data:image/jpeg;base64,'&&r.fid.length===1&&Number(r.afterDrag)>0&&!errors.length;
fs.writeFileSync(path.resolve(__dirname,'../reports/3.29.27/author-ui-32927-browser.json'),JSON.stringify({...r,errors},null,1));
console.log(errors.length?'errors '+JSON.stringify(errors):'',ok2?'PASS interface auteur':'FAIL interface auteur');await b.close();server.close();process.exit(ok2?0:1);})().catch(e=>{console.log('FAIL',e.stack);process.exit(1);});


