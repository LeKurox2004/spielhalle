'use strict';
// Murmelschub (Regeln wie Abalone)
const path = require('path');
const { BaseGame, sanitizeBySpec, TIMES } = require('./base');
const M = require(path.join(__dirname, '..', 'public', 'shared', 'murmel-rules.js'));

const SETTINGS = [
  { key: 'layout', label: 'Aufstellung', type: 'seg', options: [['classic', 'Klassisch'], ['daisy', 'Gänseblümchen']] },
  { key: 'target', label: 'Rausschieben zum Sieg', type: 'seg', options: [[3, '3'], [4, '4'], [5, '5'], [6, '6']] },
  { key: 'turnTime', label: 'Zugzeit', type: 'seg', options: TIMES },
];

class Game extends BaseGame {
  constructor(seats, settings) {
    super(seats, settings, ['#f3efe6', '#2a2e38']);
    this.board = M.setup(settings.layout);
    this.target = [3, 4, 5, 6].includes(settings.target) ? settings.target : 6;
    this.out = [0, 0]; // wie viele Murmeln Spieler i rausgeschoben hat
    this.cur = 0; // Weiß beginnt
    this.last = null;
    this.setDeadline();
    this.addLog(0, 'beginnt (Weiß)');
    this.fx.push({ k: 'turn', p: 0 });
  }
  a_move(p, { sel, dir }) {
    if (p !== this.cur) return 'Du bist nicht dran';
    if (!Array.isArray(sel)) return 'Ungültiger Zug';
    sel = sel.slice(0, 3).map(c => [c[0] | 0, c[1] | 0]);
    dir = dir | 0;
    const r = M.check(this.board, p, sel, dir);
    if (!r) return 'Dieser Zug geht nicht';
    const res = M.apply(this.board, p, sel, dir, r);
    this.board = res.board;
    this.last = { moved: res.moved, dir };
    this.fx.push({ k: 'move', p, moved: res.moved, push: r.push, out: res.out });
    if (res.out) {
      this.out[p] += res.out;
      this.addLog(p, `schiebt eine Murmel raus (${this.out[p]}/${this.target})`);
      if (this.out[p] >= this.target) { this.finish({ p }); return null; }
    }
    const o = 1 - p;
    if (!M.anyMove(this.board, o)) { this.finish({ p }); return null; }
    this.beginTurn(o);
    return null;
  }
  timeout() {
    const m = M.randomMove(this.board, this.cur);
    this.addLog(this.cur, 'Zeit abgelaufen – Zufallszug');
    if (m) this.a_move(this.cur, { sel: m.sel, dir: m.dir });
    else this.beginTurn(1 - this.cur);
  }
  view(i, online) {
    const v = this.baseView(i, online);
    v.players.forEach((p, k) => { p.out = this.out[k]; p.left = Object.values(this.board).filter(x => x === k).length; });
    return { ...v, board: this.board, target: this.target, last: this.last };
  }
}

// ---------- Bot ----------
function allMoves(board, p) {
  const out = [];
  for (const k of Object.keys(board)) {
    if (board[k] !== p) continue;
    const c = M.parse(k);
    for (let a = 0; a < 3; a++) for (let n = a === 0 ? 1 : 2; n <= 3; n++) {
      const sel = []; for (let i = 0; i < n; i++) sel.push(M.add(c, a, i));
      for (let d = 0; d < 6; d++) { const r = M.check(board, p, sel, d); if (r) out.push({ sel, dir: d, r }); }
    }
  }
  return out;
}
const hexDist = ([q, r]) => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
function evaluate(board, me) {
  let s = 0;
  for (const [k, o] of Object.entries(board)) {
    const c = M.parse(k), sign = o === me ? 1 : -1;
    s += sign * 1000;                       // Murmeln auf dem Brett
    s += sign * (4 - hexDist(c)) * 12;      // Mitte ist stark, Rand gefährlich
    if (hexDist(c) === 4) s -= sign * 10;
    for (let d = 0; d < 3; d++) { const n = M.add(c, d); if (board[M.key(...n)] === o) s += sign * 3; } // Zusammenhalt
  }
  return s;
}
function botMove(g, me, level) {
  const op = 1 - me;
  const moves = allMoves(g.board, me);
  if (!moves.length) return null;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  if (level === 'easy') {
    const outs = moves.filter(m => m.r.off);
    return outs.length && Math.random() < 0.35 ? pick(outs) : pick(moves);
  }
  const after = (board, p, m) => M.apply(board, p, m.sel, m.dir, m.r).board;
  const ranked = (board, p, ms) => ms.map(m => { const b = after(board, p, m); return { m, b, s: evaluate(b, me) * (p === me ? 1 : -1) }; })
    .sort((x, y) => y.s - x.s);
  const first = ranked(g.board, me, moves);
  if (level === 'medium') { const top = first.filter(x => x.s >= first[0].s - 8); return pick(top).m; }
  // Schwer: 2 Züge (ich, Gegner); Experte: 3 Züge (ich, Gegner, ich)
  const beam1 = first.slice(0, level === 'expert' ? 14 : 22);
  // Zeitlimit: der Gratis-Server ist langsam – lieber etwas weniger tief rechnen als alle anderen Runden aufhalten
  const until = Date.now() + (level === 'expert' ? 350 : 250);
  let best = null, bestV = -Infinity;
  for (const a of beam1) {
    if (Date.now() > until && best) break;
    let cut = false;
    const replies = ranked(a.b, op, allMoves(a.b, op));
    let worst = Infinity;
    if (!replies.length) worst = 1e9;
    const beam2 = level === 'expert' ? replies.slice(0, 8) : replies;
    for (const r of beam2) {
      if (Date.now() > until && best) { cut = true; break; }
      let v;
      if (level === 'expert') {
        const mine = allMoves(r.b, me);
        v = -Infinity;
        for (const m of mine) { const e = evaluate(after(r.b, me, m), me); if (e > v) v = e; }
        if (!mine.length) v = evaluate(r.b, me);
      } else v = evaluate(r.b, me);
      if (v < worst) worst = v;
    }
    if (cut) break; // halb gerechnete Züge nicht nehmen
    worst += Math.random();
    if (worst > bestV) { bestV = worst; best = a.m; }
  }
  return best || first[0].m;
}
const bot = {
  needs: (g, i) => g.phase !== 'ended' && g.cur === i,
  act: (g, i, level) => { const m = botMove(g, i, level); return m ? { a: 'move', sel: m.sel, dir: m.dir } : null; },
};

module.exports = {
  bot,
  id: 'murmel', local: true, aliases: ["Abalone"], name: 'Murmelschub', tag: '2 Spieler', minPlayers: 2, maxPlayers: 2, cats: ['klassiker', 'brett', 'duo'],
  Game, SETTINGS,
  defaultSettings: () => ({ layout: 'classic', target: 6, turnTime: 60 }),
  sanitize: (cur, input) => sanitizeBySpec(SETTINGS, cur, input),
};
