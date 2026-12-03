'use strict';
// Schach – Normal (ohne Uhr) oder Speed (Schachuhr je Spieler)
const { BaseGame } = require('./base');

const SETTINGS = [
  { key: 'mode', label: 'Modus', type: 'seg', options: [['normal', 'Normal'], ['speed', 'Speed'], ['raetsel', 'Rätsel']] },
  { key: 'clock', label: 'Speed-Uhr (pro Spieler)', type: 'seg', options: [['1|0', '1 min'], ['3|2', '3 + 2'], ['5|0', '5 min'], ['10|0', '10 min']] },
  { key: 'puzzle', label: 'Rätsel', type: 'seg', options: [['1', 'Matt in 1'], ['2', 'Matt in 2'], ['3', 'Matt in 3'], ['mix', 'Gemischt']] },
];
let PUZZLES = [];
try { PUZZLES = require('./schach-raetsel.json'); } catch { PUZZLES = []; }
const OFFLINE_LOSS = 120e3; // wer so lange weg ist, verliert

/* ================= Regeln ================= */
// Feld = Reihe*8 + Linie, Reihe 0 = weiße Grundreihe. Großbuchstaben = Weiß, klein = Schwarz.
const KN = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const KG = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const BD = [[1, 1], [1, -1], [-1, 1], [-1, -1]], RD = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const sideOf = pc => !pc ? -1 : pc === pc.toUpperCase() ? 0 : 1;
const at = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;
const sqName = s => 'abcdefgh'[s % 8] + (Math.floor(s / 8) + 1);

function initial() {
  const b = Array(64).fill(null), back = 'RNBQKBNR';
  for (let f = 0; f < 8; f++) { b[f] = back[f]; b[8 + f] = 'P'; b[48 + f] = 'p'; b[56 + f] = back[f].toLowerCase(); }
  return { b, side: 0, castle: 'KQkq', ep: -1, half: 0 };
}
// Wird Feld sq von Seite "by" angegriffen?
function attacked(b, sq, by) {
  const f = sq % 8, r = sq >> 3;
  const own = pc => pc && sideOf(pc) === by;
  const pr = by === 0 ? r - 1 : r + 1;
  for (const df of [-1, 1]) if (at(f + df, pr) && b[pr * 8 + f + df] === (by === 0 ? 'P' : 'p')) return true;
  for (const [df, dr] of KN) if (at(f + df, r + dr)) { const pc = b[(r + dr) * 8 + f + df]; if (own(pc) && pc.toLowerCase() === 'n') return true; }
  for (const [df, dr] of KG) if (at(f + df, r + dr)) { const pc = b[(r + dr) * 8 + f + df]; if (own(pc) && pc.toLowerCase() === 'k') return true; }
  for (const [dirs, kinds] of [[BD, 'bq'], [RD, 'rq']]) for (const [df, dr] of dirs) {
    let x = f + df, y = r + dr;
    while (at(x, y)) { const pc = b[y * 8 + x]; if (pc) { if (own(pc) && kinds.includes(pc.toLowerCase())) return true; break; } x += df; y += dr; }
  }
  return false;
}
const kingSq = (b, side) => b.indexOf(side === 0 ? 'K' : 'k');
const inCheck = (s, side) => attacked(s.b, kingSq(s.b, side), 1 - side);

