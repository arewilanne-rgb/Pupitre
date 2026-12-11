const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require('playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const server=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/octet-stream');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});const page=await browser.newPage();const errs=[];page.on('pageerror',e=>errs.push(e.message));
await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');await page.waitForTimeout(2500);
const r=await page.evaluate(async()=>{const s=await import('/js/sons.js'),I=await import('/js/instruments.js'),st=await import('/js/state.js');
 I.registerInstrument&&0;const first=I.INSTRUMENTS[0];st.state.settings.favInst=[I.INSTRUMENTS[3].id];st.state.settings.recentInst=[I.INSTRUMENTS[5].id];
 let picked=null;s.pickInstrument('Test',id=>picked=id);await new Promise(r=>setTimeout(r,300));
 const chips=[...document.querySelectorAll('.inst-fams .chip')].map(c=>c.textContent);const sorts=[...document.querySelectorAll('.inst-sort .chip')].map(c=>c.textContent);
 [...document.querySelectorAll('.inst-sort .chip')].find(c=>c.textContent==='A → Z').click();await new Promise(r=>setTimeout(r,100));
 const names=[...document.querySelectorAll('.inst-main b')].map(b=>b.firstChild.textContent);const sorted=names.slice().sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'}));
 document.querySelectorAll('.inst-fav')[0].click();await new Promise(r=>setTimeout(r,50));
 [...document.querySelectorAll('.inst-fams .chip')].find(c=>c.textContent.startsWith('★')).click();await new Promise(r=>setTimeout(r,50));
 const favCount=document.querySelectorAll('.inst-main').length;document.querySelector('.inst-main').click();
 return {chips:chips.slice(0,5),sorts,azOk:JSON.stringify(names)===JSON.stringify(sorted),n:names.length,favCount,picked,recent:st.state.settings.recentInst.slice(0,2),instSort:st.state.settings.instSort};});
console.log(JSON.stringify(r),errs.slice(0,3));await browser.close();server.close();process.exit(r.azOk&&r.favCount===2&&r.picked&&r.recent[0]===r.picked?0:1);})();


