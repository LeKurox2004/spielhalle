'use strict';
// Bot für Inselreich. Nutzt nur, was ein Mensch auch sehen könnte (eigene Karten, Brett, Kartenanzahl der anderen).

const RES = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
const COST = {
  road: { wood: 1, brick: 1 }, settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1 },
  city: { wheat: 2, ore: 3 }, dev: { sheep: 1, wheat: 1, ore: 1 },
};
const pips = n => (n ? 6 - Math.abs(7 - n) : 0);
const rand = a => a[Math.floor(Math.random() * a.length)];
const sum = r => RES.reduce((s, k) => s + (r[k] || 0), 0);
const LV = { easy: 0, medium: 1, hard: 2, expert: 3 };

// Wie gut ist eine Ecke für mich?
function vertexValue(g, v, me, level) {
  const V = g.B.vertices[v];
  const P = g.players[me];
  let s = 0;
  const seen = new Set();
  // Was produziere ich schon?
  const have = {};
  g.bld.forEach((b, x) => {
    if (!b || b.p !== me) return;
    for (const h of g.B.vertices[x].hexes) { const hx = g.B.hexes[h]; if (hx.res !== 'desert') have[hx.res] = (have[hx.res] || 0) + pips(hx.num); }
  });
  for (const h of V.hexes) {
    const hx = g.B.hexes[h];
    if (hx.res === 'desert') continue;
    let p = pips(hx.num);
    if (h === g.robber) p *= 0.6;
    let w = 1;
    if (level >= 2) {
      if (!have[hx.res]) w += 0.35;                          // neuer Rohstoff
      if ((hx.res === 'wood' || hx.res === 'brick') && P.pieces.settlement >= 3) w += 0.15; // früh: bauen
      if ((hx.res === 'ore' || hx.res === 'wheat') && P.pieces.settlement < 3) w += 0.2;    // später: Städte
    }
    s += p * w;
    seen.add(hx.res);
  }
  if (level >= 1) s += seen.size * 0.8;
  if (V.harbor && level >= 2) {
    if (V.harbor === 'any') s += 1.5;
    else s += (have[V.harbor] || 0) >= 4 ? 3 : 0.8;
  }
  return s;
}
// Erfüllt die Ecke die Abstandsregel (unabhängig von Straßen)?
function spotFree(g, v) { return !g.bld[v] && g.B.vertices[v].adj.every(a => !g.bld[a]); }

function bestOf(list, f) {
  let best = null, bs = -Infinity;
  for (const x of list) { const s = f(x); if (s > bs) { bs = s; best = x; } }
  return best;
}
// Straße, die zu einer guten freien Ecke führt
function roadScore(g, e, me, level, from) {
  const E = g.B.edges[e];
  let s = 0;
  for (const v of [E.a, E.b]) {
    if (v === from) continue;
    if (spotFree(g, v)) s = Math.max(s, vertexValue(g, v, me, level));
    for (const w of g.B.vertices[v].adj) if (spotFree(g, w)) s = Math.max(s, vertexValue(g, w, me, level) * 0.6);
  }
  return s + Math.random() * 0.3;
}

function missing(res, cost) { const m = {}; let n = 0; for (const k of RES) { const d = (cost[k] || 0) - (res[k] || 0); if (d > 0) { m[k] = d; n += d; } } return { m, n }; }
function canPay(res, cost) { return RES.every(k => (res[k] || 0) >= (cost[k] || 0)); }

// Was will der Bot als Nächstes bauen?
function goal(g, me) {
  const P = g.players[me];
  const cities = g.validCities(me), settles = g.validSettlements(me, false);
  if (cities.length && P.pieces.city > 0) return 'city';
  if (settles.length && P.pieces.settlement > 0) return 'settlement';
  if (P.pieces.road > 0 && g.validRoads(me).length && P.pieces.settlement > 0) return 'road';
  if (g.deck > 0) return 'dev';
  return null;
}

function chooseDiscard(res, n) {
  const r = { ...res }, out = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  for (let i = 0; i < n; i++) {
    const k = RES.filter(x => r[x] > 0).sort((a, b) => r[b] - r[a])[0];
    r[k]--; out[k]++;
  }
  return out;
}

