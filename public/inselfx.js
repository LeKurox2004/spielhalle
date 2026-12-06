/* Inselreich – Spielanimationen (Ernte-Arbeiter, Räuber, Bauen, Handel, Ritter, Monopol, Auszeichnung, Sieg)
   Nutzt die globalen Helfer aus app.js ($, S, G, hexC, vertexXY, robberXY, RES_COL). */
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const anim = (e, kf, ms, o = {}) => e.animate(kf, { duration: ms, easing: 'ease-in-out', fill: 'forwards', ...o }).finished.catch(() => {});
  const tr = (x, y, extra = '') => `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) ${extra}`;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const el = (tag, at, parent) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at || {})) e.setAttribute(k, v); if (parent) parent.appendChild(e); return e; };
  const fxL = () => document.getElementById('L-fx');

  const ICON = {
    wood: '<path d="M0 -12 L9 2 L4 2 L10 10 L-10 10 L-4 2 L-9 2 Z" fill="#1f6b37" stroke="#0f3a1d" stroke-width="1.3"/><rect x="-2" y="10" width="4" height="5" fill="#7a5134"/>',
    brick: '<g stroke="#5a2414" stroke-width="1.2"><rect x="-11" y="-2" width="10" height="6" fill="#d9744a"/><rect x="1" y="-2" width="10" height="6" fill="#d9744a"/><rect x="-5" y="-9" width="10" height="6" fill="#e68a5e"/><rect x="-11" y="5" width="10" height="6" fill="#c8643b"/><rect x="1" y="5" width="10" height="6" fill="#c8643b"/></g>',
    sheep: '<g stroke="#2a3a1c" stroke-width="1.2"><ellipse cx="0" cy="0" rx="10" ry="7" fill="#fbfbf2"/><circle cx="9" cy="-3" r="4" fill="#3a3a3a"/><path d="M-5 6 V11 M4 6 V11" stroke-width="2"/></g>',
    wheat: '<g stroke="#8a6a12" stroke-width="1.2" fill="#f7d65a"><path d="M0 12 V-10"/><ellipse cx="-4" cy="-6" rx="3" ry="5" transform="rotate(-25 -4 -6)"/><ellipse cx="4" cy="-6" rx="3" ry="5" transform="rotate(25 4 -6)"/><ellipse cx="0" cy="-12" rx="3" ry="5"/><ellipse cx="-4" cy="1" rx="3" ry="5" transform="rotate(-25 -4 1)"/><ellipse cx="4" cy="1" rx="3" ry="5" transform="rotate(25 4 1)"/></g>',
    ore: '<path d="M-11 9 L-6 -6 L2 -10 L10 -2 L11 9 Z" fill="#a7afbf" stroke="#3a4050" stroke-width="1.3"/><path d="M-6 -6 L0 2 L10 -2 M0 2 L-2 9" fill="none" stroke="#3a4050" stroke-width="1"/>',
  };
  const RC = r => (RES_COL[r] || ['#7a8a9a'])[0];

  /* ---------- Bildschirm-Overlay für Karten, die zu den Spielern fliegen ---------- */
  function overlay() {
    let ov = document.getElementById('ifxOv');
    if (!ov) { const game = document.querySelector('.game'); if (!game) return null; ov = document.createElement('div'); ov.id = 'ifxOv'; ov.className = 'ifx-ov'; game.appendChild(ov); }
    return ov;
  }
  // gemessene Bildschirm-Pixel -> CSS-Pixel des Overlays (html-zoom auf großen Bildschirmen)
  function zk(ov) { const w = ov.getBoundingClientRect().width; return w && ov.offsetWidth ? w / ov.offsetWidth : 1; }
  function boardScr(x, y) {
    const sv = document.getElementById('board'); const m = sv && sv.getScreenCTM(); if (!m) return [0, 0];
    return [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
  }
  function playerScr(i, panel) {
    const g = G();
    if (g && i === g.me && !panel) { const h = document.getElementById('hand'); if (h) { const r = h.getBoundingClientRect(); if (r.width) return [r.left + r.width / 2, r.top + r.height / 2]; } }
    const c = document.querySelector(`#players .pcard[data-p="${i}"]`);
    if (c) { const r = c.getBoundingClientRect(); if (r.width && r.bottom > 0 && r.top < innerHeight) return [r.left + 26, r.top + r.height / 2]; }
    return [innerWidth / 2, 40];
  }
  function cardHTML(res) {
    if (!res) return `<svg viewBox="-15 -20 30 40"><rect x="-13" y="-18" width="26" height="36" rx="4" fill="#2b4569" stroke="#fff" stroke-width="2"/><circle r="6" fill="#f5b942"/></svg>`;
    return `<svg viewBox="-15 -20 30 40"><rect x="-13" y="-18" width="26" height="36" rx="4" fill="#fbf6ea" stroke="${RC(res)}" stroke-width="2.5"/><g transform="scale(.85)">${ICON[res] || ''}</g></svg>`;
  }
  // fliegende Karte von Bildschirmpunkt a nach b (im Bogen)
  async function flyCard(res, a, b, ms = 750, h = 70, delay = 0) {
    const ov = overlay(); if (!ov) return;
    if (delay) await sleep(delay);
    const k = zk(ov), c = document.createElement('div');
    c.className = 'ifx-card'; c.innerHTML = cardHTML(res); ov.appendChild(c);
    const kf = []; for (let i = 0; i <= 12; i++) { const t = i / 12; kf.push({ transform: `translate(${((a[0] + (b[0] - a[0]) * t) / k - 15).toFixed(1)}px,${((a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * h) / k - 20).toFixed(1)}px) scale(${(1 - .25 * t).toFixed(2)}) rotate(${(t * 20 - 10).toFixed(0)}deg)`, opacity: t > .92 ? 0 : 1 }); }
    await anim(c, kf, ms); c.remove();
    pulse(b);
  }
  function pulse(p) {
    const ov = overlay(); if (!ov) return; const k = zk(ov);
    const r = document.createElement('div'); r.className = 'ifx-ring'; ov.appendChild(r);
    anim(r, [{ transform: `translate(${(p[0] / k - 18).toFixed(1)}px,${(p[1] / k - 18).toFixed(1)}px) scale(.4)`, opacity: .9 }, { transform: `translate(${(p[0] / k - 18).toFixed(1)}px,${(p[1] / k - 18).toFixed(1)}px) scale(1.5)`, opacity: 0 }], 450, { easing: 'ease-out' }).then(() => r.remove());
  }

  /* ---------- SVG-Effekte auf dem Brett ---------- */
  const stars = (L, x, y, n = 8, col = '#ffd43b', R = 14) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + Math.random() * .4, l = R + Math.random() * R; const s = el('path', { d: 'M0 -4 L1.3 -1.3 L4 -1 L2 1 L2.6 4 L0 2.6 L-2.6 4 L-2 1 L-4 -1 L-1.3 -1.3Z', fill: col }, L); anim(s, [{ transform: tr(x, y, 'scale(.4)'), opacity: 1 }, { transform: tr(x + Math.cos(a) * l, y + Math.sin(a) * l, 'scale(1) rotate(90deg)'), opacity: 0 }], 600, { easing: 'ease-out' }).then(() => s.remove()); } };
  const dust = (L, x, y, n = 6, s = 22) => { for (let i = 0; i < n; i++) { const c = el('circle', { r: 5, fill: i % 2 ? '#e9e2d0' : '#cfc6b2' }, L); anim(c, [{ transform: tr(x, y, 'scale(.4)'), opacity: .9 }, { transform: tr(x + rnd(-s, s), y - rnd(2, s * .65), 'scale(1.7)'), opacity: 0 }], 700, { easing: 'ease-out' }).then(() => c.remove()); } };
  const flySvg = async (g, from, to, ms = 600, h = 40, extra = '') => { const kf = []; for (let i = 0; i <= 12; i++) { const t = i / 12; kf.push({ transform: tr(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * h, extra) }); } await anim(g, kf, ms); };
  const chips = (L, x, y, col, n = 5, up = 14) => { for (let i = 0; i < n; i++) { const c = el('rect', { x: -1.6, y: -1.6, width: 3.2, height: 3.2, fill: col }, L); anim(c, [{ transform: tr(x, y, 'rotate(0)'), opacity: 1 }, { transform: tr(x + rnd(-12, 12), y - rnd(4, up), `rotate(${rnd(-180, 180)}deg)`), opacity: 1, offset: .5 }, { transform: tr(x + rnd(-16, 16), y + rnd(2, 8), 'rotate(0)'), opacity: 0 }], 600, { easing: 'ease-out' }).then(() => c.remove()); } };
  const swing = (w, a, b, n, ms = 300) => anim(w, [{ transform: `rotate(${a}deg)` }, { transform: `rotate(${b}deg)` }, { transform: `rotate(${a}deg)` }], ms, { iterations: n, fill: 'none' });
  function person(L, x, y, cloth, hat, sc = 1.35) {
    const g = el('g', {}, L); g.style.transform = tr(x, y, `scale(${sc})`);
    el('g', {}, g).innerHTML = `<ellipse cx="0" cy="12" rx="6" ry="2" fill="rgba(0,0,0,.3)"/><path d="M-3 6 L-4 12 M3 6 L4 12" stroke="#3a2a1a" stroke-width="2.2" stroke-linecap="round"/><path d="M-5 -3 Q0 -6 5 -3 L4 7 L-4 7 Z" fill="${cloth}" stroke="#2a1b0b" stroke-width="1"/><circle cy="-8" r="4" fill="#f1c9a0" stroke="#2a1b0b" stroke-width="1"/>${hat}`;
    const arm = el('g', { transform: 'translate(3 -2)' }, g), w = el('g', {}, arm);
    return { g, w };
  }
  // Szenen-Gruppe in Feldmitte, im Maßstab der Vorschau (Feldgröße 44 -> 60)
  function tileScene(g, h) { const hx = g.board.hexes[h], [x, y] = hexC(hx.q, hx.r); const L = el('g', { class: 'ifx-scene', transform: `translate(${x} ${y - 14}) scale(1.36)` }, fxL()); return { L, x, y }; }

  const WORK = {
    ore: async L => {
      const rock = el('g', {}, L); rock.innerHTML = ICON.ore; rock.style.transform = tr(12, -4, 'scale(.9)');
      const m = person(L, -10, -4, '#6b7280', '<path d="M-5 -10 Q0 -16 5 -10 Z" fill="#f5b942" stroke="#2a1b0b" stroke-width="1"/><circle cy="-13" r="1.5" fill="#fff6c4"/>');
      m.w.innerHTML = '<path d="M0 0 L9 -9" stroke="#7a5134" stroke-width="2" stroke-linecap="round"/><path d="M5 -13 Q10 -11 13 -5" fill="none" stroke="#8b93a6" stroke-width="2.4" stroke-linecap="round"/>';
      const hits = swing(m.w, -60, 25, 4, 340);
      for (let i = 0; i < 4; i++) { await sleep(200); chips(L, 8, -4, i % 2 ? '#a7afbf' : '#5b6270', 5); anim(rock, [{ transform: tr(12, -4, `scale(${.9 - i * .08})`) }, { transform: tr(12, -4, `scale(${.9 - (i + 1) * .08})`) }], 140); await sleep(140); }
      await hits;
    },
    brick: async L => {
      const pile = el('ellipse', { rx: 3, ry: 2, fill: '#b5532e', stroke: '#5a2414', 'stroke-width': 1 }, L); pile.style.transform = tr(14, 2);
      const m = person(L, -8, -4, '#8a5a36', '<path d="M-6 -10 H6 L4 -13 H-4 Z" fill="#c9a24a" stroke="#2a1b0b" stroke-width="1"/>');
      m.w.innerHTML = '<path d="M0 0 L8 10" stroke="#7a5134" stroke-width="2" stroke-linecap="round"/><path d="M6 10 L11 9 L12 14 L8 15 Z" fill="#8b93a6" stroke="#2a3040" stroke-width="1"/>';
      for (let i = 0; i < 3; i++) {
        await anim(m.w, [{ transform: 'rotate(10deg)' }, { transform: 'rotate(-35deg)' }], 220, { fill: 'none' });
        const c = el('circle', { r: 2.6, fill: '#c8643b', stroke: '#5a2414', 'stroke-width': .8 }, L);
        await anim(c, [{ transform: tr(2, 6) }, { transform: tr(8, -10), offset: .5 }, { transform: tr(14, 0) }], 300, { easing: 'ease-out' }); c.remove();
        anim(pile, [{ transform: tr(14, 2, `scale(${1 + i})`) }, { transform: tr(14, 2, `scale(${2 + i})`) }], 150);
      }
      const br = el('g', {}, L); br.innerHTML = ICON.brick;
      await anim(br, [{ transform: tr(14, -2, 'scale(0)') }, { transform: tr(14, -4, 'scale(.8)') }], 260, { easing: 'cubic-bezier(.2,1.4,.5,1)' });
      await sleep(200);
    },
    wood: async L => {
      const tree = el('g', {}, L); tree.innerHTML = '<g transform="translate(0 -15)">' + ICON.wood + '</g>'; tree.style.transform = tr(10, 10, 'scale(1.15)');
      const m = person(L, -10, -2, '#c0392b', '<path d="M-5 -10 Q0 -15 5 -10 Z" fill="#2d6a3e" stroke="#2a1b0b" stroke-width="1"/>');
      m.w.innerHTML = '<path d="M0 0 L9 -7" stroke="#7a5134" stroke-width="2" stroke-linecap="round"/><path d="M7 -11 L12 -9 L10 -4 L6 -6 Z" fill="#cfd5de" stroke="#2a3040" stroke-width="1"/>';
      const hits = swing(m.w, -55, 30, 3, 330);
      for (let i = 0; i < 3; i++) { await sleep(190); chips(L, 6, 2, '#c9a24a', 4, 10); anim(tree, [{ transform: tr(10, 10, 'scale(1.15) rotate(0)') }, { transform: tr(10, 10, 'scale(1.15) rotate(4deg)') }, { transform: tr(10, 10, 'scale(1.15) rotate(0)') }], 140, { fill: 'none' }); await sleep(140); }
      await hits;
      await anim(tree, [{ transform: tr(10, 10, 'scale(1.15) rotate(0)') }, { transform: tr(10, 10, 'scale(1.15) rotate(88deg)') }], 500, { easing: 'cubic-bezier(.5,0,.9,.6)' });
      dust(L, 24, 10, 6); await sleep(300);
    },
    wheat: async L => {
      const stalks = [0, 1, 2].map(i => { const s = el('g', {}, L); s.innerHTML = ICON.wheat; s.style.transform = tr(2 + i * 8, -2, 'scale(.6)'); return s; });
      const m = person(L, -12, -4, '#3e8ef7', '<path d="M-7 -10 H7 M-4 -10 Q0 -16 4 -10 Z" fill="#f2c84b" stroke="#8a6a12" stroke-width="1.2"/>');
      m.w.innerHTML = '<path d="M0 0 L10 6" stroke="#7a5134" stroke-width="1.8" stroke-linecap="round"/><path d="M10 6 Q18 2 22 -4" fill="none" stroke="#dfe6ee" stroke-width="2" stroke-linecap="round"/>';
      for (let i = 0; i < 3; i++) {
        await anim(m.w, [{ transform: 'rotate(-50deg)' }, { transform: 'rotate(35deg)' }], 260, { easing: 'ease-in', fill: 'none' });
        chips(L, 2 + i * 8, -4, '#f2c84b', 4, 8);
        anim(stalks[i], [{ transform: tr(2 + i * 8, -2, 'scale(.6) rotate(0)') }, { transform: tr(4 + i * 8, 6, 'scale(.6) rotate(80deg)') }], 300, { easing: 'ease-in' });
        await sleep(120);
      }
      await sleep(350);
    },
    sheep: async L => {
      const sh = el('g', {}, L); sh.innerHTML = ICON.sheep; sh.style.transform = tr(10, 0, 'scale(.8)');
      const m = person(L, -12, -4, '#7ee08a', '<path d="M-6 -10 H6 L3 -14 H-3 Z" fill="#8a5a36" stroke="#2a1b0b" stroke-width="1"/>');
      m.w.innerHTML = '<path d="M0 6 V-14" stroke="#7a5134" stroke-width="1.8" stroke-linecap="round"/><path d="M0 -14 Q0 -19 4 -19 Q7 -18 6 -15" fill="none" stroke="#7a5134" stroke-width="1.8" stroke-linecap="round"/>';
      const wave = swing(m.w, -10, 18, 3, 360);
      for (let i = 0; i < 3; i++) {
        await anim(sh, [{ transform: tr(10, 0, 'scale(.8)') }, { transform: tr(10, -9, 'scale(.8) rotate(-8deg)') }, { transform: tr(10, 0, 'scale(.8)') }], 320, { easing: 'ease-out' });
        for (let k = 0; k < 3; k++) { const f = el('circle', { r: 2.6, fill: '#fbfbf2', stroke: '#c9c9bb', 'stroke-width': .6 }, L); anim(f, [{ transform: tr(10, -2), opacity: 1 }, { transform: tr(10 + rnd(-14, 14), -rnd(12, 22)), opacity: 0 }], 650, { easing: 'ease-out' }).then(() => f.remove()); }
      }
      await wave; await sleep(150);
    },
  };

  /* ---------- Warteschlange: Szenen laufen nacheinander, bei Rückstau werden sie übersprungen ---------- */
  let q = Promise.resolve(), depth = 0;
  const live = id => { const g = G(); return !!(g && document.getElementById('board') && S.boardId === id && !document.hidden); };
  function scene(fn, fallback) {
    const g = G(); if (!g) return;
    if (reduced() || document.hidden || depth >= 2) { fallback && fallback(); return; }
    const id = g.id; depth++;
    q = q.then(async () => { if (live(id)) { try { await fn(); } catch (e) { console.warn('[inselfx]', e); } } }).finally(() => { depth--; });
  }

  // Ernte: Arbeiter auf den gewürfelten, bebauten Feldern, danach fliegen die Karten zu den Besitzern
  function harvest(g, items, fallback) {
    const byH = new Map(); items.forEach(it => { if (!byH.has(it.h)) byH.set(it.h, []); byH.get(it.h).push(it); });
    scene(async () => {
      await Promise.all([...byH].map(async ([h, its]) => {
        const res = g.board.hexes[h].res, w = WORK[res]; if (!w) return;
        const sc = tileScene(g, h);
        await w(sc.L);
        anim(sc.L, [{ opacity: 1 }, { opacity: 0 }], 250).then(() => sc.L.remove());
        const from = boardScr(sc.x, sc.y - 10); let d = 0;
        await Promise.all(its.map(it => { const jobs = []; for (let k = 0; k < it.n; k++) { jobs.push(flyCard(res, from, playerScr(it.p), 760, 70, d)); d += 140; } return Promise.all(jobs); }));
      }));
    }, fallback);
  }

  // Räuber springt auf das neue Feld
  function robber(g, from) {
    scene(async () => {
      const rob = document.getElementById('robber'); if (!rob) return;
      const to = robberXY(G()); const L = fxL();
      if (from) { await flySvg(rob, from, to, 700, 90); rob.getAnimations().forEach(a => a.cancel()); }
      dust(L, to[0], to[1] + 14, 8);
      const hx = G().board.hexes[G().robber], [x, y] = hexC(hx.q, hx.r);
      const r = el('polygon', { class: 'ifx-shade', transform: `translate(${x},${y})`, points: hexPoly(.95) }, L);
      await anim(r, [{ opacity: 0 }, { opacity: .55 }, { opacity: 0 }], 900); r.remove();
    });
  }
  // Karte wird geklaut: vom Opfer zum Räuber, dann zum Dieb
  function steal(g, f) {
    scene(async () => {
      const [rx, ry] = robberXY(G()), mid = boardScr(rx, ry - 10);
      await flyCard(f.res || null, playerScr(f.t), mid, 520, 50);
      await flyCard(f.res || null, mid, playerScr(f.p), 620, 60);
    });
  }

  // Straße: Brett für Brett mit Hammer-Funken
  function road(g, e, p) {
    S.ifxHide.e.add(e); hideNow();
    scene(async () => {
      const gg = G(); const [a, b] = gg.board.edges[e], A = vertexXY(gg, a), B = vertexXY(gg, b);
      const k = .16, x1 = A[0] + (B[0] - A[0]) * k, y1 = A[1] + (B[1] - A[1]) * k, x2 = B[0] + (A[0] - B[0]) * k, y2 = B[1] + (A[1] - B[1]) * k;
      const L = el('g', {}, fxL()), col = gg.players[p].color;
      const l = el('line', { x1, y1, x2: x1, y2: y1, stroke: '#14161a', 'stroke-width': 12.5, 'stroke-linecap': 'round' }, L);
      const l2 = el('line', { x1, y1, x2: x1, y2: y1, stroke: col, 'stroke-width': 7.5, 'stroke-linecap': 'round', 'stroke-dasharray': '9 4' }, L);
      for (let i = 1; i <= 4; i++) {
        const x = x1 + (x2 - x1) * i / 4, y = y1 + (y2 - y1) * i / 4;
        [l, l2].forEach(n => { n.setAttribute('x2', x); n.setAttribute('y2', y); });
        stars(L, x, y, 4, '#fff'); dust(L, x, y + 4, 2, 14);
        const h = el('g', {}, L); h.innerHTML = '<g transform="scale(1.5)"><path d="M0 0 L-16 -16" stroke="#7a5134" stroke-width="4" stroke-linecap="round"/><rect x="-24" y="-24" width="13" height="8" rx="1.5" transform="rotate(-45 -17 -20)" fill="#8b93a6" stroke="#2a3040" stroke-width="1.2"/></g>';
        await anim(h, [{ transform: tr(x + 14, y - 8, 'rotate(-40deg)') }, { transform: tr(x + 14, y - 8, 'rotate(20deg)') }], 160, { easing: 'ease-in' }); h.remove();
        await sleep(110);
      }
      S.ifxHide.e.delete(e); showNow();
      L.remove();
    }, () => { S.ifxHide.e.delete(e); showNow(); });
  }
  // Siedlung: Staub + Sterne + Fähnchen
  function settle(g, v, p) {
    scene(async () => {
      const gg = G(), [x, y] = vertexXY(gg, v), L = fxL();
      dust(L, x, y + 10, 8); stars(L, x, y - 6, 7, '#fff');
      await flag(L, x, y, gg.players[p].color);
    });
  }
  async function flag(L, x, y, col) {
    const f = el('g', {}, L); f.innerHTML = `<path d="M0 0 V-30" stroke="#fff" stroke-width="2.2"/><path d="M0 -30 Q10 -33 16 -27 Q10 -22 0 -20 Z" fill="${col}" stroke="#14161a" stroke-width="1.3"/>`;
    await anim(f, [{ transform: tr(x - 12, y - 56), opacity: 0 }, { transform: tr(x - 12, y - 14), opacity: 1 }], 400, { easing: 'cubic-bezier(.2,1.4,.5,1)' });
    await sleep(800); await anim(f, [{ opacity: 1 }, { opacity: 0 }], 300); f.remove();
  }
  // Stadt: Gerüst wächst, Staub, Stadt ploppt, Fahne
  function city(g, v, p) {
    S.ifxHide.v.add(v); hideNow();
    scene(async () => {
      const gg = G(), [x, y] = vertexXY(gg, v), L = el('g', {}, fxL()), col = gg.players[p].color;
      const old = el('use', { href: '#pc-settlement', x: x - 23, y: y - 25, width: 46, height: 46, style: `color:${col}` }, L);
      const sc = el('g', {}, L); sc.innerHTML = '<g transform="scale(1.4)"><path d="M-20 14 V-26 M20 14 V-26 M-20 -6 H20 M-20 -20 H20 M-20 14 L20 -26" stroke="#3a2410" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M-20 14 V-26 M20 14 V-26 M-20 -6 H20 M-20 -20 H20 M-20 14 L20 -26" stroke="#f0c45a" stroke-width="3" fill="none" stroke-linecap="round"/></g>';
      await anim(sc, [{ transform: tr(x, y, 'scale(1,0)') }, { transform: tr(x, y, 'scale(1,1)') }], 500, { easing: 'ease-out' });
      for (let i = 0; i < 3; i++) { stars(L, x + rnd(-14, 14), y - rnd(0, 20), 3, '#fff'); await sleep(140); }
      dust(L, x, y + 8, 10, 30);
      old.remove(); sc.remove();
      S.ifxHide.v.delete(v); showNow();
      const b = document.querySelector(`#L-bld [data-v="${v}"] .piece`);
      if (b) anim(b, [{ transform: 'scale(.2)' }, { transform: 'scale(1.35)', offset: .7 }, { transform: 'scale(1)' }], 450, { easing: 'ease-out', fill: 'none' });
      await flag(L, x, y - 6, col);
      L.remove();
    }, () => { S.ifxHide.v.delete(v); showNow(); });
  }
  function hideNow() { document.querySelectorAll('#L-roads [data-e], #L-bld [data-v]').forEach(n => { const hid = n.dataset.e != null ? S.ifxHide.e.has(+n.dataset.e) : S.ifxHide.v.has(+n.dataset.v); n.style.opacity = hid ? 0 : ''; }); }
  const showNow = hideNow;

  // Hafen-/Bankhandel: Karten aufs Schiff, Schiff segelt los und bringt die neue Karte
  function trade(g, f) {
    if (!f.give) return;
    scene(async () => {
      const gg = G(), B = gg.board, L = el('g', {}, fxL());
      // Hafen des Spielers passend zum Kurs, sonst Wasser neben seinem nächsten Gebäude
      let spot = null;
      for (const hb of S.harborPts || []) {
        if (!((f.n === 2 && hb.type === f.give) || (f.n === 3 && hb.type === 'any'))) continue;
        const [a, b] = B.edges[hb.e]; if ((gg.bld[a] && gg.bld[a].p === f.p) || (gg.bld[b] && gg.bld[b].p === f.p)) { spot = [hb.x + hb.dx * 30, hb.y + hb.dy * 30]; break; }
      }
      if (!spot) {
        const mine = gg.bld.map((b, v) => b && b.p === f.p ? vertexXY(gg, v) : null).filter(Boolean);
        const c = mine[0] || [0, 0], l = Math.hypot(c[0], c[1]) || 1, far = Math.max(S.home.w, S.home.h) * .44;
        spot = [c[0] / l * far, c[1] / l * far];
      }
      const ship = el('g', {}, L); ship.innerHTML = '<g transform="scale(1.6)"><path d="M-14 0 L14 0 L9 7 L-9 7 Z" fill="#7a5134" stroke="#2a1b0b" stroke-width="1.2"/><path d="M0 0 V-20" stroke="#2a1b0b" stroke-width="1.5"/><path d="M1 -19 L12 -4 L1 -4 Z" fill="#fbf6ea" stroke="#2a1b0b" stroke-width="1"/></g>';
      const out = [spot[0] * 1.35, spot[1] * 1.35];
      await anim(ship, [{ transform: tr(...out, 'scale(.6)'), opacity: 0 }, { transform: tr(...spot, 'scale(1)'), opacity: 1 }], 700, { easing: 'ease-out' });
      const dock = boardScr(spot[0], spot[1] - 10), me = playerScr(f.p);
      await Promise.all(Array.from({ length: f.n }, (_, i) => flyCard(f.give, me, dock, 600, 50, i * 150)));
      await anim(ship, [{ transform: tr(...spot, 'rotate(0)') }, { transform: tr(spot[0] * 1.15, spot[1] * 1.15, 'rotate(-6deg)'), offset: .5 }, { transform: tr(...out, 'scale(.6)'), opacity: .1 }], 800, { easing: 'ease-in' });
      await anim(ship, [{ transform: tr(...out, 'scale(.6)'), opacity: .1 }, { transform: tr(...spot, 'scale(1)'), opacity: 1 }], 800, { easing: 'ease-out' });
      await flyCard(f.get, dock, me, 650, 60);
      await anim(ship, [{ opacity: 1 }, { opacity: 0 }], 300);
      L.remove();
    });
  }

  // Ritter jagt den Räuber ins Meer – danach taucht er wieder auf und wird versetzt
  function knight(g, p) {
    scene(async () => {
      const gg = G(), rob = document.getElementById('robber'); if (!rob) return;
      const at = robberXY(gg), col = gg.players[p].color, L = el('g', {}, fxL());
      const mine = gg.bld.map((b, v) => b && b.p === p ? vertexXY(gg, v) : null).filter(Boolean);
      const from = mine.sort((a, b) => Math.hypot(a[0] - at[0], a[1] - at[1]) - Math.hypot(b[0] - at[0], b[1] - at[1]))[0] || [at[0] - 120, at[1]];
      const k = el('g', {}, L); k.innerHTML = `<g transform="scale(1.6)"><ellipse cx="0" cy="12" rx="8" ry="2.5" fill="rgba(0,0,0,.3)"/><path d="M-7 12 L-6 -2 Q0 -6 6 -2 L7 12 Z" fill="${col}" stroke="#0a1b2b" stroke-width="1.3"/><circle cy="-7" r="5" fill="#cfd5de" stroke="#0a1b2b" stroke-width="1.2"/><path d="M-4 -8 H4" stroke="#0a1b2b" stroke-width="1.2"/><path d="M8 4 L16 -12" stroke="#e6e9ee" stroke-width="2.2" stroke-linecap="round"/><path d="M6 6 L10 2" stroke="#c9a24a" stroke-width="2"/></g>`;
      const side = from[0] <= at[0] ? -1 : 1, stop = [at[0] + side * 34, at[1]];
      for (let i = 0; i <= 10; i++) { const t = i / 10, x = from[0] + (stop[0] - from[0]) * t, y = from[1] + (stop[1] - from[1]) * t; k.style.transform = tr(x, y - Math.abs(Math.sin(t * Math.PI * 4)) * 6, side > 0 ? 'scale(-1,1)' : ''); if (i % 2) dust(L, x, y + 18, 1, 10); await sleep(80); }
      stars(L, at[0], at[1] - 10, 8, '#fff');
      const l = Math.hypot(at[0], at[1]) || 1, far = Math.max(S.home.w, S.home.h) * .5, sea = [at[0] / l * far - side * 40, at[1] / l * far + 40];
      await flySvg(rob, at, sea, 800, 110);
      for (let i = 0; i < 7; i++) { const d = el('circle', { r: 4, fill: '#bfe6ff' }, L); anim(d, [{ transform: tr(sea[0], sea[1] + 6), opacity: 1 }, { transform: tr(sea[0] + rnd(-24, 24), sea[1] - rnd(4, 26)), opacity: 0 }], 600, { easing: 'ease-out' }); }
      rob.style.opacity = 0;
      await sleep(600);
      anim(k, [{ opacity: 1 }, { opacity: 0 }], 300);
      rob.getAnimations().forEach(a => a.cancel());
      rob.style.opacity = '';
      const now = robberXY(G());
      await anim(rob, [{ transform: tr(now[0], now[1] - 70), opacity: 0 }, { transform: tr(now[0], now[1]), opacity: 1 }], 500, { easing: 'cubic-bezier(.2,1.4,.5,1)', fill: 'none' });
      L.remove();
    });
  }

  // Monopol: Karten werden von allen zum Spieler gesaugt
  function monopoly(g, f) {
    if (!f.res) return;
    scene(async () => {
      const ov = overlay(); if (!ov) return; const k = zk(ov), to = playerScr(f.p);
      const rings = [0, 1, 2].map(i => { const r = document.createElement('div'); r.className = 'ifx-vac'; r.style.borderColor = RC(f.res); ov.appendChild(r); anim(r, [{ transform: `translate(${to[0] / k - 40}px,${to[1] / k - 40}px) scale(1.6)`, opacity: .9 }, { transform: `translate(${to[0] / k - 40}px,${to[1] / k - 40}px) scale(.15)`, opacity: 0 }], 800, { delay: i * 220, iterations: 2, easing: 'ease-in' }); return r; });
      const jobs = []; let d = 0;
      (f.from || []).forEach(o => { for (let i = 0; i < Math.min(o.n, 5); i++) { jobs.push(flyCard(f.res, playerScr(o.p), to, 650, 25, d)); d += 110; } });
      await Promise.all(jobs); await sleep(200); rings.forEach(r => r.remove());
    });
  }

  // Auszeichnung: Straßen leuchten / Schild mit Schwert, Abzeichen fliegt zum Spieler
  function award(g, f) {
    scene(async () => {
      const gg = G(), L = el('g', {}, fxL()); let mid = [0, 0];
      if (f.what === 'road') {
        const segs = []; gg.roads.forEach((o, e) => { if (o === f.p) { const [a, b] = gg.board.edges[e]; segs.push([vertexXY(gg, a), vertexXY(gg, b)]); } });
        let sx = 0, sy = 0;
        for (const [A, B] of segs) {
          const ln = el('line', { x1: A[0], y1: A[1], x2: B[0], y2: B[1], stroke: '#ffd43b', 'stroke-width': 9, 'stroke-linecap': 'round', opacity: 0 }, L);
          anim(ln, [{ opacity: 0 }, { opacity: 1 }, { opacity: .6 }], 300); stars(L, B[0], B[1], 3, '#ffd43b', 10); sx += (A[0] + B[0]) / 2; sy += (A[1] + B[1]) / 2; await sleep(90);
        }
        if (segs.length) mid = [sx / segs.length, sy / segs.length];
      } else { const r = robberXY(gg); mid = [r[0], r[1] - 40]; }
      const b = el('g', {}, L);
      b.innerHTML = f.what === 'road'
        ? '<g transform="scale(1.5)"><path d="M0 -18 L15 -10 V6 Q15 16 0 22 Q-15 16 -15 6 V-10 Z" fill="#f5b942" stroke="#5a3a10" stroke-width="2"/><path d="M-8 8 L-2 -8 M2 -8 L8 8" stroke="#5a3a10" stroke-width="2.4" stroke-linecap="round"/><path d="M0 -6 V-2 M0 2 V6" stroke="#fff" stroke-width="1.6"/></g>'
        : '<g transform="scale(1.5)"><path d="M0 -18 L15 -10 V6 Q15 16 0 22 Q-15 16 -15 6 V-10 Z" fill="#f5b942" stroke="#5a3a10" stroke-width="2"/><path d="M-7 9 L7 -9 M7 9 L-7 -9" stroke="#e6e9ee" stroke-width="2.6" stroke-linecap="round"/><path d="M-4 5 L-8 1 M4 5 L8 1" stroke="#5a3a10" stroke-width="2"/></g>';
      await anim(b, [{ transform: tr(mid[0], mid[1], 'scale(0)') }, { transform: tr(mid[0], mid[1] - 20, 'scale(1.3)') }], 400, { easing: 'cubic-bezier(.2,1.4,.5,1)' });
      stars(L, mid[0], mid[1] - 20, 10, '#ffd43b', 22);
      await sleep(500);
      const ov = overlay(); const a = boardScr(mid[0], mid[1] - 20), to = playerScr(f.p, true);
      b.remove();
      if (ov) {
        const k = zk(ov), d = document.createElement('div'); d.className = 'ifx-badge'; d.innerHTML = `<svg viewBox="-24 -30 48 56">${b.innerHTML}</svg>`; ov.appendChild(d);
        const kf = []; for (let i = 0; i <= 12; i++) { const t = i / 12; kf.push({ transform: `translate(${((a[0] + (to[0] - a[0]) * t) / k - 20).toFixed(1)}px,${((a[1] + (to[1] - a[1]) * t - Math.sin(t * Math.PI) * 80) / k - 24).toFixed(1)}px) scale(${(1 - .4 * t).toFixed(2)})` }); }
        await anim(d, kf, 850); d.remove(); pulse(to);
      }
      await anim(L, [{ opacity: 1 }, { opacity: 0 }], 300); L.remove();
    });
  }

  // Sieg: Feuerwerk über der Insel, Krone für den Gewinner
  function win(g, p) {
    if (reduced()) return;
    const id = g.id;
    (async () => {
      const L = el('g', {}, fxL()), H = S.home, cols = ['#ffd43b', '#ff4d5e', '#5ec8f2', '#7ee08a', '#b38cff'];
      for (let i = 0; i < 9 && live(id); i++) {
        const x = H.x + H.w * rnd(.15, .85), y = H.y + H.h * rnd(.12, .5), col = cols[i % cols.length];
        const r = el('circle', { r: 5, fill: col }, L);
        anim(r, [{ transform: tr(x * .4, H.y + H.h) }, { transform: tr(x, y) }], 550, { easing: 'ease-out' }).then(() => { r.remove(); for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, s = el('circle', { r: 4, fill: col }, L); anim(s, [{ transform: tr(x, y), opacity: 1 }, { transform: tr(x + Math.cos(a) * 75, y + Math.sin(a) * 75 + 20), opacity: 0 }], 900, { easing: 'ease-out' }).then(() => s.remove()); } });
        await sleep(280);
      }
      const ov = overlay();
      if (ov && p != null && p >= 0) {
        const k = zk(ov), to = playerScr(p, true), c = document.createElement('div'); c.className = 'ifx-crown';
        c.innerHTML = '<svg viewBox="-20 -18 40 30"><path d="M-16 8 L-18 -10 L-8 -2 L0 -14 L8 -2 L18 -10 L16 8 Z" fill="#f5b942" stroke="#5a3a10" stroke-width="2"/><circle cx="0" cy="-14" r="2.5" fill="#ff4d5e"/></svg>'; ov.appendChild(c);
        await anim(c, [{ transform: `translate(${to[0] / k - 24}px,${to[1] / k - 160}px) scale(1.6)`, opacity: 0 }, { transform: `translate(${to[0] / k - 24}px,${to[1] / k - 56}px) scale(1)`, opacity: 1 }], 800, { easing: 'cubic-bezier(.2,1.3,.5,1)' });
        await sleep(2200); await anim(c, [{ opacity: 1 }, { opacity: 0 }], 400); c.remove();
      }
      L.remove();
    })();
  }

  window.IFX = { state: () => ({ depth, hidden: document.hidden, reduced: reduced() }), harvest, robber, steal, road, settle, city, trade, knight, monopoly, award, win };
})();
