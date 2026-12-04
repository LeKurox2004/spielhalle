'use strict';
// Agentenzoff – Spionage-Brettspiel für 2 oder 4 (Team Schwarz gegen Team Weiß)
// Regeln nach dem Brettspiel „Spion & Spion“ (Alex Randolph, 1986); eigener Name und eigenes Design.
const { BaseGame, sanitizeBySpec, TIMES } = require('./base');

const SETTINGS = [
  { key: 'turnTime', label: 'Zugzeit', type: 'seg', options: TIMES },
  { key: 'mole', label: 'Maulwurf-Umschlag', type: 'seg', options: [['off', 'Aus'], ['on', 'An']] },
];
// Rollen = Sitzreihenfolge: 0 Schwarz, 1 Weiß, 2 Rot (schwarz-rot), 3 Blau (weiß-blau)
const ROLE = [
  { key: 's', name: 'Schwarz', color: '#a3acbd', team: 0 },
  { key: 'w', name: 'Weiß', color: '#eef0f4', team: 1 },
  { key: 'r', name: 'Rot', color: '#d63a5a', team: 0 },
  { key: 'b', name: 'Blau', color: '#4aa8ff', team: 1 },
];
const TEAM = ['Schwarz', 'Weiß'];
const TRAPS = ['schlange', 'magnet', 'gift'];
const TRAP_DE = { schlange: 'Schlange', magnet: 'Magnet', gift: 'Giftflasche' };
// Würfelbild -> welche Falle es beseitigt (Schlange frisst Magnet, Magnet zerschlägt Flasche, Flasche vergiftet Schlange)
const BEATS = { schlange: 'magnet', magnet: 'gift', gift: 'schlange' };
const DIE_COST = [0, 1, 3, 5];
// 11 Einsatzkarten pro Team
const DECK = ['m2', 'm2', 'm2', 'm3', 'm3', 'm4', 'pause', 'scheck', 'grau', 'spaeh', 'pech'];
// jede Karte hat ihr eigenes Motiv: „Art.Nr“ (z. B. m2.1 = zweite 2er-Karte)
const DECK_IDS = DECK.map((c, i) => c + '.' + DECK.slice(0, i).filter(x => x === c).length);
const kindOf = id => String(id).split('.')[0];
const CARD_DE = { m2: '2 Felder vor', m3: '3 Felder vor', m4: '4 Felder vor', pause: 'Pause', scheck: 'Scheck: +3 Taler', grau: 'Lady Grau hilft', spaeh: 'Spähen', pech: 'Pech gehabt' };
const PICK = ['A', 'B', 'C'];

/* ---------------- Spielpläne ---------------- */
// Schwarz läuft entlang der Pfeile, Weiß genau entgegen.
function board4() {
  const nodes = {}, fwd = {};
  const add = (id, x, y, kind, extra) => { nodes[id] = { id, x: Math.round(x), y: Math.round(y), kind, ...extra }; fwd[id] = fwd[id] || []; };
  const rot = ([x, y], k) => { let dx = x - 500, dy = y - 500; for (let i = 0; i < k; i++) [dx, dy] = [-dy, dx]; return [500 + dx, 500 + dy]; };
  // Viertel oben rechts, die anderen durch Drehung (im Uhrzeigersinn)
  const base = { A: [500, 135], a1: [628, 92], a2: [762, 100], E: [880, 120], b1: [900, 238], b2: [908, 372], i: [688, 312] };
  for (let k = 0; k < 4; k++) {
    add('A' + k, ...rot(base.A, k), 'cross');
    add(`a${k}1`, ...rot(base.a1, k), 'field');
    add(`a${k}2`, ...rot(base.a2, k), 'field');
    add('E' + k, ...rot(base.E, k), 'emb', { role: k });
    add(`b${k}1`, ...rot(base.b1, k), 'field');
    add(`b${k}2`, ...rot(base.b2, k), 'field');
    add('i' + k, ...rot(base.i, k), 'field', { inner: true });
  }
  for (let k = 0; k < 4; k++) {
    const n = (k + 1) % 4;
    const chain = ['A' + k, `a${k}1`, `a${k}2`, 'E' + k, `b${k}1`, `b${k}2`, 'A' + n];
    for (let j = 0; j < chain.length - 1; j++) fwd[chain[j]].push(chain[j + 1]);
    fwd['A' + k].push('i' + k); fwd['i' + k].push('A' + n);
  }
  return { w: 1000, h: 1000, nodes, fwd, emb: ['E0', 'E1', 'E2', 'E3'], dotted: [['A0', 'i0'], ['i0', 'A1'], ['A1', 'i1'], ['i1', 'A2'], ['A2', 'i2'], ['i2', 'A3'], ['A3', 'i3'], ['i3', 'A0']] };
}
function board2() {
  const P = {
    E0: [650, 150, 'emb', 0], P1: [400, 170, 'field'], P2: [215, 330, 'field'], P5: [420, 360, 'field'],
    P3: [660, 300, 'field'], P4: [655, 470, 'field'], AL: [150, 500, 'cross'], AR: [660, 640, 'cross'],
    Q1: [170, 660, 'field'], Q3: [395, 650, 'field'], Q4: [560, 800, 'field'], Q2: [175, 830, 'field'],
    Q5: [385, 905, 'field'], E1: [125, 985, 'emb', 1],
  };
  const nodes = {}, fwd = {};
  for (const [id, [x, y, kind, role]] of Object.entries(P)) { nodes[id] = { id, x, y: y - 40, kind, ...(kind === 'emb' ? { role } : {}) }; fwd[id] = []; }
  const E = [['E0', 'P3'], ['P3', 'P4'], ['P4', 'AR'], ['AR', 'Q4'], ['Q4', 'Q5'], ['Q5', 'E1'], ['E1', 'Q2'], ['Q2', 'Q1'], ['Q1', 'AL'], ['AL', 'P2'], ['P2', 'P1'], ['P1', 'E0'], ['P2', 'P5'], ['P5', 'P4'], ['Q4', 'Q3'], ['Q3', 'Q1']];
  E.forEach(([a, b]) => fwd[a].push(b));
  return { w: 800, h: 1000, nodes, fwd, emb: ['E0', 'E1'], dotted: [['P4', 'AR'], ['Q1', 'AL']] };
}
function withBack(b) {
  b.back = {}; for (const id in b.nodes) b.back[id] = [];
  for (const a in b.fwd) for (const c of b.fwd[a]) b.back[c].push(a);
  b.edges = []; for (const a in b.fwd) for (const c of b.fwd[a]) b.edges.push([a, c]);
  return b;
}
const BOARDS = { 2: withBack(board2()), 4: withBack(board4()) };

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const rnd = a => a[Math.floor(Math.random() * a.length)];