function pseudo(s) {
  const b = s.b, me = s.side, out = [];
  const add = (f, t, extra) => out.push({ f, t, p: b[f], c: b[t], ...extra });
  for (let sq = 0; sq < 64; sq++) {
    const pc = b[sq]; if (!pc || sideOf(pc) !== me) continue;
    const f = sq % 8, r = sq >> 3, k = pc.toLowerCase();
    if (k === 'p') {
      const dir = me === 0 ? 1 : -1, start = me === 0 ? 1 : 6, last = me === 0 ? 7 : 0;
      const one = (r + dir) * 8 + f;
      const push = (t, extra) => { if ((t >> 3) === last) for (const q of 'qrbn') add(sq, t, { ...extra, promo: me === 0 ? q.toUpperCase() : q }); else add(sq, t, extra); };
      if (at(f, r + dir) && !b[one]) { push(one); if (r === start && !b[(r + 2 * dir) * 8 + f]) add(sq, (r + 2 * dir) * 8 + f, { dbl: true }); }
      for (const df of [-1, 1]) {
        if (!at(f + df, r + dir)) continue;
        const t = (r + dir) * 8 + f + df;
        if (b[t] && sideOf(b[t]) !== me) push(t);
        else if (t === s.ep) add(sq, t, { epCap: (r) * 8 + f + df, c: me === 0 ? 'p' : 'P' });
      }
    } else if (k === 'n' || k === 'k') {
      for (const [df, dr] of k === 'n' ? KN : KG) if (at(f + df, r + dr)) { const t = (r + dr) * 8 + f + df; if (!b[t] || sideOf(b[t]) !== me) add(sq, t); }
      if (k === 'k') {
        const home = me === 0 ? 4 : 60, [cK, cQ] = me === 0 ? ['K', 'Q'] : ['k', 'q'];
        if (sq === home && !attacked(b, home, 1 - me)) {
          if (s.castle.includes(cK) && !b[home + 1] && !b[home + 2] && !attacked(b, home + 1, 1 - me) && !attacked(b, home + 2, 1 - me)) add(sq, home + 2, { castle: 'K' });
          if (s.castle.includes(cQ) && !b[home - 1] && !b[home - 2] && !b[home - 3] && !attacked(b, home - 1, 1 - me) && !attacked(b, home - 2, 1 - me)) add(sq, home - 2, { castle: 'Q' });
        }
      }
    } else {
      const dirs = k === 'b' ? BD : k === 'r' ? RD : [...BD, ...RD];
      for (const [df, dr] of dirs) {
        let x = f + df, y = r + dr;
        while (at(x, y)) { const t = y * 8 + x; if (b[t]) { if (sideOf(b[t]) !== me) add(sq, t); break; } add(sq, t); x += df; y += dr; }
      }
    }
  }
  return out;
}
function make(s, m) {
  const b = s.b.slice(), me = s.side;
  b[m.t] = m.promo || b[m.f]; b[m.f] = null;
  if (m.epCap != null) b[m.epCap] = null;
  if (m.castle) { const home = me === 0 ? 4 : 60; if (m.castle === 'K') { b[home + 1] = b[home + 3]; b[home + 3] = null; } else { b[home - 1] = b[home - 4]; b[home - 4] = null; } }
  let c = s.castle;
  const strip = (sq, chars) => { if (m.f === sq || m.t === sq) for (const ch of chars) c = c.replace(ch, ''); };
  strip(4, 'KQ'); strip(60, 'kq'); strip(0, 'Q'); strip(7, 'K'); strip(56, 'q'); strip(63, 'k');
  const ep = m.dbl ? (m.f + m.t) / 2 : -1;
  const half = m.c || m.p.toLowerCase() === 'p' ? 0 : s.half + 1;
  return { b, side: 1 - me, castle: c, ep, half };
}
function legal(s) { return pseudo(s).filter(m => !inCheck(make(s, m), s.side)); }
const posKey = s => s.b.map(x => x || '.').join('') + s.side + s.castle + s.ep;
function insufficient(b) {
  const rest = b.map((pc, i) => [pc, i]).filter(([pc]) => pc && pc.toLowerCase() !== 'k');
  if (!rest.length) return true;
  if (rest.length === 1 && 'nb'.includes(rest[0][0].toLowerCase())) return true;
  if (rest.every(([pc]) => pc.toLowerCase() === 'b')) { const col = i => ((i >> 3) + (i % 8)) % 2; return new Set(rest.map(([, i]) => col(i))).size === 1; }
  return false;
}
const DE = { k: 'K', q: 'D', r: 'T', b: 'L', n: 'S', p: '' };
function notation(s, m, after) {
  let n;
  if (m.castle) n = m.castle === 'K' ? '0-0' : '0-0-0';
  else n = DE[m.p.toLowerCase()] + sqName(m.f) + (m.c ? '×' : '–') + sqName(m.t) + (m.promo ? '=' + DE[m.promo.toLowerCase()] : '');
  if (inCheck(after, after.side)) n += legal(after).length ? '+' : '#';
  return n;
}

