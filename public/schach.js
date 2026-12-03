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
        <g id="schSq">${sq}</g><g id="schCoords"></g><g id="schMarks"></g><g id="schPcs"></g><g id="schTargets"></g>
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
  reset() { this.els = {}; this.sel = null; this.lastKey = null; this.promo = null; const l = $('#schPcs'); if (l) l.innerHTML = ''; },
  xy(sq) { const f = sq % 8, r = sq >> 3; return this.flip ? [7 - f, r] : [f, 7 - r]; },
  place(el, sq) { const [x, y] = this.xy(sq); el.style.transform = `translate(${x}px,${y}px)`; el.dataset.sq = sq; },
  piece(pc) {
    const el = document.createElementNS(SVGNS, 'g');
    el.setAttribute('class', 'sch-p');
    el.innerHTML = `<svg width="1" height="1" viewBox="0 0 100 100">${schPiece(pc)}</svg>`;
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
      if (victim && victim !== mover) { victim.classList.add('gone'); setTimeout(() => victim.remove(), 400); delete this.els[t]; }
      if (mover) { delete this.els[f]; this.els[t] = mover; this.place(mover, t); }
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
  fx(f, g) {
    if (f.k === 'move') { setTimeout(() => SFX.play(f.cap ? 'capture' : 'step'), 60); if (f.check) setTimeout(() => SFX.play('robber'), 260); }
    if (f.k === 'drawOffer' && f.p !== g.me) SFX.play('offer');
    if (f.k === 'wrong') { SFX.play('error'); const b = $('#schBoard'); if (b) { b.classList.remove('shake'); void b.getBBox(); b.classList.add('shake'); } }
    if (f.k === 'solved') setTimeout(() => SFX.play('award'), 300);
    if (f.k === 'puzzle') this.sel = null;
  },
};
