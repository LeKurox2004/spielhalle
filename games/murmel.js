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

module.exports = {
  id: 'murmel', name: 'Murmelschub', tag: '2 Spieler', minPlayers: 2, maxPlayers: 2, cats: ['klassiker', 'brett', 'duo'],
  Game, SETTINGS,
  defaultSettings: () => ({ layout: 'classic', target: 6, turnTime: 60 }),
  sanitize: (cur, input) => sanitizeBySpec(SETTINGS, cur, input),
};
