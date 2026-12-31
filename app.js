/* RIVERS RULE RADIO: everything on the page that moves or changes.

   What happens on each visit:
     1. Pick one background tile at random (the list is in tiles.js), and one
        version of the logo. In Full mode, visitors can change the tile.
     2. Ask Mixcloud for every episode, and draw a card for each one.
     3. Ask Mixcloud for the station's playlists. Each one is a show, and gets
        a button and a page of its own.
     4. When a visitor picks an episode, load Mixcloud's own player, and show
        the episode's description on its card if it has one.
     5. Once in a while, a kayaker paddles by. On some visits, a line of
        text drifts across the window.

   No episodes or shows are stored on this site. A new upload or playlist on
   Mixcloud shows up here the next time someone loads the page.

   This file is in the same order: settings, small helpers, episodes, shows, player,
   play and pause, Full mode, background, logo, kayaker, drifting lines, and at the bottom, the part that starts it all. */

'use strict';


/* ---- Settings ------------------------------------------------------------ */

const MIXCLOUD_PROFILE = 'https://www.mixcloud.com/RiversRuleRadio/';

// Mixcloud's public list of episodes. It needs no password or key, and gives
// at most 100 episodes at a time.
const EPISODES_URL = 'https://api.mixcloud.com/RiversRuleRadio/cloudcasts/?limit=100';

// The station's playlists. Each one is a show.
const PLAYLISTS_URL = 'https://api.mixcloud.com/RiversRuleRadio/playlists/?limit=100';

// Where to ask about a single episode. Mixcloud's name for the episode is added
// to the end.
const EPISODE_URL = 'https://api.mixcloud.com';

// Mixcloud's player. The options ask for the small, light version with no
// artwork. The episode to play is added to the end.
const PLAYER_URL = 'https://player-widget.mixcloud.com/widget/iframe/'
  + '?hide_cover=1&hide_artwork=1&light=1&mini=1&feed=';

// Mixcloud's script for working its player from another page. How to use it:
// https://www.mixcloud.com/developers/widget/
const PLAYER_CONTROLS_URL = 'https://widget.mixcloud.com/media/js/widgetApi.js';

// Stop asking for more episodes after this many batches of 100. The station is
// nowhere near this; it only prevents an endless loop if Mixcloud misbehaves.
const MAX_BATCHES = 50;

const MAX_TAGS_PER_CARD = 4;

// How long the kayaker stays away, in minutes. Each wait is a random length
// between the two numbers. The first is for his first visit after the page loads.
// He is meant to be a rare sight, so most short visits won't see him.
const FIRST_KAYAKER_WAIT = [5, 20];
const KAYAKER_WAIT = [30, 60];

// How fast a line of text drifts by, in pixels per second.
const LINE_SPEED = 34;

// The lines of text that can drift by. Each has its own chance on every visit,
// and comes once at most.
//   odds   1 visit in this many gets it
//   wait   how many minutes in, somewhere between these two numbers
const LINES = [
  { text: 'we like to play music for you', odds: 4, wait: [1, 10] },
];

