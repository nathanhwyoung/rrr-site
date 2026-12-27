/* Logo options: the cards, the animations, and the votes. */

'use strict';

/* ---- The animations ------------------------------------------------------

   Two kinds. The simple ones move the whole picture, and are CSS in index.html.
   The "pixel" ones redraw the logo 12 times a second, picking each pixel from a
   slightly different spot, so they stay blocky. Each is a function that says
   where a pixel comes from: how far across, and how far up or down.

     x, y    the pixel, from 0 to 1        t       seconds since the page opened
     letter  which letter it's in, 1 to 15   size  the logo's width in pixels   */

const ANIMATIONS = {
  none:    { label: 'none' },
  float:   { label: 'float: drifts up and down' },
  breathe: { label: 'breathe: swells a little' },
  sway:    { label: 'sway: rocks side to side' },
  colors:  { label: 'colors: slowly change' },
  flicker: { label: 'flicker: like an old bulb' },
  ripple:  { label: 'ripple: seen through water', pixels: (x, y, t, letter, size) =>
    [Math.sin(y * 14 + t * 1.1) * size * .011 + Math.sin(y * 31 - t * .8) * size * .005, 0] },
  letters: { label: 'letters: each one bobs', pixels: (x, y, t, letter, size) =>
    [Math.sin(t * .7 + letter * 1.7) * size * .005, Math.sin(t * .9 + letter * 2.4) * size * .012] },
  glitch:  { label: 'glitch: slips now and then', pixels: (x, y, t, letter, size) => {
    const beat = Math.floor(t * 8);
    if (beat % 44 > 3) return [0, 0];                       // still, most of the time
    const chance = random(Math.floor(y * 14) + beat * 31);   // each band of rows on its own
    return [chance > .62 ? (random(chance * 999) - .5) * size * .16 : 0, 0];
  } },
  shine:   { label: 'shine: light passes over', glow: (x, y, t) => {
    const distance = Math.abs((x + y * .5) - ((t / 6) % 1) * 3.2 + .3);
    return distance < .05 ? 70 : distance < .09 ? 32 : 0;
  } },
};

/* The same "random" number, 0 to 1, every time for the same seed. */
function random(seed) {
  const n = Math.sin(seed * 127.1 + 3.7) * 43758.5453;
  return n - Math.floor(n);
}

const isPixelKind = (name) => Boolean(ANIMATIONS[name].pixels || ANIMATIONS[name].glow);

function canUse(logo, name) {
  if (logo.moving && isPixelKind(name)) return false;
  return !(logo.noLetters && name === 'letters');
}

function loadImage(address) {
  const image = new Image();
  image.src = address;
  return image.decode().then(() => image);
}

/* Read a picture's pixels, at a given size. */
function readPixels(image, size, smooth) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.imageSmoothingEnabled = smooth;
  context.drawImage(image, 0, 0, size, size);
  return context.getImageData(0, 0, size, size);
}

const letterMap = loadImage('letters.png').then((image) => readPixels(image, 320, false).data);

/* Set a card up for the pixel animations, the first time it needs one. */
async function preparePixels(card) {
  const { logo } = card;
  const [image, map] = await Promise.all([loadImage(logo.file), letterMap]);
  const size = logo.size;

  // In letters.png the logo fills 200 of 320, so scale to match this one.
  const letters = new Uint8Array(size * size);
  const place = (p) => {
    const spot = Math.round(160 + ((p + .5) / size - .5) * 200 / logo.fill);
    return Math.min(319, Math.max(0, spot));
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) letters[y * size + x] = map[(place(y) * 320 + place(x)) * 4] / 16;
  }

  card.canvas.width = card.canvas.height = size;
  card.context = card.canvas.getContext('2d');
  card.source = readPixels(image, size, logo.name === 'original');
  card.result = card.context.createImageData(size, size);
  card.letters = letters;
}

function drawPixels(card, t) {
  const { pixels, glow } = ANIMATIONS[card.animation];
  const { size } = card.logo;
  const from = card.source.data, to = card.result.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      let j = i, light = 0;
      if (pixels) {
        const [across, down] = pixels(x / size, y / size, t, card.letters[i / 4], size);
        const u = x + Math.round(across), v = y + Math.round(down);
        j = u >= 0 && v >= 0 && u < size && v < size ? (v * size + u) * 4 : -1;
      } else {
        light = glow(x / size, y / size, t);
      }
      if (j < 0) { to[i + 3] = 0; continue; }
      to[i] = from[j] + light;
      to[i + 1] = from[j + 1] + light;
      to[i + 2] = from[j + 2] + light;
      to[i + 3] = from[j + 3];
    }
  }
  card.context.putImageData(card.result, 0, 0);
}

async function animate(card, name) {
  card.animation = name;
  card.menu.value = name;
  card.wrap.className = `logo ${isPixelKind(name) ? '' : name}`;

  if (isPixelKind(name)) {
    card.ready ??= preparePixels(card);
    await card.ready;
    if (card.animation !== name) return;   // changed again while loading
    drawPixels(card, performance.now() / 1000);
  }
  card.canvas.hidden = !isPixelKind(name);
  card.image.hidden = isPixelKind(name);
}

// Redraw 12 times a second, and only the cards that are on screen.
let lastDraw = 0;
function tick(now) {
  if (now - lastDraw > 80) {
    lastDraw = now;
    for (const card of cards) {
      if (card.onScreen && !card.canvas.hidden) drawPixels(card, now / 1000);
    }
  }
  requestAnimationFrame(tick);
}


/* ---- Votes, saved in this browser ---------------------------------------- */

