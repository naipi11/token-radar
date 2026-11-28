// Token Radar dashboard: no framework, no network. Reads window.RADAR from
// ../data.js, written by main.ts from the same board the gate checks.
(function () {
  'use strict';
  var D = window.RADAR;
  if (!D) { document.body.innerHTML = '<p>data.js did not load.</p>'; return; }
  var rows = D.rows;
  var live = D.live;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function money(n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + Math.round(n / 1e6).toLocaleString('en-US') + 'M';
    if (n >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function pct(v) {
    if (v === null || v === undefined) return '—';
    var s = (v > 0 ? '+' : '') + v.toFixed(1) + '%';
    return s;
  }
  function pctClass(v) { return v === null || v === undefined ? '' : v >= 0 ? 'pos' : 'neg'; }
  function ageText(days) {
    if (days === null || days === undefined) return '—';
    if (days < 365) return days + 'd';
    return (days / 365).toFixed(1) + 'y';
  }

  /* ---- header stats + model strip ---- */
  var wlCount = rows.filter(function (r) { return r.watchlist; }).length;
  $('stats').innerHTML =
    '<div class="stat"><b>' + rows.length + '</b><span>ranked</span></div>' +
    '<div class="stat"><b>' + wlCount + '</b><span>watchlist</span></div>' +
    '<div class="stat"><b>' + money(rows.reduce(function (a, r) { return a + r.tvl_usd; }, 0)) + '</b><span>board TVL</span></div>' +
    '<div class="stat"><b>' + money(rows[0].implied_value_usd) + '</b><span>top implied</span></div>' +
    '<div class="stat"><b>' + esc(D.as_of) + '</b><span>snapshot</span></div>';
  $('model-strip').innerHTML =
    '<b>Model ' + esc(D.model_version) + ':</b> implied value = TVL × category comp multiple × growth × maturity × breadth. ' +
    'The comp multiple is the median market-cap / TVL of the token-bearing protocols in the same category, ' +
    'shrunk toward the ' + D.global_multiple.toFixed(2) + '× global median (prior weight ' + D.model.shrink_prior + '), clamped to ' +
    D.model.multiple_floor + '–' + D.model.multiple_cap + '×. Growth is the 7-day TVL change at half weight; ' +
    'maturity is how long the protocol has run with no token; breadth is one extra chain at a time. ' +
    'No name is ever special-cased — the same formula scores every row.';

  /* ---- filter controls ---- */
  var cats = [], chains = [];
  rows.forEach(function (r) {
    if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category);
    r.chains.forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
  });
  cats.sort(); chains.sort();
  cats.forEach(function (c) { $('cat').appendChild(new Option(c, c)); });
  chains.forEach(function (c) { $('chain').appendChild(new Option(c, c)); });

  var state = { q: '', cat: '', chain: '', watchlist: false, sort: 'implied', view: 'board', detail: null };

  function readHash() {
    var h = location.hash.replace(/^#/, '');
    if (!h) return;
    h.split('&').forEach(function (part) {
      var kv = part.split('=');
      var k = decodeURIComponent(kv[0] || ''), v = decodeURIComponent(kv[1] || '');
      if (k === 'detail') state.detail = v;
      else if (k === 'view') state.view = v;
      else if (k === 'cat') state.cat = v;
      else if (k === 'chain') state.chain = v;
      else if (k === 'q') state.q = v;
      else if (k === 'sort') state.sort = v;
      else if (k === 'watchlist') state.watchlist = v === '1';
    });
  }
  function writeHash() {
    var parts = [];
    if (state.detail) parts.push('detail=' + encodeURIComponent(state.detail));
    else {
      if (state.view !== 'board') parts.push('view=' + state.view);
      if (state.cat) parts.push('cat=' + encodeURIComponent(state.cat));
      if (state.chain) parts.push('chain=' + encodeURIComponent(state.chain));
      if (state.q) parts.push('q=' + encodeURIComponent(state.q));
      if (state.watchlist) parts.push('watchlist=1');
      if (state.sort !== 'implied') parts.push('sort=' + state.sort);
    }
    history.replaceState(null, '', parts.length ? '#' + parts.join('&') : location.pathname + location.search);
  }

  function filtered() {
    var list = rows.filter(function (r) {
      if (state.watchlist && !r.watchlist) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (state.q) {
        var q = state.q.toLowerCase();
        if (r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0) return false;
      }
      return true;
    });
    var by = {
      implied: function (a, b) { return a.implied_value_usd - b.implied_value_usd; },
      tvl: function (a, b) { return a.tvl_usd - b.tvl_usd; },
      growth: function (a, b) { return (a.change_7d === null ? -1e9 : a.change_7d) - (b.change_7d === null ? -1e9 : b.change_7d); },
      age: function (a, b) { return (a.age_days === null ? -1 : a.age_days) - (b.age_days === null ? -1 : b.age_days); },
      multiple: function (a, b) { return a.multiple - b.multiple; },
    }[state.sort] || function (a, b) { return a.implied_value_usd - b.implied_value_usd; };
    return list.sort(function (a, b) { return by(b, a) || a.rank - b.rank; });
  }

  function renderBoard() {
    var list = filtered();
    $('count').textContent = list.length + ' of ' + rows.length + ' rows';
    $('rows').innerHTML = list.map(function (r) {
      var cls = r.rank <= 3 ? ' class="top3"' : '';
      return '<tr' + cls + ' data-slug="' + esc(r.slug) + '">' +
        '<td class="rank' + (r.rank <= 3 ? ' gold' : '') + '">' + r.rank + '</td>' +
        '<td><span class="name">' + (r.watchlist ? '<span class="star">★</span> ' : '') + esc(r.name) +
        '<span class="slug">' + esc(r.slug) + '</span></span>' +
        '<span class="chip">' + esc(r.category || 'Uncategorised') + '</span>' +
        r.chains.slice(0, 3).map(function (c) { return '<span class="chip">' + esc(c) + '</span>'; }).join('') +
        (r.chains.length > 3 ? '<span class="chip">+' + (r.chains.length - 3) + '</span>' : '') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num ' + pctClass(r.change_7d) + '">' + pct(r.change_7d) + '</td>' +
        '<td class="num big">' + money(r.implied_value_usd) + '</td>' +
        '<td class="num">' + r.multiple.toFixed(2) + '×<br><span style="color:var(--faint);font-size:11px">n=' + r.comp_n + '</span></td>' +
        '<td class="num">' + r.growth_multiplier.toFixed(2) + '</td>' +
        '<td class="num">' + r.maturity_multiplier.toFixed(2) + '</td>' +
        '<td class="num">' + r.chain_multiplier.toFixed(2) + '</td></tr>';
    }).join('');
  }

  function splitStep(s) {
    var m = s.match(/^(.*) Cost: (.*)\. Time: (.*)\.$/);
    if (!m) return { action: s, cost: null, time: null };
    return { action: m[1], cost: m[2], time: m[3] };
  }

  function renderDetail(slug) {
    var r = null;
    rows.forEach(function (x) { if (x.slug === slug) r = x; });
    if (!r) { showView('board'); return; }
    var base = r.tvl_usd * r.multiple;
    var g = r.change_7d === null ? 0 : Math.min(120, Math.max(-60, r.change_7d));
    var thesisChains = r.chains.slice(0, 5).join(', ') + (r.chains.length > 5 ? ' and ' + (r.chains.length - 5) + ' more' : '');
    var thesis = r.name + ' is a ' + (r.category || 'uncategorised') + ' protocol on ' + thesisChains +
      ' with ' + money(r.tvl_usd) + ' in TVL' +
      (r.change_7d === null ? '' : ', ' + (r.change_7d >= 0 ? 'up ' : 'down ') + Math.abs(r.change_7d).toFixed(1) + '% over 7 days') +
      ', running ' + (r.age_days === null ? 'an unreported time' : ageText(r.age_days)) +
      ' with no token recorded. Its launch is priced at ' + money(r.implied_value_usd) +
      ' — TVL × the ' + r.multiple.toFixed(2) + '× ' + (r.category || '') + ' comp' +
      (r.comp_n ? ' (' + r.comp_n + ' market comp' + (r.comp_n === 1 ? '' : 's') + ')' : ', no market comp in its category, so the global median') +
      ' — the ' + (r.rank === 1 ? 'highest' : '#' + r.rank + ' highest') + ' implied value on the board.';
    $('detail').innerHTML =
      '<div class="detail"><h2>' + (r.watchlist ? '<span class="star">★</span> ' : '') + esc(r.name) +
      '<span class="slug">' + esc(r.slug) + ' · rank #' + r.rank + (r.watchlist ? ' · watchlist' : ' · early radar') + '</span></h2>' +
      '<p class="sub">' + esc(r.category || 'Uncategorised') + ' · ' + r.chains.map(esc).join(', ') + ' · listed ' + esc(r.listed_at || 'unreported') + '</p>' +
      '<div class="grid">' +
      '<div class="cell"><span>Implied value</span><b class="accent">' + money(r.implied_value_usd) + '</b></div>' +
      '<div class="cell"><span>TVL</span><b>' + money(r.tvl_usd) + '</b></div>' +
      '<div class="cell"><span>7-day change</span><b class="' + pctClass(r.change_7d) + '">' + pct(r.change_7d) + '</b></div>' +
      '<div class="cell"><span>Age, no token</span><b>' + ageText(r.age_days) + '</b></div>' +
      '<div class="cell"><span>Comp multiple</span><b>' + r.multiple.toFixed(2) + '×</b></div>' +
      '<div class="cell"><span>Chains</span><b>' + r.chains.length + '</b></div>' +
      '</div>' +
      '<div class="math">' +
      money(r.tvl_usd) + ' TVL × <b>' + r.multiple.toFixed(2) + '</b> comp = <b>' + money(base) + '</b> base<br>' +
      '× <b>' + r.growth_multiplier.toFixed(2) + '</b> growth (' + (g >= 0 ? '+' : '') + g.toFixed(1) + '% at half weight)<br>' +
      '× <b>' + r.maturity_multiplier.toFixed(2) + '</b> maturity (' + ageText(r.age_days) + ' with no token)<br>' +
      '× <b>' + r.chain_multiplier.toFixed(2) + '</b> breadth (' + r.chains.length + ' chain' + (r.chains.length === 1 ? '' : 's') + ')<br>' +
      '= <b>' + money(r.implied_value_usd) + '</b> implied value' +
      '</div>' +
      '<p class="thesis">' + esc(thesis) + '</p>' +
      '<ol class="steps">' + r.farm_steps.map(function (s) {
        var p = splitStep(s);
        return '<li>' + esc(p.action) +
          (p.cost ? '<span class="ct"><b>Cost:</b> ' + esc(p.cost) + ' &nbsp;·&nbsp; <b>Time:</b> ' + esc(p.time) + '</span>' : '') + '</li>';
      }).join('') + '</ol></div>';
  }

  function renderLive() {
    $('live-rows').innerHTML = live.map(function (r) {
      return '<tr><td><span class="name">' + esc(r.name) + '<span class="slug">' + esc(r.slug) + '</span></span>' +
        '<span class="chip">' + esc(r.category || 'Uncategorised') + '</span></td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + money(r.mcap_usd) + '</td>' +
        '<td class="num big">' + r.multiple.toFixed(2) + '×</td>' +
        '<td class="num ' + pctClass(r.change_7d) + '">' + pct(r.change_7d) + '</td></tr>';
    }).join('');
  }

  function renderMethod() {
    var m = D.model;
    $('method-body').innerHTML =
      '<h3>The value model (radar-2)</h3>' +
      '<p>Every row is scored by one formula, from the snapshot alone:</p>' +
      '<p><code>implied = TVL × multiple × growth × maturity × breadth</code></p>' +
      '<table><tr><th>Factor</th><th>What it is</th><th>Range</th></tr>' +
      '<tr><td>multiple</td><td>Median market-cap / TVL of the token-bearing protocols in the same category, shrunk toward the ' + D.global_multiple.toFixed(2) + '× global median with prior weight ' + m.shrink_prior + '</td><td>' + m.multiple_floor + '–' + m.multiple_cap + '×</td></tr>' +
      '<tr><td>growth</td><td>1 + 0.5 × 7-day TVL change, clamped to ' + m.growth_floor + '%…+' + m.growth_cap + '%</td><td>0.70–1.60×</td></tr>' +
      '<tr><td>maturity</td><td>0.8 + 0.2 × min(age, ' + m.maturity_days + ' days) / ' + m.maturity_days + '; unknown age counts as ' + m.unknown_age_days + ' days</td><td>0.80–1.00×</td></tr>' +
      '<tr><td>breadth</td><td>1 + 0.02 per extra chain, up to ' + m.chain_max_extra + ' extra chains</td><td>1.00–1.16×</td></tr></table>' +
      '<h3>The board</h3>' +
      '<p>The board ranks ' + rows.length + ' protocols: all ' + D.watchlist_size + ' on the snapshot’s watchlist — every protocol at or above $' + (D.floor_usd / 1e6).toLocaleString('en-US') + 'M TVL that records no token and is not a wrapped, staked or bridged product — plus ' + D.early_size + ' early-radar protocols below the floor, chosen by the same smell test (pre-token, not an exchange, not a versioned pool, not a wrapped or staked product), by TVL. ' +
      'Implied values are strictly decreasing down the ranks: rank 1 is the most valuable launch on the board.</p>' +
      '<h3>The farm plans</h3>' +
      '<p>Each protocol carries six steps: set up, the one core action its category calls for, a weekly qualifying action, the hold, the points check, and the log. Every step names its cost and its time, and the numbers in it — the capital, the TVL, the hold length — come from the protocol’s own record.</p>' +
      '<h3>What this radar does not do</h3>' +
      '<p>It does not predict whether or when a token is issued, and it does not promise an airdrop. “Records no token” is DefiLlama’s record, not proof: a protocol on the list may still have a token its record does not carry. Implied values are this entry’s own claim.</p>';
  }

  function showView(v) {
    state.view = v; state.detail = null;
    document.body.classList.toggle('detail-open', v === 'detail');
    $('view-board').hidden = v !== 'board';
    $('view-detail').hidden = v !== 'detail';
    $('view-live').hidden = v !== 'live';
    $('view-method').hidden = v !== 'method';
    $('toolbar').style.display = v === 'board' ? '' : 'none';
    var tabs = document.querySelectorAll('#tabs button');
    tabs.forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-view') === (v === 'detail' ? 'board' : v)); });
    if (v === 'live') renderLive();
    if (v === 'method') renderMethod();
    if (v === 'board') renderBoard();
    writeHash();
  }

  /* ---- events ---- */
  $('rows').addEventListener('click', function (e) {
    var tr = e.target.closest('tr[data-slug]');
    if (!tr) return;
    state.detail = tr.getAttribute('data-slug');
    renderDetail(state.detail);
    showView('detail');
    window.scrollTo(0, 0);
  });
  $('back').addEventListener('click', function () { showView('board'); });
  document.querySelectorAll('#tabs button').forEach(function (b) {
    b.addEventListener('click', function () { showView(b.getAttribute('data-view')); });
  });
  $('q').addEventListener('input', function () { state.q = this.value; renderBoard(); writeHash(); });
  $('cat').addEventListener('change', function () { state.cat = this.value; renderBoard(); writeHash(); });
  $('chain').addEventListener('change', function () { state.chain = this.value; renderBoard(); writeHash(); });
  $('watchlist').addEventListener('change', function () { state.watchlist = this.checked; renderBoard(); writeHash(); });
  $('sort').addEventListener('change', function () { state.sort = this.value; renderBoard(); writeHash(); });

  /* ---- init from the hash ---- */
  readHash();
  $('q').value = state.q; $('cat').value = state.cat; $('chain').value = state.chain;
  $('watchlist').checked = state.watchlist; $('sort').value = state.sort;
  if (state.detail) { renderDetail(state.detail); showView('detail'); }
  else showView(state.view === 'detail' ? 'board' : state.view);
})();
