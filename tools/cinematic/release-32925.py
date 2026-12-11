"""3.29.25 : APK Cinematic avec nouvelle bibliothèque native, sans SDK ni NDK officiels.

Usage : python3 tools/cinematic/release-32925.py Pupitre-Cinematic-3.29.24-natif-test-arm64.apk

Reprend de l'APK de base les ressources, liboboe.so et libc++_shared.so octet pour octet. Depuis 3.29.38, le DEX de la base est remplacé par native-prebuilt/classes.dex (voir dex-32940.py).
Remplace libpupitre_audio.so par native-prebuilt/arm64-v8a/libpupitre_audio.so, construite depuis les sources de
app/src/main/cpp par tools/native-engine/build-reconstructed.sh (empreintes dans native-prebuilt/sources-sha256.json,
vérifiées ici). Les fichiers de app/src/main/assets remplacent ceux de la base ; les autres sont gardés. Alignement
4 octets (16 Kio pour les .so), signature v2 + v3 par tools/cinematic/apksign.py avec la clé de test Cinematic.
"""
from pathlib import Path
import json, hashlib, zipfile, struct, re, sys, subprocess, importlib.util
R = Path(__file__).resolve().parents[2]; BASE = Path(sys.argv[1]); O = R / 'build/cinematic'; O.mkdir(parents=True, exist_ok=True)
spec = importlib.util.spec_from_file_location('apksign', R / 'tools/cinematic/apksign.py'); apksign = importlib.util.module_from_spec(spec); spec.loader.exec_module(apksign)
VJS = (R / 'app/src/main/assets/www/js/version.js').read_text()
TARGET = re.search(r"APP_VERSION = '([^']+)'", VJS).group(1); CODE = int(re.search(r'APP_VERSION_CODE = (\d+)', VJS).group(1))
assert json.loads((R / 'package.json').read_text())['version'] == TARGET
expected = json.loads((R / 'native-prebuilt/sources-sha256.json').read_text())
actual = {str(p.relative_to(R)) for p in (R / 'app/src/main/cpp').rglob('*') if p.is_file()}
assert actual == set(expected), 'Liste des sources natives différente des empreintes'
for name, digest in expected.items():
    assert hashlib.sha256((R / name).read_bytes()).hexdigest() == digest, 'Source native modifiée depuis la construction : ' + name
# fonction de mise à jour du manifeste binaire, reprise telle quelle de release-328x.py
src328 = (R / 'tools/cinematic/release-328x.py').read_text()
ns = {'re': re, 'struct': struct, 'TARGET': TARGET, 'CODE': CODE}
exec(src328[src328.index('def manifest_version'):src328.index("assets=R/'app/src/main/assets'")], ns)
manifest_version = ns['manifest_version']
assets = R / 'app/src/main/assets'; STORED = {'.ogg', '.wav', '.woff2', '.pseg', '.flac'}
tree = {('assets/' + p.relative_to(assets).as_posix()): p for p in sorted(assets.rglob('*')) if p.is_file() and not any(part.startswith('.') for part in p.relative_to(assets).parts)}
NEWLIB = (R / 'native-prebuilt/arm64-v8a/libpupitre_audio.so').read_bytes()
# DEX de la base corrigé (3.29.38 : deux méthodes ; 3.29.40 : MIDI regroupé) : tools/cinematic/dex-32940.py, reproductible depuis l'APK de base
BASEDEX = 'fc29c3d56d48b48c6a35363f5a610ba228e627bca903ec82212ad170474d4941'
NEWDEX = (R / 'native-prebuilt/classes.dex').read_bytes()
NEWDEX_SHA256 = '985d40a1ffde8738530fa2ae01e245c74e285e93af5bfcefe7581682c8c9efa8'
assert hashlib.sha256(NEWDEX).hexdigest() == NEWDEX_SHA256, 'native-prebuilt/classes.dex différent de celui produit par dex-32940.py'


