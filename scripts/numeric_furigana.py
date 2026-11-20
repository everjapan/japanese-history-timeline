"""Identify numeric expressions without mistaking names for kanji numbers."""
import re

KANJI_NUMERALS='〇零一二三四五六七八九十百千万億兆壱弐参拾'
COUNTERS=r'年半|世紀|日中|ヶ?月|か月|カ月|箇月|カ条|箇条|カ国|か国|ヶ国|箇国|年|月|日|人|歳|万|千|百|階|条|代|回|度|隻|枚|名|巻|章|次|国|郡|石|挺|頭|里|倍|割|分|番|個|本|匹|件|軒|騎|段|位|円|銭|貫|両|尺|寸|町|歩|所'
COUNTER_PATTERN=re.compile(r'(?:'+COUNTERS+r')')
NUMBER_CORE=re.compile(r'(?:数)?[\d'+KANJI_NUMERALS+r']+')
NUMBER_EXPRESSION=re.compile(r'(?:第)?(?:数)?[\d'+KANJI_NUMERALS+r']+(?:'+COUNTERS+r')*|元年|元日|正月')
ARABIC_NUMBER=re.compile(r'\d+['+KANJI_NUMERALS+r']*(?:'+COUNTERS+r')?')
PROPER_NAMES=re.compile(r'一遍|一本木')

def number_spans(text,tokens):
    spans=[m.span() for m in ARABIC_NUMBER.finditer(text)]
    cursor=0
    for token in tokens:
        start=text.find(token.surface,cursor);end=start+len(token.surface);cursor=end
        literal_number=token.feature.pos2=='数詞' and (NUMBER_CORE.fullmatch(token.surface) or token.surface.isnumeric())
        if literal_number or token.surface in ('一人','二人','元年','元日','正月'):
            # Circled section labels (②日本海…) do not take the following word as a counter.
            suffix=COUNTER_PATTERN.match(text,end) if NUMBER_CORE.fullmatch(token.surface) else None
            if suffix:end=suffix.end()
            if start and text[start-1]=='第':start-=1
            spans.append((start,end))
    names=[m.span() for m in PROPER_NAMES.finditer(text)]
    spans=[(start,end) for start,end in spans if not any(start<b and end>a for a,b in names)]
    merged=[]
    for start,end in sorted(spans):
        if merged and start<=merged[-1][1]:merged[-1]=(merged[-1][0],max(end,merged[-1][1]))
        else:merged.append((start,end))
    return merged
