#!/usr/bin/env python3
"""3.28.1 : réunit les six ensembles vocaux « Présence » à tessiture étroite (7 à 12 notes chacun) en deux chœurs
jouables : pr_choir_ah (La1 à Si♭5, MIDI 43-82) et pr_choir_oo (Fa#3 à Si♭5, MIDI 54-82).

Aucun fichier audio n'est ajouté ni modifié : les nouveaux jeux pointent vers les mêmes segments FLAC (presence/…),
avec leurs réglages d'origine (accord, volume, panoramique, nuances). Les trous entre les tessitures sont comblés en
élargissant les zones des bords (transposition de 6 demi-tons au plus, au lieu de 3). Le script est idempotent.
Usage : python3 tools/banques/merge-presence-choirs.py
"""
import json,pathlib
R=pathlib.Path(__file__).resolve().parents[2];P=R/'app/src/main/assets/www/samples/manifest.json'
m=json.loads(P.read_text())
LEVEL={'pr_choir_ah':14,'pr_choir_oo':15}
GF=pathlib.Path(__file__).with_name('presence-choir-gains.json');GAINS=json.loads(GF.read_text()) if GF.exists() else {}
def build(name,parts):
 """parts : [(jeu, préfixe, bas, haut)] : bas/haut = nouvelles limites des zones des bords (None = inchangé)"""
 regions=[]
 for src,prefix,low,high in parts:
  e=m[src];lo=min(r['lokey'] for r in e['regions']);hi=max(r['hikey'] for r in e['regions'])
  for r in e['regions']:
   c=dict(r);c['id']=prefix+r['id']
   if low is not None and r['lokey']==lo:c['lokey']=low
   if high is not None and r['hikey']==hi:c['hikey']=high
   regions.append(c)
 # niveaux égalisés sur la tessiture (mesurés note par note, doux et fort : presence-choir-gains.json)
 g=GAINS.get(name,{})
 for c in regions:
  ks=[g[str(k)] for k in range(c['lokey'],c['hikey']+1) if str(k) in g]
  if not ks:continue
  soft=sum(x[0] for x in ks)/len(ks);loud=sum(x[1] for x in ks)/len(ks)
  c['volume']=round(c['volume']+(soft if c['hivel']<=63 else loud if c['lovel']>=64 else (soft+loud)/2),2)
 # niveau d'ensemble : les ensembles vocaux Présence jouaient 14 à 17 dB sous le chœur et l'orchestre de Pupitre
 for c in regions:c['volume']=round(c['volume']+LEVEL[name],2)
 for i,c in enumerate(regions):c['id']='r'+str(i) # le lecteur attend des identifiants r<nombre>
 first=m[parts[0][0]];e={k:v for k,v in first.items() if k!='regions'}
 e['regions']=regions;e['keys']=sorted({r['root'] for r in regions})
 e['maxTranspose']=max(max(abs(r['lokey']-r['root']),abs(r['hikey']-r['root'])) for r in regions)
 e['bytes']=sum(m[s]['bytes'] for s,*_ in parts)
 e['assembly']='Independent solo recordings layered in player; not a choir recorded together. Merged from '+', '.join(s for s,*_ in parts)+' (same audio segments, edge zones widened).'
 ids=[r['id'] for r in regions];assert len(ids)==len(set(ids))
 keys=set();[keys.update(range(r['lokey'],r['hikey']+1)) for r in regions]
 assert keys==set(range(min(keys),max(keys)+1)),'tessiture trouée : '+name
 m[name]=e;return min(keys),max(keys),len(regions),e['maxTranspose']
# Ah : basses (racine 48) de 43 à 53, ténors (racines 60/65) de 54 à 68, altos (racine 60) 57-63, femmes (72/77) de 69 à 82
print('pr_choir_ah',build('pr_choir_ah',[('pr_choir_b_ah','b',43,53),('pr_choir_m_ah','m',54,None),('pr_choir_a_ah','a',None,None),('pr_choir_w_ah','w',None,82)]))
# Ou : hommes (60/65) de 54 à 68, femmes (72/77) de 69 à 82
print('pr_choir_oo',build('pr_choir_oo',[('pr_choir_m_oo','m',54,None),('pr_choir_w_oo','w',None,82)]))
P.write_text(json.dumps(m,ensure_ascii=False,separators=(',',':')))