def add(dst, name, body, stored):
    info = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0)); info.compress_type = zipfile.ZIP_STORED if stored else zipfile.ZIP_DEFLATED; info.external_attr = 0o644 << 16
    if stored:
        align = 16384 if name.endswith('.so') else 4; start = dst.fp.tell() + 30 + len(name.encode()); info.extra = b'\0' * ((-start) % align)
    dst.writestr(info, body)


kept = {}; fromBase = 0
with zipfile.ZipFile(BASE) as src, zipfile.ZipFile(O / 'unsigned.apk', 'w') as dst:
    for i in src.infolist():
        n = i.filename
        if n.startswith('META-INF/') or n.endswith('/') or n in tree: continue
        body = src.read(n)
        if n == 'AndroidManifest.xml': body = manifest_version(body)
        if n == 'lib/arm64-v8a/libpupitre_audio.so': body = NEWLIB
        elif n == 'classes.dex': assert hashlib.sha256(body).hexdigest() == BASEDEX, 'DEX de base inattendu'; body = NEWDEX
        elif n == 'resources.arsc' or n.startswith('lib/'): kept[n] = hashlib.sha256(body).hexdigest()
        if n.startswith('assets/'): fromBase += 1
        add(dst, n, body, i.compress_type == zipfile.ZIP_STORED)
    for n, p in tree.items(): add(dst, n, p.read_bytes(), p.suffix in STORED)
for lib in ('liboboe.so', 'libc++_shared.so'):
    assert kept['lib/arm64-v8a/' + lib] == hashlib.sha256((R / 'native-prebuilt/arm64-v8a' / lib).read_bytes()).hexdigest(), 'Bibliothèque différente des précompilés : ' + lib
final = O / f'Pupitre-Cinematic-{TARGET}-natif-test-arm64.apk'
cert = apksign.sign(O / 'unsigned.apk', final, R / 'tools/cinematic/test-signing.keystore')
ver = subprocess.run(['apksigtool', 'verify', str(final)], capture_output=True, text=True)
assert ver.returncode == 0, ver.stdout + ver.stderr
with zipfile.ZipFile(BASE) as old, zipfile.ZipFile(final) as new:
    assert new.testzip() is None
    for i in new.infolist():
        if i.compress_type == zipfile.ZIP_STORED:
            new.fp.seek(i.header_offset + 26); nl, xl = struct.unpack('<HH', new.fp.read(4)); off = i.header_offset + 30 + nl + xl
            assert off % (16384 if i.filename.endswith('.so') else 4) == 0, 'Entrée mal alignée : ' + i.filename
    for n, p in tree.items(): assert new.read(n) == p.read_bytes(), n
    for n, d in kept.items(): assert hashlib.sha256(new.read(n)).hexdigest() == d, n
    assert new.read('lib/arm64-v8a/libpupitre_audio.so') == NEWLIB
    assert new.read('classes.dex') == NEWDEX
    changedSounds = sum(1 for n in tree if n.startswith('assets/www/samples/') and n in old.namelist() and old.getinfo(n).CRC != new.getinfo(n).CRC)
report = {'version': TARGET, 'versionCode': CODE, 'baseSHA256': hashlib.sha256(BASE.read_bytes()).hexdigest(), 'apkSHA256': hashlib.sha256(final.read_bytes()).hexdigest(),
          'certificateSHA256': cert, 'signature': 'v2+v3 (tools/cinematic/apksign.py), apksigtool verify OK',
          'nativeLibrarySHA256': hashlib.sha256(NEWLIB).hexdigest(), 'dexSHA256': NEWDEX_SHA256, 'baseDexSHA256': BASEDEX, 'keptFromBase': kept, 'assetsFromBase': fromBase, 'assetsFromSources': len(tree), 'soundFilesChanged': changedSounds, 'apkBytes': final.stat().st_size}
(O / 'verification.json').write_text(json.dumps(report, indent=2)); print(json.dumps({k: report[k] for k in ('version', 'versionCode', 'certificateSHA256', 'soundFilesChanged', 'apkBytes')})); print(final)


