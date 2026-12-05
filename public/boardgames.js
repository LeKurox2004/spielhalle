'use strict';
/* Brettspiele: Vier in einer Reihe, Ludo, Murmelschub
   Nutzt die globalen Helfer aus app.js (S, G, $, esc, icon, doAct, send, SFX, banner, confetti …) */

const SVGNS = 'http://www.w3.org/2000/svg';

/* ================= Kachel-Grafiken fürs Hauptmenü ================= */
const GAME_ART = {
  vier() {
    const cols = 7, rows = 6, pat = '..........Y......RY.....YRR...RYYR..RYRRY.'.split('');
    let s = '';
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const v = pat[r * cols + c];
      s += `<circle cx="${c * 12 + 9}" cy="${r * 12 + 9}" r="4.6" fill="${v === 'R' ? '#ff4d5e' : v === 'Y' ? '#ffc43d' : '#0c1a33'}"/>`;
    }
    return `<svg class="mprev art-vier" viewBox="0 0 90 78"><rect x="1" y="1" width="88" height="74" rx="8" fill="#2a5bd7"/>${s}</svg>`;
  },
  ludo() {
    const col = ['#ff4d5e', '#3e8ef7', '#2fbf71', '#ffc43d'];
    let s = `<rect x="0" y="0" width="110" height="110" rx="12" fill="#f6ecd2"/>`;
    [[0, 0], [70, 0], [70, 70], [0, 70]].forEach(([x, y], i) => { s += `<rect x="${x + 4}" y="${y + 4}" width="32" height="32" rx="8" fill="${col[i]}" opacity=".9"/>`; });
    for (const [x, y] of LUDO_TRACK) s += `<circle cx="${x * 10 + 5}" cy="${y * 10 + 5}" r="3.6" fill="#fff" stroke="#c9b98f" stroke-width=".8"/>`;
    LUDO_GOAL.forEach((g, i) => g.forEach(([x, y]) => { s += `<circle cx="${x * 10 + 5}" cy="${y * 10 + 5}" r="3.6" fill="${col[i]}"/>`; }));
    return `<svg class="mprev" viewBox="0 0 110 110">${s}</svg>`;
  },
  murmel() {
    // Holz hell genug, leere Löcher klein und dunkel, Kugeln groß mit Glanz – damit Schwarz nicht im Brett verschwindet
    let s = `<defs><radialGradient id="artMW" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#d9d0bd"/></radialGradient>
      <radialGradient id="artMB" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#7d8799"/><stop offset=".5" stop-color="#2a2e38"/><stop offset="1" stop-color="#0d0f14"/></radialGradient></defs>
      <polygon points="${hexOutline(1.22, 9).map(p => p.join(',')).join(' ')}" fill="#8a5a36" stroke="#3b2414" stroke-width="2.5" stroke-linejoin="round"/>`;
    const b = MurmelRules.setup('classic');
    for (const [q, r] of MurmelRules.cells()) {
      const [x, y] = mpx(q, r, 9), v = b[MurmelRules.key(q, r)];
      s += v === undefined ? `<circle cx="${x}" cy="${y}" r="2.3" fill="#4a2c17" opacity=".7"/>`
        : `<circle cx="${x}" cy="${y}" r="4.1" fill="url(#${v === 0 ? 'artMW' : 'artMB'})" stroke="${v === 0 ? '#9c927c' : '#000'}" stroke-width=".6"/>`;
    }
    return `<svg class="mprev" viewBox="-80 -68 160 136">${s}</svg>`;
  },
};
function mpx(q, r, s = 1) { return [Math.sqrt(3) * (q + r / 2) * s, 1.5 * r * s]; }
function hexOutline(k, s) { return [[0, -4], [4, -4], [4, 0], [0, 4], [-4, 4], [-4, 0]].map(([q, r]) => mpx(q, r, s).map(v => v * k)); }

