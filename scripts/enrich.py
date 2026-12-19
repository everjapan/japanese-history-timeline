#!/usr/bin/env python3
"""Add reproducible ruby and a reviewed pronunciation layer to canonical articles."""
import json,re,hashlib,os
from pathlib import Path
import fugashi
from pykakasi import kakasi
from numeric_furigana import KANJI_NUMERALS,number_spans
ROOT=Path(__file__).resolve().parents[1]
TAGGER=fugashi.Tagger();KAKASI=kakasi()
KANJI=re.compile(r'[一-龯々〆〇]')
RUBY=re.compile(r'\[([^\[\]|]+)\|([^\[\]|]+)\]')
COMMON={'日本':'にほん','日本史':'にほんし','日本書紀':'にほんしょき','古事記':'こじき','大和':'やまと','大和朝廷':'やまとちょうてい','朝廷':'ちょうてい','倭国':'わこく','朝鮮半島':'ちょうせんはんとう','高句麗':'こうくり','百済':'くだら','新羅':'しらぎ','伽耶':'かや','唐':'とう','隋':'ずい','宋':'そう','呉':'ご','魏':'ぎ','蜀':'しょく','幾内':'きない','蝦夷':'えみし','律令':'りつりょう','国造':'くにのみやつこ','遣使':'けんし','太政大臣':'だじょうだいじん','国司':'こくし','源氏':'げんじ','平氏':'へいし','明治':'めいじ','江戸':'えど','幕府':'ばくふ','関ヶ原':'せきがはら','一揆':'いっき','将軍':'しょうぐん','大坂':'おおさか','大津':'おおつ','上皇':'じょうこう','法皇':'ほうおう'}
SHARED=json.loads((ROOT/'scripts/readings.json').read_text(encoding='utf-8'))
NUMERIC_PATTERN=r'\d+(?:年半|世紀|ヶ?月|か月|カ月|箇月|年|人|歳|万|千|百|日|階|条|代|回|度|隻|枚)?'
DURATION_READINGS={'間':'かん','後':'ご'}
DURATION_SUFFIX=re.compile(r'[\d'+KANJI_NUMERALS+r'数何]+(?:年半|世紀|[ヶかカ箇]?月|週間|時間|年|日|分|秒)([間後])')
def hira(s):return ''.join(chr(ord(c)-0x60) if 'ァ'<=c<='ヶ' else c for c in s)
def number(n):
 n=int(n)
 if n==0:return 'ぜろ'
 units=['','いち','に','さん','よん','ご','ろく','なな','はち','きゅう'];parts=[]
 for value,label,irregular in [(100000000,'おく',{}),(10000,'まん',{}),(1000,'せん',{1:'せん',3:'さんぜん',8:'はっせん'}),(100,'ひゃく',{1:'ひゃく',3:'さんびゃく',6:'ろっぴゃく',8:'はっぴゃく'}),(10,'じゅう',{1:'じゅう'})]:
  q,n=divmod(n,value)
  if q:parts.append(irregular.get(q,number(q)+label))
 if n:parts.append(units[n])
 return ''.join(parts)
