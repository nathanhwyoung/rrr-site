/* RIVERS RULE RADIO, the stripped-down site.

   On each visit: pick a ground tile, ask Mixcloud's API for every episode,
   draw a card for each, and load the real Mixcloud widget when one is picked.
   Nothing is stored here, so a new upload to Mixcloud appears on the next page
   load with nobody touching this site.

   Everything from the API is put on the page with textContent or as an
   attribute, never as HTML, so an episode title cannot inject markup. */

(function () {
  'use strict';

  var API = 'https://api.mixcloud.com/RiversRuleRadio/cloudcasts/?limit=100';
  var WIDGET = 'https://player-widget.mixcloud.com/widget/iframe/'
    + '?hide_cover=1&hide_artwork=1&light=1&mini=1&feed=';
  var PROFILE = 'https://www.mixcloud.com/RiversRuleRadio/';
  var MAX_PAGES = 50;   // 100 per page: a guard against a paging loop, not a limit
  var MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
                'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

  /* 3511 seconds -> "59 min"; 5400 -> "1:30". Same rule as rrr2's build.py. */
  function hhmm(seconds) {
    if (!seconds) return '';
    var mins = Math.round(seconds / 60);
    var h = Math.floor(mins / 60), m = mins % 60;
    return h ? h + ':' + (m < 10 ? '0' : '') + m : m + ' min';
  }

  /* "2026-07-30T18:02:11Z" -> "30 JUL 26". Reads the date straight off the
     string (the UTC day, as build.py did) rather than through Date, so the
     visitor's time zone cannot shift it by a day. */
  function pretty(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    if (!m) return '';
    return (+m[3]) + ' ' + MONTHS[+m[2] - 1] + ' ' + m[1].slice(2);
  }

  /* Every episode, newest first, following Mixcloud's `paging.next` links. */
  function fetchAll(fetchImpl) {
    var all = [];
    function page(url, n) {
      return fetchImpl(url).then(function (r) {
        if (!r.ok) throw new Error('Mixcloud answered ' + r.status);
        return r.json();
      }).then(function (d) {
        all = all.concat(d.data || []);
        var next = d.paging && d.paging.next;
        return next && n < MAX_PAGES ? page(next, n + 1) : all;
      });
    }
    return page(API, 1);
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function card(x) {
    var a = el('article', 'show frame');
    a.dataset.feed = x.key;

    var pics = x.pictures || {};
    var img = el('img', 'show-cover');
    img.loading = 'lazy';
    img.alt = '';
    img.src = pics['320wx320h'] || pics.large || '';
    a.appendChild(img);

    var body = el('div', 'show-body');
    var h3 = el('h3', 'show-title');
    var play = el('button', 'show-play', x.name);
    play.type = 'button';
    h3.appendChild(play);
    body.appendChild(h3);
    body.appendChild(el('div', 'show-date', pretty(x.created_time)));
    var tags = el('div', 'show-tags');
    (x.tags || []).slice(0, 4).forEach(function (t) {
      tags.appendChild(el('span', 'tag caps muted', t.name));
    });
    if (tags.children.length) body.appendChild(tags);
    a.appendChild(body);

    var side = el('div', 'show-side');
    side.appendChild(el('span', 'show-dur', hhmm(x.audio_length)));
    var n = x.play_count || 0;
    side.appendChild(el('span', 'show-meta show-plays', n + (n === 1 ? ' play' : ' plays')));
    var link = el('a', 'show-meta', 'mixcloud →');
    link.href = x.url;
    link.target = '_blank';
    link.rel = 'noopener';
    side.appendChild(link);
    a.appendChild(side);
    return a;
  }

  function init() {
    var ground = document.getElementById('ground');
    var archive = document.getElementById('archive');
    var count = document.getElementById('archive-count');
    var frame = document.getElementById('deck-frame');
    var player = document.getElementById('deck-player');
    var idle = document.getElementById('deck-idle');

    // One ground per visit, at the opacity solved for that tile.
    var tiles = (ground && ground.dataset.tiles || '').split(' ').filter(Boolean);
    if (tiles.length) {
      var pick = tiles[Math.floor(Math.random() * tiles.length)].split(',');
      ground.style.backgroundImage = 'url("gifs/' + pick[0] + '")';
      ground.style.opacity = pick[1];
    }

    function mark(show) {
      [].forEach.call(archive.querySelectorAll('.show'), function (s) {
        s.classList.toggle('playing', s === show);
      });
    }

    function load(show) {
      mark(show);
      frame.src = WIDGET + encodeURIComponent(show.dataset.feed);
      player.hidden = false;
      idle.hidden = true;
    }

    function stop() {
      mark(null);
      frame.src = 'about:blank';
      player.hidden = true;
      idle.hidden = false;
    }

    document.getElementById('deck-stop').addEventListener('click', stop);

    // One listener for every card. A click on the Mixcloud link stays a link.
    archive.addEventListener('click', function (e) {
      if (e.target.closest('a')) return;
      var show = e.target.closest('.show');
      if (show) load(show);
    });

    return fetchAll(window.fetch.bind(window)).then(function (shows) {
      archive.textContent = '';
      shows.forEach(function (x) { archive.appendChild(card(x)); });
      count.textContent = shows.length + (shows.length === 1 ? ' episode' : ' episodes');
    }).catch(function () {
      // Say so plainly, and point at where the shows are. No fake list.
      archive.textContent = '';
      var p = el('p', 'archive-status caps muted', 'Couldn’t reach Mixcloud just now. Every show is on ');
      var a = el('a', null, 'Mixcloud');
      a.href = PROFILE;
      p.appendChild(a);
      p.appendChild(document.createTextNode('.'));
      archive.appendChild(p);
    });
  }

  window.RRR = { hhmm: hhmm, pretty: pretty, fetchAll: fetchAll, card: card, init: init, API: API, WIDGET: WIDGET };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