class Game extends BaseGame {
  constructor(seats, settings) {
    super(seats, settings, ROLE.map(r => r.color));
    const n = this.players.length;
    this.n = n;
    this.B = BOARDS[n === 2 ? 2 : 4];
    this.goal = n === 2 ? 25 : 37;
    this.players.forEach((p, i) => {
      const r = ROLE[i];
      Object.assign(p, { role: i, team: r.team, cname: r.name, money: 10, out: false, emb: this.B.emb[i] });
      p.env = { target: n === 2 ? 1 - i : [1, 0, 3, 2][i], num: 0, used: false };
    });
    this.box = 60 - 10 * n;
    // Spione: 2 in der Botschaft, 1 im Knast
    this.spies = [];
    this.players.forEach((p, i) => {
      const nums = shuffle([1, 2, 3]);
      nums.forEach((num, k) => this.spies.push({ id: this.spies.length, owner: i, num, pos: k < 2 ? p.emb : 'K', carry: null }));
    });
    this.akten = this.players.map((p, i) => ({ id: i, team: p.team, home: p.emb, pos: p.emb, carrier: null }));
    this.traps = TRAPS.map(t => ({ t, pos: null }));
    // Spähen gibt es nur mit Maulwurf-Regel (ohne Umschläge gibt es nichts zu erspähen)
    const ids = settings.mole === 'on' ? DECK_IDS : DECK_IDS.filter(id => kindOf(id) !== 'spaeh');
    this.decks = [shuffle([...ids]), shuffle([...ids])];
    this.known = [new Set(), new Set()];     // Spion-IDs, deren Nummer das Team kennt
    this.revealed = new Set();               // öffentlich bekannt
    this.cur = 0;                            // Schwarz fängt immer an
    this.phase = 'setup';
    this.step = null;
    this.pre = null; this.card = null; this.zoff = null; this.lastZoff = null; this.lastCard = null; this.dice = null;
    this.deadline = Date.now() + Math.max(this.T || 0, 45000);
    this.mole = settings.mole === 'on';
    if (this.mole) this.addLog(null, 'Jeder bestimmt geheim die Nummer des Maulwurfs beim Gegner');
    else { this.players.forEach(p => { p.env.num = 1; p.env.used = true; }); this.startTurns(); }
  }
  /* ---------- Hilfen ---------- */
  team(p) { return this.players[p].team; }
  partner(p) { return this.n === 4 ? (p + 2) % 4 : -1; }
  isEnemy(p, q) { return this.team(p) !== this.team(q); }
  spy(id) { return this.spies[id]; }
  next(spy) { return this.team(spy.owner) === 0 ? this.B.fwd[spy.pos] : this.B.back[spy.pos]; }
  nextOf(team, pos) { return team === 0 ? this.B.fwd[pos] : this.B.back[pos]; }
  trapAt(pos) { return this.traps.find(t => t.pos === pos); }
  spiesAt(pos) { return this.spies.filter(s => s.pos === pos); }
  ownInEmb(p, emb, except) { return this.spies.filter(s => s.owner === p && s.pos === emb && s.id !== except).length; }
  embOwner(pos) { const nd = this.B.nodes[pos]; return nd && nd.kind === 'emb' ? nd.role : -1; }
  aktenAt(pos) { return this.akten.filter(a => a.carrier == null && a.pos === pos); }
  teamMoney(t) { return this.players.reduce((a, p) => a + (p.team === t ? p.money : 0), 0); }
  anyAkteOut() { return this.akten.some(a => a.carrier != null || this.embOwner(a.pos) < 0); }
  // Ziele, die ein Spion mit genau k Schritten erreicht (Fallen sind unüberwindlich)
  reach(spy, k) {
    const t = this.team(spy.owner), res = new Set();
    const go = (pos, left) => {
      for (const nx of this.nextOf(t, pos)) {
        if (this.trapAt(nx)) continue;
        if (left === 1) res.add(nx); else go(nx, left - 1);
      }
    };
    if (typeof spy.pos === 'string' && this.B.nodes[spy.pos]) go(spy.pos, k);
    // nicht mehr als 2 eigene Spione in der eigenen Botschaft
    return [...res].filter(d => !(d === this.players[spy.owner].emb && this.ownInEmb(spy.owner, d, spy.id) >= 2));
  }
  movesFor(p, k) {
    const out = [];
    for (const s of this.spies) if (s.owner === p && this.B.nodes[s.pos]) for (const to of this.reach(s, k)) out.push({ s: s.id, to });
    return out;
  }
  pay(from, to, amt) {
    // from/to: Spielerindex oder 'box'
    let paid = amt;
    if (from === 'box') { paid = Math.min(amt, this.box); this.box -= paid; }
    else {
      const pl = this.players[from];
      if (pl.money < amt) { paid = pl.money; pl.money = 0; if (to !== 'box') this.players[to].money += paid; else this.box += paid; this.eliminate(from, 'kann seine Schulden nicht bezahlen'); return paid; }
      pl.money -= amt;
    }
    if (to === 'box') this.box += paid; else this.players[to].money += paid;
    this.checkMoney();
    return paid;
  }
  checkMoney() {
    if (this.phase === 'ended') return;
    for (const t of [0, 1]) if (this.teamMoney(t) >= this.goal && this.players.some(p => p.team === t && !p.out)) {
      this.addLog(null, `Team ${TEAM[t]} hat ${this.goal} Taler zusammen!`);
      this.win(t, 'money');
      return;
    }
  }
  win(t, why) {
    const ps = this.players.map((p, i) => p.team === t ? i : -1).filter(i => i >= 0);
    this.why = why;
    this.finish(ps.length > 1 ? { team: t, ps, p: ps[0], why } : { p: ps[0], why });
  }
  eliminate(p, why) {
    const pl = this.players[p];
    if (pl.out) return;
    pl.out = true;
    this.addLog(p, `scheidet aus – ${why}`);
    this.fx.push({ k: 'out', p });
    for (const s of this.spies) if (s.owner === p) { this.dropAkte(s, 'home'); s.pos = 'X'; }
    const t = pl.team;
    if (this.players.every(q => q.team !== t || q.out)) this.win(1 - t, 'out');
  }
  dropAkte(s, where) {
    if (s.carry == null) return;
    const a = this.akten[s.carry];
    a.carrier = null; s.carry = null;
    a.pos = where === 'home' ? a.home : s.pos;
    this.fx.push({ k: 'akte', id: a.id, pos: a.pos });
  }
  toKnast(s) {
    this.revealed.add(s.id);
    s.pos = 'K';
    this.fx.push({ k: 'knast', s: s.id, num: s.num });
  }
  /* ---------- Ablauf ---------- */
  a_envelope(p, { num }) {
    if (this.phase !== 'setup') return 'Nicht jetzt';
    if (![1, 2, 3].includes(num)) return 'Zahl 1 bis 3';
    if (this.players[p].env.num) return 'Schon versteckt';
    this.players[p].env.num = num;
    if (this.players.every(q => q.env.num)) this.startTurns();
    return null;
  }
  startTurns() {
    this.phase = 'play';
    this.addLog(null, this.mole ? 'Alle Umschläge sind versteckt – Schwarz beginnt' : 'Schwarz beginnt');
    this.beginTurnOf(0, true);
  }
  beginTurnOf(i, first) {
    let k = i, guard = 0;
    while (this.players[k].out && guard++ < 8) k = this.nextPlayer(k);
    this.cur = k; this.turn++;
    this.step = 'pre';
    this.pre = { trap: false, dice: false, expose: false };
    this.card = null; this.dice = null;
    this.setDeadline();
    this.fx.push({ k: 'turn', p: k });
    if (!first) { /* nichts */ }
  }
  endTurn() {
    if (this.phase === 'ended') return;
    this.beginTurnOf(this.nextPlayer(this.cur));
  }
  bonus(p) {
    // „Du bist nochmals dran“: 1 Feld vor oder Einsatzkarte
    if (this.phase === 'ended') return;
    this.step = 'bonus';
    this.card = null;
    this.setDeadline();
    this.fx.push({ k: 'bonus', p });
  }
  myStep(p, ...steps) { return this.phase === 'play' && p === this.cur && steps.includes(this.step); }

