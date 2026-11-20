const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { parseHTML } = require('linkedom');
const root = require('node:path').resolve(__dirname, '..');

function setup(storage = new Map(), options = {}) {
  const { window: domWindow, document } = parseHTML(fs.readFileSync(root + '/recording.html', 'utf8'));
  const window = { Event: domWindow.Event, addEventListener: domWindow.addEventListener, dispatchEvent: domWindow.dispatchEvent };
  const $ = id => document.getElementById(id);
  let rect = { left: 160, top: 90, width: 960, height: 540 };
  const captures = new Set();
  $('annotation-layer').getBoundingClientRect = () => rect;
  $('annotation-layer').setPointerCapture = id => captures.add(id);
  $('annotation-layer').hasPointerCapture = id => captures.has(id);
  $('annotation-layer').releasePointerCapture = id => captures.delete(id);
  const localStorage = {
    getItem(key) { if (options.denyRead) throw Error('storage blocked'); return storage.get(key) || null; },
    setItem(key, value) { if (options.denyWrite) throw Error('quota'); storage.set(key, value); },
    removeItem(key) { if (options.denyWrite) throw Error('quota'); storage.delete(key); },
  };
  Object.defineProperty(window, 'localStorage', { value: localStorage });
  let previous = 0, next = 0;
  vm.runInContext(fs.readFileSync(root + '/annotations.js', 'utf8'), vm.createContext({ window, document }));
  const controller = window.createHistoryAnnotations({ previous: () => previous++, next: () => next++ });
  const page = (id = '012/reading/1', identity = '卑弥呼は邪馬台国の女王です。', index = 1) => controller.setPage(id, identity, index, 4);
  page();
  function dispatch(target, type, fields = {}) {
    const event = new window.Event(type, { bubbles: true, cancelable: true });
    Object.assign(event, fields);
    target.dispatchEvent(event);
    return event;
  }
  const click = id => dispatch(typeof id === 'string' ? $(id) : id, 'click');
  const key = (key, fields = {}, target = document) => dispatch(target, 'keydown', { key, ...fields });
  const pointer = (type, x, y, fields = {}) => dispatch($('annotation-layer'), type, {
    pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0,
    clientX: rect.left + x * rect.width / 1920, clientY: rect.top + y * rect.height / 1080, ...fields,
  });
  const draw = (points, fields = {}) => {
    pointer('pointerdown', ...points[0], fields);
    for (const p of points.slice(1)) pointer('pointermove', ...p, fields);
    pointer('pointerup', ...points[points.length - 1], fields);
  };
  return { $, window, document, storage, page, key, click, pointer, draw, captures,
    paths: () => [...$('annotation-ink').children], resize: value => { rect = value; },
    previous: () => previous, next: () => next };
}

const a = setup();
a.draw([[100, 100], [200, 100]]);
assert.equal(a.paths().length, 0, 'reading mode never draws');
a.key('p');
assert.equal(a.$('annotation-tools').hidden, false);
assert.equal(a.$('recording-annotations').getAttribute('aria-pressed'), 'true');
for (const fields of [{ button: 2 }, { pointerType: 'touch' }, { isPrimary: false }]) {
  a.draw([[100, 100], [200, 100]], fields);
}
assert.equal(a.paths().length, 0, 'right click, palms and additional pointers are ignored');
a.pointer('pointerdown', 100, 200);
assert.ok(a.captures.has(1), 'capture keeps a stroke intact when the pointer leaves the layer');
a.pointer('pointermove', 300, 400, { pointerId: 2 });
a.pointer('pointermove', 200, 200);
a.pointer('pointerup', 300, 200);
assert.equal(a.captures.size, 0);
assert.equal(a.paths().length, 1);
const saved = () => JSON.parse([...a.storage.values()][0]);
assert.deepEqual(saved()[0].points, [[100, 200], [200, 200], [300, 200]], 'scaled coordinates exclude letterbox offsets');
assert.equal(a.$('annotation-undo').disabled, false);
const firstPath = a.paths()[0].getAttribute('d');
a.resize({ left: 0, top: 180, width: 1920, height: 1080 });
assert.equal(a.paths()[0].getAttribute('d'), firstPath, 'resize keeps vector coordinates');
a.click(a.document.querySelector('[data-ink="#336ca3"]'));
Object.defineProperty(a.$('annotation-size'), 'value', { value: '9' });
a.$('annotation-size').dispatchEvent(new a.window.Event('change'));
a.draw([[400, 400], [450, 450]], { pointerType: 'pen', pressure: .4 });
assert.equal(saved()[1].color, '#336ca3');
assert.equal(saved()[1].width, 9);
a.key('z', { metaKey: true });
assert.equal(a.paths().length, 1);
a.key('z', { ctrlKey: true, shiftKey: true });
assert.equal(a.paths().length, 2);
a.key('e');
a.draw([[240, 100], [240, 300]]);
assert.equal(a.paths().length, 1, 'a fast eraser drag crossing a stroke erases the whole stroke');
assert.equal(saved()[0].color, '#336ca3');
a.click('annotation-undo');
assert.equal(a.paths().length, 2, 'erasing is reversible');
a.click('annotation-clear');
assert.equal(a.paths().length, 0);
assert.equal(a.storage.size, 0, 'clearing removes persisted ink for this page');
a.click('annotation-undo');
assert.equal(a.paths().length, 2, 'clearing is reversible');
a.page('012/reading/2', '次の文です。', 2);
assert.equal(a.paths().length, 0, 'no ink leaks into another slide');
assert.equal(a.$('annotation-undo').disabled, true, 'each slide has its own undo history');
a.key('b');
a.draw([[800, 200], [900, 300]]);
assert.equal(a.storage.size, 2);
a.page();
assert.equal(a.paths().length, 2, 'returning to a slide restores its annotations');
const reloaded = setup(a.storage);
assert.equal(reloaded.paths().length, 2, 'annotations survive a page reload');
assert.equal(reloaded.$('annotation-tools').hidden, true, 'saved ink is visible without enabling drawing');
reloaded.page('012/reading/1', '変更した本文。');
assert.equal(reloaded.paths().length, 0, 'changed source text cannot inherit misplaced old notes');
reloaded.page();
assert.equal(reloaded.paths().length, 2);
a.click('annotation-hide');
assert.equal(a.$('annotation-dock').hidden, true);
a.draw([[1000, 500]]);
assert.equal(a.paths().length, 3, 'hiding tools still allows handwriting, including a dot');
a.key('h');
assert.equal(a.$('annotation-dock').hidden, false);
a.key('p');
assert.equal(a.$('annotation-tools').hidden, true);
assert.equal(a.paths().length, 3, 'turning drawing off preserves visible ink');
Object.defineProperty(a.document, 'fullscreenElement', { value: a.$('video-stage'), configurable: true });
a.key('z', { metaKey: true });
assert.equal(a.paths().length, 2, 'fullscreen supports undo even when drawing mode is off');
a.key('z', { metaKey: true, shiftKey: true });
assert.equal(a.paths().length, 3);
const event = a.key('p', {}, a.$('annotation-size'));
assert.equal(event.defaultPrevented, false, 'typing in a form control does not activate shortcuts');
a.click('annotation-next'); a.click('annotation-previous');
assert.equal(a.next(), 1); assert.equal(a.previous(), 1);
a.page('012/opening/0', 'タイトル', 0);
assert.equal(a.$('annotation-previous').disabled, true);
a.page('012/ending/3', 'まとめ', 3);
assert.equal(a.$('annotation-next').disabled, true);

