// 3.29.36 : liaisons d'une banque Decent monophonique (tags + glissé + vibrato LFO), notes écrites à 98 % : la note étouffée
// pendant son relâchement ne doit plus perdre la moitié de son niveau d'un coup (cancelAndHoldAtTime sur setTargetAtTime),
// elle suit le glissé de la nouvelle note, et le vibrato ne s'installe plus d'un coup.
// rend une phrase legato de la voix seule (sans salle) et enregistre le WAV mono 32 bits flottants
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.NM||'/opt/node22/lib/node_modules')+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www'),ZIP=process.env.ASHVAR_ZIP||'/home/claude/work/ashvar3/ASHVAR-ebauche3-sifflement.zip';
const T={'.js':'text/javascript','.json':'application/json','.css':'text/css','.html':'text/html','.wasm':'application/wasm'};
const server=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/archive')return fs.createReadStream(ZIP).pipe(r);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end();}r.setHeader('Content-Type',T[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(r);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto('http://127.0.0.1:'+server.address().port+'/');await p.waitForTimeout(2000);
const got=[];await p.exposeFunction('save',(b64)=>got.push(Buffer.from(b64,'base64')));
await p.evaluate(()=>{window.__gap=0.98});const r=await p.evaluate(async()=>{const D=await import('/js/decent-staged.js'),A=await import('/js/audio.js'),S=await import('/js/daw/song.js'),st=await import('/js/state.js'),{inst}=await import('/js/instruments.js');
 st.updateSettings(s=>{s.bankAutoLevel=false;});
 const res=await D.installDecentStaged(new File([await(await fetch('/archive')).blob()],'p'+Math.random()+'.zip'));const V=res.meta.instruments.map(x=>inst(x.id)).find(x=>/Voix/.test(x.nom));
 const pr=st.newProject();pr.song=S.emptySong(pr);pr.song.bpm=60;
 const mel=[[57,2],[62,2],[65,1.5],[64,.5],[62,2],[60,1],[58,1],[57,3]];let t=0;const notes=mel.map(([m,d])=>{const n={t,d:d*(+(window.__gap||1)),m,v:.75};t+=d;return n;});
 const tv=S.newTrack(V.id,'A');tv.legato='leg';if(window.__noexpr)tv.expr=false;tv.clips=[S.newClip(0,16,notes)];pr.song.tracks=[tv];pr.song.bars=4;st.update(x=>{Object.keys(x).forEach(k=>delete x[k]);Object.assign(x,pr);});
 const ev=S.songEvents(pr.song);A.audioStats?.(true);const buf=await A.renderOffline(ev,60,16,48000,null,{mastering:[],raw:true});
 const d=buf.getChannelData(0);const u8=new Uint8Array(d.buffer.slice(0));let s='';for(let k=0;k<u8.length;k+=32768)s+=String.fromCharCode.apply(null,u8.subarray(k,k+32768));await window.save(btoa(s));
 return{starts:ev.map(e=>e.beat),stats:A.audioStats?.(false)};});
// clics : énergie au-dessus de 4 kHz sur 4 ms comparée à son niveau sur 200 ms (une prise coupée net = bouffée large bande)
 const x=new Float32Array(got[0].buffer,got[0].byteOffset,got[0].length/4),sr=48000,N=x.length;
 // passe-haut simple d'ordre 4 (deux biquads) puis enveloppe
 const hp=(sig,f)=>{const w=2*Math.PI*f/sr,c=Math.cos(w),a=Math.sin(w)/(2*Math.SQRT1_2),b0=(1+c)/2,b1=-(1+c),b2=(1+c)/2,a0=1+a,a1=-2*c,a2=1-a,o=new Float32Array(sig.length);let x1=0,x2=0,y1=0,y2=0;for(let i=0;i<sig.length;i++){const y=(b0*sig[i]+b1*x1+b2*x2-a1*y1-a2*y2)/a0;x2=x1;x1=sig[i];y2=y1;y1=y;o[i]=y;}return o;};
 const h=hp(hp(hp(hp(x,5000),5000),5000),5000),win=192,big=9600,e=[];for(let i=0;i+win<N;i+=96){let s2=0;for(let j=i;j<i+win;j++)s2+=h[j]*h[j];e.push(Math.sqrt(s2/win));}
 const clicks=[];const k=big/96;for(let i=k;i<e.length-k;i++){let m=0;for(let j=i-k;j<i+k;j++)m+=e[j];m/=2*k;const db=20*Math.log10(e[i]/(m+1e-12));if(db>8&&(!clicks.length||i*96/sr-clicks[clicks.length-1]>0.05))clicks.push(+(i*96/sr).toFixed(3));}
 const st=r.stats||{};const ok=!errors.length&&clicks.length===0&&(st.legatoFollows||0)>0&&(st.authorGlides||0)>=5;
 console.log(JSON.stringify({clicks,glides:st.authorGlides,follows:st.legatoFollows,errors}));
 fs.mkdirSync(path.resolve(__dirname,'../reports/3.29.36'),{recursive:true});fs.writeFileSync(path.resolve(__dirname,'../reports/3.29.36/legato-mapped-32936-browser.json'),JSON.stringify({clicks,stats:{glides:st.authorGlides,follows:st.legatoFollows},errors},null,1));
 console.log(ok?'PASS liaisons des banques monophoniques sans clic':'FAIL liaisons des banques monophoniques');await b.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.stack);process.exit(1);});


