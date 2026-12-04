'use strict';
// Feldzug – Länder erobern mit Würfeln (2–6 Spieler)
// Spielprinzip angelehnt an klassische Eroberungsspiele wie „Risiko“; eigener Name, eigene Karte und eigenes Design.
const { BaseGame, sanitizeBySpec } = require('./base');

const SETTINGS = [
  { key: 'goal', label: 'Ziel', type: 'seg', options: [['all', 'Alle Länder'], ['70', '70 % der Länder']] },
  { key: 'start', label: 'Aufstellung', type: 'seg', options: [['selbst', 'Selbst verteilen'], ['zufall', 'Zufällig']] },
  { key: 'cards', label: 'Kartentausch', type: 'seg', options: [['steigend', 'Steigend'], ['fest', 'Feste Werte']] },
  { key: 'turnTime', label: 'Zugzeit', type: 'seg', options: [[0, '∞'], [60, '1 min'], [90, '1:30'], [120, '2 min'], [180, '3 min']] },
];
const COLORS = ['#ff4d5e', '#3e8ef7', '#2fbf71', '#ffc43d', '#b38cff', '#ff9d5c'];

/* ---------------- Karte ---------------- */
// Sechseck-Raster (ungerade Zeilen um ein halbes Feld nach rechts versetzt). Jeder Buchstabe = ein Land.
const ROWS = [
  '................................',
  '..AAA..BBBB.........KKK..LLLL...',
  '.AAAAA.BBBBB.......KKKKKLLLLLL..',
  '.AAAACCCBBBB......MMKKKNNNLLL...',
  '..AACCCCDDD.......MMMMNNNNNOO...',
  '...CCCCDDDD.......MMMPPPNNOOOO..',
  '....CC.DDD.........QQPPPPPOOO...',
  '...................QQQQPPRRR....',
  '.....EEEFFF.........QQQRRRRR....',
  '....EEEEFFFF..........SSRRR.....',
  '...GGEEEFFFHH.........SSSS......',
  '...GGGGIIIHHH.......TTTSSSUU....',
  '....GGGIIIIHH.......TTTTTUUUU...',
  '.....GG.III.........TTTTVVUUU...',
  '...............W.....VVVVVV.....',
  '..XXX.........WWW.....VVVV......',
  '.XXXXYY......WWWZZ..............',
  '..XXYYYY.......ZZZZ.............',
  '....YYY.........ZZ..............',
  '................................',
];
const REGIONS = [
  { name: 'Frostland', bonus: 2, color: '#cfe6f5', keys: 'ABCD', lab: [6, 0.25] },
  { name: 'Grünwald', bonus: 3, color: '#9fd49a', keys: 'EFGHI', lab: [2.5, 7] },
  { name: 'Kronland', bonus: 3, color: '#e9c98b', keys: 'KLMNOP', lab: [22.5, 0.25] },
  { name: 'Wüstenreich', bonus: 3, color: '#f3dc9a', keys: 'QRSTUV', lab: [28.5, 10.4] },
  { name: 'Perleninseln', bonus: 1, color: '#9ee0dc', keys: 'WZ', lab: [11.5, 18.3] },
  { name: 'Sumpfmark', bonus: 1, color: '#b9c98f', keys: 'XY', lab: [3, 13.6] },
];
const NAMES = {
  A: 'Eisfjord', B: 'Nordkap', C: 'Schneetal', D: 'Weißwald',
  E: 'Moosgrund', F: 'Hirschhain', G: 'Nebelbruch', H: 'Eichenwacht', I: 'Farnheide',
  K: 'Kronfeste', L: 'Adlerhorst', M: 'Goldtal', N: 'Königsgrund', O: 'Sturmspitze', P: 'Burgmark',
  Q: 'Sandtor', R: 'Dünenmeer', S: 'Oase Sala', T: 'Glutsteppe', U: 'Kupferschlucht', V: 'Sonnenkap',
  W: 'Möweninsel', Z: 'Perlenriff', X: 'Krötenmoor', Y: 'Irrlichtsee',
};
// Seewege (gestrichelte Linien auf der Karte)
const SEA = ['CE', 'DF', 'BK', 'HT', 'GX', 'YW', 'ZV'];

