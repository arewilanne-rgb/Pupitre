"""3.29.40 : DEX de l'APK de base corrigé sans SDK Android (3.29.38 : deux méthodes ; 3.29.40 : MIDI regroupé).

Usage : python3 tools/cinematic/dex-32940.py <APK de base 3.29.25> [sortie.dex]

Le DEX de la base (D8 8.10.9, paquet fr.pupitre.atelier.cinematic) n'est pas reconstruit depuis les sources Java :
un autre compilateur donnerait un code différent partout. Il est désassemblé (baksmali), deux méthodes seulement
sont remplacées, puis il est réassemblé (smali 2.5.2, paquet Ubuntu libsmali-java, sortie déterministe) :

- BankFolderScanner.related : Android/data et Android/obb refusés quelle que soit la casse
  (source : tools/apk-sans-gradle/src/.../BankFolderScanner.java, ligne 157) ;
- MainActivity.jsString : JSONObject.quote + U+2028/U+2029, chaîne vide pour null (avant : un retour à la ligne
  dans un nom de périphérique MIDI cassait le JavaScript envoyé à la page).

- MainActivity : messages MIDI regroupés en une tâche d'interface (queueMidi, flushMidi, MainActivity$MidiFlush).

Le résultat attendu est native-prebuilt/classes.dex (empreinte vérifiée par release-32925.py).
"""
from pathlib import Path
import hashlib, shutil, subprocess, sys, tempfile, zipfile

R = Path(__file__).resolve().parents[2]
BASE_DEX_SHA256 = 'fc29c3d56d48b48c6a35363f5a610ba228e627bca903ec82212ad170474d4941'
PATCH = R / 'tools/cinematic/dex'


def build(base_apk, out):
    body = zipfile.ZipFile(base_apk).read('classes.dex')
    assert hashlib.sha256(body).hexdigest() == BASE_DEX_SHA256, 'DEX de base inattendu (APK 3.29.25 requis)'
    with tempfile.TemporaryDirectory() as t:
        t = Path(t); (t / 'base.dex').write_bytes(body)
        subprocess.run(['baksmali', 'd', str(t / 'base.dex'), '-o', str(t / 'smali')], check=True, capture_output=True)
        # BankFolderScanner.related : le bloc qui teste base + "/Android/data/" et base + "/Android/obb/"
        p = t / 'smali/fr/pupitre/atelier/BankFolderScanner.smali'; s = p.read_text()
        head = ('    if-eqz v0, :cond_44\n\n    invoke-virtual {p1}, Ljava/io/File;->getPath()Ljava/lang/String;\n\n'
                '    move-result-object v0\n\n    new-instance v1, Ljava/lang/StringBuilder;')
        assert s.count(head) == 1, 'related : bloc introuvable'
        a = s.index(head) + len('    if-eqz v0, :cond_44\n\n'); b = s.index('    move v3, v2\n\n    goto :goto_44', a)
        old = s[a:b]; assert '"/Android/data/"' in old and '"/Android/obb/"' in old and old.count('getPath') == 2
        p.write_text(s[:a] + (PATCH / 'related-32938.smali').read_text() + s[b:])
        # MainActivity.jsString : méthode entière
        p = t / 'smali/fr/pupitre/atelier/MainActivity.smali'; s = p.read_text()
        a = s.index('.method static jsString(Ljava/lang/String;)Ljava/lang/String;'); b = s.index('.end method', a) + len('.end method')
        p.write_text(s[:a] + (PATCH / 'jsString-32938.smali').read_text().rstrip('\n') + s[b:])
        # 3.29.40 : messages MIDI regroupés (MainActivity.queueMidi, MainActivity$MidiFlush) au lieu d'une tâche par paquet
        p = t / 'smali/fr/pupitre/atelier/MainActivity.smali'
        p.write_text(p.read_text() + (PATCH / 'midi-queue-32940.smali').read_text())
        (t / 'smali/fr/pupitre/atelier/MainActivity$MidiFlush.smali').write_text((PATCH / 'MainActivity$MidiFlush.smali').read_text())
        p = t / 'smali/fr/pupitre/atelier/MainActivity$9$1.smali'; s = p.read_text()
        call = 'invoke-virtual {p1, p2}, Lfr/pupitre/atelier/MainActivity;->sendToWeb(Ljava/lang/String;)V'
        assert s.count(call) == 1, 'onSend MIDI : appel introuvable'
        p.write_text(s.replace(call, 'invoke-virtual {p1, p2}, Lfr/pupitre/atelier/MainActivity;->queueMidi(Ljava/lang/String;)V'))
        # fichiers passés un par un, triés, sur un seul fil : sinon l'ordre du disque change le DEX produit
        files = sorted(str(f) for f in (t / 'smali').rglob('*.smali'))
        subprocess.run(['smali', 'a', '-j', '1', '-a', '24', *files, '-o', str(t / 'new.dex')], check=True, capture_output=True)
        shutil.copyfile(t / 'new.dex', out)
    return hashlib.sha256(Path(out).read_bytes()).hexdigest()


if __name__ == '__main__':
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else R / 'build/cinematic/classes.dex'
    out.parent.mkdir(parents=True, exist_ok=True)
    print(build(Path(sys.argv[1]), out), out)