/* ================= Gemeinsamer Rahmen ================= */
const BG = {};
MOUNT.bg = () => {
  const type = S.room.gameType, gm = S.games.find(x => x.id === type);
  app.innerHTML = `
  <div class="game bgame bg-${type}">
    <header class="gbar">
      <div class="bar-l"><button class="icon-btn" id="leaveBtn" title="Spiel verlassen">${icon('ui-back')}</button><div class="brand sm">${LOGO}<span>${esc(gm.name)}</span></div></div>
      <div class="turninfo" id="turnInfo"></div>
      <div class="bar-r"><button class="icon-btn" id="sndBtn">${icon(SFX.on ? 'ui-sound' : 'ui-mute')}</button></div>
    </header>
    <aside class="players" id="players"></aside>
    <section class="boardwrap" id="boardWrap">
      <div class="timer"><div id="timerBar"></div></div>
      <div class="bg-stage" id="stage"></div>
      <div class="hint" id="hint"></div>
    </section>
    <aside class="side">
      <div class="log" id="log"></div>
      <form id="chatForm" class="chat-form"><input id="chatIn" maxlength="200" placeholder="Nachricht…" autocomplete="off"><button class="icon-btn">${icon('ui-send')}</button></form>
    </aside>
    <div id="modal"></div>
  </div>`;
  bindSound(); bindChat();
  $('#leaveBtn').onclick = () => { const g = G(); if (g.phase === 'ended' || g.me < 0 || confirm('Spiel verlassen?')) send({ t: 'leave' }); };
  $('#turnInfo').onclick = e => { if (e.target.closest('[data-again]')) { SFX.play('click'); send({ t: 'backToLobby' }); } };
  $('#modal').onclick = e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    SFX.play('click');
    if (b.dataset.m === 'lobby') send({ t: 'backToLobby' });
    if (b.dataset.m === 'hub') { S.view = 'hub'; saveView(); send({ t: 'leave' }); }
    if (b.dataset.m === 'close') { S.bgWinClosed = true; $('#modal').className = ''; $('#modal').innerHTML = ''; }
  };
  S.bgPrev = null; S.bgGameId = null; S.bgWinClosed = false; S.bgWinTimer = null;
  BG[type].mount($('#stage'));
};
UPDATE.bg = () => {
  const g = G(), R = BG[S.room.gameType];
  if (S.bgGameId !== g.id) { S.bgGameId = g.id; S.bgPrev = null; S.bgWinClosed = false; R.reset && R.reset(); }
  const my = g.me === g.cur && g.phase !== 'ended';
  const c = g.players[g.cur];
  $('#turnInfo').innerHTML = g.phase === 'ended' ? `<span class="ti-name">Spielende</span><button class="btn primary sm" data-again="1">Nochmal</button>` :
    `<span class="ti-dot" style="background:${c.color}"></span><span class="ti-name">${my ? (g.hot ? esc(c.name) + ' ist dran' : 'Du bist dran') : esc(c.name)}</span><span class="ti-time" id="tiTime"></span>`;
  $('#players').innerHTML = g.players.map((p, i) => `
    <div class="pcard ${i === g.cur && g.phase !== 'ended' ? 'cur' : ''} ${i === g.me ? 'me' : ''} ${p.online ? '' : 'off'}" style="--pc:${p.color}">
      <div class="pc-top"><span class="pc-color bg-dot"></span><span class="pc-name">${esc(p.name)}</span>${R.score ? `<span class="pc-vp">${R.score(p, i, g)}</span>` : ''}</div>
      ${R.stat ? `<div class="pc-stats">${R.stat(p, i, g)}</div>` : ''}
      ${p.online ? '' : '<span class="offline">offline</span>'}
    </div>`).join('') + (g.me < 0 ? `<div class="spectate">Du schaust zu</div>` : '');
  R.update(g, S.bgPrev);
  const hint = g.phase === 'ended' ? '' : g.me < 0 ? '' : my ? (R.hint ? R.hint(g) : '') : '';
  const h = $('#hint'); h.textContent = hint; h.classList.toggle('show', !!hint);
  renderChat($('#log'), [...g.log, ...S.room.chat.filter(x => !x.sys).map(x => ({ ...x, chat: true }))].sort((a, b) => a.ts - b.ts).slice(-120), g.players);
  bgWin(g);
  S.bgPrev = JSON.parse(JSON.stringify({ ...g, log: null }));
};
function bgWin(g) {
  const el = $('#modal');
  if (g.phase !== 'ended') { el.className = ''; el.innerHTML = ''; clearTimeout(S.bgWinTimer); S.bgWinTimer = null; return; }
  if (S.bgWinClosed || el.classList.contains('show') || S.bgWinTimer) return;
  S.bgWinTimer = setTimeout(() => {
    S.bgWinTimer = null;
    const w = g.winner || {};
    const wp = w.draw ? null : g.players[w.p];
    const title = w.draw ? 'Unentschieden!' : w.p === g.me && !g.hot ? 'Du gewinnst!' : `${esc(wp.name)} gewinnt!`;
    el.className = 'show enter';
    el.innerHTML = `<div class="modal-back"></div><div class="modal win">
      <div class="win-crown" style="color:${wp ? wp.color : '#f5b942'}">${icon('ui-crown')}</div>
      <h1 class="win-title">${title}</h1>${w.reason ? `<p class="win-reason">${esc(w.reason)}</p>` : ''}
      <div class="m-btns"><button class="btn ghost" data-m="close">Brett ansehen</button><button class="btn ghost" data-m="hub">Spielhalle</button><button class="btn primary" data-m="lobby">Nochmal</button></div></div>`;
  }, 1300);
}
function bgFx(list) {
  const g = G(); if (!g) return;
  const R = BG[S.room.gameType];
  for (const f of list) {
    if (f.k === 'turn' && f.p === g.me && g.phase !== 'ended') {
      SFX.play('turn');
      // mehrere Spieler an einem Gerät: immer ansagen, wer jetzt ziehen soll
      if (g.hot) banner(`${g.players[g.me].name} ist dran!`, g.players[g.me].color);
      else if (R.turnBanner) banner('Du bist dran!', g.players[g.me].color);
    }
    if (f.k === 'win') setTimeout(() => { SFX.play('win'); confetti(); }, 700);
    R.fx && R.fx(f, g);
  }
}

