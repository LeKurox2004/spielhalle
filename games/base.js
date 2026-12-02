'use strict';
// Gemeinsame Basis für rundenbasierte Brettspiele (Zeitlimit, Log, Rauswurf-Schutz)

const TIMES = [[0, '∞'], [15, '15s'], [30, '30s'], [60, '1 min'], [120, '2 min']];

class BaseGame {
  constructor(seats, settings, colors) {
    this.id = Math.random().toString(36).slice(2, 10);
    this.settings = settings;
    const order = [...seats];
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    this.players = order.map((s, i) => ({ pid: s.pid, name: s.name, color: colors[i % colors.length] }));
    this.cur = Math.floor(Math.random() * this.players.length);
    this.phase = 'play';
    this.winner = null;
    this.log = []; this.fx = [];
    this.turn = 1;
    this.T = (settings.turnTime | 0) * 1000;
    this.deadline = null; this.offlineSince = null;
  }
  addLog(p, m) { this.log.push({ p, m, ts: Date.now() }); if (this.log.length > 200) this.log.splice(0, 50); }
  setDeadline() { this.deadline = this.T ? Date.now() + this.T : null; }
  nextPlayer(i = this.cur) { return (i + 1) % this.players.length; }
  beginTurn(i) {
    this.cur = i; this.turn++;
    this.setDeadline();
    this.fx.push({ k: 'turn', p: i });
  }
  finish(winner) {
    this.phase = 'ended'; this.deadline = null; this.winner = winner;
    this.fx.push({ k: 'win', ...winner });
    if (winner.draw) this.addLog(null, 'Unentschieden!');
    else this.addLog(winner.p, 'gewinnt!');
  }
  act(p, m) {
    if (!(Number.isInteger(p) && p >= 0 && p < this.players.length)) return 'Du schaust nur zu';
    if (this.phase === 'ended') return 'Das Spiel ist vorbei';
    const f = this['a_' + m.a];
    if (typeof f !== 'function') return 'Unbekannte Aktion';
    return f.call(this, p, m || {}) || null;
  }
  tick(now, online) {
    if (this.phase === 'ended') return false;
    let due = this.deadline && now >= this.deadline;
    if (!due) {
      if (!online(this.players[this.cur].pid)) {
        this.offlineSince = this.offlineSince || now;
        if (now - this.offlineSince > 20000) due = true;
      } else this.offlineSince = null;
    }
    if (!due) return false;
    this.offlineSince = null;
    this.timeout();
    return true;
  }
  fxFor() { return this.fx; }
  baseView(i, online) {
    return {
      id: this.id, me: i, cur: this.cur, phase: this.phase, winner: this.winner, turn: this.turn,
      deadline: this.deadline, T: this.T, log: this.log.slice(-80),
      players: this.players.map(p => ({ name: p.name, color: p.color, online: online(p.pid) })),
    };
  }
}

// Einstellungen anhand einer Beschreibung prüfen
function sanitizeBySpec(spec, cur, input) {
  const s = { ...cur };
  for (const it of spec) {
    const v = input[it.key];
    if (it.type === 'seg' && it.options.some(o => o[0] === v)) s[it.key] = v;
    if (it.type === 'step' && Number.isInteger(v) && v >= it.min && v <= it.max) s[it.key] = v;
  }
  return s;
}

module.exports = { BaseGame, sanitizeBySpec, TIMES };