const hexNb = (c, r) => r % 2 === 0
  ? [[c + 1, r], [c - 1, r], [c, r - 1], [c - 1, r - 1], [c, r + 1], [c - 1, r + 1]]
  : [[c + 1, r], [c - 1, r], [c + 1, r - 1], [c, r - 1], [c + 1, r + 1], [c, r + 1]];
function buildMap() {
  const keys = REGIONS.flatMap(r => [...r.keys]);
  const idx = Object.fromEntries(keys.map((k, i) => [k, i]));
  const T = keys.map((k, i) => ({ id: i, key: k, name: NAMES[k], region: REGIONS.findIndex(r => r.keys.includes(k)), cells: [], adj: new Set() }));
  const at = (c, r) => (ROWS[r] || '')[c] || '.';
  ROWS.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') T[idx[ch]].cells.push([c, r]); }));
  for (const t of T) for (const [c, r] of t.cells) for (const [x, y] of hexNb(c, r)) {
    const o = at(x, y); if (o !== '.' && o !== t.key) t.adj.add(idx[o]);
  }
  for (const [a, b] of SEA) { T[idx[a]].adj.add(idx[b]); T[idx[b]].adj.add(idx[a]); }
  for (const t of T) {
    // Mittelpunkt (für die Truppenzahl): das Feld, das dem Schwerpunkt am nächsten liegt
    const px = ([c, r]) => [c + (r % 2) / 2, r * 0.866];
    const pts = t.cells.map(px), mx = pts.reduce((a, p) => a + p[0], 0) / pts.length, my = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    let best = t.cells[0], bd = Infinity;
    t.cells.forEach((cell, k) => { const d = (pts[k][0] - mx) ** 2 + (pts[k][1] - my) ** 2; if (d < bd) { bd = d; best = cell; } });
    t.center = best;
    t.adj = [...t.adj].sort((a, b) => a - b);
  }
  return T;
}
const TERR = buildMap();
const N = TERR.length;
const REGION_T = REGIONS.map((_, ri) => TERR.filter(t => t.region === ri).map(t => t.id));
const BOARD = {
  w: ROWS[0].length, h: ROWS.length,
  terr: TERR.map(t => ({ id: t.id, name: t.name, region: t.region, cells: t.cells, center: t.center, adj: t.adj })),
  regions: REGIONS.map((r, i) => ({ name: r.name, bonus: r.bonus, color: r.color, lab: r.lab, terr: REGION_T[i] })),
  sea: SEA.map(([a, b]) => [TERR.find(t => t.key === a).id, TERR.find(t => t.key === b).id]),
};

/* ---------------- Karten ---------------- */
// 0 Schwert, 1 Reiter, 2 Kanone, 3 Joker
const SYM = ['Schwert', 'Reiter', 'Kanone', 'Joker'];
const START = { 2: 26, 3: 22, 4: 18, 5: 15, 6: 13 };
const RISING = [4, 6, 8, 10, 12, 15];
const FIXED = [4, 6, 8, 10]; // drei Schwerter, drei Reiter, drei Kanonen, je eins
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rnd = a => a[Math.floor(Math.random() * a.length)];
const die = () => 1 + Math.floor(Math.random() * 6);
// Gültiges Set? Gibt den Wert-Index für feste Werte zurück (0–3) oder -1
function setKind(syms) {
  if (syms.length !== 3) return -1;
  const j = syms.filter(s => s === 3).length, rest = syms.filter(s => s !== 3);
  if (j >= 2) return 3;
  if (j === 1) return rest[0] === rest[1] ? rest[0] : 3;
  if (rest[0] === rest[1] && rest[1] === rest[2]) return rest[0];
  if (new Set(rest).size === 3) return 3;
  return -1;
}
// alle gültigen Dreier-Kombinationen der Hand (Indizes)
function sets(hand) {
  const out = [];
  for (let a = 0; a < hand.length; a++) for (let b = a + 1; b < hand.length; b++) for (let c = b + 1; c < hand.length; c++) {
    const k = setKind([hand[a].s, hand[b].s, hand[c].s]);
    if (k >= 0) out.push({ idx: [a, b, c], kind: k });
  }
  return out;
}

