// 3.26.19 : ménage automatique des sons inutilisés : deux passages à 12 h, sons du projet gardés, base non lue → rien
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const server=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/octet-stream');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});const page=await browser.newPage();
await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');await page.waitForTimeout(3000);
const r=await page.evaluate(async()=>{const A=await import('/js/daw/assets.js'),D=await import('/js/device-check.js'),st=await import('/js/state.js'),w=await import('/js/wav.js');
 const wav=n=>{const ctx=new OfflineAudioContext(1,4410,44100),b=ctx.createBuffer(1,4410,44100);b.getChannelData(0).fill(n*.01);return new File([w.encodeWav(b,{bitDepth:16})],'t'+n+'.wav',{type:'audio/wav'});};
 const cx=new OfflineAudioContext(1,1,44100),keep=await A.importAsset(wav(1),cx),drop=await A.importAsset(wav(2),cx);const kid=keep.id||keep.assetId||keep,did=drop.id||drop.assetId||drop;
 st.update(p=>{p.song=p.song||{tracks:[]};p.song.tracks=p.song.tracks||[];p.song.tracks.push({id:'tk',type:'audio',name:'a',clips:[{id:'c',start:0,len:1,audio:{assetId:kid}}]});});
 const mem={},storage={getItem:k=>mem[k]??null,setItem:(k,v)=>{mem[k]=v;}};
 const t0=Date.now(),first=await D.autoCleanOrphans({now:t0,storage}),early=await D.autoCleanOrphans({now:t0+3600e3,storage}),late=await D.autoCleanOrphans({now:t0+13*3600e3,storage});
 const ids=(await A.storedAssets()).map(a=>a.id);return {verified:st.storageVerified(),first,early,late,keptPresent:ids.includes(kid),dropGone:!ids.includes(did),kid:String(kid).slice(0,8)};});
console.log(JSON.stringify(r));const ok=r.verified&&r.first.deleted===0&&r.early.deleted===0&&r.late.deleted>=1&&r.keptPresent&&r.dropGone;console.log(ok?'PASS ménage automatique':'FAIL ménage automatique');await browser.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