// The versions of the logo. Each visit gets one.
//   odds    how many visits out of 100 get this one. They should add up to 100.
//   file    the picture, not moving
//   frames  for one with a movement of its own: a picture of every frame, stacked
//           top to bottom like a film strip
//   times   how long each of those frames lasts, in thousandths of a second
//   style   how site.css treats it: "smooth" is the balloon drawing, "pixels"
//           keeps blocky ones blocky, and "colors" makes the colors slowly change
//
// They all move as if seen through water, on top of any movement of their own.
const LOGOS = [
  { name: 'original', odds: 80, file: 'img/logos/original.webp', style: 'smooth' },
  { name: 'cga', odds: 5, file: 'img/logos/cga.webp', style: 'pixels' },
  {
    // Still for 5 seconds, then a quick glitch, six different ways.
    name: 'one_bit', odds: 5, file: 'img/logos/one_bit_still.webp', style: 'pixels',
    frames: 'img/logos/one_bit_frames.webp',
    times: Array(6).fill([5000, 125, 125, 125, 125]).flat(),
  },
  { name: 'split_channels', odds: 5, file: 'img/logos/split_channels.webp', style: 'pixels colors' },
  {
    // A band of light passes over, then a pause.
    name: 'topo', odds: 5, file: 'img/logos/topo_still.webp', style: 'pixels',
    frames: 'img/logos/topo_frames.webp',
    times: [917, ...Array(26).fill(83), 2917],
  },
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

/* Tell GoatCounter, the visit counter, about something besides the visit itself.
   index.html loads it. If it is blocked or broken, the site carries on without it. */
function countVisit(details) {
  try {
    if (window.goatcounter && window.goatcounter.count) window.goatcounter.count(details);
  } catch (error) {
    console.error(error);
  }
}


/* ---- Episodes: get them from Mixcloud ------------------------------------ */

/* Get a whole list from Mixcloud: episodes (newest first), playlists, or the
   episodes in a playlist.

   Mixcloud sends lists in batches. Each batch includes the address of the next
   one, so keep following those until there are no more. */
async function fetchList(address) {
  const items = [];
  let nextUrl = address;

  for (let batch = 1; nextUrl && batch <= MAX_BATCHES; batch++) {
    const response = await fetch(nextUrl);
    if (!response.ok) throw new Error(`Mixcloud answered ${response.status}`);

    const result = await response.json();
    items.push(...(result.data || []));
    nextUrl = result.paging && result.paging.next;
  }

  return items;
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
    const episodes = await fetchList(EPISODES_URL);
    archive.replaceChildren(...episodes.map(makeCard));   // replaces "Tuning in..."
    count.textContent = countOf(episodes.length, 'episode');
    await setUpShows();
  } catch (error) {
    console.error(error);

    const link = makeElement('a', '', 'Mixcloud');
    link.href = MIXCLOUD_PROFILE;

    const message = makeElement('p', 'archive-status caps muted');
    message.append('Couldn’t reach Mixcloud just now. Every show is on ', link, '.');
    archive.replaceChildren(message);
  }
}


/* ---- Shows ----------------------------------------------------------------

   To put an episode in a show, add it to that show's playlist on Mixcloud. To
   start a new show, make a new playlist. Nothing here needs to change.

   Show pages aren't separate files. Each has its own address, such as
   #show/bundle-of-joy, and opening one hides the episodes from other shows.
   The page never reloads, so whatever is playing keeps playing. */

/* Get the shows: [{ slug, name, url, episodeKeys }, ...], in ABC order. */
async function fetchShows() {
  const playlists = await fetchList(PLAYLISTS_URL);

  const shows = await Promise.all(playlists.map(async (playlist) => {
    try {
      const episodes = await fetchList(`${EPISODE_URL}${playlist.key}cloudcasts/?limit=100`);
      return {
        slug: playlist.slug,
        name: playlist.name,
        url: playlist.url,
        episodeKeys: new Set(episodes.map((episode) => episode.key)),
      };
    } catch (error) {
      console.error(error);   // leave out this one show, and keep the rest
      return null;
    }
  }));

  return shows
    .filter((show) => show && cardsIn(show).length > 0)   // skips playlists of other stations' mixes
    .sort((a, b) => a.name.localeCompare(b.name));
}

/* The cards on the page that belong to a show. */
function cardsIn(show) {
  const cards = [...document.querySelectorAll('#archive .show')];
  return cards.filter((card) => show.episodeKeys.has(card.dataset.feed));
}

/* Add the row of show buttons, and open the show in the address, if any. If
   Mixcloud won't give us the playlists, the full list of episodes still works. */
async function setUpShows() {
  let shows = [];
  try {
    shows = await fetchShows();
  } catch (error) {
    console.error(error);
  }
  if (shows.length === 0) return;

  const nav = document.getElementById('shows');
  nav.append(makeShowLink('All', '#all'));
  for (const show of shows) nav.append(makeShowLink(show.name, `#show/${show.slug}`));

  // Last in the row, Random plays one episode, chosen from all of them, and shows only that one.
  // Pressing it again picks another.
  let randomPick = null;
  const randomLink = makeShowLink('Random', '#random');
  randomLink.classList.add('random');
  randomLink.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;   // opening a new tab or window
    const card = pickRandomCard();
    randomPick = { name: 'Random', address: '#random', episodeKeys: new Set([card.dataset.feed]) };
    openShow(randomPick);
    card.querySelector('.show-play').click();   // the same as picking it by hand
  });
  nav.append(randomLink);

  nav.hidden = false;

  const openFromAddress = () => {
    // Coming Back to Random shows the last pick again, without restarting it. If
    // there is no pick yet (the page was just loaded), this opens every episode.
    if (window.location.hash === '#random' && randomPick) {
      openShow(randomPick);
      return;
    }
    const slug = decodeURIComponent(window.location.hash).replace(/^#show\//, '');
    const show = shows.find((each) => each.slug === slug);
    openShow(show);
    if (show) countVisit({ path: `/show/${show.slug}`, title: show.name });
  };
  window.addEventListener('hashchange', openFromAddress);   // a button, or the Back button
  openFromAddress();
}