class Game extends BaseGame {
  constructor(seats, settings) {
    super(seats, settings, COLORS);
    const n = this.players.length;
    this.goalN = settings.goal === '70' ? Math.ceil(N * 0.7) : N;
    this.owner = new Array(N).fill(-1);
    this.armies = new Array(N).fill(1);
    // Länder reihum verteilen
    const order = shuffle(TERR.map(t => t.id));
    order.forEach((t, k) => { this.owner[t] = (this.cur + k) % n; });
    this.players.forEach((p, i) => {
      const own = this.owner.filter(o => o === i).length;
      Object.assign(p, { out: false, hand: [], left: Math.max(0, START[n] - own), kills: 0 });
    });
    this.deck = shuffle([...TERR.map(t => ({ t: t.id, s: t.id % 3 })), { t: -1, s: 3 }, { t: -1, s: 3 }]);
    this.discard = [];
    this.trades = 0;
    this.step = null; this.reserve = 0; this.moveInfo = null; this.lastFight = null; this.conquered = false; this.back = null;
    this.first = this.cur;
    if (settings.start === 'zufall') {
      this.players.forEach((p, i) => { this.autoPlace(i, p.left); p.left = 0; });
      this.addLog(null, 'Truppen wurden zufällig verteilt');
      this.startTurn(this.first, true);
    } else {
      this.phase = 'setup';
      this.setDeadline();
      this.addLog(this.cur, 'verteilt als Erstes seine Truppen');
      this.fx.push({ k: 'turn', p: this.cur });
    }
  }
  /* ---------- Hilfen ---------- */
  terrOf(p) { return TERR.filter(t => this.owner[t.id] === p).map(t => t.id); }
  border(t) { return TERR[t].adj.some(a => this.owner[a] !== this.owner[t]); }
  income(p) {
    const n = this.terrOf(p).length;
    let s = Math.max(3, Math.floor(n / 3));
    REGION_T.forEach((ts, ri) => { if (ts.every(t => this.owner[t] === p)) s += REGIONS[ri].bonus; });
    return s;
  }
  tradeValue() {
    return this.trades < RISING.length ? RISING[this.trades] : RISING[RISING.length - 1] + 5 * (this.trades - RISING.length + 1);
  }
  autoPlace(p, n) {
    const own = this.terrOf(p), front = own.filter(t => this.border(t));
    const pool = front.length ? front : own;
    for (let k = 0; k < n; k++) this.armies[rnd(pool)]++;
  }
  nextAlive(i) {
    for (let k = 1; k <= this.players.length; k++) { const j = (i + k) % this.players.length; if (!this.players[j].out) return j; }
    return i;
  }
  // über eigene Länder verbunden?
  connected(p, from, to) {
    const seen = new Set([from]), st = [from];
    while (st.length) {
      const x = st.pop(); if (x === to) return true;
      for (const y of TERR[x].adj) if (!seen.has(y) && this.owner[y] === p) { seen.add(y); st.push(y); }
    }
    return false;
  }
  checkInt(...v) { return v.every(x => Number.isInteger(x)); }
  /* ---------- Ablauf ---------- */
  act(p, m) {
    const ok = ['place', 'trade', 'attack', 'move', 'endAttack', 'fortify', 'endTurn'];
    if (!m || !ok.includes(m.a)) return 'Unbekannte Aktion';
    if (!(Number.isInteger(p) && p >= 0 && p < this.players.length)) return 'Du schaust nur zu';
    if (this.phase === 'ended') return 'Das Spiel ist vorbei';
    if (p !== this.cur) return 'Du bist nicht dran';
    if (this.players[p].out) return 'Du bist ausgeschieden';
    for (const k of ['land', 'n', 'from', 'to', 'dice']) if (k in m && !Number.isInteger(m[k])) return 'Ungültig';
    return this['a_' + m.a](p, m) || null;
  }
  startTurn(p, first) {
    this.phase = 'play';
    if (first) { this.cur = p; this.setDeadline(); this.fx.push({ k: 'turn', p }); } else this.beginTurn(p);
    this.step = 'reinforce';
    this.reserve = this.income(p);
    this.conquered = false; this.moveInfo = null; this.back = null;
    this.addLog(p, `bekommt ${this.reserve} Truppen`);
  }
  a_place(p, { land: t, n }) {
    // Feld heißt „land“, weil „t“ schon der Nachrichtentyp ist
    const pl = this.players[p];
    if (this.phase === 'setup') {
      if (this.owner[t] !== p) return 'Das ist nicht dein Land';
      if (!(n >= 1 && n <= pl.left)) return 'So viele Truppen hast du nicht';
      this.armies[t] += n; pl.left -= n;
      this.fx.push({ k: 'place', t, n, p });
      if (!pl.left) this.nextSetup();
      return null;
    }
    if (this.step !== 'reinforce') return 'Jetzt wird nicht verstärkt';
    if (pl.hand.length >= 5) return 'Du hast 5 Karten – erst tauschen';
    if (this.owner[t] !== p) return 'Das ist nicht dein Land';
    if (!(n >= 1 && n <= this.reserve)) return 'So viele Truppen hast du nicht';
    this.armies[t] += n; this.reserve -= n;
    this.fx.push({ k: 'place', t, n, p });
    if (!this.reserve) { this.step = this.back || 'attack'; this.back = null; }
    return null;
  }
  nextSetup() {
    // reihum ab dem aktuellen Spieler der Nächste, der noch Truppen hat
    const n = this.players.length;
    let nx = -1;
    for (let k = 1; k < n; k++) { const j = (this.cur + k) % n; if (this.players[j].left > 0) { nx = j; break; } }
    if (nx >= 0) { this.beginTurn(nx); this.turn--; this.addLog(nx, 'verteilt seine Truppen'); return; }
    this.turn = 0;
    this.addLog(null, 'Alle Truppen stehen – der Feldzug beginnt!');
    this.startTurn(this.first);
  }
  a_trade(p, { cards }) {
    if (this.step !== 'reinforce') return 'Tauschen geht nur beim Verstärken';
    const pl = this.players[p];
    if (!Array.isArray(cards) || cards.length !== 3 || new Set(cards).size !== 3 || !cards.every(c => Number.isInteger(c) && c >= 0 && c < pl.hand.length)) return 'Wähle drei Karten';
    const cs = cards.map(c => pl.hand[c]);
    const kind = setKind(cs.map(c => c.s));
    if (kind < 0) return 'Kein gültiges Set (3 gleiche oder 3 verschiedene)';
    const val = this.settings.cards === 'fest' ? FIXED[kind] : this.tradeValue();
    this.trades++;
    this.reserve += val;
    // Bonus: +2 auf ein eigenes Land, das auf einer der Karten abgebildet ist
    const bonusT = cs.map(c => c.t).find(t => t >= 0 && this.owner[t] === p);
    if (bonusT != null) this.armies[bonusT] += 2;
    pl.hand = pl.hand.filter((_, k) => !cards.includes(k));
    this.discard.push(...cs);
    this.addLog(p, `tauscht Karten gegen ${val} Truppen${bonusT != null ? ` (+2 in ${TERR[bonusT].name})` : ''}`);
    this.fx.push({ k: 'trade', p, n: val, t: bonusT ?? null });
    return null;
  }
  a_attack(p, { from, to, dice, blitz }) {
    if (this.step !== 'attack') return 'Jetzt wird nicht angegriffen';
    if (!this.checkInt(from, to) || from < 0 || to < 0 || from >= N || to >= N) return 'Ungültig';
    if (this.owner[from] !== p) return 'Angreifen geht nur aus eigenen Ländern';
    if (this.owner[to] === p) return 'Das Land gehört dir schon';
    if (!TERR[from].adj.includes(to)) return 'Die Länder grenzen nicht aneinander';
    if (this.armies[from] < 2) return 'Mindestens 2 Truppen zum Angreifen';
    const def = this.owner[to];
    let rounds = 0, lossA = 0, lossD = 0, a = [], d = [], used = 1;
    do {
      const na = Math.min(3, this.armies[from] - 1, blitz ? 3 : (dice >= 1 && dice <= 3 ? dice : 3));
      const nd = Math.min(2, this.armies[to]);
      a = Array.from({ length: na }, die).sort((x, y) => y - x);
      d = Array.from({ length: nd }, die).sort((x, y) => y - x);
      for (let k = 0; k < Math.min(na, nd); k++) {
        if (a[k] > d[k]) { this.armies[to]--; lossD++; } else { this.armies[from]--; lossA++; }
      }
      used = na; rounds++;
    } while (blitz && this.armies[to] > 0 && this.armies[from] > 1 && rounds < 200);
    const won = this.armies[to] === 0;
    // fast: Blitzangriff oder Bot – die Kampfszene läuft dann im Schnelldurchlauf
    const fast = !!blitz || String(this.players[p].pid).startsWith('bot-');
    this.lastFight = { p, def, from, to, a, d, lossA, lossD, rounds, won, fast, ts: Date.now() };
    this.fx.push({ k: 'fight', ...this.lastFight });
    if (rounds > 1 || won || lossD) this.addLog(p, `greift ${TERR[to].name} an${rounds > 1 ? ` (${rounds} Runden)` : ''}: −${lossA} / −${lossD}`);
    if (won) this.conquer(p, from, to, used);
    return null;
  }
  conquer(p, from, to, used) {
    const def = this.owner[to];
    this.owner[to] = p;
    this.conquered = true;
    this.addLog(p, `erobert ${TERR[to].name}`);
    this.fx.push({ k: 'conquer', p, t: to, def });
    const min = Math.min(used, this.armies[from] - 1), max = this.armies[from] - 1;
    this.moveInfo = { from, to, min: Math.max(1, min), max };
    if (!this.terrOf(def).length) this.knockOut(def, p);
    const alive = this.players.filter(x => !x.out).length;
    if (alive === 1 || this.terrOf(p).length >= this.goalN) {
      // Sieg: Truppen noch einrücken lassen, damit kein leeres Land stehen bleibt
      this.armies[from] -= max; this.armies[to] += max; this.moveInfo = null;
      this.winCheck(p);
      return;
    }
    if (this.moveInfo.min >= this.moveInfo.max) this.doMove(p, this.moveInfo.max);
    else this.step = 'move';
  }
  knockOut(q, by) {
    const pl = this.players[q];
    pl.out = true;
    this.players[by].kills++;
    this.players[by].hand.push(...pl.hand);
    const got = pl.hand.length;
    pl.hand = [];
    this.addLog(q, `scheidet aus${got ? ` – ${this.players[by].name} bekommt ${got} Karten` : ''}`);
    this.fx.push({ k: 'out', p: q, by });
  }
  winCheck(p) {
    const alive = this.players.filter(x => !x.out);
    const own = this.terrOf(p).length;
    if (alive.length === 1 || own >= this.goalN) {
      this.armies.forEach((_, t) => { if (this.owner[t] === -1) this.owner[t] = p; });
      this.finish({ p, reason: own >= N ? 'Alle Länder erobert' : `${own} von ${N} Ländern erobert` });
      this.step = null;
      return true;
    }
    return false;
  }
  doMove(p, n) {
    const m = this.moveInfo;
    this.armies[m.from] -= n; this.armies[m.to] += n;
    this.fx.push({ k: 'move', from: m.from, to: m.to, n, p });
    this.moveInfo = null;
    this.step = 'attack';
    // Nach dem Ausschalten eines Gegners mit 5+ Karten sofort tauschen
    if (this.players[p].hand.length >= 5) { this.step = 'reinforce'; this.back = 'attack'; this.reserve = 0; }
  }
  a_move(p, { n }) {
    if (this.step !== 'move' || !this.moveInfo) return 'Gerade nichts zu verschieben';
    const m = this.moveInfo;
    if (!(n >= m.min && n <= m.max)) return `Zwischen ${m.min} und ${m.max} Truppen`;
    this.doMove(p, n);
    return null;
  }
  a_endAttack(p) {
    if (this.step !== 'attack') return 'Gerade kein Angriff';
    this.step = 'fortify';
    return null;
  }
  a_fortify(p, { from, to, n }) {
    if (this.step !== 'fortify' && this.step !== 'attack') return 'Verschieben geht erst nach den Angriffen';
    if (!this.checkInt(from, to, n) || from === to || from < 0 || to < 0 || from >= N || to >= N) return 'Ungültig';
    if (this.owner[from] !== p || this.owner[to] !== p) return 'Nur zwischen eigenen Ländern';
    if (!(n >= 1 && n <= this.armies[from] - 1)) return 'Eine Truppe muss stehen bleiben';
    if (!this.connected(p, from, to)) return 'Die Länder sind nicht über eigene Länder verbunden';
    this.armies[from] -= n; this.armies[to] += n;
    this.fx.push({ k: 'move', from, to, n, p, fort: true });
    this.addLog(p, `verlegt ${n} Truppe${n === 1 ? "" : "n"} nach ${TERR[to].name}`);
    this.endTurn(p);
    return null;
  }
  a_endTurn(p) {
    if (this.step !== 'fortify' && this.step !== 'attack') return 'Erst verstärken';
    this.endTurn(p);
    return null;
  }
  drawCard() {
    if (!this.deck.length) { this.deck = shuffle(this.discard); this.discard = []; }
    return this.deck.pop();
  }
  endTurn(p) {
    if (this.conquered) {
      const c = this.drawCard();
      if (c) { this.players[p].hand.push(c); this.fx.push({ k: 'card', p }); }
    }
    this.step = null;
    this.startTurn(this.nextAlive(p));
  }
  /* ---------- Zeit ---------- */
  timeout() {
    const p = this.cur, pl = this.players[p];
    if (this.phase === 'setup') {
      this.addLog(p, 'Zeit abgelaufen – Truppen werden verteilt');
      this.autoPlace(p, pl.left); pl.left = 0;
      this.nextSetup(); return;
    }
    if (this.phase !== 'play') return;
    this.addLog(p, 'Zeit abgelaufen');
    if (this.step === 'reinforce') {
      while (pl.hand.length >= 5) { const s = sets(pl.hand)[0]; if (!s) break; this.a_trade(p, { cards: s.idx }); }
      this.autoPlace(p, this.reserve); this.reserve = 0;
    }
    if (this.step === 'move' && this.moveInfo) this.doMove(p, this.moveInfo.max);
    this.endTurn(p);
  }
  /* ---------- Ansicht ---------- */
  view(i, online) {
    const v = this.baseView(i, online);
    v.players.forEach((pp, k) => {
      const pl = this.players[k];
      const own = this.owner.reduce((a, o, t) => o === k ? a + 1 : a, 0);
      const arm = this.armies.reduce((a, x, t) => this.owner[t] === k ? a + x : a, 0);
      Object.assign(pp, { out: pl.out, terr: own, armies: arm, cards: pl.hand.length, left: pl.left, income: pl.out ? 0 : this.income(k) });
    });
    return {
      ...v, board: BOARD, owner: this.owner, armies: this.armies, step: this.step, reserve: this.reserve,
      moveInfo: this.moveInfo, lastFight: this.lastFight, conquered: this.conquered, goalN: this.goalN, N,
      nextTrade: this.settings.cards === 'fest' ? null : this.tradeValue(), cardMode: this.settings.cards,
      hand: i >= 0 ? this.players[i].hand : [], deck: this.deck.length,
    };
  }
}

