// Quality review is catalog metadata only: never modify an instrument ID or project audio.
let facts={};let loading;
export const ACOUSTIC_IDS=Object.freeze(['pr_violin_solo','pr_cello_solo','pr_violins','pr_cellos','pr_flute','pr_horn','pr_piano','pr_bassdrum','pr_choir_ah','pr_choir_oo']);
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export const qualityKey=I=>I.pack?'bank:'+norm(I.source||I.pack)+'/'+norm(I.nom):'builtin:'+I.id;
export async function loadQualityFacts(){if(!loading)loading=fetch(new URL('../quality-audit.json',import.meta.url)).then(r=>{if(!r.ok)throw Error('audit absent');return r.json();}).then(v=>{facts=v.samples||{};return facts;}).catch(()=>facts);return loading;}
export const qualityFacts=name=>facts[name]||null;
export function qualityChoice(choices,I,status,note=''){
 const out={...(choices&&typeof choices==='object'&&!Array.isArray(choices)?choices:{})},key=qualityKey(I);
 if(!['review','keep','listen'].includes(status))delete out[key];
 else out[key]={status,note:String(note||'').slice(0,300)};
 return out;
}
export function assessInstrument(I,meta=null,choices={},fact=null){
 let status='listen',cause='À confirmer à l’écoute',reason='Pas de jugement automatique sur le timbre. Écoute cet instrument seul puis dans ton morceau.',remaining='Ton avis reste nécessaire.',replacement=I.retired||null;
 if(I.missing){status='review';cause='Fichiers indisponibles';reason='Les échantillons de cet instrument sont absents. Réinstaller sa banque avant de juger le timbre.';remaining='Lecture à rétablir.';}
 else if(I.retired){
  status='review';cause='Enregistrements limités';
  reason=/legato|transitions/i.test(I.nom)?'Étude à tessiture étroite et prises finies, parfois inférieures à une seconde. Ne convient pas aux longues mélodies dans tout le registre.':'Ancien ensemble vocal à tessiture étroite, conservé pour les morceaux existants.';
  remaining='Les enregistrements courts et les notes manquantes ne deviennent pas une banque complète par un effet.';
 }else if(fact?.legacyLimited&&!I.hybrid&&!/synth[eé]/i.test(I.nom)&&['cordes','bois','cuivres','voix'].includes(I.fam)){
  status='review';cause='Sources historiques limitées';reason=`Sources ${fact.codec||'avec perte'}, mono, de ${fact.medianDuration.toFixed(1).replace('.',',')} s environ ; pas de nuances ni de transitions enregistrées dans ce jeu.`;remaining='Rendu à juger à l’écoute ; de meilleures prises sont nécessaires pour dépasser ces limites.';
 }else if(meta?.recordedLegato){cause='Couverture de legato partielle';reason=meta.legatoDescription||I.role||'Seuls certains intervalles possèdent une transition enregistrée.';}
 else if(meta?.regions?.length){cause='Échantillons disponibles';reason='Banque à zones : vérifie attaques, notes tenues, changements de nuance et relâchements.';remaining='Le format sans perte ne garantit pas à lui seul un bon timbre.';}
 else if(I.hybrid){cause='Synthèse volontaire';reason='Juger ce son selon son intention ; son caractère synthétique ne constitue pas un défaut.';}
 const manual=choices?.[qualityKey(I)];
 if(manual&&['review','keep','listen'].includes(manual.status))status=manual.status;
 return {status,label:status==='review'?'À revoir':status==='keep'?'Conservé':'À écouter',cause,reason,remaining,replacement,note:typeof manual?.note==='string'?manual.note.slice(0,300):'',manual:!!manual};
}
export function alternativeIds(I){
 const ids={vln1:['pr_violins','pr_violin_solo'],vln2:['pr_violins','pr_violin_solo'],vc:['pr_cellos','pr_cello_solo'],fl:['pr_flute'],cor:['pr_horn'],piano:['pr_piano'],choeur:['pr_choir_ah','pr_choir_oo']};
 return [...new Set([I.retired,...(ids[I.id]||[])].filter(Boolean))].filter(id=>id!==I.id);
}