function makeShowLink(name, address) {
  const link = makeElement('a', 'show-link frame-sm', name);
  link.href = address;
  return link;
}

/* Any episode but the one that is playing. */
function pickRandomCard() {
  const cards = [...document.querySelectorAll('#archive .show')];
  const others = cards.filter((card) => !card.classList.contains('playing'));
  const choices = others.length > 0 ? others : cards;
  return choices[Math.floor(Math.random() * choices.length)];
}

/* Show one show's episodes, or every episode if no show is given. */
function openShow(show) {
  const cards = [...document.querySelectorAll('#archive .show')];
  const visible = show ? cardsIn(show) : cards;
  for (const card of cards) card.hidden = !visible.includes(card);

  document.getElementById('archive-name').textContent = show ? show.name : 'Episodes';
  document.getElementById('archive-count').textContent = countOf(visible.length, 'episode');
  document.title = show ? `${show.name} | Rivers Rule Radio` : 'Rivers Rule Radio';

  const mixcloudLink = document.getElementById('show-mixcloud');
  const hasPlaylist = Boolean(show && show.url);   // Random has none
  mixcloudLink.hidden = !hasPlaylist;
  if (hasPlaylist) mixcloudLink.href = show.url;

  const nav = document.getElementById('shows');
  const address = show ? show.address || `#show/${show.slug}` : '#all';
  for (const link of nav.querySelectorAll('.show-link')) {
    if (link.getAttribute('href') === address) {
      link.setAttribute('aria-current', 'page');
      nav.scrollLeft = link.offsetLeft - nav.offsetLeft - 40;   // on phones, slide it into view
    } else {
      link.removeAttribute('aria-current');
    }
  }
}


/* ---- The player ---------------------------------------------------------- */

