"""Small recorded-string study: original-resolution phrases, no fabricated intervals.
Run after string-source-fetch.py. Numpy + ffmpeg; no audio normalization/resampling.
"""
from pathlib import Path
import json,wave,hashlib,zipfile,copy,numpy as np
ROOT=Path(__file__).resolve().parents[2];C=ROOT/'source-cache-strings';OUT=ROOT/'String-Banks';OUT.mkdir(exist_ok=True)
CREDIT='Violin carnatic phrase Am — violinsimma, https://freesound.org/s/429671/ — CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/ ; cello-phrase — xserra (Xavier Serra), https://freesound.org/s/242160/ — CC BY 3.0 https://creativecommons.org/licenses/by/3.0/ (licence dans FSD50K ; page actuelle CC BY 4.0). Distribution FSD50K : Fonseca, Favory, Pons, Font, Serra (2022), https://doi.org/10.5281/zenodo.4060432 — CC BY 4.0. Adaptation Pupitre : zones temporelles contiguës, cartographie MIDI, accordage statique à la lecture. Aucun soutien des auteurs revendiqué.'
manifest={};instruments=[];assets=[];proof=[]
configs=[dict(source='429671',id='pk_cin_legato_violin',name='Violon solo · transitions enregistrées',targets=['vln1','vln2','pk_cin_violins'],lo=67,hi=78,notes=[(69,.08,.68),(71,.83,1.76),(74,2.52,2.85),(76,3.04,4.45)],pairs=[(69,71,.775,.83,1.76),(74,76,2.99,3.04,4.45)],license='CC0-1.0',author='violinsimma'),dict(source='242160',id='pk_cin_legato_cello',name='Violoncelle solo aigu · transitions enregistrées',targets=['vc','pk_cin_cellos','pk_cin_cello_solo'],lo=62,hi=71,notes=[(64,6.04,8.02),(65,.17,.55),(67,.73,1.05),(68,3.72,4.48),(69,1.86,2.82)],pairs=[(65,67,.655,.73,1.05),(67,65,1.155,1.23,1.59),(69,68,3.59,3.72,4.48),(65,64,5.91,6.04,8.02)],license='CC-BY-3.0',author='xserra / Xavier Serra')]
encoder={ '__file__':str(ROOT/'tools/cinematic/segment-banks.py')};exec(compile((ROOT/'tools/cinematic/segment-banks.py').read_text().split('reports=[]')[0],'encoder','exec'),encoder)
for cfg in configs:
 source=C/(cfg['source']+'.wav');data=source.read_bytes()
 with wave.open(str(source)) as w:
  assert w.getnchannels()==1 and w.getsampwidth()==2 and w.getframerate()==44100;sr=w.getframerate();pcm=np.frombuffer(w.readframes(w.getnframes()),'<i2');frames=len(pcm)
 assert np.max(np.abs(pcm.astype(float)))<32767
 r,data,conversion=encoder['convert']((dict(id='r0',file=cfg['id']+'/r0.wav'),data));filename=r['file'].replace('.wav','.pseg');sha=hashlib.sha256(data).hexdigest();assets.append((filename,data));regions=[];track=json.loads((C/(cfg['source']+'-pitch.json')).read_text())
 def zone(root,start,end,**extra):
  vals=[n for t,n,q,rms in track if start+.04<t<end-.04 and n is not None and abs(n-root)<.48 and q>.92]
  assert len(vals)>10,(root,start,end);error=float(np.median(vals))-root
  out=dict(id='r'+str(len(regions)),file=filename,sha256=sha,pcmSHA256=conversion['pcmSHA256'],root=root,lokey=max(cfg['lo'],root-2),hikey=min(cfg['hi'],root+2),lovel=0,hivel=127,art='sus',seq=1,sampleRate=sr,bitDepth=16,channels=1,frames=frames,offset=round(start*sr),end=round(end*sr),attack=.008,release=.08,hold=0,decay=0,delay=0,sustain=1,tune=round(-error*100,3),volume=-8,pan=0,loopMode='no_loop',loopStart=0,loopEnd=0,storageFormat='FLAC segmented',**extra);regions.append(out);return out
 for note in range(cfg['lo'],cfg['hi']+1):
  root,start,end=min(cfg['notes'],key=lambda x:abs(x[0]-note));assert abs(root-note)<=2;z=zone(root,start,end);z.update(lokey=note,hikey=note)
 pairs=[]
 for frm,to,boundary,start,end in cfg['pairs']:
  # Preserve 35 ms of real source context; never synthesize the pitch movement.
  z=zone(to,boundary-.035,end,fromNote=frm,recordedInterval=True,transitionSeconds=.035);z['art']='rleg';pairs.append(dict(fromNote=frm,toNote=to,takes=1,dynamic='prise unique'))
 e=dict(keys=sorted({r['root'] for r in regions}),regions=regions,mapped=True,defaultArt='sus',recordedLegato=True,legatoTranspose=2,maxTranspose=2,format='pupflac1',bytes=len(data),source='Freesound / '+cfg['author']+' ; copie PCM FSD50K',license=cfg['license'],attribution=CREDIT,profile=dict(kind='strings',att=.008,rel=.08,lvl=.4),recordedPairs=pairs,legatoDescription='Cordes : transitions réellement jouées, extraites de phrases acoustiques. Couverture partielle, une seule nuance enregistrée, aucune boucle ni transition synthétique. Prises courtes ; intervalles absents : attaque ordinaire. Les notes voisines sont transposées de 2 demi-tons au maximum.')
 manifest[cfg['id']]=e;instruments.append(dict(id=cfg['id'],sample=cfg['id'],nom=cfg['name'],court='Lr.',fam='cordes',cinematic='Orchestral Strings',comfort=[cfg['lo']+2,cfg['hi']-2],range=[cfg['lo'],cfg['hi']],preset='strings',gm=40 if 'violin' in cfg['id'] else 42,weight=2,pan=0,nouveau=True,arts=['rleg','detach'],recordedLegato=True,extensionTargets=cfg['targets'],source=e['source'],license=cfg['license'],attribution=CREDIT,role='Tessiture MIDI '+str(cfg['lo'])+'–'+str(cfg['hi'])+' ; notes finies de 0,3 à 2 s environ. Étude de legato solo enregistré, pas une section orchestrale complète. Une seule prise par intervalle ; nuances contrôlées par gain, sans couches de vélocité. '+str(len(pairs))+' intervalles natifs. Les sons existants sont conservés.'))
 proof.append(dict(source=cfg['source'],originalWavSHA256=hashlib.sha256(source.read_bytes()).hexdigest(),pcmSHA256=hashlib.sha256(pcm.astype('<i2').tobytes()).hexdigest(),frames=frames,sampleRate=sr,bitDepth=16,channels=1,peak=float(max(abs(pcm.astype(float)))/32768),rms=float(np.sqrt(np.mean((pcm.astype(float)/32768)**2))),conversion=conversion,noteZones=cfg['notes'],pairs=cfg['pairs'],changes='No destructive edits: original PCM encoded losslessly once; offset/end and tuning are playback parameters. Original recording format matches published source specifications; exact equality with Freesound original not independently verified.'))