  // vor dem Zug: Spion freikaufen
  a_free(p, { s }) {
    if (!this.myStep(p, 'pre')) return 'Nur vor deinem Zug';
    const sp = this.spies[s];
    if (!sp || sp.owner !== p || sp.pos !== 'K') return 'Dieser Spion sitzt nicht im Knast';
    const pl = this.players[p];
    if (this.ownInEmb(p, pl.emb) >= 2) return 'In deiner Botschaft sind schon 2 Spione';
    if (pl.money < 1) return 'Du hast kein Geld';
    this.pay(p, 'box', 1);
    sp.pos = pl.emb;
    this.addLog(p, 'kauft einen Spion aus dem Knast frei (1 Taler)');
    this.fx.push({ k: 'free', s });
    // sitzt ein Feind in der Botschaft, fordert der Freigekaufte ihn zum Zoff (er ist Angreifer)
    const foes = this.spiesAt(pl.emb).filter(o => this.isEnemy(o.owner, p));
    if (foes.length) { this.startZoff(p, sp.id, foes.map(f => f.id), pl.emb, false); this.zoff.free = true; }
    return null;
  }
  // vor dem Zug: Falle stellen
  a_trap(p, { trap: t, at }) {
    if (!this.myStep(p, 'pre')) return 'Nur vor deinem Zug';
    if (this.pre.trap) return 'Nur eine Falle pro Zug';
    if (!this.anyAkteOut()) return 'Fallen gibt es erst, wenn eine Akte unterwegs ist';
    const tr = this.traps.find(x => x.t === t);
    if (!tr || tr.pos) return 'Diese Falle ist schon gestellt';
    const nd = typeof at === 'string' && Object.prototype.hasOwnProperty.call(this.B.nodes, at) ? this.B.nodes[at] : null;
    if (!nd || nd.kind === 'emb') return 'Nicht in eine Botschaft';
    if (this.spiesAt(at).length || this.trapAt(at) || this.aktenAt(at).length) return 'Das Feld muss leer sein';
    if (this.players[p].money < 2) return 'Eine Falle kostet 2 Taler';
    this.pay(p, 'box', 2);
    tr.pos = at; this.pre.trap = true;
    this.addLog(p, `stellt eine Falle (${TRAP_DE[t]})`);
    this.fx.push({ k: 'trap', t, at });
    return null;
  }
  // vor dem Zug: Fallen-Würfel (vorher ansagen und bezahlen)
  a_dice(p, { n }) {
    if (!this.myStep(p, 'pre')) return 'Nur vor deinem Zug';
    if (this.pre.dice || this.dice) return 'Schon gewürfelt';
    if (![1, 2, 3].includes(n)) return '1 bis 3 Würfe';
    if (!this.traps.some(t => t.pos)) return 'Es steht keine Falle';
    if (this.players[p].money < DIE_COST[n]) return `${n}× würfeln kostet ${DIE_COST[n]} Taler`;
    this.pay(p, 'box', DIE_COST[n]);
    this.pre.dice = true;
    this.dice = { left: n, rolls: [] };
    this.addLog(p, `bezahlt ${DIE_COST[n]} Taler für ${n}× Fallen-Würfel`);
    return null;
  }
  a_roll(p) {
    if (!this.myStep(p, 'pre') || !this.dice || !this.dice.left) return 'Nicht jetzt';
    const face = rnd(TRAPS);
    this.dice.left--;
    const prey = this.traps.find(t => t.t === BEATS[face] && t.pos);
    this.dice.rolls.push({ face, hit: prey ? prey.t : null });
    this.fx.push({ k: 'roll', face, hit: prey ? prey.t : null, at: prey ? prey.pos : null });
    if (prey) { this.addLog(p, `würfelt ${TRAP_DE[face]} – die ${TRAP_DE[prey.t]} ist weg`); prey.pos = null; }
    else this.addLog(p, `würfelt ${TRAP_DE[face]} – nichts passiert`);
    return null;
  }
  a_stopDice(p) {
    if (!this.myStep(p, 'pre') || !this.dice) return 'Nicht jetzt';
    this.dice.left = 0;
    return null;
  }
  // vor dem Zug: Maulwurf entlarven (Umschlag öffnen)
  a_expose(p, { s }) {
    if (!this.myStep(p, 'pre')) return 'Nur vor deinem Zug';
    const pl = this.players[p], env = pl.env;
    if (!this.mole) return 'Ohne Maulwurf-Regel';
    if (env.used) return 'Dein Umschlag ist schon offen';
    const sp = this.spies[s];
    if (!sp || sp.owner !== env.target || sp.pos === 'X') return `Wähle einen Spion von ${ROLE[env.target].name}`;
    env.used = true;
    this.revealed.add(sp.id);
    if (sp.num === env.num) {
      this.addLog(p, `entlarvt den Maulwurf: ${ROLE[sp.owner].name} Nr. ${sp.num}!`);
      this.fx.push({ k: 'expose', ok: true, s: sp.id, p });
      this.dropAkte(sp, 'home');
      sp.pos = 'X';
      // Ersatzspion (ohne Nummer) kommt in den Knast des Gegners
      this.spies.push({ id: this.spies.length, owner: sp.owner, num: 0, pos: 'K', carry: null });
      this.revealed.add(this.spies.length - 1);
    } else {
      this.addLog(p, `zeigt auf ${ROLE[sp.owner].name} Nr. ${sp.num} – falsch! Im Umschlag stand ${env.num}`);
      this.fx.push({ k: 'expose', ok: false, s: sp.id, p });
      this.eliminate(p, 'falschen Maulwurf beschuldigt');
      if (this.phase !== 'ended') this.endTurn();
    }
    return null;
  }
  // Hauptzug a): 1 Feld vor
  a_move(p, { s, to }) {
    if (!this.myStep(p, 'pre', 'bonus', 'card')) return 'Du bist nicht dran';
    if (this.dice && this.dice.left) return 'Erst fertig würfeln';
    const k = this.step === 'card' ? this.card.steps : 1;
    if (this.step === 'card' && !k) return 'Diese Karte bewegt keinen Spion';
    const sp = this.spies[s];
    if (!sp || sp.owner !== p) return 'Das ist nicht dein Spion';
    if (!this.reach(sp, k).includes(to)) return 'Da kann der Spion nicht hin';
    this.dice = null;
    const from = sp.pos;
    sp.pos = to;
    if (sp.carry != null) this.akten[sp.carry].pos = to;
    this.fx.push({ k: 'move', s, from, to });
    this.step = 'moving';
    this.arrive(p, sp);
    return null;
  }
  arrive(p, sp) {
    const to = sp.pos;
    const foes = this.spiesAt(to).filter(o => this.isEnemy(o.owner, p));
    if (foes.length) { this.startZoff(p, sp.id, foes.map(f => f.id), to); return; }
    this.afterArrive(p, sp, false);
  }
  afterArrive(p, sp, fought) {
    if (this.phase === 'ended') return;
    const to = sp.pos, eo = this.embOwner(to);
    let again = fought;
    // Akte nach Hause gebracht?
    if (sp.carry != null && eo >= 0 && this.team(eo) === this.team(p)) {
      this.addLog(p, 'bringt die feindliche Akte nach Hause!');
      this.fx.push({ k: 'home', s: sp.id });
      this.win(this.team(p), 'akte');
      return;
    }
    // Feindliche Botschaft geräumt oder leer -> Akte + 5 Taler
    if (eo >= 0 && this.isEnemy(eo, p)) {
      const here = this.aktenAt(to).filter(a => a.team !== this.team(p));
      if (here.length) {
        this.pay('box', p, 5);
        this.addLog(p, `räumt die Botschaft von ${ROLE[eo].name} aus: +5 Taler`);
        if (sp.carry == null) {
          const a = here[0]; a.carrier = sp.id; sp.carry = a.id;
          this.addLog(p, 'schnappt sich die Akte');
          this.fx.push({ k: 'grab', s: sp.id, a: a.id });
        }
        again = true;
      }
    } else if (eo < 0) {
      // herumliegende Akte aufheben
      const lying = this.aktenAt(to);
      for (const a of lying) {
        if (a.team === this.team(p)) { a.pos = a.home; this.addLog(p, 'bringt die eigene Akte zurück in ihre Botschaft'); this.fx.push({ k: 'akte', id: a.id, pos: a.pos }); }
        else if (sp.carry == null) { a.carrier = sp.id; sp.carry = a.id; this.addLog(p, 'hebt eine Akte auf'); this.fx.push({ k: 'grab', s: sp.id, a: a.id }); }
      }
    }
    if (this.phase === 'ended') return;
    if (again) this.bonus(p); else this.endTurn();
  }
  /* ---------- Zoff ---------- */
  startZoff(p, att, defs, at, gray) {
    this.step = 'zoff';
    this.zoff = { p, att, gray: !!gray, at, queue: defs.slice(), def: defs.length === 1 ? defs[0] : null, a: null, d: null };
    this.setDeadline();
    this.fx.push({ k: 'zoff', at });
    this.addLog(p, gray ? 'schickt Lady Grau zum Zoff' : 'ruft „Zoff!“');
  }
  zoffNeeds(i) {
    const z = this.zoff;
    if (!z || this.phase !== 'play' || this.step !== 'zoff') return false;
    if (z.def == null) return i === z.p;
    const dOwner = this.spies[z.def].owner;
    return (i === z.p && !z.a) || (i === dOwner && !z.d);
  }
  a_target(p, { s }) {
    const z = this.zoff;
    if (!z || this.step !== 'zoff' || p !== z.p || z.def != null) return 'Nicht jetzt';
    if (!z.queue.includes(s)) return 'Gegen diesen Spion nicht';
    z.def = s;
    return null;
  }
  a_zoff(p, { c }) {
    const z = this.zoff;
    if (!z || this.phase !== 'play' || this.step !== 'zoff' || z.def == null) return 'Gerade kein Zoff';
    if (!PICK.includes(c)) return 'A, B oder C';
    const dOwner = this.spies[z.def].owner;
    if (p === z.p && !z.a) z.a = c;
    else if (p === dOwner && !z.d) z.d = c;
    else return p === z.p || p === dOwner ? 'Du hast schon gewählt' : 'Du bist nicht beteiligt';
    if (z.a && z.d) this.resolveZoff();
    return null;
  }
  resolveZoff() {
    const z = this.zoff, def = this.spies[z.def], dOwner = def.owner, attWins = z.a !== z.d;
    const att = z.gray ? null : this.spies[z.att];
    this.lastZoff = { at: z.at, a: z.a, d: z.d, attP: z.p, defP: dOwner, gray: z.gray, attWins, defNum: def.num, attNum: att ? att.num : null, defS: def.id, attS: att ? att.id : null, t: Date.now() };
    this.fx.push({ k: 'zoffEnd', ...this.lastZoff });
    z.queue = z.queue.filter(x => x !== z.def);
    if (attWins) {
      this.addLog(z.p, `gewinnt den Zoff (${z.a} gegen ${z.d}) – ${ROLE[dOwner].name} Nr. ${def.num} muss in den Knast`);
      // Akte: an Feind -> zurück nach Hause; an Lady Grau -> bleibt liegen
      if (def.carry != null) this.dropAkte(def, z.gray ? 'here' : 'home');
      this.toKnast(def);
      this.pay(dOwner, z.p, 1);
      if (this.phase === 'ended') return;
      z.queue = z.queue.filter(x => this.spies[x].pos === z.at);
      if (z.gray) { this.zoff = null; this.bonus(z.p); return; }
      if (z.queue.length) { z.def = z.queue.length === 1 ? z.queue[0] : null; z.a = z.d = null; this.setDeadline(); return; }
      this.zoff = null;
      if (z.free) { this.step = 'pre'; this.setDeadline(); return; }
      this.afterArrive(z.p, att, true);
    } else {
      this.addLog(dOwner, `wehrt den Zoff ab (${z.d} erraten)`);
      if (z.gray) {
        this.pay(z.p, dOwner, 1);
      } else {
        if (att.carry != null) this.dropAkte(att, 'home');
        this.toKnast(att);
        this.pay(z.p, dOwner, 1);
      }
      this.zoff = null;
      if (this.phase === 'ended') return;
      if (z.free && !this.players[z.p].out) { this.step = 'pre'; this.setDeadline(); return; }
      this.endTurn();
    }
  }
  // Taler an den Partner schenken (jederzeit während des Spiels)
  a_give(p, { n }) {
    if (this.phase !== 'play') return 'Nicht jetzt';
    const q = this.partner(p);
    if (q < 0) return 'Nur zu viert';
    if (this.players[q].out) return 'Dein Partner ist ausgeschieden';
    if (!(n >= 1 && n <= this.players[p].money)) return 'So viele Taler hast du nicht';
    this.players[p].money -= n; this.players[q].money += n;
    this.addLog(p, `schenkt ${this.players[q].name} ${n} Taler`);
    this.fx.push({ k: 'give', p, q, n });
    return null;
  }
  /* ---------- Einsatzkarten ---------- */
  a_card(p) {
    if (!this.myStep(p, 'pre', 'bonus')) return 'Du bist nicht dran';
    if (this.dice && this.dice.left) return 'Erst fertig würfeln';
    this.dice = null;
    const deck = this.decks[this.team(p)];
    const id = deck.shift();          // oberste Karte ziehen …
    deck.push(id);                    // … und wieder unter den Stapel
    const c = kindOf(id);
    this.lastCard = { p, c, id, t: Date.now() };
    this.fx.push({ k: 'card', p, c, id });
    this.addLog(p, `zieht eine Karte: ${CARD_DE[c]}`);
    const steps = { m2: 2, m3: 3, m4: 4 }[c] || 0;
    this.card = { c, steps };
    if (steps) {
      if (!this.movesFor(p, steps).length) { this.addLog(p, 'kann damit nicht ziehen'); this.endTurn(); return null; }
      this.step = 'card'; this.setDeadline(); return null;
    }
    if (c === 'pause') { this.endTurn(); return null; }
    if (c === 'scheck') { this.pay('box', p, 3); if (this.phase !== 'ended') this.endTurn(); return null; }
    if (c === 'pech') {
      const mine = this.spies.filter(s => s.owner === p && s.carry != null);
      if (!mine.length) this.addLog(p, 'hat keine Akte – nichts passiert');
      mine.forEach(s => { this.dropAkte(s, 'home'); this.addLog(p, 'verliert die Akte – sie fliegt zurück in ihre Botschaft'); });
      this.endTurn(); return null;
    }
    if (c === 'spaeh') {
      if (!this.spaehTargets(p).length) { this.addLog(p, 'gibt nichts mehr zu sehen'); this.bonus(p); return null; }
      this.step = 'spaeh'; this.setDeadline(); return null;
    }
    if (c === 'grau') {
      this.step = 'grau'; this.grau = { trapDone: false }; this.setDeadline(); return null;
    }
    return null;
  }
  spaehTargets(p) {
    const t = this.team(p);
    return this.spies.filter(s => this.isEnemy(s.owner, p) && s.pos !== 'X' && !this.revealed.has(s.id) && !this.known[t].has(s.id)).map(s => s.id);
  }
  a_spaeh(p, { s }) {
    if (!this.myStep(p, 'spaeh')) return 'Nicht jetzt';
    if (!this.spaehTargets(p).includes(s)) return 'Diesen Spion nicht';
    this.known[this.team(p)].add(s);
    this.fx.push({ k: 'spaeh', s, p });
    this.addLog(p, `späht unter den Hut eines Spions von ${ROLE[this.spies[s].owner].name}`);
    this.bonus(p);
    return null;
  }
  grauTargets(p) {
    return this.spies.filter(s => this.isEnemy(s.owner, p) && this.B.nodes[s.pos] && this.B.nodes[s.pos].kind !== 'emb').map(s => s.id);
  }
  a_grauTrap(p, { trap: t }) {
    if (!this.myStep(p, 'grau') || this.grau.trapDone) return 'Nicht jetzt';
    const tr = this.traps.find(x => x.t === t && x.pos);
    if (!tr) return 'Diese Falle steht nicht';
    this.addLog(p, `Lady Grau räumt die ${TRAP_DE[t]} weg`);
    this.fx.push({ k: 'untrap', t, at: tr.pos });
    tr.pos = null; this.grau.trapDone = true;
    return null;
  }
  a_grauAttack(p, { s }) {
    if (!this.myStep(p, 'grau')) return 'Nicht jetzt';
    if (!this.grauTargets(p).includes(s)) return 'Lady Grau kämpft nur außerhalb der Botschaften';
    this.grau = null;
    this.startZoff(p, null, [s], this.spies[s].pos, true);
    return null;
  }
  a_grauDone(p) {
    if (!this.myStep(p, 'grau')) return 'Nicht jetzt';
    this.grau = null;
    this.endTurn();
    return null;
  }
  act(p, m) {
    if (!(Number.isInteger(p) && p >= 0 && p < this.players.length)) return 'Du schaust nur zu';
    if (this.phase === 'ended') return 'Das Spiel ist vorbei';
    if (!m || typeof m.a !== 'string') return 'Unbekannte Aktion';
    if (this.players[p].out) return 'Du bist ausgeschieden';
    const ok = ['envelope', 'give', 'free', 'trap', 'dice', 'roll', 'stopDice', 'expose', 'move', 'card', 'target', 'zoff', 'spaeh', 'grauTrap', 'grauAttack', 'grauDone'];
    if (!ok.includes(m.a)) return 'Unbekannte Aktion';
    for (const k of ['s', 'num', 'n', 'pos']) if (k in m && !Number.isInteger(m[k])) return 'Ungültig';
    return this['a_' + m.a](p, m) || null;
  }
  /* ---------- Zeit ---------- */
  timeout() {
    if (this.phase === 'setup') {
      this.players.forEach((pl, i) => { if (!pl.env.num) pl.env.num = 1 + Math.floor(Math.random() * 3); });
      this.startTurns(); return;
    }
    if (this.phase !== 'play') return;
    const p = this.cur;
    if (this.step === 'zoff') {
      const z = this.zoff;
      if (z.def == null) z.def = z.queue[0];
      if (!z.a) z.a = rnd(PICK);
      if (!z.d) z.d = rnd(PICK);
      this.resolveZoff(); return;
    }
    this.addLog(p, 'Zeit abgelaufen');
    if (this.dice) this.dice.left = 0;
    if (this.step === 'card') { const mv = this.movesFor(p, this.card.steps); if (mv.length) { this.a_move(p, rnd(mv)); return; } this.endTurn(); return; }
    if (this.step === 'spaeh') { const t = this.spaehTargets(p); if (t.length) this.a_spaeh(p, { s: t[0] }); else this.bonus(p); return; }
    if (this.step === 'grau') { this.a_grauDone(p); return; }
    // pre/bonus: ein Feld vor, sonst Karte
    const mv = this.movesFor(p, 1);
    if (mv.length) this.a_move(p, rnd(mv)); else this.a_card(p);
  }
  tick(now, online) {
    if (this.phase === 'ended') return false;
    if (this.deadline && now >= this.deadline) { this.timeout(); return true; }
    if (this.phase === 'setup') {
      let ch = false;
      this.players.forEach((pl, i) => { if (!pl.env.num && !online(pl.pid)) { pl.env.num = 1 + Math.floor(Math.random() * 3); ch = true; } });
      if (ch && this.players.every(q => q.env.num)) this.startTurns();
      return ch;
    }
    // wer beim Zoff offline ist, wählt zufällig
    if (this.step === 'zoff' && this.zoff && this.zoff.def != null) {
      const dOwner = this.spies[this.zoff.def].owner;
      if (!this.zoff.d && !online(this.players[dOwner].pid)) {
        this.offlineD = this.offlineD || now;
        if (now - this.offlineD > 15000) { this.offlineD = null; this.zoff.d = rnd(PICK); if (this.zoff.a) this.resolveZoff(); return true; }
      } else this.offlineD = null;
    }
    if (!online(this.players[this.cur].pid)) {
      this.offlineSince = this.offlineSince || now;
      if (now - this.offlineSince > 20000) { this.offlineSince = null; this.timeout(); return true; }
    } else this.offlineSince = null;
    return false;
  }
  /* ---------- Ansicht ---------- */
  view(i, online) {
    const v = this.baseView(i, online);
    const myTeam = i >= 0 ? this.team(i) : -1;
    const seeNum = s => this.phase === 'ended' || this.revealed.has(s.id) || (i >= 0 && (this.team(s.owner) === myTeam || this.known[myTeam].has(s.id)));
    v.players.forEach((pp, k) => {
      const pl = this.players[k];
      Object.assign(pp, { role: k, team: pl.team, cname: pl.cname, money: pl.money, out: pl.out, emb: pl.emb, ready: !!pl.env.num, envUsed: pl.env.used, target: pl.env.target });
      // Umschlag: eigener und der des Partners (Partner dürfen sich ihre Umschläge zeigen)
      if (this.phase === 'ended' || (i >= 0 && pl.team === myTeam)) pp.env = pl.env.num || 0;
    });
    const z = this.zoff;
    return {
      ...v, n: this.n, mole: this.mole, goal: this.goal, box: this.box, step: this.step,
      board: { w: this.B.w, h: this.B.h, nodes: Object.values(this.B.nodes), edges: this.B.edges, dotted: this.B.dotted },
      spies: this.spies.map(s => ({ id: s.id, owner: s.owner, pos: s.pos, carry: s.carry, num: seeNum(s) ? s.num : null, pub: this.revealed.has(s.id) })),
      akten: this.akten.map(a => ({ id: a.id, team: a.team, home: a.home, pos: a.pos, carrier: a.carrier })),
      traps: this.traps.map(t => ({ t: t.t, pos: t.pos })),
      deck: [this.decks[0].length, this.decks[1].length],
      lastCard: this.lastCard, lastZoff: this.lastZoff,
      card: this.card, pre: this.pre, dice: this.dice, grau: this.grau || null,
      zoff: z ? { p: z.p, gray: z.gray, at: z.at, att: z.att, def: z.def, queue: z.queue, aDone: !!z.a, dDone: !!z.d, defP: z.def != null ? this.spies[z.def].owner : null } : null,
      moves: i === this.cur && this.phase === 'play' ? (this.step === 'card' ? this.movesFor(i, this.card.steps) : ['pre', 'bonus'].includes(this.step) ? this.movesFor(i, 1) : []) : [],
      canTrap: this.anyAkteOut(),
      spaeh: i === this.cur && this.step === 'spaeh' ? this.spaehTargets(i) : [],
      grauT: i === this.cur && this.step === 'grau' ? this.grauTargets(i) : [],
      why: this.why || null,
    };
  }
}