/* ================= Vier in einer Reihe ================= */
BG.vier = {
  mount(stage) {
    stage.innerHTML = `<div class="c4-wrap"><div class="c4" id="c4"></div></div>`;
    this.key = null;
    $('#c4').onclick = e => {
      const col = e.target.closest('[data-c]'); const g = G();
      if (!col || g.me !== g.cur || g.phase === 'ended') return;
      doAct('drop', { c: +col.dataset.c });
    };
  },
  reset() { this.key = null; },
  build(g) {
    const el = $('#c4');
    el.style.setProperty('--cols', g.cols); el.style.setProperty('--rows', g.rows);
    let h = '';
    for (let c = 0; c < g.cols; c++) {
      h += `<div class="c4-col" data-c="${c}"><div class="c4-ghost"></div>`;
      for (let rt = 0; rt < g.rows; rt++) { const r = g.rows - 1 - rt; h += `<div class="c4-cell" data-cr="${c}-${r}"></div>`; }
      h += `</div>`;
    }
    el.innerHTML = h;
    this.key = g.id;
    this.drawn = {};
  },
  update(g) {
    if (this.key !== g.id) this.build(g);
    const el = $('#c4');
    const my = g.me === g.cur && g.phase !== 'ended';
    el.classList.toggle('mine', my);
    el.style.setProperty('--me', my ? g.players[g.me].color : 'transparent');
    for (let c = 0; c < g.cols; c++) for (let r = 0; r < g.rows; r++) {
      const v = g.grid[c][r], k = c + '-' + r;
      if (v === undefined || this.drawn[k] !== undefined) continue;
      this.drawn[k] = v;
      const cell = el.querySelector(`[data-cr="${k}"]`);
      const fall = (g.rows - r);
      const isNew = g.last && g.last.c === c && g.last.r === r;
      cell.innerHTML = `<div class="disc${isNew ? ' fall' : ''}" style="--col:${g.players[v].color};--fall:${fall}"></div>`;
    }
    el.querySelectorAll('.c4-col').forEach(col => col.classList.toggle('full', g.grid[+col.dataset.c].length >= g.rows));
    el.querySelectorAll('.disc.win').forEach(d => d.classList.remove('win'));
    if (g.phase === 'ended' && g.winner && g.winner.line) {
      g.winner.line.forEach(([c, r], i) => { const d = el.querySelector(`[data-cr="${c}-${r}"] .disc`); if (d) { d.classList.add('win'); d.style.animationDelay = (0.9 + i * 0.08) + 's'; } });
    }
  },
  hint: () => 'Wähle eine Spalte',
  stat(p, i, g) { return `<span>${g.need} in einer Reihe</span>`; },
  fx(f) { if (f.k === 'drop') setTimeout(() => SFX.play('drop'), 30); },
};

