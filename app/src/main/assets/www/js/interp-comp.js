// 3.29.40 : la lecture d'un échantillon à une autre vitesse que 1 (transposition, banque 44,1 kHz sur une sortie
// 48 kHz) passe par une interpolation linéaire, dans Chromium (export) comme dans le moteur natif. Elle atténue les
// aigus selon sinc²(f/F), F = fréquence de l'échantillon × vitesse : −3 dB à 14 kHz et −6 dB à 20 kHz pour une banque
// 44,1 kHz jouée à 48 kHz (mesuré dans Chromium : −2,8 et −5,9 dB). Un plateau aigu par voix rend ces aigus ; ses
// réglages (fréquence/F, gain) sont ajustés hors ligne selon u = F / fréquence de sortie (écart ≤ 0,5 dB jusqu'à 18 kHz, la zone audible qui compte ; un peu moins de correction au-delà).
// Lecture exacte (même fréquence, vitesse 1) : rien. Au-delà de u = 2, la perte est sous 1,3 dB : rien.
// Table : u, fréquence/F, gain (dB) ; plateau « highshelf » Web Audio (pente 1), ajusté par minimax (scipy).
const INTERP_COMP=[[.25,.3195,6.7],[.3,.3166,6.586],[.35,.3134,6.459],[.4,.3101,6.323],[.45,.3066,6.181],[.5,.3031,6.036],[.6,.2963,5.746],[.7,.2903,5.471],[.8,.2853,5.222],[.9,.2796,4.935],[.95,.2643,4.392],[1,.2505,3.936],[1.06,.2359,3.479],[1.12,.2229,3.099],[1.2,.2077,2.683],[1.35,.1842,2.102],[1.5,.1655,1.693],[1.7,.1458,1.311],[2,.1237,.942]];
export function interpComp(srcRate,rate,outRate){
 if(!(srcRate>0&&rate>0&&outRate>0))return null;if(srcRate===outRate&&Math.abs(rate-1)<1e-9)return null;
 const F=srcRate*rate,u=Math.max(.25,F/outRate);if(u>2)return null;
 let i=0;while(i<INTERP_COMP.length-2&&INTERP_COMP[i+1][0]<u)i++;const [u0,c0,g0]=INTERP_COMP[i],[u1,c1,g1]=INTERP_COMP[i+1],w=Math.max(0,Math.min(1,(u-u0)/(u1-u0)));
 const fc=(c0+(c1-c0)*w)*F;if(fc>=outRate*.49)return null;return{fc,g:g0+(g1-g0)*w};
}
export function compShelf(c,comp){const f=c.createBiquadFilter();f.type='highshelf';f.frequency.value=comp.fc;f.gain.value=comp.g;return f;}


