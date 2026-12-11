"""Reconstruct a standard WAV with identical native integer PCM from PUPFLAC1.
Usage: python3 tools/cinematic/unpack-pupflac.py sample.pseg output.wav
Requires ffmpeg. RIFF ancillary metadata is not reconstructed; audio PCM is exact.
"""
import json,struct,subprocess,wave,sys
from pathlib import Path
src=Path(sys.argv[1]).read_bytes()
if src[:8]!=b'PUPFLAC1':raise SystemExit('Not PUPFLAC1')
size=struct.unpack_from('<I',src,8)[0];meta=json.loads(src[12:12+size]);data=src[12+size:];width=meta['bits']//8;channels=meta['channels'];audio=[]
for p in meta['parts']:
 raw=subprocess.check_output(['ffmpeg','-v','error','-i','pipe:0','-f','s16le' if width==2 else 's24le','pipe:1'],input=data[p['o']:p['o']+p['bytes']])
 if len(raw)!=(p['pre']+p['n']+p['post'])*channels*width:raise SystemExit('Invalid FLAC frame count')
 audio.append(raw[p['pre']*channels*width:(p['pre']+p['n'])*channels*width])
raw=b''.join(audio)
if len(raw)!=meta['frames']*channels*width:raise SystemExit('Invalid total frame count')
with wave.open(sys.argv[2],'wb') as out:out.setnchannels(channels);out.setsampwidth(width);out.setframerate(meta['rate']);out.writeframes(raw)
print('Reconstructed native PCM WAV:',sys.argv[2])


