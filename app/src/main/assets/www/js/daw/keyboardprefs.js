// Réglages d'ergonomie de l'appareil, indépendants du morceau.
export const KEYBOARD_DEFAULTS={height:240,width:76,span:2,base:48,fit:true,labels:true,velocity:.8,dynamics:false,glissando:false};
export function keyboardPrefs(raw={}) {
  const r=raw&&typeof raw==='object'?raw:{};
  const clamp=(v,l,h,def)=>typeof v==='number'&&Number.isFinite(v)?Math.max(l,Math.min(h,v)):def;
  const span=[1,2,3,4,88].includes(r.span)?r.span:2;
  const maxBase=span===88?21:Math.floor((127-span*12)/12)*12;
  return {height:Math.round(clamp(r.height,64,600,240)),width:Math.round(clamp(r.width,32,128,76)),span,
    base:span===88?21:Math.min(maxBase,Math.max(0,Math.round(clamp(r.base,0,maxBase,48)/12)*12)),
    fit:r.fit!==false,labels:r.labels!==false,velocity:clamp(r.velocity,.2,1,.8),dynamics:r.dynamics===true,glissando:r.glissando===true};
}


