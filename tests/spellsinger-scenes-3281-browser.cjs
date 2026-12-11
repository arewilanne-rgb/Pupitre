// 3.28.1 : préréglages « scène » de The Spellsinger : 18 préréglages tous différents, effets de piste valides,
// posés puis remplacés sans toucher aux effets de l'utilisateur, retirés par « Origine » ; rendu audible et distinct.
const fs=require('fs'),path=require('path'),http=require('http');
const {chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const root=path.resolve(__dirname,'..'),www=path.join(root,'app/src/main/assets/www'),fixture=fs.readFileSync(path.join(__dirname,'fixtures/spellsinger.dspreset'),'utf8');
const server=http.createServer((req,res)=>{const rel=decodeURIComponent(req.url.split('?')[0]);
 if(rel==='/test.html'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><html lang="fr"><link rel="stylesheet" href="/css/app.css"><body><div id="app"></div></body></html>');}
 const file=path.join(www,rel);if(!file.startsWith(www)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.statusCode=404;return res.end('missing');}
 res.setHeader('Content-Type',rel.endsWith('.js')?'text/javascript':rel.endsWith('.css')?'text/css':rel.endsWith('.json')?'application/json':'application/octet-stream');fs.createReadStream(file).pipe(res);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 const page=await browser.newPage({viewport:{width:980,height:780}});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port+'/test.html');
 const r=await page.evaluate(async xml=>{
  const D=await import('/js/decent.js'),IP=await import('/js/inst-presets.js'),FP=await import('/js/fx-presets.js'),FR=await import('/js/fxrack.js'),imp=await import('/js/bank-import.js'),w=await import('/js/wav.js'),A=await import('/js/audio.js'),st=await import('/js/state.js'),S=await import('/js/daw/song.js'),DAW=await import('/js/daw/daw.js');
  const out={};A.setEngine('hd');st.updateSettings(s=>{s.tutorialDone=true;s.autoClean=false;});
  const stat=D.staticDecent(xml,{}),presets=IP.presetsFor(stat.controls);
  out.count=presets.length;out.scenes=presets.filter(p=>p.fx).length;
  // tous différents : deux préréglages n'ont jamais les mêmes boutons ET les mêmes effets
  const key=p=>JSON.stringify([IP.presetValues(stat.controls,p.values),p.fx||[]]);out.unique=new Set(presets.map(key)).size===presets.length&&new Set(presets.map(p=>p.name)).size===presets.length;
  // effets valides : type connu, préréglage d'effet trouvé, réglages reconnus par l'effet
  out.bad=[];
  const resolve=(type,id)=>{const base=FR.defaultParams(type);if(!FR.EFFECTS[type])out.bad.push('type '+type);const found=id?FP.effectPresets(type).find(x=>x.id===id):null;if(id&&!found)out.bad.push(type+'/'+id);return{...base,...(found?.params||{})};};
  for(const p of presets){for(const [type,id,over] of p.fx||[]){const base=FR.defaultParams(type);for(const k of Object.keys(over||{}))if(!(k in base))out.bad.push(p.name+' : '+type+'.'+k);}IP.sceneRack(p,resolve);}
  // installe la vraie définition (sons de test) et applique les préréglages par la vraie feuille de piste
  const c=new OfflineAudioContext(1,44100,44100),b=c.createBuffer(1,44100,44100);let seed=3;for(let i=0;i<b.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;b.getChannelData(0)[i]=(seed/4294967296*2-1)*.15*Math.sin(i*2*Math.PI*330/44100);}
  const wav=w.encodeWav(b),res=await imp.installAnyBank({name:'The Spellsinger.dspreset',size:xml.length,arrayBuffer:async()=>new TextEncoder().encode(xml).buffer,resolveSample:async()=>wav});
  const id=res.meta.instruments[0].id,I=(await import('/js/instruments.js')).inst(id);
  st.update(p=>{p.song=S.emptySong(null);p.song.tracks[0].inst=id;p.song.tracks[0].fx=[{id:'fx_mine',type:'eq',on:true,params:FR.defaultParams('eq')}];});
  const tr=()=>st.state.project.song.tracks[0],box=DAW.instrumentControls(tr(),I);document.body.append(box);
  const chip=name=>[...document.querySelectorAll('.inst-presets .chip')].find(x=>x.textContent.replace(/^[✦★] /,'')===name);
  const click=async name=>{const t=tr();const fresh=DAW.instrumentControls(t,I);box.replaceChildren(...fresh.childNodes);chip(name).click();await new Promise(r=>setTimeout(r,20));};
  await click('Cathédrale');const a1=tr().fx.map(f=>f.id+':'+f.type);
  await click('Sous la crypte');const a2=tr().fx.map(f=>f.id+':'+f.type);
  await click('Voix claire');const a3=tr().fx.map(f=>f.id+':'+f.type);
  await click('Trou noir');await click('Origine');const a4=tr().fx.map(f=>f.id+':'+f.type),ctl=tr().instCtl;
  out.flow={a1,a2,a3,a4,ctl};
  out.flowOk=a1.join()==='fx_mine:eq,ip_abyss_0:abyss'&&a2.join()==='fx_mine:eq,ip_eq_0:eq,ip_abyss_1:abyss'&&a3.join()==='fx_mine:eq'&&a4.join()==='fx_mine:eq'&&ctl===null;
  box.remove();
  // rendu : deux scènes donnent des sons nettement différents du preset d'origine et entre elles
  const render=async p=>{const vals=p?IP.presetValues(I.controls,IP.presetsFor(I.controls).find(x=>x.name===p).values):{},rack=p?IP.sceneRack(IP.presetsFor(I.controls).find(x=>x.name===p),resolve):[];
   A.setBusParams('sp',{gain:1,pan:0});A.setTrackControls('sp',vals);A.setTrackFx('sp',rack);
   const buf=await A.renderOffline([{inst:id,midi:60,beat:0,dur:1,vel:.8,opts:{bus:'sp'}}],60,1,22050,null,{mastering:[],raw:true,tailSeconds:2});
   const d=buf.getChannelData(0),n=6,seg=[];for(let k=0;k<n;k++){let e=0;const from=Math.floor(k*d.length/n),to=Math.floor((k+1)*d.length/n);for(let i=from;i<to;i++)e+=d[i]*d[i];seg.push(10*Math.log10(e/(to-from)+1e-12));}return seg;};
  const dist=(x,y)=>Math.max(...x.map((v,i)=>Math.abs(v-y[i])));
  const o=await render(null),cat=await render('Cathédrale'),pul=await render('Litanie pulsée'),near=await render('Chant de près');
  A.setTrackFx('sp',[]);A.setTrackControls('sp',null);
  out.dist={cathedrale:+dist(o,cat).toFixed(1),pulsee:+dist(o,pul).toFixed(1),pres:+dist(o,near).toFixed(1),entre:+dist(cat,pul).toFixed(1)};
  return out;},fixture);
 console.log(JSON.stringify(r));
 const ok=r.count===18&&r.scenes===12&&r.unique&&!r.bad.length&&r.flowOk&&r.dist.cathedrale>6&&r.dist.pulsee>6&&r.dist.entre>6&&!errors.length;
 console.log(ok?'PASS scènes Spellsinger':'FAIL scènes Spellsinger',errors);await browser.close();server.close();process.exit(ok?0:1);
})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


