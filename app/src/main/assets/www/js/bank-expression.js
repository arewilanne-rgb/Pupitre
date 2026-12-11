// Source capabilities, not a claim of sonic equivalence to the original player.
import {bankProgram} from './bank-program.js';
// Cahier « niveau, dynamique et relief » (lot 2) : réponse musicale du toucher pour les banques qui ne déclarent
// aucune courbe de vélocité (pas d'amp_veltrack / ampVelTrack écrit par l'auteur) : 34 dB de plage entre vel = 1
// et vel = 127, courbe exponentielle (gamma 0,75). Les banques qui déclarent leur propre réponse la gardent.
export const DYNAMIC_RANGE_DB = 34;
export const VELOCITY_GAMMA = 0.75;
export function velocityCurveGain(vel){
 const v=Math.max(.001,Math.min(1,Number(vel)||0));
 return Math.pow(10,DYNAMIC_RANGE_DB*(Math.pow(v,VELOCITY_GAMMA)-1)/20);
}
export function expressionProfile(value={}){
 const n=(x,d)=>Number.isFinite(+x)?Math.max(0,Math.min(1,+x)):d;
 let min=n(value.min,0),max=n(value.max,1);if(min>max)[min,max]=[max,min];
 return{min,max,invert:value.invert===true,curve:['linear','gentle','direct'].includes(value.curve)?value.curve:'linear',pickup:value.pickup!==false};
}
export function mapExpression(value,profile){const p=expressionProfile(profile);let x=Math.max(0,Math.min(1,Number(value)||0));if(p.invert)x=1-x;if(p.curve==='gentle')x=x*x;else if(p.curve==='direct')x=Math.sqrt(x);return p.min+(p.max-p.min)*x;}
export function midiPickup(previous,next,current,latched=false){return latched||Math.abs(next-current)<=.025||Number.isFinite(previous)&&(previous-current)*(next-current)<=0;}
export function padSettings(value={}){return{relative:value.relative!==false,returnOnRelease:value.returnOnRelease===true};}
export function bankExpressionFacts(I={},m={},notices=[]){
 m=m||{};const rs=(m.regions||[]).filter(r=>r.art!=='__ir'),p=bankProgram(m),controls=I.controls||[],issues=[];
 if(I.unsupportedCC?.length)issues.push('CC auteur non traduits : '+I.unsupportedCC.join(', '));
 if(rs.some(r=>r.envelopeCurves?.some(v=>v!==0)))issues.push('Courbes ADSR non linéaires de l’auteur reproduites par segments (forme approchée).');
 if(rs.some(r=>r.extraFilters?.some(f=>f.velocity)))issues.push('Filtres supplémentaires de vélocité évalués à l’attaque.');
 if(p?.format==='sfz'&&m.releaseTriggerVersion!==1&&m.releaseImportComplete!==true)issues.push('Import SFZ antérieur ou sans releases déclarées : réimporter les sources pour récupérer leurs éventuels sons de relâchement.');
 if(!rs.length)issues.push('Cartographie détaillée des prises absente de cette description.');
 if(m.dfx?.chain?.some(f=>f.type==='other'))issues.push('Au moins un effet du preset est absent du graphe traduit.');
 for(const n of notices)if(n?.text&&/ignor|non (?:pris|reproduit|traduit)|manquan|indispon|incompat|absen|non exécut|approx|substitu/i.test(n.text))issues.push(n.text);
 const arts=[...new Set(rs.map(r=>r.art).filter(Boolean))];
 const effects=m.mark?'Graphe Mark et réponse impulsionnelle de la banque':m.dfx?'Graphe d’effets traduit depuis le preset':'Aucun graphe d’effets auteur déclaré';
 const status=I.hybrid?'Synthèse volontaire de cet instrument':issues.length?'Reproduction partielle · limites identifiées':'Paramètres traduits · équivalence au lecteur original non certifiée';
 return{status,format:p?.format||'unknown',effects,issues,arts,controls:controls.map(c=>({id:c.id,label:c.label||c.id,default:c.d,cc:c.cc,kind:c.kind||'commande',menu:!!c.options})),transition:m.recordedLegato?'Transitions enregistrées, couverture partielle':rs.some(r=>r.decentChoke)?'Liaisons et étouffements par tags du preset':'Pas de transition enregistrée déclarée ; liaison de lecture uniquement',release:m.releaseTriggerVersion===1?'Échantillons de release présents : préparés avant le jeu, déclenchés au relâchement selon leur définition.':rs.length?'Relâchement et fin de prise selon les zones ; aucune queue artificielle ajoutée':'Fin issue du lecteur historique, sans preuve de release enregistrée',authorComplete:false};
}