function robberHex(g, me, level) {
  const opts = [];
  g.B.hexes.forEach((h, i) => {
    if (i === g.robber) return;
    let mine = false, s = 0;
    for (const v of h.v) {
      const b = g.bld[v]; if (!b) continue;
      if (b.p === me || g.mates(me, b.p)) mine = true;
      else s += (b.type === 'city' ? 2 : 1) * (1 + (level >= 2 ? g.vp(b.p, false) * 0.25 : 0)) * (g.players[b.p].res && sum(g.players[b.p].res) > 0 ? 1.2 : 1);
    }
    if (mine) return;
    opts.push({ i, s: s * pips(h.num) + (h.res === 'desert' ? -5 : 0) });
  });
  if (!opts.length) return g.B.hexes.findIndex((_, i) => i !== g.robber);
  if (level === 0) { const hit = opts.filter(o => o.s > 0); return rand(hit.length ? hit : opts).i; }
  return opts.sort((a, b) => b.s - a.s)[0].i;
}

function act(g, me, levelName) {
  const level = LV[levelName] ?? 1;
  const P = g.players[me], R = P.res;

  // Abwerfen
  if (g.phase === 'discard') return g.discardNeed[me] != null ? { a: 'discard', res: chooseDiscard(R, g.discardNeed[me]) } : null;

  // Auf Handelsangebote anderer antworten
  if (g.trade && g.trade.from !== me && g.cur !== me) {
    const t = g.trade;
    if (!canPay(R, t.get)) return { a: 'respond', ok: false };
    if (g.mates(me, t.from) && sum(t.give) !== sum(t.get)) return { a: 'respond', ok: false }; // Team-Regel: nur 1:1
    const from = g.players[t.from];
    if (level === 0) return { a: 'respond', ok: Math.random() < 0.35 };
    if (g.vp(t.from, false) >= g.settings.vp - 2 && !g.mates(me, t.from)) return { a: 'respond', ok: false };
    const tgt = goal(g, me);
    const need = tgt ? missing(R, COST[tgt]).m : {};
    let gain = 0, loss = 0;
    for (const k of RES) {
      gain += (t.give[k] || 0) * (need[k] ? 2 : R[k] === 0 ? 1.3 : 0.6);
      loss += (t.get[k] || 0) * (need[k] || (R[k] - (t.get[k] || 0)) < 1 ? 1.8 : 0.7);
    }
    void from;
    return { a: 'respond', ok: gain > loss * (level >= 2 ? 1.15 : 1) || g.mates(me, t.from) };
  }
  if (g.cur !== me) return null;

  switch (g.phase) {
    case 'setup': {
      if (g.setupStep === 'settlement') {
        const vs = g.validSettlements(me, true);
        if (!vs.length) return null;
        if (level === 0) { const ok = vs.filter(v => vertexValue(g, v, me, 0) >= 6); return { a: 'setupSettlement', v: rand(ok.length ? ok : vs) }; }
        return { a: 'setupSettlement', v: bestOf(vs, v => vertexValue(g, v, me, level) + Math.random() * (level === 1 ? 2 : 0.3)) };
      }
      const es = g.validRoads(me, g.setupLast);
      if (!es.length) return null;
      return { a: 'setupRoad', e: level === 0 ? rand(es) : bestOf(es, e => roadScore(g, e, me, level, g.setupLast)) };
    }
    case 'roll': {
      const knight = P.dev.find(d => d.type === 'knight' && d.turn < g.turn);
      const robbed = g.B.hexes[g.robber].v.some(v => g.bld[v] && g.bld[v].p === me);
      if (knight && !g.devPlayed && level >= 1 && (robbed || (level >= 3 && P.knights >= 2 && g.la.p !== me))) return { a: 'playDev', type: 'knight' };
      return { a: 'roll' };
    }
    case 'robber': return { a: 'robber', h: robberHex(g, me, level) };
    case 'steal': {
      if (level === 0) return { a: 'steal', t: rand(g.victims) };
      return { a: 'steal', t: bestOf(g.victims, t => sum(g.players[t].res) + (level >= 2 ? g.vp(t, false) * 1.5 : 0)) };
    }
    case 'roadBuilding': {
      const es = g.validRoads(me);
      return es.length ? { a: 'road', e: bestOf(es, e => roadScore(g, e, me, level)) } : { a: 'end' };
    }
    case 'main': return mainStep(g, me, level);
  }
  return null;
}

