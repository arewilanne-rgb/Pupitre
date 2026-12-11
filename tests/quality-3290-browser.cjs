const fs=require('fs'),path=require('path'),http=require('http');
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright');
const root=path.resolve(__dirname,'..'),www=path.join(root,'app/src/main/assets/www'),out=path.join(root,'reports/quality-3.29.0');fs.mkdirSync(out,{recursive:true});
const report={physicalAndroid:false,tests:[],errors:[]};
const server=http.createServer((req,res)=>{
 let rel=decodeURIComponent(req.url.split('?')[0]),before=rel.startsWith('/before/');if(before)rel=rel.slice(7);
 if(rel==='/test.html'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><html lang="fr"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="css/app.css"><body><div id="app"></div></body></html>');}
 const src=before?path.join(root,'build/baseline-www'):www;
 const originals={'/js/audio.js':'audio-3281.js','/js/samples.js':'samples-3281.js','/js/mapped-loop.js':'mapped-loop-3281.js'};
 const file=[before&&originals[rel]?path.join(root,'tests/fixtures/quality3290',originals[rel]):'',path.join(src,rel),path.join(www,rel),path.join(root,'build/base-assets',rel)].filter(Boolean).find(p=>fs.existsSync(p)&&fs.statSync(p).isFile());
 if(!file){res.statusCode=404;return res.end('missing');}
 res.setHeader('Content-Type',rel.endsWith('.js')?'text/javascript':rel.endsWith('.css')?'text/css':rel.endsWith('.json')?'application/json':rel.endsWith('.flac')?'audio/flac':'application/octet-stream');fs.createReadStream(file).pipe(res);
});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});let failed=false;
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});page.on('pageerror',e=>report.errors.push(e.message));await page.goto(base+'/test.html');
 const inventory=await page.evaluate(async()=>{const I=await import('/js/instruments.js'),S=await import('/js/samples.js'),Q=await import('/js/instrument-quality.js');await Promise.all([S.loadManifest(),Q.loadQualityFacts()]);return I.INSTRUMENTS.map(i=>{const name=S.sampleName(i.id),meta=S.sampleMeta(name);return{id:i.id,name:i.nom,family:i.fam,source:i.source||meta?.source||'Voir la licence des sons fournis',sample:name,...Q.assessInstrument(i,meta,{},Q.qualityFacts(name))};});});fs.writeFileSync(path.join(out,'instrument-inventory.json'),JSON.stringify(inventory,null,2));
 async function test(name,fn){try{const result=await page.evaluate(fn);report.tests.push({name,pass:true,result});console.log('PASS',name,JSON.stringify(result));}catch(e){failed=true;report.tests.push({name,pass:false,error:e.message});console.log('FAIL',name,e.message);}}
 await test('review category includes retired studies; user restoration preserves projects and instrument IDs',async()=>{
  const S=await import('/js/sons.js'),M=await import('/js/samples.js'),Q=await import('/js/instrument-quality.js'),ST=await import('/js/state.js');await Promise.all([M.loadManifest(),Q.loadQualityFacts()]);
  await ST.initStore();const original=JSON.stringify(ST.state.project);S.pickInstrument('Choisir pour vérifier',()=>{});await new Promise(r=>setTimeout(r,50));
  const dialog=[...document.querySelectorAll('[role=dialog]')].at(-1),chip=[...dialog.querySelectorAll('button')].find(b=>b.textContent.startsWith('À revoir —'));
  if(!chip)throw Error('review category missing');chip.click();
  const rows=[...dialog.querySelectorAll('.inst-opt')],row=rows.find(n=>n.textContent.includes('Présence · Violon solo · transitions enregistrées'));
  if(!row||!row.textContent.includes('À revoir'))throw Error('retired study not accessible');
  row.querySelectorAll('button')[2].click();await new Promise(r=>setTimeout(r,80));
  const detail=[...document.querySelectorAll('[role=dialog]')].at(-1);if(!detail.textContent.includes('Enregistrements limités'))throw Error('cause missing');
  const note=detail.querySelector('textarea');note.value='Je conserve cette couleur';[...detail.querySelectorAll('button')].find(b=>b.textContent==='Conserver dans la sélection').click();
  detail.querySelector('[aria-label="Fermer"]').click();[...dialog.querySelectorAll('button')].find(b=>/^Tout\d/.test(b.textContent)).click();
  if(!dialog.textContent.includes('Présence · Violon solo · transitions enregistrées'))throw Error('restored instrument missing');
  if(JSON.stringify(ST.state.project)!==original)throw Error('project changed');
  const saved=ST.state.settings.instrumentQuality['builtin:pr_legato_violin'];if(saved.status!=='keep'||saved.note!==note.value)throw Error('review not saved');
  window.reviewDialog=dialog;return{reviewInstruments:rows.length,restored:true,projectUnchanged:true};
 });
 await page.screenshot({path:path.join(out,'picker-landscape.png'),fullPage:true});
 await page.setViewportSize({width:450,height:900});
 await test('portrait selector remains readable without horizontal overflow',()=>{const overflow=document.documentElement.scrollWidth>innerWidth+1;if(overflow)throw Error('horizontal overflow');return{overflow,width:innerWidth};});
 await page.screenshot({path:path.join(out,'picker-portrait.png'),fullPage:true});
 await test('review decisions survive serialization',async()=>{const ST=await import('/js/state.js');ST.flushSave();return{saved:ST.state.settings.instrumentQuality['builtin:pr_legato_violin'].status};});
 await page.reload();
 await test('review choice and note survive a page reload',async()=>{const ST=await import('/js/state.js'),c=ST.state.settings.instrumentQuality?.['builtin:pr_legato_violin'];if(c?.status!=='keep'||c.note!=='Je conserve cette couleur')throw Error('review lost after reload');return{status:c.status,note:c.note};});
 await test('native bridge reuses the prepared crossfade buffer on repeated notes',async()=>{
  const {NativeAudioContext,RecordingTransport}=await import('/js/native-audio.js'),S=await import('/js/samples.js'),I=await import('/js/instruments.js'),W=await import('/js/wav.js');
  const context=new NativeAudioContext({},new RecordingTransport(48000)),buf=new AudioBuffer({numberOfChannels:2,length:96000,sampleRate:48000});for(let c=0;c<2;c++)for(let j=0;j<buf.length;j++)buf.getChannelData(c)[j]=.1*Math.sin(j*.06+c);
  const wav=W.encodeWav(buf),old=fetch;window.fetch=(url,...rest)=>String(url).includes('quality-loop.wav')?Promise.resolve(new Response(wav)):old(url,...rest);
  S.addManifest({qloop:{mapped:true,keys:[60],regions:[{id:'r0',root:60,lokey:60,hikey:60,lovel:0,hivel:127,art:'sus',file:'quality-loop.wav',frames:96000,sampleRate:48000,channels:2,bitDepth:24,loopMode:'loop_continuous',loopStart:4800,loopEnd:90000,loopCrossfade:4800}]}});I.registerInstrument({id:'qloop',sample:'qloop',nom:'Loop fixture',fam:'rares',range:[60,60],comfort:[60,60]});
  await S.preloadEvents(context,[{inst:'qloop',midi:60,vel:.7,beat:0}],{},0,true,0,{pin:true});const sample=S.getSample('qloop','r0',true),before=context.healthStats().transfers;
  if(!sample.mappedLoop||sample.buf!==sample.mappedLoop.buffer)throw Error('unowned prepared loop');
  for(let j=0;j<10;j++){const src=context.createBufferSource();src.buffer=sample.buf;}
  const after=context.healthStats().transfers;window.fetch=old;await context.close();if(after.synchronousBuffers!==before.synchronousBuffers||after.preparedBuffers!==1)throw Error('loop transferred again');return{preparedBuffers:after.preparedBuffers,repeatedSynchronousTransfers:after.synchronousBuffers-before.synchronousBuffers};
 });
 await page.close();
 // Actual recordings: both versions render the same events, raw, without mastering or added reverb.
 for(const side of ['before','after']){
  const p=await browser.newPage();p.on('pageerror',e=>report.errors.push(side+': '+e.message));const prefix=side==='before'?'/before':'';await p.goto(base+prefix+'/test.html');
  const result=await p.evaluate(async prefix=>{
   const A=await import(prefix+'/js/audio.js'),P=await import(prefix+'/js/performance.js'),S=await import(prefix+'/js/samples.js'),W=await import(prefix+'/js/wav.js'),F=await import(prefix+'/js/fx.js');
   P.configurePerformance({mode:'natural',humanize:0,vibrato:0,resonance:0,depth:0});A.setEngine('hd');A.setStage(false);const fx=F.normalizeFx(null);fx.reverb.on=false;fx.delay.on=false;A.applyFx(fx);await S.loadManifest();
   const events=[{inst:'pr_cello_solo',midi:54,beat:0,dur:4,vel:.2,opts:{bus:'quality',dynamicCurve:[[0,.05],[.5,.5],[1,.95]],perfSeed:'quality-phrase'}},{inst:'pr_cello_solo',midi:57,beat:4.2,dur:4,vel:.2,opts:{bus:'quality',dynamicCurve:[[0,.95],[1,.08]],perfSeed:'quality-phrase-2'}}];
   A.setBusParams('quality',{gain:.7,pan:0});const b=await A.renderOffline(events,60,8.2,44100,null,{mastering:[],raw:true,tailSeconds:1});const bytes=W.encodeWav(b,{float:true});let text='';for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));return{wav:btoa(text),measure:W.measure(b),stats:A.audioStats(false)};
  },prefix);
  fs.writeFileSync(path.join(out,'Violoncelle-crescendo-'+side+'-raw.wav'),Buffer.from(result.wav,'base64'));delete result.wav;report[side]=result;console.log('RENDER',side,JSON.stringify(result.measure));await p.close();
 }
}finally{await browser.close();server.close();}
 if(report.errors.length)failed=true;fs.writeFileSync(path.join(out,'browser.json'),JSON.stringify(report,null,2));process.exitCode=failed?1:0;
})().catch(e=>{console.error(e.stack);server.close();process.exit(1);});


