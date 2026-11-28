import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/components/header/Search.astro', import.meta.url), 'utf8');
const script = source.match(/<script is:inline>([\s\S]*?)<\/script>/)[1];
function element() {
  const listeners = {};
  const classes = new Set();
  return {
    listeners, dataset: {}, value: '', hidden: true, attributes: {}, isConnected: true,
    innerHTML: '', textContent: '',
    classList: { add: x => classes.add(x), remove: x => classes.delete(x), contains: x => classes.has(x) },
    addEventListener(name, fn) { listeners[name] = fn; },
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; },
    contains(target) { return target === this; },
    focus() {},
  };
}
function harness(lang = 'it') {
  const toggle = element(), bar = element(), input = element(), close = element(), results = element(), overlay = element();
  const wrapper = element(), trigger = element(), body = element(), root = element();
  wrapper.dataset = { lang, routeConfig: JSON.stringify({ articles: { segments: { article: 'articles' }, basePath: lang === 'en' ? '/en' : '', fallback: 'articles' }, platforms: { basePath: '/platforms', segments: {} } }) };
  const nodes = { '.search-toggle': toggle, '.search-bar': bar, '.search-close': close, input, '.search-results': results };
  wrapper.querySelector = s => nodes[s];
  const doc = { activeElement: trigger, body, documentElement: root, listeners: {}, querySelector: s => s === '.search-wrapper' ? wrapper : overlay,
    addEventListener(name, fn) { this.listeners[name] = fn; } };
  body.append = e => { e.parentElement = body; };
  input.focus = () => { doc.activeElement = input; };
  trigger.focus = () => { doc.activeElement = trigger; };
  const timers = new Map(); let nextTimer = 0; const pending = [];
  const setTimeout = (fn, ms) => { timers.set(++nextTimer, { fn, ms }); return nextTimer; };
  const clearTimeout = id => timers.delete(id);
  vm.runInNewContext(script, { document: doc, window: { setTimeout, clearTimeout }, setTimeout, clearTimeout,
    requestAnimationFrame: fn => fn(), console: { error() {} },
    fetch: () => new Promise(resolve => pending.push(resolve)),
  });
  const flush = ms => { const jobs = [...timers].filter(([,t]) => t.ms === ms); for (const [id,t] of jobs) { timers.delete(id); t.fn(); } };
  const type = query => { input.value = query; input.listeners.input(); flush(200); };
  const open = () => toggle.listeners.click({ stopPropagation() {} });
  const tick = () => new Promise(resolve => setImmediate(resolve));
  return { toggle, bar, input, results, overlay, trigger, doc, pending, type, open, flush, tick, close: () => close.listeners.click({ stopPropagation() {} }) };
}
const data = { articles: [
  { title: 'Amiga italiano', slug: 'amiga-it', language: 'it', type: 'article' },
  { title: 'Amiga English', slug: 'amiga-en', language: 'en', type: 'article' },
  { title: 'Sega italiano', slug: 'sega-it', language: 'it', type: 'article' },
], platforms: [] };
const respond = (resolve, ok = true) => resolve({ ok, json: async () => data });
for (const lang of ['it', 'en']) test(`search ${lang}: localized results, cached index and focus restoration`, async () => {
  const h = harness(lang); h.open(); h.type('amiga'); respond(h.pending[0]); await h.tick();
  assert.match(h.results.innerHTML, new RegExp(lang === 'it' ? 'amiga-it' : 'amiga-en'));
  assert.doesNotMatch(h.results.innerHTML, new RegExp(lang === 'it' ? 'amiga-en' : 'amiga-it'));
  h.type('sega'); await h.tick(); assert.equal(h.pending.length, 1);
  assert.equal(h.bar.parentElement, h.doc.body); assert.equal(h.overlay.parentElement, h.doc.body);
  h.close(); assert.equal(h.doc.activeElement, h.trigger); assert.equal(h.bar.attributes['aria-hidden'], 'true');
});
test('search shares in-flight index and renders only the latest query', async () => {
  const h = harness(); h.open(); h.type('amiga'); h.type('sega');
  assert.equal(h.pending.length, 1); respond(h.pending[0]); await h.tick();
  assert.match(h.results.innerHTML, /sega-it/); assert.doesNotMatch(h.results.innerHTML, /amiga-it/);
});
test('search does not repopulate results after Escape/close or a shortened query', async () => {
  for (const action of ['close', 'shorten']) {
    const h = harness(); h.open(); h.type('amiga');
    if (action === 'close') h.close(); else h.type('a');
    respond(h.pending[0]); await h.tick();
    assert.equal(h.results.classList.contains('active'), false);
    assert.doesNotMatch(h.results.innerHTML, /amiga-it/);
  }
});
test('search service failure is distinct from no results and can retry', async () => {
  const h = harness(); h.open(); h.type('amiga'); respond(h.pending[0], false); await h.tick();
  assert.match(h.results.textContent, /temporaneamente non disponibile/);
  h.type('amiga'); assert.equal(h.pending.length, 2); respond(h.pending[1]); await h.tick();
  assert.match(h.results.innerHTML, /amiga-it/);
});

test('sidebar search opens after typing, respects composition/blur and keeps Enter', async () => {
  const sidebar = await readFile(new URL('../src/components/article/ArticleDesktopSidebar.astro', import.meta.url), 'utf8');
  const bridge = sidebar.slice(sidebar.indexOf("  document.querySelectorAll('[data-article-sidebar-search]')"), sidebar.lastIndexOf('</script>'));
  class Input { constructor() { Object.assign(this, element()); } dispatchEvent(e) { this.listeners[e.type]?.(e); } }
  class Button { constructor() { Object.assign(this, element()); this.clicks = 0; } click() { this.clicks++; this.attributes['aria-expanded'] = 'true'; } getAttribute(k) { return this.attributes[k]; } }
  const input = new Input(), modalInput = new Input(), toggle = new Button(), field = element(), form = element();
  form.querySelector = s => s === 'input' ? input : field;
  const timers = new Map(); let id = 0;
  const context = { HTMLInputElement: Input, HTMLButtonElement: Button, Event,
    window: { setTimeout(fn) { timers.set(++id, fn); return id; }, clearTimeout(id) { timers.delete(id); } },
    document: { querySelectorAll: () => [form], querySelector: s => s === '.site-header .search-toggle' ? toggle : modalInput } };
  vm.runInNewContext(bridge, context);
  const type = (value, isComposing = false) => { input.value = value; input.listeners.input({ isComposing }); };
  const flush = () => { const jobs = [...timers.values()]; timers.clear(); jobs.forEach(fn => fn()); };
  type('a'); flush(); assert.equal(toggle.clicks, 0);
  type('am', true); flush(); assert.equal(toggle.clicks, 0);
  type('amiga'); flush(); assert.equal(toggle.clicks, 1); assert.equal(modalInput.value, 'amiga');
  type('sega'); input.listeners.blur(); flush(); assert.equal(modalInput.value, 'amiga');
  form.listeners.submit({ preventDefault() {} }); assert.equal(modalInput.value, 'sega'); assert.equal(toggle.clicks, 1);
});
