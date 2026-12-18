// Tests for app.js, run against the real index.html in jsdom with Mixcloud's
// API faked. `npm test`. jsdom does layout-free DOM only, so these check
// behaviour (what lands in the DOM, what the player loads), never looks.

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..');
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
  .replace('<script src="app.js" defer></script>', '');
const APP = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');

function ep(i, extra) {
  return Object.assign({
    key: `/RiversRuleRadio/ep-${i}/`,
    url: `https://www.mixcloud.com/RiversRuleRadio/ep-${i}/`,
    name: `Episode ${i}`,
    created_time: '2026-07-30T18:02:11Z',
    audio_length: 3511,
    play_count: 25,
    tags: [{ name: 'House' }],
    pictures: { '320wx320h': `https://thumbnailer.mixcloud.com/unsafe/320x320/ep-${i}`, large: 'x' },
  }, extra);
}

// pages: array of API bodies, served in order; or a function(url) -> Response-ish
function page(fetchImpl) {
  const dom = new JSDOM(HTML, { runScripts: 'outside-only', url: 'https://www.riversruleradio.net/' });
  const w = dom.window;
  const calls = [];
  w.fetch = (url) => { calls.push(url); return Promise.resolve(fetchImpl(url, calls.length)); };
  w.eval(APP);
  return { w, doc: w.document, calls };
}
const ok = (body) => ({ ok: true, status: 200, json: () => Promise.resolve(body) });
const settle = () => new Promise((r) => setTimeout(r, 20));

test('hhmm and pretty match build.py', async () => {
  const { w } = page(() => ok({ data: [] }));
  const R = w.RRR;
  assert.strictEqual(R.hhmm(3511), '59 min');
  assert.strictEqual(R.hhmm(5400), '1:30');
  assert.strictEqual(R.hhmm(3600 * 2 + 5 * 60), '2:05');
  assert.strictEqual(R.hhmm(0), '');
  assert.strictEqual(R.hhmm(null), '');
  assert.strictEqual(R.pretty('2026-07-30T18:02:11Z'), '30 JUL 26');
  assert.strictEqual(R.pretty('2026-01-05T00:00:00Z'), '5 JAN 26');
  // late-evening UTC must not slip a day in a western time zone
  assert.strictEqual(R.pretty('2026-12-02T03:55:29Z'), '2 DEC 26');
  assert.strictEqual(R.pretty(''), '');
});

test('renders one card per episode with the right pieces', async () => {
  const { doc } = page(() => ok({ data: [ep(1), ep(2, { play_count: 1, tags: [] })] }));
  await settle();
  const cards = doc.querySelectorAll('#archive .show');
  assert.strictEqual(cards.length, 2);
  assert.strictEqual(doc.getElementById('archive-count').textContent, '2 episodes');
  const c = cards[0];
  assert.strictEqual(c.querySelector('.show-play').textContent, 'Episode 1');
  assert.strictEqual(c.querySelector('.show-date').textContent, '30 JUL 26');
  assert.strictEqual(c.querySelector('.show-dur').textContent, '59 min');
  assert.strictEqual(c.querySelector('.show-plays').textContent, '25 plays');
  assert.strictEqual(c.querySelector('img').src, 'https://thumbnailer.mixcloud.com/unsafe/320x320/ep-1');
  assert.strictEqual(c.querySelector('a').href, 'https://www.mixcloud.com/RiversRuleRadio/ep-1/');
  assert.strictEqual(c.querySelectorAll('.tag').length, 1);
  // singular, and no empty tag row
  assert.strictEqual(cards[1].querySelector('.show-plays').textContent, '1 play');
  assert.strictEqual(cards[1].querySelector('.show-tags'), null);
  assert.strictEqual(doc.querySelector('.archive-status'), null, 'loading line is cleared');
});

test('a title is text, never markup', async () => {
  const { doc } = page(() => ok({ data: [ep(1, { name: '<img src=x onerror=alert(1)>Bad', tags: [{ name: '<b>t</b>' }] })] }));
  await settle();
  const c = doc.querySelector('.show');
  assert.strictEqual(c.querySelector('.show-play').textContent, '<img src=x onerror=alert(1)>Bad');
  assert.strictEqual(c.querySelectorAll('img').length, 1, 'only the cover image exists');
  assert.strictEqual(c.querySelector('b'), null);
});

test('follows paging.next until it runs out', async () => {
  const { doc, calls } = page((url, n) => n === 1
    ? ok({ data: [ep(1), ep(2)], paging: { next: 'https://api.mixcloud.com/next-page' } })
    : ok({ data: [ep(3)], paging: {} }));
  await settle();
  assert.deepStrictEqual(calls, [
    'https://api.mixcloud.com/RiversRuleRadio/cloudcasts/?limit=100',
    'https://api.mixcloud.com/next-page',
  ]);
  assert.strictEqual(doc.querySelectorAll('.show').length, 3);
  assert.strictEqual(doc.getElementById('archive-count').textContent, '3 episodes');
});

