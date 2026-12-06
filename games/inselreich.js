'use strict';
// Inselreich – Spiellogik (Server)

const RES = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
const RES_DE = { wood: 'Holz', brick: 'Lehm', sheep: 'Wolle', wheat: 'Getreide', ore: 'Erz' };
const COST = {
  road: { wood: 1, brick: 1 },
  settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1 },
  city: { wheat: 2, ore: 3 },
  dev: { sheep: 1, wheat: 1, ore: 1 },
};
const DEV_BASE = { knight: 14, vp: 5, road: 2, plenty: 2, monopoly: 2 };
const DEV_DE = { knight: 'Ritter', vp: 'Siegpunkt', road: 'Straßenbau', plenty: 'Erfindung', monopoly: 'Monopol' };
const COLORS = ['#e5484d', '#3e8ef7', '#f5a524', '#f4f1ea', '#30a46c', '#9d5bd2', '#ec5fa8', '#12a594', '#b08463', '#5b5bd6', '#99d52a', '#ff7a3d'];
const CORNERS = [[0, -2], [1, -1], [1, 1], [0, 2], [-1, 1], [-1, -1]];
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const NUMS = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];
const RES_PATTERN = ['wood', 'sheep', 'wheat', 'brick', 'ore', 'wood', 'sheep', 'wheat', 'wood', 'sheep', 'wheat', 'brick', 'ore', 'wood', 'sheep', 'wheat', 'brick', 'ore'];

const rnd = n => Math.floor(Math.random() * n);
const pick = a => a[rnd(a.length)];
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const zero = () => ({ wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 });
const sumRes = r => RES.reduce((s, k) => s + (r[k] || 0), 0);
const hk = (q, r) => q + ',' + r;
const hdist = (a, b) => (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[0] + a[1] - b[0] - b[1])) / 2;
const colorFor = i => i < COLORS.length ? COLORS[i] : `hsl(${Math.round(i * 137.5) % 360} 65% 58%)`;
function clean(r) { const o = zero(); if (r && typeof r === 'object') for (const k of RES) o[k] = Math.max(0, Math.min(99, r[k] | 0)); return o; }

// ---------- Karten ----------
const { landShape } = require('./laender');
function hexRange(R, cq = 0, cr = 0) {
  const o = [];
  for (let q = -R; q <= R; q++) for (let r = Math.max(-R, -q - R); r <= Math.min(R, -q + R); r++) o.push([q + cq, r + cr]);
  return o;
}
function uniq(list) { const s = new Set(); return list.filter(([q, r]) => { const k = hk(q, r); if (s.has(k)) return false; s.add(k); return true; }); }
function blob(n, rnd = Math.random, bias = null, start = [[0, 0]]) {
  const set = new Map(start.map(h => [hk(...h), h]));
  while (set.size < n) {
    const cand = new Map();
    for (const [q, r] of set.values()) for (const [dq, dr] of DIRS) {
      const k = hk(q + dq, r + dr); if (set.has(k)) continue;
      const c = cand.get(k) || { h: [q + dq, r + dr], w: 0 }; c.w++; cand.set(k, c);
    }
    const arr = [...cand.values()];
    const wt = c => c.w ** 3 * (bias ? bias(c.h) : 1);
    let x = rnd() * arr.reduce((s, c) => s + wt(c), 0), chosen = arr[arr.length - 1];
    for (const c of arr) { x -= wt(c); if (x <= 0) { chosen = c; break; } }
    set.set(hk(...chosen.h), chosen.h);
  }
  return [...set.values()];
}
// ---------- Zufallsinsel (aus Startwert, damit die Lobby-Vorschau genau der späteren Karte entspricht) ----------
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const ZUFALL_SIZES = { s: 20, m: 32, l: 48 };
function zufallShape(seed, size, players) {
  const rnd = mulberry(seed || 1);
  const n = Math.max(ZUFALL_SIZES[size] || 32, Math.ceil((players || 3) * 4.2));
  const style = ['insel', 'insel', 'lang', 'zwei', 'bucht'][Math.floor(rnd() * 5)];
  if (style === 'lang') {
    const ang = Math.floor(rnd() * 3); // Richtung der langen Achse
    return blob(n, rnd, ([q, r]) => Math.exp(-0.55 * Math.abs([r, q, -q - r][ang])));
  }
  if (style === 'zwei') {
    const a = blob(Math.ceil(n * 0.55), rnd), b = blob(n - a.length, rnd);
    const dist = (x, y) => (Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[0] + x[1] - y[0] - y[1])) / 2;
    const [dq, dr] = DIRS[Math.floor(rnd() * 6)];
    // zweite Insel so weit verschieben, dass genau ein Streifen Wasser dazwischen liegt
    for (let k = 1; k < 40; k++) {
      const moved = b.map(([q, r]) => [q + dq * k, r + dr * k]);
      if (Math.min(...moved.flatMap(x => a.map(y => dist(x, y)))) >= 2) return [...a, ...moved];
    }
    return a;
  }
  if (style === 'bucht') {
    // Insel mit einem See in der Mitte
    const shape = blob(n + 3, rnd);
    const set = new Set(shape.map(h => hk(...h)));
    const inner = shape.filter(([q, r]) => DIRS.every(([x, y]) => set.has(hk(q + x, r + y))));
    if (inner.length >= 4) {
      const c = inner[Math.floor(rnd() * inner.length)], lake = new Set([hk(...c)]);
      for (const [x, y] of DIRS) { const h = [c[0] + x, c[1] + y]; if (lake.size < 3 && inner.some(i => hk(...i) === hk(...h)) && rnd() < 0.6) lake.add(hk(...h)); }
      return shape.filter(h => !lake.has(hk(...h)));
    }
    return shape;
  }
  return blob(n, rnd);
}
const MAPS = [
  { id: 'auto', name: 'Auto', tag: 'passt sich an' },
  { id: 'klassisch', name: 'Klassisch', tag: '2–4' },
  { id: 'lagune', name: 'Lagune', tag: '3–5' },
  { id: 'zwillinge', name: 'Zwillinge', tag: '4–6' },
  { id: 'weite', name: 'Weite', tag: '4–7' },
  { id: 'kontinent', name: 'Kontinent', tag: '6–11' },
  { id: 'gigant', name: 'Gigant', tag: '10+' },
  { id: 'wildnis', name: 'Wildnis', tag: 'zufällig' },
  { id: 'zufall', name: 'Zufall', tag: 'selbst würfeln' },
  { id: 'land', name: 'Land', tag: 'echtes Land' },
];
function shapeFor(id, n, settings = {}) {
  switch (id) {
    case 'zufall': return zufallShape(settings.seed, settings.mapSize, n);
    case 'land': { const L = landShape(settings.country, settings.mapSize, n); return L ? L.shape : zufallShape(settings.seed, settings.mapSize, n); }
    case 'klassisch': return hexRange(2);
    case 'lagune': return hexRange(3).filter(h => hdist(h, [0, 0]) > 1);
    case 'zwillinge': return uniq([...hexRange(2, -1, -1), ...hexRange(2, 2, 1)]);
    case 'weite': return hexRange(3);
    case 'kontinent': return hexRange(4);
    case 'gigant': return hexRange(5);
    case 'wildnis': return blob(Math.max(22, Math.ceil(n * 5.5)));
    default: {
      const need = Math.max(19, Math.ceil(n * 4.5)); let R = 2;
      while (3 * R * (R + 1) + 1 < need) R++;
      return hexRange(R);
    }
  }
}
const MAP_INFO = MAPS.map(m => ({ ...m, preview: m.id === 'wildnis' ? blob(26) : m.id === 'zufall' ? zufallShape(7, 'm', 4) : m.id === 'land' ? landShape('Österreich', 's', 4).shape : shapeFor(m.id, 4) }));

