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
 def heading(ja,zh,tag='h2'):
  return f'<{tag} lang="ja">{ruby(ja)}</{tag}>'+ (f'<p class="heading-zh translation" lang="zh-CN">{esc(zh)}</p>' if zh else '') if ja else ''
 def neighbor(event,label):
  return f'<a href="{encodepath(event["stem"])}.html">{label} · {esc(event["titleZh"])}</a>' if event else ''
 subtitle=f'<p class="reader-subtitle" lang="ja">{ruby(e["subtitle"])}</p>' if e['subtitle'] else ''
 title_zh=' · '.join(filter(None,[e['titleZh'],e['subtitleZh']]))
 headings=heading(e['secondPageHeading'],e['secondPageHeadingZh'])+heading(e['bodyHeading'],e['bodyHeadingZh'])
 paragraphs='\n'.join(
  f'<div class="paragraph-pair">{heading(p["heading"],p["headingZh"])}<p class="paragraph-ja" lang="ja">{ruby(p["ja"])}</p><p class="paragraph-zh translation" lang="zh-CN">{esc(p["zh"])}</p></div>'
  for p in e['paragraphs'])
 refs=''.join(f'<br><a href="{esc(r["url"])}">{esc(r["title"])}</a>' for r in e['sourceReferences'])
 note=f'<details class="source-note" id="reader-source-note"><summary>整理说明</summary><p>{esc(e["sourceNote"])}{refs}</p></details>' if e['sourceNote'] or refs else ''
 stem=encodepath(e['stem'])
 return f'''<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="{esc(e['description'])}">
  <title>{esc(e['titleZh'])} · 日本史年表 | EverJapan</title>
  <link rel="icon" href="../assets/favicon.svg">
  <link rel="stylesheet" href="../styles.css?v=20261223-reading-print">
  <script src="../reading.js?v=20261223-daily-reading" defer></script>
</head>
<body class="daily-reading hide-zh" data-event-id="{e['id']}">
  <main class="standalone">
    <header class="standalone-header"><a href="../index.html">← 返回全书目录</a><span>EVERJAPAN · 日本史年表</span></header>
    <div class="reader-heading">
      <div><p class="eyebrow">{esc(e['year'])} · {esc(e['group'])} · 原书 p.{'–'.join(map(str,e['pages']))}</p><h1 id="reader-title" lang="ja">{ruby(e['title'])}</h1>{subtitle}<p class="reader-title-zh translation" lang="zh-CN">{esc(title_zh)}</p></div>
      <img src="../assets/{encodepath(e['image'])}" alt="{esc(e['titleZh'])}" width="115" height="150">
    </div>
    <div class="standalone-controls">
      <div class="reader-toolbar" aria-label="阅读设置">
        <div class="reader-switches"><button type="button" id="toggle-kana" aria-pressed="true"><span lang="ja">あ</span> 假名读音</button><button type="button" id="toggle-zh" aria-pressed="false">中 中文译文</button></div>
        <a class="reading-mode-link" id="open-recording" href="../recording.html#{e['id']}">沉浸式阅读 <span aria-hidden="true">↗</span></a>
      </div>
      <div class="audio-player"><audio id="reader-audio" controls preload="metadata" src="../{encodepath(e['audio'])}" aria-label="日语朗读"></audio><label>语速 <select id="audio-speed"><option value="0.75">0.75×</option><option value="1" selected>1×</option><option value="1.15">1.15×</option><option value="1.25">1.25×</option></select></label></div>
    </div>
    <article class="standalone-text" aria-labelledby="reader-title">
      <div id="reader-body-heading">{headings}</div>
      <div id="reader-paragraphs" class="reader-paragraphs">{paragraphs}</div>
    </article>
{note}
    <footer class="reader-bottom">
      <div><a href="../translations/{stem}.md" download>↓ 日中对照文稿</a><a href="../{encodepath(e['audio'])}" download>↓ 日语 MP3</a></div>
      <nav aria-label="切换篇目">{neighbor(prev,'← 上一篇')}{neighbor(next,'下一篇 →')}</nav>
    </footer>
    <p class="excerpt-note">来源：《萌えて覚える社会の常識 日本史年表》，日本史愛好倶楽部，PHP研究所，2009。</p>
  </main>
</body>
</html>
'''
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
  for name in ['index.html','styles.css','app.js','data.js','reading.js','recording.html','recording.css','recording.js','catalog.json','CONTENTS.md','.nojekyll']:
   shutil.copy2(ROOT/name,dest/name)
  for name in ['assets','articles','translations','readings','audio']:
   shutil.copytree(ROOT/name,dest/name,ignore=shutil.ignore_patterns('*.tmp','*.json') if name=='audio' else None)
 print(f'Generated {len(articles)} readings, bilingual downloads and catalogue.')
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--skip-enrich',action='store_true');p.add_argument('--export');a=p.parse_args();main(a.skip_enrich,a.export)