meta=dict(format='pupitre-pack',version=1,minimumEngine='3.13.0',id='pk_cin_string_legato',nom='CINEMATIC · Cordes legato · étude',description='Deux solos et six intervalles natifs réellement joués ; extension optionnelle des cordes existantes. Couverture limitée, pas de legato enregistré pour altos ou contrebasses.',instruments=instruments,manifest=manifest,attribution=CREDIT,notices=[dict(name='Sources et licences',text=CREDIT),dict(name='Limites',text='Deux enregistrements acoustiques courts, résolution source 44,1 kHz / 16 bits mono. Pas une banque de legato exhaustive ; aucune transition inventée, aucun nouvel ensemble, alto ou contrebasse.')])
file=OUT/'Pupitre-Cordes-Legato-Enregistre-FLAC.zip'
with zipfile.ZipFile(file,'w',zipfile.ZIP_DEFLATED) as z:
 z.writestr('pupitre-pack.json',json.dumps(meta,ensure_ascii=False));z.writestr('ATTRIBUTION.txt',CREDIT);z.writestr('SOURCES-ET-QUALITE.json',json.dumps(proof,indent=2));
 for name,data in assets:z.writestr('samples/'+name,data)
(ROOT/'reports/string-bank-inventory.json').write_text(json.dumps(dict(bank=file.name,bytes=file.stat().st_size,uniqueAudioFiles=len(assets),instruments=instruments,manifest=manifest,proof=proof),ensure_ascii=False,indent=2));print(file.name,file.stat().st_size,'bytes',len(assets),'original PCM files',sum(len(x['pairs']) for x in configs),'native recorded pairs')


