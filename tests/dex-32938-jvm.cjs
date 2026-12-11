// 3.29.38 : le DEX livré (native-prebuilt/classes.dex) est converti en classes JVM (enjarify) et ses deux méthodes
// corrigées sont exécutées : BankFolderScanner.related (Android/data et Android/obb refusés quelle que soit la casse,
// sur un faux stockage) et MainActivity.jsString (sortie évaluée par JavaScript, caractères piégeux compris).
// Prérequis : java, javac, enjarify, /usr/share/java/com.android.json.jar (paquet libandroid-json-java),
// ANDROID_JAR (un android.jar quelconque, pour les classes non remplacées par les bouchons).
const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process');
const root=path.resolve(__dirname,'..'),fx=path.join(__dirname,'fixtures/dex-32938'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'dex32938-'));
const AJ=process.env.ANDROID_JAR||'/tmp/andk/android-35.jar',JSON_JAR='/usr/share/java/com.android.json.jar';
const run=(c,a,o={})=>cp.execFileSync(c,a,{cwd:tmp,stdio:['ignore','pipe','pipe'],...o}).toString();
let fails=0;const check=(ok,what)=>{console.log((ok?'PASS ':'FAIL ')+what);if(!ok)fails++;};
const dex=path.join(root,process.env.DEX||'native-prebuilt/classes.dex');
run('enjarify',['-f','-o','app.jar',dex]);
const stubs=[];(function walk(d){for(const f of fs.readdirSync(d)){const p=path.join(d,f);fs.statSync(p).isDirectory()?walk(p):stubs.push(p);}})(path.join(fx,'stubs'));
fs.mkdirSync(path.join(tmp,'st'));run('javac',['-d','st',...stubs]);
run('javac',['-nowarn','-cp','st','-d','h',path.join(fx,'Related.java'),path.join(fx,'JsString.java'),path.join(fx,'Midi.java')]);
const fsr=path.join(tmp,'fsroot');
for(const f of ['Banques/b/bank.sfz','Banques/b/s/ok.wav','Android/data/x/s.wav','Android/DATA/x/s.wav','android/Obb/x/s.wav','ANDROID/obb/x/s.wav','Androidx/data/s.wav']){fs.mkdirSync(path.dirname(path.join(fsr,f)),{recursive:true});fs.writeFileSync(path.join(fsr,f),'x');}
fs.writeFileSync(path.join(tmp,'outside.wav'),'x');
const cpath=['h','st',JSON_JAR,'app.jar',AJ].join(':');
let out='';try{out=run('java',['-Xverify:none','-Droot='+fsr,'-cp',cpath,'Related']);}catch(e){out=e.stdout.toString();}
console.log(out.trim());check(!/FAIL/.test(out)&&(out.match(/PASS/g)||[]).length===7,'related : 7 chemins (casse de Android/data et Android/obb)');
run('java',['-Xverify:none','-cp',cpath,'JsString']);
const arr=eval(fs.readFileSync(path.join(tmp,'out.js'),'utf8')),exp=fs.readFileSync(path.join(tmp,'expect.bin'),'utf8').split('\0');exp.pop();
check(exp.every((s,i)=>arr[i]===s)&&arr.at(-1)==='','jsString : littéral JavaScript exact (retour à la ligne, U+2028, guillemets, </script>, null)');
// 3.29.40 : messages MIDI regroupés : trois paquets → une seule tâche postée, un seul evaluateJavascript, dans l'ordre
let midi='';try{midi=run('java',['-Xverify:none','-cp',cpath,'Midi']);check(true,'MIDI regroupé : '+midi.trim());}catch(e){check(false,'MIDI regroupé : '+(e.stdout||'').toString().trim()+' '+(e.stderr||'').toString().slice(0,300));}
fs.rmSync(tmp,{recursive:true,force:true});console.log(fails?'ÉCHEC':'OK');process.exit(fails?1:0);


