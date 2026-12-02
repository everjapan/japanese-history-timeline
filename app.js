(() => {
  'use strict';
  const events=window.HISTORY_EVENTS, chapters=window.HISTORY_CHAPTERS;
  const $=id=>document.getElementById(id),reader=$('reader');
  const escape=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ruby=s=>escape(s).replace(/\[([^\[\]|]+)\|([^\[\]|]+)\]/g,'<ruby>$1<rp>（</rp><rt>$2</rt><rp>）</rp></ruby>');
  let chapter=-1,page=0,currentEvent=null,readerAnchor=null,readOrigin='';
  const PAGE_SIZE=12;
  $('appendix-intro-ja').textContent=window.HISTORY_INTRO.ja;
  $('appendix-intro-zh').textContent=window.HISTORY_INTRO.zh;
  $('chapter-events').innerHTML=[{name:'全部内容',id:-1},...chapters.map((name,id)=>({name,id}))].map(c=>`<button type="button" data-chapter="${c.id}" aria-pressed="${c.id===-1}" class="${c.id===-1?'active':''}"><span>${escape(c.name)}</span><small>${events.filter(e=>c.id===-1||e.chapter===c.id).length}</small></button>`).join('');
  function renderEvents(){
    const query=$('search').value.trim().toLocaleLowerCase(),category=$('category').value;
    $('appendix-intro').hidden=chapter!==5;
    const shown=events.filter(e=>(chapter<0||e.chapter===chapter)&&(category==='all'||e.category===category)&&(!query||e.search.includes(query)));
    page=Math.min(page,Math.max(0,Math.ceil(shown.length/PAGE_SIZE)-1));
    $('event-list').innerHTML=shown.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE).map(e=>`<article class="event-row" id="event-${e.id}"><div class="event-year"><span>${e.kind==='column'?'COLUMN':'AD'}</span><b>${escape(e.year)}</b></div><a href="readings/${escape(e.stem)}.html" class="event-card" aria-label="阅读 ${escape(e.titleZh)}"><img class="event-image" src="assets/${e.image}" alt="${e.kind==='event'?escape(e.titleZh)+'的原书角色插画':'篇章装饰'}" width="118" height="146" loading="lazy"><div class="event-copy"><span class="event-category">${escape(e.group)} · ${e.categoryLabel}</span><h3 class="event-title" lang="ja">${ruby(e.title)}</h3><p class="event-description">${escape(e.description)}</p><div class="event-meta"><span>原书 p.${e.pages.join('–')}</span><span>${e.duration}</span><span>日中对照</span>${e.sourceNote?'<span>整理说明</span>':''}</div></div><div class="card-action" aria-hidden="true"><span class="card-arrow">↗</span><span class="card-read-label">阅读</span></div></a></article>`).join('');
    $('empty-state').hidden=shown.length>0;
    $('result-status').textContent=`${shown.length} 篇阅读 · 按原书顺序${shown.length>PAGE_SIZE?` · 第 ${page+1}/${Math.ceil(shown.length/PAGE_SIZE)} 页`:''}`;
    const pages=Math.ceil(shown.length/PAGE_SIZE);
    $('catalog-pagination').innerHTML=pages>1?`<button type="button" data-page="${page-1}" ${page===0?'disabled':''}>← 上一页</button><span>${page+1} / ${pages}</span><button type="button" data-page="${page+1}" ${page===pages-1?'disabled':''}>下一页 →</button>`:'';
  }
  $('chapter-events').addEventListener('click',event=>{const b=event.target.closest('[data-chapter]');if(!b)return;chapter=Number(b.dataset.chapter);page=0;$('chapter-events').querySelectorAll('button').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b));});renderEvents();});
  $('catalog-pagination').addEventListener('click',event=>{const b=event.target.closest('[data-page]');if(!b)return;page=Number(b.dataset.page);renderEvents();$('catalog').scrollIntoView({block:'start'});});
  ['search','category'].forEach(id=>$(id).addEventListener(id==='search'?'input':'change',()=>{page=0;renderEvents();}));
  $('reset-search').addEventListener('click',()=>{$('search').value='';$('category').value='all';$('chapter-events').querySelector('[data-chapter="-1"]').click();$('search').focus();});
  function stopAudio(){$('reader-audio').pause();}
  function openReader(event){
    stopAudio();currentEvent=event;
    $('reader-meta').textContent=`${event.kind==='column'?'专栏':`AD ${event.year}`} · ${event.group} · 原书 p.${event.pages.join('–')}`;
    $('reader-title').innerHTML=ruby(event.title);$('reader-subtitle').innerHTML=ruby(event.subtitle);
    $('reader-title-zh').textContent=[event.titleZh,event.subtitleZh].filter(Boolean).join(' · ');
    $('reader-illustration').src=`assets/${event.image}`;$('reader-illustration').alt=event.titleZh;
    $('reader-body-heading').innerHTML=event.bodyHeading?`<h3 lang="ja">${ruby(event.bodyHeading)}</h3><p class="translation">${escape(event.bodyHeadingZh)}</p>`:'';
    $('reader-paragraphs').innerHTML=event.paragraphs.map(p=>`<div class="paragraph-pair">${p.heading?`<h3 lang="ja">${ruby(p.heading)}</h3><p class="translation">${escape(p.headingZh)}</p>`:''}<p class="paragraph-ja" lang="ja">${ruby(p.ja)}</p><p class="paragraph-zh translation">${escape(p.zh)}</p></div>`).join('');
    $('reader-source-note').hidden=!event.sourceNote;$('reader-source-note').open=false;$('reader-source-note').querySelector('p').innerHTML=escape(event.sourceNote||'')+(event.sourceReferences||[]).map(r=>`<br><a href="${escape(r.url)}">${escape(r.title)}</a>`).join('');
    $('download-article').href=`translations/${event.stem}.md`;$('download-audio').href=event.audio;
    $('reader-audio').src=event.audio;$('reader-audio').playbackRate=Number($('audio-speed').value);
    $('open-recording').href=`recording.html#${event.id}`;$('open-permalink').href=`readings/${event.stem}.html`;
    $('previous-event').disabled=events.indexOf(event)===0;$('next-event').disabled=events.indexOf(event)===events.length-1;
    if(!reader.open){readerAnchor=document.activeElement;reader.showModal();document.body.classList.add('reader-open');$('close-reader').focus({preventScroll:true});}
    $('reader-scroll').scrollTop=0;document.title=`${event.titleZh} · 日本史年表 | EverJapan`;
  }
  function finishClosing(){stopAudio();if(reader.open)reader.close();document.body.classList.remove('reader-open');document.title='日本史年表 · 读历史，学日语 | EverJapan';if(readerAnchor?.isConnected)readerAnchor.focus({preventScroll:true});currentEvent=null;}
  function closeReader(){if(location.hash.startsWith('#read-'))history.replaceState(null,'',`${location.pathname}${location.search}${readOrigin}`);finishClosing();}
  function syncHash(){const e=events.find(x=>location.hash===`#read-${x.id}`);if(e)openReader(e);else if(reader.open)finishClosing();}
  document.addEventListener('click',e=>{if(e.target.closest('a[href^="#read-"]')&&!reader.open)readOrigin=location.hash.startsWith('#read-')?'#catalog':location.hash;});
  $('start-reading').addEventListener('click',()=>{location.href=`readings/${events[0].stem}.html`;});
  $('close-reader').addEventListener('click',closeReader);reader.addEventListener('cancel',e=>{e.preventDefault();closeReader();});
  reader.addEventListener('click',e=>{if(e.target!==reader)return;const r=reader.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeReader();});
  [['previous-event',-1],['next-event',1]].forEach(([id,step])=>$(id).addEventListener('click',()=>{const next=events[events.indexOf(currentEvent)+step];if(next)location.hash=`read-${next.id}`;}));
  [['toggle-kana','hide-kana'],['toggle-zh','hide-zh']].forEach(([id,cls])=>$(id).addEventListener('click',()=>{$(id).setAttribute('aria-pressed',String(!reader.classList.toggle(cls)));}));
  $('audio-speed').addEventListener('change',()=>{$('reader-audio').playbackRate=Number($('audio-speed').value);});
  window.addEventListener('pagehide',stopAudio);window.addEventListener('hashchange',syncHash);renderEvents();syncHash();
})();
