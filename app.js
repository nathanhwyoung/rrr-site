/* RIVERS RULE RADIO: everything on the page that moves or changes.

   What happens on each visit:
     1. Pick one background tile at random (the list is in tiles.js).
     2. Ask Mixcloud for every episode, and draw a card for each one.
     3. When a visitor picks an episode, load Mixcloud's own player, and show
        the episode's description on its card if it has one.
     4. Once in a while, a kayaker paddles by. On very few visits, a line of
        text drifts across the window.

   No episodes are stored on this site. A new upload to Mixcloud shows up here
   the next time someone loads the page.

   This file is in the same order: settings, small helpers, episodes, player,
   background, kayaker, drifting lines, and at the bottom, the part that starts it all. */

'use strict';


/* ---- Settings ------------------------------------------------------------ */

const MIXCLOUD_PROFILE = 'https://www.mixcloud.com/RiversRuleRadio/';

// Mixcloud's public list of episodes. It needs no password or key, and gives
// at most 100 episodes at a time.
const EPISODES_URL = 'https://api.mixcloud.com/RiversRuleRadio/cloudcasts/?limit=100';

// Where to ask about a single episode. Mixcloud's name for the episode is added
// to the end.
const EPISODE_URL = 'https://api.mixcloud.com';

// Mixcloud's player. The options ask for the small, light version with no
// artwork. The episode to play is added to the end.
const PLAYER_URL = 'https://player-widget.mixcloud.com/widget/iframe/'
  + '?hide_cover=1&hide_artwork=1&light=1&mini=1&feed=';

// Stop asking for more episodes after this many batches of 100. The station is
// nowhere near this; it only prevents an endless loop if Mixcloud misbehaves.
const MAX_BATCHES = 50;

const MAX_TAGS_PER_CARD = 4;

// How long the kayaker stays away, in minutes. Each wait is a random length
// between the two numbers. The first is for his first visit after the page loads.
// He is meant to be a rare sight, so most short visits won't see him.
const FIRST_KAYAKER_WAIT = [5, 20];
const KAYAKER_WAIT = [30, 60];

// A line of text drifts by on very few visits: 1 in this many. When it does, it
// comes once, this many minutes in.
const LINE_ODDS = 25;
const LINE_WAIT = [3, 30];

// How fast a line drifts, in pixels per second.
const LINE_SPEED = 34;

// The lines that can drift by. Just one for now. To add another, put it on its
// own row in quotes, with a comma after it.
const LINES = [
  'what does it mean to attempt to experience something beautiful in this age of terror?',
];

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
                'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];


/* ---- Small helpers ------------------------------------------------------- */

/* Turn a length in seconds into something short to read:
   3511 becomes "59 min", 5400 becomes "1:30". */
function formatDuration(seconds) {
  if (!seconds) return '';

  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) return `${minutes} min`;
  return `${hours}:${String(minutes).padStart(2, '0')}`;
}

/* Turn Mixcloud's "2026-07-30T18:02:11Z" into "30 JUL 26".

   This reads the date straight out of the text. JavaScript's own Date would
   convert it to the visitor's time zone, which can move it by a day. */
