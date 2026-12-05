'use strict';
/* Schach im Browser. Nutzt den gemeinsamen Brettspiel-Rahmen aus boardgames.js (BG, G, doAct, SFX …) */

const SCH_BASE = 'M20 90H80V82Q80 76 73 76H27Q20 76 20 82Z';
const SCH_SHAPES = {
  p: `<path d="M35 76Q37 60 44 54Q34 47 38 37Q42 27 50 27Q58 27 62 37Q66 47 56 54Q63 60 65 76Z"/>`,
  r: `<path d="M30 76L33 44H67L70 76Z"/><path d="M27 44V22H37V30H45V22H55V30H63V22H73V44Z"/><path class="ln" d="M33 62H67"/>`,
  b: `<path d="M34 76Q36 64 42 59Q29 50 33 35Q39 21 50 14Q61 21 67 35Q71 50 58 59Q64 64 66 76Z"/><circle cx="50" cy="10" r="5"/><path class="ln" d="M55 27L45 41M38 66H62"/>`,
  n: `<path d="M31 76Q29 58 40 47Q45 41 40 37L28 45Q20 41 23 33L43 15L45 6L54 15Q76 21 75 47Q75 63 70 76Z"/><circle class="eye" cx="45" cy="26" r="3.2"/><path class="ln" d="M37 66H66"/>`,
  q: `<path d="M30 76L22 34L36 52L37 26L46 50L50 20L54 50L63 26L64 52L78 34L70 76Z"/><circle cx="22" cy="31" r="5"/><circle cx="37" cy="23" r="5"/><circle cx="50" cy="16" r="5"/><circle cx="63" cy="23" r="5"/><circle cx="78" cy="31" r="5"/><path class="ln" d="M32 66H68"/>`,
  k: `<path d="M30 76Q28 58 32 50Q23 42 29 33Q38 24 50 35Q62 24 71 33Q77 42 68 50Q72 58 70 76Z"/><path d="M46 5H54V13H62V21H54V32H46V21H38V13H46Z"/><path class="ln" d="M32 66H68M50 35V50"/>`,
};
function schPiece(pc) {
  const w = pc === pc.toUpperCase();
  return `<g class="sch-pc ${w ? 'w' : 'b'}">${SCH_SHAPES[pc.toLowerCase()]}<path d="${SCH_BASE}"/></g>`;
}
GAME_ART.schach = () => {
  let s = `<rect x="-3" y="-3" width="86" height="86" rx="8" fill="#5b3b24"/>`;
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) s += `<rect x="${f * 10}" y="${r * 10}" width="10" height="10" fill="${(r + f) % 2 ? '#b48a5e' : '#ecd9b4'}"/>`;
  const pcs = [['k', 4, 0], ['q', 3, 0], ['r', 0, 0], ['n', 6, 2], ['p', 4, 3], ['p', 5, 1], ['K', 4, 7], ['Q', 3, 5], ['B', 2, 4], ['N', 5, 5], ['P', 3, 6], ['R', 7, 7]];
  for (const [pc, f, r] of pcs) s += `<svg x="${f * 10}" y="${r * 10}" width="10" height="10" viewBox="0 0 100 100">${schPiece(pc)}</svg>`;
  return `<svg class="mprev art-schach" viewBox="-4 -4 88 88">${s}</svg>`;
};
const schFmt = ms => { const t = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };

BG.schach = {
  mount(stage) {
    let sq = '';
    for (let i = 0; i < 64; i++) sq += `<rect class="sch-sq" data-sq="${i}" width="1" height="1"/>`;
    stage.innerHTML = `<div class="sch-wrap"><div class="sch-boardbox">
      <svg class="sch-board" id="schBoard" viewBox="-0.42 -0.42 8.84 8.84">
        <rect x="-0.42" y="-0.42" width="8.84" height="8.84" rx=".22" class="sch-frame"/>
        <g id="schSq">${sq}</g><g id="schCoords"></g><g id="schMarks"></g><g id="schPcs"></g><g id="schTargets"></g><g id="schFx"></g>
      </svg>
      <div class="sch-promo" id="schPromo"></div></div>
      <div class="sch-bar" id="schBar"></div></div>`;
    this.els = {}; this.sel = null; this.lastKey = null; this.flip = null; this.promo = null;
    $('#schBoard').onclick = e => this.click(e);
    $('#schPromo').onclick = e => {
      const b = e.target.closest('[data-pr]');
      if (b && this.promo) { doAct('move', { from: this.promo.f, to: this.promo.t, promo: b.dataset.pr }); }
      this.promo = null; this.sel = null; this.drawPromo(); this.drawMarks(G());
    };
    $('#schBar').onclick = e => {
      const b = e.target.closest('[data-sch]'); if (!b) return;
      const k = b.dataset.sch;
      if (k === 'resign' && confirm('Wirklich aufgeben?')) doAct('resign');
      if (k === 'hint' || k === 'solve' || k === 'next') { SFX.play('click'); doAct(k); }
      if (k === 'draw') { SFX.play('click'); doAct('draw'); }
      if (k === 'decline') { SFX.play('click'); doAct('declineDraw'); }
    };
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tickClocks(), 200);
  },
  reset() { if (this.koStop) { this.koStop(); this.koStop = null; } this.els = {}; this.sel = null; this.lastKey = null; this.promo = null; this.pendingVictim = null; const l = $('#schPcs'); if (l) l.innerHTML = ''; const f = $('#schFx'); if (f) f.innerHTML = ''; },
  xy(sq) { const f = sq % 8, r = sq >> 3; return this.flip ? [7 - f, r] : [f, 7 - r]; },
  place(el, sq) { const [x, y] = this.xy(sq); el.style.transform = `translate(${x}px,${y}px)`; el.dataset.sq = sq; },
  piece(pc) {
    const el = document.createElementNS(SVGNS, 'g');
    el.setAttribute('class', 'sch-p');
    el.innerHTML = `<g class="sch-in"><svg width="1" height="1" viewBox="0 0 100 100">${schPiece(pc)}</svg></g>`;
    el.dataset.pc = pc;
    return el;
  },
  layout(g) {
    // Felder und Koordinaten (für Schwarz gedreht)
    document.querySelectorAll('#schSq .sch-sq').forEach(r => {
      const i = +r.dataset.sq, [x, y] = this.xy(i);
      r.setAttribute('x', x); r.setAttribute('y', y);
      r.setAttribute('class', 'sch-sq ' + (((i >> 3) + (i % 8)) % 2 ? 'l' : 'd'));
    });
    let c = '';
    for (let k = 0; k < 8; k++) {
      const file = this.flip ? 7 - k : k, rank = this.flip ? k : 7 - k;
      c += `<text class="sch-co ${(file + 0) % 2 ? 'd' : 'l'}" x="${k + 0.96}" y="7.95" text-anchor="end">${'abcdefgh'[file]}</text>`;
      c += `<text class="sch-co ${(rank) % 2 ? 'l' : 'd'}" x="0.04" y="${k + 0.2}">${rank + 1}</text>`;
    }
    $('#schCoords').innerHTML = c;
    Object.values(this.els).forEach(el => this.place(el, +el.dataset.sq));
  },
  update(g) {
    const flip = g.flip != null ? !!g.flip : g.me === 1;
    if (flip !== this.flip) { this.flip = flip; this.layout(g); }
    const layer = $('#schPcs');
    const lk = g.last ? g.last.f + '-' + g.last.t + '-' + g.turn : null;
    // letzten Zug gleiten lassen
    if (lk && lk !== this.lastKey && this.lastKey !== null) {
      const { f, t } = g.last;
      const mover = this.els[f], victim = this.els[t];
      if (victim && victim !== mover) {
        delete this.els[t];
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) { victim.classList.add('gone'); setTimeout(() => victim.remove(), 400); }
        else {
          // geschlagene Figur bleibt stehen, bis der Angreifer ankommt – die Szene startet im Effekt "move"
          const pend = this.pendingVictim = { el: victim, sq: t, from: f, mover };
          setTimeout(() => { if (this.pendingVictim === pend) { this.pendingVictim = null; victim.classList.add('gone'); setTimeout(() => victim.remove(), 400); if (mover && mover.isConnected) this.place(mover, +mover.dataset.sq); } }, 250);
        }
      }
      if (mover) { delete this.els[f]; this.els[t] = mover; this.place(mover, t); }
      if (mover && victim && victim !== mover && this.pendingVictim && this.pendingVictim.el === victim) {
        const [fx0, fy0] = this.xy(f), [tx0, ty0] = this.xy(t), dl = Math.hypot(tx0 - fx0, ty0 - fy0) || 1;
        const ranged = 'rq'.includes((mover.dataset.pc || '').toLowerCase()) && dl > 1.5;
        const back = ranged ? dl : Math.min(.78, dl);
        mover.style.transform = `translate(${(tx0 - (tx0 - fx0) / dl * back).toFixed(2)}px,${(ty0 - (ty0 - fy0) / dl * back).toFixed(2)}px)`;
      }
      // Rochade: Turm mitziehen
      const pc = g.board[t];
      if (pc && pc.toLowerCase() === 'k' && Math.abs(f - t) === 2) {
        const rf = t > f ? t + 1 : t - 2, rt = t > f ? t - 1 : t + 1, rook = this.els[rf];
        if (rook) { delete this.els[rf]; this.els[rt] = rook; this.place(rook, rt); }
      }
    }
    this.lastKey = lk;
    // mit dem Brett abgleichen (Schlagen en passant, Umwandlung, Neustart …)
    for (let i = 0; i < 64; i++) {
      const want = g.board[i], el = this.els[i];
      if (el && el.dataset.pc !== want) { el.remove(); delete this.els[i]; }
      if (want && !this.els[i]) { const n = this.piece(want); layer.appendChild(n); this.place(n, i); this.els[i] = n; }
    }
    const my = g.me === g.cur && g.phase !== 'ended';
    if (!my) { this.sel = null; this.promo = null; this.drawPromo(); }
    if (this.sel != null && !g.moves.some(m => m[0] === this.sel)) this.sel = null;
    this.drawMarks(g);
    this.drawBar(g);
  },
  drawMarks(g) {
    if (!g) return;
    let h = '';
    const mark = (sq, cls) => { const [x, y] = this.xy(sq); h += `<rect class="${cls}" x="${x}" y="${y}" width="1" height="1"/>`; };
    if (g.last) { mark(g.last.f, 'sch-last'); mark(g.last.t, 'sch-last'); }
    if (g.raetsel && g.hint >= 0) mark(g.hint, 'sch-hint');
    if (g.raetsel && g.wrong) { mark(g.wrong.f, 'sch-wrong'); mark(g.wrong.t, 'sch-wrong'); }
    if (g.check >= 0) { const [x, y] = this.xy(g.check); h += `<circle class="sch-check" cx="${x + 0.5}" cy="${y + 0.5}" r=".55"/>`; }
    if (this.sel != null) mark(this.sel, 'sch-sel');
    $('#schMarks').innerHTML = h;
    let t = '';
    if (this.sel != null) {
      const seen = new Set();
      for (const [f, to] of g.moves) {
        if (f !== this.sel || seen.has(to)) continue; seen.add(to);
        const [x, y] = this.xy(to), cap = !!g.board[to] || (g.board[f] && g.board[f].toLowerCase() === 'p' && (f % 8) !== (to % 8));
        t += cap ? `<circle class="sch-tg cap" data-to="${to}" cx="${x + 0.5}" cy="${y + 0.5}" r=".44"/>` : `<circle class="sch-tg" data-to="${to}" cx="${x + 0.5}" cy="${y + 0.5}" r=".16"/><rect class="sch-hit" data-to="${to}" x="${x}" y="${y}" width="1" height="1"/>`;
      }
    }
    $('#schTargets').innerHTML = t;
    Object.entries(this.els).forEach(([k, el]) => el.classList.toggle('mine', g.me === g.cur && g.phase !== 'ended' && g.moves.some(m => m[0] === +k)));
  },
  drawPromo() {
    const el = $('#schPromo'), g = G();
    if (!this.promo || !g) { el.className = 'sch-promo'; el.innerHTML = ''; return; }
    const w = g.me === 0;
    el.className = 'sch-promo show';
    el.innerHTML = `<div class="sch-promo-in"><b>Umwandeln in</b><div>${['q', 'r', 'b', 'n'].map(k => `<button data-pr="${k}"><svg viewBox="0 0 100 100">${schPiece(w ? k.toUpperCase() : k)}</svg></button>`).join('')}</div></div>`;
  },
  drawBar(g) {
    let h = '';
    if (g.raetsel) {
      // Rätsel: Status + Tipp / Lösung / Weiter
      const side = g.flip ? 'Schwarz' : 'Weiß';
      if (g.phase === 'ended') h = `<span class="sch-offer">${esc(g.winner && g.winner.reason || '')}</span>`;
      else if (g.state === 'done') h = `<span class="sch-ok">${g.waiting ? 'Matt! Gelöst ✓' : 'Gelöst ✓'}</span><button class="btn primary sm" data-sch="next">Weiter</button>`;
      else if (g.state === 'show') h = `<span class="sch-offer">Lösung wird gezeigt…</span>`;
      else h = `<span class="sch-task"><b>Rätsel ${g.idx + 1}/${g.total}</b> · ${side} setzt in ${g.left} matt</span>
        <button class="btn ghost sm" data-sch="hint" ${g.waiting || g.hint >= 0 ? 'disabled' : ''}>Tipp</button>
        <button class="btn ghost sm" data-sch="solve" ${g.waiting ? 'disabled' : ''}>Lösung</button>`;
    } else if (g.phase !== 'ended' && g.me >= 0) {
      if (g.drawOffer === 1 - g.me) h = `<span class="sch-offer">${esc(g.players[1 - g.me].name)} bietet Remis an</span><button class="btn ok sm" data-sch="draw">Annehmen</button><button class="btn no sm" data-sch="decline">Ablehnen</button>`;
      else h = `<button class="btn ghost sm" data-sch="draw" ${g.drawOffer === g.me ? 'disabled' : ''}>${g.drawOffer === g.me ? 'Remis angeboten' : 'Remis anbieten'}</button><button class="btn ghost sm" data-sch="resign">Aufgeben</button>`;
    } else if (g.phase === 'ended' && g.winner && g.winner.reason) h = `<span class="sch-offer">${esc(g.winner.reason)}</span>`;
    const bar = $('#schBar');
    if (bar.dataset.h !== h) { bar.innerHTML = h; bar.dataset.h = h; }
  },
  click(e) {
    const g = G(); if (!g || g.me !== g.cur || g.phase === 'ended') return;
    const tg = e.target.closest('[data-to]');
    if (tg && this.sel != null) {
      const to = +tg.dataset.to, mv = g.moves.find(m => m[0] === this.sel && m[1] === to);
      if (mv && mv[2]) { this.promo = { f: this.sel, t: to }; this.drawPromo(); return; }
      if (mv) { doAct('move', { from: this.sel, to }); this.sel = null; this.drawMarks(g); return; }
    }
    // angetipptes Feld bestimmen
    const svg = $('#schBoard'), pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    const x = Math.floor(p.x), y = Math.floor(p.y);
    if (x < 0 || x > 7 || y < 0 || y > 7) { this.sel = null; this.drawMarks(g); return; }
    const sq = this.flip ? y * 8 + (7 - x) : (7 - y) * 8 + x;
    if (g.moves.some(m => m[0] === sq)) { SFX.play('click'); this.sel = this.sel === sq ? null : sq; }
    else this.sel = null;
    this.drawMarks(g);
  },
  tickClocks() {
    const g = G(); if (!g || !g.speed || !S.room || S.room.gameType !== 'schach') return;
    document.querySelectorAll('.sch-clock').forEach(el => {
      const k = +el.dataset.k;
      const ms = k === g.cur && g.phase !== 'ended' ? g.clock[k] - (now() - g.clockAt) : g.clock[k];
      el.textContent = schFmt(ms);
      el.classList.toggle('run', k === g.cur && g.phase !== 'ended');
      el.classList.toggle('low', ms < 20000);
    });
  },
  hint(g) {
    if (g.raetsel) return g.state !== 'play' || g.waiting ? '' : this.sel != null ? 'Tippe auf ein Zielfeld' : g.hint >= 0 ? 'Tipp: die markierte Figur zieht' : `Finde den Zug – Matt in ${g.left}`;
    if (this.sel != null) return 'Tippe auf ein Zielfeld';
    return g.check >= 0 ? 'Schach! Schütze deinen König' : 'Wähle eine Figur';
  },
  score(p, i, g) { return g.raetsel ? `${p.solved} ✓` : g.speed ? `<span class="sch-clock" data-k="${i}">${schFmt(g.clock[i])}</span>` : (i === 0 ? 'Weiß' : 'Schwarz'); },
  stat(p, i, g) {
    if (g && g.raetsel) return `<span>${p.solved} ${p.solved === 1 ? 'Rätsel' : 'Rätsel'} gelöst</span>`;
    const order = 'qrbnp', caps = [...(p.captured || [])].sort((a, b) => order.indexOf(a.toLowerCase()) - order.indexOf(b.toLowerCase()));
    return caps.length ? `<span class="sch-caps">${caps.map(c => `<svg viewBox="0 0 100 100">${schPiece(c)}</svg>`).join('')}</span>` : '<span>noch nichts geschlagen</span>';
  },
  /* ---------- Schlag-Szenen: jede Figur greift mit ihrer eigenen Waffe an ---------- */
  // Bauer Mistgabel · Springer Lanze · Läufer Bischofsstab · Turm Kanone · Dame Zauberstab · König Schwert
  knockout(pend) {
    const el = pend.el, att = pend.mover, fxL = $('#schFx');
    if (!el || !el.isConnected || !fxL) { if (el) el.remove(); if (att && att.isConnected) this.place(att, +att.dataset.sq); return; }
    const inner = el.querySelector('.sch-in'), aInner = att && att.querySelector('.sch-in');
    const [sx, sy] = this.xy(pend.sq), cx = sx + .5, cy = sy + .5;
    const anims = [], timers = [], made = [];
    let done = false;
    const halt = () => (done ? new Promise(() => {}) : undefined);
    const anim = (e, kf, ms, o = {}) => { if (done) return new Promise(() => {}); if (!e) return Promise.resolve(); const a = e.animate(kf, { duration: ms, easing: 'ease-in-out', fill: 'forwards', ...o }); anims.push(a); return a.finished.catch(() => {}).then(halt); };
    const wait = ms => new Promise(r => timers.push(setTimeout(r, ms))).then(halt);
    const sfx = n => { if (!done) SFX.play(n); };
    const mk = (tag, at, parent = fxL) => { const e = document.createElementNS(SVGNS, tag); if (done) return e; for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); parent.appendChild(e); made.push(e); return e; };
    const tr = (x, y, extra = '') => `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) ${extra}`;
    const stars = (x, y, n = 7, col = '#ffd43b') => { for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 + Math.random() * .4, L = .45 + Math.random() * .4; const st = mk('path', { d: 'M0 -.14 L.045 -.045 L.14 -.035 L.07 .035 L.09 .14 L0 .09 L-.09 .14 L-.07 .035 L-.14 -.035 L-.045 -.045Z', fill: col }); anim(st, [{ transform: tr(x, y, 'scale(.4)'), opacity: 1 }, { transform: tr(x + Math.cos(a) * L, y + Math.sin(a) * L, 'scale(1) rotate(90deg)'), opacity: 0 }], 520, { easing: 'ease-out' }); } };
    const puff = (x, y, n = 5, r = .16) => { for (let k = 0; k < n; k++) { const c = mk('circle', { r, fill: k % 2 ? '#e9e2d0' : '#cfc6b2' }); anim(c, [{ transform: tr(x, y, 'scale(.4)'), opacity: .9 }, { transform: tr(x + (Math.random() - .5) * .9, y - .1 - Math.random() * .4, 'scale(1.7)'), opacity: 0 }], 650, { easing: 'ease-out' }); } };
    const boom = (x, y, big = 1) => { const f1 = mk('circle', { r: .45 * big, fill: '#ffb03b' }), c1 = mk('circle', { r: .22 * big, fill: '#fff3c4' }); anim(f1, [{ transform: tr(x, y, 'scale(.2)'), opacity: 1 }, { transform: tr(x, y, 'scale(1.3)'), opacity: 0 }], 420, { easing: 'ease-out' }); anim(c1, [{ transform: tr(x, y, 'scale(.2)'), opacity: 1 }, { transform: tr(x, y, 'scale(1)'), opacity: 0 }], 260, { easing: 'ease-out' }); stars(x, y, 6); puff(x, y, 4, .14); };
    // Wo steht der Angreifer gerade, in welche Richtung schaut er?
    const m = att && /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(att.style.transform || '');
    const ax = m ? +m[1] : sx - .8, ay = m ? +m[2] : sy;
    const dl = Math.hypot(sx - ax, sy - ay) || 1, ux = (sx - ax) / dl, uy = (sy - ay) / dl;
    const face = ux < -.2 ? -1 : 1; // nach links → Waffe spiegeln
    const offBoard = () => { let k = 1; while (k < 14) { const x = sx + ux * k, y = sy + uy * k; if (x < -1.3 || x > 8.3 || y < -1.3 || y > 8.3) return [x, y]; k += .5; } return [sx + ux * 10, sy + uy * 10]; };
    el.classList.add('ko'); el.parentNode.appendChild(el); if (att) att.parentNode.appendChild(att);
    const ap = ((att && att.dataset.pc) || 'p').toLowerCase(), white = att && att.dataset.pc === att.dataset.pc.toUpperCase();
    const metal = '#dfe6ee', ink = '#1f2430', wood = '#8a5a36', gold = '#f2b632';
    // Waffe in die Hand des Angreifers (Hand rechts auf Brusthöhe, bei Blick nach links gespiegelt)
    // Schwungwaffen (Läufer, König) werden gespiegelt, Stoß- und Schusswaffen zielen direkt aufs Opfer
    const swing = 'bk'.includes(ap), aim = Math.atan2(uy, ux) * 180 / Math.PI;
    const holder = att ? mk('g', { transform: swing && face < 0 ? 'translate(1 0) scale(-1 1)' : '' }, att) : null;
    const hand = holder ? mk('g', { transform: ap === 'r' ? 'translate(.5 .2)' : swing ? 'translate(.74 .6)' : `translate(${(.5 + .24 * (ux < -.05 ? -1 : 1)).toFixed(2)} .6)` }, holder) : null;
    const w = hand ? mk('g', {}, hand) : null;
    const draw = html => { if (w) w.innerHTML = html; };
    const WEAPON = {
      p: `<path d="M0 .16 V-.5" stroke="${wood}" stroke-width=".06" stroke-linecap="round"/><path d="M-.14 -.5 H.14 M-.14 -.5 V-.72 M0 -.5 V-.76 M.14 -.5 V-.72" fill="none" stroke="${metal}" stroke-width=".045" stroke-linecap="round"/><path d="M-.14 -.5 H.14" stroke="${ink}" stroke-width=".015"/>`,
      n: `<path d="M0 .2 V-.82" stroke="${wood}" stroke-width=".06" stroke-linecap="round"/><path d="M-.05 -.82 L0 -1 L.05 -.82 Z" fill="${metal}" stroke="${ink}" stroke-width=".015"/><path d="M0 -.66 L.22 -.6 L0 -.54 Z" fill="${white ? '#4aa8ff' : '#e5484d'}"/><path d="M-.1 .02 L.1 .02 L.05 -.1 L-.05 -.1Z" fill="${metal}" stroke="${ink}" stroke-width=".012"/>`,
      b: `<path d="M0 .2 V-.52" stroke="${gold}" stroke-width=".055" stroke-linecap="round"/><path d="M0 -.52 Q0 -.78 .17 -.76 Q.3 -.72 .24 -.6 Q.19 -.52 .11 -.58" fill="none" stroke="${gold}" stroke-width=".055" stroke-linecap="round"/><circle cx="0" cy="-.46" r=".04" fill="#e5484d"/>`,
      r: `<rect x="-.06" y="-.09" width=".44" height=".14" rx=".06" fill="#3a3f4a" stroke="${ink}" stroke-width=".02"/><rect x=".34" y="-.11" width=".06" height=".18" rx=".02" fill="#2a2e38"/><circle cx="-.02" cy=".07" r=".08" fill="${wood}" stroke="${ink}" stroke-width=".02"/>`,
      q: `<path d="M0 .16 V-.46" stroke="#5a3a1e" stroke-width=".045" stroke-linecap="round"/><path d="M0 -.66 L.05 -.55 L.16 -.54 L.08 -.47 L.1 -.36 L0 -.42 L-.1 -.36 L-.08 -.47 L-.16 -.54 L-.05 -.55Z" fill="${gold}" stroke="${ink}" stroke-width=".015"/>`,
      k: `<path d="M0 .14 V0" stroke="${wood}" stroke-width=".06" stroke-linecap="round"/><path d="M-.13 0 H.13" stroke="${gold}" stroke-width=".05" stroke-linecap="round"/><path d="M-.04 0 V-.62 L0 -.72 L.04 -.62 V0 Z" fill="${metal}" stroke="${ink}" stroke-width=".015"/><circle cx="0" cy=".17" r=".035" fill="${gold}"/>`,
    };
    draw(ap === 'r' ? `<g transform="rotate(${aim.toFixed(1)})">${WEAPON.r}</g>` : (WEAPON[ap] || WEAPON.p));
    const show = () => anim(w, [{ transform: 'scale(0) rotate(-30deg)' }, { transform: 'scale(1.15) rotate(0)', offset: .7 }, { transform: 'scale(1) rotate(0)' }], 220, { easing: 'ease-out' });
    // Opfer-Reaktionen
    const flyOff = async (h = 2.2, ms = 850, spin = 900) => {
      const [ex, ey] = offBoard();
      anim(inner, [{ transform: 'rotate(0)' }, { transform: `rotate(${spin * face}deg)` }], ms, { fill: 'none', easing: 'linear' });
      const kf = []; for (let k = 0; k <= 14; k++) { const t = k / 14; kf.push({ transform: tr(sx + (ex - sx) * t, sy + (ey - sy) * t - Math.sin(t * Math.PI) * h) }); }
      await anim(el, kf, ms, { easing: 'linear' });
    };
    const squash = async () => { await anim(inner, [{ transform: 'scale(1)' }, { transform: 'scale(1.7,.15)' }], 120, { easing: 'ease-out' }); await wait(380); await anim(el, [{ opacity: 1 }, { opacity: 0 }], 330); };
    const SC = {
      // Bauer: Mistgabel nach vorn stechen, Opfer wird weggestoßen
      p: async () => {
        await show();
        await anim(w, [{ transform: 'rotate(0)' }, { transform: `rotate(${aim + 90}deg)` }], 160);
        await anim(w, [{ transform: `rotate(${aim + 90}deg) translateY(0)` }, { transform: `rotate(${aim + 90}deg) translateY(-.3px)` }], 110, { easing: 'ease-in' });
        sfx('capture'); stars(cx - ux * .25, cy - uy * .25, 6, '#fff');
        anim(w, [{ transform: `rotate(${aim + 90}deg) translateY(-.3px)` }, { transform: `rotate(${aim + 90}deg) translateY(0)` }], 200);
        await flyOff(1, 650, 540);
      },
      // Springer: Lanze anlegen und zustoßen – Opfer fliegt im hohen Bogen vom Brett
      n: async () => {
        await show();
        if (aInner) anim(aInner, [{ transform: 'rotate(0)' }, { transform: `rotate(${-18 * face}deg) translateY(-.15px)` }, { transform: 'rotate(0)' }], 360, { fill: 'none' });
        await anim(w, [{ transform: 'rotate(0)' }, { transform: `rotate(${aim + 90}deg)` }], 200);
        await anim(w, [{ transform: `rotate(${aim + 90}deg) translateY(0)` }, { transform: `rotate(${aim + 90}deg) translateY(-.42px)` }], 120, { easing: 'ease-in' });
        sfx('capture'); stars(cx, cy, 8, '#fff'); puff(cx, cy + .4, 4, .12);
        anim(w, [{ transform: `rotate(${aim + 90}deg) translateY(-.42px)` }, { transform: `rotate(${aim + 90}deg) translateY(0)` }], 220);
        await flyOff(2.6, 900, 900);
      },
      // Läufer: mit dem Bischofsstab ausholen und draufhauen – Opfer wird platt
      b: async () => {
        await show();
        await anim(w, [{ transform: 'rotate(0)' }, { transform: 'rotate(-55deg)' }], 220, { easing: 'ease-out' });
        await anim(w, [{ transform: 'rotate(-55deg)' }, { transform: 'rotate(95deg)' }], 140, { easing: 'ease-in' });
        sfx('capture'); stars(cx, cy - .1, 8, '#fff');
        await squash();
      },
      // Turm: Kanone oben auf dem Turm feuert – Kugel trifft, Opfer fliegt vom Brett
      r: async () => {
        await show();
        const tip = [ax + .5 + ux * .42, ay + .2 + uy * .42];
        anim(w, [{ transform: 'translate(0,0)' }, { transform: `translate(${(-ux * .08).toFixed(3)}px,${(-uy * .08).toFixed(3)}px)`, offset: .15 }, { transform: 'translate(0,0)' }], 380, { fill: 'none', easing: 'ease-out' });
        boom(tip[0], tip[1] - .02, .5); sfx('push');
        const ball = mk('circle', { r: .09, fill: '#2a2e38', stroke: ink, 'stroke-width': .02 });
        const kf = [], peak = Math.min(tip[1], cy) - Math.min(1.6, .4 + dl * .25);
        for (let k = 0; k <= 12; k++) { const t = k / 12; kf.push({ transform: tr(tip[0] + (cx - tip[0]) * t, (1 - t) ** 2 * tip[1] + 2 * (1 - t) * t * peak + t * t * cy) }); }
        await anim(ball, kf, Math.min(650, 300 + dl * 60), { easing: 'linear' });
        ball.remove(); boom(cx, cy, 1); sfx('capture');
        const bd = $('#schBoard'); if (bd) anim(bd, [{ transform: 'translate(0,0)' }, { transform: 'translate(3px,-2px)' }, { transform: 'translate(-3px,2px)' }, { transform: 'translate(0,0)' }], 280, { fill: 'none' });
        await flyOff(1.4, 750, 720);
      },
      // Dame: Zauberstab richten, Zauberstern fliegt – Opfer schrumpft in Funken
      q: async () => {
        await show();
        await anim(w, [{ transform: 'rotate(0)' }, { transform: `rotate(${aim + 90}deg)` }], 200);
        const tip = [ax + .5 + .24 * (ux < -.05 ? -1 : 1) + ux * .6, ay + .6 + uy * .6];
        const bolt = mk('path', { d: 'M0 -.12 L.035 -.035 L.12 -.03 L.055 .03 L.075 .12 L0 .075 L-.075 .12 L-.055 .03 L-.12 -.03 L-.035 -.035Z', fill: gold });
        for (let k = 0; k < 5; k++) timers.push(setTimeout(() => stars(tip[0] + (cx - tip[0]) * k / 5, tip[1] + (cy - tip[1]) * k / 5, 2, k % 2 ? '#b38cff' : '#fff'), k * 70));
        await anim(bolt, [{ transform: tr(...tip, 'rotate(0) scale(.8)') }, { transform: tr(cx, cy, 'rotate(540deg) scale(1.4)') }], Math.min(520, 260 + dl * 50), { easing: 'ease-in' });
        bolt.remove(); sfx('capture');
        for (let k = 0; k < 3; k++) { const r = mk('circle', { r: .3, fill: 'none', stroke: k % 2 ? gold : '#b38cff', 'stroke-width': .06 }); anim(r, [{ transform: tr(cx, cy, 'scale(.3)'), opacity: 1 }, { transform: tr(cx, cy, 'scale(3)'), opacity: 0 }], 600, { delay: k * 110, easing: 'ease-out' }); }
        stars(cx, cy, 10, gold);
        await anim(inner, [{ transform: 'rotate(0) scale(1)' }, { transform: 'rotate(720deg) scale(0)' }], 620, { easing: 'ease-in' });
        stars(cx, cy, 8, '#fff');
      },
      // König: Schwert ziehen, ausholen, Hieb – Opfer wirbelt weg
      k: async () => {
        await show();
        await anim(w, [{ transform: 'rotate(0)' }, { transform: 'rotate(-60deg)' }], 220, { easing: 'ease-out' });
        await anim(w, [{ transform: 'rotate(-60deg)' }, { transform: 'rotate(110deg)' }], 130, { easing: 'ease-in' });
        sfx('capture');
        const sl = mk('path', { d: `M${(cx - .5).toFixed(2)} ${(cy - .45).toFixed(2)} Q${(cx + .2 * face).toFixed(2)} ${(cy - .1).toFixed(2)} ${(cx + .1 * face).toFixed(2)} ${(cy + .5).toFixed(2)}`, fill: 'none', stroke: '#fff', 'stroke-width': .07, 'stroke-linecap': 'round' });
        anim(sl, [{ opacity: 1 }, { opacity: 0 }], 360, { easing: 'ease-out' });
        stars(cx, cy, 7, '#fff');
        await flyOff(1.3, 750, 720);
      },
    };
    const finish = () => {
      if (done) return; done = true;
      timers.forEach(clearTimeout); anims.forEach(a => { try { a.cancel(); } catch {} });
      made.forEach(e => e.remove());
      el.remove();
      if (att && att.isConnected) this.place(att, +att.dataset.sq); // Angreifer rückt aufs Feld
    };
    if (this.koStop) this.koStop(); // vorherige Szene beenden
    this.koStop = finish;
    (SC[ap] || SC.p)().catch(() => {}).finally(async () => {
      if (done) return;
      // Waffe wegstecken, dann aufs Feld rücken
      if (w) { const a = w.animate([{ opacity: 1 }, { opacity: 0, transform: (getComputedStyle(w).transform === 'none' ? '' : getComputedStyle(w).transform) + ' scale(.3)' }], { duration: 180, fill: 'forwards' }); anims.push(a); await a.finished.catch(() => {}); }
      if (this.koStop === finish) this.koStop = null;
      finish();
    });
  },
  fx(f, g) {
    if (f.k === 'move') {
      const pend = f.cap && this.pendingVictim; this.pendingVictim = null;
      if (pend) setTimeout(() => this.knockout(pend), 330); // nach dem Gleiten des Angreifers
      else setTimeout(() => SFX.play(f.cap ? 'capture' : 'step'), 60);
      if (f.check) setTimeout(() => SFX.play('robber'), 260);
    }
    if (f.k === 'drawOffer' && f.p !== g.me) SFX.play('offer');
    if (f.k === 'wrong') { SFX.play('error'); const b = $('#schBoard'); if (b) { b.classList.remove('shake'); void b.getBBox(); b.classList.add('shake'); } }
    if (f.k === 'solved') setTimeout(() => SFX.play('award'), 300);
    if (f.k === 'puzzle') this.sel = null;
  },
};