function buildBoard(shape) {
  const hexes = shape.map(([q, r], i) => ({ i, q, r, res: null, num: null, v: [] }));
  const hexIdx = new Map(hexes.map(h => [hk(h.q, h.r), h.i]));
  const vmap = new Map(), emap = new Map(), vertices = [], edges = [];
  const getV = (x, y) => {
    const k = x + ',' + y;
    if (!vmap.has(k)) { const v = { i: vertices.length, x, y, hexes: [], adj: [], edges: [], harbor: null }; vertices.push(v); vmap.set(k, v); }
    return vmap.get(k);
  };
  for (const h of hexes) {
    const cx = 2 * h.q + h.r, cy = 3 * h.r;
    const cs = CORNERS.map(([dx, dy]) => getV(cx + dx, cy + dy));
    cs.forEach(v => v.hexes.push(h.i));
    h.v = cs.map(v => v.i);
    for (let k = 0; k < 6; k++) {
      const a = cs[k], b = cs[(k + 1) % 6];
      const lo = Math.min(a.i, b.i), hi = Math.max(a.i, b.i), key = lo + '-' + hi;
      let e = emap.get(key);
      if (!e) {
        e = { i: edges.length, a: lo, b: hi, hexes: [] }; edges.push(e); emap.set(key, e);
        a.edges.push(e.i); b.edges.push(e.i); a.adj.push(b.i); b.adj.push(a.i);
      }
      e.hexes.push(h.i);
    }
  }
  // Wasser rundherum
  const water = new Map();
  for (const h of hexes) for (const [dq, dr] of DIRS) {
    const k = hk(h.q + dq, h.r + dr);
    if (!hexIdx.has(k)) water.set(k, [h.q + dq, h.r + dr]);
  }
  // Rohstoffe
  const n = hexes.length, nDes = Math.max(1, Math.round(n / 19));
  const pool = [];
  for (let i = 0; pool.length < n - nDes; i++) pool.push(RES_PATTERN[i % RES_PATTERN.length]);
  for (let i = 0; i < nDes; i++) pool.push('desert');
  shuffle(pool).forEach((r, i) => { hexes[i].res = r; });
  // Zahlen (6/8 nicht nebeneinander)
  const prod = hexes.filter(h => h.res !== 'desert');
  const nums = []; for (let i = 0; nums.length < prod.length; i++) nums.push(NUMS[i % NUMS.length]);
  const nb = h => DIRS.map(([dq, dr]) => hexIdx.get(hk(h.q + dq, h.r + dr))).filter(x => x !== undefined).map(i => hexes[i]);
  for (let tries = 0; tries < 3000; tries++) {
    shuffle(nums); prod.forEach((h, i) => { h.num = nums[i]; });
    const bad = prod.some(h => (h.num === 6 || h.num === 8) && nb(h).some(o => o.num === 6 || o.num === 8));
    if (!bad) break;
  }
  // Häfen
  const coast = edges.filter(e => e.hexes.length === 1);
  const cxAll = hexes.reduce((s, h) => s + (2 * h.q + h.r) * Math.sqrt(3) / 2, 0) / n;
  const cyAll = hexes.reduce((s, h) => s + 1.5 * h.r, 0) / n;
  const ang = e => {
    const a = vertices[e.a], b = vertices[e.b];
    return Math.atan2((a.y + b.y) / 4 - cyAll, (a.x + b.x) * Math.sqrt(3) / 4 - cxAll);
  };
  coast.sort((a, b) => ang(a) - ang(b));
  const count = Math.max(3, Math.round(coast.length / 3.4));
  const types = [];
  const cyc = ['any', 'wood', 'brick', 'any', 'sheep', 'wheat', 'any', 'ore', 'any'];
  for (let i = 0; i < count; i++) types.push(cyc[i % cyc.length]);
  shuffle(types);
  const blocked = new Set(), harbors = [];
  const step = coast.length / count, off = Math.random() * step;
  for (let k = 0; k < count; k++) {
    const start = Math.floor(off + k * step);
    for (let j = 0; j < Math.ceil(step); j++) {
      const e = coast[(start + j) % coast.length];
      if (blocked.has(e.a) || blocked.has(e.b)) continue;
      const type = types[harbors.length];
      harbors.push({ e: e.i, type, h: e.hexes[0] });
      for (const v of [e.a, e.b]) { vertices[v].harbor = type; blocked.add(v); vertices[v].adj.forEach(x => blocked.add(x)); }
      break;
    }
  }
  return { hexes, vertices, edges, water: [...water.values()], harbors };
}

