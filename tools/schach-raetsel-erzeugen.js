'use strict';
// Erzeugt Schach-Rätsel (Matt in 1/2/3) aus Bot-Partien.
// Aufruf: node tools/schach-raetsel-erzeugen.js [Anzahl Partien] -> schreibt games/schach-raetsel.json
// Qualität: Der Angreifer hat in jeder Stellung der Lösung genau EINEN Gewinnzug (außer beim letzten Matt-Zug).
const path = require('path'), fs = require('fs');
const S = require(path.join(__dirname, '..', 'games', 'schach.js'));
const { legal, make, inCheck } = S._test;

const key = m => m.f + '-' + m.t + (m.promo || '');
const isMate = s => inCheck(s, s.side) && legal(s).length === 0;
// Schachgebende Züge zuerst probieren (findet Matts schneller)
function ordered(s) {
  const ms = legal(s);
  const sc = m => { const n = make(s, m); return (inCheck(n, n.side) ? 100 : 0) + (m.c ? 10 : 0) + (m.promo ? 5 : 0); };
  return ms.map(m => ({ m, v: sc(m) })).sort((a, b) => b.v - a.v).map(x => x.m);
}
// Gewinnt der Zug m in höchstens n eigenen Zügen erzwungen?
function wins(s, m, n) {
  const a = make(s, m);
  if (isMate(a)) return true;
  if (n <= 1) return false;
  const replies = legal(a);
  if (!replies.length) return false; // Patt
  for (const r of replies) {
    const b = make(a, r);
    if (!ordered(b).some(x => wins(b, x, n - 1))) return false;
  }
  return true;
}
const winningMoves = (s, n) => ordered(s).filter(m => wins(s, m, n));
// Beste Verteidigung: die Antwort, nach der der Angreifer am längsten braucht
function bestDefence(a, n) {
  let best = null, bestLen = -1;
  for (const r of legal(a)) {
    const b = make(a, r);
    let len = n; for (let k = 1; k < n; k++) if (ordered(b).some(x => wins(b, x, k))) { len = k; break; }
    if (len > bestLen) { bestLen = len; best = r; }
  }
  return { r: best, len: bestLen };
}
// Prüft eine Stellung auf ein sauberes Matt-in-n-Rätsel und liefert die Lösungslinie
function puzzleAt(s, n) {
  // nicht schon kürzer gewinnbar
  for (let k = 1; k < n; k++) if (winningMoves(s, k).length) return null;
  const line = [];
  let cur = s;
  for (let left = n; left >= 1; left--) {
    const w = winningMoves(cur, left);
    if (left > 1 && w.length !== 1) return null;     // eindeutiger Weg
    if (!w.length) return null;
    const m = left === 1 ? w[0] : w[0];
    line.push([m.f, m.t, m.promo || null]);
    const a = make(cur, m);
    if (left === 1) break;
    const d = bestDefence(a, left - 1);
    if (!d.r || d.len < left - 1) return null;       // Verteidigung müsste maximal halten
    line.push([d.r.f, d.r.t, d.r.promo || null]);
    cur = make(a, d.r);
  }
  return line;
}

const games = +process.argv[2] || 400;
const want = { 1: 90, 2: 90, 3: 45 };
const found = { 1: [], 2: [], 3: [] }, seen = new Set();
const t0 = Date.now();
for (let gnum = 0; gnum < games; gnum++) {
  if (Object.keys(want).every(n => found[n].length >= want[n])) break;
  const g = new S.Game([{ pid: 'a', name: 'A' }, { pid: 'b', name: 'B' }], { mode: 'normal' });
  const lv = ['easy', 'easy']; // schnelle Bots, die Partien müssen nicht gut sein – nur Stellungen liefern
  let plies = 0;
  while (g.phase !== 'ended' && plies++ < 220) {
    const s = g.s;
    const pieces = s.b.filter(Boolean).length;
    // nur echte Partiestellungen (nach der Eröffnung) prüfen
    if (plies > 12) {
      const k = s.b.map(x => x || '.').join('') + s.side;
      if (!seen.has(k)) {
        seen.add(k);
        for (const n of [1, 2, 3]) {
          if (found[n].length >= want[n]) continue;
          if (n === 3 && pieces > 16) continue;          // Matt in 3 nur in übersichtlichen Stellungen (Rechenzeit)
          const line = puzzleAt(s, n);
          if (line) { found[n].push({ n, b: s.b.map(x => x || '.').join(''), side: s.side, castle: s.castle, ep: s.ep, half: 0, line }); break; }
        }
      }
    }
    const m = S.bot.act(g, g.cur, lv[g.cur]);
    if (!m || g.act(g.cur, m)) break;
  }
  if (gnum % 10 === 9) console.log(`${gnum + 1} Partien, ${Math.round((Date.now() - t0) / 1000)} s: Matt in 1: ${found[1].length}, in 2: ${found[2].length}, in 3: ${found[3].length}`);
}
const all = [...found[1], ...found[2], ...found[3]];
fs.writeFileSync(path.join(__dirname, '..', 'games', 'schach-raetsel.json'), JSON.stringify(all));
console.log(`Fertig: ${all.length} Rätsel (Matt in 1: ${found[1].length}, in 2: ${found[2].length}, in 3: ${found[3].length})`);