/* ================= Bot ================= */
const LEVEL = { easy: { min: 0, rnd: 0.5 }, medium: { min: 2, rnd: 0.15 }, hard: { min: 1, rnd: 0.05 }, expert: { min: 1, rnd: 0 } };
// Wie wertvoll ist ein Land für p? (Region fast komplett = gut)
function regionPull(g, p, t) {
  const ts = REGION_T[TERR[t].region];
  const mine = ts.filter(x => g.owner[x] === p).length;
  return (mine / ts.length) * 4 + (mine === ts.length - 1 && g.owner[t] !== p ? REGIONS[TERR[t].region].bonus * 2 : 0);
}
function enemyNb(g, t) { return TERR[t].adj.filter(a => g.owner[a] !== g.owner[t]); }
function bestFront(g, p) {
  const own = g.terrOf(p), front = own.filter(t => enemyNb(g, t).length);
  const pool = front.length ? front : own;
  let best = pool[0], bv = -Infinity;
  for (const t of pool) {
    let v = 0;
    for (const e of enemyNb(g, t)) v = Math.max(v, regionPull(g, p, e) + (g.armies[t] - g.armies[e]) * 0.3 + (g.terrOf(g.owner[e]).length <= 2 ? 3 : 0));
    v += regionPull(g, p, t) * 0.5 + Math.random() * 0.5;
    if (v > bv) { bv = v; best = t; }
  }
  return best;
}
function attacks(g, p, level) {
  const L = LEVEL[level] || LEVEL.medium, out = [];
  for (const from of g.terrOf(p)) {
    if (g.armies[from] < 2) continue;
    for (const to of TERR[from].adj) {
      if (g.owner[to] === p) continue;
      const diff = g.armies[from] - 1 - g.armies[to];
      // Karte holen: wenn noch nichts erobert, auch knappe Angriffe auf schwache Länder
      const want = diff >= L.min || (!g.conquered && level !== 'easy' && g.armies[to] === 1 && g.armies[from] >= 3);
      if (!want && !(level === 'easy' && Math.random() < 0.1 && g.armies[from] >= 3)) continue;
      out.push({ from, to, v: diff + regionPull(g, p, to) + (g.terrOf(g.owner[to]).length === 1 ? 6 : 0) + Math.random() * L.rnd * 10 });
    }
  }
  return out.sort((a, b) => b.v - a.v);
}
function botAct(g, p, level) {
  const pl = g.players[p];
  if (g.phase === 'setup') {
    const t = bestFront(g, p);
    return { a: 'place', land: t, n: level === 'easy' ? pl.left : Math.max(1, Math.ceil(pl.left / 2)) };
  }
  if (g.step === 'reinforce') {
    const s = sets(pl.hand);
    if (s.length && (pl.hand.length >= 5 || level !== 'easy')) {
      // feste Werte: bestes Set nehmen
      const pick = g.settings.cards === 'fest' ? s.sort((a, b) => FIXED[b.kind] - FIXED[a.kind])[0] : s[0];
      return { a: 'trade', cards: pick.idx };
    }
    if (!g.reserve) return { a: 'place', land: g.terrOf(p)[0], n: 1 }; // kommt nicht vor
    const t = bestFront(g, p);
    return { a: 'place', land: t, n: level === 'expert' || level === 'hard' ? g.reserve : Math.max(1, Math.ceil(g.reserve / 2)) };
  }
  if (g.step === 'move') {
    const m = g.moveInfo;
    const fromFront = enemyNb(g, m.from).length > 0, toFront = enemyNb(g, m.to).length > 0;
    let n = m.max;
    if (fromFront && toFront) n = Math.max(m.min, Math.ceil(m.max * 0.6));
    else if (fromFront && !toFront) n = m.min;
    return { a: 'move', n };
  }
  if (g.step === 'attack') {
    const list = attacks(g, p, level);
    if (list.length) {
      const b = list[0];
      return { a: 'attack', from: b.from, to: b.to, blitz: g.armies[b.from] - 1 >= g.armies[b.to] * 1.5 };
    }
    return { a: 'endAttack' };
  }
  if (g.step === 'fortify') {
    if (level !== 'easy') {
      // Truppen aus dem Hinterland an die gefährdetste Front
      const own = g.terrOf(p);
      const inner = own.filter(t => !enemyNb(g, t).length && g.armies[t] > 1).sort((a, b) => g.armies[b] - g.armies[a]);
      for (const from of inner) {
        const fronts = own.filter(t => enemyNb(g, t).length && g.connected(p, from, t));
        if (!fronts.length) continue;
        const danger = t => enemyNb(g, t).reduce((a, e) => a + g.armies[e], 0) - g.armies[t];
        const to = fronts.sort((a, b) => danger(b) - danger(a))[0];
        return { a: 'fortify', from, to, n: g.armies[from] - 1 };
      }
    }
    return { a: 'endTurn' };
  }
  return { a: 'endTurn' };
}
const BATTLE_MS = 1700;
const bot = {
  speed: 0.6,
  // nach einem Kampf kurz warten, bis die Kampfszene bei allen durch ist
  needs: (g, i) => g.phase !== 'ended' && g.cur === i && !g.players[i].out && !(g.lastFight && Date.now() - g.lastFight.ts < BATTLE_MS),
  act: (g, i, level) => botAct(g, i, level),
};

module.exports = {
  bot,
  id: 'feldzug', local: true, name: 'Feldzug', tag: 'Länder erobern mit Würfeln', aliases: ['Risiko', 'Risk', 'Risiko Brettspiel'],
  minPlayers: 2, maxPlayers: 6, cats: ['brett', 'gruppe', 'klassiker'],
  Game, SETTINGS,
  defaultSettings: () => ({ goal: 'all', start: 'selbst', cards: 'steigend', turnTime: 120 }),
  sanitize: (cur, input) => sanitizeBySpec(SETTINGS, cur, input),
  _test: { TERR, REGIONS, REGION_T, BOARD, setKind, sets, botAct, START },
};
