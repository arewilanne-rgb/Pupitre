// 3.26.30 : articulations de banque : modes de jeu Pupitre → instruments frères de la même banque, sur la même piste
const fs=require('fs'),path=require('path'),http=require('http');const{chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const www=path.resolve(__dirname,'../app/src/main/assets/www');
const server=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);if(u==='/')u='/index.html';const f=path.join(www,u);if(!f.startsWith(www)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end();}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/octet-stream');res.end(fs.readFileSync(f));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');await page.waitForTimeout(1500);
const r=await page.evaluate(async()=>{const I=await import('/js/instruments.js'),BA=await import('/js/daw/bank-arts.js'),BU=await import('/js/daw/bank-arts-ui.js'),st=await import('/js/state.js'),S=await import('/js/daw/song.js'),PF=await import('/js/daw/projectfile.js');const out={};
 for(const [id,nom] of [['pk_t_leg','Cordes test · Legato'],['pk_t_st','Cordes test · Staccato'],['pk_t_pz','Cordes test · Pizzicato'],['pk_t_tr','Cordes test · Tremolo']])I.registerInstrument({id,nom,pack:'pk_t',fam:'cordes',sample:id,range:[36,96],comfort:[48,84]});
 out.sib=BA.bankSiblings('pk_t_leg').map(x=>x.id);out.guess=BA.guessArtMap('pk_t_leg');
 st.update(pr=>{const s=S.emptySong(null);s.bars=4;const t=S.newTrack('pk_t_leg','Cordes');t.id='ct';t.clips=[S.newClip(0,8,[{m:60,t:0,d:1,v:.7},{m:62,t:1,d:1,v:.7,art:'stac'},{m:64,t:2,d:1,v:.7,art:'pizz'},{m:65,t:3,d:1,v:.7,art:'trem'}])];t.artMap=out.guess;s.tracks=[t];pr.song=s;});
 const ev=S.songEvents(st.state.project.song).filter(e=>!e.auto&&!e.click);out.insts=ev.map(e=>e.inst);out.bus=[...new Set(ev.map(e=>e.opts.bus))];
 // fichier projet : la correspondance est gardée
 out.file=PF.parseProject(new TextDecoder().decode(PF.projectBytes(st.state.project))).song.tracks[0].artMap;
 // bloc de la feuille de piste : listes et bouton Deviner
 const tr=st.state.project.song.tracks[0],el=BU.bankArtsBlock(tr,I.inst(tr.inst),()=>{});out.selects=el.querySelectorAll('select').length;
 // instrument frère absent : la note retombe sur le son de la piste
 st.update(pr=>{pr.song.tracks[0].artMap={stac:'pk_absent'};});out.fallback=S.songEvents(st.state.project.song).filter(e=>!e.auto&&!e.click).map(e=>e.inst)[1];
 return out;});
console.log(JSON.stringify(r));
const ok=r.sib.length===3&&r.guess.stac==='pk_t_st'&&r.guess.pizz==='pk_t_pz'&&r.guess.trem==='pk_t_tr'&&JSON.stringify(r.insts)===JSON.stringify(['pk_t_leg','pk_t_st','pk_t_pz','pk_t_tr'])&&r.bus.length===1&&r.file?.stac==='pk_t_st'&&r.selects>=6&&r.fallback==='pk_t_leg'&&!errors.length;
console.log(ok?'PASS articulations de banque':'FAIL articulations de banque',errors);await browser.close();server.close();process.exit(ok?0:1);})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


