'use strict';
// Vier in einer Reihe
const { BaseGame, sanitizeBySpec, TIMES } = require('./base');

const SIZES = { '7x6': [7, 6], '8x7': [8, 7], '9x7': [9, 7], '10x8': [10, 8] };
const SETTINGS = [
  { key: 'size', label: 'Brett', type: 'seg', options: [['7x6', '7 × 6'], ['8x7', '8 × 7'], ['9x7', '9 × 7'], ['10x8', '10 × 8']] },
  { key: 'need', label: 'Reihe', type: 'seg', options: [[4, '4'], [5, '5']] },
  { key: 'turnTime', label: 'Zugzeit', type: 'seg', options: TIMES },
];
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];

class Game extends BaseGame {
  constructor(seats, settings) {
    super(seats, settings, ['#ff4d5e', '#ffc43d']);
    [this.cols, this.rows] = SIZES[settings.size] || SIZES['7x6'];
    this.need = settings.need === 5 ? 5 : 4;
    this.grid = Array.from({ length: this.cols }, () => []); // grid[c] = Spalte von unten nach oben
    this.moves = 0;
    this.last = null;
    this.setDeadline();
    this.addLog(this.cur, 'beginnt');
    this.fx.push({ k: 'turn', p: this.cur });
  }
  cell(c, r) { return c >= 0 && c < this.cols && r >= 0 && r < this.rows ? this.grid[c][r] : undefined; }
  a_drop(p, { c }) {
    if (p !== this.cur) return 'Du bist nicht dran';
    c = c | 0;
    if (c < 0 || c >= this.cols) return 'Ungültige Spalte';
    if (this.grid[c].length >= this.rows) return 'Spalte ist voll';
    const r = this.grid[c].length;
    this.grid[c].push(p);
    this.moves++;
    this.last = { c, r };
    this.fx.push({ k: 'drop', c, r, p });
    const line = this.lineAt(c, r, p);
    if (line) { this.finish({ p, line }); return null; }
    if (this.moves >= this.cols * this.rows) { this.finish({ draw: true }); return null; }
    this.beginTurn(this.nextPlayer());
    return null;
  }
  lineAt(c, r, p) {
    for (const [dc, dr] of DIRS) {
      const line = [[c, r]];
      for (const s of [1, -1]) {
        let x = c + dc * s, y = r + dr * s;
        while (this.cell(x, y) === p) { line.push([x, y]); x += dc * s; y += dr * s; }
      }
      if (line.length >= this.need) return line;
    }
    return null;
  }
  timeout() {
    const free = [];
    for (let c = 0; c < this.cols; c++) if (this.grid[c].length < this.rows) free.push(c);
    this.addLog(this.cur, 'Zeit abgelaufen – Zufallszug');
    this.a_drop(this.cur, { c: free[Math.floor(Math.random() * free.length)] });
  }
  view(i, online) {
    return { ...this.baseView(i, online), cols: this.cols, rows: this.rows, need: this.need, grid: this.grid, last: this.last };
  }
}

