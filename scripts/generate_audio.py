#!/usr/bin/env python3
"""Generate cached Nanami narration of Japanese titles, subtitles and full prose."""
import argparse,asyncio,hashlib,json,os,time
from pathlib import Path
import edge_tts
from mutagen.mp3 import MP3
from enrich import enrich_file,ROOT
VOICE='ja-JP-NanamiNeural';RATE='-5%'
async def make(article,semaphore):
 stem=article['stem'];audio=ROOT/'audio'/f'{stem}.mp3';cache=audio.with_suffix('.json')
 plain='\n\n'.join([article['title'],article.get('subtitle',''),*(p['ja'] for p in article['paragraphs'])])
 speech=article['speech']
 fingerprint=hashlib.sha256(json.dumps([plain,speech,VOICE,RATE],ensure_ascii=False).encode()).hexdigest()
 if audio.exists() and cache.exists():
  old=json.loads(cache.read_text())
  if old.get('fingerprint')==fingerprint and audio.stat().st_size>1024:return False
 async with semaphore:
  temp=audio.with_suffix('.mp3.tmp')
  for attempt in range(4):
   try:
    await asyncio.wait_for(edge_tts.Communicate(speech,VOICE,rate=RATE).save(str(temp)),timeout=150)
    duration=MP3(str(temp)).info.length
    if duration<5 or temp.stat().st_size<1024:raise ValueError('Incomplete audio')
    os.replace(temp,audio)
    cache.write_text(json.dumps({'fingerprint':fingerprint,'voice':VOICE,'rate':RATE,'seconds':duration,'text_sha256':hashlib.sha256(plain.encode()).hexdigest(),'speech_sha256':hashlib.sha256(speech.encode()).hexdigest()},ensure_ascii=False,indent=2)+'\n')
    print(f'AUDIO OK {stem} {duration:.1f}s',flush=True);return True
   except Exception as error:
    if temp.exists():temp.unlink()
    print(f'AUDIO RETRY {stem} {attempt+1}: {type(error).__name__}: {error}',flush=True)
    if attempt==3:raise
    await asyncio.sleep(5*(attempt+1))
async def run(watch,jobs):
 semaphore=asyncio.Semaphore(jobs)
 while True:
  ready=[]
  for path in sorted((ROOT/'texts').glob('*.json')):
   try:ready.append(enrich_file(path))
   except (json.JSONDecodeError,KeyError) as error:
    if not watch:raise
    print('WAIT CONTENT',path.name,type(error).__name__,flush=True)
  results=await asyncio.gather(*(make(article,semaphore) for article in ready),return_exceptions=True)
  errors=[str(x) for x in results if isinstance(x,Exception)]
  print(f'AUDIO PASS: {len(ready)} articles, {sum(x is True for x in results)} generated, {len(errors)} errors',flush=True)
  if errors:
   (ROOT/'.tmp').mkdir(exist_ok=True);(ROOT/'.tmp/audio-errors.json').write_text(json.dumps(errors,ensure_ascii=False,indent=2))
  if not watch or (ROOT/'.tmp/content-ready').exists():
   if errors:raise RuntimeError('Audio generation failed; see .tmp/audio-errors.json')
   return
  await asyncio.sleep(12)
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--watch',action='store_true');parser.add_argument('--jobs',type=int,default=6);args=parser.parse_args()
 if not 1<=args.jobs<=8:parser.error('--jobs must be between 1 and 8')
 asyncio.run(run(args.watch,args.jobs))
