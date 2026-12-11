const fs=require('fs'),path=require('path'),http=require('http');
const {chromium}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES+'/playwright');
const root=path.resolve(__dirname,'..'),baseline=process.argv.includes('--baseline');
const report={version:baseline?'3.25.0':'3.25.1',physicalAndroid:false,tests:[],errors:[]};
const server=http.createServer((req,res)=>{const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':'text/html');fs.createReadStream(f).on('error',()=>{res.statusCode=404;res.end();}).pipe(res);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
const page=await browser.newPage();page.on('pageerror',e=>report.errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port+'/app/src/main/assets/www/index.html');await page.waitForTimeout(800);
async function test(name,fn){try{const result=await page.evaluate(fn);report.tests.push({name,pass:true,result});console.log('PASS',name,JSON.stringify(result));}catch(e){report.tests.push({name,pass:false,error:e.message});console.log('FAIL',name,e.message);}fs.writeFileSync(path.join(root,'reports/decent-large-'+(baseline?'before':'after')+'.json'),JSON.stringify(report,null,2));}
await test('Extracted DSPRESET imports 408 MiB sequentially without reducing 51 regions',async()=>{
 const imp=await import('./js/bank-import.js'),packs=await import('./js/packs.js');let calls=0,active=0,maxActive=0;
 function wave(index){const data=new Uint8Array(8*1048576),v=new DataView(data.buffer);const t=(p,s)=>{for(let i=0;i<s.length;i++)data[p+i]=s.charCodeAt(i);};t(0,'RIFF');v.setUint32(4,data.length-8,true);t(8,'WAVE');t(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,48000,true);v.setUint32(28,96000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);t(36,'data');v.setUint32(40,data.length-44,true);v.setInt16(44,index+1,true);return data.buffer;}
 const xml='<DecentSampler name="Large sequential fixture"><groups><group>'+Array.from({length:51},(_,i)=>'<sample path="Samples/'+i+'.wav" rootNote="'+(30+i)+'" loNote="'+(30+i)+'" hiNote="'+(30+i)+'"/>').join('')+'</group></groups></DecentSampler>';
 const file={name:'large.dspreset',size:xml.length,arrayBuffer:async()=>new TextEncoder().encode(xml).buffer,resolveSample:async path=>{active++;maxActive=Math.max(maxActive,active);calls++;try{return wave(+path.match(/(\d+)\.wav/)[1]);}finally{active--;}}};
 const r=await imp.installAnyBank(file),id=r.meta.instruments[0].id,regions=r.meta.manifest[id].regions;
 if(regions.length!==51||r.meta.bytes!==408*1048576||calls!==51||maxActive!==1)throw Error('Lost regions, samples or concurrent reads');
 const stored=await packs.packSample(r.meta.id,id,regions[50].id);if(new DataView(stored).getInt16(44,true)!==51)throw Error('Stored PCM changed');
 window.largeBank=r.meta;await packs.removePack(r.meta.id);return{bytes:r.meta.bytes,regions:regions.length,calls,maxActive,storedPCMExact:true};
});
await test('600 MiB ZIP imports via general picker without whole-archive arrayBuffer',async()=>{
 const imp=await import('./js/bank-import.js'),z=await import('./js/zip-write.js'),w=await import('./js/wav.js'),packs=await import('./js/packs.js');
 const c=new OfflineAudioContext(1,128,44100),b=c.createBuffer(1,128,44100);b.getChannelData(0)[0]=.25;const wav=w.encodeWav(b,{bitDepth:24});window.fixtureWav=wav;
 const xml='<DecentSampler name="Sparse archive"><groups><group><sample path="Samples/tone.wav" rootNote="69"/></group></groups></DecentSampler>';
 const blob=await z.zipBlob([{name:'Library/preset.dspreset',data:xml},{name:'Library/Samples/tone.wav',data:wav},{name:'LICENSE.txt',data:'Synthetic test CC0'}]);
 const raw=new Uint8Array(await blob.arrayBuffer()),view=new DataView(raw.buffer),end=raw.length-22,cd=view.getUint32(end+16,true),padding=600*1048576;view.setUint32(end+16,cd+padding,true);let totalRead=0,maxRead=0;
 const file={name:'large.zip',size:raw.length+padding,arrayBuffer(){throw Error('Whole archive allocation forbidden');},slice(start,end){const len=end-start;maxRead=Math.max(maxRead,len);totalRead+=len;if(len>65557)throw Error('Unbounded archive read');const out=new Uint8Array(len);for(let i=0;i<len;i++){const p=start+i;if(p<cd)out[i]=raw[p];else if(p>=cd+padding)out[i]=raw[p-padding];}return new Blob([out]);}};
 const r=await imp.installAnyBank(file),id=r.meta.instruments[0].id,stored=await packs.packSample(r.meta.id,id,'r0');if(new Uint8Array(stored).some((x,i)=>x!==wav[i]))throw Error('Changed WAV');
 if(!r.meta.notices.some(n=>n.text.includes('CC0')))throw Error('Lost license');await packs.removePack(r.meta.id);window.sparseZip=file;return{virtualBytes:file.size,totalRead,maxRead,exactAudio:true};
});
if(!baseline){
await test('Folder-scan route imports the same large ZIP without the project-archive size guard',async()=>{const scan=await import('./js/folder-scan.js'),packs=await import('./js/packs.js');const r=await scan.scanDiscoveredFiles([window.sparseZip]);if(r.banksAdded!==1||r.errors.length)throw Error(JSON.stringify(r));const bank=packs.installedPacks().find(x=>x.nom==='large');if(!bank)throw Error('Scan did not install bank');await packs.removePack(bank.id);delete window.sparseZip;return{banksAdded:r.banksAdded,errors:r.errors.length};});
await test('Multiple presets share samples, retain loops/delays/velocity/RR, deduplicate and reopen',async()=>{
 const imp=await import('./js/bank-import.js'),z=await import('./js/zip-write.js'),p=await import('./js/packs.js');
 const xml='<DecentSampler name="Shared preset"><groups><group><sample path="tone.wav" rootNote="69" delay="44" delayUnit="samples" loopEnabled="true" loopStart="0" loopEnd="127" seqMode="round_robin" seqLength="2" seqPosition="1" loVel="20" hiVel="100"/><sample path="tone.wav" rootNote="69" delay="44" delayUnit="samples" loopEnabled="true" loopStart="0" loopEnd="127" seqMode="round_robin" seqLength="2" seqPosition="2" loVel="20" hiVel="100"/></group></groups></DecentSampler>';
 const blob=await z.zipBlob([{name:'first.dspreset',data:xml},{name:'second.dspreset',data:xml.replace('Shared preset','Other preset')},{name:'tone.wav',data:window.fixtureWav}]),file=new File([blob],'shared.dslibrary');
 const r=await imp.installAnyBank(file),reg=r.meta.manifest[r.meta.instruments[0].id].regions[0],again=await imp.installAnyBank(file);
 if(r.meta.instruments.length!==2||r.meta.aliases!==3||r.meta.bytes!==window.fixtureWav.length||reg.loopEnd!==128||reg.sampleDelay!==44/44100||reg.lovel!==20||reg.rrLength!==2||!again.skipped)throw Error('Preset semantics/dedup lost');
 window.sharedBank=r.meta;return{instruments:2,aliases:3,delay:reg.sampleDelay,loopEnd:reg.loopEnd,duplicate:again.skipped};
});
await page.reload();await page.waitForTimeout(800);
await test('Installed staged bank survives application reload',async()=>{const p=await import('./js/packs.js');await p.loadPacks();const bank=p.installedPacks().find(x=>x.nom==='shared');if(!bank||bank.instruments.length!==2)throw Error('Installed metadata missing');const bytes=await p.packSample(bank.id,bank.instruments[1].id,'r1');if(!bytes||new DataView(bytes).getInt32(0,true)!==0x46464952)throw Error('Alias missing after reload');return{presets:2,aliasReadable:true};});
await test('Missing sample, unsupported XML and cancellation leave no partial bank',async()=>{
 const imp=await import('./js/bank-import.js'),p=await import('./js/packs.js'),n=p.installedPacks().length,rows=[];
 for(const mode of ['missing','unsupported','cancel']){const ctrl=new AbortController();let reads=0;const xml=mode==='unsupported'?'<DecentSampler><effects><effect type="reverb"/></effects></DecentSampler>':'<DecentSampler><groups><group><sample path="one.wav" rootNote="60"/><sample path="two.wav" rootNote="61"/></group></groups></DecentSampler>';let error;try{await imp.installAnyBank({name:mode+'.dspreset',size:xml.length,arrayBuffer:async()=>new TextEncoder().encode(xml).buffer,resolveSample:async()=>{reads++;if(mode==='missing'&&reads===2)throw Error('missing fixture');if(mode==='cancel')ctrl.abort();return (await import('./js/wav.js')).encodeWav(new OfflineAudioContext(1,128,44100).createBuffer(1,128,44100),{bitDepth:16}).buffer;}},()=>{},{signal:ctrl.signal});}catch(e){error=e.message;}if(!error||p.installedPacks().length!==n)throw Error('Partial installation '+mode);rows.push({mode,error,reads});}
 const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('pupitre-packs',1);r.onsuccess=()=>resolve(r.result);r.onerror=reject;});const pending=await new Promise(resolve=>{const r=db.transaction('packs').objectStore('packs').getAll();r.onsuccess=()=>resolve(r.result.filter(x=>x.pending));});if(pending.length)throw Error('Pending records remain');db.close();return rows;
});
}
await browser.close();server.close();const failures=report.tests.filter(t=>!t.pass).length;if(!baseline&&(failures||report.errors.length))process.exitCode=1;
})().catch(e=>{console.error(e);server.close();process.exit(1);});


