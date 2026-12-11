// 3.29.26 : presets d'effets par instrument. Rendu de chaque preset sur une note adaptée à l'instrument
// (niveau raisonnable, pas de NaN, pas de silence), puis feuille « Effets » d'une piste de piano et de violon.
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.NM||'/opt/node22/lib/node_modules')+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const T={'.js':'text/javascript','.json':'application/json','.css':'text/css','.html':'text/html','.wasm':'application/wasm'};
const server=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}res.setHeader('Content-Type',T[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1280,height:800}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');await page.waitForTimeout(2500);
const r=await page.evaluate(async()=>{const F=await import('/js/fxrack.js'),PR=await import('/js/fx-presets.js'),S=await import('/js/fx-studio.js');
 // note de test par famille : registre et durée typiques
 const NOTE={piano:[262,.8],violons:[659,1.5],violoncelles:[131,1.5],cordes:[392,1.5],bois:[784,1],cuivres:[349,1.2],choeur:[440,1.8],harpe:[523,.5],cloches:[1047,.4],tambours:[65,.25],guitare:[196,.6],nappes:[220,2]};
 const rms=a=>{let s=0;for(const v of a)s+=v*v;return Math.sqrt(s/a.length);};
 const run=async(type,params,fam)=>{const sr=44100,secs=5,[f,len]=NOTE[fam];const c=new OfflineAudioContext(2,sr*secs,sr),src=c.createBufferSource(),n=Math.floor(sr*len),b=c.createBuffer(1,n,sr),d=b.getChannelData(0);
  for(let i=0;i<n;i++){const t=i/sr,env=fam==='tambours'||fam==='harpe'||fam==='cloches'||fam==='piano'?Math.exp(-t*(fam==='tambours'?12:3)):Math.min(1,t/.08,(len-t)/.1);d[i]=.25*env*(Math.sin(2*Math.PI*f*t)+.4*Math.sin(4*Math.PI*f*t)+.2*Math.sin(6*Math.PI*f*t));}
  src.buffer=b;if(type==='spaceverb')await S.prepareStudioReverb(c,params);
  const fx=F.createEffect(c,type,params,{bpm:()=>90,sidechain:()=>null,origin:()=>0});src.connect(fx.input);fx.output.connect(c.destination);src.start(.05);const out=await c.startRendering();
  const L=out.getChannelData(0),R=out.getChannelData(1);let peak=0,bad=0;for(let i=0;i<L.length;i++){if(!Number.isFinite(L[i])||!Number.isFinite(R[i]))bad++;peak=Math.max(peak,Math.abs(L[i]),Math.abs(R[i]));}
  const dry=rms(d),wet=Math.max(rms(L),rms(R))*Math.sqrt(L.length/n);// énergie totale ramenée à la durée de la note
  return {peak:+peak.toFixed(3),bad,db:+(20*Math.log10(wet/dry)).toFixed(1)};};
 const rows=[];
 for(const type of Object.keys(F.EFFECTS))for(const p of PR.effectPresets(type).filter(x=>x.for)){const x=await run(type,p.params,p.for[0]);rows.push({type,id:p.id,fam:p.for[0],...x});}
 return rows;});
const fails=r.filter(x=>x.bad||x.peak>1.2||x.db<-14||x.db>9);
console.log(JSON.stringify({count:r.length,minDb:Math.min(...r.map(x=>x.db)),maxDb:Math.max(...r.map(x=>x.db)),maxPeak:Math.max(...r.map(x=>x.peak)),fails}));
// Interface : piste de piano puis de violons
const ui=await page.evaluate(async()=>{const st=await import('/js/state.js'),ui=await import('/js/daw/fxrackui.js');
 const tracks=st.state.project.song.tracks;if(!tracks.length)throw Error('aucune piste');const t=tracks[0];
 const out={};
 for(const instId of ['piano','vln1']){
  st.update(p=>{p.song.tracks[0].inst=instId;p.song.tracks[0].fx=[];});
  ui.openFxRackSheet({trackId:t.id});await new Promise(r=>setTimeout(r,300));
  const sheetEl=[...document.querySelectorAll('.sheet, [role=dialog]')].pop();
  const add=[...sheetEl.querySelectorAll('button')].find(b=>/Ajouter un effet/.test(b.textContent));add.click();await new Promise(r=>setTimeout(r,200));
  const labels=[...sheetEl.querySelectorAll('.sheet-label')].map(x=>x.textContent);
  const delayBtn=[...sheetEl.querySelectorAll('.fx-add')].find(b=>b.querySelector('b')?.textContent==='Delay Studio');delayBtn.click();await new Promise(r=>setTimeout(r,400));
  const sel=sheetEl.querySelector('select.field');const groups=[...sel.querySelectorAll('optgroup')].map(g=>g.label+':'+g.children.length);
  const hint=sheetEl.querySelector('.fx-preset-hint')?.textContent||'';
  const first=sel.querySelector('optgroup option');sel.value=first.value;sel.dispatchEvent(new Event('change'));await new Promise(r=>setTimeout(r,300));
  const applied=st.state.project.song.tracks[0].fx[0]?.params;
  // recette de l'instrument
  const sheet2=[...document.querySelectorAll('.sheet, [role=dialog]')].pop();[...sheet2.querySelectorAll('button')].find(b=>/Ajouter un effet/.test(b.textContent)).click();await new Promise(r=>setTimeout(r,200));
  const own=sheet2.querySelector('.fx-add.recipe');const recipe=own?.querySelector('b')?.textContent;own?.click();await new Promise(r=>setTimeout(r,800));
  out[instId]={labels,groups:groups.slice(0,3),hint,firstPreset:first.textContent,appliedDiv:applied?.div,recipe,fxCount:st.state.project.song.tracks[0].fx.length};
  document.querySelectorAll('.sheet-close,[aria-label=Fermer]').forEach(b=>b.click());await new Promise(r=>setTimeout(r,200));
 }
 return out;});
console.log(JSON.stringify(ui));
const okUi=/Pour Piano/.test(ui.piano.groups[0])&&/Recettes pour Piano/.test(ui.piano.labels.join('|'))&&ui.piano.recipe==='Piano néo-classique'&&ui.piano.fxCount===5&&/Pour Violons I/.test(ui.vln1.groups[0])&&ui.vln1.recipe==='Violon solo lyrique'&&!!ui.piano.appliedDiv&&/en tête de liste/.test(ui.piano.hint);
const ok=!fails.length&&okUi&&!errors.length;
fs.mkdirSync(path.resolve(__dirname,'../reports/3.29.26'),{recursive:true});fs.writeFileSync(path.resolve(__dirname,'../reports/3.29.26/fx-presets-32926-browser.json'),JSON.stringify({renders:r,ui,errors},null,1));
console.log(errors.length?'errors '+JSON.stringify(errors):'',ok?'PASS presets par instrument':'FAIL presets par instrument');await browser.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.stack);process.exit(1);});