/* ================= Spiel ================= */
class Game extends BaseGame {
  constructor(seats, settings) {
    super(seats, { ...settings, turnTime: 0 }, ['#f3efe6', '#8f99ad']); // Schwarz hell genug für Namen im Verlauf
    this.s = initial();
    this.cur = 0; // Weiß beginnt
    this.speed = settings.mode === 'speed';
    const [mins, inc] = String(settings.clock || '5|0').split('|').map(Number);
    this.inc = (inc || 0) * 1000;
    this.clock = [mins * 60e3 || 300e3, mins * 60e3 || 300e3];
    this.turnStart = Date.now();
    this.reps = { [posKey(this.s)]: 1 };
    this.moves = legal(this.s);
    this.last = null; this.drawOffer = -1; this.captured = [[], []]; this.offSince = null;
    this.deadline = this.speed ? Date.now() + this.clock[0] : null;
    this.addLog(0, 'spielt Weiß');
    this.addLog(1, 'spielt Schwarz');
    this.fx.push({ k: 'turn', p: 0 });
  }
  a_move(p, m) {
    if (p !== this.cur) return 'Du bist nicht dran';
    const f = m.from, t = m.to;
    if (!Number.isInteger(f) || !Number.isInteger(t)) return 'Ungültiger Zug';
    let cands = this.moves.filter(x => x.f === f && x.t === t);
    if (!cands.length) return 'Ungültiger Zug';
    if (cands[0].promo) {
      const want = typeof m.promo === 'string' ? m.promo.toLowerCase() : 'q';
      cands = cands.filter(x => x.promo.toLowerCase() === want);
      if (!cands.length) return 'Ungültige Umwandlung';
    }
    this.play(cands[0]);
    return null;
  }
  play(mv) {
    const now = Date.now(), p = this.cur;
    if (this.speed) { this.clock[p] -= now - this.turnStart; this.clock[p] += this.inc; }
    const after = make(this.s, mv);
    const note = notation(this.s, mv, after);
    if (mv.c) this.captured[p].push(mv.c);
    this.s = after;
    this.last = { f: mv.f, t: mv.t };
    this.drawOffer = -1;
    this.addLog(p, note);
    const key = posKey(after);
    this.reps[key] = (this.reps[key] || 0) + 1;
    this.fx.push({ k: 'move', p, f: mv.f, t: mv.t, cap: !!mv.c, castle: !!mv.castle, check: note.endsWith('+') || note.endsWith('#') });
    this.moves = legal(after);
    const nx = 1 - p;
    if (!this.moves.length) {
      if (inCheck(after, nx)) return this.finish({ p, reason: 'Schachmatt' });
      return this.finish({ draw: true, reason: 'Patt' });
    }
    if (insufficient(after.b)) return this.finish({ draw: true, reason: 'zu wenig Material' });
    if (this.reps[key] >= 3) return this.finish({ draw: true, reason: 'dreimalige Wiederholung' });
    if (after.half >= 100) return this.finish({ draw: true, reason: '50-Züge-Regel' });
    this.cur = nx; this.turn++;
    this.turnStart = now;
    this.deadline = this.speed ? now + this.clock[nx] : null;
    this.fx.push({ k: 'turn', p: nx });
  }
  a_resign(p) { this.finish({ p: 1 - p, reason: this.players[p].name + ' gibt auf' }); return null; }
  a_draw(p) {
    if (this.drawOffer === 1 - p) { this.finish({ draw: true, reason: 'Remis vereinbart' }); return null; }
    if (this.drawOffer === p) return 'Du hast schon Remis angeboten';
    this.drawOffer = p;
    this.addLog(p, 'bietet Remis an');
    this.fx.push({ k: 'drawOffer', p });
    return null;
  }
  a_declineDraw(p) { if (this.drawOffer === 1 - p) { this.drawOffer = -1; this.addLog(p, 'lehnt Remis ab'); } return null; }
  finish(w) {
    if (this.speed && this.phase !== 'ended') this.clock[this.cur] -= Date.now() - this.turnStart;
    super.finish(w);
    if (w.reason) this.addLog(null, w.reason);
  }
  tick(now, online) {
    if (this.phase === 'ended') return false;
    // Zeit abgelaufen
    if (this.speed && now >= this.deadline) {
      const p = this.cur;
      this.clock[p] = 0; this.turnStart = now;
      const other = this.s.b.filter(pc => pc && sideOf(pc) === 1 - p && pc.toLowerCase() !== 'k');
      if (insufficient(other.length ? other.concat(p === 0 ? 'K' : 'k', p === 0 ? 'k' : 'K') : [null])) this.finish({ draw: true, reason: 'Zeit abgelaufen, aber zu wenig Material' });
      else this.finish({ p: 1 - p, reason: 'Zeit abgelaufen' });
      return true;
    }
    // Wer lange offline ist, verliert
    const gone = [0, 1].filter(i => !online(this.players[i].pid));
    if (gone.length === 1) {
      this.offSince = this.offSince || now;
      if (now - this.offSince > OFFLINE_LOSS) { this.finish({ p: 1 - gone[0], reason: this.players[gone[0]].name + ' ist nicht zurückgekommen' }); return true; }
    } else this.offSince = null;
    return false;
  }
  timeout() { /* Schach zieht nie automatisch */ }
  view(i, online) {
    const v = this.baseView(i, online);
    const now = Date.now();
    v.players.forEach((p, k) => { p.captured = this.captured[k]; });
    return {
      ...v, board: this.s.b, speed: this.speed, inc: this.inc,
      clock: this.clock.map((c, k) => k === this.cur && this.phase !== 'ended' ? c - (now - this.turnStart) : c), clockAt: now,
      moves: i === this.cur && this.phase !== 'ended' ? this.moves.map(m => [m.f, m.t, m.promo ? 1 : 0]) : [],
      last: this.last, check: this.phase !== 'ended' && inCheck(this.s, this.cur) ? kingSq(this.s.b, this.cur) : (this.winner && this.winner.reason === 'Schachmatt' ? kingSq(this.s.b, 1 - this.winner.p) : -1),
      drawOffer: this.drawOffer, offSince: this.offSince, offLimit: OFFLINE_LOSS,
    };
  }
}

