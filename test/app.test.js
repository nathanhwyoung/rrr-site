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
const APP = [read('tiles.js'), read('app.js'), 'window.RRR = { LINES, LOGOS, TILES, PLAYER_URL, tileFile, formatDuration, formatDate };'].join('\n');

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
function page(fetchImpl, { still = false, random, search = '' } = {}) {
  const dom = new JSDOM(HTML, { runScripts: 'outside-only', url: `https://www.riversruleradio.net/${search}` });
  const w = dom.window;
  w.waits = [];   // the kayaker's timers, held here so a test can run them by hand
  w.setTimeout = (run, ms, ...given) => { w.waits.push({ run, given, minutes: ms / 60000 }); };
  w.matchMedia = () => ({ matches: still });   // jsdom has no screen settings
  const calls = [];
  // The playlists have tests of their own, so they aren't counted in calls.
  w.fetch = (url) => { if (!url.includes('/playlists/')) calls.push(url); return Promise.resolve(fetchImpl(url, calls.length)); };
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
  const { doc, calls } = page((url, n) => url.includes('/playlists/') ? ok({ data: [] }) : n === 1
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
  const { calls } = page((url) => url.includes('/playlists/') ? ok({ data: [] })
    : ok({ data: [ep(1)], paging: { next: 'https://api.mixcloud.com/again' } }));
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

// Answers with these episodes, and these playlists: { slug: [episode keys] }.
const withShows = (episodes, playlists) => (url) => {
  if (url.includes('/RiversRuleRadio/cloudcasts/')) return ok({ data: episodes });
  if (url.includes('/playlists/?')) {
    return ok({ data: Object.keys(playlists).map((slug) => ({
      slug, name: slug.toUpperCase(), key: `/RiversRuleRadio/playlists/${slug}/`, url: `https://www.mixcloud.com/x/${slug}/`,
    })) });
  }
  const slug = /playlists\/([^/]+)\/cloudcasts/.exec(url)?.[1];
  if (playlists[slug] === 'broken') return { ok: false, status: 503 };
  return ok({ data: (playlists[slug] || []).map((key) => ({ key })) });
};
const key = (i) => `/RiversRuleRadio/ep-${i}/`;
const visibleTitles = (doc) => [...doc.querySelectorAll('.show:not([hidden]) .show-play')].map((b) => b.textContent);

test('each playlist becomes a show with its own page, and All brings everything back', async () => {
  const { w, doc } = page(withShows([ep(1), ep(2), ep(3)], { zeta: [key(2)], alpha: [key(3), key(1)] }));
  await settle();
  const go = (address) => {   // page() holds the timers jsdom uses to announce this
    w.location.hash = address;
    w.dispatchEvent(new w.Event('hashchange'));
  };
  const links = [...doc.querySelectorAll('#shows a')];
  assert.deepStrictEqual(links.map((l) => l.textContent), ['All', 'ALPHA', 'ZETA', 'Random']);
  assert.strictEqual(doc.getElementById('shows').hidden, false);
  assert.strictEqual(visibleTitles(doc).length, 3);

  doc.querySelectorAll('.show')[1].querySelector('.show-play').click();   // play one, then go elsewhere
  const playing = doc.getElementById('deck-frame').src;
  go('#show/alpha');
  await settle();
  assert.deepStrictEqual(visibleTitles(doc), ['Episode 1', 'Episode 3'], 'newest first, whatever order the playlist is in');
  assert.strictEqual(doc.getElementById('archive-name').textContent, 'ALPHA');
  assert.strictEqual(doc.getElementById('archive-count').textContent, '2 episodes');
  assert.strictEqual(doc.getElementById('show-mixcloud').href, 'https://www.mixcloud.com/x/alpha/');
  assert.strictEqual(doc.querySelector('#shows [aria-current]').textContent, 'ALPHA');
  assert.strictEqual(doc.getElementById('deck-frame').src, playing, 'the music keeps going');

  go('#all');
  await settle();
  assert.strictEqual(visibleTitles(doc).length, 3);
  assert.strictEqual(doc.getElementById('archive-name').textContent, 'Episodes');
  assert.strictEqual(doc.getElementById('show-mixcloud').hidden, true);
});

test('Random plays one episode and shows only that one, a new one each time', async () => {
  const { w, doc } = page(withShows([ep(1), ep(2), ep(3)], { one: [ep(1).key] }));
  await settle();
  const visible = () => [...doc.querySelectorAll('#archive .show')].filter((card) => !card.hidden);
  const random = doc.querySelector('.show-link.random');
  const current = () => [...doc.querySelectorAll('.show-link[aria-current]')].map((link) => link.textContent);
  const go = (address) => {   // page() holds the timers jsdom uses to announce this
    w.location.hash = address;
    w.dispatchEvent(new w.Event('hashchange'));
  };
  let last = null;
  for (let i = 0; i < 10; i++) {
    random.click();
    await settle();
    assert.strictEqual(visible().length, 1);
    const [card] = visible();
    assert.ok(card.classList.contains('playing'));
    assert.ok(doc.getElementById('deck-frame').src.endsWith(encodeURIComponent(card.dataset.feed)));
    assert.notStrictEqual(card, last, 'never the same one twice in a row');
    last = card;
  }
  assert.deepStrictEqual(current(), ['Random']);
  assert.strictEqual(doc.getElementById('show-mixcloud').hidden, true);
  const { src } = doc.getElementById('deck-frame');

  go('#all');
  assert.strictEqual(visible().length, 3);
  assert.deepStrictEqual(current(), ['All']);
  go('#random');
  assert.deepStrictEqual(visible(), [last], 'going back shows the last pick');
  assert.strictEqual(doc.getElementById('deck-frame').src, src, 'and it keeps playing');
});

test('the visit counter hears about shows opened and episodes played', async () => {
  const { w, doc } = page(withShows([ep(1), ep(2)], { alpha: [key(1)] }), { search: '#show/alpha' });
  const counted = [];
  w.goatcounter = { count: (details) => counted.push({ ...details }) };
  await settle();
  const alpha = { path: '/show/alpha', title: 'ALPHA' };
  assert.deepStrictEqual(counted, [alpha], 'arriving straight at a show');

  const go = (address) => {
    w.location.hash = address;
    w.dispatchEvent(new w.Event('hashchange'));
  };
  go('#all');
  assert.strictEqual(counted.length, 1, 'All is not a show');
  go('#show/alpha');
  assert.deepStrictEqual(counted.slice(1), [alpha]);

  doc.querySelectorAll('.show-play')[1].click();
  assert.deepStrictEqual(counted.slice(2), [{ path: 'play/ep-2', title: 'Episode 2', event: true }]);
  doc.querySelector('.show-link.random').click();
  assert.deepStrictEqual(counted.slice(3), [{ path: 'play/ep-1', title: 'Episode 1', event: true }], 'Random counts once');
});

test('episodes still play if the visit counter is broken', async () => {
  const { w, doc } = page(() => ok({ data: [ep(1)] }));
  w.console.error = () => {};
  w.goatcounter = { count: () => { throw new Error('storage is blocked'); } };
  await settle();
  doc.querySelector('.show-play').click();
  assert.ok(doc.getElementById('deck-frame').src.endsWith(encodeURIComponent(key(1))));
});

test('playlists that are empty, broken, or of other stations are left out', async () => {
  const { doc } = page(withShows([ep(1)], { good: [key(1)], empty: [], broken: 'broken', favorites: ['/someone_else/mix/'] }));
  await settle();
  assert.deepStrictEqual([...doc.querySelectorAll('#shows a')].map((l) => l.textContent), ['All', 'GOOD', 'Random']);
});

test('without any shows, the episode list works as before', async () => {
  const { doc } = page((url) => url.includes('/playlists/') ? { ok: false, status: 503 } : ok({ data: [ep(1), ep(2)] }));
  await settle();
  assert.strictEqual(doc.getElementById('shows').hidden, true);
  assert.strictEqual(visibleTitles(doc).length, 2);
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
  const tile = w.RRR.TILES.find((t) => ground.style.backgroundImage.includes(w.RRR.tileFile(t)));
  assert.ok(tile, 'the tile is in the list');
  assert.strictEqual(ground.style.opacity, String(tile.greyOpacity));
});

test('with motion turned off, the tile is a still one', async () => {
  const { w, doc } = page(() => ok({ data: [] }), { still: true });
  await settle();
  const image = doc.getElementById('ground').style.backgroundImage;
  assert.ok(w.RRR.TILES.some((t) => image.includes(w.RRR.tileFile(t, true))), image);
  for (const t of w.RRR.TILES) assert.ok(fs.existsSync(path.join(ROOT, w.RRR.tileFile(t, true))), t.name);
});

test('every tile has a picture and its Grey numbers, and no picture is left over', () => {
  const { w } = page(() => ok({ data: [] }));
  const wanted = new Set();
  for (const tile of w.RRR.TILES) {
    assert.ok(tile.greyOpacity > 0 && tile.greyOpacity < 1, tile.name);
    assert.ok(tile.greyBrightness > 0 && tile.greyContrast > 0, tile.name);
    wanted.add(w.RRR.tileFile(tile));
  }
  const there = fs.readdirSync(path.join(ROOT, 'tiles')).filter((f) => f.endsWith('.webp')).map((f) => 'tiles/' + f);
  assert.deepStrictEqual([...wanted].sort(), there.sort());
});

test('starts grey; the switch goes to color and back without changing the picture', async () => {
  const { w, doc } = page(() => ok({ data: [] }));
  await settle();
  const ground = doc.getElementById('ground');
  const radio = (look) => doc.querySelector(`#look [value="${look}"]`);
  assert.strictEqual(doc.getElementById('look').hidden, false);
  assert.ok(radio('grey').checked);
  assert.strictEqual(doc.documentElement.className, 'look-grey');
  const tile = w.RRR.TILES.find((t) => ground.style.backgroundImage.includes(w.RRR.tileFile(t)));
  const picture = ground.style.backgroundImage;
  const grey = `grayscale(1) brightness(${tile.greyBrightness}) contrast(${tile.greyContrast})`;
  assert.strictEqual(ground.style.filter, grey);
  for (const [look, opacity, filter] of [['color', 1, 'none'], ['grey', tile.greyOpacity, grey]]) {
    radio(look).click();
    assert.strictEqual(doc.documentElement.className, 'look-' + look);
    assert.strictEqual(ground.style.backgroundImage, picture, look);
    assert.strictEqual(ground.style.filter, filter);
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

test('the kayaker crosses in either direction', async () => {
  for (const [random, rightward] of [[0.1, true], [0.9, false]]) {
    const { w, doc } = page(() => ok({ data: [] }), { random });
    await settle();
    Object.defineProperty(doc, 'hidden', { value: false });
    w.waits.find((wait) => wait.run.name === 'sendKayaker').run();
    const kayaker = doc.querySelector('.kayak-window');   // the only place with room in jsdom
    assert.strictEqual(kayaker.classList.contains('rightward'), rightward);
  }
});

const lineWaits = (w) => w.waits.filter((wait) => wait.run.name === 'sendLine');

test('the line has its own odds', async () => {
  const planned = (random) => lineWaits(page(() => ok({ data: [] }), { random }).w).map((wait) => wait.given[0].text);
  assert.deepStrictEqual(planned(0.5), [], 'most visits get none');
  assert.deepStrictEqual(planned(0.2), ['we like to play music for you'], '1 in 4');
});

test('a line drifts by once, and not while the kayaker or another line is here', async () => {
  const { w, doc } = page(() => ok({ data: [] }), { random: 0.01 });
  await settle();
  Object.defineProperty(doc, 'hidden', { value: false });
  const shown = () => [...doc.querySelectorAll('.drifting-line')];
  const send = async (wait) => { wait.run(...wait.given); await settle(); };
  const [first] = lineWaits(w);
  assert.ok(first.minutes >= 1 && first.minutes <= 10);

  const kayaker = doc.createElement('img');
  kayaker.className = 'kayak';
  doc.body.append(kayaker);
  await send(first);
  assert.strictEqual(shown().length, 0, 'waits its turn');
  kayaker.remove();

  const other = doc.createElement('p');
  other.className = 'drifting-line';
  doc.body.append(other);
  await send(lineWaits(w)[1]);
  assert.deepStrictEqual(shown(), [other], 'one line at a time');
  other.remove();

  await send(lineWaits(w)[2]);
  assert.strictEqual(shown()[0].textContent, first.given[0].text, 'the letters still spell the line');
  assert.strictEqual(shown()[0].getAttribute('aria-label'), first.given[0].text);

  shown()[0].dispatchEvent(new w.Event('animationend'));
  assert.strictEqual(shown().length, 0);
  assert.strictEqual(lineWaits(w).length, 3, 'it does not come back');
});

test('with motion turned off, a line fades in place', async () => {
  const { w, doc } = page(() => ok({ data: [] }), { still: true, random: 0.01 });
  await settle();
  Object.defineProperty(doc, 'hidden', { value: false });
  const [wait] = lineWaits(w);
  wait.run(...wait.given);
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

test('each visit gets one of the logos, and still ones for people who avoid motion', () => {
  const none = () => ok({ data: [] });
  const { LOGOS } = page(none).w.RRR;
  assert.strictEqual(LOGOS.reduce((sum, logo) => sum + logo.odds, 0), 100);
  assert.strictEqual(LOGOS[0].odds, 80, 'the original comes 4 times out of 5');
  let before = 0;
  for (const logo of LOGOS) {
    for (const file of [logo.file, logo.frames].filter(Boolean)) assert.ok(fs.existsSync(path.join(ROOT, file)), file);

    const byChance = page(none, { random: (before + logo.odds / 2) / 100 }).doc.getElementById('logo');
    assert.strictEqual(byChance.getAttribute('src'), logo.file);
    assert.strictEqual(byChance.hidden, false);
    before += logo.odds;

    const still = page(none, { search: `?logo=${logo.name}`, still: true }).doc.getElementById('logo');
    assert.strictEqual(still.getAttribute('src'), logo.file);
  }
});

test('the logo is the one main heading, and says the name', () => {
  const headings = new JSDOM(HTML).window.document.querySelectorAll('h1');
  assert.strictEqual(headings.length, 1);
  assert.strictEqual(headings[0].querySelector('img').alt, 'Rivers Rule Radio');
});

test('the logo goes home without stopping the music, but not in Full mode', async () => {
  const { w, doc } = page(withShows([ep(1), ep(2)], { one: [ep(1).key] }));
  const scrolls = [];
  w.scrollTo = (x, y) => scrolls.push(y);
  await settle();
  const announce = () => w.dispatchEvent(new w.Event('hashchange'));   // page() holds jsdom's timers
  const logo = doc.getElementById('logo');
  doc.querySelector('.show-play').click();
  const { src } = doc.getElementById('deck-frame');
  w.location.hash = '#show/one'; announce();
  assert.strictEqual(visibleTitles(doc).length, 1);

  doc.getElementById('full-open').click();
  scrolls.length = 0;
  logo.click();
  await settle();   // jsdom follows a link a moment after the click
  announce();
  assert.strictEqual(w.location.hash, '#show/one', 'nothing happens in Full mode');
  assert.deepStrictEqual(scrolls, []);
  doc.getElementById('full-exit').click();
  scrolls.length = 0;

  logo.click();
  await settle();   // jsdom follows a link a moment after the click
  announce();
  assert.strictEqual(w.location.hash, '#all');
  assert.strictEqual(visibleTitles(doc).length, 2);
  assert.deepStrictEqual(scrolls, [0], 'to the top');
  assert.strictEqual(doc.getElementById('deck-frame').src, src, 'the music keeps going');
});

test('Full mode shows what is playing, and never reloads the player', async () => {
  const { w, doc } = page(() => ok({ data: [ep(1), ep(2)] }));
  w.scrollTo = () => {};
  await settle();
  const get = (id) => doc.getElementById(id);
  const isFull = () => doc.body.classList.contains('full') && !get('full').hidden;
  assert.strictEqual(get('full-open').hidden, true, 'nothing playing, no button');
  assert.strictEqual(get('deck-stop').hidden, true, 'and nothing to stop');

  doc.querySelectorAll('.show-play')[1].click();
  assert.strictEqual(get('full-open').hidden, false);
  assert.strictEqual(get('deck-stop').hidden, false);
  const frame = get('deck-frame');
  const { src, parentNode } = frame;

  get('full-open').click();
  assert.ok(isFull());
  assert.strictEqual(get('full-title').textContent, 'Episode 2');
  assert.strictEqual(get('full-date').textContent, '30 JUL 26');
  assert.strictEqual(doc.activeElement, get('full-exit'));
  assert.ok(get('full').contains(get('look')), 'the color switch comes along');
  doc.querySelector('#look [value="color"]').click();
  assert.strictEqual(doc.documentElement.className, 'look-color');
  assert.strictEqual(get('full-screen').hidden, true, 'hidden where full screen is impossible');

  get('full-exit').click();
  assert.ok(!isFull());
  assert.strictEqual(get('look').parentNode.className, 'archive-top', 'and goes back');
  assert.strictEqual(doc.querySelector('#look input:checked').value, 'color', 'keeping the choice');

  get('full-open').click();
  doc.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' }));
  assert.ok(!isFull(), 'Esc leaves too');

  assert.strictEqual(get('deck-frame'), frame);
  assert.strictEqual(frame.src, src);
  assert.strictEqual(frame.parentNode, parentNode);

  get('deck-stop').click();
  assert.strictEqual(get('full-open').hidden, true);
  assert.strictEqual(get('deck-stop').hidden, true);
});

test('in Full mode the arrows go through every background, and the choice stays', async () => {
  const { w, doc } = page(() => ok({ data: [ep(1)] }));
  w.scrollTo = () => {};
  const asked = [];   // pictures being downloaded; a test "delivers" them by hand
  w.Image = class { set src(file) { this.file = file; asked.push(this); } };
  await settle();
  const ground = () => doc.getElementById('ground').style.backgroundImage;
  const deliver = () => { for (const picture of asked.splice(0)) if (picture.onload) picture.onload(); };
  const press = (key, more) => {
    const event = new w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more });
    doc.getElementById('look').querySelector('input').dispatchEvent(event);
    return event;
  };
  const first = ground();

  press('ArrowRight'); deliver();
  assert.strictEqual(ground(), first, 'the keys do nothing outside Full mode');

  doc.querySelector('.show-play').click();
  doc.getElementById('full-open').click();
  assert.strictEqual(asked.length, 1, 'the next one is fetched early');

  assert.ok(press('ArrowRight').defaultPrevented, 'so the color switch does not move too');
  assert.strictEqual(ground(), first, 'the old one stays until the new one arrives');
  deliver();
  const second = ground();
  assert.notStrictEqual(second, first);
  press('ArrowLeft', { altKey: true }); deliver();
  assert.strictEqual(ground(), second, 'browser shortcuts are left alone');
  press('ArrowLeft'); deliver();
  assert.strictEqual(ground(), first, 'back is really back');

  const seen = new Set();
  for (let i = 0; i < w.RRR.TILES.length; i++) {
    seen.add(ground());
    doc.getElementById('tile-next').click();
    deliver();
  }
  assert.strictEqual(seen.size, w.RRR.TILES.length, 'no repeats until all have been seen');
  assert.strictEqual(ground(), first, 'then around again');

  doc.getElementById('tile-back').click(); deliver();
  const last = ground();
  assert.notStrictEqual(last, first);
  doc.getElementById('full-exit').click();
  assert.strictEqual(ground(), last, 'kept after Exit');
});

test('Play / Pause says what the player says, and works it', async () => {
  const { w, doc } = page(() => ok({ data: [ep(1), ep(2)] }));
  const button = doc.getElementById('full-play');
  const say = {};   // say.play() is Mixcloud reporting that it started playing
  let toggles = 0;
  let starts = 0;
  const event = (name) => ({ on: (listener) => { say[name] = listener; } });
  w.Mixcloud = { PlayerWidget: () => ({
    ready: Promise.resolve(),
    getIsPaused: () => Promise.resolve(true),
    togglePlay: () => { toggles++; },
    play: () => { starts++; },
    events: { play: event('play'), pause: event('pause'), ended: event('ended') },
  }) };
  const loaded = () => doc.getElementById('deck-frame').dispatchEvent(new w.Event('load'));
  const script = () => doc.querySelector('script[src*="widgetApi"]');
  await settle();
  assert.strictEqual(script(), null, 'Mixcloud\'s script waits for the first pick');

  doc.querySelector('.show-play').click();
  loaded();
  script().onerror();
  await settle();
  assert.strictEqual(button.hidden, true, 'no script, no button');
  script().remove();

  loaded();   // the next try works
  script().onload();
  await settle();
  assert.strictEqual(button.hidden, false);
  assert.strictEqual(button.textContent, 'Play');
  assert.strictEqual(starts, 1, 'a picked episode starts by itself');

  button.click();
  assert.strictEqual(toggles, 1);
  assert.strictEqual(button.textContent, 'Play', 'not Pause until the player says so');
  say.play();
  assert.strictEqual(button.textContent, 'Pause');
  say.pause();
  assert.strictEqual(button.textContent, 'Play');
  say.play();
  say.ended();
  assert.strictEqual(button.textContent, 'Play');

  const space = (type, more) => {
    const event = new w.KeyboardEvent(type, { key: ' ', bubbles: true, cancelable: true, ...more });
    doc.getElementById('full-exit').dispatchEvent(event);
    return event.defaultPrevented;
  };
  assert.strictEqual(space('keydown'), false, 'outside Full mode, space is left alone');
  assert.strictEqual(toggles, 1);
  w.scrollTo = () => {};
  doc.getElementById('full-open').click();
  assert.ok(space('keydown') && space('keydown', { repeat: true }) && space('keyup'), 'never presses Exit');
  assert.strictEqual(toggles, 2, 'once per press');

  doc.querySelectorAll('.show-play')[1].click();
  assert.strictEqual(button.hidden, true, 'gone until the new player is ready');
});