// ---------- Spiel ----------
class Game {
  constructor(seats, settings) {
    this.id = Math.random().toString(36).slice(2, 10);
    this.settings = settings;
    this.teams = settings.mode === 'teams';
    let order;
    if (this.teams) {
      const groups = {};
      for (const s of shuffle([...seats])) (groups[s.team] = groups[s.team] || []).push(s);
      const gs = shuffle(Object.values(groups));
      const max = Math.max(...gs.map(g => g.length));
      order = [];
      for (let i = 0; i < max; i++) for (const g of gs) if (g[i]) order.push(g[i]);
    } else order = shuffle([...seats]);
    this.players = order.map((s, i) => ({
      pid: s.pid, name: s.name, team: this.teams ? s.team : i, color: colorFor(i),
      res: zero(), dev: [], knights: 0, pieces: { road: 15, settlement: 5, city: 4 }, roadLen: 0,
    }));
    const n = this.players.length;
    this.B = buildBoard(shapeFor(settings.map, n, settings));
    this.SB = {
      hexes: this.B.hexes.map(h => ({ q: h.q, r: h.r, res: h.res, num: h.num })),
      verts: this.B.vertices.map(v => [v.x, v.y]),
      edges: this.B.edges.map(e => [e.a, e.b]),
      water: this.B.water, harbors: this.B.harbors,
    };
    const bankN = Math.max(20, n * 5); // 20 bei 4 Spielern, +5 pro weiterem Spieler
    this.bank = {}; RES.forEach(r => { this.bank[r] = bankN; });
    const mult = Math.max(1, Math.ceil(n / 4));
    this.deck = [];
    for (const [k, c] of Object.entries(DEV_BASE)) for (let i = 0; i < c * mult; i++) this.deck.push(k);
    shuffle(this.deck);
    this.bld = new Array(this.B.vertices.length).fill(null);
    this.roads = new Array(this.B.edges.length).fill(-1);
    this.robber = Math.max(0, this.B.hexes.findIndex(h => h.res === 'desert'));
    this.turn = 0;
    const idx = [...this.players.keys()];
    this.setupQueue = [...idx, ...[...idx].reverse()];
    this.setupCount = 0;
    this.phase = 'setup'; this.setupStep = 'settlement'; this.setupLast = null;
    this.dice = null; this.hasRolled = false; this.devPlayed = false; this.freeRoads = 0;
    this.discardNeed = {}; this.victims = []; this.trade = null; this.tradeId = 0;
    this.lr = { p: -1, len: 0 }; this.la = { p: -1, n: 0 };
    this.log = []; this.fx = []; this.winner = null; this.afk = false;
    this.T = (settings.turnTime | 0) * 1000; this.deadline = null; this.pausedLeft = 0; this.offlineSince = null;
    this.cur = this.setupQueue[0];
    this.setDeadline(this.T);
    const landMap = settings.map === 'land' ? landShape(settings.country, settings.mapSize, n) : null;
    this.addLog(null, landMap ? `Das Spiel beginnt – Karte: ${landMap.name}` : 'Das Spiel beginnt');
    this.fx.push({ k: 'turn', p: this.cur });
  }

  addLog(p, m) { this.log.push({ p, m, ts: Date.now() }); if (this.log.length > 200) this.log.splice(0, 50); }
  setDeadline(ms) { this.deadline = this.T ? Date.now() + (this.afk ? Math.min(ms, 8000) : ms) : null; }
  mates(a, b) { return this.teams && a !== b && this.players[a].team === this.players[b].team; }
  has(p, c) { const r = this.players[p].res; return RES.every(k => r[k] >= (c[k] || 0)); }
  pay(p, c) { const r = this.players[p].res; for (const k of RES) { const x = c[k] || 0; r[k] -= x; this.bank[k] += x; } }
  give(p, res, n) { const g = Math.min(n, this.bank[res]); this.bank[res] -= g; this.players[p].res[res] += g; return g; }

  act(p, m) {
    if (!this.players[p]) return 'Du spielst nicht mit';
    if (this.phase === 'ended') return 'Das Spiel ist vorbei';
    if (!m || typeof m.a !== 'string' || !Object.prototype.hasOwnProperty.call(Game.prototype, 'a_' + m.a)) return 'Unbekannte Aktion';
    const f = this['a_' + m.a];
    // Feld-, Kanten- und Spieler-Nummern müssen echte Zahlen im gültigen Bereich sein
    const lim = { v: this.B.vertices.length, e: this.B.edges.length, h: this.B.hexes.length, to: this.players.length }; // 't' ist beim Browser der Nachrichtentyp
    for (const k in lim) if (m[k] !== undefined && !(Number.isInteger(m[k]) && m[k] >= 0 && m[k] < lim[k])) return 'Ungültiger Zug';
    const err = f.call(this, p, m);
    if (!err) this.checkWin();
    return err || null;
  }

