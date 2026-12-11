"""Assemble a small lossless VocalSet pack from vocalset-source.py output."""
from pathlib import Path
import copy,json,io,wave,hashlib,zipfile,concurrent.futures,numpy as np
ROOT=Path(__file__).resolve().parents[2];C=ROOT/'source-cache-vocalset';rows=json.loads((ROOT/'build/vocal-extracted/index.json').read_text());OUT=ROOT/'Vocal-Banks';OUT.mkdir(exist_ok=True)
CREDIT='VocalSet: A Singing Voice Dataset — Julia Wilkins, Prem Seetharaman, Alison Wahl, Bryan Pardo (2018). https://doi.org/10.5281/zenodo.1193957 — CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ . Adaptation Pupitre : extraits PCM contigus, cartographie, accordage fixe à la lecture et assemblage de voix solistes. Aucun soutien des auteurs n’est revendiqué.'
manifest={};instruments=[];assets={}
def use(row):
 data=(ROOT/row['wav']).read_bytes();sha=hashlib.sha256(data).hexdigest()
 if sha not in assets:assets[sha]=dict(data=data,r=dict(id='r'+str(len(assets)),file='pk_cin_vocals/r'+str(len(assets))+'.wav'))
 r=copy.deepcopy(row['region']);r.update(id='r0',file=assets[sha]['r']['file'],sourceSHA256=sha,_asset=sha);return r

def entry(id,name,lo,hi,role,recorded=False):
 I=dict(id=id,sample=id,nom=name,court='Vx.',fam='voix',cinematic='Choir',comfort=[lo,hi],range=[lo,hi],preset='choir',gm=52,weight=3,pan=0,nouveau=True,arts=['rleg','detach'] if recorded else [],source='VocalSet / Wilkins, Seetharaman, Wahl, Pardo (2018)',license='CC-BY-4.0',attribution=CREDIT,role=role,recordedLegato=recorded)
 e=dict(keys=[],regions=[],mapped=True,defaultArt='sus',format='pupflac1',maxTranspose=3,decay=False,source=I['source'],license=I['license'],attribution=CREDIT,profile=dict(kind='choir',att=.008,rel=.1,lvl=.4))
 if recorded:e.update(recordedLegato=True,legatoTranspose=2,legatoDescription='Extraits réels de gammes chantées ; secondes uniquement, couverture partielle. Première note ou intervalle absent : tenue ordinaire, sans synthèse de transition.')
 instruments.append(I);manifest[id]=e;return e

def add(e,r):r['id']='r'+str(len(e['regions']));e['regions'].append(r);return r

def section(id,name,singers,vowel,lo,hi):
 e=entry(id,name,lo,hi,'Ensemble assemblé de '+str(len(singers))+' voix solistes '+('féminines' if singers[0][0]=='f' else 'masculines')+' ; voyelle '+('Ah' if vowel=='a' else 'Ou')+'. Prises finies sans boucle, tessiture limitée, transposition maximale de 3 demi-tons. Attribution requise.')
 for note in range(lo,hi+1):
  layer=[]
  for singer in singers:
   roots=sorted({x['key'][3] for x in rows['longs'] if x['key'][0]==singer and x['key'][1]==vowel and abs(x['key'][3]-note)<=3},key=lambda n:abs(note-n))
   if not roots:continue
   def choose(order):return sorted([x for x in rows['longs'] if x['key'][0]==singer and x['key'][1]==vowel and x['key'][3]==roots[0]],key=lambda x:(order.index(x['key'][2]),-x['region']['frames']))[0]
   a=choose(['soft','straight','strong']);b=choose(['strong','straight','soft']);selected=[(a,0,127)] if a['wav']==b['wav'] else [(a,0,63),(b,64,127)]
   for row,low,high in selected:
    r=use(row);r.update(lokey=note,hikey=note,lovel=low,hivel=high,pan=(singers.index(singer)-(len(singers)-1)/2)*.3,volume=-10);layer.append(r)
  if len({x['singer'] for x in layer})<2:raise RuntimeError('Insufficient independent voices '+id+' '+str(note))
  for r in layer:add(e,r)
 e['keys']=sorted({r['root'] for r in e['regions']});e['assembly']='Independent solo recordings layered in player; not a choir recorded together.'