function setUpPlayer() {
  const archive = document.getElementById('archive');
  const player = document.getElementById('deck-player');       // the row that holds the player
  const playerFrame = document.getElementById('deck-frame');   // Mixcloud's player itself
  const idleMessage = document.getElementById('deck-idle');    // "Dead air"
  const stopButton = document.getElementById('deck-stop');
  const fullButton = document.getElementById('full-open');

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
    stopButton.hidden = false;
    fullButton.hidden = false;
    document.getElementById('full-play').hidden = true;   // back once the new player is ready
    showDescription(card);

    // Mixcloud's name for an episode looks like /RiversRuleRadio/episode-name/
    const episodeName = card.dataset.feed.split('/').filter(Boolean).pop();
    countVisit({
      path: `play/${episodeName}`,
      title: card.querySelector('.show-play').textContent,
      event: true,
    });
  }

  function stop() {
    markAsPlaying(null);
    playerFrame.src = 'about:blank';   // unloading the player is what stops the sound
    player.hidden = true;
    idleMessage.hidden = false;
    stopButton.hidden = true;
    fullButton.hidden = true;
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


/* ---- Play and pause -------------------------------------------------------

   Starts an episode as soon as it is picked. Some browsers may not allow that,
   and then the visitor presses play.

   Also our own button for Mixcloud's player, for Full mode, where the player itself
   is invisible. The button's word follows what the player says it is doing, so
   it is right even if the episode ends or was paused somewhere else.

   If Mixcloud's script can't be reached, the button stays hidden, episodes wait
   for the visitor to press play, and everything else works as usual. */

function setUpPlayButton() {
  const button = document.getElementById('full-play');
  const playerFrame = document.getElementById('deck-frame');
  let controls = null;   // the way to talk to the player, once it is ready

  function showState(isPlaying) {
    button.textContent = isPlaying ? 'Pause' : 'Play';
  }

  // Every episode is a fresh copy of the player, so connect again each time.
  playerFrame.addEventListener('load', async () => {
    controls = null;
    button.hidden = true;

    const address = playerFrame.src;
    if (!address.startsWith('https:')) return;   // empty: nothing is playing

    try {
      await loadPlayerControls();
      const player = window.Mixcloud.PlayerWidget(playerFrame);
      await player.ready;
      const isPaused = await player.getIsPaused();
      if (playerFrame.src !== address) return;   // another episode was picked meanwhile

      player.events.play.on(() => showState(true));
      player.events.pause.on(() => showState(false));
      player.events.ended.on(() => showState(false));

      controls = player;
      showState(!isPaused);
      button.hidden = false;
      if (isPaused) player.play();
    } catch (error) {
      console.error(error);
    }
  });

  function toggle() {
    if (controls) controls.togglePlay();
  }

  button.addEventListener('click', toggle);

  // In Full mode, the space bar does the same. Normally it presses whichever button
  // is selected, such as Exit, so preventDefault stops that. Some browsers press
  // the button when the key comes back up, so it has to be stopped there too.
  // Enter still presses buttons.
  function onSpaceBar(event) {
    if (event.key !== ' ' || !document.body.classList.contains('full')) return;
    event.preventDefault();
    if (event.type === 'keydown' && !event.repeat) toggle();   // holding it down counts once
  }
  document.addEventListener('keydown', onSpaceBar);
  document.addEventListener('keyup', onSpaceBar);
}

/* Get Mixcloud's script, the first time an episode is picked. */
let playerControls = null;

function loadPlayerControls() {
  if (!playerControls) {
    playerControls = new Promise((resolve, reject) => {
      const script = makeElement('script');
      script.src = PLAYER_CONTROLS_URL;
      script.onload = resolve;
      script.onerror = () => {
        playerControls = null;   // so the next episode tries again
        reject(new Error('Couldn’t load Mixcloud’s player controls'));
      };
      document.head.append(script);
    });
  }
  return playerControls;
}


/* ---- Full mode ------------------------------------------------------------

   Hides everything but the background, the logo, what is playing, and a few
   buttons. site.css does the hiding, whenever <body> has the class "full".

   Mixcloud's player is made invisible but stays where it is on the page.
   Moving it or taking it away would make it reload, and the music would stop. */

function setUpFullMode() {
  const fullMode = document.getElementById('full');
  const openButton = document.getElementById('full-open');
  const exitButton = document.getElementById('full-exit');
  const screenButton = document.getElementById('full-screen');
  const lookSwitch = document.getElementById('look');   // Grey / Color
  const homeLink = document.getElementById('home');     // the logo
  let scrolledTo = 0;   // where the visitor was in the list, to put them back there

  function open() {
    const card = document.querySelector('#archive .show.playing');
    if (!card) return;

    document.getElementById('full-title').textContent = card.querySelector('.show-play').textContent;
    document.getElementById('full-date').textContent = card.querySelector('.show-date').textContent;

    scrolledTo = window.scrollY;
    document.body.classList.add('full');
    fullMode.append(lookSwitch);   // the same switch, borrowed until Exit
    fullMode.hidden = false;
    homeLink.removeAttribute('href');   // the logo is only a link on the main page
    window.scrollTo(0, 0);
    exitButton.focus();
  }

  function exit() {
    if (document.fullscreenElement) document.exitFullscreen();
    document.body.classList.remove('full');
    fullMode.hidden = true;
    homeLink.setAttribute('href', '#all');
    document.querySelector('.archive-top').append(lookSwitch);
    window.scrollTo(0, scrolledTo);
    openButton.focus({ preventScroll: true });
  }

  async function switchScreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch (error) {
      console.error(error);   // the browser said no; Full mode works without it
    }
  }

  openButton.addEventListener('click', open);
  exitButton.addEventListener('click', exit);
  screenButton.addEventListener('click', switchScreen);
  screenButton.hidden = !document.fullscreenEnabled;

  // The browser can also leave full screen by itself, so the button's words
  // follow what really happened.
  document.addEventListener('fullscreenchange', () => {
    screenButton.textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen';
  });

  // Esc leaves full screen first (the browser does that), then Full mode.
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !fullMode.hidden && !document.fullscreenElement) exit();
  });
}


/* ---- The background, and the Grey / Color switch ------------------------- */

/* The picture file for a tile. "still" asks for the version that doesn't move.
   Grey and Color share it, so it plays on when the visitor switches. */
function tileFile(tile, still) {
  return `${still ? 'tiles/still' : 'tiles'}/${tile.name}.webp`;
}

/* What turns a tile's color picture into its Grey one. tiles.js explains the
   numbers. */
function greyFilter(tile) {
  return `grayscale(1) brightness(${tile.greyBrightness}) contrast(${tile.greyContrast})`;
}

/* True if the visitor's device is set to avoid motion ("Reduce Motion" on an
   iPhone). Some people need that, because motion can make them ill. */
function prefersNoMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/* A copy of a list, in a random order. */
function shuffled(list) {
  const left = [...list];
  const result = [];
  while (left.length > 0) {
    const pick = Math.floor(Math.random() * left.length);
    result.push(...left.splice(pick, 1));
  }
  return result;
}

function setUpBackground() {
  const ground = document.getElementById('ground');
  const lookSwitch = document.getElementById('look');

  // Every visit has its own order. The first tile is the visit's background, and
  // it only changes if the visitor changes it, in Full mode.
  const tiles = shuffled(TILES);
  let position = 0;
  let look = 'grey';   // or 'color'

  // Visitors who avoid motion get the same tiles, holding still.
  const still = prefersNoMotion();

  /* The tile some steps ahead of this one (or behind, with a minus). After the
     last comes the first again. */
  function tileAt(steps) {
    return tiles[(position + steps + tiles.length) % tiles.length];
  }

  function draw() {
    const tile = tileAt(0);
    ground.style.backgroundImage = `url("${tileFile(tile, still)}")`;
    ground.style.filter = look === 'grey' ? greyFilter(tile) : 'none';
    ground.style.opacity = look === 'grey' ? tile.greyOpacity : 1;
  }

  /* The switch changes the tile's look, not the tile. */
  function setLook(newLook) {
    look = newLook;
    // The class on <html> lets site.css change the rest of the page to match.
    document.documentElement.className = `look-${look}`;
    draw();
  }

  /* Download a tile, then do something with it (optional). */
  function fetchTile(tile, whenReady) {
    const picture = new Image();
    if (whenReady) {
      picture.onload = whenReady;
      picture.onerror = whenReady;
    }
    picture.src = tileFile(tile, still);
  }

  /* Go to another tile: 1 is the next one, -1 the one before. The old tile stays
     until the new one has arrived, so the window is never blank. */
  function changeTile(steps) {
    position = (position + steps + tiles.length) % tiles.length;
    const wanted = position;
    fetchTile(tileAt(0), () => {
      if (position !== wanted) return;   // they have already moved on
      draw();
      fetchTile(tileAt(1));   // get the next one early, so it appears at once
    });
  }

  document.getElementById('tile-back').addEventListener('click', () => changeTile(-1));
  document.getElementById('tile-next').addEventListener('click', () => changeTile(1));
  document.getElementById('full-open').addEventListener('click', () => fetchTile(tileAt(1)));

  // The left and right arrow keys, in Full mode only. preventDefault keeps them
  // from also moving the Grey / Color switch, which still has up and down.
  document.addEventListener('keydown', (event) => {
    if (!document.body.classList.contains('full')) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;   // the browser's own shortcuts
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    changeTile(event.key === 'ArrowRight' ? 1 : -1);
  });

  lookSwitch.addEventListener('change', (event) => setLook(event.target.value));

  // Every visit starts on Grey. The last choice is not remembered.
  lookSwitch.querySelector('[value="grey"]').checked = true;
  setLook('grey');

  // The switch is hidden in index.html, because it does nothing without this file.
  lookSwitch.hidden = false;
}


/* ---- The logo -------------------------------------------------------------

   To see a certain one, add its name to the end of the site's address, like this:
   ?logo=topo */

function setUpLogo() {
  const wanted = new URLSearchParams(window.location.search).get('logo');
  const logo = LOGOS.find((one) => one.name === wanted) || pickLogo();

  const image = document.getElementById('logo');
  if (!prefersNoMotion()) {
    image.addEventListener('load', () => {
      if (!logo.frames) {
        rippleLogo(image, image, [1000]);   // one frame, all the time
        return;
      }
      const strip = new Image();
      strip.onload = () => rippleLogo(image, strip, logo.times);
      strip.src = logo.frames;
    }, { once: true });
  }
  image.src = logo.file;
  image.className = `logo ${logo.style}`;
  image.hidden = false;
}

/* Clicking the logo goes home: every episode, at the top of the page. The link's
   own address, #all, brings the episodes back (see "Shows"), and this does the
   scrolling. The page doesn't reload, so the music keeps playing.

   Full mode takes the address off the link, which makes it an ordinary picture. */
