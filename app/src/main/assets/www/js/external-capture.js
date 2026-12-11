import {externalInstrument} from './external-catalog.js';
import {sliceExternalWave} from './external-wave.js';
export function capturePlan(profileId,{low=36,high=84,step=3,velocities=[32,80,120],roundRobins=1,hold=4,tail=3,gap=.5}={}){
 externalInstrument(profileId);if(!Number.isInteger(low)||!Number.isInteger(high)||low<0||high>127||low>high||!Number.isInteger(step)||step<1||step>12||!Number.isInteger(roundRobins)||roundRobins<1||roundRobins>8||![hold,tail,gap].every(Number.isFinite)||hold<.1||hold>30||tail<.05||tail>30||gap<.05||gap>10||!Array.isArray(velocities)||!velocities.length||velocities.length>16||new Set(velocities).size!==velocities.length||velocities.some(v=>!Number.isInteger(v)||v<1||v>127))throw Error('Paramètres du kit MIDI invalides');
 const notes=[];for(let n=low;n<=high;n+=step)notes.push(n);if(notes.at(-1)!==high)notes.push(high);const entries=[];let start=1;
 for(const midi of notes)for(const velocity of velocities.slice().sort((a,b)=>a-b))for(let seq=1;seq<=roundRobins;seq++){entries.push({midi,velocity,seq,start,hold,tail});start=+(start+hold+tail+gap).toFixed(6);}
 if(entries.length>2048)throw Error('Kit trop grand : 2048 prises maximum');return {format:'pupitre-capture-plan',version:1,profileId,bpm:60,low,high,step,velocities:velocities.slice().sort((a,b)=>a-b),roundRobins,hold,tail,gap,entries,duration:start};
}
export function validateCapturePlan(value,profileId){
 if(value?.format!=='pupitre-capture-plan'||value.version!==1||value.bpm!==60||value.profileId!==profileId)throw Error('Le plan MIDI ne correspond pas à cet instrument');
 const expected=capturePlan(profileId,value);if(JSON.stringify(value.entries)!==JSON.stringify(expected.entries)||value.duration!==expected.duration)throw Error('Plan de capture modifié ou incohérent');return expected;
}
function vlq(n){const out=[n&127];while(n>>=7)out.unshift((n&127)|128);return out;}
export function captureMidi(plan){
 validateCapturePlan(plan,plan.profileId);const division=960,events=[{tick:0,order:0,data:[255,81,3,15,66,64]}];
 for(const e of plan.entries){events.push({tick:Math.round(e.start*division),order:1,data:[144,e.midi,e.velocity]},{tick:Math.round((e.start+e.hold)*division),order:0,data:[128,e.midi,0]});}
 events.push({tick:Math.ceil(plan.duration*division),order:2,data:[255,47,0]});events.sort((a,b)=>a.tick-b.tick||a.order-b.order);const track=[];let previous=0;for(const e of events){track.push(...vlq(e.tick-previous),...e.data);previous=e.tick;}
 const out=new Uint8Array(22+track.length),v=new DataView(out.buffer),text=(p,s)=>{for(let i=0;i<s.length;i++)out[p+i]=s.charCodeAt(i);};text(0,'MThd');v.setUint32(4,6);v.setUint16(8,0);v.setUint16(10,1);v.setUint16(12,division);text(14,'MTrk');v.setUint32(18,track.length);out.set(track,22);return out;
}
export function captureInstructions(plan){const p=externalInstrument(plan.profileId);return `Pupitre — capture de ${p.name}\n\n1. Sur ton ordinateur, ouvre ta version autorisée de l’instrument dans ton DAW.\n2. Importe le fichier MIDI dans une piste instrument. Tempo fixe : 60 BPM. Début d’export : position zéro du projet, avant le silence initial d’une seconde.\n3. Choisis un seul son et garde ses réglages pendant toute la séquence. Rends la piste en WAV PCM ou float32, sans normalisation ni traitement de mastering ajouté. Inclus la durée entière (${plan.duration.toFixed(1)} secondes).\n4. Copie le WAV et le fichier Pupitre-capture.json sur ta tablette.\n5. Dans Pupitre : Banques de sons → Instruments externes → ${p.name} → Rendu WAV + plan MIDI. Choisis le plan, puis le WAV.\n\n${plan.entries.length} prises : notes MIDI ${plan.low}–${plan.high}, vélocités ${plan.velocities.join(', ')}, ${plan.roundRobins} prise(s) par note/nuance. Tenue enregistrée ${plan.hold} s, relâchement ${plan.tail} s.\n\nVérifie l’alignement de ton rendu : aucune suppression du silence initial. Le réglage de décalage dans Pupitre compense un décalage connu du fichier. Les bruits de démo d’un plugin seraient enregistrés aussi.\n\nLe résultat est un instrument échantillonné d’un son fixe, avec une durée enregistrée limitée : pas de portage du plugin ni de ses modulations interactives. Aucun échantillon commercial n’est fourni par ce kit. Les droits restent ceux de tes sources.\n`;}
export function captureRegions(plan,blob,info,offsetSeconds=0){
 validateCapturePlan(plan,plan.profileId);if(info.format!=='wav'||!Number.isFinite(offsetSeconds)||Math.abs(offsetSeconds)>5)throw Error('WAV PCM/float avec décalage de −5 à +5 secondes requis');
 const regions=[],parts=new Map();for(let i=0;i<plan.entries.length;i++){const e=plan.entries[i],from=Math.round((e.start+offsetSeconds)*info.sampleRate),to=Math.round((e.start+e.hold+e.tail+offsetSeconds)*info.sampleRate);if(from<0||to>info.frames||to<=from)throw Error('Rendu trop court ou décalé : prise '+(i+1)+' hors du WAV');const name='capture/n'+e.midi+'_v'+e.velocity+'_rr'+e.seq+'.wav';parts.set(name,sliceExternalWave(blob,info,from,to,e.midi));regions.push({samplePath:name,root:e.midi,velocity:e.velocity,seq:e.seq,selected:true,origin:'capture'});}
 return {regions,parts};
}


