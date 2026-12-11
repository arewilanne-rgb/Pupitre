// Contrôles navigateur des nouveautés 3.16 : legato de jeu, variations naturelles, boucles en fondu, scène
// orchestrale, effets (scintillante, transitoires, gate), doublure, tempo tapé, piano roll ajusté.
// Lancer : CHROMIUM_PATH=… node tests/v316-browser.cjs (Playwright via CODEX_PRIMARY_RUNTIME_NODE_MODULES ou installé).
const fs = require('fs'), path = require('path'), http = require('http');
let pw; try { pw = require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES + '/playwright'); } catch (_) { pw = require('playwright'); }
const root = path.resolve(__dirname, '..'), www = path.join(root, 'app/src/main/assets/www');
const report = { date: new Date().toISOString(), androidDevice: false, tests: [], errors: [] };
const types = { '.js': 'application/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.ogg': 'audio/ogg', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => { let p = path.join(www, decodeURIComponent(req.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; res.setHeader('Content-Type', types[path.extname(p)] || 'application/octet-stream'); const f = fs.createReadStream(p); f.on('error', () => { res.statusCode = 404; res.end(); }); f.pipe(res); });
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const p = await browser.newPage({ viewport: { width: 1480, height: 924 } });
  p.on('pageerror', e => report.errors.push(e.message));
  await p.goto('http://127.0.0.1:' + server.address().port + '/');
  await p.waitForTimeout(1500);
  const skip = p.getByText('Je connais, passer', { exact: true }); if (await skip.count()) await skip.click();
  async function test(name, fn, arg) {
    try { const value = await p.evaluate(fn, arg); report.tests.push({ name, pass: true, value }); console.log('PASS', name); }
    catch (e) { report.tests.push({ name, pass: false, error: e.message }); console.log('FAIL', name, e.message); }
  }
  async function ui(name, fn) { try { const value = await fn(); report.tests.push({ name, pass: true, value }); console.log('PASS', name); } catch (e) { report.tests.push({ name, pass: false, error: e.message }); console.log('FAIL', name, e.message); } }

  await test('single-track duplicate button preserves section ambiances and a valid project roundtrip', async()=>{
    const st=await import('./js/state.js'),sg=await import('./js/daw/song.js'),am=await import('./js/daw/ambiances.js'),pf=await import('./js/daw/projectfile.js');
    const p=st.newProject('Copie ambiance');p.song=sg.emptySong(p);const t=p.song.tracks[0];t.name='Source';t.clips=[sg.newClip(0,4,[{t:0,d:1,m:69,v:.7}],'Phrase')];p.song.tracks=[t];const H=am.presetsFor(t.inst).find(x=>x.id==='cin_horror');p.song.sections=[{id:'sec_copy',name:'Refrain',start:0,len:2,color:'#e3b25e',amb:{[t.id]:{preset:H.id,ax:H.ax,tone:H.tone,trim:H.trim}}}];
    st.update(pr=>{Object.keys(pr).forEach(k=>delete pr[k]);Object.assign(pr,p);});await new Promise(r=>setTimeout(r,150));
    document.querySelector('button[aria-label="Réglages de Source"]').click();[...document.querySelectorAll('.sheet button')].find(b=>b.textContent==='Dupliquer la piste').click();await new Promise(r=>setTimeout(r,350));
    const song=st.state.project.song,copy=song.tracks[1],old=song.tracks[0],a=song.sections[0].amb;
    if(song.tracks.length!==2||!a[copy.id]||JSON.stringify(a[copy.id])!==JSON.stringify(a[old.id])||a[copy.id]===a[old.id])throw Error('Section setting lost or shared');
    const restored=pf.parseProject(new TextDecoder().decode(pf.projectBytes(st.state.project)));if(!restored.song.sections[0].amb[copy.id]||copy.clips[0].id===old.clips[0].id)throw Error('Roundtrip lost copy');
    return{tracks:2,sectionPreset:a[copy.id].preset,independent:true};
  });
  await test('multi-track duplicate button also preserves section ambiances with distinct IDs',async()=>{
    const st=await import('./js/state.js');const heads=[...document.querySelectorAll('.th-main')];heads[1].dispatchEvent(new MouseEvent('click',{bubbles:true,ctrlKey:true}));await new Promise(r=>setTimeout(r,120));const all=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Toutes');if(all)all.click();await new Promise(r=>setTimeout(r,120));const dup=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Dupliquer');if(!dup)throw Error('Multi duplicate control absent');dup.click();await new Promise(r=>setTimeout(r,150));const s=st.state.project.song;if(s.tracks.length!==4||new Set(s.tracks.map(t=>t.id)).size!==4||s.tracks.some(t=>!s.sections[0].amb[t.id]))throw Error('Section lost in multi copy');return{tracks:s.tracks.length,sectionEntries:Object.keys(s.sections[0].amb).length};
  });
  await test('a copied frozen track reopens, thaws and saves without duplicate IDs or media copies',async()=>{
    const st=await import('./js/state.js'),sg=await import('./js/daw/song.js'),fr=await import('./js/daw/freeze.js'),cp=await import('./js/daw/track-copy.js'),bundle=await import('./js/daw/projectbundle.js'),pf=await import('./js/daw/projectfile.js'),a=await import('./js/audio.js');
    const p=st.newProject('Copie gelée');p.song=sg.emptySong(p);p.song.tracks=p.song.tracks.slice(0,1);const t=p.song.tracks[0];t.inst='piano';t.clips=[sg.newClip(0,1,[{t:0,d:.4,m:60,v:.5}],'Note')];
    const frozen=await fr.freezeTrack(p.song,t.id,p.bpm);p.song.bars=Math.max(p.song.bars,Math.ceil(Math.max(...frozen.clips.map(c=>c.start+c.len))/4));p.song.tracks=[frozen];const copy=cp.duplicateTrack(p.song,frozen.id);
    const reopened=await bundle.parseBundle(new TextDecoder().decode(await bundle.bundleBytes(p)),a.ensureAudio());if(reopened.song.tracks[1].freeze.original.id!==copy.id)throw Error('Invalid freeze original ID');
    const ids=new Set();for(const track of reopened.song.tracks){for(const clip of track.clips){if(ids.has(clip.id))throw Error('Repeated audio clip ID');ids.add(clip.id);}}
    reopened.song.tracks=reopened.song.tracks.map(fr.thawTrack);pf.parseProject(new TextDecoder().decode(pf.projectBytes(reopened)));const notes=reopened.song.tracks.map(t=>t.clips[0].notes[0].m);if(notes.some(n=>n!==60))throw Error('Original notes altered');return{thawed:2,sharedMedia:frozen.clips[0].audio.assetId===copy.clips[0].audio.assetId,roundtrip:true};
  });
  await test('a duplicated section carries independently editable ambiance effects',async()=>{
    const sg=await import('./js/daw/song.js'),sc=await import('./js/daw/sections.js');sg.syncMeter({meter:'4/4'});const song={bars:8,tracks:[],chords:[],sections:[{id:'s',start:0,len:2,ambK:1.3,amb:{t:{preset:'cin_horror',ax:{space:'tunnel',fx:[{type:'drift',params:{depth:.2}}]}}}}]};const copy=sc.duplicateSection(song,'s',80);copy.amb.t.ax.fx[0].params.depth=.9;if(song.sections[0].amb.t.ax.fx[0].params.depth!==.2||copy.ambK!==1.3)throw Error('Shared section settings');return{independent:true};
  });
  await test('pack engine guard accepts 3.19.1 and still rejects a future version atomically',async()=>{const packs=await import('./js/packs.js'),zip=await import('./js/zip-write.js');const meta={format:'pupitre-pack',id:'pk_version_guard',minimumEngine:'3.19.1',manifest:{},instruments:[{id:'pk_version_guard',nom:'Test version',comfort:[48,72],range:[0,127],stack:[{inst:'piano',gain:.2}]}]},make=async m=>new File([await zip.zipBlob([{name:'pupitre-pack.json',data:JSON.stringify(m)}])],'version.zip');const r=await packs.installPack(await make(meta));if(r.meta.id!==meta.id)throw Error('Current engine refused');let error;try{await packs.installPack(await make({...meta,minimumEngine:'99.0.0'}));}catch(e){error=e.message;}if(!error?.includes('99.0.0'))throw Error('Future version silently accepted');await packs.removePack(meta.id);return{currentAccepted:true,futureRejected:true};});
  await browser.close();server.close();report.success=report.tests.every(t=>t.pass)&&!report.errors.length;fs.writeFileSync(path.join(root,'reports/track-copy-3.19.1.json'),JSON.stringify(report,null,2));if(!report.success)process.exitCode=1;
})().catch(e=>{console.error(e);server.close();process.exit(1);});