/* ================= Bot ================= */
const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
// Lagetabellen aus Sicht von Weiß, erste Zeile = 8. Reihe
const PST = {
  p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
  ke: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50],
};
// Bewertung aus Sicht der Seite am Zug
function evaluate(s) {
  const b = s.b;
  let mat = 0; for (const pc of b) if (pc && 'qrbn'.includes(pc.toLowerCase())) mat += VAL[pc.toLowerCase()];
  const endgame = mat <= 2600;
  let sc = 0;
  for (let i = 0; i < 64; i++) {
    const pc = b[i]; if (!pc) continue;
    const k = pc.toLowerCase(), w = pc !== k;
    const idx = w ? (7 - (i >> 3)) * 8 + (i % 8) : i;
    const v = VAL[k] + (k === 'k' && endgame ? PST.ke : PST[k])[idx];
    sc += w ? v : -v;
  }
  return s.side === 0 ? sc : -sc;
}
const MATE = 100000;
function order(ms) {
  return ms.sort((a, b) => ((b.c ? VAL[b.c.toLowerCase()] * 10 - VAL[b.p.toLowerCase()] : 0) + (b.promo ? 800 : 0)) - ((a.c ? VAL[a.c.toLowerCase()] * 10 - VAL[a.p.toLowerCase()] : 0) + (a.promo ? 800 : 0)));
}
function search(s, depth, alpha, beta, ply, ctx) {
  if ((++ctx.nodes & 1023) === 0 && Date.now() > ctx.until) ctx.stop = true;
  if (ctx.stop) return 0;
  if (depth <= 0) return quiesce(s, alpha, beta, ctx, 0);
  const ms = legal(s);
  if (!ms.length) return inCheck(s, s.side) ? -MATE + ply : 0;
  if (s.half >= 100) return 0;
  for (const m of order(ms)) {
    const v = -search(make(s, m), depth - 1, -beta, -alpha, ply + 1, ctx);
    if (v >= beta) return beta;
    if (v > alpha) alpha = v;
  }
  return alpha;
}
function quiesce(s, alpha, beta, ctx, qd) {
  const stand = evaluate(s);
  if (stand >= beta) return beta;
  if (stand > alpha) alpha = stand;
  if (qd >= 4) return alpha;
  for (const m of order(pseudo(s).filter(m => m.c || m.promo))) {
    const n = make(s, m);
    if (inCheck(n, s.side)) continue;
    const v = -quiesce(n, -beta, -alpha, ctx, qd + 1);
    if (v >= beta) return beta;
    if (v > alpha) alpha = v;
  }
  return alpha;
}
function botMove(g, level) {
  const s = g.s, ms = order(legal(s).slice());
  if (!ms.length) return null;
  const cfg = { easy: [1, 220, 300], medium: [2, 40, 400], hard: [3, 8, 500], expert: [6, 0, 700] }[level] || [2, 40, 800];
  const [maxD, noise, limit] = cfg;
  // Mit Uhr: höchstens ein Zwanzigstel der Restzeit nachdenken
  const left = g.speed ? g.clock[g.cur] - (Date.now() - g.turnStart) : Infinity;
  const ctx = { nodes: 0, stop: false, until: Date.now() + Math.min(limit, Math.max(150, left / 20)) };
  let best = ms[0], scored = ms.map(m => ({ m, v: 0 }));
  for (let d = 1; d <= maxD; d++) {
    const res = [];
    let alpha = -MATE - 1;
    for (const { m } of scored) {
      // Mit Zufall (leichtere Stufen) jeden Zug genau bewerten, sonst Alpha-Beta auch an der Wurzel
      const a = noise ? -MATE - 1 : alpha;
      const v = -search(make(s, m), d - 1, -MATE - 1, -a, 1, ctx);
      if (ctx.stop) break;
      res.push({ m, v });
      if (v > alpha) alpha = v;
    }
    if (ctx.stop && res.length < scored.length) { if (res.length) { res.sort((a, b) => b.v - a.v); if (res[0].v > scored[0].v) best = res[0].m; } break; }
    res.sort((a, b) => b.v - a.v);
    scored = res; best = res[0].m;
    if (res[0].v > MATE - 100) break;
  }
  if (noise) {
    const pick = scored.map(x => ({ m: x.m, v: x.v + (Math.random() - 0.5) * 2 * noise }));
    pick.sort((a, b) => b.v - a.v);
    best = pick[0].m;
  }
  return best;
}
const bot = {
  needs: (g, i) => !g.raetsel && g.phase !== 'ended' && (g.cur === i || g.drawOffer === 1 - i),
  act: (g, i, level) => {
    if (g.drawOffer === 1 - i) {
      // Remis annehmen, wenn die Stellung schlecht aussieht
      const v = evaluate(g.s) * (g.s.side === i ? 1 : -1);
      return v < -150 ? { a: 'draw' } : { a: 'declineDraw' };
    }
    const m = botMove(g, level);
    return m ? { a: 'move', from: m.f, to: m.t, promo: m.promo } : null;
  },
};

