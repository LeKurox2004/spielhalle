'use strict';
/* Feldzug – Länder erobern mit Würfeln. Nutzt den Brettspiel-Rahmen aus boardgames.js */

const FZ_S = 10, FZ_R3 = Math.sqrt(3);
const fzXY = ([c, r]) => [FZ_R3 * FZ_S * (c + (r & 1) / 2), 1.5 * FZ_S * r];
const fzCorners = (cell, k = 1) => {
  const [x, y] = fzXY(cell);
  return [0, 1, 2, 3, 4, 5].map(i => { const a = Math.PI / 180 * (60 * i - 30); return [x + FZ_S * k * Math.cos(a), y + FZ_S * k * Math.sin(a)]; });
};
const fzPts = cs => cs.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
const FZ_SYM = ['Schwert', 'Reiter', 'Kanone', 'Joker'];
function fzSymSvg(s, px = 26) {
  const I = '#1d2a3a';
  const g = s === 0
    ? `<path d="M0 -15 L3 -11 L3 6 L-3 6 L-3 -11 Z" fill="#dfe6ee" stroke="${I}" stroke-width="1.4"/><path d="M-8 6 H8" stroke="${I}" stroke-width="3" stroke-linecap="round"/><path d="M0 7 V14" stroke="#8a5a36" stroke-width="3.4" stroke-linecap="round"/>`
    : s === 1
    ? `<path d="M-11 13 L-8 1 Q-9 -8 -2 -12 L4 -15 L5 -10 L11 -4 L9 0 L3 -3 L2 4 L5 13" fill="#c98b4f" stroke="${I}" stroke-width="1.4" stroke-linejoin="round"/><circle cx="3.5" cy="-9" r="1.2" fill="${I}"/><path d="M-2 -12 Q-8 -10 -9 -2" fill="none" stroke="#5a3a1e" stroke-width="2.4"/>`
    : s === 2
    ? `<rect x="-12" y="-6" width="20" height="8" rx="3" transform="rotate(-18)" fill="#5b6675" stroke="${I}" stroke-width="1.4"/><circle cx="-2" cy="6" r="6" fill="#8a5a36" stroke="${I}" stroke-width="1.4"/><circle cx="-2" cy="6" r="1.6" fill="${I}"/><circle cx="12" cy="-9" r="2.4" fill="#2a2e38"/>`
    : `<path d="M0 -14 L4 -4 L14 -4 L6 3 L9 13 L0 7 L-9 13 L-6 3 L-14 -4 L-4 -4 Z" fill="#f5b942" stroke="${I}" stroke-width="1.4" stroke-linejoin="round"/>`;
  return `<svg viewBox="-17 -17 34 34" width="${px}" height="${px}">${g}</svg>`;
}
function fzDie(n, cls) {
  return `<div class="die fz-die ${cls}">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => `<i class="${PIPS[n].includes(i) ? 'on' : ''}"></i>`).join('')}</div>`;
}
// gültiges Set? (3 gleiche oder 3 verschiedene, Joker zählt als alles)
function fzSetOk(syms) {
  if (syms.length !== 3) return false;
  const j = syms.filter(s => s === 3).length, rest = syms.filter(s => s !== 3);
  if (j >= 2) return true;
  if (j === 1) return true;
  return (rest[0] === rest[1] && rest[1] === rest[2]) || new Set(rest).size === 3;
}
const FZ_FIXED = [4, 6, 8, 10];
function fzSetValue(g, syms) {
  if (g.cardMode !== 'fest') return g.nextTrade;
  const j = syms.filter(s => s === 3).length, rest = syms.filter(s => s !== 3);
  if (j >= 2) return 10;
  if (j === 1) return rest[0] === rest[1] ? FZ_FIXED[rest[0]] : 10;
  return rest[0] === rest[1] ? FZ_FIXED[rest[0]] : 10;
}
// bestes Set der Hand: meiste Truppen, bei Gleichstand möglichst ohne Joker (die heben wir auf)
function fzBestSet(g) {
  const h = g.hand || [];
  let best = null;
  for (let a = 0; a < h.length; a++) for (let b = a + 1; b < h.length; b++) for (let c = b + 1; c < h.length; c++) {
    const syms = [h[a].s, h[b].s, h[c].s];
    if (!fzSetOk(syms)) continue;
    const val = fzSetValue(g, syms), jokers = syms.filter(s => s === 3).length;
    if (!best || val > best.val || (val === best.val && jokers < best.jokers)) best = { idx: [a, b, c], syms, val, jokers };
  }
  return best;
}

GAME_ART.feldzug = () => {
  const pat = ['..AAA..BB.', '.AAAACCBBB', '..AACCCBB.', '...DDCC...', '..DDDEEE..', '...DDEEE..'];
  const col = { A: '#ff4d5e', B: '#3e8ef7', C: '#2fbf71', D: '#ffc43d', E: '#3e8ef7' };
  let s = `<rect x="-8" y="-12" width="120" height="100" rx="12" fill="#1b5c8a"/>`;
  pat.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === '.') return;
    const x = 10.4 * (c + (r & 1) / 2) + 4, y = 9 * r + 6;
    s += `<polygon points="${[0, 1, 2, 3, 4, 5].map(i => { const a = Math.PI / 180 * (60 * i - 30); return (x + 6 * Math.cos(a)).toFixed(1) + ',' + (y + 6 * Math.sin(a)).toFixed(1); }).join(' ')}" fill="${col[ch]}" stroke="#0d2233" stroke-width=".8"/>`;
  }));
  s += `<path d="M84 60 L60 34" stroke="#fff" stroke-width="2.4" stroke-dasharray="4 3" stroke-linecap="round"/><path d="M60 34 l7 1 l-2 6 z" fill="#fff"/>`;
  [[26, 14, 5], [70, 14, 3], [52, 30, 8], [36, 44, 2], [74, 46, 4]].forEach(([x, y, n]) => { s += `<circle cx="${x}" cy="${y}" r="6.5" fill="#fff" stroke="#0d2233" stroke-width="1.2"/><text x="${x}" y="${y + 3.3}" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="700" font-size="9" fill="#0d2233">${n}</text>`; });
  return `<svg class="mprev" viewBox="-8 -12 120 100">${s}</svg>`;
};

