const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {parseHTML}=require('linkedom');
const root=require('node:path').resolve(__dirname,'..');
function setup(file,script){
 const {window,document}=parseHTML(fs.readFileSync(root+'/'+file,'utf8'));let hash='';
 const location={pathname:'/japanese-history-timeline/'+file,search:'',get hash(){return hash},set hash(v){hash=v.startsWith('#')?v:'#'+v;window.dispatchEvent(new window.Event('hashchange'));}};
 const history={replaceState(s,t,url){hash=url.includes('#')?'#'+url.split('#')[1]:'';}};
 document.querySelectorAll('select').forEach(el=>{let value=el.querySelector('[selected]')?.getAttribute('value')||el.querySelector('option')?.getAttribute('value')||'';Object.defineProperty(el,'value',{get:()=>value,set:v=>{value=String(v);},configurable:true});});
 document.querySelectorAll('audio').forEach(el=>{el.pause=()=>{el.pausedByTest=true;};});
 const dialog=document.getElementById('reader');if(dialog){Object.defineProperty(dialog,'open',{get(){return this.hasAttribute('open');}});dialog.showModal=()=>dialog.setAttribute('open','');dialog.close=()=>dialog.removeAttribute('open');}
 window.HTMLElement.prototype.scrollIntoView=()=>{};
 window.HTMLElement.prototype.getBoundingClientRect=()=>({width:1420,height:798.75,left:0,top:0,right:1420,bottom:798.75});
 const notes=new Map();window.localStorage={getItem:key=>notes.get(key)||null,setItem:(key,value)=>notes.set(key,value),removeItem:key=>notes.delete(key)};
 const context=vm.createContext({window,document,location,history,console});vm.runInContext(fs.readFileSync(root+'/data.js','utf8'),context);if(script==='recording.js')vm.runInContext(fs.readFileSync(root+'/annotations.js','utf8'),context);vm.runInContext(fs.readFileSync(root+'/'+script,'utf8'),context);
 const $=id=>document.getElementById(id),click=el=>el.dispatchEvent(new window.Event('click',{bubbles:true}));
 return {window,document,location,$,click,events:window.HISTORY_EVENTS};
}
const m=setup('index.html','app.js');
assert.equal(m.document.querySelectorAll('.event-row').length,12,'catalogue paginates');
assert.equal(m.document.querySelectorAll('[data-chapter]').length,7);
m.click(m.document.querySelector('[data-page="1"]'));assert.match(m.$('result-status').textContent,/第 2\//);
m.click(m.document.querySelector('[data-chapter="4"]'));assert.equal(m.document.querySelectorAll('.event-row').length,3,'columns');
m.$('search').value='不存在的检索结果';m.$('search').dispatchEvent(new m.window.Event('input'));assert.equal(m.$('empty-state').hidden,false);
m.click(m.$('reset-search'));assert.equal(m.document.querySelectorAll('.event-row').length,12);
m.$('search').value='卑弥呼';m.$('search').dispatchEvent(new m.window.Event('input'));assert.ok(m.document.querySelectorAll('.event-row').length>0,'full-body search');m.click(m.$('reset-search'));
m.$('category').value='war';m.$('category').dispatchEvent(new m.window.Event('change'));assert.ok(m.document.querySelectorAll('.event-row').length>0);assert.match(m.document.querySelector('.event-category').textContent,/战争/);m.click(m.$('reset-search'));
m.click(m.$('start-reading'));assert.equal(m.location.href,'readings/'+m.events[0].stem+'.html');m.location.hash='#read-'+m.events[0].id;assert.equal(m.$('reader').open,true);assert.equal(m.$('previous-event').disabled,true);
m.click(m.$('toggle-kana'));assert.ok(m.$('reader').classList.contains('hide-kana'));assert.ok(!m.$('reader').classList.contains('hide-zh'));m.click(m.$('toggle-zh'));assert.ok(m.$('reader').classList.contains('hide-zh'));
for(const e of m.events){m.location.hash='#read-'+e.id;assert.equal(m.document.querySelectorAll('.paragraph-pair').length,e.paragraphs.length,e.stem);assert.equal(m.$('reader-audio').src,e.audio);assert.equal(m.$('download-article').getAttribute('href'),'translations/'+e.stem+'.md');assert.equal(m.$('open-recording').getAttribute('href'),'recording.html#'+e.id);assert.equal(m.$('reader-source-note').hidden,!e.sourceNote);}
assert.equal(m.$('next-event').disabled,true);m.click(m.$('close-reader'));assert.equal(m.$('reader').open,false);assert.equal(m.$('reader-audio').pausedByTest,true);
const r=setup('recording.html','recording.js');let totalSentences=0;
const pageImages=(doc,base,e)=>assert.deepEqual(
 [...doc.querySelectorAll('#book-spread img')].map(img=>img.getAttribute('src')),
 Array.from(e.pages,page=>base+'assets/book-pages/'+String(page).padStart(3,'0')+'.webp')
);
const strip=t=>t.replace(/\[([^\[\]|]+)\|([^\[\]|]+)\]/g,'$1');
for(const e of r.events){
 r.location.hash=e.id;
 const sentences=e.paragraphs.flatMap(p=>p.sentences),rows=[...r.$('progress-lines').querySelectorAll('.reading-line')];
 const headings=e.pages.length===2
  ? [{key:'second-page-heading',ja:e.secondPageHeading,zh:e.secondPageHeadingZh}]
  : [{key:'title',ja:e.title,zh:e.titleZh},...(e.subtitle?[{key:'subtitle',ja:e.subtitle,zh:e.subtitleZh}]:[])];
 if(e.bodyHeading)headings.push({key:'body-heading',ja:e.bodyHeading,zh:e.bodyHeadingZh});
 let bodyLine=0;
 const steps=[...headings,...e.paragraphs.flatMap((p,i)=>[
  ...(p.heading?[{key:'heading-'+(i+1),ja:p.heading,zh:p.headingZh}]:[]),
  ...p.sentences.map(sentence=>({...sentence,key:String(++bodyLine)})),
 ])];
 assert.equal(rows.length,steps.length,e.stem);
 assert.equal(r.$('progress-lines').querySelector('.is-current').dataset.line,'0');
 assert.equal(r.$('video-chapter').textContent,e.group);
 pageImages(r.document,'',e);
 assert.equal(r.$('slide-select').querySelectorAll('option').length,steps.length);
 rows.forEach((row,i)=>{const ja=row.querySelector('.line-ja').cloneNode(true);ja.querySelectorAll('rt,rp').forEach(x=>x.remove());assert.equal(ja.textContent,strip(steps[i].ja));assert.equal(row.querySelector('.line-zh').textContent,steps[i].zh);});
 steps.forEach((step,i)=>{r.location.hash=e.id+'/'+step.key;assert.equal(r.$('progress-lines').querySelectorAll('.reading-line:not([hidden])').length,steps.length);assert.equal(r.$('progress-lines').querySelectorAll('[aria-current=step]').length,1);assert.equal(r.$('progress-lines').querySelector('.is-current').dataset.line,String(i));});
 assert.equal(r.$('slide-next').disabled,true);assert.equal(r.$('reader-audio').getAttribute('src'),e.audio);totalSentences+=sentences.length;
 const standalone=parseHTML(fs.readFileSync(root+'/readings/'+e.stem+'.html','utf8')).document;
 assert.equal(standalone.body.dataset.eventId,e.id,'permalink starts with its own article');
 assert.equal(standalone.querySelectorAll('#progress-lines .reading-line:not([hidden])').length,steps.length);
 assert.equal(standalone.querySelector('.sentence-reader'),null);
 pageImages(standalone,'../',e);
 for(const file of e.pages)assert.ok(fs.existsSync(root+'/assets/book-pages/'+String(file).padStart(3,'0')+'.webp'));
}
r.click(r.$('recording-zh'));assert.ok(r.$('video-canvas').classList.contains('hide-zh'));assert.ok(!r.$('video-canvas').classList.contains('hide-kana'));r.click(r.$('recording-kana'));assert.ok(r.$('video-canvas').classList.contains('hide-kana'));
r.location.hash=r.events[0].id;const key=new r.window.Event('keydown',{bubbles:true,cancelable:true});key.key='ArrowDown';r.document.dispatchEvent(key);assert.ok(key.defaultPrevented);assert.ok(r.location.hash.endsWith('/body-heading'));
r.location.hash=r.events[0].id+'/2';
r.click(r.$('recording-annotations'));
const layer=r.$('annotation-layer');layer.getBoundingClientRect=()=>({width:960,height:540,left:100,top:80});
for(const [type,x] of [['pointerdown',200],['pointermove',300],['pointerup',400]]){const event=new r.window.Event(type,{bubbles:true,cancelable:true});Object.assign(event,{pointerId:1,pointerType:'pen',button:0,isPrimary:true,clientX:x,clientY:180});layer.dispatchEvent(event);}
assert.equal(r.$('annotation-ink').children.length,1,'recording page supports writing on the actual slide');
r.click(r.$('annotation-next'));assert.ok(r.location.hash.endsWith('/3'));assert.equal(r.$('annotation-ink').children.length,0);
r.click(r.$('annotation-previous'));assert.ok(r.location.hash.endsWith('/2'));assert.equal(r.$('annotation-ink').children.length,1,'fullscreen toolbar navigation restores ink');
r.click(r.$('recording-kana'));r.click(r.$('recording-zh'));assert.equal(r.$('annotation-ink').children.length,1,'language toggles preserve annotations');
r.click(r.$('recording-annotations'));assert.equal(r.$('annotation-tools').hidden,true);assert.equal(r.$('annotation-ink').children.length,1);
for(const x of [m,r]){const ids=[...x.document.querySelectorAll('[id]')].map(el=>el.id);assert.equal(ids.length,new Set(ids).size);}
console.log(`PASS: catalogue, pagination, chapter/topic filters, search, all ${m.events.length} readers and permalinks, source pages, audio controls, independent language switches and ${totalSentences} aligned sentence rows.`);

const keyboard=(key,target=r.document)=>{const e=new r.window.Event('keydown',{bubbles:true,cancelable:true});e.key=key;target.dispatchEvent(e);return e;};
r.location.hash=r.events[0].id;
keyboard('ArrowUp');assert.equal(r.$('progress-lines').querySelector('.is-current').dataset.line,'0','first-line boundary');
keyboard('End');assert.equal(r.$('slide-next').disabled,true);const lastHash=r.location.hash;keyboard('ArrowDown');assert.equal(r.location.hash,lastHash,'last-line boundary');
keyboard('Home');keyboard('ArrowDown',r.$('recording-event'));assert.equal(r.$('progress-lines').querySelector('.is-current').dataset.line,'0','native form keys do not move the reading');
keyboard('ArrowDown');keyboard('ArrowDown');keyboard('ArrowUp');assert.equal(r.$('progress-lines').querySelector('.is-current').dataset.line,'1');
const spread=[...r.$('book-spread').querySelectorAll('img')];
assert.ok(r.location.hash.endsWith('/body-heading'));
keyboard('ArrowRight');assert.ok(r.location.hash.endsWith('/1'));
assert.deepEqual([...r.$('book-spread').querySelectorAll('img')],spread,'switching focus leaves both images in place');
r.location.hash=r.events[0].id+'/nonsense';assert.equal(r.$('progress-lines').querySelector('.is-current').dataset.line,'0');
const permalink=setup('readings/'+m.events[20].stem+'.html','recording.js');assert.equal(permalink.$('recording-event').value,m.events[20].id);pageImages(permalink.document,'../',m.events[20]);
console.log('PASS: up/down, first/last boundaries, ignored form keys, fixed book spread, single highlighted bilingual row and direct permalink initialization.');
