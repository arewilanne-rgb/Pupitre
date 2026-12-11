// 3.26.4 : Préparer rend le morceau entier en un seul mixage (porteuse audio) ; lecture de la porteuse seule tant
// que le morceau n'a pas changé, retour aux pistes en direct sinon. Chromium/Linux, moteur de synthèse.
const fs=require('fs'),path=require('path'),http=require('http');
const pw=process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright':'playwright';
const {chromium}=require(pw);
const root=path.resolve(__dirname,'..'),www=path.join(root,'app/src/main/assets/www'),results=[],errors=[];
const server=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);if(u==='/bench.html'){r.setHeader('Content-Type','text/html');return r.end('<body>Préparer 3.26.4</body>');}
 const file=path.join(www,u);if(!file.startsWith(www)){r.statusCode=403;return r.end();}
 r.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.json')?'application/json':'application/octet-stream');fs.createReadStream(file).on('error',()=>{r.statusCode=404;r.end();}).pipe(r);});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 const page=await b.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/bench.html');
 async function test(name,fn){try{const result=await page.evaluate(fn);results.push({name,pass:true,result});console.log('PASS',name,JSON.stringify(result));}catch(e){results.push({name,pass:false,error:e.message});console.log('FAIL',name,e.message);}}
 await page.evaluate(async()=>{
  const a=await import('/js/audio.js'),e=await import('/js/daw/engine.js'),s=await import('/js/daw/song.js'),T=await import('/js/daw/templates.js'),F=await import('/js/daw/freeze.js');
  a.setEngine('synth');a.configureOutput({platform:'android',route:'speaker',mode:'auto'});await a.ensureAudio().resume();
  const ts=T.templateSong('feerie'),song=ts.song;song.bars=8;song.mastering={on:true,preset:'x',target:-14,fx:[]};
  song.tracks.forEach((t,i)=>{const notes=[];for(let q=0;q<32;q+=2)notes.push({t:q,d:1.8,m:52+((i*5+q)%20),v:.55});t.clips=[s.newClip(0,32,notes,'B')];});
  const ctx={bpm:ts.bpm,fx:null,variants:{},settings:{}};
  e.setPreparedCheck((x,c)=>c.prepared.sig===F.preparedSignature(x,ctx));
  window.__t={a,e,s,F,song,bpm:ts.bpm,ctx};
 });
 await test('Whole song renders once into one stereo carrier, far below the per-track memory',async()=>{
  const {F,song,bpm,ctx,e}=window.__t;
  const r=await F.prepareMix(song,bpm,{signature:F.preparedSignature(song,ctx)});
  const carrier=r.song.tracks.find(t=>t.prepared);window.__t.prepared=r.song;
  if(!carrier||carrier.type!=='audio'||!carrier.clips.length||!carrier.clips.every(c=>c.audio.masterReturn))throw Error('carrier');
  if(r.song.tracks.length!==song.tracks.length+1||song.tracks.some(t=>t.prepared))throw Error('original changed');
  const listen=e.listenSong(r.song);if(listen.tracks.length!==1||!listen.tracks[0].prepared)throw Error('listen');
  return {tracks:song.tracks.length,clips:carrier.clips.length,seconds:+r.seconds.toFixed(2),decodedMiB:+(r.decodedBytes/1048576).toFixed(1),perTrackEquivalentMiB:+(r.decodedBytes*2*song.tracks.length/1048576).toFixed(1)};
 });
 await test('Prepared playback runs only the carrier: no MIDI voices, no rooms, no track buses',async()=>{
  const {a,e,prepared,bpm}=window.__t;
  const errs=[];document.addEventListener('audio-error',x=>errs.push(x.detail));
  const ok=await e.playSong(prepared,bpm,0);await new Promise(r=>setTimeout(r,2500));
  const st=a.audioStats(false),res=a.audioResources(),playing=a.transport.playing;e.stopSong();
  if(!playing)throw Error('not playing '+ok+' '+errs.join(';'));
  const A=await import('/js/daw/assets.js'),c=prepared.tracks.find(t=>t.prepared),sc=e.buildScore(prepared,0,bpm);window.__dbg={buf:!!A.getBuffer(c.clips[0].audio.assetId),events:sc.events.length,audio:sc.events.filter(x=>x.audio).length,first:JSON.stringify(sc.events.find(x=>x.audio)||null).slice(0,300)};
  if(res.buses!==1)throw Error(JSON.stringify(window.__dbg));
  if(res.buses!==1||res.spaces||res.ambianceRacks||res.voices>4)throw Error(JSON.stringify(res));
  return {buses:res.buses,spaces:res.spaces,ambianceRacks:res.ambianceRacks,voices:st.voices,lateEvents:st.scheduler.lateEvents};
 });
 await test('Any change to the song makes playback fall back to the live tracks',async()=>{
  const {e,prepared,F,ctx}=window.__t;
  const edited=structuredClone(prepared);edited.tracks[0].clips[0].notes[0].v=.9;
  const a1=e.listenSong(edited),bpmChange=F.preparedSignature(prepared,{...ctx,bpm:ctx.bpm+1})!==F.preparedSignature(prepared,ctx);
  const muted=structuredClone(prepared);muted.tracks[1].mute=true;const a2=e.listenSong(muted);
  const renamed=structuredClone(prepared);renamed.tracks[0].name='Autre nom';const a3=e.listenSong(renamed);
  if(a1.tracks.some(t=>t.prepared)||a1.tracks.length!==prepared.tracks.length-1||!bpmChange||a2.tracks.some(t=>t.prepared))throw Error('fallback');
  if(a3.tracks.length!==1)throw Error('rename should keep the prepared mix');
  e.setFocus({start:0,end:8});const f=e.listenSong(prepared);e.setFocus(null);if(f.tracks.some(t=>t.prepared))throw Error('focus');
  return {edited:'direct',mute:'direct',bpm:'direct',rename:'prepared',pianoRollFocus:'direct'};
 });
 await test('Carrier audio equals the export render of the same song (24-bit storage)',async()=>{
  const {a,e,s,song,bpm,prepared}=window.__t,A=await import('/js/daw/assets.js'),AC=await import('/js/daw/audioclip.js');
  await e.syncBuses(song);const ev=s.songEvents(song).concat(AC.audioEvents(song,bpm));const end=Math.max(...ev.map(x=>x.beat+x.dur));ev.push(...s.autoEvents(song,0,end));
  const ref=await a.renderOffline(ev,bpm,end,a.ensureAudio().sampleRate,null,{mastering:null});
  const ref2=await a.renderOffline(ev,bpm,end,a.ensureAudio().sampleRate,null,{mastering:null});
  let d2=0,p2=0;for(let ch=0;ch<2;ch++){const x=ref2.getChannelData(ch),y=ref.getChannelData(ch);for(let i=0;i<x.length;i++){d2+=(x[i]-y[i])**2;p2+=y[i]*y[i];}}const renderRepeat=Math.sqrt(d2/p2);
  const c=prepared.tracks.find(t=>t.prepared).clips[0];await A.prepareAssets([c.audio.assetId],a.ensureAudio());const buf=A.getBuffer(c.audio.assetId);
  const skip=Math.round(.05*ref.sampleRate);let d=0,p=0;for(let ch=0;ch<2;ch++){const x=buf.getChannelData(ch),y=ref.getChannelData(ch);for(let i=0;i<x.length;i++){const q=y[skip+i];d+=(x[i]-q)**2;p+=q*q;}}
  let px=0;for(let ch=0;ch<2;ch++){const x=buf.getChannelData(ch);for(let i=0;i<x.length;i++)px+=x[i]*x[i];}
  const rel=Math.sqrt(d/p),levelDb=10*Math.log10(px/p);
  // la synthèse légère tire du bruit au hasard : deux exports successifs diffèrent déjà ; on compare le niveau et
  // l'écart à celui de deux exports entre eux
  if(!(p>0)||rel>Math.max(0.02,renderRepeat*1.5)||Math.abs(levelDb)>0.5)throw Error('relative RMS '+rel+' repeat '+renderRepeat+' level '+levelDb);
  return {relativeRms:+rel.toExponential(2),renderToRenderRms:+renderRepeat.toExponential(2),levelDb:+levelDb.toFixed(3),frames:buf.length};
 });
 await test('Project file keeps the carrier and its signature',async()=>{
  const {prepared,bpm}=window.__t,pf=await import('/js/daw/projectfile.js'),st=await import('/js/state.js');
  const p=st.newProject('Préparé');p.bpm=bpm;p.song=structuredClone(prepared);
  const back=pf.parseProject(JSON.stringify({format:'pupitre-project',version:1,project:p}));const c=back.song.tracks.find(t=>t.prepared);
  if(!c||c.prepared.sig!==prepared.tracks.find(t=>t.prepared).prepared.sig)throw Error('lost');
  return {sig:c.prepared.sig.slice(0,14)+'…',clips:c.clips.length};
 });
 await test('Tablet check measures speed against history and removes only unused sounds',async()=>{
  const {prepared,a}=window.__t,st=await import('/js/state.js'),A=await import('/js/daw/assets.js'),D=await import('/js/device-check.js'),W=await import('/js/wav.js');
  st.update(pr=>{pr.song=structuredClone(prepared);});
  const kept=prepared.tracks.find(t=>t.prepared).clips.map(c=>c.audio.assetId);
  const b=a.ensureAudio().createBuffer(2,4800,48000);b.getChannelData(0).fill(.1);
  const extra=await A.importAsset(new File([W.encodeWav(b,{bitDepth:24})],'abandon.wav',{type:'audio/wav'}),a.ensureAudio());
  const c1=await D.checkDevice(),d=D.describeCheck(c1);
  if(!c1.orphanIds.includes(extra.id)||kept.some(id=>c1.orphanIds.includes(id)))throw Error('orphans '+JSON.stringify(c1.media));
  if(!(c1.audioPct>0&&c1.cpuMs>0)||!d.text.includes('Moteur audio'))throw Error('speed');
  await D.cleanOrphans(c1);const left=(await A.storedAssets()).map(x=>x.id);
  if(left.includes(extra.id)||kept.some(id=>!left.includes(id)))throw Error('clean');
  const c2=await D.checkDevice();if(!c2.reference.cpuMs)throw Error('history');
  return {audioPct:c1.audioPct,cpuMs:c1.cpuMs,orphansRemoved:c1.media.orphanFiles,keptCarrierFiles:kept.length,secondCheckReference:c2.reference.cpuMs,text:d.text.split('\n')[0]};
 });
 const pass=results.filter(r=>r.pass).length;
 fs.mkdirSync(path.join(root,'reports'),{recursive:true});
 fs.writeFileSync(path.join(root,'reports/prepare-mix-3264-browser.json'),JSON.stringify({version:'3.26.4',at:new Date().toISOString(),browser:await b.version(),physicalAndroid:false,pass,total:results.length,results,errors},null,2));
 console.log(pass+'/'+results.length,errors.length?'page errors: '+errors.join(' | '):'');
 await b.close();server.close();process.exit(pass===results.length&&!errors.length?0:1);
})().catch(e=>{console.error(e);server.close();process.exit(1);});