BG.feldzug = {
  turnBanner: true,
  mount(stage) {
    stage.innerHTML = `<div class="fz">
      <div class="fz-mapbox"><svg class="fz-map" id="fzMap" preserveAspectRatio="xMidYMin meet"></svg><div class="fz-flash" id="fzFlash"></div><div class="fz-hud" id="fzHud"></div>
        <div class="zoomctl fz-zoom"><button class="icon-btn" data-zoom="in" title="Hineinzoomen">${icon('ui-plus')}</button><button class="icon-btn" data-zoom="out" title="Herauszoomen">${icon('ui-minus')}</button><button class="icon-btn" data-zoom="fit" title="Ganze Karte">${icon('ui-fit')}</button></div></div>
      <div class="fz-side" id="fzSide"><div class="fz-panel" id="fzPanel"></div></div>
    </div>`;
    this.reset();
    $('#fzMap').addEventListener('click', e => this.clickMap(e));
    this.bindZoom();
    $('#fzSide').addEventListener('click', e => this.clickPanel(e));
    $('#fzSide').addEventListener('toggle', e => { if (e.target.matches && e.target.matches('.fz-rules-d')) this.rulesOpen = e.target.open; }, true);
    $('#fzHud').addEventListener('click', e => this.clickPanel(e));
  },
  reset() { this.built = null; this.sel = null; this.target = null; this.pick = []; this.amt = 1; this.fortN = 1; this.mvN = null; this.dice = 3; this.arm = null; this.own = null; this.prevArm = null; this.prevOwn = null; this.hold = null; this.bId = 0; },
  my(g) { return g && g.me >= 0 && g.me === g.cur && g.phase !== 'ended' && !g.players[g.me].out; },
  step(g) { return g.phase === 'setup' ? 'setup' : g.phase === 'ended' ? 'ended' : g.step; },
  /* ---------- Karte zeichnen ---------- */
  build(g) {
    const B = g.board, svg = $('#fzMap');
    const cellT = {};
    B.terr.forEach(t => t.cells.forEach(c => { cellT[c[0] + ',' + c[1]] = t.id; }));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    B.terr.forEach(t => t.cells.forEach(c => { const [x, y] = fzXY(c); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }));
    const pad = 18;
    // unten Platz für die Steuerleiste lassen, damit in der Gesamtansicht kein Land darunter liegt
    const hudPad = (y1 - y0) * 0.6;
    this.home = { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad + hudPad };
    this.vb = { ...this.home };
    this.setVB();
    let halo = '', land = '', bordT = '', bordR = '', coast = '', sea = '', badges = '';
    B.terr.forEach(t => {
      const reg = B.regions[t.region];
      halo += t.cells.map(c => `<polygon points="${fzPts(fzCorners(c, 1.18))}" fill="${reg.color}"/>`).join('');
      land += `<g class="fz-t" data-t="${t.id}"><title>${esc(t.name)} (${esc(reg.name)})</title>${t.cells.map(c => `<polygon points="${fzPts(fzCorners(c, 1.02))}"/>`).join('')}</g>`;
      t.cells.forEach(c => {
        const cs = fzCorners(c), [x, y] = fzXY(c);
        for (let k = 0; k < 6; k++) {
          const a = cs[k], b = cs[(k + 1) % 6];
          const nx = a[0] + b[0] - x, ny = a[1] + b[1] - y;
          const nr = Math.round(ny / (1.5 * FZ_S)), nc = Math.round(nx / (FZ_R3 * FZ_S) - (nr & 1) / 2);
          const o = cellT[nc + ',' + nr];
          const seg = `M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}`;
          if (o === undefined) coast += seg;
          else if (o > t.id) { if (B.terr[o].region !== t.region) bordR += seg; else bordT += seg; }
        }
      });
      const [bx, by] = fzXY(t.center);
      badges += `<g class="fz-b" data-t="${t.id}" transform="translate(${bx.toFixed(1)} ${by.toFixed(1)})"><circle r="8.6"/><text y="3.9">1</text></g>`;
    });
    B.sea.forEach(([a, b]) => {
      const [ax, ay] = fzXY(B.terr[a].center), [bx, by] = fzXY(B.terr[b].center);
      sea += `<path d="M${ax.toFixed(1)} ${ay.toFixed(1)}L${bx.toFixed(1)} ${by.toFixed(1)}"/>`;
    });
    // Regionsnamen ins Meer neben die Region
    let labels = '';
    B.regions.forEach(r => {
      const [lx, ly] = [FZ_R3 * FZ_S * r.lab[0], 1.5 * FZ_S * r.lab[1]];
      labels += `<text class="fz-rl" x="${lx.toFixed(0)}" y="${(ly + 3).toFixed(0)}">${esc(r.name)} +${r.bonus}</text>`;
    });
    svg.innerHTML = `<g id="fzWorld"><g class="fz-sea">${sea}</g><g class="fz-halo">${halo}</g><g id="fzLand">${land}</g>
      <path class="fz-bt" d="${bordT}"/><path class="fz-br" d="${bordR}"/><path class="fz-coast" d="${coast}"/>
      <g id="fzArrows"></g><g id="fzBadges">${badges}</g><g class="fz-labels">${labels}</g><g id="fzFx"></g></g>`;
    this.built = g.id;
    this.arm = null; this.own = null; this.prevArm = null; this.prevOwn = null; this.hold = null;
  },
  /* ---------- Zoomen & Verschieben ---------- */
  setVB() { const v = this.vb, svg = $('#fzMap'); if (v && svg) svg.setAttribute('viewBox', `${v.x.toFixed(1)} ${v.y.toFixed(1)} ${v.w.toFixed(1)} ${v.h.toFixed(1)}`); },
  // Mitte der Ansicht bleibt über der Karte
  clampVB() {
    const v = this.vb, H = this.home;
    const cx = Math.min(H.x + H.w, Math.max(H.x, v.x + v.w / 2)), cy = Math.min(H.y + H.h, Math.max(H.y, v.y + v.h / 2));
    v.x = cx - v.w / 2; v.y = cy - v.h / 2;
  },
  svgPoint(cx, cy) {
    const m = $('#fzMap').getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(cx, cy).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  },
  zoomAt(cx, cy, k) {
    if (!this.vb) return;
    const v = this.vb, p = this.svgPoint(cx, cy);
    const w = Math.max(this.home.w * 0.25, Math.min(this.home.w * 1.15, v.w * k)), s = w / v.w;
    v.x = p.x - (p.x - v.x) * s; v.y = p.y - (p.y - v.y) * s; v.w = w; v.h *= s;
    this.clampVB(); this.setVB();
  },
  bindZoom() {
    const svg = $('#fzMap'), pts = new Map();
    let drag = null, pinch = null;
    svg.addEventListener('wheel', e => { e.preventDefault(); this.zoomAt(e.clientX, e.clientY, e.deltaY > 0 ? 1.12 : 1 / 1.12); }, { passive: false });
    svg.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        // zwei Finger: Zoomen
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
        drag = null; this.dragged = true;
      } else if (pts.size === 1 && this.vb) {
        drag = { x: e.clientX, y: e.clientY, vx: this.vb.x, vy: this.vb.y, k: svg.getScreenCTM().a, moved: false };
      }
    });
    svg.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size >= 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        this.zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, pinch.d / d);
        pinch.d = d;
        return;
      }
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 6) { drag.moved = true; this.dragged = true; svg.classList.add('panning'); try { svg.setPointerCapture(e.pointerId); } catch {} }
      if (drag.moved) { this.vb.x = drag.vx - dx / drag.k; this.vb.y = drag.vy - dy / drag.k; this.clampVB(); this.setVB(); }
    });
    const end = e => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (!pts.size) {
        if (this.dragged) setTimeout(() => { this.dragged = false; }, 0);
        drag = null; svg.classList.remove('panning');
      }
    };
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);
    $('.fz-zoom').addEventListener('click', e => {
      const b = e.target.closest('[data-zoom]'); if (!b || !this.vb) return;
      SFX.play('click');
      const r = svg.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (b.dataset.zoom === 'in') this.zoomAt(cx, cy, 1 / 1.3);
      else if (b.dataset.zoom === 'out') this.zoomAt(cx, cy, 1.3);
      else { this.vb = { ...this.home }; this.setVB(); }
    });
  },
  /* ---------- Auswahl ---------- */
  ownConnected(g, from) {
    const seen = new Set([from]), st = [from];
    while (st.length) { const x = st.pop(); for (const y of g.board.terr[x].adj) if (!seen.has(y) && g.owner[y] === g.me) { seen.add(y); st.push(y); } }
    seen.delete(from);
    return seen;
  },
  marks(g) {
    const can = new Set(), tgt = new Set(), my = this.my(g), st = this.step(g), T = g.board.terr;
    if (!my) return { can, tgt };
    if (st === 'setup' || (st === 'reinforce' && g.hand.length < 5 && g.reserve > 0)) g.owner.forEach((o, t) => { if (o === g.me) can.add(t); });
    if (st === 'attack') {
      g.owner.forEach((o, t) => { if (o === g.me && g.armies[t] >= 2 && T[t].adj.some(a => g.owner[a] !== g.me)) can.add(t); });
      if (this.sel != null) T[this.sel].adj.forEach(a => { if (g.owner[a] !== g.me) tgt.add(a); });
    }
    if (st === 'fortify') {
      g.owner.forEach((o, t) => { if (o === g.me && g.armies[t] >= 2 && this.ownConnected(g, t).size) can.add(t); });
      if (this.sel != null) this.ownConnected(g, this.sel).forEach(t => tgt.add(t));
    }
    if (st === 'move' && g.moveInfo) { can.add(g.moveInfo.from); tgt.add(g.moveInfo.to); }
    return { can, tgt };
  },
  validate(g) {
    const st = this.step(g), my = this.my(g);
    if (!my || !['attack', 'fortify'].includes(st)) { this.sel = null; this.target = null; }
    if (this.sel != null && (g.owner[this.sel] !== g.me || g.armies[this.sel] < 2)) { this.sel = null; this.target = null; }
    if (this.target != null) {
      const okT = st === 'attack' ? g.owner[this.target] !== g.me && g.board.terr[this.sel].adj.includes(this.target)
        : st === 'fortify' ? g.owner[this.target] === g.me && this.ownConnected(g, this.sel).has(this.target) : false;
      if (!okT) this.target = null;
    }
    if (st !== 'move') this.mvN = null;
    if (!(st === 'reinforce' && my)) this.pick = this.pick.filter(k => k < g.hand.length);
    this.pick = this.pick.filter(k => k < g.hand.length);
  },
  update(g) {
    if (this.built !== g.id) this.build(g);
    this.validate(g);
    const { can, tgt } = this.marks(g), my = this.my(g);
    $('#fzMap').classList.toggle('mine', my);
    const H = this.hold || {};
    const ownerOf = t => H[t] ? H[t].o : g.owner[t], armyOf = t => H[t] ? H[t].n : g.armies[t];
    $('#fzLand').querySelectorAll('.fz-t').forEach(el => {
      const t = +el.dataset.t, o = ownerOf(t);
      el.style.fill = o >= 0 ? g.players[o].color : '#888';
      el.classList.toggle('can', can.has(t));
      el.classList.toggle('tgt', tgt.has(t));
      el.classList.toggle('sel', t === this.sel || (g.moveInfo && my && t === g.moveInfo.from));
      el.classList.toggle('hit', t === this.target);
      el.classList.toggle('dim', my && (can.size + tgt.size) > 0 && !can.has(t) && !tgt.has(t) && t !== this.sel);
    });
    const prev = this.shown;
    $('#fzBadges').querySelectorAll('.fz-b').forEach(el => {
      const t = +el.dataset.t, o = ownerOf(t), n = armyOf(t);
      el.querySelector('circle').style.fill = o >= 0 ? g.players[o].color : '#888';
      el.querySelector('text').textContent = n;
      el.classList.toggle('dark', o >= 0 && ['#ffc43d', '#2fbf71', '#ff9d5c'].includes(g.players[o].color));
      if (prev && prev[t] !== n) { el.classList.remove('bump'); void el.getBBox(); el.classList.add('bump'); }
    });
    this.shown = g.armies.map((_, t) => armyOf(t));
    // vorherigen Stand merken (für die Kampfszene, die erst nach dem Zeichnen startet)
    if (!this.arm || this.arm.join() !== g.armies.join() || (this.own && this.own.join() !== g.owner.join())) {
      this.prevArm = this.arm; this.prevOwn = this.own;
      this.arm = g.armies.slice(); this.own = g.owner.slice();
    }
    this.arrows(g);
    this.panel(g);
    // Hinweis oben sofort an die Auswahl anpassen (nicht erst beim nächsten Server-Update)
    const hint = $('#hint');
    if (hint && my) { const t = this.hint(g); hint.textContent = t; hint.classList.toggle('show', !!t); }
  },
  arrows(g) {
    const T = g.board.terr;
    const arrow = (a, b, cls) => {
      const [ax, ay] = fzXY(T[a].center), [bx, by] = fzXY(T[b].center);
      const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
      const sx = ax + ux * 8, sy = ay + uy * 8, ex = bx - ux * 9, ey = by - uy * 9;
      return `<g class="fz-arrow ${cls}"><path d="M${sx.toFixed(1)} ${sy.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}"/><path class="head" d="M${(ex + ux * 5).toFixed(1)} ${(ey + uy * 5).toFixed(1)}L${(ex - uy * 4).toFixed(1)} ${(ey + ux * 4).toFixed(1)}L${(ex + uy * 4).toFixed(1)} ${(ey - ux * 4).toFixed(1)}Z"/></g>`;
    };
    let h = '';
    if (this.sel != null && this.target != null) h += arrow(this.sel, this.target, this.step(g) === 'fortify' ? 'fort' : 'att');
    else if (g.moveInfo) h += arrow(g.moveInfo.from, g.moveInfo.to, 'fort');
    else if (g.lastFight && !this.hold && now() - g.lastFight.ts < 2500) h += arrow(g.lastFight.from, g.lastFight.to, 'att old');
    const el = $('#fzArrows');
    if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; }
    clearTimeout(this.arT);
    if (g.lastFight && now() - g.lastFight.ts < 2500) this.arT = setTimeout(() => { const gg = G(); if (gg && gg.id === g.id && $('#fzArrows')) this.arrows(gg); }, 2600 - (now() - g.lastFight.ts));
  },
  /* ---------- Steuerleiste auf der Karte ---------- */
  hud(g) {
    const el = $('#fzHud'); if (!el) return;
    const my = this.my(g), st = this.step(g), T = g.board.terr, me = g.me >= 0 ? g.players[g.me] : null;
    const tn = t => `<b>${esc(T[t].name)}</b> <i class="fz-n">${g.armies[t]}</i>`;
    const amt = max => `<div class="fz-hrow"><span class="fz-lbl">Pro Tipp</span>${[[1, '1'], [3, '3'], ['all', 'Alle']].map(([v, l]) => `<button class="btn sm ${this.amt === v ? 'primary' : 'ghost'}" data-amt="${v}" ${v !== 'all' && v > max ? 'disabled' : ''}>${l}</button>`).join('')}</div>`;
    const steps = ['reinforce', 'attack', 'fortify'], cur = st === 'move' ? 'attack' : st;
    const phase = st === 'setup' ? '' : `<div class="fz-phases">${[['reinforce', 'Verstärken'], ['attack', 'Angreifen'], ['fortify', 'Verlegen']].map(([k, l], i) => `<span class="${k === cur ? 'on' : steps.indexOf(k) < steps.indexOf(cur) ? 'done' : ''}"><b>${i + 1}</b>${l}</span>`).join('<i>›</i>')}</div>`;
    let h = '';
    if (st === 'ended') h = '';
    else if (!my) {
      const c = g.players[g.cur];
      const what = { setup: 'verteilt Truppen', reinforce: 'verstärkt', attack: 'greift an', move: 'rückt nach', fortify: 'verlegt Truppen' }[st] || 'ist dran';
      h = `<div class="fz-hud-in wait"><span class="fz-dot" style="background:${c.color}"></span><span><b style="color:${c.color}">${esc(c.name)}</b> ${what}…</span>${me && me.out ? '<span class="fz-out">Du bist ausgeschieden</span>' : ''}</div>`;
    } else if (st === 'setup') {
      h = `<div class="fz-hud-in"><div class="fz-htitle">Aufstellung <span>noch <b class="fz-big">${me.left}</b> Truppen</span></div><p class="fz-htip">Tippe deine leuchtenden Länder an.</p>${amt(me.left)}</div>`;
    } else if (st === 'reinforce') {
      // Kartentausch geht nur jetzt (Anfang des Zugs) – deshalb direkt hier anbieten
      const best = fzBestSet(g), must = g.hand.length >= 5;
      const tradeBtn = best ? `<button class="btn sm primary fz-tradebtn" data-autotrade="1">${best.syms.map(s => fzSymSvg(s, 18)).join('')} Karten tauschen: +${best.val} Truppen</button>` : '';
      let cards = '';
      if (must) cards = `<p class="fz-warn">Du hast ${g.hand.length} Karten – du musst jetzt ein Set tauschen.</p><div class="fz-hrow">${tradeBtn}<button class="btn sm ghost" data-goto="cards">Selbst auswählen</button></div>`;
      else if (best) cards = `<div class="fz-hrow fz-tradehint">${tradeBtn}<span class="fz-ok">oder Länder antippen</span></div>`;
      else if (g.hand.length >= 3) cards = `<p class="fz-htip fz-muted2">Deine ${g.hand.length} Karten ergeben noch kein Set (3 gleiche oder 3 verschiedene).</p>`;
      h = `<div class="fz-hud-in">${phase}<div class="fz-htitle">Verstärken <span>noch <b class="fz-big">${g.reserve}</b> Truppen</span></div>
        ${cards}${must ? '' : `${best ? '' : '<p class="fz-htip">Tippe deine leuchtenden Länder an.</p>'}${amt(g.reserve)}`}</div>`;
    } else if (st === 'attack') {
      let body;
      if (this.sel == null) body = `<p class="fz-htip">Tippe dein Land (mind. 2 Truppen), dann ein Nachbarland.</p>`;
      else if (this.target == null) body = `<p class="fz-htip">Von ${tn(this.sel)} – jetzt ein Ziel antippen.</p>`;
      else {
        const maxD = Math.min(3, g.armies[this.sel] - 1);
        if (this.dice > maxD) this.dice = maxD;
        body = `<p class="fz-htip">${tn(this.sel)} → ${tn(this.target)}</p>
          <div class="fz-hrow"><span class="fz-lbl">Würfel</span>${[1, 2, 3].map(n => `<button class="btn sm ${this.dice === n ? 'primary' : 'ghost'}" data-dice="${n}" ${n > maxD ? 'disabled' : ''}>${n}</button>`).join('')}
          <button class="btn sm primary" data-attack="1">Angreifen</button><button class="btn sm ghost" data-blitz="1" title="Würfelt so lange, bis erobert oder nur noch 1 Truppe übrig ist">Blitz</button></div>`;
      }
      h = `<div class="fz-hud-in">${phase}<div class="fz-htitle">Angreifen <button class="btn sm ghost" data-endattack="1">Angriff beenden</button></div>${body}</div>`;
    } else if (st === 'move') {
      const m = g.moveInfo;
      if (this.mvN == null || this.mvN < m.min || this.mvN > m.max) this.mvN = m.max;
      h = `<div class="fz-hud-in">${phase}<div class="fz-htitle">Erobert! <span>${esc(T[m.to].name)}</span></div><p class="fz-htip">Wie viele Truppen rücken von ${tn(m.from)} nach?</p>
        <div class="fz-hrow"><button class="btn sm ghost" data-mvset="${m.min}">Min</button><button class="btn sm ghost" data-mv="-1" ${this.mvN <= m.min ? 'disabled' : ''}>−</button><b class="fz-num">${this.mvN}</b><button class="btn sm ghost" data-mv="1" ${this.mvN >= m.max ? 'disabled' : ''}>+</button><button class="btn sm ghost" data-mvset="${m.max}">Alle</button><button class="btn sm primary" data-move="1">Nachrücken</button></div></div>`;
    } else if (st === 'fortify') {
      let body;
      if (this.sel == null) body = `<p class="fz-htip">Einmal Truppen zwischen verbundenen eigenen Ländern verlegen: Startland antippen. Oder Zug beenden.</p>`;
      else if (this.target == null) body = `<p class="fz-htip">Von ${tn(this.sel)} – jetzt das Ziel antippen.</p>`;
      else {
        const max = g.armies[this.sel] - 1;
        this.fortN = Math.min(Math.max(1, this.fortN), max);
        body = `<p class="fz-htip">${tn(this.sel)} → ${tn(this.target)}</p>
          <div class="fz-hrow"><button class="btn sm ghost" data-fn="-1" ${this.fortN <= 1 ? 'disabled' : ''}>−</button><b class="fz-num">${this.fortN}</b><button class="btn sm ghost" data-fn="1" ${this.fortN >= max ? 'disabled' : ''}>+</button><button class="btn sm ghost" data-fset="${max}">Alle</button><button class="btn sm primary" data-fort="1">Verlegen</button></div>`;
      }
      h = `<div class="fz-hud-in">${phase}<div class="fz-htitle">Verlegen <button class="btn sm ghost" data-endturn="1">Zug beenden</button></div>${body}</div>`;
    }
    if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; }
  },
  /* ---------- Bedienfeld ---------- */
  panel(g) {
    const my = this.my(g), st = this.step(g), T = g.board.terr, me = g.me >= 0 ? g.players[g.me] : null;
    let h = '';
    this.hud(g);
    if (st === 'ended') {
      const w = g.winner && g.players[g.winner.p];
      h += `<div class="fz-box"><h3>Spielende</h3><p>${w ? `<b style="color:${w.color}">${esc(w.name)}</b> hat den Feldzug gewonnen.` : ''}</p></div>`;
    }
    // Karten (die Würfel des letzten Kampfs stehen nur noch oben in der Karte)
    if (me && !me.out && (g.hand.length || st !== 'setup')) {
      const canTrade = my && st === 'reinforce';
      const syms = this.pick.map(k => g.hand[k] && g.hand[k].s);
      const ok = this.pick.length === 3 && fzSetOk(syms);
      const best = fzBestSet(g), inSet = new Set(canTrade && best && !this.pick.length ? best.idx : []);
      // Status: kann ich gerade tauschen?
      const status = canTrade
        ? (best ? `<span class="fz-badge ok">Jetzt tauschbar: +${best.val} Truppen</span>` : g.hand.length ? `<span class="fz-badge">Noch kein Set</span>` : '')
        : best ? `<span class="fz-badge wait">Set bereit – tauschen am Anfang deines nächsten Zugs</span>` : '';
      h += `<div class="fz-box cards"><h3>Deine Karten <small>${g.hand.length}/5</small></h3>${status}
        ${g.hand.length ? `<div class="fz-hand">${g.hand.map((c, k) => `<button class="fz-card ${this.pick.includes(k) ? 'on' : ''} ${inSet.has(k) ? 'set' : ''}" data-card="${k}" ${canTrade ? '' : 'disabled'}>${fzSymSvg(c.s, 30)}<span>${FZ_SYM[c.s]}</span><small>${c.t >= 0 ? esc(T[c.t].name) : 'passt immer'}</small></button>`).join('')}</div>` : ''}
        ${canTrade && g.hand.length >= 3 ? `<button class="btn sm ${ok ? 'primary' : 'ghost'}" data-trade="1" ${ok ? '' : 'disabled'}>${ok ? `Diese 3 tauschen: +${fzSetValue(g, syms)} Truppen` : 'Oder selbst 3 Karten antippen'}</button>` : ''}
        <details class="fz-rules-d" ${this.rulesOpen ? 'open' : ''}><summary>Wann kann ich tauschen?</summary><ul class="fz-rules">
          <li><b>Karte bekommen:</b> am Ende deines Zugs, wenn du in dem Zug mindestens ein Land erobert hast.</li>
          <li><b>Tauschen:</b> nur am Anfang deines Zugs beim Verstärken. Ab 5 Karten musst du tauschen.</li>
          <li><b>Gültiges Set:</b> 3 gleiche oder 3 verschiedene. Der Joker passt immer.</li>
          <li><b>Bonus:</b> +2 Truppen auf ein Land, das auf einer getauschten Karte steht und dir gehört.</li>
        </ul></details>
        <p class="fz-muted">${g.cardMode === 'fest' ? 'Werte: 3 Schwerter 4 · 3 Reiter 6 · 3 Kanonen 8 · je eins 10' : `Nächster Tausch: +${g.nextTrade} Truppen (steigt mit jedem Tausch)`}</p></div>`;
    }
    // Regionen
    h += `<div class="fz-box regions"><h3>Regionen <small>Ziel: ${g.goalN === g.N ? 'alle Länder' : g.goalN + ' Länder'}</small></h3><div class="fz-regs">${g.board.regions.map(r => {
      const o = g.owner[r.terr[0]], all = r.terr.every(t => g.owner[t] === o);
      return `<div class="fz-reg"><i style="background:${r.color}"></i><span>${esc(r.name)}</span><small>${r.terr.length} Länder</small><b>+${r.bonus}</b>${all ? `<em style="background:${g.players[o].color}" title="${esc(g.players[o].name)}"></em>` : '<em class="none"></em>'}</div>`;
    }).join('')}</div></div>`;
    const el = $('#fzPanel');
    if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; }
  },
  /* ---------- Bedienung ---------- */
  clickMap(e) {
    if (this.dragged) return;
    const g = G(); if (!this.my(g)) return;
    const el = e.target.closest('[data-t]');
    const st = this.step(g);
    if (!el) { if (this.sel != null) { this.sel = null; this.target = null; this.update(g); } return; }
    const t = +el.dataset.t, mine = g.owner[t] === g.me;
    if (st === 'setup' || st === 'reinforce') {
      if (!mine) return toast('Das ist nicht dein Land', 'err');
      if (st === 'reinforce' && g.hand.length >= 5) return toast('Erst Karten tauschen', 'err');
      const left = st === 'setup' ? g.players[g.me].left : g.reserve;
      if (!left) return;
      SFX.play('click');
      doAct('place', { land: t, n: this.amt === 'all' ? left : Math.min(this.amt, left) });
      return;
    }
    if (st === 'attack') {
      if (mine) {
        if (g.armies[t] < 2) return toast('Mindestens 2 Truppen zum Angreifen', 'err');
        if (!g.board.terr[t].adj.some(a => g.owner[a] !== g.me)) return toast('Kein Gegner in der Nähe', 'err');
        this.sel = this.sel === t ? null : t; this.target = null;
      } else if (this.sel != null && g.board.terr[this.sel].adj.includes(t)) {
        if (this.target === t) { SFX.play('click'); doAct('attack', { from: this.sel, to: t, dice: this.dice }); return; }
        this.target = t;
      } else return;
      SFX.play('click'); this.update(g); return;
    }
    if (st === 'fortify') {
      if (!mine) return;
      if (this.sel != null && t !== this.sel && this.ownConnected(g, this.sel).has(t)) { this.target = t; this.fortN = g.armies[this.sel] - 1; }
      else if (g.armies[t] >= 2) { this.sel = this.sel === t ? null : t; this.target = null; }
      else return;
      SFX.play('click'); this.update(g);
    }
  },
  clickPanel(e) {
    const g = G(); if (!g) return;
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const d = b.dataset;
    SFX.play('click');
    if (d.goto === 'cards') { const c = document.querySelector('.fz-box.cards'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (d.amt) { this.amt = d.amt === 'all' ? 'all' : +d.amt; return this.update(g); }
    if (d.dice) { this.dice = +d.dice; return this.update(g); }
    if (d.attack && this.sel != null && this.target != null) return doAct('attack', { from: this.sel, to: this.target, dice: this.dice });
    if (d.blitz && this.sel != null && this.target != null) return doAct('attack', { from: this.sel, to: this.target, blitz: true });
    if (d.endattack) { this.sel = null; this.target = null; return doAct('endAttack'); }
    if (d.mv) { this.mvN += +d.mv; return this.update(g); }
    if (d.mvset) { this.mvN = +d.mvset; return this.update(g); }
    if (d.move) return doAct('move', { n: this.mvN });
    if (d.fn) { this.fortN += +d.fn; return this.update(g); }
    if (d.fset) { this.fortN = +d.fset; return this.update(g); }
    if (d.fort && this.sel != null && this.target != null) { const a = { from: this.sel, to: this.target, n: this.fortN }; this.sel = null; this.target = null; return doAct('fortify', a); }
    if (d.endturn) { this.sel = null; this.target = null; return doAct('endTurn'); }
    if (d.card) {
      const k = +d.card, i = this.pick.indexOf(k);
      if (i >= 0) this.pick.splice(i, 1); else { this.pick.push(k); if (this.pick.length > 3) this.pick.shift(); }
      return this.update(g);
    }
    if (d.autotrade) { const b = fzBestSet(g); if (b) { this.pick = []; return doAct('trade', { cards: b.idx }); } return; }
    if (d.trade && this.pick.length === 3) { const cards = this.pick.slice(); this.pick = []; return doAct('trade', { cards }); }
  },
  /* ---------- Kampfszene (Schwerter, Schützen, Kanonen) ---------- */
  stopBattle() {
    this.bId = (this.bId || 0) + 1; this.bLive = false; this.hold = null;
    const fx = $('#fzFx'); if (fx) fx.innerHTML = '';
  },
  battle(f, g) {
    const fxL = $('#fzFx'), world = $('#fzWorld');
    if (!fxL || !world || matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    const T = g.board.terr;
    if (!T[f.from] || !T[f.to] || !g.players[f.p] || !g.players[f.def]) return false;
    this.stopBattle();
    const id = this.bId, gid = g.id;
    const alive = () => this.bId === id && G() && G().id === gid && !!$('#fzFx');
    const chk = () => { if (!alive()) throw 'stop'; };
    const k = f.fast ? 0.55 : 1, U = 0.9, INK = '#0a1b2b';
    const sleep = ms => new Promise(r => setTimeout(r, ms * k)).then(chk);
    const anim = (e, kf, ms, o = {}) => e.animate(kf, { duration: ms * k, easing: 'ease-in-out', fill: 'forwards', ...o }).finished.catch(() => {});
    const tr = (x, y, extra = '') => `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) ${extra}`;
    const rnd = (a, b) => a + Math.random() * (b - a);
    const el = (tag, attrs, parent) => { const e = document.createElementNS(SVGNS, tag); for (const [a, v] of Object.entries(attrs)) e.setAttribute(a, v); parent.appendChild(e); return e; };
    const layer = el('g', {}, fxL), units = el('g', {}, layer), top = el('g', {}, layer);
    const A = fzXY(T[f.from].center), D = fzXY(T[f.to].center);
    const dx = D[0] - A[0], dy = D[1] - A[1], len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, px = -uy, py = ux;
    const at = (p, a, b) => [p[0] + ux * a + px * b, p[1] + uy * a + py * b];
    const mid = [(A[0] + D[0]) / 2, (A[1] + D[1]) / 2];
    const faceA = dx < 0, faceD = !faceA; // Figuren schauen zum Gegner
    const colA = g.players[f.p].color, colD = g.players[f.def].color;
    const pick = t => { const c = T[t].cells[Math.floor(Math.random() * T[t].cells.length)]; const [x, y] = fzXY(c); return [x + rnd(-3, 3), y + rnd(-3, 3)]; };
    // Stand vor dem Kampf festhalten
    const preFrom = this.prevArm && this.prevOwn && this.prevOwn[f.from] === f.p ? this.prevArm[f.from] : g.armies[f.from] + f.lossA + (f.won && g.owner[f.to] === f.p ? g.armies[f.to] : 0);
    const preTo = f.won ? f.lossD : g.armies[f.to] + f.lossD;
    this.hold = { [f.from]: { o: f.p, n: preFrom }, [f.to]: { o: f.def, n: preTo } };
    this.bLive = true;
    this.update(g);
    /* --- Effekte --- */
    const smoke = (x, y, n = 4, size = 5) => { for (let i = 0; i < n; i++) { const c = el('circle', { r: size, fill: i % 2 ? '#c9d2da' : '#9aa6b2', opacity: .8 }, top); anim(c, [{ transform: tr(x, y, 'scale(.3)'), opacity: .85 }, { transform: tr(x + rnd(-10, 10), y + rnd(-11, -3), 'scale(1.4)'), opacity: 0 }], rnd(700, 1100), { easing: 'ease-out' }).then(() => c.remove()); } };
    const sparks = (x, y, n = 8) => { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, L = rnd(7, 15); const s = el('line', { x1: 0, y1: 0, x2: (Math.cos(a) * 3).toFixed(1), y2: (Math.sin(a) * 3).toFixed(1), stroke: i % 3 ? '#ffd43b' : '#fff', 'stroke-width': 1.2, 'stroke-linecap': 'round' }, top); anim(s, [{ transform: tr(x, y), opacity: 1 }, { transform: tr(x + Math.cos(a) * L, y + Math.sin(a) * L), opacity: 0 }], rnd(280, 450), { easing: 'ease-out' }).then(() => s.remove()); } };
    const boom = (x, y, big = 1) => {
      const f1 = el('circle', { r: 8 * big, fill: '#ffb03b' }, top), core = el('circle', { r: 4 * big, fill: '#fff3c4' }, top);
      anim(f1, [{ transform: tr(x, y, 'scale(.2)'), opacity: 1 }, { transform: tr(x, y, 'scale(1.3)'), opacity: 0 }], 420, { easing: 'ease-out' }).then(() => f1.remove());
      anim(core, [{ transform: tr(x, y, 'scale(.2)'), opacity: 1 }, { transform: tr(x, y, 'scale(1)'), opacity: 0 }], 260, { easing: 'ease-out' }).then(() => core.remove());
      sparks(x, y, 6); smoke(x, y, 3, 4 * big);
    };
    const shake = (p = 2.4, ms = 320) => { const kf = []; for (let i = 0; i < 7; i++) kf.push({ transform: `translate(${rnd(-p, p).toFixed(1)}px, ${rnd(-p, p).toFixed(1)}px)` }); kf.push({ transform: 'translate(0,0)' }); anim(world, kf, ms, { fill: 'none', easing: 'linear' }); };
    const minus = (t, n) => {
      const [x, y] = fzXY(T[t].center), m = el('text', { 'text-anchor': 'middle', fill: '#ff8a8a', 'font-family': 'Fredoka, sans-serif', 'font-weight': 700, 'font-size': 11, 'paint-order': 'stroke', stroke: INK, 'stroke-width': 3 }, top);
      m.textContent = '−' + n;
      anim(m, [{ transform: tr(x + 11, y - 6), opacity: 1 }, { transform: tr(x + 11, y - 24), opacity: 0 }], 1100, { easing: 'ease-out' }).then(() => m.remove());
    };
    const setHold = (t, n) => { if (this.hold && this.hold[t]) { this.hold[t].n = n; this.update(G()); } };
    /* --- Figuren --- */
    const soldier = (color, flip, weapon) => {
      const gg = el('g', {}, units), sc = el('g', { transform: `scale(${(flip ? -1.75 : 1.75) * U} ${1.75 * U})` }, gg), b = el('g', {}, sc);
      el('ellipse', { cx: 0, cy: 7.5, rx: 4, ry: 1.4, fill: 'rgba(0,0,0,.3)' }, b);
      el('path', { d: 'M-1.6 3 L-2.4 7.5 M1.6 3 L2.4 7.5', stroke: INK, 'stroke-width': 1.5, 'stroke-linecap': 'round' }, b);
      el('path', { d: 'M-3.6 -2.5 Q0 -4.5 3.6 -2.5 L3 3.6 L-3 3.6 Z', fill: color, stroke: INK, 'stroke-width': .9 }, b);
      el('circle', { cy: -6, r: 2.7, fill: '#ffe0c2', stroke: INK, 'stroke-width': .8 }, b);
      el('path', { d: 'M-3 -6.6 Q0 -10.5 3 -6.6 Z', fill: color, stroke: INK, 'stroke-width': .8 }, b);
      const w = el('g', {}, el('g', { transform: 'translate(3.4 0.6)' }, b));
      if (weapon === 'sword') {
        el('path', { d: 'M0 0 L7 -9', stroke: '#eef2f6', 'stroke-width': 1.6, 'stroke-linecap': 'round' }, w);
        el('path', { d: 'M-1.4 -1.6 L1.6 1.2', stroke: '#c9a24a', 'stroke-width': 1.3, 'stroke-linecap': 'round' }, w);
      } else {
        el('path', { d: 'M-2 0.6 L11 -0.4', stroke: '#6b4426', 'stroke-width': 1.6, 'stroke-linecap': 'round' }, w);
        el('path', { d: 'M5 -0.1 L11.6 -0.6', stroke: '#3a3f4a', 'stroke-width': 1, 'stroke-linecap': 'round' }, w);
      }
      return { g: gg, b, w, flip };
    };
    const cannon = (color, flip) => {
      const gg = el('g', {}, units), sc = el('g', { transform: `scale(${(flip ? -1.6 : 1.6) * U} ${1.6 * U})` }, gg), b = el('g', {}, sc);
      el('ellipse', { cx: 0, cy: 6, rx: 9, ry: 1.8, fill: 'rgba(0,0,0,.3)' }, b);
      el('path', { d: 'M-8 4 L2 1 L4 4 Z', fill: '#7a5134', stroke: INK, 'stroke-width': .8 }, b);
      el('rect', { x: -5, y: -4.2, width: 15, height: 5, rx: 2.2, transform: 'rotate(-14)', fill: '#3a3f4a', stroke: INK, 'stroke-width': .9 }, b);
      el('circle', { cx: -1, cy: 3, r: 3.6, fill: '#8a5a36', stroke: INK, 'stroke-width': .9 }, b);
      el('circle', { cx: -1, cy: 3, r: 1, fill: INK }, b);
      el('path', { d: 'M-7 -1 l3 -1.6', stroke: color, 'stroke-width': 2.4, 'stroke-linecap': 'round' }, b);
      return { g: gg, b, flip };
    };
    const place = (u, p, delay = 0) => { u.g.style.transform = tr(...p); anim(u.g, [{ transform: tr(p[0], p[1] + 8), opacity: 0 }, { transform: tr(...p), opacity: 1 }], 300, { fill: 'none', delay: delay * k, easing: 'cubic-bezier(.2,1.4,.5,1)' }); };
    const fade = u => anim(u.g, [{ opacity: 1 }, { opacity: 0 }], 280).then(() => u.g.remove());
    const march = async (u, from, to, ms) => {
      const bob = anim(u.b, [{ transform: 'translateY(0)' }, { transform: 'translateY(-2px)' }, { transform: 'translateY(0)' }], 220, { iterations: Math.ceil(ms / 220), fill: 'none' });
      const t0 = performance.now(), dur = ms * k;
      const dust = setInterval(() => { if (!alive()) return clearInterval(dust); const t = Math.min(1, (performance.now() - t0) / dur), e = t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; smoke(from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e + 5, 1, 1.8); }, 150 * k);
      await anim(u.g, [{ transform: tr(...from) }, { transform: tr(...to) }], ms); clearInterval(dust); await bob;
    };
    const fall = u => anim(u.b, [{ transform: 'rotate(0deg)', opacity: 1 }, { transform: 'rotate(-90deg) translateY(2px)', opacity: 1, offset: .5 }, { transform: 'rotate(-90deg) translateY(2px)', opacity: 0 }], 800, { easing: 'ease-in' });
    const shot = async (from, to, color) => {
      const ball = el('circle', { r: 2.3, fill: '#2a2e38', stroke: color, 'stroke-width': 1 }, top);
      boom(from[0], from[1] - 4, .4);
      const kf = [], peak = Math.min(from[1], to[1]) - Math.min(60, 20 + len * .25);
      for (let i = 0; i <= 12; i++) { const t = i / 12; kf.push({ transform: tr(from[0] + (to[0] - from[0]) * t, (1 - t) ** 2 * from[1] + 2 * (1 - t) * t * peak + t ** 2 * to[1], `scale(${1 + Math.sin(t * Math.PI) * .5})`) }); }
      await anim(ball, kf, 520, { easing: 'linear' }); ball.remove();
      if (!alive()) return;
      boom(to[0], to[1]); shake(2, 240); SFX.play('push');
    };
    const fireCannon = (c, pos, to, color) => {
      const s = c.flip ? -1 : 1;
      anim(c.b, [{ transform: 'translateX(0)' }, { transform: `translateX(${-s * 3}px)`, offset: .15 }, { transform: 'translateX(0)' }], 380, { fill: 'none', easing: 'ease-out' });
      return shot([pos[0] + s * 12, pos[1] - 6], to, color);
    };
    const fireGun = async (u, pos, to) => {
      const s = u.flip ? -1 : 1, tip = [pos[0] + s * 14, pos[1]];
      const fl = el('circle', { r: 3, fill: '#ffd43b' }, top);
      anim(fl, [{ transform: tr(...tip, 'scale(.3)'), opacity: 1 }, { transform: tr(...tip, 'scale(1.2)'), opacity: 0 }], 200).then(() => fl.remove());
      smoke(tip[0], tip[1], 2, 3);
      const bl = el('circle', { r: 1.2, fill: '#fff7d0' }, top);
      await anim(bl, [{ transform: tr(...tip) }, { transform: tr(...to) }], 240, { easing: 'linear' }); bl.remove();
      if (alive()) sparks(to[0], to[1], 4);
    };
    const showDice = () => {
      const fl = $('#fzFlash'); if (!fl || !alive()) return;
      clearTimeout(this.flT); // alte Ausblendung eines vorherigen Kampfs abbrechen
      fl.innerHTML = `<div class="fz-fl-dice"><div>${f.a.map(n => fzDie(n, 'att')).join('')}</div><span>gegen</span><div>${f.d.map(n => fzDie(n, 'def')).join('')}</div></div>`;
      // Würfel auf die Seite, die von der Schlacht weg liegt
      const vb = $('#fzMap').viewBox.baseVal, side = vb && vb.width && (mid[0] - vb.x) / vb.width < 0.5 ? 'al-right' : 'al-left';
      fl.className = 'fz-flash top ' + side; void fl.offsetWidth; fl.className = 'fz-flash show top ' + side;
      SFX.play('dice');
    };
    const result = () => {
      const fl = $('#fzFlash'); if (!fl) return;
      const b = document.createElement('b');
      b.textContent = f.won ? 'Erobert!' : `−${f.lossA} / −${f.lossD}`;
      fl.appendChild(b);
      clearTimeout(this.flT); this.flT = setTimeout(() => { fl.className = 'fz-flash'; }, 3200);
    };
    const losses = () => {
      if (f.lossA) { setHold(f.from, preFrom - f.lossA); minus(f.from, f.lossA); }
      if (f.lossD) { setHold(f.to, Math.max(0, preTo - f.lossD)); minus(f.to, f.lossD); }
      if (f.lossA || f.lossD) SFX.play('capture');
    };
    const conquer = async () => {
      // Land wechselt die Farbe, Fahne wird gehisst
      if (this.hold) delete this.hold[f.to];
      this.update(G());
      document.querySelectorAll(`.fz-t[data-t="${f.to}"] polygon`).forEach((p, i) => p.animate([{ filter: 'brightness(2)' }, { filter: 'brightness(1)' }], { duration: 420, delay: i * 25 * k }));
      SFX.play('settlement');
      const fl = el('g', {}, top);
      el('path', { d: 'M0 0 V-18', stroke: '#e6e9ee', 'stroke-width': 1.3, 'stroke-linecap': 'round' }, fl);
      el('path', { d: 'M0 -18 Q6 -20 10 -17 Q6 -14 0 -12.5 Z', fill: colA, stroke: INK, 'stroke-width': .8 }, fl);
      await anim(fl, [{ transform: tr(D[0] + 5, D[1] - 30), opacity: 0 }, { transform: tr(D[0] + 5, D[1] - 6), opacity: 1, offset: .7 }, { transform: tr(D[0] + 5, D[1] - 8), opacity: 1 }], 520, { easing: 'ease-out' });
    };
    /* --- Abläufe --- */
    const runSchlacht = async () => {
      const cpA = at(A, -24, 9), cpD = at(D, 24, 9), gpA = at(A, -20, -11), gpD = at(D, 20, -11);
      const cA = cannon(colA, faceA), cD = cannon(colD, faceD), gA = soldier(colA, faceA, 'gun'), gD = soldier(colD, faceD, 'gun');
      place(cA, cpA); place(cD, cpD); place(gA, gpA, 60); place(gD, gpD, 60);
      const clashA = at(mid, -9, 0), clashD = at(mid, 9, 0);
      const atk = f.a.map((_, i) => ({ u: soldier(colA, faceA, 'sword'), from: at(A, 9, (i - 1) * 10), to: at(clashA, 0, (i - 1) * 10) }));
      const def = f.d.map((_, i) => ({ u: soldier(colD, faceD, 'sword'), from: at(D, -9, (i - .5) * 11), to: at(clashD, 0, (i - .5) * 11) }));
      [...atk, ...def].forEach((s, i) => place(s.u, s.from, 40 + i * 25));
      await sleep(260);
      const fire = [
        sleep(0).then(() => fireCannon(cA, cpA, pick(f.to), colA)),
        sleep(180).then(() => fireGun(gA, gpA, at(mid, 10, -5))),
        sleep(330).then(() => fireGun(gD, gpD, at(mid, -10, -5))),
        sleep(460).then(() => fireCannon(cD, cpD, pick(f.from), colD)),
      ];
      await Promise.all([...atk, ...def].map((s, i) => march(s.u, s.from, s.to, 760 + i * 30))); chk();
      shake(2.6, 420); sparks(...mid, 12); smoke(...mid, 5, 6); SFX.play('marble');
      [...atk, ...def].forEach(s => anim(s.u.w, [{ transform: 'rotate(0deg)' }, { transform: 'rotate(-55deg)' }, { transform: 'rotate(40deg)' }, { transform: 'rotate(0deg)' }], 260, { iterations: 3, fill: 'none' }));
      const clang = setInterval(() => { if (!alive()) return clearInterval(clang); sparks(mid[0] + rnd(-5, 5), mid[1] + rnd(-10, 8), 4); }, 130 * k);
      showDice();
      await Promise.all([sleep(780), ...fire.map(p => p.catch(() => {}))]); clearInterval(clang); chk();
      const lost = [...atk.slice(0, f.lossA), ...def.slice(0, f.lossD)].map(s => fall(s.u));
      losses(); smoke(...mid, 3, 5);
      await Promise.all(lost); chk();
      const survA = atk.slice(f.lossA), survD = def.slice(f.lossD);
      if (f.won) {
        fireCannon(cA, cpA, at(D, 0, -3), colA);
        await Promise.all(survA.map((s, i) => march(s.u, s.to, at(D, -6, (i - 1) * 7), 520))); chk();
        shake(3, 360);
        [...survA.map(s => s.u), gD, cD].forEach(fade);
        await conquer();
      } else {
        await Promise.all([...survA, ...survD].map(s => march(s.u, s.to, s.from, 520))); chk();
      }
      result();
      await sleep(300);
      [...survA, ...survD].map(s => s.u).concat([gA, cA], f.won ? [] : [gD, cD]).forEach(fade);
    };
    const runKanonen = async () => {
      const mk = (pos0, col, face, i, n, back) => { const pos = at(pos0, back, (i - (n - 1) / 2) * 15); const c = cannon(col, face); place(c, pos, i * 70); return { c, pos }; };
      const ca = f.a.map((_, i) => mk(A, colA, faceA, i, f.a.length, -24)), cd = f.d.map((_, i) => mk(D, colD, faceD, i, f.d.length, 24));
      await sleep(420);
      showDice();
      const shots = ca.map((x, i) => sleep(i * 170).then(() => fireCannon(x.c, x.pos, pick(f.to), colA)));
      await sleep(380);
      const back = cd.map((x, i) => sleep(i * 190).then(() => fireCannon(x.c, x.pos, pick(f.from), colD)));
      await Promise.all([...shots, ...back]); chk();
      await sleep(150);
      const tip = x => { boom(x.pos[0], x.pos[1] - 3, .6); return anim(x.c.b, [{ transform: 'rotate(0deg)', opacity: 1 }, { transform: 'rotate(-70deg) translateY(3px)', opacity: 1, offset: .5 }, { transform: 'rotate(-70deg) translateY(3px)', opacity: 0 }], 800, { easing: 'ease-in' }); };
      const lost = [...ca.slice(0, f.lossA), ...cd.slice(0, f.lossD)].map(tip);
      losses(); if (lost.length) shake(2.4, 300);
      await Promise.all([sleep(450), ...lost]); chk();
      if (f.won) {
        await Promise.all(ca.slice(f.lossA).map((x, i) => sleep(i * 90).then(() => fireCannon(x.c, x.pos, at(D, rnd(-4, 4), rnd(-4, 4)), colA)))); chk();
        boom(D[0], D[1], 1.3); shake(3, 420); await sleep(250);
        await conquer();
      }
      result();
      await sleep(300);
      [...ca, ...cd].forEach(x => fade(x.c));
    };
    // Über das Meer nur Kanonen, sonst abwechselnd
    const overSea = !T[f.from].cells.some(([c, r]) => T[f.to].cells.some(([c2, r2]) => Math.abs(r - r2) <= 1 && Math.abs(c - c2) <= 1));
    const run = overSea || Math.random() < 0.5 ? runKanonen : runSchlacht;
    run().catch(e => { if (e !== 'stop') console.error(e); }).finally(() => {
      if (this.bId !== id) return;
      this.bLive = false; this.hold = null;
      setTimeout(() => { if (this.bId === id && layer.isConnected) layer.remove(); }, 400);
      const gg = G(); if (gg && gg.id === gid && $('#fzMap')) this.update(gg);
    });
    return true;
  },
  hint(g) {
    const st = this.step(g);
    if (st === 'setup') return 'Tippe deine Länder an, um Truppen zu setzen';
    if (st === 'reinforce') return g.hand.length >= 5 ? 'Erst Karten tauschen' : `Noch ${g.reserve} Truppen setzen`;
    if (st === 'attack') return this.sel == null ? 'Wähle ein Land zum Angreifen' : this.target == null ? 'Wähle ein Ziel' : 'Angreifen oder Blitzangriff';
    if (st === 'move') return 'Truppen nachrücken lassen';
    if (st === 'fortify') return 'Truppen verlegen oder Zug beenden';
    return '';
  },
  score(p, i, g) { return `${p.terr}/${g.goalN}`; },
  stat(p, i, g) {
    if (p.out) return `<span class="fz-outtag">ausgeschieden</span>`;
    return `<span>${p.armies} Truppen</span><span>${p.cards} Karte${p.cards === 1 ? '' : 'n'}</span>${g.phase === 'setup' && p.left ? `<span>noch ${p.left} setzen</span>` : `<span>+${p.income}/Zug</span>`}`;
  },
  fx(f, g) {
    const T = g.board && g.board.terr;
    if (f.k === 'place') SFX.play('drop');
    if (f.k === 'move') SFX.play('step');
    if (f.k === 'trade') SFX.play('award');
    if (f.k === 'card' && f.p === g.me) { SFX.play('dev'); toast('Neue Karte! Tauschen kannst du am Anfang deines nächsten Zugs.', 'ok'); }
    if (f.k === 'fight' && this.battle(f, g)) return;
    if (f.k === 'conquer' && this.bLive) { if (f.def === g.me && !g.hot && T) toast(`${g.players[f.p].name} erobert ${T[f.t].name}!`, 'err'); return; }
    if (f.k === 'fight') {
      SFX.play('dice');
      const el = $('#fzFlash');
      if (el) {
        el.innerHTML = `<div class="fz-fl-dice"><div>${f.a.map(n => fzDie(n, 'att')).join('')}</div><span>gegen</span><div>${f.d.map(n => fzDie(n, 'def')).join('')}</div></div><b>−${f.lossA} / −${f.lossD}${f.won ? ' · erobert!' : ''}</b>`;
        el.className = 'fz-flash'; void el.offsetWidth; el.className = 'fz-flash show';
        clearTimeout(this.flT); this.flT = setTimeout(() => { el.className = 'fz-flash'; }, 1700);
      }
    }
    if (f.k === 'conquer') {
      setTimeout(() => SFX.play('capture'), 250);
      if (f.def === g.me && !g.hot && T) toast(`${g.players[f.p].name} erobert ${T[f.t].name}!`, 'err');
    }
    if (f.k === 'out') { SFX.play('out'); banner(`${g.players[f.p].name} ist raus!`, g.players[f.p].color); }
  },
};