test('a paging loop stops at the guard', async () => {
  const { calls } = page(() => ok({ data: [ep(1)], paging: { next: 'https://api.mixcloud.com/again' } }));
  await settle(); await settle();
  assert.strictEqual(calls.length, 50);
});

test('clicking a card loads the widget; Stop clears it', async () => {
  const { w, doc } = page(() => ok({ data: [ep(1), ep(2)] }));
  await settle();
  const [a, b] = doc.querySelectorAll('.show');
  const frame = doc.getElementById('deck-frame');
  assert.strictEqual(doc.getElementById('deck-player').hidden, true);

  b.querySelector('.show-date').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  assert.strictEqual(frame.src, w.RRR.WIDGET + '%2FRiversRuleRadio%2Fep-2%2F');
  assert.strictEqual(doc.getElementById('deck-player').hidden, false);
  assert.strictEqual(doc.getElementById('deck-idle').hidden, true);
  assert.ok(b.classList.contains('playing') && !a.classList.contains('playing'));

  // the title button is the keyboard route, and switches the playing card
  a.querySelector('.show-play').click();
  assert.ok(a.classList.contains('playing') && !b.classList.contains('playing'));

  doc.getElementById('deck-stop').click();
  assert.strictEqual(frame.src, 'about:blank');
  assert.strictEqual(doc.getElementById('deck-player').hidden, true);
  assert.strictEqual(doc.getElementById('deck-idle').hidden, false);
  assert.strictEqual(doc.querySelectorAll('.show.playing').length, 0);
});

test('the Mixcloud link does not also load the player', async () => {
  const { w, doc } = page(() => ok({ data: [ep(1)] }));
  await settle();
  const link = doc.querySelector('.show a');
  link.addEventListener('click', (e) => e.preventDefault());  // jsdom cannot navigate
  link.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
  assert.strictEqual(doc.getElementById('deck-frame').src, 'about:blank');
});

test('if Mixcloud fails, say so and link to it', async () => {
  const { doc } = page(() => ({ ok: false, status: 503, json: () => Promise.resolve({}) }));
  await settle();
  const msg = doc.querySelector('#archive .archive-status');
  assert.match(msg.textContent, /Couldn.t reach Mixcloud/);
  assert.strictEqual(msg.querySelector('a').href, 'https://www.mixcloud.com/RiversRuleRadio/');
  assert.strictEqual(doc.querySelectorAll('.show').length, 0);
  assert.strictEqual(doc.getElementById('archive-count').textContent, '');
});

test('the ground picks one listed tile at its own opacity', async () => {
  const { doc } = page(() => ok({ data: [] }));
  await settle();  // init runs on DOMContentLoaded, which jsdom fires async
  const g = doc.getElementById('ground');
  const pairs = g.dataset.tiles.split(' ').map((p) => p.split(','));
  assert.strictEqual(pairs.length, 8);
  const m = /gifs\/([^"')]+)/.exec(g.style.backgroundImage);
  const hit = pairs.find(([f]) => f === m[1]);
  assert.ok(hit, 'picked tile is in the list');
  assert.strictEqual(g.style.opacity, hit[1]);
  // every listed tile exists on disk
  for (const [f] of pairs) assert.ok(fs.existsSync(path.join(ROOT, 'gifs', f)), f);
});

test('every local file the page and stylesheet reference exists', () => {
  const css = fs.readFileSync(path.join(ROOT, 'site.css'), 'utf8');
  const refs = [...HTML.matchAll(/(?:src|href)="((?:img|gifs|fonts)\/[^"]+|site\.css)"/g), ...css.matchAll(/url\("((?:img|gifs|fonts)\/[^"]+)"\)/g)]
    .map((m) => m[1]);
  assert.ok(refs.length >= 10);
  for (const r of refs) assert.ok(fs.existsSync(path.join(ROOT, r)), r);
});

test('the wordmark is one real heading plus two hidden decorative copies', () => {
  const dom = new JSDOM(HTML);
  const d = dom.window.document;
  const marks = d.querySelectorAll('.banner .wordmark');
  assert.strictEqual(marks.length, 3);
  assert.strictEqual(d.querySelectorAll('h1').length, 1);
  assert.strictEqual(d.querySelector('h1').textContent, 'Rivers Rule Radio');
  for (const m of marks) assert.strictEqual(m.textContent, 'Rivers Rule Radio', 'copies must match or they misalign');
  for (const m of d.querySelectorAll('.wm-shadow, .wm-outline')) assert.strictEqual(m.getAttribute('aria-hidden'), 'true');
  assert.ok(d.getElementById('melt'), 'the outline filter exists');
});