  // --- Platzierungsregeln
  canSettle(p, v, setup) {
    if (this.bld[v]) return false;
    const V = this.B.vertices[v];
    if (V.adj.some(a => this.bld[a])) return false;
    if (setup) return true;
    return V.edges.some(e => this.roads[e] === p);
  }
  canRoad(p, e, setupV) {
    if (this.roads[e] !== -1) return false;
    const E = this.B.edges[e];
    if (setupV != null) return E.a === setupV || E.b === setupV;
    for (const v of [E.a, E.b]) {
      const b = this.bld[v];
      if (b && b.p === p) return true;
      if (b) continue;
      if (this.B.vertices[v].edges.some(x => x !== e && this.roads[x] === p)) return true;
    }
    return false;
  }
  validSettlements(p, setup) { const o = []; for (let v = 0; v < this.bld.length; v++) if (this.canSettle(p, v, setup)) o.push(v); return o; }
  validRoads(p, setupV) { const o = []; for (let e = 0; e < this.roads.length; e++) if (this.canRoad(p, e, setupV)) o.push(e); return o; }
  validCities(p) { const o = []; this.bld.forEach((b, v) => { if (b && b.p === p && b.type === 'settlement') o.push(v); }); return o; }

  // --- Aufbau
  a_setupSettlement(p, { v }) {
    if (this.phase !== 'setup' || p !== this.cur || this.setupStep !== 'settlement') return 'Nicht jetzt';
    if (!this.B.vertices[v] || !this.canSettle(p, v, true)) return 'Hier nicht möglich';
    this.bld[v] = { p, type: 'settlement' }; this.players[p].pieces.settlement--;
    this.setupLast = v; this.setupStep = 'road';
    this.fx.push({ k: 'build', type: 'settlement', v, p });
    this.addLog(p, 'setzt eine Siedlung');
    if (this.setupCount >= this.players.length) {
      const items = [];
      for (const h of this.B.vertices[v].hexes) {
        const hx = this.B.hexes[h];
        if (hx.res !== 'desert' && this.give(p, hx.res, 1)) items.push({ h, v, p, res: hx.res, n: 1 });
      }
      if (items.length) this.fx.push({ k: 'prod', items });
    }
    if (!this.validRoads(p, v).length) this.advanceSetup();
    return null;
  }
  a_setupRoad(p, { e }) {
    if (this.phase !== 'setup' || p !== this.cur || this.setupStep !== 'road') return 'Nicht jetzt';
    if (!this.B.edges[e] || !this.canRoad(p, e, this.setupLast)) return 'Hier nicht möglich';
    this.roads[e] = p; this.players[p].pieces.road--;
    this.fx.push({ k: 'build', type: 'road', e, p });
    this.updateLongest();
    this.advanceSetup();
    return null;
  }
  advanceSetup() {
    this.setupQueue.shift(); this.setupCount++;
    this.setupStep = 'settlement'; this.setupLast = null;
    if (!this.setupQueue.length) { this.beginTurn(0); return; }
    this.cur = this.setupQueue[0];
    this.fx.push({ k: 'turn', p: this.cur });
    this.setDeadline(this.T);
  }
  beginTurn(i) {
    this.turn++; this.cur = i; this.phase = 'roll';
    this.hasRolled = false; this.devPlayed = false; this.trade = null; this.freeRoads = 0; this.afk = false; this.dice = this.dice;
    this.setDeadline(this.T);
    this.fx.push({ k: 'turn', p: i });
  }
  nextTurn() { this.beginTurn((this.cur + 1) % this.players.length); }

  // --- Würfeln
  a_roll(p) {
    if (this.phase !== 'roll' || p !== this.cur) return 'Nicht jetzt';
    const d = [1 + rnd(6), 1 + rnd(6)], s = d[0] + d[1];
    this.dice = d; this.hasRolled = true;
    const ev = { k: 'dice', d, p, items: [] };
    this.fx.push(ev);
    this.addLog(p, `würfelt ${s}`);
    if (s === 7) {
      this.discardNeed = {};
      if (this.teams) {
        // Team-Regel: zählt das ganze Team zusammen; ab 6 Karten pro Mitglied (bei 2er-Teams 12) gibt
        // nur das Mitglied mit den meisten Karten die Hälfte seiner Karten ab
        const byTeam = {};
        this.players.forEach((pl, i) => (byTeam[pl.team] = byTeam[pl.team] || []).push(i));
        for (const ms of Object.values(byTeam)) {
          const total = ms.reduce((a, i) => a + sumRes(this.players[i].res), 0);
          if (total < 6 * ms.length) continue;
          const most = ms.reduce((a, b) => sumRes(this.players[b].res) > sumRes(this.players[a].res) ? b : a);
          const own = sumRes(this.players[most].res);
          if (own >= 2) this.discardNeed[most] = Math.floor(own / 2);
        }
      } else this.players.forEach((pl, i) => { const t = sumRes(pl.res); if (t > 7) this.discardNeed[i] = Math.floor(t / 2); });
      if (Object.keys(this.discardNeed).length) {
        this.phase = 'discard';
        this.pausedLeft = this.deadline ? this.deadline - Date.now() : 0;
        this.deadline = this.T ? Date.now() + 30000 : null;
      } else this.phase = 'robber';
    } else {
      ev.items = this.produce(s);
      this.phase = 'main';
    }
    return null;
  }
  produce(s) {
    const items = [], want = this.players.map(() => zero());
    this.B.hexes.forEach((h, hi) => {
      if (h.num !== s || hi === this.robber) return;
      for (const v of h.v) {
        const b = this.bld[v]; if (!b) continue;
        const n = b.type === 'city' ? 2 : 1;
        want[b.p][h.res] += n; items.push({ h: hi, v, p: b.p, res: h.res, n });
      }
    });
    const blocked = new Set();
    for (const r of RES) {
      const tot = want.reduce((a, w) => a + w[r], 0);
      if (tot > this.bank[r] && want.filter(w => w[r] > 0).length > 1) blocked.add(r);
    }
    want.forEach((w, p) => {
      const got = [];
      for (const r of RES) { if (!w[r] || blocked.has(r)) continue; const g = this.give(p, r, w[r]); if (g) got.push(g + ' ' + RES_DE[r]); }
      if (got.length) this.addLog(p, 'erhält ' + got.join(', '));
    });
    for (const r of blocked) this.addLog(null, `Die Bank hat zu wenig ${RES_DE[r]}`);
    return items.filter(it => !blocked.has(it.res));
  }

