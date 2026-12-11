// 3.28.1 : chœurs « Présence » réunis (pr_choir_ah 43-82, pr_choir_oo 54-82) : chaque note de la tessiture sonne, juste
// (hauteur mesurée à ±35 cents), niveau égal sur la tessiture à 5 dB près ; anciens ensembles retirés du choix mais toujours jouables.
// Demande les vrais sons : build/base-assets/samples (assets de l'APK de base). Sans eux, le test est ignoré.
const fs=require('fs'),path=require('path'),http=require('http');
const {chromium}=require((process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES||process.env.NM)+'/playwright');
const root=path.resolve(__dirname,'..'),www=path.join(root,'app/src/main/assets/www'),base=path.join(root,'build/base-assets');
if(!fs.existsSync(path.join(base,'samples/presence'))){console.log('SKIP chœurs Présence : sons de l’APK de base absents (build/base-assets/samples)');process.exit(0);}
const server=http.createServer((req,res)=>{const rel=decodeURIComponent(req.url.split('?')[0]);
 if(rel==='/test.html'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><html lang="fr"><link rel="stylesheet" href="/css/app.css"><body><div id="app"></div></body></html>');}
 const file=[path.join(www,rel),path.join(base,rel)].find(p=>fs.existsSync(p)&&fs.statSync(p).isFile());if(!file){res.statusCode=404;return res.end('missing');}
 res.setHeader('Content-Type',rel.endsWith('.js')?'text/javascript':rel.endsWith('.css')?'text/css':rel.endsWith('.json')?'application/json':'application/octet-stream');fs.createReadStream(file).pipe(res);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port+'/test.html');
 const r=await page.evaluate(async()=>{
  const A=await import('/js/audio.js'),I=await import('/js/instruments.js'),SM=await import('/js/samples.js'),st=await import('/js/state.js'),FX=await import('/js/fx.js'),P=await import('/js/performance.js');
  A.setEngine('hd');st.updateSettings(s=>{s.tutorialDone=true;s.autoClean=false;});await SM.loadManifest();A.setStage(false);const dry=FX.normalizeFx(null);dry.reverb.on=false;dry.delay.on=false;A.applyFx(dry);
  const out={};
  // hauteur par autocorrélation (fenêtre de 0,2 s au milieu de la note), niveau RMS
  const pitch=(d,sr)=>{const n=Math.floor(sr*.2),from=Math.floor(sr*.45);let best=0,lag=0;const cs={};for(let L=Math.floor(sr/1100);L<Math.floor(sr/70);L++){let s=0,e1=0,e2=0;for(let i=0;i<n;i++){const a=d[from+i],b=d[from+i+L];s+=a*b;e1+=a*a;e2+=b*b;}const c=s/Math.sqrt(e1*e2+1e-20);cs[L]=c;if(c>best*1.02){best=c;lag=L;}}if(!lag)return 0;const a=cs[lag-1]??best,b=cs[lag+1]??best,den=a-2*best+b,fine=den?lag+.5*(a-b)/den:lag;return sr/fine;};
  for(const [id,lo,hi] of [['pr_choir_ah',43,82],['pr_choir_oo',54,82]]){
   const J=I.inst(id);if(!J){out[id]={missing:true};continue;}
   const rows=[];A.setBusParams('ch',{gain:1,pan:0});
   for(let m=lo;m<=hi;m++){const b=await A.renderOffline([{inst:id,midi:m,beat:0,dur:1.2,vel:.7,opts:{bus:'ch'}}],60,1.2,44100,null,{mastering:[],raw:true,tailSeconds:.3});
    const d=b.getChannelData(0);let e=0;for(let i=Math.floor(.2*44100);i<Math.floor(1.1*44100);i++)e+=d[i]*d[i];const db=10*Math.log10(e/(.9*44100)+1e-12),f=pitch(d,44100),want=440*Math.pow(2,(m-69)/12);
    // l'autocorrélation peut tomber sur une octave voisine : ramenée à l'octave attendue
    let cents=f?1200*Math.log2(f/want):999;while(cents>600)cents-=1200;while(cents<-600)cents+=1200;rows.push({m,db:+db.toFixed(1),cents:Math.round(cents)});}
   const dbs=rows.map(x=>x.db);out[id]={range:J.range,notes:rows.length,minDb:Math.min(...dbs),maxDb:Math.max(...dbs),worstCents:Math.max(...rows.map(x=>Math.abs(x.cents))),quiet:rows.filter(x=>x.db<Math.max(...dbs)-5).map(x=>x.m),off:rows.filter(x=>Math.abs(x.cents)>35).map(x=>x.m+':'+x.cents)};}
  // niveau d'ensemble : proche du chœur fourni (les anciens ensembles jouaient 14 à 17 dB en dessous)
  const lvl=async id=>{const b=await A.renderOffline([{inst:id,midi:60,beat:0,dur:1.2,vel:.7,opts:{bus:'ch'}}],60,1.2,22050,null,{mastering:[],raw:true,tailSeconds:.3});let e=0,n=0;for(let c=0;c<b.numberOfChannels;c++){const d=b.getChannelData(c);for(let i=4410;i<24255;i++){e+=d[i]*d[i];n++;}}return 10*Math.log10(e/n*b.numberOfChannels+1e-12);};
  out.gap=+(await lvl('choeur')-await lvl('pr_choir_ah')).toFixed(1);
  // anciens ensembles : retirés du choix, toujours définis et jouables ; remplaçant connu
  const old=['pr_choir_w_ah','pr_choir_m_ah','pr_choir_b_ah','pr_choir_a_ah','pr_choir_w_oo','pr_choir_m_oo','pr_legato_violin','pr_legato_cello','pr_legato_voice_f','pr_legato_voice_m'];
  out.retired=old.every(id=>I.inst(id)?.retired&&I.inst(I.inst(id).retired)&&!I.inst(I.inst(id).retired).retired);
  const b=await A.renderOffline([{inst:'pr_choir_b_ah',midi:48,beat:0,dur:1,vel:.7,opts:{bus:'ch'}}],60,1,22050,null,{mastering:[],raw:true,tailSeconds:.3});let e=0;for(const x of b.getChannelData(0))e+=x*x;out.oldPlays=e>1e-3;
  return out;});
 console.log(JSON.stringify(r));
 const good=x=>x&&!x.missing&&!x.quiet.length&&!x.off.length&&x.minDb>-60;
 const ok=good(r.pr_choir_ah)&&r.pr_choir_ah.notes===40&&good(r.pr_choir_oo)&&r.pr_choir_oo.notes===29&&r.retired&&r.oldPlays&&Math.abs(r.gap)<6&&!errors.length;
 console.log(ok?'PASS chœurs Présence réunis':'FAIL chœurs Présence réunis',errors);await browser.close();server.close();process.exit(ok?0:1);
})().catch(e=>{console.log('FAIL',e.message);process.exit(1);});