/* ================= Ludo ================= */
const LUDO_TRACK = [[0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [4, 3], [4, 2], [4, 1], [4, 0], [5, 0], [6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [7, 4], [8, 4], [9, 4], [10, 4], [10, 5],
  [10, 6], [9, 6], [8, 6], [7, 6], [6, 6], [6, 7], [6, 8], [6, 9], [6, 10], [5, 10], [4, 10], [4, 9], [4, 8], [4, 7], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], [0, 5]];
const LUDO_GOAL = [[[1, 5], [2, 5], [3, 5], [4, 5]], [[5, 1], [5, 2], [5, 3], [5, 4]], [[9, 5], [8, 5], [7, 5], [6, 5]], [[5, 9], [5, 8], [5, 7], [5, 6]]];
const LUDO_HOUSE = [[[0, 0], [1, 0], [0, 1], [1, 1]], [[9, 0], [10, 0], [9, 1], [10, 1]], [[9, 9], [10, 9], [9, 10], [10, 10]], [[0, 9], [1, 9], [0, 10], [1, 10]]];
const LUDO_COL = ['#ff4d5e', '#3e8ef7', '#2fbf71', '#ffc43d'];
function ludoXY(seat, rel, i) {
  const c = rel < 0 ? LUDO_HOUSE[seat][i] : rel < 40 ? LUDO_TRACK[(seat * 10 + rel) % 40] : LUDO_GOAL[seat][rel - 40];
  return [c[0] * 10 + 5, c[1] * 10 + 5];
}
BG.ludo = {
  turnBanner: true,
  mount(stage) {
    let s = `<defs><radialGradient id="pawnG" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
      <rect x="0" y="0" width="110" height="110" rx="6" fill="#f6ecd2"/><rect x="1.2" y="1.2" width="107.6" height="107.6" rx="5" fill="none" stroke="#d8c696" stroke-width=".8"/>`;
    LUDO_HOUSE.forEach((h, i) => {
      const [x, y] = [Math.min(...h.map(c => c[0])) * 10, Math.min(...h.map(c => c[1])) * 10];
      s += `<rect x="${x + 1}" y="${y + 1}" width="18" height="18" rx="4" fill="${LUDO_COL[i]}" opacity=".22"/>`;
      h.forEach(([cx, cy]) => { s += `<circle cx="${cx * 10 + 5}" cy="${cy * 10 + 5}" r="3.9" fill="#fffaf0" stroke="${LUDO_COL[i]}" stroke-width="1.1"/>`; });
    });
    s += `<path d="${LUDO_TRACK.map(([x, y], i) => (i ? 'L' : 'M') + (x * 10 + 5) + ' ' + (y * 10 + 5)).join(' ')}Z" fill="none" stroke="#d8c696" stroke-width=".9"/>`;
    LUDO_TRACK.forEach(([x, y], i) => {
      const st = i % 10 === 0 ? LUDO_COL[i / 10] : null;
      s += `<circle cx="${x * 10 + 5}" cy="${y * 10 + 5}" r="3.9" fill="${st || '#fffdf7'}" stroke="${st ? 'rgba(0,0,0,.25)' : '#c9b48a'}" stroke-width=".9"/>`;
      if (st) s += `<path d="M${x * 10 + 5 - 1.6} ${y * 10 + 5} h3.2 M${x * 10 + 5} ${y * 10 + 5 - 1.6} v3.2" stroke="#fff" stroke-width=".9" stroke-linecap="round" opacity=".8"/>`;
    });
    LUDO_GOAL.forEach((g, i) => g.forEach(([x, y]) => { s += `<circle cx="${x * 10 + 5}" cy="${y * 10 + 5}" r="3.9" fill="${LUDO_COL[i]}" opacity=".75" stroke="rgba(0,0,0,.2)" stroke-width=".7"/>`; }));
    s += `<g transform="translate(55 55) rotate(45)"><rect x="-3.4" y="-3.4" width="6.8" height="6.8" rx="1.4" fill="#e9dcb8"/></g>`;
    stage.innerHTML = `<div class="ludo-wrap">
      <svg class="ludo" id="ludo" viewBox="-2 -2 114 114"><g id="lbg">${s}</g><g id="ltargets"></g><g id="lpieces"></g><g id="lfx"></g></svg>
      <div class="ludo-side"><button class="ludo-die" id="ldie"><div class="die" id="ld"></div></button><div class="ludo-info" id="linfo"></div></div></div>`;
    setDie($('#ld'), 6);
    this.pos = {}; this.els = {}; this.pendingCap = {}; this.capRun = {};
    $('#ldie').onclick = () => { const g = G(); if (g.me === g.cur && g.phase === 'roll') { SFX.play('click'); doAct('roll'); } };
    $('#lpieces').onclick = e => {
      const p = e.target.closest('[data-pi]'); const g = G();
      if (!p || g.me !== g.cur || g.phase !== 'move') return;
      const [pl, i] = p.dataset.pi.split('-').map(Number);
      if (pl === g.me && g.moves.some(m => m.i === i)) doAct('move', { i });
    };
    $('#lpieces').addEventListener('mouseover', e => this.hover(e, true));
    $('#lpieces').addEventListener('mouseout', e => this.hover(e, false));
  },
  reset() { this.pos = {}; this.els = {}; this.pendingCap = {}; this.capRun = {}; const l = $('#lpieces'); if (l) l.innerHTML = ''; const f = $('#lfx'); if (f) f.innerHTML = ''; },
  hover(e, on) {
    const g = G(), p = e.target.closest('[data-pi]'), t = $('#ltargets');
    if (!on || !p || g.me !== g.cur || g.phase !== 'move') { t.innerHTML = ''; return; }
    const [pl, i] = p.dataset.pi.split('-').map(Number);
    const m = pl === g.me && g.moves.find(x => x.i === i);
    if (!m) { t.innerHTML = ''; return; }
    const [x, y] = ludoXY(g.players[g.me].seat, m.to, i);
    t.innerHTML = `<circle cx="${x}" cy="${y}" r="4.6" class="ltarget${m.capture ? ' cap' : ''}"/>`;
  },
  update(g) {
    const layer = $('#lpieces');
    const movable = new Set(g.me === g.cur && g.phase === 'move' ? g.moves.map(m => g.me + '-' + m.i) : []);
    g.players.forEach((pl, p) => pl.pieces.forEach((rel, i) => {
      const id = p + '-' + i;
      let el = this.els[id];
      if (!el) {
        el = document.createElementNS(SVGNS, 'g');
        el.setAttribute('class', 'pawn'); el.dataset.pi = id;
        el.innerHTML = `<g class="pawn-in"><ellipse cx="0" cy="3" rx="3.4" ry="1.3" fill="rgba(0,0,0,.3)"/>
          <circle class="pawn-ring" r="5" fill="none"/>
          <path d="M-3 2.6 Q-3.2 -.6 -1.3 -1.6 A2.1 2.1 0 1 1 1.3 -1.6 Q3.2 -.6 3 2.6Z" fill="${pl.color}" stroke="rgba(0,0,0,.45)" stroke-width=".5"/>
          <path d="M-3 2.6 Q-3.2 -.6 -1.3 -1.6 A2.1 2.1 0 1 1 1.3 -1.6 Q3.2 -.6 3 2.6Z" fill="url(#pawnG)"/></g>`;
        layer.appendChild(el); this.els[id] = el;
        const [x, y] = ludoXY(pl.seat, rel, i);
        el.style.transform = `translate(${x}px,${y}px)`;
        this.pos[id] = rel;
      }
      el.classList.toggle('can', movable.has(id));
      const prev = this.pos[id];
      if (prev !== rel) {
        this.pos[id] = rel;
        // läuft noch eine Schlag-Szene für diese Figur? Dann sofort beenden
        if (this.capRun[id]) this.capRun[id]();
        if (prev >= 0 && rel < 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
          // geschlagen: Figur bleibt stehen, bis der Angreifer ankommt – die Szene startet im Effekt "move"
          const pend = this.pendingCap[id] = { from: ludoXY(pl.seat, prev, i), home: ludoXY(pl.seat, -1, i) };
          setTimeout(() => { if (this.pendingCap[id] === pend) { delete this.pendingCap[id]; el.classList.add('jump'); el.style.transform = `translate(${pend.home[0]}px,${pend.home[1]}px)`; setTimeout(() => el.classList.remove('jump'), 500); } }, 250);
        } else if (prev >= 0 && rel > prev && rel - prev <= 6) this.walk(el, pl.seat, prev, rel, i);
        else { const [x, y] = ludoXY(pl.seat, rel, i); el.classList.add('jump'); el.style.transform = `translate(${x}px,${y}px)`; setTimeout(() => el.classList.remove('jump'), 500); }
      }
    }));
    // Würfel
    const die = $('#ldie'), my = g.me === g.cur && g.phase !== 'ended';
    die.classList.toggle('can', my && g.phase === 'roll');
    die.disabled = !(my && g.phase === 'roll');
    if (!this.rolling && g.die) setDie($('#ld'), g.die);
    const c = g.players[g.cur];
    $('#linfo').innerHTML = g.phase === 'ended' ? '' : `<i style="background:${c.color}"></i>${my ? (g.phase === 'roll' ? (g.tries > 1 ? `Würfeln · noch ${g.tries} Versuche` : 'Würfeln') : 'Figur wählen') : esc(c.name) + ' ist dran'}`;
    if (g.phase !== 'move') $('#ltargets').innerHTML = '';
  },
  walk(el, seat, from, to, i) {
    let k = from;
    const step = () => {
      k++;
      const [x, y] = ludoXY(seat, k, i);
      el.style.transform = `translate(${x}px,${y}px)`;
      SFX.play('step');
      if (k < to) setTimeout(step, 150);
    };
    el.classList.add('walking');
    step();
    setTimeout(() => el.classList.remove('walking'), (to - from) * 150 + 200);
  },
  /* ---------- Schlag-Szenen (5 Varianten, der Server wählt eine für alle) ---------- */
  knockout(vid, aid, pend, cv) {
    const el = this.els[vid], att = this.els[aid], fxL = $('#lfx'); if (!el || !fxL) return;
    const inner = el.querySelector('.pawn-in'), aInner = att && att.querySelector('.pawn-in');
    const [x0, y0] = pend.from, [x1, y1] = pend.home;
    const anims = [], timers = [], made = [];
    let done = false;
    const halt = () => (done ? new Promise(() => {}) : undefined);
    const anim = (e, kf, ms, o = {}) => { if (done) return new Promise(() => {}); const a = e.animate(kf, { duration: ms, easing: 'ease-in-out', fill: 'forwards', ...o }); anims.push(a); return a.finished.catch(() => {}).then(halt); };
    const wait = ms => new Promise(r => timers.push(setTimeout(r, ms))).then(halt);
    const sfx = n => { if (!done) SFX.play(n); };
    const mk = (tag, at, parent = fxL) => { if (done) return document.createElementNS(SVGNS, tag); const e = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); parent.appendChild(e); made.push(e); return e; };
    const tr = (x, y, extra = '') => `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) ${extra}`;
    const word = (text, x, y, col = '#ffd43b') => {
      // im Brett halten (Wörter am Rand nicht abschneiden)
      x = Math.max(4 + text.length * 2, Math.min(106 - text.length * 2, x)); y = Math.max(18, y);
      const t = mk('text', { 'text-anchor': 'middle', 'font-family': 'Fredoka, sans-serif', 'font-weight': 700, 'font-size': 6.5, fill: col, stroke: '#2a1b0b', 'stroke-width': 1.4, 'paint-order': 'stroke' });
      t.textContent = text;
      anim(t, [{ transform: tr(x, y - 6, 'rotate(-10deg) scale(.2)'), opacity: 0 }, { transform: tr(x, y - 9, 'rotate(-10deg) scale(1.2)'), opacity: 1, offset: .25 }, { transform: tr(x, y - 11, 'rotate(-6deg) scale(1)'), opacity: 1, offset: .75 }, { transform: tr(x, y - 13, 'rotate(-6deg) scale(1)'), opacity: 0 }], 1000, { easing: 'ease-out' });
    };
    const stars = (x, y, n = 7, col = '#ffd43b') => { for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 + Math.random() * .4, L = 4 + Math.random() * 4; const st = mk('path', { d: 'M0 -1.6 L.5 -.5 L1.6 -.4 L.8 .4 L1 1.6 L0 1 L-1 1.6 L-.8 .4 L-1.6 -.4 L-.5 -.5Z', fill: col }); anim(st, [{ transform: tr(x, y, 'scale(.4)'), opacity: 1 }, { transform: tr(x + Math.cos(a) * L, y + Math.sin(a) * L, 'scale(1) rotate(90deg)'), opacity: 0 }], 520, { easing: 'ease-out' }); } };
    const puff = (x, y, n = 5) => { for (let k = 0; k < n; k++) { const c = mk('circle', { r: 1.6, fill: k % 2 ? '#e9e2d0' : '#cfc6b2' }); anim(c, [{ transform: tr(x, y, 'scale(.4)'), opacity: .9 }, { transform: tr(x + (Math.random() - .5) * 9, y - 1 - Math.random() * 4, 'scale(1.6)'), opacity: 0 }], 600, { easing: 'ease-out' }); } };
    const land = () => { puff(x1, y1 + 2, 4); sfx('drop'); return anim(inner, [{ transform: 'scale(1.3,.6)' }, { transform: 'scale(.9,1.15)' }, { transform: 'scale(1)' }], 320, { fill: 'none', easing: 'ease-out' }); };
    // Figur fliegt auf eigener Bahn: Übergänge aus, über allen anderen zeichnen
    el.classList.add('ko'); el.parentNode.appendChild(el); if (att) att.parentNode.appendChild(att);
    el.style.transform = tr(x0, y0);
    const arc = (h, n = 16) => { const kf = []; for (let k = 0; k <= n; k++) { const t = k / n, py = Math.min(y0, y1) - h; kf.push({ transform: tr(x0 + (x1 - x0) * t, (1 - t) ** 2 * y0 + 2 * (1 - t) * t * py + t * t * y1) }); } return kf; };
    const V = [
      // 0: Weggekickt – im hohen Bogen, wirbelnd
      async () => {
        word('KICK!', x0, y0); stars(x0, y0); sfx('capture');
        if (aInner) anim(aInner, [{ transform: 'rotate(0)' }, { transform: 'rotate(-25deg) translateX(-1px)' }, { transform: 'rotate(0)' }], 300, { fill: 'none' });
        anim(inner, [{ transform: 'rotate(0)' }, { transform: 'rotate(720deg)' }], 800, { fill: 'none', easing: 'linear' });
        await anim(el, arc(28), 800, { easing: 'linear' });
        await land();
      },
      // 1: Plattgemacht – Angreifer springt drauf
      async () => {
        if (aInner) await anim(aInner, [{ transform: 'translateY(0)' }, { transform: 'translateY(-9px)', offset: .5 }, { transform: 'translateY(0)' }], 360, { fill: 'none', easing: 'ease-in' });
        word('PLATT!', x0, y0, '#ff8fb1'); stars(x0, y0 + 2, 6, '#fff'); sfx('capture');
        const flat = inner.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.9,.18)' }], { duration: 120, easing: 'ease-out', fill: 'forwards' }); anims.push(flat);
        await flat.finished.catch(() => {}).then(halt);
        await wait(280);
        await anim(el, arc(10, 12), 520, { easing: 'ease-in-out' });
        flat.cancel();
        puff(x1, y1 + 2, 5); sfx('drop');
        await anim(inner, [{ transform: 'scale(1.9,.18)' }, { transform: 'scale(.8,1.3)' }, { transform: 'scale(1)' }], 380, { fill: 'none', easing: 'cubic-bezier(.3,1.6,.5,1)' });
      },
      // 2: Rakete – mit Feuerschweif aus dem Bild, fällt zu Hause runter
      async () => {
        word('WUSCH!', x0, y0, '#ffb03b'); sfx('capture');
        const flame = mk('path', { d: 'M-1.6 3 Q0 9 1.6 3 Z', fill: '#ff8a1f' }, inner);
        const core = mk('path', { d: 'M-.8 3 Q0 6.5 .8 3 Z', fill: '#ffe08a' }, inner);
        anim(flame, [{ transform: 'scaleY(.6)' }, { transform: 'scaleY(1.2)' }], 90, { iterations: 12, direction: 'alternate', fill: 'none' });
        await anim(inner, [{ transform: 'translateX(0)' }, { transform: 'translateX(-.6px)' }, { transform: 'translateX(.6px)' }, { transform: 'translateX(0)' }], 200, { iterations: 2, fill: 'none' });
        for (let k = 0; k < 5; k++) timers.push(setTimeout(() => puff(x0, y0 + 3 - k * 12, 2), k * 80));
        await anim(el, [{ transform: tr(x0, y0) }, { transform: tr(x0, -24) }], 420, { easing: 'ease-in' });
        flame.remove(); core.remove();
        await anim(el, [{ transform: tr(x1, -24) }, { transform: tr(x1, y1) }], 380, { easing: 'ease-in' });
        await land();
      },
      // 3: Strike – kippt um und prallt wie eine Flipperkugel nach Hause
      async () => {
        word('STRIKE!', x0, y0, '#5ec8f2'); stars(x0, y0, 6, '#5ec8f2'); sfx('capture');
        const pts = [[x0, y0], [x0 < 55 ? 104 : 6, Math.max(8, Math.min(102, y0 + (y1 < 55 ? -30 : 30)))], [x1 < 55 ? 30 : 80, y1 < 55 ? 4 : 106], [x1, y1]];
        anim(inner, [{ transform: 'rotate(0)' }, { transform: 'rotate(90deg)', offset: .1 }, { transform: 'rotate(990deg)', offset: .9 }, { transform: 'rotate(1080deg)' }], 1000, { fill: 'none', easing: 'linear' });
        for (let k = 1; k < pts.length; k++) {
          await anim(el, [{ transform: tr(...pts[k - 1]) }, { transform: tr(...pts[k]) }], 330, { easing: 'linear' });
          if (k < pts.length - 1) { stars(...pts[k], 5, '#fff'); sfx('marble'); }
        }
        await land();
      },
      // 4: Wirbelwind – dreht sich weg und taucht zu Hause wieder auf
      async () => {
        word('WIRBEL!', x0, y0, '#b38cff'); sfx('capture');
        for (let k = 0; k < 3; k++) {
          const r = mk('circle', { r: 2.5 + k * 1.6, fill: 'none', stroke: '#b38cff', 'stroke-width': .7, 'stroke-dasharray': '2 1.5', opacity: .9 });
          anim(r, [{ transform: tr(x0, y0, 'rotate(0)'), opacity: .9 }, { transform: tr(x0, y0, 'rotate(540deg) scale(.2)'), opacity: 0 }], 700, { easing: 'ease-in' });
        }
        const spin = inner.animate([{ transform: 'rotate(0) scale(1)' }, { transform: 'rotate(1080deg) scale(0)' }], { duration: 650, easing: 'ease-in', fill: 'forwards' }); anims.push(spin);
        await spin.finished.catch(() => {}).then(halt);
        el.style.transform = tr(x1, y1);
        stars(x1, y1, 8, '#fff');
        sfx('award');
        spin.cancel();
        await anim(inner, [{ transform: 'rotate(-360deg) scale(0)' }, { transform: 'rotate(0) scale(1.25)', offset: .7 }, { transform: 'rotate(0) scale(1)' }], 450, { easing: 'ease-out', fill: 'none' });
      },
    ];
    const finish = () => {
      if (done) return; done = true;
      delete this.capRun[vid];
      timers.forEach(clearTimeout); anims.forEach(a => { try { a.cancel(); } catch {} });
      made.forEach(e => e.remove());
      el.classList.remove('ko'); inner.style.transform = '';
      const gg = G(), [p, i] = vid.split('-').map(Number), r = this.pos[vid], pl = gg && gg.players[p];
      const [hx, hy] = pl ? ludoXY(pl.seat, r < 0 ? -1 : r, i) : [x1, y1];
      el.style.transform = tr(hx, hy);
    };
    this.capRun[vid] = finish;
    const v = Number.isInteger(cv) && V[cv] ? cv : Math.floor(Math.random() * V.length);
    V[v]().catch(() => {}).finally(finish);
  },
  hint(g) { return g.phase === 'roll' ? 'Tippe auf den Würfel' : 'Wähle eine leuchtende Figur'; },
  score(p) { return `${p.goal}/4`; },
  stat(p) {
    const home = p.pieces.filter(r => r < 0).length, run = p.pieces.filter(r => r >= 0 && r < 40).length;
    return `<span>Haus ${home}</span><span>Unterwegs ${run}</span><span>Ziel ${p.goal}</span>`;
  },
  fx(f, g) {
    if (f.k === 'roll') {
      this.rolling = true;
      const d = $('#ld'), box = $('#ldie'); if (!d) return;
      box.classList.add('rolling'); SFX.play('dice');
      let n = 0;
      const iv = setInterval(() => {
        setDie(d, 1 + Math.floor(Math.random() * 6));
        if (++n >= 8) {
          clearInterval(iv); setDie(d, f.d); box.classList.remove('rolling'); box.classList.add('landed');
          setTimeout(() => box.classList.remove('landed'), 400); this.rolling = false;
          if (f.d === 6 && f.p === g.me) SFX.play('award');
        }
      }, 60);
    }
    if (f.k === 'move' && f.capture) {
      // erst wenn der Angreifer angekommen ist
      const delay = f.from < 0 ? 450 : Math.min(6, f.to - f.from) * 150 + 40;
      const vid = f.capture.p + '-' + f.capture.i, pend = this.pendingCap[vid];
      delete this.pendingCap[vid];
      setTimeout(() => {
        if (pend && this.els[vid]) this.knockout(vid, f.p + '-' + f.i, pend, f.cv);
        else SFX.play('capture');
        if (f.capture.p === g.me) toast(`${g.players[f.p].name} hat dich geschlagen!`, 'err');
      }, delay);
    }
    if (f.k === 'move' && f.from < 0) SFX.play('settlement');
    if (f.k === 'again' && f.p === g.me) toast('Sechs – nochmal würfeln!', 'ok');
  },
};