  // --- Räuber
  a_discard(p, { res }) {
    if (this.phase !== 'discard' || !(p in this.discardNeed)) return 'Nicht jetzt';
    const need = this.discardNeed[p], c = clean(res);
    if (sumRes(c) !== need || !this.has(p, c)) return `Wähle genau ${need} Karten`;
    this.pay(p, c); delete this.discardNeed[p];
    this.addLog(p, `wirft ${need} Karten ab`);
    if (!Object.keys(this.discardNeed).length) this.toRobber();
    return null;
  }
  toRobber() {
    this.phase = 'robber';
    this.deadline = this.T ? Date.now() + (this.afk ? 8000 : Math.max(this.pausedLeft, 15000)) : null;
  }
  victimsAt(p, h) {
    const s = new Set();
    for (const v of this.B.hexes[h].v) {
      const b = this.bld[v];
      if (b && b.p !== p && !this.mates(p, b.p) && sumRes(this.players[b.p].res) > 0) s.add(b.p);
    }
    return [...s];
  }
  a_robber(p, { h }) {
    if (this.phase !== 'robber' || p !== this.cur) return 'Nicht jetzt';
    if (!this.B.hexes[h] || h === this.robber) return 'Ungültiges Feld';
    this.robber = h;
    this.fx.push({ k: 'robber', h, p });
    this.addLog(p, 'versetzt den Räuber');
    const vs = this.victimsAt(p, h);
    if (!vs.length) this.afterRobber();
    else if (vs.length === 1) { this.stealTeam(p, vs[0]); this.afterRobber(); }
    else { this.victims = vs; this.phase = 'steal'; }
    return null;
  }
  a_steal(p, m) {
    const t = m.to != null ? m.to : m.t;   // 'to' vom Browser ('t' ist dort schon der Nachrichtentyp)
    if (this.phase !== 'steal' || p !== this.cur || !this.victims.includes(t)) return 'Nicht jetzt';
    this.stealTeam(p, t); this.afterRobber();
    return null;
  }
  // Team-Regel: liegen beide (alle) Mitglieder eines gegnerischen Teams am Räuberfeld, bekommt man von jedem eine Karte
  stealTeam(p, t) {
    this.steal(p, t);
    if (!this.teams) return;
    const adj = this.victimsAt(p, this.robber);
    for (const o of adj) if (o !== t && this.players[o].team === this.players[t].team) this.steal(p, o);
  }
  steal(p, t) {
    const r = this.players[t].res, pool = [];
    RES.forEach(k => { for (let i = 0; i < r[k]; i++) pool.push(k); });
    if (!pool.length) return;
    const k = pick(pool); r[k]--; this.players[p].res[k]++;
    this.fx.push({ k: 'steal', p, t, res: k });
    this.addLog(p, `beraubt ${this.players[t].name}`);
  }
  afterRobber() { this.victims = []; this.phase = this.hasRolled ? 'main' : 'roll'; }

