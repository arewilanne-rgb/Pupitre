// 3.29.38 : limiteur en vraie crête (4×) : le pic entre deux échantillons sort au plafond demandé (avant : 1,1 dB
// plus bas, plafond multiplié par 0,88 pour compenser le retard de la détection) ; rien n'est réduit sous le plafond.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
function limiter(){let P;const scope={Math,Float32Array,Float64Array,Date,sampleRate:48000,AudioWorkletProcessor:class{constructor(){this.port={};}},registerProcessor:(n,C)=>{if(n==='pupitre-limiter')P=C;}};
 vm.runInNewContext(fs.readFileSync(new URL('../app/src/main/assets/www/worklets/pupitre-dsp.js',import.meta.url),'utf8'),scope);return new P();}
function run(signal,{isp=1,ceiling=10**(-0.1/20),seconds=1}={}){const lim=limiter(),out=[];
 for(let k=0;k<seconds*48000/128;k++){const L=new Float32Array(128);for(let i=0;i<128;i++)L[i]=signal(k*128+i);const o=[new Float32Array(128),new Float32Array(128)];lim.process([[L,L]],[o],{isp:[isp],release:[.1],ceiling:[ceiling]});out.push(...o[0]);}
 return Float64Array.from(out);}
function truePeak(x){let tp=0;for(let n=60;n<x.length-60;n++){tp=Math.max(tp,Math.abs(x[n]));for(let f=1;f<8;f++){let s=0;const d=f/8;for(let j=-48;j<=48;j++){const u=j-d,w=.5+.5*Math.cos(Math.PI*u/49);s+=x[n+j]*Math.sin(Math.PI*u)/(Math.PI*u)*w;}tp=Math.max(tp,Math.abs(s));}}return 20*Math.log10(tp);}
test('vraie crête : un sinus à fs/4 déphasé (+3 dB entre les échantillons) sort au plafond, pas 1 dB dessous',()=>{
 const y=run(t=>1.6*Math.sin(Math.PI/2*t+Math.PI/4)*(.5+.5*Math.sin(t/3000)));
 const tp=truePeak(y.subarray(4800));
 assert.ok(tp<=-0.1+0.1,'vraie crête '+tp.toFixed(2)+' dB au-dessus du plafond');
 assert.ok(tp>=-0.5,'vraie crête '+tp.toFixed(2)+' dB : marge inutile (avant : −1,2 dB)');
});
test('vraie crête : un signal sous le plafond passe intact (seulement retardé)',()=>{
 const a=10**(-0.6/20),x=t=>a*Math.sin(2*Math.PI*1000/48000*t),y=run(x,{seconds:.5});
 const D=240+32;let err=0;for(let n=D+100;n<y.length;n++)err=Math.max(err,Math.abs(y[n]-x(n-D)));
 assert.ok(err<1e-6,'écart '+err);
});
test('passage 1× ↔ 4× sans saut',()=>{
 const lim=limiter(),out=[];const x=t=>.3*Math.sin(2*Math.PI*440/48000*t);
 for(let k=0;k<200;k++){const L=new Float32Array(128);for(let i=0;i<128;i++)L[i]=x(k*128+i);const o=[new Float32Array(128),new Float32Array(128)];lim.process([[L,L]],[o],{isp:[k<100?0:1],release:[.1],ceiling:[.99]});out.push(...o[0]);}
 let jump=0;for(let n=101*128-200;n<101*128+400;n++)jump=Math.max(jump,Math.abs(out[n]-out[n-1]));
 assert.ok(jump<.06,'saut '+jump.toFixed(3));
});


