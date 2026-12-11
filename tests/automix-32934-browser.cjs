// 3.29.34 : mixage automatique : analyse de tout le morceau (progression, annulation), suivi par passage (l'accompagnement
// recule seulement là où il couvre la mélodie), masquages (égaliseur ciblé), placement (plans d'orchestre, profondeur,
// banques importées comprises), volume de banque quand le fader ne suffit pas ; puis la vraie feuille du studio.
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.NM||'/opt/node22/lib/node_modules')+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www'),ZIP=process.env.SPIKY_ZIP||'/home/claude/work/spiky/Spiky.zip';const T={'.js':'text/javascript','.json':'application/json','.css':'text/css','.html':'text/html','.wasm':'application/wasm'};
const server=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/archive')return fs.createReadStream(ZIP).pipe(r);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end();}r.setHeader('Content-Type',T[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(r);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.goto('http://127.0.0.1:'+server.address().port+'/');await p.waitForTimeout(2500);
const r=await p.evaluate(async()=>{const st=await import('/js/state.js'),S=await import('/js/daw/song.js'),A=await import('/js/audio.js'),M=await import('/js/daw/automix.js'),D=await import('/js/decent-staged.js'),C=await import('/js/bank-config.js'),daw=await import('/js/daw/daw.js');
 st.updateSettings(s=>{s.bankAutoLevel=false;});
 const res=await D.installDecentStaged(new File([await(await fetch('/archive')).blob()],'Spiky Felt.zip'));const quiet=res.meta.instruments[0].id;
 A.transport.stop();const pr=st.newProject();pr.song=S.emptySong(pr);pr.song.bars=8;pr.bpm=120;
 const N=(t,d,m,v)=>({t,d,m,v});
 const lead=S.newTrack('fl','Flûte');lead.clips=[S.newClip(0,16,[...Array(16)].map((_,i)=>N(i,0.9,76+(i%5)*2,0.55))),S.newClip(24,8,[...Array(8)].map((_,i)=>N(i,0.9,79+(i%3)*2,0.55)))];
 const pad=S.newTrack('vla','Altos');pad.clips=[S.newClip(0,32,[0,8,16,24].flatMap(b=>[N(b,8,64,0.95),N(b,8,67,0.95),N(b,8,71,0.95)]))];
 const v2=S.newTrack('vln2','Violons 2');v2.clips=[S.newClip(0,32,[0,8,16,24].map(b=>N(b,8,74,0.9)))];
 const bass=S.newTrack('cb','Contrebasses');bass.clips=[S.newClip(0,32,[...Array(8)].map((_,i)=>N(i*4,4,36+(i%2)*5,0.7)))];
 const q=S.newTrack(quiet,'Feutre');q.clips=[S.newClip(0,32,[...Array(16)].map((_,i)=>N(i*2,1.5,60+(i%4)*3,0.5)))];
 pr.song.tracks=[lead,pad,v2,bass,q];st.update(x=>{Object.keys(x).forEach(k=>delete x[k]);Object.assign(x,pr);});
 const song=st.state.project.song,roles=M.guessRoles(song);roles[lead.id]='lead';roles[pad.id]='harmony';roles[v2.id]='harmony';roles[bass.id]='bass';roles[q.id]='harmony';
 // annulation : s'arrête après la première piste
 let steps=[];const stopped=await M.analyzeSong(song,120,{onStep:s=>steps.push(s.text),shouldStop:()=>steps.length>=2});
 const progress=[];const meas=await M.analyzeSong(song,120,{onStep:s=>progress.push(+(s.p||0).toFixed(2))});
 const bankOf=id=>{const I=(window.__inst||null);return null;};
 const {inst}=await import('/js/instruments.js'),{sampleMeta}=await import('/js/samples.js');
 const bo=id=>{const I=inst(id);return I?.pack&&sampleMeta(I.sample)?.mapped?C.bankConfOf(I):null;};
 const am=M.proposeMix(song,roles,meas,{seating:'americaine',bankOf:bo}),eu=M.proposeMix(song,roles,meas,{seating:'europeenne',bankOf:bo});
 const ride=am.per[pad.id].ride||[],rideAt=b=>S.autoValue(ride,b,1);
 // fenêtres : la mélodie joue mesures 0-3 et 6-7, se tait 4-5
 const out={stoppedEarly:!!stopped.stopped,progress,W:meas.W,leadActive:meas.tracks[lead.id].active,
  pad:{vol:am.per[pad.id].vol,rideMax:am.per[pad.id].rideMax,rideBars:am.per[pad.id].rideBars,inLead:+rideAt(4).toFixed(3),outLead:+rideAt(19).toFixed(3),eq:am.per[pad.id].eq,depth:am.per[pad.id].depth},
  lead:{vol:am.per[lead.id].vol,ride:am.per[lead.id].ride,depth:am.per[lead.id].depth,pan:am.per[lead.id].pan},
  pans:{vln2am:am.per[v2.id].pan,vln2eu:eu.per[v2.id].pan,vlaAm:am.per[pad.id].pan,cbAm:am.per[bass.id].pan},
  quiet:{bank:am.per[q.id].bank,depth:am.per[q.id].depth,vol:am.per[q.id].vol,lufs:+am.per[q.id].lufs.toFixed(1)},
  masks:am.masks.map(m=>({v:m.victim===pad.id?'pad':m.victim===v2.id?'v2':m.victim===q.id?'q':m.victim===bass.id?'bass':'lead',k:m.keeper===lead.id?'lead':m.keeper,bands:m.bands})),tips:am.tips.length};
 // application et rendu : le gain de suivi agit vraiment
 st.update(x=>{M.applyMix(x.song,am.per);});const t2=st.state.project.song.tracks.find(t=>t.id===pad.id);
 out.applied={ride:!!t2.mixRide?.length,depth:t2.stageDepth,amfx:(t2.fx||[]).filter(f=>f.id.startsWith('am_')).length};
 const eng=await import('/js/daw/engine.js');await eng.syncBuses(st.state.project.song);
 const ren=async withRide=>{const s2=st.state.project.song,t=s2.tracks.find(x=>x.id===pad.id),keep=t.mixRide;if(!withRide)delete t.mixRide;const ev=S.songEvents({...s2,tracks:[t]}).concat(S.autoEvents({...s2,tracks:[t]},0,32));if(!withRide)t.mixRide=keep;
  const buf=await A.renderOffline(ev,120,32,16000,null,{mastering:[],raw:true});const d=buf.getChannelData(0),seg=(a,z)=>{let e=0;for(let i=Math.floor(a*16000);i<Math.floor(z*16000);i++)e+=d[i]*d[i];return 10*Math.log10(e/((z-a)*16000)+1e-20);};return{bar1:seg(2.2,3.8),bar4:seg(8.2,9.8)};};
 const w=await ren(true),wo=await ren(false);out.render={bar1Drop:+(wo.bar1-w.bar1).toFixed(1),bar4Drop:+(wo.bar4-w.bar4).toFixed(1)};
 // vraie feuille du studio : analyse puis application, sans erreur
 const mount=document.createElement('div');document.body.append(mount);daw.renderDaw(mount,{go:()=>{}});
 const ui=await import('/js/daw/automixui.js');ui.openAutoMix({});await new Promise(r=>setTimeout(r,200));
 const btn=t=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes(t));btn('Analyser le morceau').click();
 for(let i=0;i<600&&!btn('Appliquer le mixage');i++)await new Promise(r=>setTimeout(r,100));
 out.ui={sawApply:!!btn('Appliquer le mixage'),lines:[...document.querySelectorAll('.amx-name small')].map(x=>x.textContent).filter(x=>/Recule|Égaliseur|banque/.test(x)).length,masksShown:document.querySelectorAll('.sheet input[type=checkbox]').length};
 btn('Appliquer le mixage')?.click();await new Promise(r=>setTimeout(r,300));
 return out;});
console.log(JSON.stringify(r,null,1));
const ok=r.stoppedEarly&&r.progress.at(-1)===1&&r.pad.rideBars>0&&r.pad.inLead<0.95&&r.pad.outLead>0.99&&r.render.bar1Drop>1&&Math.abs(r.render.bar4Drop)<1
 &&r.pans.vln2am<0&&r.pans.vln2eu>0&&r.quiet.bank&&r.quiet.bank.db>0&&r.quiet.depth>0&&r.lead.depth<=0.12&&!r.lead.ride&&r.applied.ride&&r.applied.depth!==undefined&&r.ui.sawApply&&!errors.length;
fs.mkdirSync(path.resolve(__dirname,'../reports/3.29.34'),{recursive:true});fs.writeFileSync(path.resolve(__dirname,'../reports/3.29.34/automix-32934-browser.json'),JSON.stringify({...r,errors},null,1));
console.log(errors.length?'errors '+JSON.stringify(errors):'',ok?'PASS mixage automatique':'FAIL mixage automatique');await b.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.stack);process.exit(1);});


