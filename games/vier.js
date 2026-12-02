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

module.exports = {
  id: 'vier', name: 'Vier in einer Reihe', tag: '2 Spieler', minPlayers: 2, maxPlayers: 2, cats: ['klassiker', 'brett', 'duo'],
  Game, SETTINGS,
  defaultSettings: () => ({ size: '7x6', need: 4, turnTime: 30 }),
  sanitize: (cur, input) => sanitizeBySpec(SETTINGS, cur, input),
};
