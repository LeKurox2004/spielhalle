'use strict';
// Tiefstapler – Kartenspiel: möglichst wenige Punkte im 3×4-Raster sammeln
const { BaseGame, sanitizeBySpec, TIMES } = require('./base');

const SETTINGS = [
  { key: 'target', label: 'Spielende bei', type: 'seg', options: [[50, '50 Punkten'], [100, '100 Punkten'], [150, '150 Punkten']] },
  { key: 'turnTime', label: 'Zugzeit', type: 'seg', options: TIMES },
];
const PCOL = ['#ff5a5f', '#3e8ef7', '#2fbf8f', '#ffc23d', '#b06bff', '#ff8a3d', '#22c7c7', '#ff6fb5'];
const COLS = 4, ROWS = 3, SLOTS = COLS * ROWS;
const AVG_UNKNOWN = 5.07; // Durchschnitt einer unbekannten Karte im Stapel

function makeDeck(copies) {
  const d = []; let id = 0;
  for (let k = 0; k < copies; k++) {
    for (let i = 0; i < 5; i++) d.push({ id: id++, v: -2 });
    for (let i = 0; i < 10; i++) d.push({ id: id++, v: -1 });
    for (let i = 0; i < 15; i++) d.push({ id: id++, v: 0 });
    for (let v = 1; v <= 12; v++) for (let i = 0; i < 10; i++) d.push({ id: id++, v });
  }
  return d;
}
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const col = i => i % COLS;