function formatDate(timestamp) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(timestamp || '');
  if (!match) return '';

  const [, year, month, day] = match;
  return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year.slice(2)}`;
}

/* "1 play", "25 plays". */
function countOf(number, word) {
  return `${number} ${word}${number === 1 ? '' : 's'}`;
}

/* Make an HTML element with a class and some text (both optional).

   The text goes in as plain text, never as HTML. Episode titles come from
   outside this site, so this stops a title from adding code to the page. */
function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}


/* ---- Episodes: get them from Mixcloud ------------------------------------ */

/* Get every episode, newest first.

   Mixcloud sends them in batches. Each batch includes the address of the next
   one, so keep following those until there are no more. */
async function fetchEpisodes() {
  const episodes = [];
  let nextUrl = EPISODES_URL;

  for (let batch = 1; nextUrl && batch <= MAX_BATCHES; batch++) {
    const response = await fetch(nextUrl);
    if (!response.ok) throw new Error(`Mixcloud answered ${response.status}`);

    const result = await response.json();
    episodes.push(...(result.data || []));
    nextUrl = result.paging && result.paging.next;
  }

  return episodes;
}


/* Get one episode's description, or '' if it has none.

   The list above leaves descriptions out, so each one takes its own request. */
async function fetchDescription(episodeKey) {
  const response = await fetch(EPISODE_URL + episodeKey);
  if (!response.ok) throw new Error(`Mixcloud answered ${response.status}`);

  const episode = await response.json();
  return (episode.description || '').trim();
}


/* ---- Episodes: draw them ------------------------------------------------- */

/* Build the card for one episode. It has three parts, side by side:

     cover  |  title, date, tags  |  length, plays, Mixcloud link          */
function makeCard(episode) {
  const card = makeElement('article', 'show frame');
  card.dataset.feed = episode.key;   // Mixcloud's name for it; the player needs this

  card.append(
    makeCover(episode),
    makeCardBody(episode),
    makeCardSide(episode),
  );
  return card;
}

function makeCover(episode) {
  const pictures = episode.pictures || {};

  const cover = makeElement('img', 'show-cover');
  cover.loading = 'lazy';   // wait to download it until it's nearly on screen
  cover.alt = '';           // decorative: the title beside it says what it is
  cover.src = pictures['320wx320h'] || pictures.large || '';
  return cover;
}

function makeCardBody(episode) {
  const body = makeElement('div', 'show-body');

  // The title is a real button, so an episode can be played from the keyboard.
  const title = makeElement('h3', 'show-title');
  const playButton = makeElement('button', 'show-play', episode.name);
  playButton.type = 'button';
  title.append(playButton);

  body.append(title, makeElement('div', 'show-date', formatDate(episode.created_time)));

  const tags = (episode.tags || []).slice(0, MAX_TAGS_PER_CARD);
  if (tags.length > 0) {
    const tagRow = makeElement('div', 'show-tags');
    for (const tag of tags) tagRow.append(makeElement('span', 'tag caps muted', tag.name));
    body.append(tagRow);
  }

  return body;
}

function makeCardSide(episode) {
  const side = makeElement('div', 'show-side');

  const link = makeElement('a', 'show-meta', 'mixcloud →');
  link.href = episode.url;
  link.target = '_blank';
  link.rel = 'noopener';

  side.append(
    makeElement('span', 'show-dur', formatDuration(episode.audio_length)),
    makeElement('span', 'show-meta show-plays', countOf(episode.play_count || 0, 'play')),
    link,
  );
  return side;
}

/* Put an episode's description on its card, under the date. It stays there for
   the rest of the visit, so Mixcloud is only asked once per episode. */
async function showDescription(card) {
  if (card.dataset.description) return;   // already there, or on its way
  card.dataset.description = 'asked';

  try {
    const description = await fetchDescription(card.dataset.feed);
    if (!description) return;
    card.querySelector('.show-date').after(makeElement('p', 'show-description', description));
  } catch (error) {
    // The episode still plays without it. Picking the card again tries again.
    console.error(error);
    delete card.dataset.description;
  }
}

/* Fill the page with every episode, or explain what went wrong. */
async function showEpisodes() {
  const archive = document.getElementById('archive');
  const count = document.getElementById('archive-count');

  try {
    const episodes = await fetchEpisodes();
    archive.replaceChildren(...episodes.map(makeCard));   // replaces "Tuning in..."
    count.textContent = countOf(episodes.length, 'episode');
  } catch (error) {
    console.error(error);

    const link = makeElement('a', '', 'Mixcloud');
    link.href = MIXCLOUD_PROFILE;

    const message = makeElement('p', 'archive-status caps muted');
    message.append('Couldn’t reach Mixcloud just now. Every show is on ', link, '.');
    archive.replaceChildren(message);
  }
}


/* ---- The player ---------------------------------------------------------- */

function setUpPlayer() {
  const archive = document.getElementById('archive');
  const player = document.getElementById('deck-player');       // the row that holds the player
  const playerFrame = document.getElementById('deck-frame');   // Mixcloud's player itself
  const idleMessage = document.getElementById('deck-idle');    // "Dead air"
  const stopButton = document.getElementById('deck-stop');

  /* Give one card the red "playing" frame, and take it off the others. */
  function markAsPlaying(playingCard) {
    for (const card of archive.querySelectorAll('.show')) {
      card.classList.toggle('playing', card === playingCard);
    }
  }

  function play(card) {
    markAsPlaying(card);
    playerFrame.src = PLAYER_URL + encodeURIComponent(card.dataset.feed);
    player.hidden = false;
    idleMessage.hidden = true;
    showDescription(card);
  }

  function stop() {
    markAsPlaying(null);
    playerFrame.src = 'about:blank';   // unloading the player is what stops the sound
    player.hidden = true;
    idleMessage.hidden = false;
  }

  stopButton.addEventListener('click', stop);

  // Mark the player while it is stuck to the top of the window. site.css fills in
  // its border then, so the episodes passing under it don't show through.
  const deck = document.getElementById('deck');
  function markIfStuck() {
    deck.classList.toggle('stuck', deck.getBoundingClientRect().top <= 0);
  }
  window.addEventListener('scroll', markIfStuck, { passive: true });
  markIfStuck();

  // Clicking anywhere on a card plays it, except on its Mixcloud link or its
  // description (so selecting the text to copy it doesn't restart the show). One
  // listener on the whole list covers every card, including ones added later.
  archive.addEventListener('click', (event) => {
    if (event.target.closest('a, .show-description')) return;

    const card = event.target.closest('.show');
    if (card) play(card);
  });
}


/* ---- The background, and the Grey / B/W / Color switch ------------------- */

/* The image file for a tile in one of the three looks. tiles.js explains how
   the files are named. "still" asks for the version that doesn't move. */
function tileFile(tile, look, still) {
  const folder = still ? 'tiles/still' : 'tiles';
  if (look === 'color') return `${folder}/${tile.name}.webp`;
  if (look === 'grey' && tile.hasOwnGrey) return `${folder}/${tile.name}_grey.webp`;
  return `${folder}/${tile.name}_bw.webp`;
}

/* True if the visitor's device is set to avoid motion ("Reduce Motion" on an
   iPhone). Some people need that, because motion can make them ill. */
function prefersNoMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function setUpBackground() {
  const ground = document.getElementById('ground');
  const lookSwitch = document.getElementById('look');

  // One tile for the whole visit. The switch changes its look, not the tile.
  const tile = TILES[Math.floor(Math.random() * TILES.length)];

  // Visitors who avoid motion get the same tile, holding still.
  const still = prefersNoMotion();

  /* look is 'grey', 'bw' or 'color'. */
  function setLook(look) {
    // The class on <html> lets site.css change the rest of the page to match.
    document.documentElement.className = `look-${look}`;

    // Grey is faint, so the page is easy to read. The other two are full strength.
    ground.style.backgroundImage = `url("${tileFile(tile, look, still)}")`;
    ground.style.opacity = look === 'grey' ? tile.greyOpacity : 1;
  }

  lookSwitch.addEventListener('change', (event) => setLook(event.target.value));

  // Every visit starts on Grey. The last choice is not remembered.
  lookSwitch.querySelector('[value="grey"]').checked = true;
  setLook('grey');

  // The switch is hidden in index.html, because it does nothing without this file.
  lookSwitch.hidden = false;
}


/* ---- The kayaker ----------------------------------------------------------

   A small surprise. Now and then he turns up in one of three places, chosen at
   random, and leaves again. How he looks and moves is in site.css.

   To see him without the wait, add #kayak to the end of the site's address and
   reload. */

const KAYAKER_PLACES = [
  {
    // Crosses the whole window, in front of everything.
    className: 'kayak-window',
    moves: true,
    hasRoom: () => true,
    add: (kayaker) => {
      kayaker.style.top = `${randomBetween(15, 80)}%`;
      document.body.append(kayaker);
    },
  },
  {
    // Floats on the top edge of the player. Once the page is scrolled, the
    // player is at the very top of the window and there is no room above it.
    className: 'kayak-player',
    moves: false,
    hasRoom: () => document.getElementById('deck').getBoundingClientRect().top > 70,
    add: (kayaker) => document.getElementById('deck').append(kayaker),
  },
  {
    // Floats on the top edge of the footer.
    className: 'kayak-footer',
    moves: false,
    hasRoom: () => isOnScreen('.footer'),
    add: (kayaker) => document.querySelector('.footer').append(kayaker),
  },
];

function randomBetween(low, high) {
  return low + Math.random() * (high - low);
}

function isOnScreen(selector) {
  const box = document.querySelector(selector).getBoundingClientRect();
  return box.bottom > 0 && box.top < window.innerHeight;
}

/* Wait a while, then send him by. */
function scheduleKayaker([shortest, longest]) {
  const inAHurry = window.location.hash === '#kayak';
  const minutes = inAHurry ? 0.02 : randomBetween(shortest, longest);
  setTimeout(sendKayaker, minutes * 60 * 1000);
}

function sendKayaker() {
  const still = prefersNoMotion();

  // Only places the visitor can see right now. If they avoid motion, only the
  // places where he stays put.
  const places = KAYAKER_PLACES.filter((place) => place.hasRoom() && !(still && place.moves));

  // Nowhere to go, or the visitor is in another tab: try again later.
  if (places.length === 0 || document.hidden) {
    scheduleKayaker(KAYAKER_WAIT);
    return;
  }

  const place = places[Math.floor(Math.random() * places.length)];
  const kayaker = makeElement('img', `kayak ${place.className}`);
  kayaker.src = still ? 'gifs/kayak-still.gif' : 'gifs/kayak.gif';
  kayaker.alt = '';   // decorative

  // Each visit is one CSS animation. When it ends, he's gone until next time.
  kayaker.addEventListener('animationend', () => {
    kayaker.remove();
    scheduleKayaker(KAYAKER_WAIT);
  });

  place.add(kayaker);
}


/* ---- The drifting lines ---------------------------------------------------

   Most visitors will never see this. On 1 visit in 25, a line of text drifts
   across the window from right to left, once. How it looks is in site.css.

   To see it for certain, add #line to the end of the site's address and reload. */

function maybeScheduleLine() {
  if (window.location.hash === '#line') {
    setTimeout(sendLine, 1000);
  } else if (Math.random() < 1 / LINE_ODDS) {
    waitForLine();
  }
}

function waitForLine() {
  setTimeout(sendLine, randomBetween(...LINE_WAIT) * 60 * 1000);
}

async function sendLine() {
  // If the visitor is in another tab, or the kayaker is here, try again later.
  if (document.hidden || document.querySelector('.kayak')) {
    waitForLine();
    return;
  }

  // Its typeface is only downloaded now, because most visits never need it.
  if (document.fonts) await document.fonts.load('30px "Workbench"').catch(() => {});

  const text = LINES[Math.floor(Math.random() * LINES.length)];
  const line = prefersNoMotion()
    ? makeElement('p', 'drifting-line in-place', text)   // fades in and out without moving
    : makeWavyLine(text);
  line.style.top = `${randomBetween(20, 70)}%`;
  document.body.append(line);

  // Long lines and wide windows take longer to cross, so the speed is the same.
  line.style.setProperty('--trip', `${(window.innerWidth + line.offsetWidth) / LINE_SPEED}s`);

  line.addEventListener('animationend', () => line.remove());
}

/* Put every letter in its own box, so each can stretch and bob a little later
   than the one before it. Screen readers get the whole line, not the loose letters. */
function makeWavyLine(text) {
  const line = makeElement('p', 'drifting-line');
  line.setAttribute('role', 'img');
  line.setAttribute('aria-label', text);

  [...text].forEach((character, position) => {
    const letter = makeElement('span', 'letter', character);
    letter.style.setProperty('--position', position);
    line.append(letter);
  });
  return line;
}


/* ---- Start --------------------------------------------------------------- */

// index.html loads this file with "defer", so the page is ready by now.
setUpBackground();
setUpPlayer();
showEpisodes();
scheduleKayaker(FIRST_KAYAKER_WAIT);
maybeScheduleLine();
