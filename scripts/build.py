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
 return dict(id=f'p{a["pages"][0]:03}-'+hashlib.sha256(a['stem'].encode()).hexdigest()[:6],stem=a['stem'],title=a['furigana_title'],titlePlain=a['title'],titleZh=a['title_zh'],subtitle=a.get('furigana_subtitle',''),subtitleZh=a.get('subtitle_zh',''),year=a['year_label'],chapter=a['chapter'],group=CHAPTERS[a['chapter']],pages=a['pages'],kind=a['kind'],category=a['category'],categoryLabel=LABELS[a['category']],image=a['image'],description=a['description'],audio=a['audio'],duration=f'{int(duration)//60}:{int(duration)%60:02d} 朗读',sourceNote=a.get('source_note',''),sourceReferences=a.get('source_references',[]),bodyHeading=a.get('furigana_body_heading',''),bodyHeadingZh=a.get('body_heading_zh',''),paragraphs=[dict(ja=p['furigana'],zh=p['zh'],heading=p.get('furigana_heading',''),headingZh=p.get('heading_zh',''),sentences=[dict(ja=s['furigana'],zh=s['zh']) for s in p['sentences']]) for p in a['paragraphs']],search=' '.join([a['title'],a['title_zh'],a.get('subtitle',''),a.get('subtitle_zh',''),a['year_label'],*(p['ja']+p['zh'] for p in a['paragraphs'])]).lower())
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
 sections=''
 if e['bodyHeading']:sections+=f'<div id="reader-body-heading"><h3 lang="ja">{ruby(e["bodyHeading"])}</h3><p class="translation">{esc(e["bodyHeadingZh"])}</p></div>'
 for p in e['paragraphs']:
  sections+='<section class="paragraph-pair">'
  if p['heading']:sections+=f'<h3 lang="ja">{ruby(p["heading"])}</h3><p class="translation">{esc(p["headingZh"])}</p>'
  sections+=f'<p class="paragraph-ja" lang="ja">{ruby(p["ja"])}</p><p class="paragraph-zh translation">{esc(p["zh"])}</p></section>'
 refs=''.join(f'<p><a href="{esc(r["url"])}">{esc(r["title"])}</a></p>' for r in e['sourceReferences'])
 note=f'<details class="source-note"><summary>整理说明</summary><p>{esc(e["sourceNote"])}</p>{refs}</details>' if e['sourceNote'] else ''
 navigation=''.join(f'<a href="{esc(x["stem"])}.html">{label}</a>' for x,label in [(prev,'← 上一篇'),(next,'下一篇 →')] if x)
 return f'''<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="{esc(e['description'])}"><meta name="theme-color" content="#f7f6f0"><title>{esc(e['titleZh'])} · 日本史年表 | EverJapan</title><link rel="icon" href="../assets/favicon.svg"><link rel="stylesheet" href="../styles.css"><script src="../reading.js" defer></script></head>
<body><main class="standalone"><header class="standalone-header"><a href="../index.html#read-{e['id']}">← 日本史年表 · 阅读目录</a><a href="../recording.html#{e['id']}">视频排版 ↗</a></header>
<div class="reader-heading"><div><p class="eyebrow">{esc(e['group'])} · {esc(e['year'])} · 原书 p.{esc('–'.join(map(str,e['pages'])))}</p><h1 lang="ja">{ruby(e['title'])}</h1><p class="reader-subtitle" lang="ja">{ruby(e['subtitle'])}</p><p class="reader-title-zh translation">{esc(e['titleZh'])} · {esc(e['subtitleZh'])}</p></div><img src="../assets/{e['image']}" alt="{esc(e['titleZh'])}" width="115" height="150"></div>
<div class="reader-toolbar"><span class="reader-view-label">日中对照</span><div class="reader-switches"><button type="button" id="toggle-kana" aria-pressed="true">あ 假名</button><button type="button" id="toggle-zh" aria-pressed="true">中 译文</button></div></div>
<div class="excerpt-label"><span>日语朗读 · Nanami</span><a href="../{esc(e['audio'])}" download>↓ 下载 MP3</a></div><div class="audio-player"><audio controls preload="none" id="reader-audio" src="../{esc(e['audio'])}" aria-label="日语朗读"></audio><label>语速 <select id="audio-speed"><option value="0.75">0.75×</option><option value="1" selected>1×</option><option value="1.15">1.15×</option><option value="1.25">1.25×</option></select></label></div>
{sections}{note}<footer class="reader-bottom"><a href="../translations/{esc(e['stem'])}.md" download>↓ 下载日中对照文稿</a><a href="../articles/{esc(e['stem'])}.md" download>↓ 日文文稿</a><nav>{navigation}</nav></footer><p class="excerpt-note">《萌えて覚える社会の常識 日本史年表》 · 日本史愛好倶楽部 / PHP研究所 · 2009<br>年代与表述依原书整理；补充说明另列。<a href="../index.html#about">关于本书</a></p></main></body></html>'''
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
