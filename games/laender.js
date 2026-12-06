// Länderkarten für Inselreich: Umriss eines echten Landes auf das Sechseck-Raster legen
const LAENDER = require('./laender.json'); // [{ n: Name, a: [Namen/Codes], p: [[[x, y], ...], ...] }] – x nach rechts, y nach unten
const S3 = Math.sqrt(3);

const norm = s => String(s || '').toLowerCase()
  .replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]/g, '');
const INDEX = LAENDER.map(l => ({ l, keys: [...new Set(l.a.concat(l.n).map(norm).filter(Boolean))] }));

function lev(a, b) {
  if (Math.abs(a.length - b.length) > 3) return 99;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

// Land suchen: genauer Name, dann Wortanfang, dann mit kleinen Tippfehlern
function findLand(query) {
  const q = norm(query);
  if (q.length < 2) return null;
  let hit = INDEX.find(x => x.keys.includes(q));
  if (!hit && q.length >= 3) hit = INDEX.filter(x => x.keys.some(k => k.startsWith(q))).sort((a, b) => a.l.n.length - b.l.n.length)[0];
  if (!hit && q.length >= 4) {
    let best = null, bd = 99;
    for (const x of INDEX) for (const k of x.keys) {
      if (k.length < 4) continue;
      const d = lev(q, k), max = q.length >= 8 ? 3 : q.length >= 5 ? 2 : 1;
      if (d <= max && d < bd) { bd = d; best = x; }
    }
    hit = best;
  }
  return hit ? hit.l : null;
}

function inside(rings, x, y) {
  let c = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
// Prüfpunkte im Sechseck: Mitte + 6 Punkte auf halbem Weg zu den Ecken
const PROBE = [[0, 0], ...[0, 1, 2, 3, 4, 5].map(i => { const a = Math.PI / 3 * i - Math.PI / 2; return [Math.cos(a) * 0.55, Math.sin(a) * 0.55]; })];

function raster(rings, s, box) {
  const out = [];
  const r0 = Math.floor(box.y0 / (1.5 * s)) - 1, r1 = Math.ceil(box.y1 / (1.5 * s)) + 1;
  for (let r = r0; r <= r1; r++) {
    const q0 = Math.floor(box.x0 / (S3 * s) - r / 2) - 1, q1 = Math.ceil(box.x1 / (S3 * s) - r / 2) + 1;
    for (let q = q0; q <= q1; q++) {
      const cx = s * S3 * (q + r / 2), cy = s * 1.5 * r;
      let n = 0;
      for (const [dx, dy] of PROBE) if (inside(rings, cx + dx * s, cy + dy * s)) n++;
      if (n >= 4) out.push([q, r]);
    }
  }
  return out;
}

// Schmale Länder zerfallen beim Rastern in Splitter: abgerissene Stücke über ein einzelnes Lückenfeld wieder anhängen
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
function bridge(shape) {
  const key = (q, r) => q + ',' + r;
  for (let guard = 0; guard < 60; guard++) {
    const set = new Map(shape.map(h => [key(...h), h])), comp = new Map(); let n = 0;
    const sizes = [];
    for (const [k, h] of set) {
      if (comp.has(k)) continue;
      const st = [h]; comp.set(k, n); let c = 0;
      while (st.length) { const [q, r] = st.pop(); c++; for (const [dq, dr] of DIRS) { const kk = key(q + dq, r + dr); if (set.has(kk) && !comp.has(kk)) { comp.set(kk, n); st.push([q + dq, r + dr]); } } }
      sizes.push(c); n++;
    }
    if (n <= 1) return shape;
    // Lückenfeld, das ein kleines Stück (< 4 Felder) mit einem anderen verbindet
    let add = null;
    for (const [q, r] of set.values()) {
      if (sizes[comp.get(key(q, r))] === Math.max(...sizes)) continue;
      for (const [dq, dr] of DIRS) {
        const g = [q + dq, r + dr]; if (set.has(key(...g))) continue;
        const touch = new Set(DIRS.map(([a, b]) => comp.get(key(g[0] + a, g[1] + b))).filter(x => x != null));
        if (touch.size >= 2) { add = g; break; }
      }
      if (add) break;
    }
    if (!add) return shape;
    shape = [...shape, add];
  }
  return shape;
}

const SIZES = { s: 20, m: 32, l: 48 };
// Liefert { name, shape } oder null, wenn das Land unbekannt ist
const CACHE = new Map();
function landShape(query, size, players) {
  const target0 = Math.max(SIZES[size] || 32, Math.ceil((players || 3) * 4.2));
  const ck = norm(query) + '|' + target0;
  if (CACHE.has(ck)) return CACHE.get(ck);
  const res = calcShape(query, target0);
  if (CACHE.size > 300) CACHE.clear();
  CACHE.set(ck, res);
  return res;
}
function calcShape(query, target) {
  const land = findLand(query);
  if (!land || !land.p.length) return null;
  const rings = land.p, pts = rings.flat();
  const box = { x0: Math.min(...pts.map(p => p[0])), x1: Math.max(...pts.map(p => p[0])), y0: Math.min(...pts.map(p => p[1])), y1: Math.max(...pts.map(p => p[1])) };
  const span = Math.max(box.x1 - box.x0, box.y1 - box.y0);
  // Feldgröße so wählen, dass ungefähr "target" Felder herauskommen
  let lo = span / 400, hi = span, best = null;
  for (let it = 0; it < 28; it++) {
    const s = Math.sqrt(lo * hi), sh = raster(rings, s, box);
    if (!best || Math.abs(sh.length - target) < Math.abs(best.length - target)) best = sh;
    if (sh.length === target) break;
    if (sh.length > target) lo = s; else hi = s;
  }
  if (!best || best.length < 7) return null;
  best = bridge(best);
  // um die Mitte zentrieren
  // r nur um gerade Zahlen verschieben, damit die Form nicht seitlich verzerrt wird
  const mr = best.reduce((a, h) => a + h[1], 0) / best.length, mx = best.reduce((a, h) => a + h[0] + h[1] / 2, 0) / best.length;
  const dr = 2 * Math.round(mr / 2), dq = Math.round(mx - dr / 2);
  return { name: land.n, shape: best.map(([q, r]) => [q - dq, r - dr]) };
}

module.exports = { findLand, landShape, NAMES: LAENDER.map(l => l.n) };