/* ================= Rätsel-Modus ================= */
const RUNDE = 10; // Rätsel pro Durchgang
const parsePos = p => ({ b: p.b.split('').map(c => c === '.' ? null : c), side: p.side, castle: p.castle || '', ep: p.ep == null ? -1 : p.ep, half: 0 });
const sqTxt = q => 'abcdefgh'[q % 8] + (Math.floor(q / 8) + 1);
class Puzzle {
  constructor(seats, settings) {
    this.id = Math.random().toString(36).slice(2, 10);
    this.settings = settings; this.raetsel = true;
    const cols = ['#f5b942', '#3e8ef7', '#2fbf8f', '#ff5a5f', '#b06bff', '#22c7c7', '#ff8a3d', '#ff6fb5'];
    this.players = seats.map((st, i) => ({ pid: st.pid, name: st.name, color: cols[i % cols.length], solved: 0 }));
    this.cur = -1; this.turn = 1; this.winner = null; this.log = []; this.fx = []; this.deadline = null; this.T = 0;
    // Auswahl: gewünschte Stufe, bei „Gemischt“ steigend Matt in 1 → 2 → 3
    const by = n => PUZZLES.filter(p => p.n === n).sort(() => Math.random() - 0.5);
    const lv = settings.puzzle || 'mix';
    this.list = lv === 'mix' ? [...by(1).slice(0, 4), ...by(2).slice(0, 4), ...by(3).slice(0, 2)] : by(+lv).slice(0, RUNDE);
    this.idx = -1; this.solvedCount = 0;
    this.phase = 'play';
    this.nextPuzzle();
  }
  addLog(p, m) { this.log.push({ p, m, ts: Date.now() }); if (this.log.length > 100) this.log.splice(0, 50); }
  get puzzle() { return this.list[this.idx]; }
  nextPuzzle() {
    this.idx++;
    if (this.idx >= this.list.length) return this.end();
    const p = this.puzzle;
    this.s = parsePos(p); this.step = 0; this.state = 'play'; this.hint = -1; this.mistakes = 0; this.shown = false;
    this.last = null; this.wait = null; this.wrong = null; this.attacker = p.side;
    this.fx.push({ k: 'puzzle', n: p.n });
    this.addLog(null, `Rätsel ${this.idx + 1}/${this.list.length}: ${p.side === 0 ? 'Weiß' : 'Schwarz'} setzt in ${p.n} matt`);
  }
  movesLeft() { return Math.ceil((this.puzzle.line.length - this.step) / 2); }
  doMove(m) {
    const ms = legal(this.s);
    const mv = ms.find(x => x.f === m[0] && x.t === m[1] && (!m[2] || (x.promo || '').toLowerCase() === m[2].toLowerCase())) || ms.find(x => x.f === m[0] && x.t === m[1]);
    this.s = make(this.s, mv); this.last = { f: mv.f, t: mv.t };
    return mv;
  }
  act(p, m) {
    if (!(Number.isInteger(p) && p >= 0 && p < this.players.length)) return 'Du schaust nur zu';
    if (this.phase === 'ended') return 'Vorbei';
    if (!m || typeof m.a !== 'string') return 'Unbekannte Aktion';
    if (m.a === 'move') {
      if (this.state !== 'play' || this.wait) return 'Moment…';
      const f = m.from, t = m.to;
      const promo = typeof m.promo === 'string' ? m.promo.toLowerCase() : 'q';
      const mv = legal(this.s).find(x => x.f === f && x.t === t && (!x.promo || x.promo.toLowerCase() === promo));
      if (!mv) return 'Ungültiger Zug';
      const want = this.puzzle.line[this.step];
      const after = make(this.s, mv);
      const lastStep = this.step === this.puzzle.line.length - 1;
      const mates = inCheck(after, after.side) && legal(after).length === 0;
      const right = (mv.f === want[0] && mv.t === want[1] && (!want[2] || (mv.promo || '').toLowerCase() === want[2].toLowerCase())) || (lastStep && mates);
      if (!right) {
        this.mistakes++; this.wrong = { f, t };
        this.fx.push({ k: 'wrong', p });
        this.addLog(p, `versucht ${sqTxt(f)}–${sqTxt(t)} – leider nicht`);
        return null;
      }
      this.wrong = null; this.hint = -1;
      this.s = after; this.last = { f: mv.f, t: mv.t }; this.step++;
      this.fx.push({ k: 'move', p, f: mv.f, t: mv.t, cap: !!mv.c, check: inCheck(after, after.side) });
      if (mates || this.step >= this.puzzle.line.length) { this.solved(p); return null; }
      this.fx.push({ k: 'right', p });
      this.wait = Date.now() + 700; // gleich kommt der Gegenzug
      return null;
    }
    if (m.a === 'hint') { if (this.state === 'play' && !this.wait) { this.hint = this.puzzle.line[this.step][0]; this.mistakes++; this.addLog(p, 'holt sich einen Tipp'); } return null; }
    if (m.a === 'solve') { if (this.state === 'play') { this.shown = true; this.state = 'show'; this.wait = Date.now() + 400; this.addLog(p, 'lässt sich die Lösung zeigen'); } return null; }
    if (m.a === 'next') { if (this.state === 'done') { this.wait = null; this.nextPuzzle(); } return null; }
    return 'Unbekannte Aktion';
  }
  solved(p) {
    this.state = 'done';
    if (!this.shown) {
      this.solvedCount++;
      if (p >= 0) this.players[p].solved++;
      this.fx.push({ k: 'solved', p });
      this.addLog(p >= 0 ? p : null, this.mistakes ? 'Gelöst (mit Hilfe oder Fehlversuchen)' : 'Gelöst – perfekt!');
    }
    this.wait = Date.now() + 2600; // dann automatisch zum nächsten Rätsel
  }
  end() {
    this.phase = 'ended'; this.state = 'done'; this.wait = null;
    const top = Math.max(...this.players.map(x => x.solved));
    const ws = this.players.map((x, i) => x.solved === top ? i : -1).filter(i => i >= 0);
    const reason = `${this.solvedCount} von ${this.list.length} Rätseln gelöst`;
    this.winner = this.players.length === 1 || ws.length === 1 ? { p: ws[0], reason } : { draw: true, ps: ws, reason };
    this.fx.push({ k: 'win', ...this.winner });
    this.addLog(null, reason);
  }
  tick(now) {
    if (this.phase === 'ended' || !this.wait || now < this.wait) return false;
    this.wait = null;
    if (this.state === 'done') { this.nextPuzzle(); return true; }
    const line = this.puzzle.line;
    if (this.step < line.length) {
      const mv = this.doMove(line[this.step]); this.step++;
      this.fx.push({ k: 'move', p: -1, f: mv.f, t: mv.t, cap: !!mv.c, check: inCheck(this.s, this.s.side) });
      if (this.step >= line.length) this.solved(-1);
      else if (this.state === 'show') this.wait = now + 900;
    }
    return true;
  }
  timeout() {}
  fxFor() { return this.fx; }
  view(i, online) {
    const p = this.puzzle || this.list[this.list.length - 1];
    const myTurn = this.phase !== 'ended' && this.state === 'play' && !this.wait && i >= 0;
    return {
      id: this.id, raetsel: true, me: i, cur: i >= 0 ? i : 0, phase: this.phase, winner: this.winner, turn: this.idx * 100 + this.step,
      deadline: null, T: 0, log: this.log.slice(-60), board: this.s.b, speed: false, clock: [0, 0], clockAt: Date.now(),
      players: this.players.map(x => ({ name: x.name, color: x.color, online: online(x.pid), solved: x.solved, captured: [] })),
      moves: myTurn ? legal(this.s).map(m => [m.f, m.t, m.promo ? 1 : 0]) : [],
      last: this.last, check: inCheck(this.s, this.s.side) ? this.s.b.indexOf(this.s.side === 0 ? 'K' : 'k') : -1, drawOffer: -1,
      flip: this.attacker === 1, n: p ? p.n : 0, left: p && this.idx < this.list.length ? this.movesLeft() : 0,
      idx: this.idx, total: this.list.length, state: this.state, hint: this.hint, wrong: this.wrong, solvedCount: this.solvedCount, waiting: !!this.wait,
    };
  }
}
// Normale Partie oder Rätsel – der Server ruft einfach "new Game(...)"
function GameFactory(seats, settings) {
  return settings.mode === 'raetsel' ? new Puzzle(seats, settings) : new Game(seats.slice(0, 2), settings);
}

