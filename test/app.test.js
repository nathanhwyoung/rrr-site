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
  .replace(/<script src="[^"]+" defer><\/script>/g, '');   // run by hand in page(), once Mixcloud is faked
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
// Both files as one script, as the browser effectively sees them. The last line
// hands the tests the pieces they check directly.
const APP = [read('tiles.js'), read('app.js'), 'window.RRR = { LINES, TILES, PLAYER_URL, tileFile, formatDuration, formatDate };'].join('\n');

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
function page(fetchImpl, { still = false, random } = {}) {
  const dom = new JSDOM(HTML, { runScripts: 'outside-only', url: 'https://www.riversruleradio.net/' });
  const w = dom.window;
  w.waits = [];   // the kayaker's timers, held here so a test can run them by hand
  w.setTimeout = (run, ms) => { w.waits.push({ run, minutes: ms / 60000 }); };
  w.matchMedia = () => ({ matches: still });   // jsdom has no screen settings
  const calls = [];
  w.fetch = (url) => { calls.push(url); return Promise.resolve(fetchImpl(url, calls.length)); };
  if (random !== undefined) w.Math.random = () => random;   // to test what is left to chance
  w.eval(APP);
  return { w, doc: w.document, calls };
}
const ok = (body) => ({ ok: true, status: 200, json: () => Promise.resolve(body) });
const settle = () => new Promise((r) => setTimeout(r, 20));