// ---------- Bot ----------
function botMove(g, me, level) {
  const C = g.cols, R = g.rows, N = g.need, op = 1 - me;
  const grid = g.grid.map(c => c.slice());
  const at = (c, r) => (c >= 0 && c < C && r >= 0 && r < R) ? grid[c][r] : undefined;
  const free = () => { const o = []; for (let c = 0; c < C; c++) if (grid[c].length < R) o.push(c); return o; };
  const order = cs => cs.sort((a, b) => Math.abs(a - (C - 1) / 2) - Math.abs(b - (C - 1) / 2));
  const winsAt = (c, p) => {
    const r = grid[c].length;
    for (const [dc, dr] of DIRS) {
      let n = 1;
      for (const s of [1, -1]) { let x = c + dc * s, y = r + dr * s; while (at(x, y) === p) { n++; x += dc * s; y += dr * s; } }
      if (n >= N) return true;
    }
    return false;
  };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const moves = free();
  const winning = moves.filter(c => winsAt(c, me));
  const blocking = moves.filter(c => winsAt(c, op));
  if (level === 'easy') {
    if (winning.length && Math.random() < 0.6) return winning[0];
    if (blocking.length && Math.random() < 0.3) return blocking[0];
    return pick(moves);
  }
  if (winning.length) return winning[0];
  if (blocking.length) return blocking[0];
  // Züge, nach denen der Gegner direkt darüber gewinnen kann, meiden
  const safe = moves.filter(c => { if (grid[c].length + 1 >= R) return true; grid[c].push(me); const bad = winsAt(c, op); grid[c].pop(); return !bad; });
  if (level === 'medium') return pick(safe.length ? safe : moves);

  // Bewertung: alle Fenster der Länge N
  const W = [0, 1, 6, 40, 300, 2000];
  function score() {
    let s = 0;
    for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) for (const [dc, dr] of DIRS) {
      const ec = c + dc * (N - 1), er = r + dr * (N - 1);
      if (ec < 0 || ec >= C || er < 0 || er >= R) continue;
      let a = 0, b = 0;
      for (let k = 0; k < N; k++) { const v = grid[c + dc * k][r + dr * k]; if (v === me) a++; else if (v === op) b++; }
      if (a && !b) s += W[Math.min(a, 5)]; else if (b && !a) s -= W[Math.min(b, 5)] * 1.15;
    }
    const mid = Math.floor(C / 2);
    for (let r = 0; r < grid[mid].length; r++) s += grid[mid][r] === me ? 3 : -3;
    return s;
  }
  const deadline = Date.now() + (level === 'expert' ? 450 : 1e9);
  let timeUp = false;
  function search(depth, alpha, beta, turn) {
    if (Date.now() > deadline) { timeUp = true; return 0; }
    const ms = order(free());
    if (!ms.length) return 0;
    if (depth === 0) return score();
    const p = turn ? me : op;
    let best = turn ? -Infinity : Infinity;
    for (const c of ms) {
      if (winsAt(c, p)) return turn ? 1e6 + depth : -1e6 - depth;
      grid[c].push(p);
      const v = search(depth - 1, alpha, beta, !turn);
      grid[c].pop();
      if (turn) { if (v > best) best = v; if (best > alpha) alpha = best; }
      else { if (v < best) best = v; if (best < beta) beta = best; }
      if (alpha >= beta) break;
    }
    return best;
  }
  const candidates = order(safe.length ? safe : moves);
  let bestMove = candidates[0];
  const maxDepth = level === 'expert' ? 10 : 4;
  for (let d = level === 'expert' ? 2 : 4; d <= maxDepth; d++) {
    let best = -Infinity, bm = candidates[0];
    for (const c of candidates) {
      grid[c].push(me);
      const v = search(d - 1, -Infinity, Infinity, false) + (Math.random() * 0.5);
      grid[c].pop();
      if (timeUp) break;
      if (v > best) { best = v; bm = c; }
    }
    if (timeUp) break;
    bestMove = bm;
    if (best > 9e5) break;
  }
  return bestMove;
}
const bot = {
  needs: (g, i) => g.phase !== 'ended' && g.cur === i,
  act: (g, i, level) => ({ a: 'drop', c: botMove(g, i, level) }),
};

module.exports = {
  bot,
  id: 'vier', local: true, name: 'Vier in einer Reihe', aliases: ["4 gewinnt","Vier gewinnt","Viergewinnt","Connect Four","4 in einer Reihe"], tag: '2 Spieler', minPlayers: 2, maxPlayers: 2, cats: ['klassiker', 'brett', 'duo'],
  Game, SETTINGS,
  defaultSettings: () => ({ size: '7x6', need: 4, turnTime: 30 }),
  sanitize: (cur, input) => sanitizeBySpec(SETTINGS, cur, input),
};
