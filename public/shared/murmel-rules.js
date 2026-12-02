// Murmelschub – Zugregeln (gemeinsam für Server und Browser)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MurmelRules = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const D = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  const R = 4;
  const key = (q, r) => q + ',' + r;
  const parse = k => k.split(',').map(Number);
  const onBoard = (q, r) => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= R;
  const add = ([q, r], d, n = 1) => [q + D[d][0] * n, r + D[d][1] * n];

  function cells() {
    const o = [];
    for (let q = -R; q <= R; q++) for (let r = -R; r <= R; r++) if (onBoard(q, r)) o.push([q, r]);
    return o;
  }
  function setup(layout) {
    const b = {};
    const put = (p, r, qs) => qs.forEach(q => { b[key(q, r)] = p; });
    if (layout === 'daisy') {
      put(1, -4, [0, 1]); put(1, -3, [-1, 0, 1]); put(1, -2, [-1, 0]);
      put(0, -4, [3, 4]); put(0, -3, [2, 3, 4]); put(0, -2, [2, 3]);
      put(0, 2, [-3, -2]); put(0, 3, [-4, -3, -2]); put(0, 4, [-4, -3]);
      put(1, 2, [0, 1]); put(1, 3, [-1, 0, 1]); put(1, 4, [-1, 0]);
    } else {
      put(0, 4, [-4, -3, -2, -1, 0]); put(0, 3, [-4, -3, -2, -1, 0, 1]); put(0, 2, [-2, -1, 0]);
      put(1, -4, [0, 1, 2, 3, 4]); put(1, -3, [-1, 0, 1, 2, 3, 4]); put(1, -2, [0, 1, 2]);
    }
    return b;
  }
  // Liegt die Auswahl in einer Linie? Gibt Achse (0..2) zurück, -1 bei Einzelmurmel, null wenn ungültig
  function lineAxis(sel) {
    if (sel.length === 1) return -1;
    if (sel.length > 3) return null;
    const set = new Set(sel.map(c => key(...c)));
    for (let a = 0; a < 3; a++) {
      // vom Element ohne Vorgänger entlang der Achse laufen
      const start = sel.find(c => !set.has(key(...add(c, (a + 3) % 6))));
      if (!start) continue;
      let ok = true, c = start;
      for (let i = 1; i < sel.length; i++) { c = add(c, a); if (!set.has(key(...c))) { ok = false; break; } }
      if (ok) return a;
    }
    return null;
  }
  // Prüft einen Zug. Ergebnis: null (ungültig) oder { push, off }
  function check(board, p, sel, dir) {
    if (!Array.isArray(sel) || !sel.length || sel.length > 3 || !(dir >= 0 && dir < 6)) return null;
    const keys = sel.map(c => key(...c));
    if (new Set(keys).size !== keys.length) return null;
    if (sel.some(c => !onBoard(...c) || board[key(...c)] !== p)) return null;
    const axis = lineAxis(sel);
    if (axis === null) return null;
    const set = new Set(keys);
    const inline = axis === -1 || dir % 3 === axis;
    if (inline) {
      const lead = sel.find(c => !set.has(key(...add(c, dir))));
      let x = add(lead, dir), opp = 0;
      while (onBoard(...x) && board[key(...x)] !== undefined && board[key(...x)] !== p) { opp++; x = add(x, dir); }
      if (onBoard(...x) && board[key(...x)] === p) return null;
      if (opp === 0) return onBoard(...x) ? { push: 0, off: false, lead } : null;
      if (opp >= sel.length) return null;
      return { push: opp, off: !onBoard(...x), lead };
    }
    for (const c of sel) {
      const t = add(c, dir);
      if (!onBoard(...t) || board[key(...t)] !== undefined) return null;
    }
    return { push: 0, off: false };
  }
  // Führt einen geprüften Zug aus, gibt neues Brett + Anzahl rausgeschobener Murmeln zurück
  function apply(board, p, sel, dir, res) {
    const nb = { ...board };
    const moving = sel.map(c => ({ c, o: p }));
    if (res.push) for (let k = 1; k <= res.push; k++) { const c = add(res.lead, dir, k); moving.push({ c, o: board[key(...c)] }); }
    moving.forEach(m => { delete nb[key(...m.c)]; });
    let out = 0;
    const moved = [];
    moving.forEach(m => {
      const t = add(m.c, dir);
      if (onBoard(...t)) { nb[key(...t)] = m.o; moved.push({ from: m.c, to: t, o: m.o }); }
      else { out++; moved.push({ from: m.c, to: null, o: m.o }); }
    });
    return { board: nb, out, moved };
  }
  function anyMove(board, p) {
    const mine = Object.keys(board).filter(k => board[k] === p).map(parse);
    for (const c of mine) for (let d = 0; d < 6; d++) if (check(board, p, [c], d)) return { sel: [c], dir: d };
    return null;
  }
  function randomMove(board, p) {
    const mine = Object.keys(board).filter(k => board[k] === p).map(parse);
    const opts = [];
    for (const c of mine) for (let a = 0; a < 3; a++) for (let n = a === 0 ? 1 : 2; n <= 3; n++) {
      const sel = []; for (let i = 0; i < n; i++) sel.push(add(c, a, i));
      for (let d = 0; d < 6; d++) { const r = check(board, p, sel, d); if (r) opts.push({ sel, dir: d, r }); }
    }
    const pushes = opts.filter(o => o.r.off);
    const pool = pushes.length ? pushes : opts;
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
  }
  return { D, R, key, parse, onBoard, add, cells, setup, lineAxis, check, apply, anyMove, randomMove };
});