def numeric(surface):
 m=re.fullmatch(r'(\d+)(年半|世紀|ヶ?月|か月|カ月|箇月|年|人|歳|万|千|百|日|階|条|代|回|度|隻|枚)?',surface)
 if not m:return surface
 n=int(m[1]);unit=m[2] or '';read=number(n)
 if unit=='年':return (read[:-2]+'よ' if n%10==4 else read[:-2]+'しち' if n%10==7 else read)+'ねん'
 if unit=='人':return {1:'ひとり',2:'ふたり'}.get(n,(read[:-2]+'よ' if n%10==4 else read)+'にん')
 if unit=='月' and 1<=n<=12:return ['','いちがつ','にがつ','さんがつ','しがつ','ごがつ','ろくがつ','しちがつ','はちがつ','くがつ','じゅうがつ','じゅういちがつ','じゅうにがつ'][n]
 if unit=='日':
  special={1:'ついたち',2:'ふつか',3:'みっか',4:'よっか',5:'いつか',6:'むいか',7:'なのか',8:'ようか',9:'ここのか',10:'とおか',14:'じゅうよっか',17:'じゅうしちにち',19:'じゅうくにち',20:'はつか',24:'にじゅうよっか',29:'にじゅうくにち'}
  return special.get(n,read+'にち')
 if unit in ('歳','回','階','隻','ヶ月','か月','カ月','箇月'):
  if unit=='歳' and n==20:return 'はたち'
  ending={'歳':'さい','回':'かい','階':'かい','隻':'せき','ヶ月':'かげつ','か月':'かげつ','カ月':'かげつ','箇月':'かげつ'}[unit]
  if n%10==1:read=read[:-2]+'いっ'
  elif n%10==6 and unit in ('回','階','ヶ月','か月','カ月','箇月'):read=read[:-2]+'ろっ'
  elif n%10==8:read=read[:-2]+'はっ'
  elif n%10==0 and n%100!=0:read=read[:-3]+'じゅっ'
  elif n%100==0 and n%1000!=0 and unit in ('回','階','ヶ月','か月','カ月','箇月'):read=read[:-1]+'っ'
  if unit=='階' and n%10==3:ending='がい'
  return read+ending
 return read+{'':'','世紀':'せいき','歳':'さい','万':'まん','千':'せん','百':'ひゃく','階':'かい','条':'じょう','代':'だい','回':'かい','度':'ど','隻':'せき','枚':'まい','年半':'ねんはん'}.get(unit,unit)
def annotate_plain(s):
 result=[];offset=0
 for word in TAGGER(s):
  text=word.surface
  start=s.find(text,offset)
  if start<0:raise ValueError(f'Token absent from source: {text}')
  result.append(s[offset:start]);offset=start+len(text)
  if KANJI.search(text):
   read=getattr(word.feature,'kana',None)
   if not read or read=='*':read=''.join(x['hira'] for x in KAKASI.convert(text))
   read=hira(read)
   if KANJI.search(read) or not read:raise ValueError(f'Missing reading: {text}')
   result.append(f'[{text}|{read}]')
  else:result.append(text)
 result.append(s[offset:])
 return ''.join(result)
def contextual_readings(text,tokens,standalone):
 readings={};boundaries={0};ends=set();cursor=0
 for token in tokens:
  start=text.find(token.surface,cursor);cursor=start+len(token.surface)
  boundaries.update((start,cursor));ends.add(cursor)
  # UniDic can split 都 from names such as 東京都 and compounds such as 都道府県.
  if token.surface in standalone and not KANJI.search(text[max(0,start-1):start]+text[cursor:cursor+1]):
   readings[start]=standalone[token.surface]
 for match in DURATION_SUFFIX.finditer(text):
  # A suffix may end a token such as 年間, but must not split a word such as 後半.
  if match.end() in ends:readings[match.start(1)]=DURATION_READINGS[match[1]]
 return readings,boundaries
