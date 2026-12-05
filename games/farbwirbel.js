'use strict';
// Farbwirbel – Ablege-Kartenspiel (Farbe oder Zahl bedienen, Aktionskarten, „Letzte Karte!“ rufen)
const { BaseGame, sanitizeBySpec, TIMES } = require('./base');

const COLORS = ['r', 'y', 'g', 'b'];
const COL_DE = { r: 'Rot', y: 'Gelb', g: 'Grün', b: 'Blau' };
const VAL_DE = { skip: 'Aussetzen', rev: 'Richtungswechsel', d2: '+2', wild: 'Farbwahl', w4: 'Farbwahl +4' };
const SETTINGS = [
  { key: 'hand', label: 'Startkarten', type: 'seg', options: [[5, '5'], [7, '7'], [10, '10']] },
  { key: 'stack', label: '+2 / +4 stapeln', type: 'seg', options: [['on', 'Erlaubt'], ['off', 'Aus']] },
  { key: 'call', label: '„Letzte Karte!“ rufen', type: 'seg', options: [['on', 'Pflicht'], ['off', 'Aus']] },
  { key: 'finish', label: 'Beenden', type: 'seg', options: [['num', 'Nur mit Zahl'], ['any', 'Mit jeder Karte']] },
  { key: 'turnTime', label: 'Zugzeit', type: 'seg', options: TIMES },
];
const PCOL = ['#ff5a5f', '#3e8ef7', '#2fbf8f', '#ffc23d', '#b06bff', '#ff8a3d', '#22c7c7', '#ff6fb5', '#9bd14f', '#8aa1b7', '#e0c3a0', '#7a8cff'];