const SAVED_AS = 'rrr-logo-options';
let votes = {};
try { votes = JSON.parse(localStorage.getItem(SAVED_AS)) || {}; } catch { /* start fresh */ }

const voteOn = (name) => (votes[name] ??= { vote: '', animation: 'none', note: '' });

function save() {
  try { localStorage.setItem(SAVED_AS, JSON.stringify(votes)); } catch { /* private window */ }
  const total = (kind) => LOGOS.filter((logo) => votes[logo.name]?.vote === kind).length;
  document.getElementById('count').textContent = `${total('yes')} yes, ${total('maybe')} maybe, ${total('no')} no`;
}

function picksAsText() {
  const lines = [];
  for (const kind of ['yes', 'maybe', 'no', '']) {
    for (const { name } of LOGOS) {
      const { vote = '', animation = 'none', note = '' } = votes[name] || {};
      if (vote !== kind || !(vote || note.trim() || animation !== 'none')) continue;
      lines.push(`${vote || 'no vote'}: ${name}`
        + (animation === 'none' ? '' : `, animation: ${animation}`)
        + (note.trim() ? `, note: ${note.trim()}` : ''));
    }
  }
  return lines.join('\n') || 'No picks yet.';
}


/* ---- The page ------------------------------------------------------------ */

function make(tag, settings, ...children) {
  const element = Object.assign(document.createElement(tag), settings);
  element.append(...children);
  return element;
}

const cards = LOGOS.map((logo) => {
  const saved = voteOn(logo.name);
  const card = { logo, animation: 'none' };

  card.image = make('img', { src: logo.file, alt: `${logo.name} logo`, width: 480, height: 480 });
  card.canvas = make('canvas', { hidden: true });
  card.wrap = make('div', { className: 'logo' }, card.image, card.canvas);

  card.menu = make('select');
  for (const [name, { label }] of Object.entries(ANIMATIONS)) {
    if (canUse(logo, name)) card.menu.append(make('option', { value: name, textContent: label }));
  }
  if (logo.moving) card.menu.options[0].textContent = 'just its own';
  card.menu.addEventListener('change', () => {
    saved.animation = card.menu.value;
    animate(card, card.menu.value);
    save();
  });

  const buttons = ['yes', 'maybe', 'no'].map((kind) => make('button', { type: 'button', textContent: kind }));
  const showVote = () => {
    card.element.dataset.vote = saved.vote;
    for (const button of buttons) button.setAttribute('aria-pressed', button.textContent === saved.vote);
  };
  for (const button of buttons) {
    button.addEventListener('click', () => {
      saved.vote = saved.vote === button.textContent ? '' : button.textContent;   // click again to undo
      showVote();
      save();
    });
  }

  const note = make('textarea', { placeholder: 'notes', value: saved.note, ariaLabel: `Notes on ${logo.name}` });
  note.addEventListener('input', () => { saved.note = note.value; save(); });

  card.element = make('article', { className: 'card' },
    make('div', { className: 'stage' }, card.wrap),
    make('div', { className: 'info' },
      make('p', {}, make('b', { textContent: logo.name }), `: ${logo.note}`),
      make('label', {}, 'Animation', card.menu),
      make('div', { className: 'votes' }, ...buttons),
      note));
  card.element.dataset.name = logo.name;
  showVote();
  return card;
});

document.getElementById('grid').append(...cards.map((card) => card.element));

const watcher = new IntersectionObserver((entries) => {
  for (const entry of entries) cards.find((card) => card.element === entry.target).onScreen = entry.isIntersecting;
});
for (const card of cards) {
  watcher.observe(card.element);
  const { animation } = voteOn(card.logo.name);
  if (animation !== 'none' && canUse(card.logo, animation)) animate(card, animation);
}

/* The backgrounds: plain ones, then every tile the site uses. */
const background = document.getElementById('background');
for (const [label, value] of [['light grey', '#cfcfcf'], ['white', '#fff'], ['black', '#0a0a0a']]) {
  background.append(make('option', { textContent: label, value }));
}
for (const tile of TILES) {
  background.append(make('option', { textContent: tile.name.replace(/_/g, ' '), value: `url("../tiles/${tile.name}.webp")` }));
}
function showBackground() {
  for (const card of cards) card.wrap.parentElement.style.background = background.value;
}
background.addEventListener('change', showBackground);
document.getElementById('shuffle').addEventListener('click', () => {
  background.selectedIndex = 3 + Math.floor(Math.random() * TILES.length);
  showBackground();
});

/* "Animate all" is for looking around. It doesn't change anyone's picks. */
const all = document.getElementById('all');
all.append(make('option', { value: '', textContent: 'my choices' }));
for (const [name, { label }] of Object.entries(ANIMATIONS)) all.append(make('option', { value: name, textContent: label }));
all.addEventListener('change', () => {
  for (const card of cards) {
    const wanted = all.value || voteOn(card.logo.name).animation;
    animate(card, canUse(card.logo, wanted) ? wanted : 'none');
  }
});

document.getElementById('show').addEventListener('change', (event) => {
  for (const card of cards) {
    const vote = voteOn(card.logo.name).vote || 'none';
    card.element.hidden = event.target.value !== '' && vote !== event.target.value;
  }
});

for (const button of document.querySelectorAll('.copy')) {
  button.addEventListener('click', async () => {
    const text = picksAsText();
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied! Now paste it in a message';
      setTimeout(() => { button.textContent = 'Copy my picks'; }, 3000);
    } catch {
      window.prompt('Copy this and send it back:', text);
    }
  });
}

save();
requestAnimationFrame(tick);