const b = setup();
b.key('p');
b.pointer('pointerdown', 100, 100, { pointerType: 'pen' });
b.pointer('pointermove', 200, 100, {
  getCoalescedEvents: () => [{ clientX: 235, clientY: 140 }, { clientX: 260, clientY: 140 }],
});
b.pointer('pointercancel', 200, 100);
assert.equal(b.storage.size, 1, 'a cancelled pointer retains and saves the completed ink');
assert.deepEqual(JSON.parse([...b.storage.values()][0])[0].points, [[100, 100], [150, 100], [200, 100]], 'coalesced pencil events preserve intermediate points');
b.pointer('pointerdown', 500, 500);
b.pointer('pointermove', 550, 550);
b.page('012/reading/2', '次の文です。', 2);
assert.equal(b.paths().length, 0);
b.page();
assert.equal(b.paths().length, 2, 'navigation finishes the active stroke before changing pages');
b.draw([[150, 50], [150, 150]], { pointerType: 'pen', button: 5 });
assert.equal(b.paths().length, 1, 'a stylus eraser button works while the pen tool is selected');
b.pointer('pointerdown', -100, -100);
b.pointer('pointerup', 2200, 1400);
const last = JSON.parse([...b.storage.values()][0]).at(-1);
assert.deepEqual(last.points, [[0, 0], [1920, 1080]], 'out-of-bounds capture stays within the video canvas');

const c = setup(new Map(), { denyRead: true, denyWrite: true });
c.key('p'); c.draw([[100, 100], [200, 100]]);
assert.equal(c.paths().length, 1, 'notes still work in memory if storage is blocked');
assert.match(c.$('annotation-status').textContent, /未能保存/);
c.click('annotation-undo'); assert.equal(c.paths().length, 0);
c.click('annotation-redo'); assert.equal(c.paths().length, 1);
c.page('012/reading/2', '次の文です。', 2); c.page();
assert.equal(c.paths().length, 1);
assert.match(c.$('annotation-status').textContent, /未能保存/, 'save failures remain attached to the affected page');
const quota = setup(new Map(), { denyWrite: true });
quota.key('p'); quota.draw([[10, 10], [20, 20]]);
assert.match(quota.$('annotation-status').textContent, /未能保存/);
quota.page('012/reading/2', '次の文です。', 2);
assert.doesNotMatch(quota.$('annotation-status').textContent, /未能保存/);
quota.page();
assert.equal(quota.paths().length, 1);
assert.match(quota.$('annotation-status').textContent, /未能保存/, 'another readable page cannot hide an earlier quota failure');

const malicious = new Map(a.storage);
const firstKey = [...malicious.keys()][0];
malicious.set(firstKey, JSON.stringify([
  { color: '<script>', width: 5, points: [[1, 1]] },
  { color: '#bd463c', width: -1, points: [[1, 1]] },
  { color: '#bd463c', width: 5, points: [[null, 1]] },
  { color: '#bd463c', width: 5, points: [[12, 34]] },
]));
const safe = setup(malicious);
assert.equal(safe.paths().length, 1, 'only valid vector strokes are loaded from storage');
assert.equal(safe.paths()[0].getAttribute('d'), 'M12 34l.01 0');
console.log('PASS: mouse/pen input, palm rejection, scaled coordinates, coalesced events, eraser, undo/redo, clear, per-slide persistence, reload, source changes, hidden tools, navigation, cancellation and storage failures.');
