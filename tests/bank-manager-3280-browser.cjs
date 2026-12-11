const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright');
const root=path.resolve(__dirname,'..'),www=path.join(root,'app/src/main/assets/www'),report={physicalAndroid:false,tests:[],errors:[]};
const server=http.createServer((req,res)=>{
 const rel=decodeURIComponent(req.url.split('?')[0]);
 if(rel==='/test.html'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><html lang="fr"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/css/app.css"><body><div id="app"></div></body></html>');}
 const file=[path.join(www,rel),path.join(root,'build/base-assets',rel)].find(p=>fs.existsSync(p)&&fs.statSync(p).isFile());
 if(!file){res.statusCode=404;return res.end('missing');}res.setHeader('Content-Type',rel.endsWith('.js')?'text/javascript':rel.endsWith('.css')?'text/css':rel.endsWith('.json')?'application/json':'application/octet-stream');fs.createReadStream(file).pipe(res);
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 try{
 const page=await browser.newPage({viewport:{width:980,height:780}});page.on('pageerror',e=>report.errors.push(e.stack || e.message));await page.goto('http://127.0.0.1:'+server.address().port+'/test.html');
 async function test(name,fn){const result=await page.evaluate(fn);report.tests.push({name,pass:true,result});console.log('PASS',name);return result;}
 await test('install control bank and second bank; browser reads real imported WAV',async()=>{
   const imp=await import('/js/bank-import.js'),w=await import('/js/wav.js'),a=await import('/js/audio.js'),st=await import('/js/state.js');a.setEngine('hd');st.updateSettings(s=>{s.tutorialDone=true;s.autoClean=false;});
   const ctx=new OfflineAudioContext(1,44100,44100),b=ctx.createBuffer(1,44100,44100);for(let i=0;i<b.length;i++)b.getChannelData(0)[i]=.2*Math.sin(i*2*Math.PI*220/44100);
   const wav=w.encodeWav(b),text=(name,note)=>`<DecentSampler name="${name}"><ui><tab><labeled-knob label="Micro" minValue="0" maxValue="1" value=".7"><binding type="amp" level="instrument" parameter="AMP_VOLUME" translation="linear" translationOutputMin="0" translationOutputMax="1"/></labeled-knob></tab></ui><groups><group><sample path="tone.wav" rootNote="${note}" loNote="${note}" hiNote="${note}" attack=".001" release=".02"/></group></groups></DecentSampler>`;
   window.fixture=[];
   for(const [name,note]of [['Étoile Micro',60],['Autre instrument',62]]){const xml=text(name,note),r=await imp.installAnyBank({name:name+'.dspreset',size:xml.length,arrayBuffer:async()=>new TextEncoder().encode(xml).buffer,resolveSample:async()=>wav});window.fixture.push(r.meta);}
   const song=await import('/js/daw/song.js');st.update(p=>{p.song=song.emptySong(null);p.song.tracks[0].inst=window.fixture[0].instruments[0].id;p.song.tracks[1].inst=p.song.tracks[0].inst;});
   return window.fixture.map(m=>({id:m.id,instruments:m.instruments.length,controls:m.instruments[0].controls?.length}));
 });
 await test('selected Decent presets copy only their sources and skip unsupported unselected presets',async()=>{
   const z=await import('/js/zip-write.js'),w=await import('/js/wav.js'),imp=await import('/js/bank-import.js'),packs=await import('/js/packs.js'),ui=await import('/js/bank-import-ui.js');
   const b=new AudioBuffer({length:4410,numberOfChannels:1,sampleRate:44100});for(let i=0;i<b.length;i++)b.getChannelData(0)[i]=.12*Math.sin(i*.1);const wav=w.encodeWav(b);
   const good='<DecentSampler name="Selection"><groups><group><sample path="tone.wav" rootNote="69"/></group></groups></DecentSampler>',bad='<DecentSampler><groups><group><sample path="unused.wav" rootNote="69" trigger="release"/></group></groups></DecentSampler>';
   const blob=await z.zipBlob([{name:'good.dspreset',data:good},{name:'bad.dspreset',data:bad},{name:'tone.wav',data:wav},{name:'unused.wav',data:new Uint8Array(1000000)},{name:'__MACOSX/._bad.dspreset',data:'junk'}]),file=new File([blob],'selected.dslibrary');
   const choice=ui.chooseDecentContents(file);await new Promise(r=>setTimeout(r,30));
   const dialog=[...document.querySelectorAll('[role=dialog]')].at(-1);if(dialog.querySelectorAll('input[type=checkbox]').length!==2)throw Error('Mac metadata counted as preset');
   [...dialog.querySelectorAll('button')].find(b=>b.textContent==='Tout désélectionner').click();const goodCheck=dialog.querySelector('[aria-label="good.dspreset"]');goodCheck.checked=true;goodCheck.dispatchEvent(new Event('change'));
   [...dialog.querySelectorAll('button')].find(b=>b.textContent==='Importer la sélection').click();const options=await choice,read=[],original=options.decentSource.read.bind(options.decentSource);options.decentSource.read=e=>{read.push(e.name);return original(e);};
   const result=await imp.installAnyBank(file,()=>{},options);if(result.meta.instruments.length!==1||read.includes('unused.wav')||read.includes('bad.dspreset'))throw Error('unselected content was read');
   const count=packs.installedPacks().length;let failed=false;try{await imp.installAnyBank(file,()=>{},{decentPresets:['bad.dspreset']});}catch(e){failed=true;}if(!failed||packs.installedPacks().length!==count)throw Error('bad preset partially installed');
   const abort=ui.chooseDecentContents(file);await new Promise(r=>setTimeout(r,30));const cancel=[...document.querySelectorAll('[role=dialog]')].at(-1);cancel.querySelector('[aria-label="Fermer"]').click();if(await abort!==null)throw Error('cancelled selection imported');
   return {selectedPresets:1,unselectedAudioRead:false,storedBytes:result.meta.bytes,archiveBytes:blob.size,partialBankInstalled:false};
 });
 await test('cache frees unpinned samples, retains score pins, reloads exact PCM and honors bank selection',async()=>{
   const s=await import('/js/samples.js'),a=await import('/js/audio.js'),c=a.ensureAudio(),m=window.fixture[0],I=m.instruments[0],r=m.manifest[I.sample].regions[0];
   const first=await s.loadSample(c,I.sample,r.id,true),bits=first.buf.getChannelData(0).slice();
   const before=s.sampleCacheSummary([I.sample]),released=s.releaseUnusedSamples([I.sample]);if(!(released.releasedBytes>0)||s.getSample(I.sample,r.id,true))throw Error('idle sample remained cached');
   const reloaded=await s.loadSample(c,I.sample,r.id,true);if(reloaded.buf.getChannelData(0).some((v,i)=>v!==bits[i]))throw Error('PCM changed after cache release');
   await s.preloadEvents(c,[{inst:I.id,midi:60,beat:0,dur:1,vel:.65}],{},0,true,0,{pin:true});
   const pinned=s.releaseUnusedSamples([I.sample]);if(!s.getSample(I.sample,r.id,true)||pinned.removed)throw Error('current score was evicted');
   const other=window.fixture[1],J=other.instruments[0],q=other.manifest[J.sample].regions[0];await s.loadSample(c,J.sample,q.id,true);
   s.releaseUnusedSamples([I.sample]);if(!s.getSample(J.sample,q.id,true))throw Error('other bank was evicted');
   s.configureSampleCache(192);if(s.cacheInfo().budgetBytes!==192*1048576)throw Error('cache budget');s.configureSampleCache('invalid');if(s.cacheInfo().budgetBytes!==384*1048576)throw Error('default budget');
   return {before,released,protected:s.sampleCacheSummary([I.sample]),exactPCM:true};
 });
 await test('bank manager search handles accents, sort, usage and instrument test selection',async()=>{
   const ui=await import('/js/bank-manager-ui.js');document.body.append(ui.bankManagerSection());
   const search=document.querySelector('[aria-label="Chercher une banque installée"]');search.value='etoile';search.dispatchEvent(new Event('input'));await new Promise(r=>setTimeout(r,120)); /* 3.29.40 : redessin 60 ms après la frappe */
   if(document.querySelectorAll('.bank-manage-card').length!==1||!document.body.textContent.includes('2 piste(s) du studio'))throw Error('search/usage');
   const sort=document.querySelector('[aria-label="Trier les banques"]');sort.value='az';sort.dispatchEvent(new Event('change'));
   document.querySelector('.bank-manage-card button').click();const dialog=[...document.querySelectorAll('[role=dialog]')].at(-1);if(!dialog.textContent.includes('1 zones'))throw Error('details');
   [...dialog.querySelectorAll('button')].find(b=>b.textContent==='Tester cet instrument').click();
   const select=[...document.querySelectorAll('[aria-label="Instrument à tester"]')].at(-1);if(select.value!==window.fixture[0].instruments[0].id)throw Error('wrong selected instrument');
   return {search:'accent insensitive',usage:2,selected:select.value};
 });
 // Close test and details before exercising the real track controls.
 await page.locator('[role=dialog]').last().getByRole('button',{name:'Fermer',exact:true}).click();await page.waitForTimeout(280);
 await page.locator('[role=dialog]').last().getByRole('button',{name:'Fermer',exact:true}).click();await page.waitForTimeout(280);
 await test('real track controls expose portable settings and copy with one undoable project edit',async()=>{
   const dw=await import('/js/daw/daw.js'),st=await import('/js/state.js'),ins=await import('/js/instruments.js');const t=st.state.project.song.tracks[0];window.controlsPanel=dw.instrumentControls(t,ins.inst(t.inst));document.body.append(window.controlsPanel);
   const range=window.controlsPanel.querySelector('input[type=range]');range.value='.25';range.dispatchEvent(new Event('input'));range.dispatchEvent(new Event('change'));
   if(st.state.project.song.tracks[0].instCtl?.v.c0!==.25)throw Error('control not saved');
   [...window.controlsPanel.querySelectorAll('button')].find(b=>b.textContent==='Copier aux mêmes instruments').click();
   const dialog=[...document.querySelectorAll('[role=dialog]')].at(-1);[...dialog.querySelectorAll('button')].find(b=>b.textContent==='Copier').click();
   if(st.state.project.song.tracks[1].instCtl?.v.c0!==.25)throw Error('peer not updated');
   return {source:.25,peer:.25};
 });
 await page.waitForTimeout(300);
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Exporter les boutons',exact:true}).click();const downloaded=await download;const file=await downloaded.path(),settings=JSON.parse(fs.readFileSync(file,'utf8'));assert.equal(settings.values.c0,.25);
 await page.locator('.inst-ctl input[type=range]').fill('0.75');await page.locator('.inst-ctl input[type=range]').dispatchEvent('change');
 await page.locator('input[aria-label="Fichier de réglages de cet instrument"]').setInputFiles({name:'reglages.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(settings))});
 await page.getByRole('dialog',{name:'Appliquer les réglages',exact:true}).getByRole('button',{name:'Appliquer',exact:true}).click();await page.waitForTimeout(300);
 assert.equal(await page.locator('.inst-ctl input[type=range]').inputValue(),'0.25');report.tests.push({name:'actual download and reimport restore track settings',pass:true});
 await test('explicit cancellation cleans a Decent staging import without publishing a partial bank',async()=>{
   const z=await import('/js/zip-write.js'),w=await import('/js/wav.js'),imp=await import('/js/bank-import.js'),packs=await import('/js/packs.js');
   const b=new AudioBuffer({length:4410,numberOfChannels:1,sampleRate:44100});for(let i=0;i<b.length;i++)b.getChannelData(0)[i]=.08*Math.sin(i*.17);const wav=w.encodeWav(b),xml='<DecentSampler name="Cancel"><groups><group><sample path="tone.wav" rootNote="73"/><sample path="tone.wav" rootNote="76"/></group></groups></DecentSampler>';
   const blob=await z.zipBlob([{name:'cancel.dspreset',data:xml},{name:'tone.wav',data:wav}]),controller=new AbortController(),before=packs.installedPacks().length;
   let aborted=false;try{await imp.installAnyBank(new File([blob],'cancel.dslibrary'),()=>controller.abort(),{signal:controller.signal});}catch(e){aborted=e.name==='AbortError';}
   if(!aborted||packs.installedPacks().length!==before)throw Error('cancel published a bank');
   const stored=await new Promise((resolve,reject)=>{const r=indexedDB.open('pupitre-packs',1);r.onsuccess=()=>{const d=r.result,q=d.transaction('packs').objectStore('packs').getAll();q.onsuccess=()=>{d.close();resolve(q.result);};q.onerror=()=>reject(q.error);};});
   if(stored.some(m=>m.pending))throw Error('staging record survived');return {aborted,partialPublished:false,pendingRecords:0};
 });
 await test('malformed XML separator parses but unknown sound-changing bus controls stay rejected',async()=>{
   const ds=await import('/js/decent.js');const doc=ds.parseDecentXml('<DecentSampler><groups><group><sample rootNote="74"end="416094" path="tone.wav"/></group></groups></DecentSampler>');if(doc.querySelector('parsererror')||doc.querySelector('sample').getAttribute('end')!=='416094')throw Error('repair failed');
   let rejected=false;try{ds.staticDecent('<DecentSampler><ui><tab><labeled-knob label="Mid" value="1"><binding level="bus" busIndex="0" parameter="BUS_VOLUME"/></labeled-knob></tab></ui><groups><group output1Target="BUS_1"><sample path="tone.wav" rootNote="60"/></group></groups></DecentSampler>');}catch(e){rejected=true;}if(!rejected)throw Error('unknown buses silently ignored');
   return {separatorRepaired:true,unsupportedBusStillReported:true};
 });
 await test('audition is cancellable during chunked sample analysis and keeps score pins',async()=>{
   const check=await import('/js/bank-check.js'),s=await import('/js/samples.js'),controller=new AbortController(),m=window.fixture[0];
   const before=s.sampleCacheSummary(),job=check.probeBankInstrument(m,m.instruments[0].id,{signal:controller.signal});setTimeout(()=>controller.abort(),0);
   let cancelled=false;try{await job;}catch(e){cancelled=e.name==='AbortError';}if(!cancelled)throw Error('not cancellable');
   const result=await check.probeBankInstrument(m,m.instruments[0].id);if(!(result.peak>0)||s.sampleCacheSummary().protectedBytes!==before.protectedBytes)throw Error('test replaced score pins');
   return {cancelled,peak:result.peak,scorePinsKept:true};
 });
 await page.evaluate(()=>window.pupitreOpenSettings());
 await page.getByRole('dialog',{name:'Réglages',exact:true}).getByRole('button',{name:/Banques ajoutées/}).click();
 const manager=page.getByRole('dialog',{name:'Banques de sons',exact:true});await manager.getByRole('searchbox',{name:'Chercher une banque installée'}).fill('etoile');await page.waitForTimeout(150); /* 3.29.40 : redessin 60 ms après la frappe */
 assert.equal(await manager.locator('.bank-manage-card').count(),1);await manager.screenshot({path:path.join(root,'build/bank-manager-tablet.png')});
 report.tests.push({name:'real application Settings opens the new bank manager',pass:true});
 // Narrow-screen QA is internal only, not a deliverable.
 await page.setViewportSize({width:412,height:915});await page.screenshot({path:path.join(root,'build/bank-manager-mobile.png'),fullPage:true});
 report.mobileOverflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);assert.equal(report.mobileOverflow,false);
 assert.deepEqual(report.errors,[]);report.success=true;
 }finally{fs.writeFileSync(path.join(root,'reports/banks-3.28.0/browser.json'),JSON.stringify(report,null,2));await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});