function setUpHomeLink() {
  const home = document.getElementById('home');
  home.addEventListener('click', (event) => {
    if (!home.hasAttribute('href')) {   // Full mode
      event.preventDefault();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;   // opening a new tab or window
    window.scrollTo(0, 0);
  });
}

/* Pick a logo by its odds: choose a number from 0 to 100, then count through the
   list until the odds so far add up to more than that. */
function pickLogo() {
  const number = Math.random() * 100;
  let total = 0;
  return LOGOS.find((logo) => (total += logo.odds) > number) || LOGOS[0];
}

/* Make the logo look like it is under water. This swaps the picture for a canvas,
   and redraws it 12 times a second, one row of pixels at a time, with each row
   pushed a little to the left or right.

   "strip" holds the frames, stacked top to bottom, and "times" says how long each
   one lasts. When they have all been shown, it starts over. */
function rippleLogo(image, strip, times) {
  const width = image.naturalWidth;
  const height = image.naturalHeight;

  const canvas = makeElement('canvas', image.className);
  canvas.width = width;
  canvas.height = height;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', image.alt);
  const context = canvas.getContext('2d');

  const loopLength = times.reduce((sum, time) => sum + time, 0);

  function frameAt(seconds) {
    let left = (seconds * 1000) % loopLength;
    let frame = 0;
    while (left >= times[frame]) {
      left -= times[frame];
      frame += 1;
    }
    return frame;
  }

  function draw(seconds) {
    const top = frameAt(seconds) * height;   // where this frame starts in the strip
    context.clearRect(0, 0, width, height);
    for (let row = 0; row < height; row++) {
      // Two waves, a slow wide one and a small one going the other way.
      const y = row / height;
      const push = Math.sin(y * 14 + seconds * 1.1) * 0.011 + Math.sin(y * 31 - seconds * 0.8) * 0.005;
      context.drawImage(strip, 0, top + row, width, 1, Math.round(push * width), row, width, 1);
    }
  }

  let lastDrawn = 0;
  function tick(now) {   // "now" is in milliseconds
    if (now - lastDrawn > 80 && isOnScreen('.masthead')) {
      lastDrawn = now;
      draw(now / 1000);
    }
    requestAnimationFrame(tick);
  }

  draw(performance.now() / 1000);
  image.replaceWith(canvas);
  requestAnimationFrame(tick);
}


/* ---- The kayaker ----------------------------------------------------------

   A small surprise. Now and then he turns up in one of three places, chosen at
   random, and leaves again. How he looks and moves is in site.css.

   To see him without the wait, add #kayak to the end of the site's address and
   reload. */

const KAYAKER_PLACES = [
  {
    // Crosses the whole window, in front of everything. Half the time he goes
    // right to left, and half the time left to right.
    className: 'kayak-window',
    moves: true,
    hasRoom: () => true,
    add: (kayaker) => {
      kayaker.style.top = `${randomBetween(15, 80)}%`;
      if (Math.random() < 0.5) kayaker.classList.add('rightward');
      document.body.append(kayaker);
    },
  },
  {
    // Floats on the top edge of the player. Once the page is scrolled, the
    // player is at the very top of the window and there is no room above it.
    // In Full mode the player is invisible, and he would be too.
    className: 'kayak-player',
    moves: false,
    hasRoom: () => !document.body.classList.contains('full')
      && document.getElementById('deck').getBoundingClientRect().top > 70,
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

   On some visits, a line of text drifts across the window from right to left,
   once. The lines, and how often each one comes, are in the settings at the top.
   How they look is in site.css.

   To see the first one, add #line-1 to the address and reload. */

function maybeScheduleLines() {
  LINES.forEach((line, position) => {
    if (window.location.hash === `#line-${position + 1}`) {
      setTimeout(sendLine, 1000, line);   // after one second, run sendLine(line)
    } else if (Math.random() < 1 / line.odds) {
      waitForLine(line);
    }
  });
}

function waitForLine(line) {
  setTimeout(sendLine, randomBetween(...line.wait) * 60 * 1000, line);
}

async function sendLine(chosen) {
  // If the visitor is in another tab, or the kayaker or another line is here, try
  // again later.
  if (document.hidden || document.querySelector('.kayak, .drifting-line')) {
    waitForLine(chosen);
    return;
  }

  // Its typeface is only downloaded now, because most visits never need it.
  if (document.fonts) await document.fonts.load('30px "Workbench"').catch(() => {});

  const { text } = chosen;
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
setUpLogo();
setUpHomeLink();
setUpPlayer();
setUpPlayButton();
setUpFullMode();
showEpisodes();
scheduleKayaker(FIRST_KAYAKER_WAIT);
maybeScheduleLines();
