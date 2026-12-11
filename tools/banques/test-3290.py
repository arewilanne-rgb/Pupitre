from pathlib import Path
import subprocess,json,os,time
R=Path(__file__).resolve().parents[2];O=R/'reports/quality-3.29.0';O.mkdir(parents=True,exist_ok=True)
env={**os.environ,'CHROMIUM_PATH':os.environ.get('CHROMIUM_PATH','/usr/bin/chromium')}
names=['native-buffer-prepare-browser.cjs','native-buffer-recovery-browser.cjs','native-graph-integration-browser.cjs','bank-manager-3280-browser.cjs','decent-lenient-32610-browser.cjs','decent-browser.cjs','mark-progressive-browser.cjs','slinky-user-browser.cjs','presence-choirs-3281-browser.cjs','spellsinger-scenes-3281-browser.cjs','violin-fixes-browser.cjs','performance-voice-3265-browser.cjs','sfz-bounds-browser.cjs']
results=[]
for name in names:
 start=time.monotonic()
 try:
  p=subprocess.run(['node',str(R/'tests'/name)],cwd=R,env=env,capture_output=True,text=True,timeout=180)
  log=p.stdout+p.stderr;code=p.returncode
 except subprocess.TimeoutExpired as e:log=str(e.stdout or '')+str(e.stderr or '');code=124
 (O/(name+'.log')).write_text(log)
 item={'suite':name,'exitCode':code,'seconds':round(time.monotonic()-start,2),'passLines':sum(l.startswith('PASS') for l in log.splitlines()),'failLines':[l[:250] for l in log.splitlines() if l.startswith('FAIL') or l.startswith('PAGE_ERROR')]}
 results.append(item);(O/'regression.json').write_text(json.dumps(results,indent=2));print(json.dumps(item),flush=True)
if any(x['exitCode'] or x['failLines'] for x in results):raise SystemExit(1)


