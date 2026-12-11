// ASHVÁR (ébauche) : import de la bibliothèque Decent synthétisée, fidélité (vibrato, glissé, couches, molette), puis
// rendu d'une phrase de démonstration par le moteur de Pupitre (voix legato + bourdon + effets, molette CC1 en courbe).
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.NM||'/opt/node22/lib/node_modules')+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www'),ZIP=process.env.ASHVAR_ZIP||'/home/claude/work/ashvar/ASHVAR-ebauche.zip',OUT=process.env.ASHVAR_OUT||'/home/claude/work/ashvar/demo';
const T={'.js':'text/javascript','.json':'application/json','.css':'text/css','.html':'text/html','.wasm':'application/wasm'};
const server=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/archive')return fs.createReadStream(ZIP).pipe(r);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end();}r.setHeader('Content-Type',T[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(r);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto('http://127.0.0.1:'+server.address().port+'/');await p.waitForTimeout(2500);
await p.exposeFunction('saveWav',(name,b64)=>{fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(path.join(OUT,name),Buffer.from(b64,'base64'));});
const r=await p.evaluate(async({process_env_full,prefix})=>{const D=await import('/js/decent-staged.js'),A=await import('/js/audio.js'),S=await import('/js/daw/song.js'),st=await import('/js/state.js'),M=await import('/js/daw/automaster.js'),{inst}=await import('/js/instruments.js');
 st.updateSettings(s=>{s.bankAutoLevel=false;});
 const res=await D.installDecentStaged(new File([await(await fetch('/archive')).blob()],prefix+'.zip'));
 const list=res.meta.instruments.map(x=>inst(x.id));const find=re=>list.find(x=>re.test(x.nom));
 const V=find(/Voix/),B=find(/Bourdon/),E=find(/Effets/);
 const info=list.map(x=>({nom:x.nom,range:x.range,controls:(x.controls||[]).map(c=>c.label+(c.cc?' (CC'+c.cc+')':'')),fidelity:x.fidelity,unsupportedCC:x.unsupportedCC||null,ui:!!x.ui}));
 // morceau de démonstration : ré mineur, 60 à la noire
 const pr=st.newProject();pr.song=S.emptySong(pr);pr.song.bpm=pr.bpm=60;
 const mel=[[57,2],[62,2],[65,3],[64,1],[62,2],[60,1],[58,1],[57,4],[55,2],[58,2],[57,1.5],[55,.5],[53,2],[52,2],[53,1],[55,1],[57,6]];
 let t=0;const notes=mel.map(([m,d])=>{const n={t,d:d*0.98,m,v:0.75};t+=d;return n;});
 const tv=S.newTrack(V.id,'ASHVÁR');tv.legato='leg';tv.clips=[S.newClip(0,36,notes)];
 tv.auto={mod:[{b:0,v:.25},{b:6,v:.72},{b:12,v:.42},{b:16,v:.55},{b:19,v:.92},{b:24,v:.5},{b:30,v:.62},{b:34,v:.18}]};
 const tb=S.newTrack(B.id,'Bourdon',1);tb.clips=[S.newClip(0,36,[{t:0,d:35,m:38,v:.6},{t:16,d:19,m:45,v:.45}])];
 const te=S.newTrack(E.id,'Effets',2);te.clips=[S.newClip(0,36,[{t:0,d:4,m:48,v:.7},{t:14.5,d:2,m:50,v:.75},{t:30,d:3.5,m:55,v:.6}])];
 pr.song.tracks=[tv,tb,te];pr.song.bars=10;st.update(x=>{Object.keys(x).forEach(k=>delete x[k]);Object.assign(x,pr);});
 const solo=process_env_full?[[tv],[tv,tb,te]]:[[tv,tb]];const out=[];
 for(const [i,tracks] of solo.entries()){pr.song.tracks=tracks;const ev=S.songEvents(pr.song);const buf=await A.renderOffline(ev,60,41,48000,null,{mastering:[]});
  let peak=0;for(let c=0;c<buf.numberOfChannels;c++)for(const v of buf.getChannelData(c))peak=Math.max(peak,Math.abs(v));
  // WAV 16 bits stéréo
  const n=buf.length,ch=[buf.getChannelData(0),buf.getChannelData(buf.numberOfChannels>1?1:0)],g=peak>0.89?0.89/peak:1;const ab=new ArrayBuffer(44+n*4),dv=new DataView(ab);const w=(o,s)=>[...s].forEach((c,k)=>dv.setUint8(o+k,c.charCodeAt(0)));
  w(0,'RIFF');dv.setUint32(4,36+n*4,true);w(8,'WAVEfmt ');dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,2,true);dv.setUint32(24,48000,true);dv.setUint32(28,192000,true);dv.setUint16(32,4,true);dv.setUint16(34,16,true);w(36,'data');dv.setUint32(40,n*4,true);
  for(let k=0;k<n;k++)for(let c=0;c<2;c++)dv.setInt16(44+k*4+c*2,Math.max(-32767,Math.min(32767,Math.round(ch[c][k]*g*32767))),true);
  const u8=new Uint8Array(ab);let s='';for(let k=0;k<u8.length;k+=32768)s+=String.fromCharCode.apply(null,u8.subarray(k,k+32768));await window.saveWav(prefix+(solo.length>1?(i?'-ensemble':'-voix-seule'):'')+'.wav',btoa(s));
  out.push({events:ev.length,lufs:+M.analyzeBuffer(buf).lufs.toFixed(1),peakDb:+(20*Math.log10(peak)).toFixed(1)});}
 return{installed:list.length,info,renders:out};},{process_env_full:!!process.env.ASHVAR_FULL,prefix:process.env.ASHVAR_PREFIX||'ashvar-demo'});
console.log(JSON.stringify(r,null,1));
const v=r.info.find(x=>/Voix/.test(x.nom));const rep=JSON.stringify(v?.fidelity?.reproduced||[]);
const ok=r.installed===3&&v&&v.controls.some(c=>/Dynamique.*CC1/.test(c))&&/ibrato/.test(rep)&&r.renders.every(x=>x.lufs>-40&&x.peakDb<3)&&!errors.length;
console.log(errors.length?'errors '+JSON.stringify(errors):'',ok?'PASS ASHVÁR ébauche':'FAIL ASHVÁR ébauche');await b.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.stack);process.exit(1);});