class Game extends BaseGame {
  constructor(seats, settings) {
    super(seats, settings, PCOL);
    this.target = [50, 100, 150].includes(settings.target) ? settings.target : 100;
    this.players.forEach(p => { p.total = 0; p.rounds = []; });
    this.round = 0;
    this.copies = this.players.length > 8 ? 2 : 1;
    this.startRound(this.cur);
  }
  startRound(starter) {
    this.round++;
    this.deck = shuffle(makeDeck(this.copies));
    this.discard = [];
    // grid: Plätze mit { c: Karte, up: aufgedeckt } oder null (Spalte entfernt)
    this.players.forEach(p => { p.grid = Array.from({ length: SLOTS }, () => ({ c: this.deck.pop(), up: false })); });
    this.discard.push(this.deck.pop());
    this.held = null;           // gerade gezogene Karte (vom Stapel)
    this.ender = -1;            // wer die Runde beendet hat
    this.starter = starter;     // feste Wahl für Runde 2+ (Beender beginnt), sonst höchste Summe
    this.phase = 'reveal';
    this.lastResult = null;
    this.deadline = this.T ? Date.now() + Math.max(this.T, 20000) : null;
    this.addLog(null, `Runde ${this.round} – deckt je 2 Karten auf`);
    this.fx.push({ k: 'round', n: this.round });
  }
  top() { return this.discard[this.discard.length - 1]; }
  upCount(p) { return this.players[p].grid.filter(s => s && s.up).length; }
  allUp(p) { return this.players[p].grid.every(s => !s || s.up); }
  visibleSum(p) { return this.players[p].grid.reduce((a, s) => a + (s && s.up ? s.c.v : 0), 0); }
  drawCard() {
    if (!this.deck.length) {
      const top = this.discard.pop();
      this.deck = shuffle(this.discard); this.discard = [top];
      this.fx.push({ k: 'shuffle' });
    }
    return this.deck.pop();
  }
  // drei gleiche offene Karten in einer Spalte -> weg
  checkColumns(p) {
    const g = this.players[p].grid;
    for (let c = 0; c < COLS; c++) {
      const s = [g[c], g[c + COLS], g[c + 2 * COLS]];
      if (s.every(x => x && x.up) && s[0].c.v === s[1].c.v && s[1].c.v === s[2].c.v) {
        s.forEach(x => this.discard.push(x.c));
        g[c] = g[c + COLS] = g[c + 2 * COLS] = null;
        this.fx.push({ k: 'column', p, c, v: s[0].c.v });
        this.addLog(p, `räumt eine Spalte mit ${s[0].c.v}ern ab`);
      }
    }
  }
  a_reveal(p, { i }) {
    if (this.phase !== 'reveal') return 'Nicht jetzt';
    const g = this.players[p].grid;
    if (!Number.isInteger(i) || !g[i] || g[i].up) return 'Diese Karte geht nicht';
    if (this.upCount(p) >= 2) return 'Du hast schon 2 aufgedeckt';
    g[i].up = true;
    this.fx.push({ k: 'flip', p, i, v: g[i].c.v });
    if (this.players.every((_, k) => this.upCount(k) >= 2)) this.startPlay();
    return null;
  }
  startPlay() {
    let first = this.starter;
    if (this.round === 1 || first == null || first < 0) {
      const sums = this.players.map((_, k) => this.visibleSum(k));
      first = sums.indexOf(Math.max(...sums));
    }
    this.phase = 'play';
    this.addLog(first, 'beginnt');
    this.cur = first; this.turn++;
    this.setDeadline();
    this.fx.push({ k: 'turn', p: first });
  }
  myTurn(p) { return this.phase === 'play' && p === this.cur; }
  a_draw(p) {
    if (!this.myTurn(p)) return 'Du bist nicht dran';
    if (this.held) return 'Du hast schon gezogen';
    this.held = this.drawCard();
    this.fx.push({ k: 'draw', p });
    return null;
  }
  a_take(p, { i }) {
    if (!this.myTurn(p)) return 'Du bist nicht dran';
    if (this.held) return 'Leg zuerst die gezogene Karte';
    const g = this.players[p].grid;
    if (!Number.isInteger(i) || !g[i]) return 'Wähle einen Platz';
    const c = this.discard.pop();
    const old = g[i].c;
    g[i] = { c, up: true };
    this.discard.push(old);
    this.fx.push({ k: 'swap', p, i, v: c.v, out: old.v, from: 'discard' });
    this.addLog(p, `nimmt die ${c.v} und legt ${old.v} ab`);
    return this.afterMove(p);
  }
  a_swap(p, { i }) {
    if (!this.myTurn(p) || !this.held) return 'Nicht jetzt';
    const g = this.players[p].grid;
    if (!Number.isInteger(i) || !g[i]) return 'Wähle einen Platz';
    const c = this.held, old = g[i].c;
    g[i] = { c, up: true };
    this.discard.push(old); this.held = null;
    this.fx.push({ k: 'swap', p, i, v: c.v, out: old.v, from: 'deck' });
    this.addLog(p, `tauscht gegen die ${c.v} und legt ${old.v} ab`);
    return this.afterMove(p);
  }
  a_drop(p, { i }) {
    if (!this.myTurn(p) || !this.held) return 'Nicht jetzt';
    const g = this.players[p].grid;
    if (!Number.isInteger(i) || !g[i] || g[i].up) return 'Wähle eine verdeckte Karte zum Aufdecken';
    this.discard.push(this.held);
    const dropped = this.held.v;
    this.held = null;
    g[i].up = true;
    this.fx.push({ k: 'flip', p, i, v: g[i].c.v, dropped });
    this.addLog(p, `wirft die ${dropped} ab und deckt eine ${g[i].c.v} auf`);
    return this.afterMove(p);
  }
  afterMove(p) {
    this.checkColumns(p);
    if (this.ender < 0 && this.allUp(p)) {
      this.ender = p;
      this.addLog(p, 'hat alles aufgedeckt – alle anderen sind noch einmal dran');
      this.fx.push({ k: 'ender', p });
    }
    const nx = this.nextPlayer(p);
    if (this.ender >= 0 && nx === this.ender) { this.endRound(); return null; }
    this.cur = nx; this.turn++;
    this.setDeadline();
    this.fx.push({ k: 'turn', p: nx });
    return null;
  }
  endRound() {
    // alles aufdecken (dabei können auch noch Spalten verschwinden)
    this.players.forEach((pl, k) => { pl.grid.forEach(s => { if (s) s.up = true; }); this.checkColumns(k); });
    const scores = this.players.map((_, k) => this.visibleSum(k));
    const e = this.ender;
    const doubled = scores[e] > 0 && scores.some((s, k) => k !== e && s <= scores[e]);
    if (doubled) scores[e] *= 2;
    this.players.forEach((pl, k) => { pl.total += scores[k]; pl.rounds.push(scores[k]); });
    this.lastResult = { scores, ender: e, doubled };
    this.addLog(e, doubled ? `beendet die Runde, war aber nicht allein vorne – Punkte doppelt (${scores[e]})` : `beendet die Runde mit ${scores[e]} Punkten`);
    this.fx.push({ k: 'roundEnd', doubled, e });
    if (this.players.some(pl => pl.total >= this.target)) {
      const low = Math.min(...this.players.map(pl => pl.total));
      const ws = this.players.map((pl, k) => pl.total === low ? k : -1).filter(k => k >= 0);
      this.finish(ws.length > 1 ? { draw: true, ps: ws } : { p: ws[0] });
      return;
    }
    this.phase = 'roundEnd';
    this.deadline = Date.now() + 15000; // dann geht's automatisch weiter
  }
  a_next(p) {
    if (this.phase !== 'roundEnd') return 'Nicht jetzt';
    this.startRound(this.lastResult.ender);
    return null;
  }
  act(p, m) {
    if (!(Number.isInteger(p) && p >= 0 && p < this.players.length)) return 'Du schaust nur zu';
    if (this.phase === 'ended') return 'Das Spiel ist vorbei';
    if (!m || !['reveal', 'draw', 'take', 'swap', 'drop', 'next'].includes(m.a)) return 'Unbekannte Aktion';
    return this['a_' + m.a](p, m) || null;
  }
  timeout() {
    if (this.phase === 'roundEnd') { this.a_next(0); return; }
    if (this.phase === 'reveal') {
      this.players.forEach((pl, k) => {
        while (this.upCount(k) < 2) { const hid = pl.grid.map((s, i) => s && !s.up ? i : -1).filter(i => i >= 0); this.a_reveal(k, { i: hid[Math.floor(Math.random() * hid.length)] }); if (this.phase !== 'reveal') return; }
      });
      return;
    }
    if (this.phase !== 'play') return;
    const p = this.cur, g = this.players[p].grid;
    this.addLog(p, 'Zeit abgelaufen');
    if (!this.held) this.a_draw(p);
    const hid = g.map((s, i) => s && !s.up ? i : -1).filter(i => i >= 0);
    if (hid.length) this.a_drop(p, { i: hid[Math.floor(Math.random() * hid.length)] });
    else { const up = g.map((s, i) => s ? i : -1).filter(i => i >= 0); this.a_swap(p, { i: up.reduce((a, b) => (g[b].c.v > g[a].c.v ? b : a)) }); }
  }
  tick(now, online) {
    if (this.phase === 'ended') return false;
    if (this.deadline && now >= this.deadline) { this.timeout(); return true; }
    if (this.phase === 'play' && !online(this.players[this.cur].pid)) {
      this.offlineSince = this.offlineSince || now;
      if (now - this.offlineSince > 20000) { this.offlineSince = null; this.timeout(); return true; }
    } else this.offlineSince = null;
    if (this.phase === 'reveal') {
      // wer offline ist, deckt automatisch auf
      let ch = false;
      this.players.forEach((pl, k) => {
        if (this.phase === 'reveal' && !online(pl.pid) && this.upCount(k) < 2) {
          const hid = pl.grid.map((s, i) => s && !s.up ? i : -1).filter(i => i >= 0);
          this.a_reveal(k, { i: hid[Math.floor(Math.random() * hid.length)] }); ch = true;
        }
      });
      return ch;
    }
    return false;
  }
  view(i, online) {
    const v = this.baseView(i, online);
    v.players.forEach((pp, k) => {
      const pl = this.players[k];
      pp.grid = pl.grid.map(s => s ? (s.up ? { v: s.c.v } : { h: 1 }) : null);
      pp.total = pl.total; pp.rounds = pl.rounds; pp.shown = this.visibleSum(k); pp.revealed = this.upCount(k);
    });
    return {
      ...v, round: this.round, target: this.target, top: this.discard.length ? this.top().v : null, deck: this.deck.length,
      held: this.held ? this.held.v : null, ender: this.ender, last: this.lastResult,
    };
  }
}

