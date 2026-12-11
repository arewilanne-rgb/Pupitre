import {inst} from './instruments.js';
import {installedPacks} from './packs.js';
export function creditsForSong(song,variants={}){const seen=new Set(),credits=new Set();function visit(id,depth=0){if(!id||seen.has(id)||depth>8)return;seen.add(id);const i=inst(id);if(i?.stack)i.stack.forEach(x=>{visit(x.inst,depth+1);visit(x.variant,depth+1);});const pack=i?.pack&&installedPacks().find(p=>p.id===i.pack),text=i?.attribution||pack?.attribution;if(text)credits.add(String(text).slice(0,8192));}for(const t of song?.tracks||[]){if(t.freeze?.attribution)credits.add(String(t.freeze.attribution).slice(0,65535));const original=t.freeze?.original||t;visit(original.inst);visit(original.variant||variants[original.inst]);}return [...credits].join('\n\n').slice(0,65535);}