module.exports = {
  bot,
  id: 'schach', local: true, name: 'Schach', aliases: ["Chess"],
  // schon umgesetzte Ideen zu diesem Spiel (verschwinden aus der Ideen-Box)
  done: ["Schach Rätsel", "Schachrätsel", "Schach Rätsel Modus", "Rätsel Modus Schach", "Schach Puzzle", "Schach Puzzles", "Chess Puzzle", "Matt in 1", "Matt in 2", "Matt in 3", "Speed Schach", "Schnellschach", "Blitzschach"], tag: 'Normal, Speed oder Rätsel', minPlayers: 1, maxPlayers: 8,
  minFor: st => st.mode === 'raetsel' ? 1 : 2, maxFor: st => st.mode === 'raetsel' ? 8 : 2, cats: ['klassiker', 'brett', 'duo'],
  Game: GameFactory, SETTINGS,
  defaultSettings: () => ({ mode: 'normal', clock: '5|0', puzzle: 'mix' }),
  sanitize: (cur, input) => { const s = { ...cur }; for (const it of SETTINGS) { const v = input[it.key]; if (it.options.some(o => o[0] === v)) s[it.key] = v; } return s; },
  _test: { initial, legal, make, inCheck, pseudo, insufficient, posKey, evaluate, botMove },
};
