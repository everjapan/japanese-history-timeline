#!/usr/bin/env python3
"""Generate portable reading pages, downloads and catalogue from reviewed JSON."""
import argparse,hashlib,html,json,re,shutil
from pathlib import Path
from urllib.parse import quote
ROOT=Path(__file__).resolve().parents[1]
CHAPTERS=['古代・平安','鎌倉・室町・戦国','江戸','明治','文学专栏','大正・昭和']
LABELS={'politics':'政治与王权','war':'战争与变革','culture':'文化与信仰','diplomacy':'外交与交流','society':'社会与生活'}
PATTERN=re.compile(r'\[([^\[\]|]+)\|([^\[\]|]+)\]')
def esc(s):return html.escape(str(s or ''),quote=True)
def ruby(s):return PATTERN.sub(lambda m:f'<ruby>{m[1]}<rp>（</rp><rt>{m[2]}</rt><rp>）</rp></ruby>',esc(s))
def plain(s):return PATTERN.sub(lambda m:m[1],s)
def write(path,text):path.parent.mkdir(parents=True,exist_ok=True);path.write_text(text,encoding='utf-8')
def encodepath(s):return quote(s,safe='/.-')
def adapter(a,index):
 if a['category']=='religion':a['category']='culture'
 meta=ROOT/'audio'/f'{a["stem"]}.json'
 duration=json.loads(meta.read_text())['seconds'] if meta.exists() else 0
 return dict(id=f'p{a["pages"][0]:03}-'+hashlib.sha256(a['stem'].encode()).hexdigest()[:6],stem=a['stem'],title=a['furigana_title'],titlePlain=a['title'],titleZh=a['title_zh'],subtitle=a.get('furigana_subtitle',''),subtitleZh=a.get('subtitle_zh',''),year=a['year_label'],chapter=a['chapter'],group=CHAPTERS[a['chapter']],pages=a['pages'],kind=a['kind'],category=a['category'],categoryLabel=LABELS[a['category']],image=a['image'],description=a['description'],audio=a['audio'],duration=f'{int(duration)//60}:{int(duration)%60:02d} 朗读',sourceNote=a.get('source_note',''),sourceReferences=a.get('source_references',[]),secondPageHeading=a.get('furigana_second_page_heading',''),secondPageHeadingZh=a.get('second_page_heading_zh',''),bodyHeading=a.get('furigana_body_heading',''),bodyHeadingZh=a.get('body_heading_zh',''),paragraphs=[dict(ja=p['furigana'],zh=p['zh'],heading=p.get('furigana_heading',''),headingZh=p.get('heading_zh',''),sentences=[dict(ja=s['furigana'],zh=s['zh']) for s in p['sentences']]) for p in a['paragraphs']],search=' '.join([a['title'],a['title_zh'],a.get('subtitle',''),a.get('subtitle_zh',''),a['year_label'],*(p['ja']+p['zh'] for p in a['paragraphs'])]).lower())
def markdown(a,bilingual):
 lines=[f'# {a["title"]}']
 if bilingual:lines+=['','> '+a['title_zh']]
 if a.get('subtitle'):lines+=['',f'## {a["subtitle"]}']
 if bilingual and a.get('subtitle_zh'):lines+=['','> '+a['subtitle_zh']]
 lines+=['',f'原书印刷页码：{", ".join(map(str,a["pages"]))} ｜ 年代：{a["year_label"]}','']
 if a.get('body_heading'):
  lines += [f'### {a["body_heading"]}','']
  if bilingual:lines += ['> '+a.get('body_heading_zh',''),'']
 for p in a['paragraphs']:
  if p.get('heading'):
   lines += [f'### {p["heading"]}','']
   if bilingual:lines += ['> '+p.get('heading_zh',''),'']
  lines += [p['ja'],'']
  if bilingual:lines += ['> '+p['zh'],'']
 if a.get('source_note'):lines += ['---','','整理说明（非原书正文）：'+a['source_note'],'']
 for ref in a.get('source_references',[]):lines += [f'参考：[{ref["title"]}]({ref["url"]})','']
 lines += ['---','','来源：《萌えて覚える社会の常識 日本史年表》，日本史愛好倶楽部，PHP研究所，2009。','']
 return '\n'.join(lines)
