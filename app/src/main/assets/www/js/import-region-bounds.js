// SFZ engines stop at EOF when an explicit endpoint extends past the source.
// Do not apply this compatibility rule to other formats, offsets or malformed ranges.
export function finalizeRegionBounds(r,info,path,notices=[]){
 if(r.sfzImport){
  if(Number.isInteger(r.end)&&r.end>info.frames){notices.push({name:'Fin SFZ bornée au fichier',text:path+' : fin demandée '+(r.end-1)+', dernière trame disponible '+(info.frames-1)+'. Lecture jusqu’à la fin réelle ; aucun échantillon modifié.'});r.end=info.frames;}
  delete r.sfzImport;
 }
 if(!Number.isInteger(r.offset)||r.offset<0||r.offset>=info.frames||r.end!=null&&(!Number.isInteger(r.end)||r.end>info.frames||r.end<=r.offset))throw Error('Découpe d’échantillon invalide : '+path+' · début '+r.offset+', fin '+r.end+', longueur '+info.frames+' trames');
 if(r.loopMode.startsWith('loop_')&&(!Number.isInteger(r.loopStart)||!Number.isInteger(r.loopEnd)||r.loopStart<r.offset||r.loopEnd<=r.loopStart||r.loopEnd>(r.end??info.frames)))throw Error('Boucle invalide : '+path+' · '+r.loopStart+'–'+r.loopEnd+' sur '+info.frames+' trames');
 return r;
}