/* ================= Bot ================= */
// geschätzter Wert einer Karte im Raster (unbekannt = Durchschnitt)
function est(s) { return !s ? 0 : s.up ? s.c.v : AVG_UNKNOWN; }
const TUNE = { take: 2.5, hidPen: 1, swap: 0.8, endMargin: 3, late: 1.5 }; // per Simulation ermittelt
function botAct(g, p, level) {
  const me = g.players[p], grid = me.grid;
  const rnd = a => a[Math.floor(Math.random() * a.length)];
  const hidden = grid.map((s, i) => s && !s.up ? i : -1).filter(i => i >= 0);
  const slots = grid.map((s, i) => s ? i : -1).filter(i => i >= 0);
  if (g.phase === 'reveal') return { a: 'reveal', i: rnd(hidden) };
  const smart = level === 'hard' || level === 'expert';
  // geschätzte Punkte eines Rasters (unbekannte Karten = Durchschnitt)
  const gridEst = gr => gr.reduce((a, s) => a + est(s), 0);
  const nx = g.nextPlayer(p), nxGrid = g.players[nx].grid;
  // Wie sehr hilft eine abgelegte Karte dem nächsten Spieler?
  const helpsNext = v => {
    if (level !== 'expert') return 0;
    let best = 0;
    nxGrid.forEach((s, i) => {
      if (!s) return;
      let gn = est(s) - v;
      const c = col(i), others = [c, c + COLS, c + 2 * COLS].filter(k => k !== i).map(k => nxGrid[k]);
      if (others.every(o => o && o.up && o.c.v === v)) gn += 3 * v + 6;
      best = Math.max(best, gn);
    });
    return Math.max(0, best - 2) * 0.6;
  };
  // Nutzen, wenn Karte v an Platz i kommt
  const gain = (v, i) => {
    const s = grid[i];
    let gn = est(s) - v;
    if (level !== 'easy') {
      const c = col(i), others = [c, c + COLS, c + 2 * COLS].filter(k => k !== i).map(k => grid[k]);
      const same = others.filter(o => o && o.up && o.c.v === v).length;
      if (others.every(o => o && o.up && o.c.v === v)) gn += 3 * v + 6;                  // Spalte wird abgeräumt
      else if (same === 1 && others.every(o => o)) gn += smart ? Math.max(1.5, v * 0.4) : 1; // Paar für später
      // eine Karte aus einem halben Paar herausnehmen tut weh
      if (smart && s && s.up && others.filter(o => o && o.up && o.c.v === s.c.v).length === 1) gn -= Math.max(1.5, s.c.v * 0.4);
    }
    if (smart && s && !s.up) gn -= level === 'expert' ? TUNE.hidPen : 0.8; // unbekannte Karten lieber selbst aufdecken lassen, wenn knapp
    // letzter verdeckter Platz: beendet die Runde – nur wenn man dann wohl vorne liegt
    if (level !== 'easy' && s && !s.up && hidden.length === 1 && g.ender < 0) {
      const mine = gridEst(grid) - est(s) + v;
      const others = Math.min(...g.players.map((pl, k) => k === p ? Infinity : gridEst(pl.grid)));
      const margin = level === 'expert' ? TUNE.endMargin : level === 'hard' ? 0 : -3;
      if (mine >= others - margin) gn -= 25;
    }
    // wenn die Runde schon zu Ende geht: unbekannte Karten zählen voll, also lieber niedrige drauf
    if (smart && g.ender >= 0 && s && !s.up) gn += level === 'expert' ? TUNE.late : 1.5;
    return gn;
  };
  const bestFor = v => slots.map(i => ({ i, gn: gain(v, i) - (smart ? helpsNext(grid[i] && grid[i].up ? grid[i].c.v : AVG_UNKNOWN) : 0) })).sort((a, b) => b.gn - a.gn)[0];
  if (g.held == null) {
    const top = g.top().v;
    if (level === 'easy') return top <= 3 && Math.random() < 0.7 ? { a: 'take', i: rnd(slots) } : { a: 'draw' };
    const b = bestFor(top);
    // Erwarteter Nutzen vom Ziehen ist etwa 1,5–2 Punkte; Ablage nur nehmen, wenn sie klar besser ist
    const thresh = level === 'medium' ? 3 : level === 'hard' ? 2 : TUNE.take;
    return b.gn >= thresh ? { a: 'take', i: b.i } : { a: 'draw' };
  }
  const v = g.held.v;
  if (level === 'easy') {
    if (v <= 4 || !hidden.length) return { a: 'swap', i: rnd(slots) };
    return { a: 'drop', i: rnd(hidden) };
  }
  const b = bestFor(v);
  // Abwerfen + aufdecken: welche verdeckte? Nicht die letzte, wenn man damit hinten läge
  const flipChoices = hidden.filter(i => !(hidden.length === 1 && g.ender < 0 && gain(AVG_UNKNOWN, i) < -10));
  const dropCost = helpsNext(v);
  const swapWorth = b.gn - (smart ? 0 : 0);
  if (!flipChoices.length || swapWorth > (level === 'medium' ? 1 : level === 'expert' ? TUNE.swap : 0.6)) return { a: 'swap', i: b.i };
  if (smart && dropCost > 2 && swapWorth > -2) return { a: 'swap', i: b.i }; // Karte nicht dem Nächsten schenken
  // bevorzugt in Spalten aufdecken, in denen schon ein Paar liegt (Chance auf Abräumen)
  let pick = rnd(flipChoices);
  if (smart) {
    const score = i => { const c = col(i); return [c, c + COLS, c + 2 * COLS].filter(k => k !== i && grid[k] && grid[k].up).length; };
    pick = flipChoices.slice().sort((a, b2) => score(b2) - score(a) || Math.random() - 0.5)[0];
  }
  return { a: 'drop', i: pick };
}
const bot = {
  needs: (g, i) => g.phase === 'reveal' ? g.upCount(i) < 2 : g.phase === 'play' && g.cur === i,
  act: (g, i, level) => botAct(g, i, level),
};

module.exports = {
  bot,
  id: 'tiefstapler', name: 'Tiefstapler', tag: 'Wenig Punkte gewinnen', aliases: ['Skyjo', 'Sky Jo'],
  minPlayers: 2, maxPlayers: 12, cats: ['karten', 'gruppe'],
  Game, SETTINGS,
  defaultSettings: () => ({ target: 100, turnTime: 30 }),
  sanitize: (cur, input) => sanitizeBySpec(SETTINGS, cur, input),
  _test: { makeDeck, COLS, SLOTS, TUNE },
};
