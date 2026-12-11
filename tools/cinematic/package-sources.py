"""Sources de reprise < 30 Mo, sans conversion des ressources de l'application.

Usage: python3 tools/cinematic/package-sources.py [sortie.zip] [--input-archive origine.zip]
Ne modifie ni les sources, ni les rapports présents dans le dossier de travail.
"""
from pathlib import Path
import argparse
import hashlib
import json
import zipfile

ROOT = Path(__file__).resolve().parents[2]
LIMIT = 30_000_000
DOCS = {'CLAUDE.md', 'REPRISE-IA.md', 'README-3.19.1.md',
        'CORRECTIF-NATIFS-3.15.1.md', 'IMPORT-DECENT-SAMPLER.md',
        'CORDES-LEGATO.md', 'CHOEURS-LEGATO.md'}
REPORTS = {'tests-3.19.1-summary.json', 'integration-3.19.1.md',
           'delivery-3.19.1-verification.json', 'ambiance-3.19.1-final.json',
           'ambiance-variants-3.19.1.json', 'track-copy-3.19.1.json',
           'legato-3.17.5.json', 'v316-browser.json',
           'reprise-319-unit-final.log', 'ambiance-319-models.json',
           'ambiance-319-levels-final.json', 'ambiance-319-nappe-isolated.json',
           'licences-3.11.0.json', 'licences-3.12.0.json', 'licences-3.13.0.json',
           'ecoutes-3.19.1-conversion.log', 'asset-integrity-3.19.1.json',
           'ambiance-319-cost.json', 'ambiance-319-cost-isolated.json', 'ambiance-319-cost-original.json'}
SKIP_DIRS = {'build', '.git', 'node_modules', '.gradle', '__pycache__',
             'source-cache', 'source-cache-strings'}


def reason(rel):
    parts = rel.parts
    if any(s in SKIP_DIRS for s in parts):
        return 'Fichier généré, cache ou dépendance externe'
    if parts[0] == 'reports' and (len(parts) != 2 or rel.name not in REPORTS):
        return 'Rapport historique/intermédiaire ou média de test ; synthèse courante incluse'
    if parts[0] in {'Vocal-Banks', 'String-Banks', 'Cinematic-Banks', 'Cinematic-Banks-FLAC'}:
        if rel.suffix.lower() not in {'.json', '.txt', '.md'}:
            return 'Banque audio optionnelle à installer séparément'
    if rel.suffix == '.diff':
        return 'Différence historique ; sources finales incluses'
    if len(parts) == 1 and rel.suffix == '.md' and rel.name not in DOCS:
        return 'Documentation historique ; lire REPRISE-IA.md pour la version courante'
    if parts[:2] == ('tools', 'cinematic') and rel.name.startswith(('report', 'package')) and rel.name != 'package-sources.py':
        return 'Ancien outil de rapport ou de conditionnement'
    if parts[0] == 'tests' and rel.suffix.lower() in {'.wav', '.flac', '.f32', '.zip'}:
        return 'Média de test externe ou reproductible ; code et licences conservés'
    return None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', nargs='?', default=str(ROOT / 'build/Pupitre-3.19.1-Reprise-IA.zip'))
    parser.add_argument('--input-archive', type=Path)
    args = parser.parse_args()
    target = Path(args.output).resolve()
    target.parent.mkdir(parents=True, exist_ok=True)
    files, omitted = [], []
    for p in sorted(ROOT.rglob('*')):
        if not p.is_file() or p.resolve() == target:
            continue
        rel = p.relative_to(ROOT)
        why = reason(rel)
        if why:
            if not any(s in SKIP_DIRS for s in rel.parts):
                omitted.append({'path': rel.as_posix(), 'reason': why})
        else:
            files.append(p)
    notes = {'version': '3.19.1', 'limitBytes': LIMIT,
             'runtimeAudioConversion': False, 'previousOmissions': 'FICHIERS-EXCLUS.json',
             'omittedFiles': omitted}
    if args.input_archive:
        notes['inputArchiveSHA256'] = hashlib.sha256(args.input_archive.read_bytes()).hexdigest()
    staged = target.with_suffix('.staged.zip')
    with zipfile.ZipFile(staged, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for p in files:
            z.write(p, p.relative_to(ROOT).as_posix())
        z.writestr('FICHIERS-EXCLUS-3.19.1.json', json.dumps(notes, ensure_ascii=False, indent=1))
    if staged.stat().st_size >= LIMIT:
        size = staged.stat().st_size
        staged.unlink()
        raise SystemExit(f'Archive trop grande : {size} octets (limite stricte {LIMIT}).')
    with zipfile.ZipFile(staged) as z:
        assert z.testzip() is None
        for p in files:
            assert z.read(p.relative_to(ROOT).as_posix()) == p.read_bytes(), str(p)
    staged.replace(target)
    print(json.dumps({'file': str(target), 'bytes': target.stat().st_size,
                      'files': len(files) + 1, 'crcAndSourceBytesVerified': True,
                      'sha256': hashlib.sha256(target.read_bytes()).hexdigest()}, indent=2))


if __name__ == '__main__':
    main()