def standalone(e,prev,next):
 template=(ROOT/'recording.html').read_text()
 template=template.replace('<meta name="robots" content="noindex, nofollow">', f'<meta name="description" content="{esc(e["description"])}">')
 template=re.sub(r'<title>.*?</title>', f'<title>{esc(e["titleZh"])} · 原书对照朗读 | EverJapan</title>', template)
 template=template.replace('<body class="recording-page">', f'<body class="recording-page" data-base="../" data-event-id="{e["id"]}">')
 template=re.sub(r'(href|src)="([^"#]+)"', lambda m: m[0] if re.match(r'[a-z]+:|//',m[2]) else f'{m[1]}="../{m[2]}"', template)
 frames=''.join(f'<div class="book-page-frame"><img src="../assets/book-pages/{page:03}.webp" alt="原书第 {page} 页" draggable="false"></div>' for page in e['pages'])
 template=re.sub(r'(<section class="book-source"[^>]+>).*?(</section>)',lambda m:m[1]+frames+m[2],template,flags=re.S)
 template=template.replace('原书 p.12–13','原书 p.'+'–'.join(map(str,e['pages'])))
 # Include readable text before JavaScript runs, while sharing the recording controls.
 if e['secondPageHeading']:
  sentences=[{'ja':e['secondPageHeading'],'zh':e['secondPageHeadingZh']}]
 else:
  sentences=[{'ja':e['title'],'zh':e['titleZh']}]
  if e['subtitle']:sentences.append({'ja':e['subtitle'],'zh':e['subtitleZh']})
 if e['bodyHeading']:sentences.append({'ja':e['bodyHeading'],'zh':e['bodyHeadingZh']})
 for paragraph in e['paragraphs']:
  if paragraph['heading']:sentences.append({'ja':paragraph['heading'],'zh':paragraph['headingZh']})
  sentences.extend(paragraph['sentences'])
 current_attr=' aria-current="step"'
 lines=''.join(f'<li class="reading-line{" is-current" if index==0 else ""}" data-line="{index}"{current_attr if index==0 else ""}><p class="line-ja" lang="ja">{ruby(sentence["ja"])}</p><p class="line-zh translation" lang="zh-CN">{esc(sentence["zh"])}</p></li>' for index,sentence in enumerate(sentences))
 template=template.replace('aria-label="日文原文与中文对照"></ol>',f'aria-label="日文原文与中文对照">{lines}</ol>')
 template=template.replace('../audio/012-邪馬台国.mp3','../'+esc(e['audio']))
 template=template.replace('../translations/012-邪馬台国.md','../translations/'+esc(e['stem'])+'.md')
 return template
def main(skip_enrich=False,export=None):
 if not skip_enrich:
  from enrich import enrich_file
  articles=[enrich_file(p) for p in sorted((ROOT/'texts').glob('*.json'))]
 else:articles=[json.loads(p.read_text()) for p in sorted((ROOT/'texts').glob('*.json'))]
 # Appendix entries on one page follow their printed year order.
 articles.sort(key=lambda a:(a['pages'][0],a.get('year',0),a['stem']))
 events=[adapter(a,i) for i,a in enumerate(articles)]
 intro=json.loads((ROOT/'scripts/appendix-intro.json').read_text())
 write(ROOT/'data.js','// Generated by scripts/build.py from reviewed texts.\nwindow.HISTORY_CHAPTERS = '+json.dumps(CHAPTERS,ensure_ascii=False)+';\nwindow.HISTORY_INTRO = '+json.dumps(intro,ensure_ascii=False)+';\nwindow.HISTORY_EVENTS = '+json.dumps(events,ensure_ascii=False,separators=(',',':'))+';\n')
 write(ROOT/'catalog.json',json.dumps([dict(id=e['id'],stem=e['stem'],title=e['titlePlain'],title_zh=e['titleZh'],year=e['year'],chapter=e['group'],pages=e['pages'],kind=e['kind'],reading='readings/'+e['stem']+'.html',audio=e['audio']) for e in events],ensure_ascii=False,indent=2)+'\n')
 write(ROOT/'source-map.json',json.dumps([dict(stem=a['stem'],pages=a['pages'],pdf_pages=a['pdf_pages'],chapter=a['chapter'],kind=a['kind']) for a in articles],ensure_ascii=False,indent=2)+'\n')
 index=['# 日本史年表 · 全书目录','','原书印刷页码编号。每篇提供日文、中文翻译、假名、MP3 与 16:9 视频排版。','']
 for i,(a,e) in enumerate(zip(articles,events)):
  write(ROOT/'articles'/f'{a["stem"]}.md',markdown(a,False));write(ROOT/'translations'/f'{a["stem"]}.md',markdown(a,True))
  write(ROOT/'readings'/f'{a["stem"]}.html',standalone(e,events[i-1] if i else None,events[i+1] if i<len(events)-1 else None))
  index.append(f'- p.{a["pages"][0]:03} · {a["year_label"]} · [{a["title"]}](readings/{encodepath(a["stem"])}.html) / {a["title_zh"]}')
 write(ROOT/'CONTENTS.md','\n'.join(index)+'\n')
 if export:
  dest=Path(export).resolve()
  if dest==ROOT or ROOT not in dest.parents:raise ValueError('Export must be a child directory of the repository')
  if dest.exists():shutil.rmtree(dest)
  dest.mkdir()
  for name in ['index.html','styles.css','app.js','data.js','reading.js','recording.html','recording.css','recording.js','annotations.js','catalog.json','CONTENTS.md','.nojekyll']:
   shutil.copy2(ROOT/name,dest/name)
  for name in ['assets','articles','translations','readings','audio']:
   shutil.copytree(ROOT/name,dest/name,ignore=shutil.ignore_patterns('*.tmp','*.json') if name=='audio' else None)
 print(f'Generated {len(articles)} readings, bilingual downloads and catalogue.')
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--skip-enrich',action='store_true');p.add_argument('--export');a=p.parse_args();main(a.skip_enrich,a.export)