def prepare(article):
 article['readings']={k:hira(v) for k,v in article.get('readings',{}).items()}
 article_words=article['readings'].copy()
 standalone={'都':'みやこ'}
 # Some single kanji have article-specific readings, such as 仏 and the name 信.
 for surface in ('仏','信'):
  if surface in article_words:standalone[surface]=article_words.pop(surface)
 contextual_surfaces=(*standalone,*DURATION_READINGS)
 words={k:hira(v) for k,v in {**COMMON,**SHARED,**article_words}.items()}
 # Article-specific proper names take precedence over generic dictionary analyses.
 pattern=re.compile('|'.join([*(re.escape(w) for w in sorted(words,key=len,reverse=True)),*contextual_surfaces,NUMERIC_PATTERN]))
 def annotate_words(text):
  parts=[];offset=0
  context,boundaries=contextual_readings(text,TAGGER(text),standalone)
  for m in pattern.finditer(text):
   surface=m[0];read=words.get(surface) or context.get(m.start())
   if surface in contextual_surfaces and not read:continue
   # Short defaults such as 唐 must not split a token such as 唐津 or 遣唐使.
   if surface in COMMON and len(surface)<=2 and surface not in article['readings'] and surface not in SHARED:
    if m.start() not in boundaries or m.end() not in boundaries:continue
   parts.append(annotate_plain(text[offset:m.start()]))
   read=read or numeric(surface)
   parts.append(f'[{surface}|{read}]' if surface!=read else surface)
   offset=m.end()
  parts.append(annotate_plain(text[offset:]))
  result=''.join(parts)
  if RUBY.sub(lambda m:m[1],result)!=text:raise ValueError(f'Ruby changed original: {text}')
  return result
 def annotate(text):
  annotated=annotate_words(text)
  spans=number_spans(text,TAGGER(text))
  if not spans:return annotated
  # Preserve reviewed readings outside number spans, including names such as 百済.
  result=[];cursor=0;offset=0
  for match in RUBY.finditer(annotated):
   gap=annotated[cursor:match.start()];result.append(gap);offset+=len(gap)
   surface=match[1];end=offset+len(surface)
   overlap=[(max(start,offset)-offset,min(stop,end)-offset) for start,stop in spans if start<end and stop>offset]
   if not overlap:result.append(match[0])
   else:
    # Keep contextual readings when a reviewed compound is split at its number.
    contexts={'前九年の役':{'前':'ぜん','役':'えき'},'後三年の役':{'後':'ご','役':'えき'},
              '大和三山':{'山':'ざん'},'藤原四子':{'子':'し'},'藤原四家':{'家':'け'},
              '陸奥六郡':{'陸奥':'むつ'},'次長':{'長':'ちょう'}}
    context=contexts.get(surface,{})
    def remainder(s):
     value=annotate_words(s)
     if context:value=RUBY.sub(lambda m:f'[{m[1]}|{context.get(m[1],m[2])}]',value)
     return value
    position=0
    for start,stop in overlap:
     result.extend((remainder(surface[position:start]),surface[start:stop]));position=stop
    result.append(remainder(surface[position:]))
   offset=end;cursor=match.end()
  result.append(annotated[cursor:])
  result=''.join(result)
  if RUBY.sub(lambda m:m[1],result)!=text:raise ValueError(f'Numeric ruby changed original: {text}')
  return result
 article['furigana_title']=annotate(article['title'])
 if article.get('subtitle'):article['furigana_subtitle']=annotate(article['subtitle'])
 for p in article['paragraphs']:
  if ''.join(s['ja'] for s in p['sentences'])!=p['ja']:raise ValueError(f'Japanese alignment: {article["stem"]}')
  if ''.join(s['zh'] for s in p['sentences'])!=p['zh']:raise ValueError(f'Chinese alignment: {article["stem"]}')
  p['furigana']=annotate(p['ja'])
  for s in p['sentences']:s['furigana']=annotate(s['ja'])
  if p.get('heading'):p['furigana_heading']=annotate(p['heading'])
 if article.get('body_heading'):article['furigana_body_heading']=annotate(article['body_heading'])
 if article.get('second_page_heading'):article['furigana_second_page_heading']=annotate(article['second_page_heading'])
 # Narration keeps normal Japanese text with the reviewed readings and numbers expanded.
 source='\n\n'.join([article['title'],article.get('subtitle',''),*(p['ja'] for p in article['paragraphs'])])
 pronunciation={k:hira(v) for k,v in {**SHARED,**article_words}.items()}
 speech_pattern=re.compile('|'.join([*(re.escape(w) for w in sorted(pronunciation,key=len,reverse=True)),*contextual_surfaces,NUMERIC_PATTERN]))
 context,_=contextual_readings(source,TAGGER(source),standalone)
 def speak(m):
  surface=m[0]
  read=pronunciation.get(surface) or context.get(m.start())
  if read:return read
  if surface in ('1日','１日') and context.get(m.end()) in ('かん','ご'):return 'いちにち'
  return numeric(surface)
 article['speech']=speech_pattern.sub(speak,source)
 article['audio']='audio/'+article['stem']+'.mp3'
 return article

def write_atomic(path,value):
 temp=path.with_suffix('.json.tmp')
 temp.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf-8');os.replace(temp,path)

def enrich_file(path):
 data=json.loads(path.read_text());before=json.dumps(data,ensure_ascii=False,sort_keys=True)
 data=prepare(data)
 if json.dumps(data,ensure_ascii=False,sort_keys=True)!=before:write_atomic(path,data)
 return data
if __name__=='__main__':
 for path in sorted((ROOT/'texts').glob('*.json')):
  enrich_file(path);print(path.name)