/* ================= Bot ================= */
// kürzeste Schrittzahl von pos zu einem Ziel (für ein Team, Fallen blockieren)
function dist(g, team, from, goals, ignoreTraps) {
  if (!g.B.nodes[from]) return 99;
  const seen = new Map([[from, 0]]), q = [from];
  while (q.length) {
    const c = q.shift(), d = seen.get(c);
    if (goals.includes(c)) return d;
    for (const nx of g.nextOf(team, c)) if (!seen.has(nx) && (ignoreTraps || !g.trapAt(nx))) { seen.set(nx, d + 1); q.push(nx); }
  }
  return 99;
}
// Wie viele Gegner können ein Feld im nächsten Zug mit 1–4 Schritten erreichen? (grobe Gefahr)
function threat(g, p, pos) {
  if (!g.B.nodes[pos]) return 0;
  let t = 0;
  for (const s of g.spies) {
    if (!g.isEnemy(s.owner, p) || !g.B.nodes[s.pos] || g.players[s.owner].out) continue;
    const d = dist(g, g.team(s.owner), s.pos, [pos]);
    if (d === 1) t += 1; else if (d <= 4) t += 0.35;
  }
  return t;
}
function evalState(g, p, level) {
  const T = g.team(p);
  if (g.phase === 'ended') return g.winner && (g.winner.ps ? g.players[g.winner.ps[0]].team : g.players[g.winner.p].team) === T ? 1e6 : -1e6;
  let sc = (g.teamMoney(T) - g.teamMoney(1 - T)) * 3;
  const ownEmbs = g.players.filter(q => q.team === T).map(q => q.emb);
  const foeEmbs = g.akten.filter(a => a.team !== T && a.carrier == null && a.pos === a.home).map(a => a.home);
  const lying = g.akten.filter(a => a.carrier == null && a.team !== T && g.embOwner(a.pos) < 0).map(a => a.pos);
  for (const s of g.spies) {
    if (g.players[s.owner].out || s.pos === 'X') continue;
    const mine = g.team(s.owner) === T, sign = mine ? 1 : -1;
    if (s.pos === 'K') { sc -= sign * 6; continue; }
    const st = g.team(s.owner);
    if (s.carry != null) {
      const home = g.players.filter(q => q.team === st).map(q => q.emb);
      const d = dist(g, st, s.pos, home);
      sc += sign * (40 - d * 4);
      if (level !== 'medium') sc -= sign * threat(g, s.owner, s.pos) * 14;
    } else {
      const goals = mine ? foeEmbs.concat(lying) : g.akten.filter(a => a.team === T && a.carrier == null).map(a => a.pos);
      const d = goals.length ? dist(g, st, s.pos, goals) : 10;
      sc += sign * (12 - Math.min(d, 12)) * 0.9;
      if (level !== 'medium' && g.embOwner(s.pos) < 0) sc -= sign * threat(g, s.owner, s.pos) * 3;
    }
  }
  // Fallen: wie sehr blockieren sie feindliche Akten-Träger
  return sc;
}
// Spielzustand kopieren (für 1-Zug-Vorausschau)
function clone(g) {
  const c = Object.create(Game.prototype);
  Object.assign(c, g);
  c.players = g.players.map(p => ({ ...p, env: { ...p.env } }));
  c.spies = g.spies.map(s => ({ ...s }));
  c.akten = g.akten.map(a => ({ ...a }));
  c.traps = g.traps.map(t => ({ ...t }));
  c.decks = [g.decks[0].slice(), g.decks[1].slice()];
  c.known = [new Set(g.known[0]), new Set(g.known[1])];
  c.revealed = new Set(g.revealed);
  c.pre = g.pre ? { ...g.pre } : null; c.card = g.card ? { ...g.card } : null; c.dice = g.dice ? { ...g.dice, rolls: g.dice.rolls.slice() } : null;
  c.zoff = null; c.log = []; c.fx = []; c.grau = g.grau ? { ...g.grau } : null;
  c.finish = function (w) { this.phase = 'ended'; this.winner = w; };
  c.beginTurnOf = function () { this.step = 'done'; };
  c.bonus = function () { this.step = 'done'; this.gotBonus = true; };
  c.setDeadline = () => {};
  return c;
}
// erwarteter Wert eines Zuges (Zoff: Angreifer gewinnt zu 2/3)
function scoreMove(g, p, mv, level) {
  const c = clone(g);
  const sp = c.spies[mv.s];
  c.step = 'moving';
  sp.pos = mv.to; if (sp.carry != null) c.akten[sp.carry].pos = mv.to;
  const foes = c.spiesAt(mv.to).filter(o => c.isEnemy(o.owner, p));
  if (!foes.length) { c.afterArrive(p, sp, false); return evalState(c, p, level) + (c.gotBonus ? 8 : 0); }
  // gewinnen: alle Gegner in den Knast
  const w = clone(c);
  for (const f of foes) { const fs = w.spies[f.id]; if (fs.carry != null) { w.akten[fs.carry].carrier = null; w.akten[fs.carry].pos = w.akten[fs.carry].home; fs.carry = null; } fs.pos = 'K'; w.players[fs.owner].money -= 1; w.players[p].money += 1; }
  w.afterArrive(p, w.spies[mv.s], true);
  const win = evalState(w, p, level) + 8;
  const l = clone(c);
  const ls = l.spies[mv.s]; if (ls.carry != null) { l.akten[ls.carry].carrier = null; l.akten[ls.carry].pos = l.akten[ls.carry].home; ls.carry = null; } ls.pos = 'K'; l.players[p].money -= 1;
  const lose = evalState(l, p, level);
  const pw = Math.pow(2 / 3, foes.length);
  return pw * win + (1 - pw) * lose;
}
function botAct(g, p, level) {
  const T = g.team(p);
  if (g.phase === 'setup') return { a: 'envelope', num: 1 + Math.floor(Math.random() * 3) };
  if (g.step === 'zoff') {
    const z = g.zoff;
    if (z.def == null) {
      // Träger der Akte zuerst, sonst irgendwen
      const q = z.queue.slice().sort((a, b) => (g.spies[b].carry != null) - (g.spies[a].carry != null));
      return { a: 'target', s: q[0] };
    }
    return { a: 'zoff', c: rnd(PICK) }; // gleichverteilt ist die beste Strategie
  }
  const me = g.players[p];
  const moves1 = g.movesFor(p, 1);
  if (g.step === 'card') {
    const mv = g.movesFor(p, g.card.steps);
    if (level === 'easy') return { a: 'move', ...rnd(mv) };
    return { a: 'move', ...best(mv, m => scoreMove(g, p, m, level)) };
  }
  if (g.step === 'spaeh') {
    const t = g.spaehTargets(p);
    // bevorzugt Spione der Farbe aus dem eigenen Umschlag
    const pref = t.filter(s => g.spies[s].owner === me.env.target);
    return { a: 'spaeh', s: (pref.length ? pref : t)[0] };
  }
  if (g.step === 'grau') {
    const targets = g.grauTargets(p);
    if (!g.grau.trapDone && level !== 'easy') {
      // Falle vor eigenem Akten-Träger wegräumen
      const carrier = g.spies.find(s => s.owner === p && s.carry != null && g.B.nodes[s.pos]);
      const tr = g.traps.find(t => t.pos);
      if (tr && (carrier || level === 'expert')) return { a: 'grauTrap', trap: tr.t };
    }
    if (targets.length) {
      const sc = s => (g.spies[s].carry != null ? 50 : 0) - dist(g, g.team(g.spies[s].owner), g.spies[s].pos, g.players.filter(q => q.team === T).map(q => q.emb)) + Math.random();
      return { a: 'grauAttack', s: level === 'easy' ? rnd(targets) : targets.slice().sort((a, b) => sc(b) - sc(a))[0] };
    }
    return { a: 'grauDone' };
  }
  if (g.step === 'pre' && g.dice && g.dice.left) {
    // weiterwürfeln, solange noch eine Falle steht
    return g.traps.some(t => t.pos) ? { a: 'roll' } : { a: 'stopDice' };
  }
  if (g.step === 'pre') {
    // 1) Maulwurf entlarven, wenn sicher bekannt
    if (!me.env.used && level !== 'easy') {
      const known = g.spies.find(s => s.owner === me.env.target && s.pos !== 'X' && s.num === me.env.num && (g.revealed.has(s.id) || g.known[T].has(s.id)));
      // wer die anderen beiden Nummern kennt, kennt auch die dritte
      let cand = known;
      if (!cand && (level === 'hard' || level === 'expert')) {
        const theirs = g.spies.filter(s => s.owner === me.env.target && s.pos !== 'X' && s.num > 0);
        const unknown = theirs.filter(s => !(g.revealed.has(s.id) || g.known[T].has(s.id)));
        const seen = theirs.filter(s => g.revealed.has(s.id) || g.known[T].has(s.id)).map(s => s.num);
        if (unknown.length === 1 && !seen.includes(me.env.num) && seen.length === 2) cand = unknown[0];
      }
      if (cand) {
        const hurry = cand.carry != null || level === 'medium' || level === 'expert' || dist(g, g.team(cand.owner), cand.pos, g.players.filter(q => q.team === T).map(q => q.emb)) <= 4;
        if (hurry) return { a: 'expose', s: cand.id };
      }
    }
    // 2) Spione freikaufen
    const jailed = g.spies.filter(s => s.owner === p && s.pos === 'K');
    if (jailed.length && g.ownInEmb(p, me.emb) < 2 && me.money >= (level === 'easy' ? 1 : 3)) return { a: 'free', s: jailed[0].id };
    // 3) Falle vor einen feindlichen Akten-Träger
    if (!g.pre.trap && level !== 'easy' && me.money >= 4 && g.anyAkteOut()) {
      const foeCarrier = g.spies.find(s => g.isEnemy(s.owner, p) && s.carry != null && g.B.nodes[s.pos]);
      const free = g.traps.find(t => !t.pos);
      if (foeCarrier && free) {
        const ft = g.team(foeCarrier.owner), home = g.players.filter(q => q.team === ft).map(q => q.emb);
        // Feld auf dem kürzesten Heimweg, möglichst nahe vor dem Träger
        let best0 = null, bd = 99;
        for (const nx of Object.keys(g.B.nodes)) {
          const nd = g.B.nodes[nx];
          if (nd.kind === 'emb' || g.spiesAt(nx).length || g.trapAt(nx) || g.aktenAt(nx).length) continue;
          const d1 = dist(g, ft, foeCarrier.pos, [nx]);
          if (d1 < 1 || d1 > 3) continue;
          if (dist(g, ft, nx, home) + d1 !== dist(g, ft, foeCarrier.pos, home)) continue;
          if (d1 < bd) { bd = d1; best0 = nx; }
        }
        if (best0) return { a: 'trap', trap: free.t, at: best0 };
      }
    }
    // 4) Falle blockiert eigenen Akten-Träger -> würfeln
    if (!g.pre.dice && (level === 'hard' || level === 'expert')) {
      const carrier = g.spies.find(s => s.owner === p && s.carry != null && g.B.nodes[s.pos]);
      if (carrier && g.traps.some(t => t.pos)) {
        const home = g.players.filter(q => q.team === T).map(q => q.emb);
        if (dist(g, T, carrier.pos, home) > dist(g, T, carrier.pos, home, true) + 1 && me.money >= 4) return { a: 'dice', n: 2 };
      }
    }
  }
  // Hauptzug: 1 Feld oder Karte
  if (level === 'easy') {
    if (moves1.length && Math.random() < 0.6) return { a: 'move', ...rnd(moves1) };
    return { a: 'card' };
  }
  let bestMove = null, bestVal = -Infinity;
  for (const m of moves1) { const v = scoreMove(g, p, m, level); if (v > bestVal) { bestVal = v; bestMove = m; } }
  // Karte: erwarteter Wert (Experte kennt die Reihenfolge des Stapels)
  const deck = g.decks[T];
  const cardVal = c => {
    const st = { m2: 2, m3: 3, m4: 4 }[c];
    if (st) { const mv = g.movesFor(p, st); return mv.length ? Math.max(...mv.map(m => scoreMove(g, p, m, level))) : evalState(g, p, level) - 2; }
    const base = evalState(g, p, level);
    if (c === 'scheck') return base + 9;
    if (c === 'grau') return base + (g.grauTargets(p).length ? 7 : 1);
    if (c === 'spaeh') return base + (g.mole ? 5 : 0) + (bestVal > -Infinity ? Math.max(0, bestVal - base) : 0);
    if (c === 'pech') return base - (g.spies.some(s => s.owner === p && s.carry != null) ? 45 : 1);
    return base - 1;
  };
  let cardV;
  // der Experte merkt sich die Reihenfolge des Stapels und weiß, welche Karte oben liegt
  const kinds = deck.map(id => cardVal(kindOf(id))), avg = kinds.reduce((a, b) => a + b, 0) / kinds.length;
  cardV = avg;
  if (level === 'expert') {
    // der Experte kennt die oberste Karte: gute nimmt er sicher mit, Pech mit eigener Akte vermeidet er
    const top = kindOf(deck[0]), v = cardVal(top);
    cardV = top === 'pech' && g.spies.some(s => s.owner === p && s.carry != null) ? v : Math.max(avg, v);
  }
  if (bestMove && bestVal >= cardV - (level === 'medium' ? 4 : 0)) return { a: 'move', ...bestMove };
  return { a: 'card' };
}
function best(arr, f) { let b = arr[0], bv = -Infinity; for (const x of arr) { const v = f(x); if (v > bv) { bv = v; b = x; } } return b; }

const bot = {
  speed: 0.8,
  needs: (g, i) => {
    if (g.phase === 'setup') return !g.players[i].env.num;
    if (g.phase !== 'play' || g.players[i].out) return false;
    if (g.step === 'zoff') return g.zoffNeeds(i);
    return g.cur === i;
  },
  act: (g, i, level) => botAct(g, i, level),
};

module.exports = {
  bot,
  id: 'agentenzoff', name: 'Agentenzoff', tag: 'Spionage im Team', aliases: ['Spion & Spion', 'Spion und Spion', 'Spion&Spion', 'Spion Spion', 'Spy vs Spy', 'Spy vs. Spy'],
  minPlayers: 2, maxPlayers: 4, cats: ['brett', 'gruppe'],
  countOk: n => n === 2 || n === 4, countMsg: 'Agentenzoff geht zu zweit oder zu viert',
  Game, SETTINGS,
  defaultSettings: () => ({ turnTime: 60, mole: 'off' }),
  sanitize: (cur, input) => sanitizeBySpec(SETTINGS, cur, input),
  _test: { BOARDS, DECK, DECK_IDS, BEATS, DIE_COST, dist, clone, scoreMove, evalState },
};