section('pk_cin_choir_w_ah','Ensemble féminin Ah · aigu',['f1','f2'],'a',69,80)
section('pk_cin_choir_w_oo','Ensemble féminin Ou · aigu',['f1','f2'],'u',69,80)
section('pk_cin_choir_m_ah','Ensemble masculin Ah · ténors',['m1','m2','m3'],'a',57,68)
section('pk_cin_choir_m_oo','Ensemble masculin Ou · ténors',['m1','m2','m3'],'u',57,68)
section('pk_cin_choir_b_ah','Ensemble masculin Ah · grave',['m1','m2','m3'],'a',45,51)
section('pk_cin_choir_a_ah','Ensemble féminin Ah · médium',['f2','f3'],'a',57,63)
for singer,id,name,lo,hi in [('f1','pk_cin_legato_voice_f','Solo féminin · legato vocal enregistré',60,79),('m1','pk_cin_legato_voice_m','Solo masculin · legato vocal enregistré',48,67)]:
 e=entry(id,name,lo,hi,'Secondes réellement chantées, extraites de gammes ; notes liées, par piste. Couverture partielle, prises finies. Les autres intervalles gardent une attaque ordinaire. Aucun legato de cordes.',True);bases={}
 for note in range(lo,hi+1):
  for soft in [True,False]:
   order=['soft','straight','strong'] if soft else ['strong','straight','soft'];longs=sorted([x for x in rows['longs'] if x['key'][0]==singer and x['key'][1]=='a' and abs(x['key'][3]-note)<=3],key=lambda x:(abs(x['key'][3]-note),order.index(x['key'][2]),-x['region']['frames']))
   candidates=longs or sorted([x for x in rows['scaleNotes'] if x['key'][0]==singer and x['key'][1]==soft and abs(x['key'][2]-note)<=1],key=lambda x:(abs(x['key'][2]-note),-x['region']['frames']))
   if not candidates:candidates=sorted([x for x in rows['scaleNotes'] if x['key'][0]==singer and abs(x['key'][2]-note)<=1],key=lambda x:(abs(x['key'][2]-note),-x['region']['frames']))
   if not candidates:raise RuntimeError('Missing starting note '+id+' '+str(note))
   r=use(candidates[0]);r.update(lokey=note,hikey=note,lovel=0 if soft else 64,hivel=63 if soft else 127,volume=-4,pan=0);bases[(soft,note)]=add(e,r)
 grouped={}
 for row in rows['solos']:
  if row['key'][0]!=singer:continue
  _,soft,frm,to=row['key'];r=use(row);r.update(lokey=max(lo,to-2),hikey=min(hi,to+2),lovel=0 if soft else 64,hivel=63 if soft else 127,volume=-4,pan=0);tail=bases.get((soft,to))
  if tail and tail['frames']/tail['sampleRate']>1.2:
   def samples(key):
    with wave.open(io.BytesIO(assets[key]['data'])) as w:return np.frombuffer(w.readframes(w.getnframes()),'<i2').astype(float)
   a=samples(r['_asset']);b=samples(tail['_asset']);sr=r['sampleRate'];x=a[-round(.1*sr):];y=b[round(.15*sr):round(.25*sr)];ratio=float(np.sqrt(np.mean(x*x))/max(1,np.sqrt(np.mean(y*y))))
   if .5<=ratio<=2:r.update(tailId=tail['id'],tailGain=round(ratio,6))
  grouped.setdefault((soft,frm,to),[]).append(r)
 for (soft,frm,to),rs in grouped.items():
  for i,r in enumerate(rs):r.update(rrGroup=f'leg_{int(soft)}_{frm}_{to}',rrLength=len(rs),seq=i+1);add(e,r)
 e['keys']=sorted({r['root'] for r in e['regions']});e['recordedPairs']=[dict(fromNote=f,toNote=t,soft=s,takes=len(rs)) for (s,f,t),rs in grouped.items()]
s=(ROOT/'tools/cinematic/segment-banks.py').read_text().split('reports=[]')[0];env={'__file__':str(ROOT/'tools/cinematic/segment-banks.py')};exec(compile(s,'encoder','exec'),env);keys=list(assets)
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:encoded=list(pool.map(env['convert'],[(assets[k]['r'],assets[k]['data']) for k in keys]))
converted={k:dict(file=r['file'].replace('.wav','.pseg'),data=data,sha256=hashlib.sha256(data).hexdigest(),conversion=c) for k,(r,data,c) in zip(keys,encoded)}
for e in manifest.values():
 e['bytes']=sum(len(converted[k]['data']) for k in {r['_asset'] for r in e['regions']})
 for r in e['regions']:
  c=converted[r.pop('_asset')];r.update(file=c['file'],sha256=c['sha256'],pcmSHA256=c['conversion']['pcmSHA256'],storageFormat='FLAC segmented')
meta=dict(format='pupitre-pack',version=1,minimumEngine='3.12.0',id='pk_cin_vocals',nom='CINEMATIC · Ensembles et legato vocal',description='Ensembles assemblés de prises solistes et transitions chantées de secondes réellement enregistrées. CC BY 4.0 avec attribution. Aucun legato de cordes ; couverture limitée.',instruments=instruments,manifest=manifest,attribution=CREDIT,notices=[dict(name='Attribution VocalSet',text=CREDIT)])
file=OUT/'Pupitre-Cinematic-Choeurs-Legato-Vocal-FLAC.zip'
with zipfile.ZipFile(file,'w',zipfile.ZIP_STORED) as z:
 z.writestr('pupitre-pack.json',json.dumps(meta,ensure_ascii=False));z.writestr('ATTRIBUTION.txt',CREDIT+'\nConserver ces crédits avec les œuvres partagées utilisant ces enregistrements.\n');z.writestr('LICENSE.txt','Creative Commons Attribution 4.0 International\nhttps://creativecommons.org/licenses/by/4.0/legalcode\n'+CREDIT);z.writestr('SOURCES.json',json.dumps(dict(record='https://zenodo.org/records/1193957',metadata=json.loads((C/'record.json').read_text())['metadata'],files=json.loads((C/'selected.json').read_text()),changes='Contiguous PCM excerpts; static playback tuning, layered solo performances; recorded sung intervals are extracted from continuous scales.'),indent=2));z.writestr('EXTRACTION.json',(ROOT/'reports/vocal-extraction-proof.json').read_text());z.writestr('CONVERSION.json',json.dumps(dict(codec='FLAC level8, STREAMINFO only',normalization=False,dither=False,resampling=False,files=[c['conversion'] for c in converted.values()]),indent=2))
 for c in converted.values():z.writestr('samples/'+c['file'],c['data'])
(ROOT/'reports/vocal-bank-inventory.json').write_text(json.dumps(dict(bank=file.name,bytes=file.stat().st_size,uniqueAudioFiles=len(converted),instruments=instruments,manifest=manifest),ensure_ascii=False,indent=2));print(file.name,file.stat().st_size,'bytes',len(converted),'unique files',len(instruments),'patches')