  // --- Bauen
  a_road(p, { e }) {
    const free = this.phase === 'roadBuilding';
    if (p !== this.cur || (this.phase !== 'main' && !free)) return 'Nicht jetzt';
    if (!this.B.edges[e] || !this.canRoad(p, e)) return 'Hier nicht möglich';
    const pl = this.players[p];
    if (pl.pieces.road <= 0) return 'Keine Straßen mehr übrig';
    if (!free) { if (!this.has(p, COST.road)) return 'Zu wenig Rohstoffe'; this.pay(p, COST.road); }
    this.roads[e] = p; pl.pieces.road--;
    this.fx.push({ k: 'build', type: 'road', e, p });
    this.addLog(p, 'baut eine Straße');
    this.updateLongest();
    if (free) {
      this.freeRoads--;
      if (this.freeRoads <= 0 || pl.pieces.road <= 0 || !this.validRoads(p).length) { this.phase = 'main'; this.freeRoads = 0; }
    }
    return null;
  }
  a_settlement(p, { v }) {
    if (p !== this.cur || this.phase !== 'main') return 'Nicht jetzt';
    if (!this.B.vertices[v] || !this.canSettle(p, v, false)) return 'Hier nicht möglich';
    const pl = this.players[p];
    if (pl.pieces.settlement <= 0) return 'Keine Siedlungen mehr übrig';
    if (!this.has(p, COST.settlement)) return 'Zu wenig Rohstoffe';
    this.pay(p, COST.settlement);
    this.bld[v] = { p, type: 'settlement' }; pl.pieces.settlement--;
    this.fx.push({ k: 'build', type: 'settlement', v, p });
    this.addLog(p, 'baut eine Siedlung');
    this.updateLongest();
    return null;
  }
  a_city(p, { v }) {
    if (p !== this.cur || this.phase !== 'main') return 'Nicht jetzt';
    const b = this.bld[v];
    if (!b || b.p !== p || b.type !== 'settlement') return 'Hier nicht möglich';
    const pl = this.players[p];
    if (pl.pieces.city <= 0) return 'Keine Städte mehr übrig';
    if (!this.has(p, COST.city)) return 'Zu wenig Rohstoffe';
    this.pay(p, COST.city);
    b.type = 'city'; pl.pieces.city--; pl.pieces.settlement++;
    this.fx.push({ k: 'build', type: 'city', v, p });
    this.addLog(p, 'baut eine Stadt');
    return null;
  }
  a_buyDev(p) {
    if (p !== this.cur || this.phase !== 'main') return 'Nicht jetzt';
    if (!this.deck.length) return 'Keine Karten mehr';
    if (!this.has(p, COST.dev)) return 'Zu wenig Rohstoffe';
    this.pay(p, COST.dev);
    const type = this.deck.pop();
    this.players[p].dev.push({ type, turn: this.turn });
    this.fx.push({ k: 'dev', p });
    this.addLog(p, 'kauft eine Entwicklungskarte');
    return null;
  }
  a_playDev(p, { type, r1, r2, res }) {
    if (p !== this.cur) return 'Nicht jetzt';
    if (type === 'vp') return 'Siegpunkte zählen automatisch';
    if (this.devPlayed) return 'Nur eine Karte pro Zug';
    const ok = type === 'knight' ? (this.phase === 'roll' || this.phase === 'main') : this.phase === 'main';
    if (!ok) return 'Nicht jetzt';
    const pl = this.players[p];
    const idx = pl.dev.findIndex(d => d.type === type && d.turn < this.turn);
    if (idx < 0) return 'Karte nicht spielbar';
    if (type === 'plenty') {
      if (!RES.includes(r1) || !RES.includes(r2)) return 'Wähle zwei Rohstoffe';
      const need = {}; need[r1] = (need[r1] || 0) + 1; need[r2] = (need[r2] || 0) + 1;
      for (const k in need) if (this.bank[k] < need[k]) return 'Die Bank hat zu wenig';
    }
    if (type === 'monopoly' && !RES.includes(res)) return 'Wähle einen Rohstoff';
    if (type === 'road' && (pl.pieces.road <= 0 || !this.validRoads(p).length)) return 'Kein Platz für Straßen';
    pl.dev.splice(idx, 1); this.devPlayed = true;
    const dfx = { k: 'devplay', p, type };
    this.fx.push(dfx);
    this.addLog(p, `spielt ${DEV_DE[type]}`);
    if (type === 'knight') { pl.knights++; this.updateArmy(p); this.phase = 'robber'; }
    else if (type === 'road') { this.phase = 'roadBuilding'; this.freeRoads = 2; }
    else if (type === 'plenty') { this.give(p, r1, 1); this.give(p, r2, 1); }
    else if (type === 'monopoly') {
      let tot = 0;
      dfx.res = res; dfx.from = [];
      this.players.forEach((o, i) => {
        if (i === p || this.mates(p, i)) return;
        if (o.res[res]) dfx.from.push({ p: i, n: o.res[res] });
        tot += o.res[res]; pl.res[res] += o.res[res]; o.res[res] = 0;
      });
      this.addLog(p, `erhält ${tot} ${RES_DE[res]}`);
    }
    return null;
  }

  // --- Handel
  ratio(p, r) {
    let best = 4;
    this.bld.forEach((b, v) => {
      if (!b || b.p !== p) return;
      const h = this.B.vertices[v].harbor;
      if (h === 'any') best = Math.min(best, 3); else if (h === r) best = 2;
    });
    return best;
  }
  a_bank(p, { give, get }) {
    if (p !== this.cur || this.phase !== 'main') return 'Nicht jetzt';
    if (!RES.includes(give) || !RES.includes(get) || give === get) return 'Ungültiger Tausch';
    const n = this.ratio(p, give);
    if (this.players[p].res[give] < n) return 'Zu wenig ' + RES_DE[give];
    if (this.bank[get] < 1) return 'Die Bank hat kein ' + RES_DE[get];
    this.players[p].res[give] -= n; this.bank[give] += n; this.give(p, get, 1);
    this.fx.push({ k: 'trade', p, give, n, get });
    this.addLog(p, `tauscht ${n} ${RES_DE[give]} gegen 1 ${RES_DE[get]}`);
    return null;
  }
  a_offer(p, { give, get }) {
    if (p !== this.cur || this.phase !== 'main') return 'Nicht jetzt';
    const g = clean(give), w = clean(get);
    if (!sumRes(g) || !sumRes(w)) return 'Leeres Angebot';
    if (!this.has(p, g)) return 'Zu wenig Rohstoffe';
    this.trade = { id: ++this.tradeId, from: p, give: g, get: w, acc: [], dec: [] };
    this.fx.push({ k: 'offer', p });
    this.addLog(p, 'bietet einen Handel an');
    return null;
  }
  a_respond(p, { ok }) {
    const t = this.trade;
    if (!t || p === t.from) return 'Kein Angebot';
    t.acc = t.acc.filter(x => x !== p); t.dec = t.dec.filter(x => x !== p);
    if (ok) {
      if (!this.has(p, t.get)) return 'Zu wenig Rohstoffe';
      if (this.mates(p, t.from) && sumRes(t.give) !== sumRes(t.get)) return 'Im Team nur 1:1 tauschen (gleich viele Karten)';
      t.acc.push(p); this.fx.push({ k: 'accept', p });
    }
    else t.dec.push(p);
    return null;
  }
  a_confirm(p, m) {
    const to = m.to != null ? m.to : m.t;
    const t = this.trade;
    if (!t || p !== t.from || !t.acc.includes(to)) return 'Nicht möglich';
    if (!this.has(p, t.give) || !this.has(to, t.get)) return 'Handel nicht mehr möglich';
    if (this.mates(p, to) && sumRes(t.give) !== sumRes(t.get)) return 'Im Team nur 1:1 tauschen';
    const A = this.players[p].res, B = this.players[to].res;
    for (const k of RES) { A[k] += t.get[k] - t.give[k]; B[k] += t.give[k] - t.get[k]; }
    this.trade = null;
    this.fx.push({ k: 'trade', p, t: to });
    this.addLog(p, `handelt mit ${this.players[to].name}`);
    return null;
  }
  a_cancelTrade(p) { if (this.trade && this.trade.from === p) this.trade = null; return null; }
  a_end(p) {
    if (p !== this.cur || (this.phase !== 'main' && this.phase !== 'roadBuilding')) return 'Nicht jetzt';
    this.nextTurn();
    return null;
  }