function makeDeck(copies) {
  const d = []; let id = 0;
  for (let k = 0; k < copies; k++) {
    for (const c of COLORS) {
      d.push({ id: id++, c, v: '0' });
      for (const v of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', 'd2']) { d.push({ id: id++, c, v }); d.push({ id: id++, c, v }); }
    }
    for (let i = 0; i < 4; i++) { d.push({ id: id++, c: 'w', v: 'wild' }); d.push({ id: id++, c: 'w', v: 'w4' }); }
  }
  return d;
}
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const cardName = c => c.c === 'w' ? VAL_DE[c.v] : `${COL_DE[c.c]} ${VAL_DE[c.v] || c.v}`;

class Game extends BaseGame {
  constructor(seats, settings) {
    super(seats, settings, PCOL);
    const n = this.players.length;
    this.handSize = [5, 7, 10].includes(settings.hand) ? settings.hand : 7;
    this.stacking = settings.stack !== 'off';
    this.callRule = settings.call !== 'off';
    // Mit einer Sonderkarte (Aktion oder Farbwahl) darf man nicht beenden
    this.numFinish = settings.finish !== 'any';
    this.deck = shuffle(makeDeck(Math.max(1, Math.ceil(n * this.handSize / 60))));
    this.discard = [];
    this.players.forEach(p => { p.hand = []; });
    for (let k = 0; k < this.handSize; k++) for (const p of this.players) p.hand.push(this.deck.pop());
    // erste Karte: eine Zahl
    let top;
    do { top = this.deck.pop(); if (!/^\d$/.test(top.v)) { this.deck.unshift(top); top = null; } } while (!top);
    this.discard.push(top);
    this.color = top.c;
    this.dir = 1;
    this.stack = 0;          // offene Strafkarten (+2/+4)
    this.drawn = null;       // gerade gezogene, spielbare Karte
    this.vuln = null;        // { p, turn }: hat 1 Karte und nicht gerufen
    this.called = -1;
    this.catchTried = new Set();
    this.setDeadline();
    this.addLog(this.cur, 'beginnt');
    this.fx.push({ k: 'turn', p: this.cur });
  }
  top() { return this.discard[this.discard.length - 1]; }
  step(i = this.cur, k = 1) { const n = this.players.length; return ((i + this.dir * k) % n + n) % n; }
  draw(p, n) {
    const got = [];
    for (let k = 0; k < n; k++) {
      if (!this.deck.length) {
        if (this.discard.length <= 1) break;
        const top = this.discard.pop();
        this.deck = shuffle(this.discard);
        this.discard = [top];
        this.fx.push({ k: 'shuffle' });
      }
      const c = this.deck.pop(); this.players[p].hand.push(c); got.push(c);
    }
    if (this.called === p && this.players[p].hand.length > 1) this.called = -1;
    if (this.vuln && this.vuln.p === p) this.vuln = null;
    this.fx.push({ k: 'draw', p, n: got.length });
    return got;
  }
  // letzte Karte ist eine Sonderkarte und Beenden geht nur mit einer Zahl?
  lastBlocked(c, p = this.cur) { return this.numFinish && this.players[p].hand.length === 1 && !/^\d$/.test(c.v); }
  playable(c) {
    if (this.lastBlocked(c)) return false;
    if (this.stack) return this.stacking && (c.v === this.top().v) && (c.v === 'd2' || c.v === 'w4');
    return c.c === 'w' || c.c === this.color || c.v === this.top().v;
  }
  // Ein Spieler hat gehandelt -> Rufen-Fenster des vorigen schließen
  acted(p) { if (this.vuln && this.vuln.p !== p && this.turn > this.vuln.turn) { this.vuln = null; this.catchTried.clear(); } }
  advance(skipNext) {
    this.drawn = null;
    let nx = this.step();
    if (skipNext) nx = this.step(nx);
    this.beginTurn(nx);
  }
  a_play(p, { id, color, call }) {
    if (p !== this.cur) return 'Du bist nicht dran';
    const pl = this.players[p];
    const idx = pl.hand.findIndex(c => c.id === id);
    if (idx < 0) return 'Diese Karte hast du nicht';
    const c = pl.hand[idx];
    if (this.drawn != null && this.drawn !== id) return 'Nur die gezogene Karte darf noch gespielt werden';
    if (this.lastBlocked(c, p)) return 'Mit einer Sonderkarte darfst du nicht beenden – zieh eine Karte';
    if (!this.playable(c)) return this.stack ? `Du musst ${this.stack} Karten ziehen` + (this.stacking ? ' oder stapeln' : '') : 'Passt nicht';
    if (c.c === 'w' && !COLORS.includes(color)) return 'Wähle eine Farbe';
    this.acted(p);
    pl.hand.splice(idx, 1);
    this.discard.push(c);
    this.color = c.c === 'w' ? color : c.c;
    const fxPlay = { k: 'play', p, card: c, color: this.color };
    this.fx.push(fxPlay);
    this.addLog(p, 'legt ' + cardName(c) + (c.c === 'w' ? ' → ' + COL_DE[color] : ''));
    if (!pl.hand.length) { this.finish({ p }); return null; }
    if (pl.hand.length === 1) {
      if (!this.callRule || call) { this.called = p; this.fx.push({ k: 'call', p }); this.addLog(p, 'ruft „Letzte Karte!“'); }
      else { this.vuln = { p, turn: this.turn }; this.catchTried.clear(); }
    }
    const n = this.players.length;
    let skip = false;
    if (c.v === 'skip') skip = true;
    if (c.v === 'rev') { if (n === 2) skip = true; else this.dir *= -1; this.fx.push({ k: 'rev', dir: this.dir }); }
    if (c.v === 'd2' || c.v === 'w4') {
      this.stack += c.v === 'd2' ? 2 : 4;
      if (!this.stacking) {
        const victim = this.step();
        this.draw(victim, this.stack);
        this.addLog(victim, `zieht ${this.stack} Karten`);
        this.stack = 0; skip = true;
      }
    }
    if (['skip', 'rev', 'd2', 'w4'].includes(c.v)) fxPlay.tgt = this.step(); // nächster Spieler (nach Richtungswechsel)
    fxPlay.dir = this.dir;
    this.advance(skip);
    return null;
  }
  a_draw(p) {
    if (p !== this.cur) return 'Du bist nicht dran';
    if (this.drawn != null) return 'Du hast schon gezogen';
    this.acted(p);
    if (this.stack) {
      const n = this.stack; this.stack = 0;
      this.draw(p, n);
      this.addLog(p, `zieht ${n} Karten`);
      this.advance(false);
      return null;
    }
    const [c] = this.draw(p, 1);
    if (c && this.playable(c)) { this.drawn = c.id; this.addLog(p, 'zieht eine Karte'); this.setDeadline(); return null; }
    this.addLog(p, 'zieht eine Karte');
    this.advance(false);
    return null;
  }
  a_pass(p) {
    if (p !== this.cur || this.drawn == null) return 'Nicht jetzt';
    this.advance(false);
    return null;
  }
  a_call(p) {
    if (this.players[p].hand.length > 2) return 'Erst bei einer Karte';
    if (this.vuln && this.vuln.p === p) { this.vuln = null; this.called = p; this.fx.push({ k: 'call', p }); this.addLog(p, 'ruft „Letzte Karte!“'); }
    else if (this.players[p].hand.length <= 2) { this.called = p; this.fx.push({ k: 'call', p }); }
    return null;
  }
  a_catch(p) {
    const v = this.vuln;
    if (!v || v.p === p) { this.catchTried.add(p); return 'Niemand zu erwischen'; }
    this.vuln = null; this.catchTried.clear();
    this.draw(v.p, 2);
    this.fx.push({ k: 'caught', p, t: v.p });
    this.addLog(p, `erwischt ${this.players[v.p].name} – 2 Strafkarten`);
    return null;
  }
  a_noCatch(p) { this.catchTried.add(p); return null; }
  act(p, m) {
    if (!(Number.isInteger(p) && p >= 0 && p < this.players.length)) return 'Du schaust nur zu';
    if (this.phase === 'ended') return 'Das Spiel ist vorbei';
    if (!m || !['play', 'draw', 'pass', 'call', 'catch', 'noCatch'].includes(m.a)) return 'Unbekannte Aktion';
    return this['a_' + m.a](p, m) || null;
  }
  timeout() {
    const p = this.cur;
    if (this.drawn != null) { this.addLog(p, 'Zeit abgelaufen'); this.advance(false); return; }
    this.addLog(p, 'Zeit abgelaufen');
    this.a_draw(p);
    if (this.cur === p && this.drawn != null) this.advance(false);
  }
  view(i, online) {
    const v = this.baseView(i, online);
    v.players.forEach((pp, k) => { pp.cards = this.players[k].hand.length; pp.called = this.called === k && this.players[k].hand.length === 1; });
    const me = this.players[i];
    return {
      ...v, top: this.top(), color: this.color, dir: this.dir, stack: this.stack, stacking: this.stacking, callRule: this.callRule, numFinish: this.numFinish,
      lastBlocked: !!(me && i === this.cur && me.hand.length === 1 && this.lastBlocked(me.hand[0], i)),
      deck: this.deck.length, hand: me ? me.hand : [], drawn: i === this.cur ? this.drawn : null,
      playable: me && i === this.cur ? me.hand.filter(c => this.drawn == null ? this.playable(c) : c.id === this.drawn).map(c => c.id) : [],
      vuln: this.vuln ? this.vuln.p : -1,
    };
  }
}

/* ================= Bot ================= */
function botPlay(g, i, level) {
  const pl = g.players[i], hand = pl.hand;
  let ok = hand.filter(c => g.drawn == null ? g.playable(c) : c.id === g.drawn);
  // Beenden nur mit Zahl: nie so spielen, dass nur noch eine Sonderkarte übrig bleibt
  const isNum = c => /^\d$/.test(c.v);
  if (g.numFinish && hand.length === 2) {
    const leavesSpecial = c => !isNum(hand.find(x => x !== c));
    const good = ok.filter(c => !leavesSpecial(c));
    if (g.drawn != null && !good.length) return { a: 'pass' }; // gezogene Karte behalten, nächstes Mal passend legen
    if (good.length) ok = good;
  }
  const count = {}; for (const c of hand) if (c.c !== 'w') count[c.c] = (count[c.c] || 0) + 1;
  const bestColor = () => COLORS.slice().sort((a, b) => (count[b] || 0) - (count[a] || 0) || Math.random() - 0.5)[0];
  const call = level === 'easy' ? Math.random() < 0.6 : level === 'medium' ? Math.random() < 0.9 : true;
  if (!ok.length) return g.drawn != null ? { a: 'pass' } : { a: 'draw' };
  let pick;
  if (level === 'easy') pick = ok[Math.floor(Math.random() * ok.length)];
  else {
    const nx = g.step(i), nxCards = g.players[nx].hand.length;
    const minOther = Math.min(...g.players.filter((_, k) => k !== i).map(p => p.hand.length));
    const score = c => {
      let s = 0;
      const action = ['skip', 'rev', 'd2', 'w4'].includes(c.v);
      if (c.c === 'w') s -= level === 'medium' ? 5 : 30 - (hand.length <= 2 ? 40 : 0); // Joker aufheben
      else s += (count[c.c] || 0) * (level === 'medium' ? 2 : 4);             // Farbe, von der man viel hat
      if (/^\d$/.test(c.v)) s += +c.v * 0.3;                                    // hohe Zahlen zuerst loswerden
      if (action) s += nxCards <= 2 ? 25 : level === 'expert' && minOther <= 2 ? 10 : 3;
      if (c.v === 'w4') s += nxCards <= 2 ? 30 : -10;
      if (level === 'expert' && c.c !== 'w') { const after = hand.filter(x => x !== c && (x.c === c.c || x.c === 'w')).length; s += after * 2; }
      return s + Math.random() * (level === 'medium' ? 6 : 1.5);
    };
    pick = ok.slice().sort((a, b) => score(b) - score(a))[0];
  }
  const m = { a: 'play', id: pick.id, call: hand.length === 2 ? call : false };
  if (pick.c === 'w') m.color = level === 'easy' ? COLORS[Math.floor(Math.random() * 4)] : bestColor();
  return m;
}
const bot = {
  needs: (g, i) => {
    if (g.phase === 'ended') return false;
    if (g.vuln != null && g.vuln.p !== i && !g.catchTried.has(i)) return true;
    return g.cur === i;
  },
  act: (g, i, level) => {
    if (g.vuln != null && g.vuln.p !== i && !g.catchTried.has(i)) {
      const chance = { easy: 0.15, medium: 0.4, hard: 0.7, expert: 0.95 }[level] || 0.4;
      return Math.random() < chance ? { a: 'catch' } : { a: 'noCatch' };
    }
    return botPlay(g, i, level);
  },
};

module.exports = {
  bot,
  id: 'farbwirbel', name: 'Farbwirbel', aliases: ["Uno"], tag: 'Farbe oder Zahl – leg alles ab', minPlayers: 2, maxPlayers: 12, cats: ['karten', 'gruppe'],
  Game, SETTINGS,
  defaultSettings: () => ({ hand: 7, stack: 'on', call: 'on', finish: 'num', turnTime: 30 }),
  sanitize: (cur, input) => sanitizeBySpec(SETTINGS, cur, input),
  _test: { makeDeck },
};