function mainStep(g, me, level) {
  const P = g.players[me], R = P.res;
  // Schutz vor Endlosschleifen: höchstens 20 Aktionen pro Zug
  const key = g.turn + ':' + me;
  if (g._botKey !== key) { g._botKey = key; g._botSteps = 0; g._botTrades = 0; g._botRoads = 0; }
  if (++g._botSteps > 20) return { a: 'end' };
  if (g.trade && g.trade.from === me) return { a: 'cancelTrade' };

  // Entwicklungskarten spielen
  if (!g.devPlayed && level >= 1) {
    const ready = t => P.dev.find(d => d.type === t && d.turn < g.turn);
    const tgt = goal(g, me);
    if (ready('knight') && (g.B.hexes[g.robber].v.some(v => g.bld[v] && g.bld[v].p === me) || (level >= 2 && Math.random() < 0.5))) return { a: 'playDev', type: 'knight' };
    if (ready('road') && g.validRoads(me).length && P.pieces.road >= 2) return { a: 'playDev', type: 'road' };
    if (ready('plenty') && tgt) {
      const m = missing(R, COST[tgt]).m;
      const want = RES.flatMap(k => Array(m[k] || 0).fill(k)).filter(k => g.bank[k] > 0);
      const r1 = want[0] || 'ore', r2 = want[1] || want[0] || 'wheat';
      if (g.bank[r1] > 0 && g.bank[r2] > (r1 === r2 ? 1 : 0)) return { a: 'playDev', type: 'plenty', r1, r2 };
    }
    if (ready('monopoly') && level >= 2 && tgt) {
      const m = missing(R, COST[tgt]).m;
      const res = Object.keys(m).sort((a, b) => m[b] - m[a])[0] || 'ore';
      return { a: 'playDev', type: 'monopoly', res };
    }
  }

  const cities = g.validCities(me);
  if (cities.length && P.pieces.city > 0 && canPay(R, COST.city))
    return { a: 'city', v: level === 0 ? rand(cities) : bestOf(cities, v => vertexValue(g, v, me, level)) };

  const settles = g.validSettlements(me, false);
  if (settles.length && P.pieces.settlement > 0 && canPay(R, COST.settlement))
    return { a: 'settlement', v: level === 0 ? rand(settles) : bestOf(settles, v => vertexValue(g, v, me, level)) };

  // Straßen: wenn kein Bauplatz in Reichweite ist (oder Leicht: manchmal einfach so)
  const roads = g.validRoads(me);
  if (roads.length && P.pieces.road > 0 && canPay(R, COST.road) && g._botRoads < 2) {
    const wantRoad = !settles.length || (level === 0 && Math.random() < 0.3) || (level >= 3 && P.roadLen >= 4 && g.lr.p !== me);
    const keepForSettle = settles.length && missing(R, COST.settlement).n <= 1;
    if (wantRoad && !keepForSettle) {
      const e = level === 0 ? rand(roads) : bestOf(roads, x => roadScore(g, x, me, level));
      if (level === 0 || roadScore(g, e, me, level) > 2 || P.pieces.settlement === 0) { g._botRoads++; return { a: 'road', e }; }
    }
  }

  // Entwicklungskarte kaufen, wenn gerade nichts Besseres geht
  if (g.deck > 0 && canPay(R, COST.dev) && level >= 1) {
    const saveCity = cities.length && missing(R, COST.city).n <= 1;
    const saveSettle = settles.length && missing(R, COST.settlement).n <= 1;
    if (!saveCity && !saveSettle) return { a: 'buyDev' };
  }

  // Mit der Bank tauschen, um dem Ziel näherzukommen
  if (level >= 1 && g._botTrades < 3) {
    const tgt = goal(g, me);
    if (tgt) {
      const { m, n } = missing(R, COST[tgt]);
      if (n > 0 && n <= (level >= 2 ? 2 : 1)) {
        const want = Object.keys(m).find(k => g.bank[k] > 0);
        const give = want && RES.filter(k => k !== want && R[k] - (COST[tgt][k] || 0) >= g.ratio(me, k))
          .sort((a, b) => (R[b] - (COST[tgt][b] || 0)) - (R[a] - (COST[tgt][a] || 0)))[0];
        if (want && give) { g._botTrades++; return { a: 'bank', give, get: want }; }
      }
    }
    // Zu viele Karten auf der Hand (Räuber-Gefahr): großzügig umtauschen
    if (sum(R) > 7 && level >= 2) {
      const give = RES.filter(k => R[k] >= g.ratio(me, k) + 1).sort((a, b) => R[b] - R[a])[0];
      const get = RES.filter(k => k !== give && g.bank[k] > 0).sort((a, b) => R[a] - R[b])[0];
      if (give && get) { g._botTrades++; return { a: 'bank', give, get }; }
    }
  }
  return { a: 'end' };
}

function needs(g, i) {
  if (g.phase === 'ended') return false;
  if (g.phase === 'discard') return g.discardNeed[i] != null;
  if (g.trade && g.trade.from !== i && g.cur !== i && !g.trade.acc.includes(i) && !g.trade.dec.includes(i)) return true;
  return g.cur === i;
}

module.exports = { needs, act };