  // --- Sonderkarten / Punkte
  roadLength(p) {
    const E = this.B.edges, V = this.B.vertices;
    const starts = new Set();
    this.roads.forEach((o, e) => { if (o === p) { starts.add(E[e].a); starts.add(E[e].b); } });
    if (!starts.size) return 0;
    let best = 0; const used = new Set();
    const dfs = (v, len) => {
      if (len > best) best = len;
      const b = this.bld[v];
      if (len > 0 && b && b.p !== p) return;
      for (const e of V[v].edges) {
        if (this.roads[e] !== p || used.has(e)) continue;
        used.add(e); dfs(E[e].a === v ? E[e].b : E[e].a, len + 1); used.delete(e);
      }
    };
    for (const v of starts) dfs(v, 0);
    return best;
  }
  updateLongest() {
    const lens = this.players.map((_, i) => this.roadLength(i));
    lens.forEach((l, i) => { this.players[i].roadLen = l; });
    const max = Math.max(...lens);
    let h = this.lr.p;
    if (!(h >= 0 && lens[h] === max && max >= 5)) {
      const c = lens.map((l, i) => l === max ? i : -1).filter(i => i >= 0);
      h = max >= 5 && c.length === 1 ? c[0] : -1;
    }
    if (h !== this.lr.p && h >= 0) { this.addLog(h, 'hat die längste Handelsstraße'); this.fx.push({ k: 'award', p: h, what: 'road' }); }
    this.lr = { p: h, len: h >= 0 ? lens[h] : 0 };
  }
  updateArmy(p) {
    const n = this.players[p].knights;
    if (this.la.p === p) { this.la.n = n; return; }
    const cur = this.la.p >= 0 ? this.players[this.la.p].knights : 0;
    if (n >= 3 && n > cur) { this.la = { p, n }; this.addLog(p, 'hat die größte Rittermacht'); this.fx.push({ k: 'award', p, what: 'army' }); }
  }
  vp(i, hidden) {
    let v = 0;
    this.bld.forEach(b => { if (b && b.p === i) v += b.type === 'city' ? 2 : 1; });
    if (this.lr.p === i) v += 2;
    if (this.la.p === i) v += 2;
    if (hidden) v += this.players[i].dev.filter(d => d.type === 'vp').length;
    return v;
  }
  checkWin() {
    if (this.phase === 'ended' || this.phase === 'setup') return;
    const c = this.cur;
    const score = this.teams
      ? this.players.reduce((s, pl, i) => pl.team === this.players[c].team ? s + this.vp(i, true) : s, 0)
      : this.vp(c, true);
    if (score >= this.settings.vp) {
      this.phase = 'ended'; this.deadline = null; this.trade = null;
      this.winner = { p: c, team: this.players[c].team };
      this.fx.push({ k: 'win', p: c });
      this.addLog(c, 'gewinnt das Spiel!');
    }
  }

