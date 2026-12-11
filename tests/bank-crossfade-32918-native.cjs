const path=require('path');
process.env.PWA_RESULTS=path.resolve(__dirname,'../reports/bank-reader-3.29.18/native-source-crossfade.json');
process.env.SECONDS='3.5';
process.env.ADHOC=`async(ctx,out)=>{const F=await import('/js/playback-fidelity.js'),P=await import('/js/performance.js'),V=await import('/js/performance-voice.js');F.configurePlaybackFidelity(true);P.configurePerformance({mode:'natural'});const b=ctx.createBuffer(2,192000,48000);for(let ch=0;ch<2;ch++)for(let i=0;i<b.length;i++)b.getChannelData(ch)[i]=.1*Math.sin(2*Math.PI*(220+ch)*i/48000);for(let i=0;i<3;i++){const v={out:ctx.createGain()};v.out.connect(out);V.nativeVoice(ctx,v,[{region:{art:'sus',root:57},sample:{buf:b},centres:[.5],index:0,weight:1}],{profile:{kind:'strings',lvl:.45,rel:.16},solo:true},'native-fidelity',57+i*2,.1+i*.6,1,.7,{bus:'native-check',expr:true,legato:'port'},(v,n,end)=>{v.nodes=n;v.end=end;for(const s of n)s.stop(end);});}}`;
require('./native-engine-parity-browser.cjs');