test('lengths and dates are written the short way', async () => {
  const { w } = page(() => ok({ data: [] }));
  const R = w.RRR;
  assert.strictEqual(R.formatDuration(3511), '59 min');
  assert.strictEqual(R.formatDuration(5400), '1:30');
  assert.strictEqual(R.formatDuration(3600 * 2 + 5 * 60), '2:05');
  assert.strictEqual(R.formatDuration(0), '');
  assert.strictEqual(R.formatDuration(null), '');
  assert.strictEqual(R.formatDate('2026-07-30T18:02:11Z'), '30 JUL 26');
  assert.strictEqual(R.formatDate('2026-01-05T00:00:00Z'), '5 JAN 26');
  // late-evening UTC must not slip a day in a western time zone
  assert.strictEqual(R.formatDate('2026-12-02T03:55:29Z'), '2 DEC 26');
  assert.strictEqual(R.formatDate(''), '');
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
  assert.strictEqual(frame.src, w.RRR.PLAYER_URL + '%2FRiversRuleRadio%2Fep-2%2F');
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

test('the player is marked as stuck only while it is at the top of the window', async () => {
  const { w, doc } = page(() => ok({ data: [] }));
  await settle();
  const deck = doc.getElementById('deck');
  for (const [top, stuck] of [[200, false], [0, true], [200, false]]) {
    deck.getBoundingClientRect = () => ({ top });
    w.dispatchEvent(new w.Event('scroll'));
    assert.strictEqual(deck.classList.contains('stuck'), stuck);
  }
});

test('the Mixcloud link does not also load the player', async () => {
  const { w, doc } = page(() => ok({ data: [ep(1)] }));
  await settle();
  const link = doc.querySelector('.show a');
  link.addEventListener('click', (e) => e.preventDefault());  // jsdom cannot navigate
  link.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
  assert.strictEqual(doc.getElementById('deck-frame').src, 'about:blank');
});

// Answers the list with these episodes, and any single episode with answer(url).
const withDetails = (episodes, answer) => (url) =>
  url.includes('/cloudcasts/') ? ok({ data: episodes }) : answer(url);

test('picking a card shows its description, asked for once', async () => {
  const { w, doc, calls } = page(withDetails([ep(1), ep(2)], () => ok({ description: ' Line one\n\n<b>two</b> ' })));
  await settle();
  assert.strictEqual(calls.length, 1, 'no descriptions are fetched up front');
  const [a, b] = doc.querySelectorAll('.show');
  a.querySelector('.show-play').click();
  a.querySelector('.show-play').click();
  await settle();
  a.querySelector('.show-play').click();
  await settle();
  assert.deepStrictEqual(calls.slice(1), ['https://api.mixcloud.com/RiversRuleRadio/ep-1/']);
  assert.strictEqual(a.querySelectorAll('.show-description').length, 1);
  const text = a.querySelector('.show-description');
  assert.strictEqual(text.textContent, 'Line one\n\n<b>two</b>');
  assert.strictEqual(text.querySelector('b'), null, 'text, never markup');
  assert.strictEqual(b.querySelector('.show-description'), null);

  // clicking the text itself must not start the show over
  doc.getElementById('deck-stop').click();
  text.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  assert.strictEqual(doc.getElementById('deck-frame').src, 'about:blank');
});

test('no description means nothing extra on the card', async () => {
  const { doc } = page(withDetails([ep(1)], () => ok({ description: '' })));
  await settle();
  doc.querySelector('.show-play').click();
  await settle();
  assert.strictEqual(doc.querySelector('.show-description'), null);
});

test('if a description fails to load, the show still plays and the next pick retries', async () => {
  let up = false;
  const { w, doc } = page(withDetails([ep(1)], () => up ? ok({ description: 'Hello' }) : { ok: false, status: 503 }));
  w.console.error = () => {};
  await settle();
  doc.querySelector('.show-play').click();
  await settle();
  assert.strictEqual(doc.getElementById('deck-player').hidden, false);
  assert.strictEqual(doc.querySelector('.show-description'), null);
  up = true;
  doc.querySelector('.show-play').click();
  await settle();
  assert.strictEqual(doc.querySelector('.show-description').textContent, 'Hello');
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

test('the background is one tile from the list, at its own opacity', async () => {
  const { w, doc } = page(() => ok({ data: [] }));
  await settle();
  const ground = doc.getElementById('ground');
  const tile = w.RRR.TILES.find((t) => ground.style.backgroundImage.includes(w.RRR.tileFile(t, 'grey')));
  assert.ok(tile, 'the tile is in the list');
  assert.strictEqual(ground.style.opacity, String(tile.greyOpacity));
});

test('with motion turned off, the tile is a still one', async () => {
  const { w, doc } = page(() => ok({ data: [] }), { still: true });
  await settle();
  const image = doc.getElementById('ground').style.backgroundImage;
  assert.ok(w.RRR.TILES.some((t) => image.includes(w.RRR.tileFile(t, 'grey', true))), image);
  for (const t of w.RRR.TILES) for (const look of ['grey', 'bw', 'color']) {
    assert.ok(fs.existsSync(path.join(ROOT, w.RRR.tileFile(t, look, true))), t.name);
  }
});

test('every tile has a picture for all three looks, and no picture is left over', () => {
  const { w } = page(() => ok({ data: [] }));
  const wanted = new Set();
  for (const tile of w.RRR.TILES) {
    assert.ok(tile.greyOpacity > 0 && tile.greyOpacity < 1, tile.name);
    for (const look of ['grey', 'bw', 'color']) wanted.add(w.RRR.tileFile(tile, look));
  }
  const there = fs.readdirSync(path.join(ROOT, 'tiles')).filter((f) => f.endsWith('.webp')).map((f) => 'tiles/' + f);
  assert.deepStrictEqual([...wanted].sort(), there.sort());
});

test('starts grey; the switch goes to B/W, color and back on the same tile', async () => {
  const { w, doc } = page(() => ok({ data: [] }));
  await settle();
  const ground = doc.getElementById('ground');
  const radio = (look) => doc.querySelector(`#look [value="${look}"]`);
  const shows = (tile, look) => ground.style.backgroundImage.includes(w.RRR.tileFile(tile, look));
  assert.strictEqual(doc.getElementById('look').hidden, false);
  assert.ok(radio('grey').checked);
  assert.strictEqual(doc.documentElement.className, 'look-grey');
  const tile = w.RRR.TILES.find((t) => shows(t, 'grey'));
  for (const [look, opacity] of [['bw', 1], ['color', 1], ['grey', tile.greyOpacity]]) {
    radio(look).click();
    assert.strictEqual(doc.documentElement.className, 'look-' + look);
    assert.ok(shows(tile, look), look);
    assert.strictEqual(ground.style.opacity, String(opacity));
  }
});

test('the kayaker is not there at first, comes once, leaves, and waits longer next time', async () => {
  const { w, doc } = page(() => ok({ data: [] }));
  await settle();
  const waits = () => w.waits.filter((wait) => wait.run.name === 'sendKayaker');
  const here = () => doc.querySelectorAll('.kayak').length;
  assert.strictEqual(here(), 0);
  assert.strictEqual(waits().length, 1);
  assert.ok(waits()[0].minutes >= 5 && waits()[0].minutes <= 20);
  Object.defineProperty(doc, 'hidden', { value: false });
  waits()[0].run();
  assert.strictEqual(here(), 1);
  assert.strictEqual(waits().length, 1, 'nothing new is planned while he is here');
  doc.querySelector('.kayak').dispatchEvent(new w.Event('animationend'));
  assert.strictEqual(here(), 0);
  assert.strictEqual(waits().length, 2);
  assert.ok(waits()[1].minutes >= 30 && waits()[1].minutes <= 60);
});

const lineWaits = (w) => w.waits.filter((wait) => wait.run.name === 'sendLine');

test('most visits never get a line', async () => {
  const { w } = page(() => ok({ data: [] }), { random: 0.05 });
  await settle();
  assert.strictEqual(lineWaits(w).length, 0);
});

test('on a lucky visit a line drifts by once, and not while the kayaker is here', async () => {
  const { w, doc } = page(() => ok({ data: [] }), { random: 0.01 });
  await settle();
  Object.defineProperty(doc, 'hidden', { value: false });
  const line = () => doc.querySelector('.drifting-line');
  assert.strictEqual(line(), null);
  assert.ok(lineWaits(w)[0].minutes >= 3 && lineWaits(w)[0].minutes <= 30);

  const kayaker = doc.createElement('img');
  kayaker.className = 'kayak';
  doc.body.append(kayaker);
  lineWaits(w)[0].run();
  await settle();
  assert.strictEqual(line(), null, 'waits its turn');
  kayaker.remove();

  lineWaits(w)[1].run();
  await settle();
  assert.ok(w.RRR.LINES.includes(line().textContent), 'the letters still spell the line');
  assert.strictEqual(line().getAttribute('aria-label'), line().textContent);
  line().dispatchEvent(new w.Event('animationend'));
  assert.strictEqual(line(), null);
  assert.strictEqual(lineWaits(w).length, 2, 'it does not come back');
});

test('with motion turned off, a line fades in place', async () => {
  const { w, doc } = page(() => ok({ data: [] }), { still: true, random: 0.01 });
  await settle();
  Object.defineProperty(doc, 'hidden', { value: false });
  lineWaits(w)[0].run();
  await settle();
  assert.ok(doc.querySelector('.drifting-line').classList.contains('in-place'));
});

test('every local file the page and stylesheet reference exists', () => {
  const css = fs.readFileSync(path.join(ROOT, 'site.css'), 'utf8');
  const refs = [...HTML.matchAll(/(?:src|href)="((?:img|gifs|tiles|fonts)\/[^"]+|[a-z]+\.(?:css|js))"/g), ...css.matchAll(/url\("((?:img|gifs|tiles|fonts)\/[^"]+)"\)/g)]
    .map((m) => m[1]);
  assert.ok(refs.length >= 10);
  for (const r of refs) assert.ok(fs.existsSync(path.join(ROOT, r)), r);
});

test('the logo is the one main heading, and says the name', () => {
  const headings = new JSDOM(HTML).window.document.querySelectorAll('h1');
  assert.strictEqual(headings.length, 1);
  assert.strictEqual(headings[0].querySelector('img').alt, 'Rivers Rule Radio');
});
