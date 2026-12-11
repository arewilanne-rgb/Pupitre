// 3.29.33 : export WAV depuis le vrai studio (renderDaw) : la fenêtre de suivi montre les étapes et l'avancement, le
// fichier part avec le bon nom, et le mode « Masterisé » applique réellement le mastering du morceau (avant : rendu
// brut quel que soit le libellé). Comparaison : masterisé (limiteur de mastering, +12 dB d'entrée) contre mixage brut.
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.NM||'/opt/node22/lib/node_modules')+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');const T={'.js':'text/javascript','.json':'application/json','.css':'text/css','.html':'text/html','.wasm':'application/wasm'};
const server=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end();}r.setHeader('Content-Type',T[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(r);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});const p=await b.newPage({acceptDownloads:true});const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto('http://127.0.0.1:'+server.address().port+'/');await p.waitForTimeout(2500);
const r=await p.evaluate(async()=>{const st=await import('/js/state.js'),S=await import('/js/daw/song.js'),A=await import('/js/audio.js'),daw=await import('/js/daw/daw.js'),FE=await import('/js/file-export.js');
 A.transport.stop();const pr=st.newProject();pr.song=S.emptySong(pr);const t=S.newTrack('piano','Piano');t.clips=[S.newClip(0,16,Array.from({length:24},(_,i)=>({t:i*0.5,d:0.45,m:60+(i*5)%14,v:0.8})))];pr.song.tracks=[t];pr.song.bars=4;
 pr.song.mastering={on:true,preset:'',target:-14,fx:[{id:'m1',type:'limiter',on:true,params:{drive:12,ceiling:-1}}]};
 st.update(x=>{Object.keys(x).forEach(k=>delete x[k]);Object.assign(x,pr);});
 const mount=document.createElement('div');document.body.append(mount);daw.renderDaw(mount,{go:()=>{}});await new Promise(r=>setTimeout(r,500));
 // capture des fichiers enregistrés (saveBlob → lien de téléchargement dans le navigateur)
 const saved=[];const orig=URL.createObjectURL;URL.createObjectURL=blob=>{saved.push(blob);return orig.call(URL,blob);};
 const watch=async(mode)=>{const seen=new Set();window.pupitreRunWavExport({rate:48000,bits:32,mode,originals:true,dither:false});const t0=performance.now();let text='',bar=null;
  while(performance.now()-t0<120000){const sh=[...document.querySelectorAll('.sheet, [role=dialog]')].pop();text=sh?.querySelector('.sheet-text')?.textContent||'';bar=sh?.querySelector('progress');if(text)seen.add(text.replace(/ · \d+ %/,' · %'));if(/Export terminé|Export impossible/.test(text))break;await new Promise(r=>setTimeout(r,40));}
  const sh=[...document.querySelectorAll('.sheet, [role=dialog]')].pop();const info=sh?.querySelector('.fine')?.textContent||'';sh?.querySelector('button.btn')?.click();await new Promise(r=>setTimeout(r,300));return{text,info,phases:[...seen]};};
 const ms=await watch('master');const raw=await watch('raw');
 const level=async blob=>{const ab=await blob.arrayBuffer();const buf=await new OfflineAudioContext(2,48000,48000).decodeAudioData(ab);let e=0,n=0;for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(const v of d){e+=v*v;n++;}}return +(10*Math.log10(e/n)).toFixed(1);};
 const wavs=saved.filter(x=>x.type==='audio/wav');
 return{master:ms,raw,files:wavs.length,levels:wavs.length>=2?[await level(wavs[0]),await level(wavs[1])]:null};});
console.log(JSON.stringify(r,null,1));
const ok=/Export terminé : .*-master\.wav/.test(r.master.text)&&/Export terminé : .*-brut\.wav/.test(r.raw.text)&&r.master.phases.some(x=>/Calcul du mixage/.test(x))&&r.master.phases.some(x=>/Chargement des sons/.test(x))&&/crête/.test(r.master.info)&&r.files===2&&r.levels&&r.levels[0]>r.levels[1]+2&&!errors.length;
fs.mkdirSync(path.resolve(__dirname,'../reports/3.29.33'),{recursive:true});fs.writeFileSync(path.resolve(__dirname,'../reports/3.29.33/wav-export-32933-browser.json'),JSON.stringify({...r,errors},null,1));
console.log(errors.length?'errors '+JSON.stringify(errors):'',ok?'PASS export WAV':'FAIL export WAV');await b.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.stack);process.exit(1);});


