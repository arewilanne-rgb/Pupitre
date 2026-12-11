// 3.29.26 : Felt & Fog FREE (Renger Koning, Decent Sampler) : bus d'envoi « Reverb » (convolution) et « Delay »
// convertis en effets de l'instrument ; cases de couche = état enregistré ; « Low Cut » (passe-haut) ne pilote plus
// le passe-bas. Archive de test : vrais presets de l'auteur, WAV de synthèse aux mêmes chemins (FELTFOG_ZIP).
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.NM||'/opt/node22/lib/node_modules')+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www'),ZIP=process.env.FELTFOG_ZIP||'/home/claude/work/ffzip/FeltFogFREE.zip';
const T={'.js':'text/javascript','.json':'application/json','.css':'text/css','.html':'text/html','.wasm':'application/wasm'};
const server=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/archive'){r.setHeader('Content-Type','application/zip');return fs.createReadStream(ZIP).pipe(r);}if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end();}r.setHeader('Content-Type',T[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(r);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto('http://127.0.0.1:'+server.address().port+'/');await p.waitForTimeout(2000);
const r=await p.evaluate(async()=>{const D=await import('/js/decent-staged.js'),A=await import('/js/audio.js');
 const blob=await(await fetch('/archive')).blob(),res=await D.installDecentStaged(new File([blob],'Felt & Fog FREE.zip'));const m=res.meta,rows=[];
 for(const I of m.instruments){const s=m.manifest[I.sample],chain=s.dfx?.chain||[];
  const b=await A.renderOffline([{inst:I.id,midi:60,beat:0,dur:3,vel:.7,opts:{bus:'ff'}},{inst:I.id,midi:72,beat:4,dur:2,vel:.5,opts:{bus:'ff'}}],60,10,48000,null,{raw:true,mastering:[]});
  let peak=0,bad=0,late=0;for(let c=0;c<b.numberOfChannels;c++){const d=b.getChannelData(c);for(let i=0;i<d.length;i++){const v=d[i];if(!Number.isFinite(v))bad++;peak=Math.max(peak,Math.abs(v));if(i>48000*8.5)late=Math.max(late,Math.abs(v));}}
  rows.push({fidelity:I.fidelity,name:I.nom,fx:chain.map(e=>e.type+(e.send!=null?'→bus'+e.send:'')+(e.type==='conv'?' '+e.mix+' ('+(e.irOptions?.length||0)+' salles)':e.type==='delay'?' '+e.wet:'')),sends:[...new Set(s.regions.filter(r=>r.sends).map(r=>JSON.stringify(r.sends)))],controls:(I.controls||[]).length,regions:s.regions.filter(r=>r.art!=='__ir').length,peak:+peak.toFixed(3),bad,tail:+late.toFixed(4)});}
  // 3.29.27 : interrupteurs de couche : allumer l'essaim de Hoffmann ajoute du son ; le couper n'en laisse aucune trace
  const H=m.instruments.find(I=>/Hoffmann/.test(I.nom)),sw=H.controls.find(c=>/Couche · Minimal Swarm/.test(c.label)),en=b=>{let e=0;for(let c=0;c<b.numberOfChannels;c++)for(const v of b.getChannelData(c))e+=v*v;return e;};
  const one=async ctl=>{A.setTrackControls('ffsw',ctl);return en(await A.renderOffline([{inst:H.id,midi:60,beat:0,dur:3,vel:.7,opts:{bus:'ffsw'}}],60,5,48000,null,{raw:true,mastering:[]}));};
  const off=await one({}),on=await one({[sw.id]:1});
 return{programs:res.programs,rows,layerSwitch:{default:sw.d,offEnergy:+off.toFixed(3),onEnergy:+on.toFixed(3)}};});
console.log(JSON.stringify(r,null,1));
const ok=r.rows.every(x=>x.fidelity?.reproduced?.some(t=>/Bus d’effets/.test(t)))&&r.layerSwitch.default===0&&r.layerSwitch.onEnergy>r.layerSwitch.offEnergy*1.03&&r.rows.length===7&&r.rows.every(x=>!x.bad&&x.peak>.01&&x.peak<2&&x.fx.some(f=>f.startsWith('conv'))&&x.regions>=13)&&!errors.length;
fs.mkdirSync(path.resolve(__dirname,'../reports/3.29.26'),{recursive:true});fs.writeFileSync(path.resolve(__dirname,'../reports/3.29.26/feltfog-32926-browser.json'),JSON.stringify({...r,errors},null,1));
console.log(errors.length?'errors '+JSON.stringify(errors):'',ok?'PASS Felt & Fog':'FAIL Felt & Fog');await b.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.stack);process.exit(1);});


