#!/usr/bin/env python3
"""Verify source coverage, language alignment, ruby integrity and deployable assets."""
import hashlib,json,re,sys
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote,urlsplit
from numeric_furigana import NUMBER_EXPRESSION
ROOT=Path(__file__).resolve().parents[1]
RUBY=re.compile(r'\[([^\[\]|]+)\|([^\[\]|]+)\]')
errors=[]
def check(condition,message):
 if not condition:errors.append(message)
def ruby_check(annotated,original,label):
 check(RUBY.sub(lambda m:m[1],annotated)==original,'Ruby changed source: '+label)
 check(not re.search(r'[一-龯]',NUMBER_EXPRESSION.sub('',RUBY.sub('',annotated))),'Unannotated kanji: '+label)
 for m in RUBY.finditer(annotated):check(not re.search(r'\d',m[1]),'Numeric furigana: '+label+' '+m[0])
 for m in RUBY.finditer(annotated):check(bool(re.fullmatch(r'[ぁ-ゖーゔ・ ]+',m[2])),'Unexpected ruby reading: '+label+' '+m[0])
articles=[]
for path in sorted((ROOT/'texts').glob('*.json')):
 try:
  a=json.loads(path.read_text());articles.append(a);stem=a['stem']
  check(path.stem==stem,'Stem mismatch: '+str(path))
  check(stem.startswith(f'{a["pages"][0]:03}-'),'Printed-page stem mismatch: '+stem)
  for page in a['pages']:check((ROOT/'assets/book-pages'/f'{page:03}.webp').is_file(),'Missing source page: '+stem+f' p.{page}')
  check(a['pdf_pages']==[p+2 for p in a['pages']],'PDF page mapping: '+stem)
  for field in ['title','title_zh','year_label','description','image','audio','furigana_title']:check(bool(a.get(field)),'Missing '+field+': '+stem)
  ruby_check(a['furigana_title'],a['title'],stem+' title')
  if a.get('subtitle'):ruby_check(a['furigana_subtitle'],a['subtitle'],stem+' subtitle')
  if len(a['pages'])==2:
   check(bool(a.get('second_page_heading') and a.get('second_page_heading_zh')),'Missing second-page heading: '+stem)
   if a.get('second_page_heading'):ruby_check(a['furigana_second_page_heading'],a['second_page_heading'],stem+' second-page heading')
  if a.get('body_heading'):
   check(bool(a.get('body_heading_zh')),'Missing body heading translation: '+stem)
   ruby_check(a['furigana_body_heading'],a['body_heading'],stem+' body heading')
  check(a['category'] in ['politics','war','culture','religion','diplomacy','society'],'Unknown category: '+stem)
  for n,p in enumerate(a['paragraphs']):
   check(bool(p['ja'].strip() and p['zh'].strip()),'Empty paragraph: '+stem)
   check(''.join(s['ja'] for s in p['sentences'])==p['ja'],'Japanese sentence alignment: '+stem)
   check(''.join(s['zh'] for s in p['sentences'])==p['zh'],'Chinese sentence alignment: '+stem)
   ruby_check(p['furigana'],p['ja'],stem+f' paragraph {n}')
   if p.get('heading'):
    check(bool(p.get('heading_zh')),'Missing heading translation: '+stem)
    ruby_check(p['furigana_heading'],p['heading'],stem+' heading')
   for s in p['sentences']:ruby_check(s['furigana'],s['ja'],stem+' sentence')
  for folder,ext in [('articles','md'),('translations','md'),('readings','html'),('audio','mp3')]:check((ROOT/folder/(stem+'.'+ext)).is_file(),'Missing '+folder+': '+stem)
  check((ROOT/'assets'/a['image']).is_file(),'Missing illustration: '+stem)
  for p in a['paragraphs']:
   check(p['ja'] in (ROOT/'articles'/(stem+'.md')).read_text(),'Incomplete Japanese download: '+stem)
   check(p['zh'] in (ROOT/'translations'/(stem+'.md')).read_text(),'Incomplete Chinese download: '+stem)
  meta=json.loads((ROOT/'audio'/(stem+'.json')).read_text())
  source='\n\n'.join([a['title'],a.get('subtitle',''),*(p['ja'] for p in a['paragraphs'])])
  check(meta['text_sha256']==hashlib.sha256(source.encode()).hexdigest(),'Stale audio text: '+stem)
  check(meta['speech_sha256']==hashlib.sha256(a['speech'].encode()).hexdigest(),'Stale pronunciation: '+stem)
  check(meta['voice']=='ja-JP-NanamiNeural' and meta['seconds']>5,'Invalid audio metadata: '+stem)
  check((ROOT/a['audio']).stat().st_size>1024,'Invalid audio size: '+stem)
 except Exception as error:errors.append(f'{path.name}: {type(error).__name__}: {error}')
counts=Counter(a['kind'] for a in articles)
check(counts=={'event':91,'column':3,'appendix':17},'Expected 91 main + 3 columns + 17 appendix: '+str(counts))
expected=set(range(12,72,2))|set(range(74,124,2))|set(range(126,170,2))|set(range(172,200,2))
check({a['pages'][0] for a in articles if a['kind']=='event'}==expected,'Incomplete main-text page coverage')
check({a['pages'][0] for a in articles if a['kind']=='column'}=={72,124,170},'Incomplete column coverage')
check(Counter(a['pages'][0] for a in articles if a['kind']=='appendix')=={200:2,201:3,202:3,203:3,204:3,205:3},'Incomplete appendix coverage')
class Links(HTMLParser):
 def __init__(self):super().__init__();self.links=[];self.ids=[]
 def handle_starttag(self,tag,attrs):
  d=dict(attrs)
  if 'id' in d:self.ids.append(d['id'])
  for key in ['href','src']:
   if d.get(key):self.links.append(d[key])
for path in [ROOT/'index.html',ROOT/'recording.html',*(ROOT/'readings').glob('*.html')]:
 parser=Links();parser.feed(path.read_text())
 check(len(parser.ids)==len(set(parser.ids)),'Duplicate HTML IDs: '+path.name)
 for link in parser.links:
  u=urlsplit(link)
  if u.scheme or u.netloc or not u.path:continue
  check((path.parent/unquote(u.path)).is_file(),'Broken local link: '+path.name+' → '+link)
check(not list((ROOT/'assets').glob('*.jpg')),'Unexpected source scans in public assets')
check(not list(ROOT.glob('*.pdf')),'Source PDF must not be published')
for path in [ROOT/'index.html',ROOT/'recording.html',ROOT/'app.js',ROOT/'recording.js']:
 check(not any(x in path.read_text() for x in ['DEMO','正文节选','试读版','尚未整理','HISTORY_RECORDING_TRANSLATIONS']),'Demo placeholder remains: '+path.name)
if errors:
 print('\n'.join('FAIL '+x for x in errors));sys.exit(1)
print(f'PASS {len(articles)} articles: complete source coverage, Japanese/Chinese sentence alignment, ruby, MP3 fingerprints, downloads and local links.')
