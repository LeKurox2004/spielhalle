'use strict';
// Ludo (Regeln wie „Mensch ärgere dich nicht“)
// Figurposition relativ zum eigenen Startfeld: -1 = Haus, 0..39 = Laufbahn, 40..43 = Ziel
const { BaseGame, sanitizeBySpec, TIMES } = require('./base');

const SEAT_COLORS = ['#ff4d5e', '#3e8ef7', '#2fbf71', '#ffc43d'];
const SEATS_FOR = { 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] };
const SETTINGS = [
  { key: 'capture', label: 'Schlagzwang', type: 'seg', options: [['off', 'Aus'], ['on', 'An']] },
  { key: 'turnTime', label: 'Zugzeit', type: 'seg', options: TIMES },
];

class Game extends BaseGame {
  constructor(seats, settings) {
    super(seats, settings, SEAT_COLORS);
    const sl = SEATS_FOR[this.players.length];
    this.players.forEach((p, i) => { p.seat = sl[i]; p.color = SEAT_COLORS[p.seat]; p.pieces = [-1, -1, -1, -1]; });
    this.forceCapture = settings.capture === 'on';
    this.die = null; this.moves = []; this.tries = 3;
    this.beginTurn(this.cur);
    this.turn = 1;
    this.addLog(this.cur, 'beginnt');
  }
  abs(p, rel) { return (this.players[p].seat * 10 + rel) % 40; }
  occupant(p, rel) {
    const a = this.abs(p, rel);
    for (let q = 0; q < this.players.length; q++) {
      if (q === p) continue;
      const j = this.players[q].pieces.findIndex(r => r >= 0 && r <= 39 && this.abs(q, r) === a);
      if (j >= 0) return { p: q, i: j };
    }
    return null;
  }
  tryMove(p, i, d) {
    const pcs = this.players[p].pieces, from = pcs[i];
    if (from < 0) return null;
    const to = from + d;
    if (to > 43) return null;
    if (pcs.some((r, k) => k !== i && r === to)) return null;
    for (let k = Math.max(from + 1, 40); k < to; k++) if (pcs.includes(k)) return null; // im Ziel nicht überspringen
    return { i, from, to, capture: to <= 39 ? this.occupant(p, to) : null };
  }
  legal(p, d) {
    const pcs = this.players[p].pieces;
    const home = pcs.findIndex(r => r < 0);
    const onStart = pcs.findIndex(r => r === 0);
    if (d === 6 && home >= 0 && onStart < 0) return [{ i: home, from: -1, to: 0, capture: this.occupant(p, 0) }];
    if (home >= 0 && onStart >= 0) { const m = this.tryMove(p, onStart, d); if (m) return [m]; }
    let ms = pcs.map((_, i) => this.tryMove(p, i, d)).filter(Boolean);
    if (this.forceCapture && ms.some(m => m.capture)) ms = ms.filter(m => m.capture);
    return ms;
  }
  canMoveWithoutSix(p) {
    for (let d = 1; d <= 5; d++) if (this.players[p].pieces.some((_, i) => this.tryMove(p, i, d))) return true;
    return false;
  }
  beginTurn(i) {
    super.beginTurn(i);
    this.phase = 'roll'; this.die = null; this.moves = [];
    this.tries = this.canMoveWithoutSix(i) ? 1 : 3;
  }
  a_roll(p) {
    if (p !== this.cur || this.phase !== 'roll') return 'Nicht jetzt';
    const d = 1 + Math.floor(Math.random() * 6);
    this.die = d; this.tries--;
    const ms = this.legal(p, d);
    this.fx.push({ k: 'roll', p, d });
    if (ms.length) { this.phase = 'move'; this.moves = ms; return null; }
    if (this.tries > 0) { this.addLog(p, `würfelt ${d}`); return null; }
    this.addLog(p, `würfelt ${d} – kein Zug möglich`);
    this.beginTurn(this.nextPlayer());
    return null;
  }
  a_move(p, { i }) {
    if (p !== this.cur || this.phase !== 'move') return 'Nicht jetzt';
    const m = this.moves.find(x => x.i === i);
    if (!m) return 'Diese Figur kann nicht ziehen';
    const pl = this.players[p];
    pl.pieces[m.i] = m.to;
    if (m.capture) {
      this.players[m.capture.p].pieces[m.capture.i] = -1;
      this.addLog(p, `schlägt ${this.players[m.capture.p].name}`);
    }
    this.fx.push({ k: 'move', p, ...m });
    if (m.to >= 40 && m.from < 40) this.addLog(p, 'bringt eine Figur ins Ziel');
    if (pl.pieces.every(r => r >= 40)) { this.finish({ p }); return null; }
    if (this.die === 6) {
      this.phase = 'roll'; this.moves = []; this.die = 6;
      this.tries = this.canMoveWithoutSix(p) ? 1 : 3;
      this.setDeadline();
      this.fx.push({ k: 'again', p });
      return null;
    }
    this.beginTurn(this.nextPlayer());
    return null;
  }
  timeout() {
    const c = this.cur;
    if (this.phase === 'roll') this.a_roll(c);
    else if (this.phase === 'move') {
      const m = this.moves.find(x => x.capture) || this.moves[Math.floor(Math.random() * this.moves.length)];
      this.a_move(c, { i: m.i });
    }
    if (this.cur === c && this.phase !== 'ended') this.deadline = Date.now() + 600; // automatisch weiter
  }
  view(i, online) {
    const v = this.baseView(i, online);
    v.players.forEach((p, k) => { p.seat = this.players[k].seat; p.pieces = this.players[k].pieces; p.goal = this.players[k].pieces.filter(r => r >= 40).length; });
    return { ...v, die: this.die, tries: this.tries, moves: i === this.cur ? this.moves : [], forceCapture: this.forceCapture };
  }
}

module.exports = {
  id: 'ludo', name: 'Ludo', tag: '2–4 Spieler', minPlayers: 2, maxPlayers: 4, cats: ['klassiker', 'brett', 'gruppe'],
  Game, SETTINGS,
  defaultSettings: () => ({ capture: 'off', turnTime: 30 }),
  sanitize: (cur, input) => sanitizeBySpec(SETTINGS, cur, input),
};