/* ================= Murmelschub ================= */
const MS = 30; // Pixel je Feld
BG.murmel = {
  turnBanner: true,
  mount(stage) {
    const outline = hexOutline(1.17, MS).map(p => p.map(v => v.toFixed(1)).join(',')).join(' ');
    let holes = '';
    for (const [q, r] of MurmelRules.cells()) { const [x, y] = mpx(q, r, MS); holes += `<circle class="mhole" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${MS * 0.36}"/>`; }
    stage.innerHTML = `<div class="murmel-wrap"><svg class="murmel" id="murmel" viewBox="-250 -218 500 436">
      <defs>
        <radialGradient id="mW" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#ece6d8"/><stop offset="1" stop-color="#b7ad98"/></radialGradient>
        <radialGradient id="mB" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#6b7385"/><stop offset=".45" stop-color="#2a2e38"/><stop offset="1" stop-color="#0d0f14"/></radialGradient>
        <linearGradient id="wood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7a5134"/><stop offset="1" stop-color="#4a2e1b"/></linearGradient>
      </defs>
      <g id="mrot"><polygon points="${outline}" fill="url(#wood)" stroke="#2e1c10" stroke-width="5" stroke-linejoin="round"/>
      <polygon points="${hexOutline(1.1, MS).map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')}" fill="rgba(0,0,0,.18)"/>
      ${holes}<g id="mtargets"></g><g id="mballs"></g></g></svg></div>`;
    this.els = {}; this.sel = []; this.lastKey = null; this.flip = false;
    $('#murmel').onclick = e => this.click(e);
  },
  reset() { this.els = {}; this.sel = []; this.lastKey = null; const l = $('#mballs'); if (l) l.innerHTML = ''; },
  xy(q, r) { const [x, y] = mpx(q, r, MS); return this.flip ? [-x, -y] : [x, y]; },
  ball(o) {
    const el = document.createElementNS(SVGNS, 'g');
    el.setAttribute('class', 'mball');
    el.innerHTML = `<g class="mball-in"><circle r="${MS * 0.43}" fill="url(#${o === 0 ? 'mW' : 'mB'})" stroke="${o === 0 ? '#9c927c' : '#000'}" stroke-width="1"/>
      <circle class="msel" r="${MS * 0.5}" fill="none"/></g>`;
    return el;
  },
  place(el, q, r) { const [x, y] = this.xy(q, r); el.style.transform = `translate(${x}px,${y}px)`; el.dataset.k = MurmelRules.key(q, r); },
  update(g) {
    this.flip = g.me === 1;
    const layer = $('#mballs');
    const lk = g.last ? JSON.stringify(g.last) : null;
    // letzten Zug animieren
    if (lk && lk !== this.lastKey && this.lastKey !== null) {
      const moved = g.last.moved, byKey = {};
      Object.entries(this.els).forEach(([k, el]) => { byKey[k] = el; });
      const next = { ...byKey };
      moved.forEach(m => { delete next[MurmelRules.key(...m.from)]; });
      moved.forEach(m => {
        const el = byKey[MurmelRules.key(...m.from)]; if (!el) return;
        if (m.to) { this.place(el, ...m.to); next[MurmelRules.key(...m.to)] = el; }
        else {
          const t = MurmelRules.add(m.from, g.last.dir, 1.4);
          this.place(el, ...t); el.classList.add('gone'); setTimeout(() => el.remove(), 700);
        }
      });
      this.els = next;
    }
    this.lastKey = lk;
    // mit Brett abgleichen
    const want = g.board;
    Object.keys(this.els).forEach(k => { if (want[k] === undefined) { this.els[k].remove(); delete this.els[k]; } });
    Object.entries(want).forEach(([k, o]) => {
      let el = this.els[k];
      if (el && el.dataset.o !== String(o)) { el.remove(); el = null; }
      if (!el) { el = this.ball(o); el.dataset.o = o; layer.appendChild(el); this.place(el, ...MurmelRules.parse(k)); this.els[k] = el; }
      else this.place(el, ...MurmelRules.parse(k));
    });
    const my = g.me === g.cur && g.phase !== 'ended';
    if (!my) this.sel = [];
    this.sel = this.sel.filter(c => want[MurmelRules.key(...c)] === g.me);
    this.drawSel(g);
  },
  drawSel(g) {
    const selKeys = new Set(this.sel.map(c => MurmelRules.key(...c)));
    const my = g.me === g.cur && g.phase !== 'ended';
    Object.entries(this.els).forEach(([k, el]) => {
      el.classList.toggle('sel', selKeys.has(k));
      el.classList.toggle('mine', my && g.board[k] === g.me);
    });
    const t = $('#mtargets'); let h = '';
    if (my && this.sel.length) {
      const seen = new Set();
      for (let d = 0; d < 6; d++) {
        const res = MurmelRules.check(g.board, g.me, this.sel, d);
        if (!res) continue;
        const targets = res.lead ? [MurmelRules.add(res.lead, d)] : this.sel.map(c => MurmelRules.add(c, d));
        for (const c of targets) {
          const k = MurmelRules.key(...c) + '/' + d; if (seen.has(k)) continue; seen.add(k);
          const [x, y] = this.xy(...c);
          h += `<circle class="mtarget${res.push ? ' push' : ''}" data-dir="${d}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${MS * 0.36}"/>`;
        }
      }
    }
    t.innerHTML = h;
    if (my) {
      const hint = $('#hint');
      hint.textContent = this.sel.length ? (h ? 'Tippe auf ein leuchtendes Ziel' : 'Mit dieser Auswahl geht kein Zug') : 'Wähle 1–3 Murmeln in einer Reihe';
      hint.classList.add('show');
    }
  },
  click(e) {
    const g = G(); if (!g || g.me !== g.cur || g.phase === 'ended') return;
    const tg = e.target.closest('[data-dir]');
    if (tg) { doAct('move', { sel: this.sel, dir: +tg.dataset.dir }); this.sel = []; this.drawSel(g); return; }
    const b = e.target.closest('.mball');
    if (!b) { this.sel = []; this.drawSel(g); return; }
    const k = b.dataset.k, c = MurmelRules.parse(k);
    if (g.board[k] !== g.me) return;
    SFX.play('click');
    const has = this.sel.findIndex(x => MurmelRules.key(...x) === k);
    if (has >= 0) this.sel.splice(has, 1);
    else {
      const next = [...this.sel, c];
      this.sel = next.length <= 3 && MurmelRules.lineAxis(next) !== null ? next : [c];
    }
    if (this.sel.length && MurmelRules.lineAxis(this.sel) === null) this.sel = [c];
    this.drawSel(g);
  },
  hint(g) { return this.sel.length ? 'Tippe auf ein leuchtendes Ziel' : 'Wähle 1–3 Murmeln in einer Reihe'; },
  score(p, i, g) { return `${p.out}/${g.target}`; },
  stat(p) { return `<span>${p.left} Murmeln übrig</span>`; },
  fx(f) {
    if (f.k !== 'move') return;
    SFX.play(f.push ? 'push' : 'marble');
    if (f.out) setTimeout(() => SFX.play('out'), 250);
  },
};
