import zipfile,io,json,hashlib
from pathlib import Path
root=Path(__file__).resolve().parent
names={'bassdrum':'Grosse-caisse','flute':'Flute','violins':'Violons','cellos':'Violoncelles','horn':'Cor','piano':'Piano-Kawai'}
report=[]
with zipfile.ZipFile('bank-source/Pupitre-3.10.1-Cinematic-projet.zip') as src:
 for key,label in names.items():
  n='Pupitre-Cinematic/Cinematic-Banks/'+key+'.pupitre.zip'
  original=src.read(n)
  dest=root/('Pupitre-Cinematic-'+label+'.zip')
  with zipfile.ZipFile(io.BytesIO(original)) as old,zipfile.ZipFile(dest,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as new:
   for e in old.infolist():new.writestr(e.filename,old.read(e),compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
  with zipfile.ZipFile(io.BytesIO(original)) as old,zipfile.ZipFile(dest) as new:
   assert new.testzip() is None
   assert old.namelist()==new.namelist()
   for e in new.infolist():assert old.read(e.filename)==new.read(e.filename)
   meta=json.loads(new.read('pupitre-pack.json'))
   for e in meta['manifest'].values():
    for r in e['regions']:assert hashlib.sha256(new.read('samples/'+r['file'])).hexdigest()==r['sha256']
   total=sum(e.file_size for e in new.infolist());assert total<400*1048576 and dest.stat().st_size<400*1048576
  row={'file':dest.name,'bank':key,'id':meta['id'],'beforeBytes':len(original),'afterBytes':dest.stat().st_size,'unpackedBytes':total,'regions':sum(len(e['regions']) for e in meta['manifest'].values()),'audioBytesIdentical':True,'sameInstrumentIds':True,'sha256':hashlib.sha256(dest.read_bytes()).hexdigest()};report.append(row);print(json.dumps(row),flush=True)
 # Minimal unchanged app for browser installer validation.
 for e in src.infolist():
  if e.filename.startswith('Pupitre-Cinematic/app/src/main/assets/www/'):
   src.extract(e,'app-check')
(root/'verification.json').write_text(json.dumps(report,indent=2))
(root/'INSTALLATION.txt').write_text('Pupitre Cinematic 3.10.1 — Banques séparées, compression ZIP sans perte\n\nTélécharger seulement les instruments souhaités. Dans Pupitre : Réglages > Banques de sons > Choisir un fichier .zip. Sélectionner directement chaque ZIP fourni, un par un, sans le décompresser.\n\nCes ZIP sont des banques importables ; le ZIP global du projet (environ 437 Mo) contient les sources et ne doit pas être importé comme une banque.\n\nLes WAV, nuances et prises alternées sont strictement identiques aux banques originales : aucune modification audio, aucune baisse de résolution. Le volume de téléchargement et de l’archive diminue ; l’espace occupé après installation et la mémoire des sons décodés ne diminuent pas. Les identifiants existants sont conservés. Une banque déjà installée est mise à jour et peut demander le redémarrage de l’application.\n\nLa décompression ZIP nécessite une WebView prenant en charge deflate-raw, comme celle utilisée lors de la vérification dans Chromium.\n')


