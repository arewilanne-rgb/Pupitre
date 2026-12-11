from pathlib import Path
import subprocess,re,json,collections
R=Path(__file__).resolve().parents[2];W=R/'app/src/main/assets/www';rows=[]
for p in sorted((W/'js').rglob('*.js')):
 syntax=subprocess.run(['node','--check',str(p)],capture_output=True,text=True)
 deps=[];missing=[]
 for match in re.finditer(r'(?:from\s*|import\s*\()([\'\"])(\.[^\'\"]+)\1',p.read_text()):
  name=match[2];target=(p.parent/name).resolve();deps.append(name)
  if not target.is_file():missing.append(name)
 rows.append({'file':str(p.relative_to(W)),'lines':len(p.read_text().splitlines()),'syntaxOK':syntax.returncode==0,'syntaxError':syntax.stderr if syntax.returncode else None,'dependencies':deps,'missing':missing})
report={'modules':len(rows),'totalLines':sum(r['lines'] for r in rows),'success':all(r['syntaxOK'] and not r['missing'] for r in rows),'files':rows}
(R/'reports/audit-static.json').write_text(json.dumps(report,indent=2));print('Modules',report['modules'],'lines',report['totalLines'],'success',report['success'])
if not report['success']:print([r for r in rows if not r['syntaxOK'] or r['missing']])