  // --- Zeitlimit
  tick(now, online) {
    if (this.phase === 'ended') return false;
    let due = this.deadline && now >= this.deadline;
    if (!due) {
      const actors = this.phase === 'discard' ? Object.keys(this.discardNeed).map(Number) : [this.cur];
      if (actors.some(i => !online(this.players[i].pid))) {
        this.offlineSince = this.offlineSince || now;
        if (now - this.offlineSince > 20000) due = true;
      } else this.offlineSince = null;
    }
    if (!due) return false;
    this.offlineSince = null;
    this.timeout();
    this.checkWin();
    return true;
  }
  timeout() {
    const c = this.cur;
    switch (this.phase) {
      case 'setup': {
        if (this.setupStep === 'settlement') {
          const vs = this.validSettlements(c, true);
          if (!vs.length) { this.addLog(c, 'findet keinen Platz'); this.advanceSetup(); return; }
          this.a_setupSettlement(c, { v: pick(vs) });
        }
        if (this.phase === 'setup' && this.setupStep === 'road' && this.cur === c) {
          const es = this.validRoads(c, this.setupLast);
          if (es.length) this.a_setupRoad(c, { e: pick(es) }); else this.advanceSetup();
        }
        return;
      }
      case 'roll':
        this.afk = true; this.a_roll(c);
        if (this.phase === 'main') this.nextTurn();
        return;
      case 'discard':
        for (const k of Object.keys(this.discardNeed)) {
          const p = +k, r = this.players[p].res, pool = [];
          RES.forEach(x => { for (let i = 0; i < r[x]; i++) pool.push(x); });
          shuffle(pool);
          const d = zero(); pool.slice(0, this.discardNeed[k]).forEach(x => d[x]++);
          this.pay(p, d); this.addLog(p, 'wirft automatisch ab');
        }
        this.discardNeed = {}; this.toRobber();
        return;
      case 'robber': {
        this.afk = true;
        const opts = this.B.hexes.map((_, i) => i).filter(i => i !== this.robber);
        const good = opts.filter(h => !this.B.hexes[h].v.some(v => this.bld[v] && this.bld[v].p === c));
        this.a_robber(c, { h: pick(good.length ? good : opts) });
        if (this.phase === 'steal') this.a_steal(c, { t: pick(this.victims) });
        if (this.phase === 'main') this.nextTurn(); else this.setDeadline(this.T);
        return;
      }
      case 'steal':
        this.a_steal(c, { t: pick(this.victims) });
        this.afk = true;
        if (this.phase === 'main') this.nextTurn(); else this.setDeadline(this.T);
        return;
      default:
        this.addLog(c, 'Zeit abgelaufen');
        this.nextTurn();
    }
  }

  // --- Ansicht pro Spieler
  fxFor(i) { return this.fx.map(f => (f.k === 'steal' && i !== f.p && i !== f.t) ? { ...f, res: null } : f); }
  view(i, online) {
    const ended = this.phase === 'ended';
    const v = {
      id: this.id, board: this.SB, bld: this.bld, roads: this.roads, robber: this.robber,
      players: this.players.map((pl, j) => ({
        name: pl.name, color: pl.color, team: pl.team, cards: sumRes(pl.res), dev: pl.dev.length,
        knights: pl.knights, vp: this.vp(j, j === i || ended), roadLen: pl.roadLen, pieces: pl.pieces, online: online(pl.pid),
      })),
      me: i, cur: this.cur, phase: this.phase, setupStep: this.setupStep, dice: this.dice, hasRolled: this.hasRolled,
      devPlayed: this.devPlayed, freeRoads: this.freeRoads, discard: this.discardNeed, victims: this.victims,
      trade: this.trade, lr: this.lr, la: this.la, bank: this.bank, deck: this.deck.length,
      deadline: this.deadline, T: this.T, target: this.settings.vp, teams: this.teams, winner: this.winner,
      turn: this.turn, log: this.log.slice(-80),
    };
    const me = this.players[i];
    if (me) {
      v.res = me.res;
      v.dev = me.dev.map(d => ({ type: d.type, fresh: d.turn >= this.turn }));
      v.ratios = Object.fromEntries(RES.map(r => [r, this.ratio(i, r)]));
      if (i === this.cur) {
        const val = {};
        if (this.phase === 'setup') {
          if (this.setupStep === 'settlement') val.settlements = this.validSettlements(i, true);
          else val.roads = this.validRoads(i, this.setupLast);
        } else if (this.phase === 'main') {
          val.settlements = this.validSettlements(i, false); val.roads = this.validRoads(i); val.cities = this.validCities(i);
        } else if (this.phase === 'roadBuilding') val.roads = this.validRoads(i);
        v.valid = val;
      }
    }
    return v;
  }
}

module.exports = {
  bot: require('./inselreich-bot'),
  id: 'inselreich',
  name: 'Inselreich', aliases: ["Siedler","Catan","Siedler von Catan","Die Siedler von Catan"],
  Game, MAP_INFO,
  MAP_IDS: MAPS.map(m => m.id),
  tag: 'Siedeln, handeln, bauen', minPlayers: 1, maxPlayers: 99, cats: ['brett', 'gruppe', 'klassiker'],
  defaultSettings: () => ({ map: 'auto', mode: 'solo', teamSize: 2, vp: 10, turnTime: 90, mapSize: 'm', country: 'Österreich', seed: 1 + Math.floor(Math.random() * 1e9) }),
  zufallShape, landShape, LAND_NAMES: require('./laender').NAMES,
  sanitize(cur, n) {
    const s = { ...cur };
    if (MAPS.some(m => m.id === n.map)) s.map = n.map;
    if (['s', 'm', 'l'].includes(n.mapSize)) s.mapSize = n.mapSize;
    if (typeof n.country === 'string') s.country = n.country.replace(/<[^>]*>/g, '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (Number.isInteger(n.seed) && n.seed > 0 && n.seed < 2 ** 31) s.seed = n.seed;
    if (['solo', 'teams'].includes(n.mode)) {
      // Team-Edition: Ziel 20 Punkte pro Team (wenn noch der Standardwert eingestellt ist)
      const vpNow = n.vp != null ? n.vp : cur.vp;
      if (n.mode === 'teams' && cur.mode !== 'teams' && vpNow === 10) { n = { ...n, vp: 20 }; }
      if (n.mode === 'solo' && cur.mode === 'teams' && vpNow === 20) { n = { ...n, vp: 10 }; }
      s.mode = n.mode;
    }
    if ([2, 3].includes(n.teamSize)) s.teamSize = n.teamSize;
    if (Number.isInteger(n.vp) && n.vp >= 3 && n.vp <= 30) s.vp = n.vp;
    if ([0, 30, 45, 60, 90, 120, 180, 300].includes(n.turnTime)) s.turnTime = n.turnTime;
    return s;
  },
};
