// 3.26.30 : motifs : suivent les accords, zone confortable de l'instrument, Mes motifs (clip → motif → reposé)
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const server=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/octet-stream');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');await page.waitForTimeout(1500);
const r=await page.evaluate(async()=>{const st=await import('/js/state.js'),S=await import('/js/daw/song.js'),M=await import('/js/daw/motifs.js'),MU=await import('/js/daw/motifs-ui.js'),Th=await import('/js/theory.js'),I=await import('/js/instruments.js');const out={};
 const key=Th.getKey('Dm'),cs=Th.chordsOf(key);out.chordIds=cs.slice(0,4).map(c=>c.id);
 st.update(pr=>{pr.keyId='Dm';const s=S.emptySong(null);s.bars=8;s.chords=[{bar:0,id:cs[0].id},{bar:1,id:cs[5].id},{bar:2,id:cs[2].id},{bar:3,id:cs[4].id}];const t=S.newTrack('vc','Violoncelles');t.id='vc1';s.tracks=[t,{...S.newTrack('piano','Piano'),id:'pn'}];pr.song=s;});
 const song=st.state.project.song,pc=m=>((m%12)+12)%12;
 out.motifs=M.MOTIFS.length;out.bad=[];
 for(const m of M.MOTIFS){for(const tr of ['vc','piano','cor']){const ns=M.motifNotes(m,song,'Dm',0,4,tr),R=I.inst(tr).range;if(!ns.length||ns.some(n=>n.m<R[0]||n.m>R[1]||!(n.d>0)))out.bad.push(m.id+'/'+tr);}}
 // chaque note de « Galop » appartient à l'accord de sa mesure
 const H=await import('/js/daw/harmony.js'),g=M.motifNotes(M.MOTIFS.find(x=>x.id==='gallop'),song,'Dm',0,4,'vc');
 out.inChord=g.every(n=>{const ch=S.chordAt(song,'Dm',n.t);return ch.pcs.includes(pc(n.m));});
 const med=a=>a.map(n=>n.m).sort((x,y)=>x-y)[Math.floor(a.length/2)];out.medVc=med(g);out.comfortVc=I.inst('vc').comfort;
 // Mes motifs : un clip de piano rapporté aux accords, reposé ailleurs → même forme dans le nouvel accord
 const clip=S.newClip(0,4,[{m:62,t:0,d:1,v:.7},{m:65,t:1,d:1,v:.7},{m:69,t:2,d:1,v:.7},{m:64,t:3,d:1,v:.7}]);
 const um=M.clipToMotif(clip,song,'Dm','Test','piano');out.um=um.notes.map(n=>[n.c,n.s]);
 const again=M.motifNotes(um,song,'Dm',0,1,'piano');out.again=again.map(n=>pc(n.m));out.orig=clip.notes.map(n=>pc(n.m));
 // feuille : pose un motif sur 2 mesures
 MU.openMotifSheet({trackId:'vc1',startBar:2});await new Promise(r=>setTimeout(r,150));document.querySelector('.chips-wrap .chip:nth-child(2)').click();await new Promise(r=>setTimeout(r,50));
 const btn=[...document.querySelectorAll('.motif-row .btn')].find(b=>b.textContent==='Poser');btn.click();await new Promise(r=>setTimeout(r,100));
 const t=st.state.project.song.tracks.find(x=>x.id==='vc1');out.clip=t.clips.length?{start:t.clips[0].start,len:t.clips[0].len,n:t.clips[0].notes.length}:null;
 // 3.26.32 : réglages, suggestions, favoris
 const z=M.MOTIFS.find(x=>x.id==='zimmer16'),base=M.motifNotes(z,song,'Dm',0,4,'vc'),dense=M.motifNotes(z,song,'Dm',0,4,'vc',{density:2}),slow=M.motifNotes(z,song,'Dm',0,4,'vc',{density:.5});
 out.density=[slow.length,base.length,dense.length];
 const up=M.motifNotes(z,song,'Dm',0,4,'vla',{octave:1}),mid=M.motifNotes(z,song,'Dm',0,4,'vla',{octave:0});out.oct=med(up)-med(mid);
 const ten=M.motifNotes(z,song,'Dm',0,4,'vc',{ending:'tenue',human:false});out.tenue=ten.filter(n=>n.t>=12).length;
 const cr=M.motifNotes(M.MOTIFS.find(x=>x.id==='pulse8'),song,'Dm',0,4,'vc',{shape:'crescendo',human:false});out.cresc=cr[cr.length-1].v>cr[0].v;
 const inv=M.motifNotes(M.MOTIFS.find(x=>x.id==='breath'),song,'Dm',0,1,'vc',{inversion:1,human:false});out.inv=inv.length===3;
 out.bad2=[];for(const m of M.MOTIFS)for(const o of [{density:2,octave:1,ending:'tenue'},{density:.5,octave:-1,ending:'silence',inversion:2,shape:'decrescendo'}])for(const tr of ['cb','fl','hp']){const R=I.inst(tr).range,ns=M.motifNotes(m,song,'Dm',0,4,tr,o);if(ns.some(n=>n.m<R[0]||n.m>R[1]||!(n.d>0)||!(n.v>0&&n.v<=1)||n.t<0))out.bad2.push(m.id+'/'+tr);}
 out.sugHorn=M.suggestedFor('cor').some(m=>m.id==='warhorn');out.styles=M.MOTIF_STYLES.length;
 MU.openMotifSheet({trackId:'vc1',startBar:0});await new Promise(r=>setTimeout(r,150));const star=document.querySelector('.motif-star');star.click();await new Promise(r=>setTimeout(r,50));out.favs=(st.state.settings.motifFavs||[]).length;
 return out;});
console.log(JSON.stringify(r));
const ok=r.motifs>=36&&r.density[0]<r.density[1]&&r.density[1]<r.density[2]&&r.oct===12&&r.tenue===2&&r.cresc&&r.inv&&!r.bad2.length&&r.sugHorn&&r.styles>=9&&r.favs===1&&!r.bad.length&&r.inChord&&r.medVc>=r.comfortVc[0]&&r.medVc<=r.comfortVc[1]&&JSON.stringify(r.again)===JSON.stringify(r.orig)&&r.clip&&r.clip.start===8&&r.clip.len===8&&r.clip.n>0&&!errors.length;
console.log(ok?'PASS motifs':'FAIL motifs',errors);await browser.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


