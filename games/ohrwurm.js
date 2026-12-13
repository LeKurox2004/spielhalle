'use strict';
// Ohrwurm – Hits raten (Song hören oder Lyrics erkennen, Titel/Interpret/Jahr tippen)
const SONGS = require('./ohrwurm-songs');

const LIB = SONGS.map(([a, t, y, at]) => ({ a, t, y, at: !!at, k: a + '|' + t }));
const MIN_Y = Math.min(...LIB.map(s => s.y));
const MAX_Y = Math.max(...LIB.map(s => s.y));
const P_TITLE = 2, P_ARTIST = 1;
const ERAS = { alle: [MIN_Y, MAX_Y], '60er': [1954, 1969], '70er': [1970, 1979], '80er': [1980, 1989], '90er': [1990, 1999],
  '2000er': [2000, 2009], '2010er': [2010, 2019], neu: [2020, MAX_Y], ab80: [1980, MAX_Y], ab2000: [2000, MAX_Y] };
const COLORS = ['#ff4d5e', '#3e8ef7', '#2fbf71', '#ffc43d', '#b06bff', '#ff8a3d', '#22c7c7', '#ff6fb5', '#9bd14f', '#8aa1b7'];
const rand = n => Math.floor(Math.random() * n);

const SETTINGS = [
  { key: 'mode', label: 'Spielmodus', type: 'seg', options: [['music', 'Song hören'], ['lyrics', 'Lyrics raten'], ['sing', 'Lyrics schreiben']] },
  // Zeitraum als Leiste (von–bis), die alten Knöpfe sind Schnellwahl
  { key: 'years', label: 'Zeitraum', type: 'range', min: MIN_Y, max: MAX_Y,
    presets: [['Alles', ERAS.alle], ['ab 1980', ERAS.ab80], ['ab 2000', ERAS.ab2000], ['50er/60er', ERAS['60er']], ['70er', ERAS['70er']],
      ['80er', ERAS['80er']], ['90er', ERAS['90er']], ['2000er', ERAS['2000er']], ['2010er', ERAS['2010er']], ['ab 2020', ERAS.neu]],
    // Songs pro Jahr (alle / nur Austro), damit die Lobby die Anzahl anzeigen kann
    hist: { alle: {}, at: {} } },
  { key: 'austro', label: 'Songs', type: 'seg', options: [['alle', 'Alle Hits'], ['at', 'Nur Austro-Hits']] },
  { key: 'target', label: 'Punkte zum Sieg', type: 'seg', options: [[10, '10'], [15, '15'], [20, '20'], [30, '30'], [50, '50']] },
  { key: 'audio', label: 'Musik läuft auf', type: 'seg', options: [['host', 'Handy vom Host'], ['all', 'Allen Handys']] },
  { key: 'guessTime', label: 'Zeit zum Raten', type: 'seg', options: [[0, '∞'], [30, '30s'], [45, '45s'], [60, '1 min'], [90, '1:30']] },
];

for (const s of LIB) { const h = SETTINGS.find(x => x.key === 'years').hist; h.alle[s.y] = (h.alle[s.y] || 0) + 1; if (s.at) h.at[s.y] = (h.at[s.y] || 0) + 1; }
// Zeitraum aus den Einstellungen (alte Räume haben noch „era“)
const yearsOf = st => Array.isArray(st.years) ? st.years : (ERAS[st.era] || [1980, MAX_Y]);

/* ---------- Antwort-Prüfung, Song- & Lyrics-Suche (aus dem alten Ohrwurm) ---------- */
function norm(s, keepParens) {
  s = String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');
  if (!keepParens) s = s.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ');
  return s.replace(/\s[-–]\s.*$/, '')
    .replace(/\b(feat|ft|featuring)\b.*$/, '')
    .replace(/&/g, ' and ').replace(/\bund\b/g, 'and')
    .replace(/[^a-z0-9 ]+/g, '')
    .replace(/\s+/g, ' ').trim()
    .replace(/^the /, '');
}
const compact = s => s.replace(/ /g, '');
function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
function similar(g, t) {
  if (!g || !t) return false;
  if (g === t) return true;
  if (1 - lev(g, t) / Math.max(g.length, t.length) >= 0.75) return true;
  return g.length >= 4 && t.includes(g) && g.length >= t.length * 0.6;
}
function titleOk(guess, title) {
  const g = compact(norm(guess)), g2 = compact(norm(guess, true));
  if (g.length < 2 && g2.length < 2) return false;
  const t = compact(norm(title)), t2 = compact(norm(title, true));
  return similar(g, t) || similar(g, t2) || similar(g2, t2);
}
function artistParts(a) {
  const parts = [a, ...a.split(/\s*(?:,|&|\+|\/|\bfeat\.?|\bft\.?|\bx\b|\bvs\.?|\bwith\b|\bund\b|\band\b)\s*/i)];
  const words = norm(a).split(' ').filter(Boolean);
  if (words.length >= 3) parts.push(words.map(w => w[0]).join(''));  // Abkürzung, z.B. EAV, CCR
  return parts.map(p => compact(norm(p))).filter(p => p.length >= 2);
}
function artistOk(guess, artist) {
  const g = compact(norm(guess));
  if (g.length < 2) return false;
  return artistParts(artist).some(p => similar(g, p) || (g.length >= 4 && p.includes(g)) || (p.length >= 4 && g.includes(p)));
}
function yearPts(g, y) {
  const d = Math.abs((+g || 0) - y);
  return d === 0 ? 3 : d === 1 ? 2 : d <= 3 ? 1 : 0;
}
const P_LYR = 3, P_CHOICE = 1;   // Lyrics-Modus: Titel frei getippt +3, mit Auswahl +1
// Lyrics schreiben: je 3 richtige Wörter in der richtigen Reihenfolge +1, höchstens +5
const P_SING_WORDS = 3, P_SING_MAX = 5;
const ptsOf = r => !r ? 0
  : r.m === 'sing' ? (r.on ? r.p : 0)
  : r.m === 'choice' ? (r.c ? P_CHOICE : 0)
  : r.m === 'lyrics' ? (r.t ? P_LYR : 0) + (r.a ? P_ARTIST : 0)
  : (r.t ? P_TITLE : 0) + (r.a ? P_ARTIST : 0) + r.y;


function pickBest(cands, s) {
  let best = null, bestScore = 0;
  const sn = compact(norm(s.t));
  for (const c of cands) {
    if (!c.url || !c.artist || !c.title) continue;
    if (!artistOk(c.artist, s.a) && !artistOk(s.a, c.artist)) continue;
    const tn = compact(norm(c.title));
    let sc = 1 - lev(tn, sn) / Math.max(tn.length, sn.length, 1);
    if (tn && (tn.includes(sn) || sn.includes(tn))) sc = Math.max(sc, 0.8);
    if (/karaoke|instrumental|tribute|cover|\blive\b|acoustic|remake|re-recorded|sped up|slowed/i.test(c.title) && !/\blive\b/i.test(s.t)) sc -= 0.3;
    if (sc > bestScore) { best = c; bestScore = sc; }
  }
  return bestScore >= 0.6 ? best : null;
}

async function fetchJSON(url, ms = 8000) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const ctl = new AbortController();
      const tm = setTimeout(() => ctl.abort(), ms);
      const res = await fetch(url, { signal: ctl.signal });
      clearTimeout(tm);
      if (res.ok) return await res.json();
    } catch (e) { /* nochmal versuchen */ }
    await new Promise(r => setTimeout(r, 700));
  }
  throw new Error('fetch failed');
}
// Ganzer Songtext von lrclib ('' = gibt es nicht, null = Netzfehler, nicht merken)
async function lyricsText(s) {
  if (s.k in textCache) return textCache[s.k];
  let text = '';
  try {
    const q = new URLSearchParams({ q: s.a.replace(/\s(feat\.|vs\.?|&).*$/i, '') + ' ' + s.t.replace(/\(.*?\)/g, ' ') });
    let list;
    try { list = await fetchJSON('https://lrclib.net/api/search?' + q); }
    catch (e) { return null; }
    const sn = compact(norm(s.t));
    // Viele Einträge heißen "Interpret - Titel (Official Video)" → Interpret vorne abschneiden
    const titleOf = x => {
      const t = x.trackName || '', i = t.indexOf(' - ');
      return i > 0 && artistOk(t.slice(0, i), s.a) ? t.slice(i + 3) : t;
    };
    const hit = (Array.isArray(list) ? list : []).find(x => x.plainLyrics && !x.instrumental
      && !/karaoke|instrumental|cover/i.test(x.trackName || '')
      && (artistOk(x.artistName || '', s.a) || artistOk(s.a, x.artistName || ''))
      && (similar(compact(norm(titleOf(x))), sn) || similar(compact(norm(titleOf(x), true)), compact(norm(s.t, true)))));
    text = hit ? hit.plainLyrics : '';
  } catch (e) { /* keine Lyrics */ }
  textCache[s.k] = text;
  return text;
}
async function resolveLyrics(s) {
  if (s.k in lyricsCache) return lyricsCache[s.k];
  const text = await lyricsText(s);
  if (text === null) return null;
  const snip = text ? pickSnippet(text, s.t) : null;
  lyricsCache[s.k] = snip;
  return snip;
}
// Ganzer Text als Zeilen (ohne [Refrain]-Zeilen) für „Lyrics schreiben“
async function resolveFull(s) {
  const text = await lyricsText(s);
  if (!text) return null;
  const lines = text.split(/\r?\n/).map(l => l.trim().slice(0, 200)).filter(l => l && !/^[\[(].*[\])]$/.test(l)).slice(0, 250);
  return lines.length >= 6 ? lines : null;
}

/* ---------- Lyrics schreiben: getippten Text mit dem echten Songtext vergleichen ---------- */
const wkey = w => String(w).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '');
// Wort gilt als richtig: gleich, oder bei längeren Wörtern ein bis zwei Tippfehler
function wordEq(a, b) {
  if (a === b) return true;
  const m = Math.max(a.length, b.length);
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 2) return false;
  return lev(a, b) <= (m >= 7 ? 2 : 1);
}
// Songtext in Wörter zerlegen; Zählweise muss zu der im Browser passen (Zeilen an Leerzeichen trennen)
function tokenize(lines) {
  const keys = [], idx = [];
  let n = 0;
  for (const l of lines) for (const w of l.split(/\s+/)) {
    const k = wkey(w);
    if (k) { keys.push(k); idx.push(n); }
    n++;
  }
  return { keys, idx };
}
// Beste zusammenhängende Stelle (lokale Ausrichtung): Treffer +2, falsches/fehlendes Wort −1
function singMatch(text, tok) {
  const g = String(text || '').split(/\s+/).map(wkey).filter(Boolean).slice(0, 250);
  const L = tok.keys, n = g.length, m = L.length;
  if (!n || !m) return { n: 0, hit: [] };
  const W = m + 1, H = new Int16Array((n + 1) * W), D = new Uint8Array((n + 1) * W);
  let best = 0, bi = 0, bj = 0;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const eq = wordEq(g[i - 1], L[j - 1]);
      const dg = H[(i - 1) * W + j - 1] + (eq ? 2 : -1), up = H[(i - 1) * W + j] - 1, lf = H[i * W + j - 1] - 1;
      let v = 0, d = 0;
      if (dg > v) { v = dg; d = eq ? 1 : 4; }
      if (up > v) { v = up; d = 2; }
      if (lf > v) { v = lf; d = 3; }
      H[i * W + j] = v; D[i * W + j] = d;
      if (v > best) { best = v; bi = i; bj = j; }
    }
  }
  const hit = [];
  let i = bi, j = bj;
  while (i > 0 && j > 0 && H[i * W + j] > 0) {
    const d = D[i * W + j];
    if (d === 1 || d === 4) { if (d === 1) hit.push(tok.idx[j - 1]); i--; j--; }
    else if (d === 2) i--;
    else j--;
  }
  return { n: hit.length, hit: hit.reverse() };
}
function singResult(text, song) {
  const r = singMatch(text, song.tok);
  return { m: 'sing', n: r.n, hit: r.hit, p: Math.min(P_SING_MAX, Math.floor(r.n / P_SING_WORDS)), on: true };
}
function maskTitle(line, title) {
  const core = title.replace(/\(.*?\)/g, '').trim();
  if (core.length < 3) return line;
  const re = new RegExp(core.replace(/[.*+?^${}()|[\]\\]/g, '\\//@@HELPERS@@').replace(/\s+/g, '\\s+'), 'gi');
  return line.replace(re, '▁▁▁');
}
// Zwei aufeinanderfolgende Zeilen, in denen der Titel möglichst nicht vorkommt
function pickSnippet(text, title) {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l && !/^[\[(].*[\])]$/.test(l));
  if (lines.length < 6) return null;
  const tn = compact(norm(title));
  const tw = norm(title).split(' ').filter(w => w.length >= 4);
  // Zeile verrät den Titel, wenn sie ihn ganz enthält oder mehrere seiner Wörter
  const hasTitle = l => {
    const ln = norm(l, true);
    if (tn.length >= 3 && compact(ln).includes(tn)) return true;
    const words = new Set(ln.split(' '));
    return tw.length > 0 && tw.filter(w => words.has(w)).length >= Math.min(2, tw.length);
  };
  const ok = [];
  for (let i = 1; i < lines.length - 1; i++) {
    const a = lines[i], b = lines[i + 1];
    if (!hasTitle(a) && !hasTitle(b) && a.length >= 12 && b.length >= 12 && norm(a) !== norm(b) && (a + b).length >= 34) ok.push(i);
  }
  if (!ok.length) return null;   // kein guter Ausschnitt → anderen Song nehmen
  const i = ok[rand(ok.length)];
  return [lines[i], lines[i + 1]].map(l => maskTitle(l, title).slice(0, 120));
}
// 4 Antwortmöglichkeiten: richtiger Song + 3 ähnliche (gleiche Zeit, gleiche "Austro-ness")
function makeChoices(s) {
  const others = LIB.filter(x => x.t.toLowerCase() !== s.t.toLowerCase() && x.a !== s.a);
  let src = others.filter(x => x.at === s.at && Math.abs(x.y - s.y) <= 8);
  if (src.length < 6) src = others.filter(x => Math.abs(x.y - s.y) <= 8);
  if (src.length < 6) src = others;
  const picks = [], seen = new Set([s.t.toLowerCase()]);
  while (picks.length < 3) {
    const x = src[rand(src.length)];
    if (!seen.has(x.t.toLowerCase())) { seen.add(x.t.toLowerCase()); picks.push(x); }
  }
  const all = [...picks, s].sort(() => Math.random() - 0.5);
  return { choices: all.map(x => x.t + ' – ' + x.a), ci: all.indexOf(s) };
}

// Song-Vorschau: iTunes, sonst Deezer (vom Server aus, ohne JSONP)
const previewCache = {}, lyricsCache = {}, textCache = {};
async function resolveSong(s) {
  if (previewCache[s.k]) return previewCache[s.k];
  const term = s.a.replace(/\s(feat\.|vs\.?|&).*$/i, '') + ' ' + s.t.replace(/\(.*?\)/g, ' ');
  let r = null;
  try {
    const d = await fetchJSON('https://itunes.apple.com/search?' + new URLSearchParams({ term, entity: 'song', limit: '20', country: 'AT', media: 'music' }));
    r = pickBest((d.results || []).map(x => ({ artist: x.artistName, title: x.trackName, url: x.previewUrl,
      art: (x.artworkUrl100 || '').replace('100x100bb', '600x600bb') })), s);
  } catch (e) { /* weiter mit Deezer */ }
  if (!r) {
    try {
      const d = await fetchJSON('https://api.deezer.com/search?' + new URLSearchParams({ q: term, limit: '20' }));
      r = pickBest((d.data || []).map(x => ({ artist: x.artist && x.artist.name, title: x.title, url: x.preview, art: x.album && x.album.cover_big })), s);
    } catch (e) { /* nix gefunden */ }
  }
  if (r) previewCache[s.k] = r;
  return r;
}

class Game {
  constructor(seats, settings, meta = {}) {
    this.id = Math.random().toString(36).slice(2, 10);
    this.settings = settings;
    // Tipps & Punkte hängen am Platz (key), nicht an der Person – so klappt auch Platz-Übernahme
    this.players = seats.map((s, i) => ({ pid: s.pid, key: 'k' + i, name: s.name, color: COLORS[i % COLORS.length], score: 0 }));
    this.hostIdx = Math.max(0, this.players.findIndex(p => p.pid === meta.host));
    this.cur = 0; this.winner = null; this.log = []; this.fx = [];
    this.round = 0; this.song = null; this.guesses = {}; this.results = {}; this.base = {};
    this.used = new Set(); this.endMsg = ''; this.deadline = null;
    this.token = 0; this.dirty = false; this.online = () => true;
    this.nextRound();
  }
  get T() { return (this.settings.guessTime | 0) * 1000; }
  pool() {
    const [f, t] = yearsOf(this.settings);
    return LIB.filter(s => s.y >= f && s.y <= t && (this.settings.austro !== 'at' || s.at));
  }
  isHost(p) {
    const h = this.players[this.hostIdx];
    return p === this.hostIdx || !h || !this.online(h.pid);
  }
  async nextRound() {
    const token = ++this.token;
    const avail = this.pool().filter(s => !this.used.has(s.k));
    if (!avail.length) { this.endMsg = 'Alle Songs aus dem Zeitraum wurden gespielt!'; return this.end(); }
    this.phase = 'loading'; this.song = null; this.guesses = {}; this.drafts = {}; this.results = {}; this.deadline = null;
    this.dirty = true;
    const mode = ['lyrics', 'sing'].includes(this.settings.mode) ? this.settings.mode : 'music';
    for (let i = 0; i < (mode === 'music' ? 8 : 14) && avail.length; i++) {
      const s = avail.splice(rand(avail.length), 1)[0];
      let r, lyr = null, full = null;
      if (mode === 'lyrics') {
        lyr = await resolveLyrics(s);
        if (token !== this.token) return;
        if (!lyr) continue;
        r = (await resolveSong(s)) || { url: '', art: '' };
      } else if (mode === 'sing') {
        // Braucht beides: Vorschau zum Hören und den ganzen Text zum Vergleichen
        full = await resolveFull(s);
        if (token !== this.token) return;
        if (!full) continue;
        r = await resolveSong(s);
      } else r = await resolveSong(s);
      if (token !== this.token) return;
      this.used.add(s.k);
      if (r) {
        this.song = { t: s.t, a: s.a, y: s.y, url: r.url, art: r.art || '', mode };
        if (mode === 'lyrics') Object.assign(this.song, { lyr }, makeChoices(s));
        if (mode === 'sing') Object.assign(this.song, { full, tok: tokenize(full) });
        this.round++;
        this.phase = 'round';
        this.deadline = this.T ? Date.now() + this.T : null;
        this.base = Object.fromEntries(this.players.map(p => [p.key, p.score]));
        this.fx.push({ k: 'song' });
        this.dirty = true;
        return;
      }
    }
    this.phase = 'loadfail';
    this.dirty = true;
  }
  allGuessed() {
    const on = this.players.filter(p => this.online(p.pid));
    return on.length > 0 && on.every(p => this.guesses[p.key]);
  }
  reveal() {
    if (this.phase !== 'round') return;
    this.phase = 'reveal'; this.deadline = null; this.results = {};
    for (const p of this.players) {
      // Lyrics schreiben: wer nicht abgeschickt hat, wird mit dem zuletzt getippten Text gewertet
      if (!this.guesses[p.key] && this.song.mode === 'sing' && (this.drafts[p.key] || '').trim()) this.guesses[p.key] = { text: this.drafts[p.key], draft: true };
      const g = this.guesses[p.key];
      if (!g) continue;
      if (this.song.mode === 'sing') this.results[p.key] = singResult(g.text, this.song);
      else if (this.song.mode === 'lyrics') {
        this.results[p.key] = g.choice >= 0 ? { m: 'choice', c: g.choice === this.song.ci }
          : { m: 'lyrics', t: titleOk(g.title, this.song.t), a: artistOk(g.artist, this.song.a), y: 0 };
      } else this.results[p.key] = { m: 'music', t: titleOk(g.title, this.song.t), a: artistOk(g.artist, this.song.a), y: yearPts(g.year, this.song.y) };
    }
    this.rescore();
    this.fx.push({ k: 'reveal' });
  }
  rescore() { for (const p of this.players) p.score = (this.base[p.key] || 0) + ptsOf(this.results[p.key]); }
  end() {
    this.token++;
    this.phase = 'ended'; this.deadline = null;
    const top = Math.max(...this.players.map(p => p.score));
    const ws = this.players.map((p, i) => p.score === top ? i : -1).filter(i => i >= 0);
    this.winner = ws.length > 1 ? { draw: true, ps: ws } : { p: ws[0] };
    this.fx.push({ k: 'win', ...this.winner });
    this.dirty = true;
  }
  act(p, m) {
    if (!this.players[p]) return 'Du schaust nur zu';
    if (this.phase === 'ended') return 'Das Spiel ist vorbei';
    const pid = this.players[p].key;
    switch (m.a) {
      case 'guess': {
        if (this.phase !== 'round') return 'Gerade wird nicht geraten';
        const c = Number.isInteger(m.choice) && m.choice >= 0 && m.choice < 4 ? m.choice : -1;
        this.guesses[pid] = this.song && this.song.mode === 'sing' ? { text: String(m.text || '').slice(0, 1500) }
          : { title: String(m.title || '').slice(0, 80), artist: String(m.artist || '').slice(0, 80), year: parseInt(m.year, 10) || 0, choice: c };
        this.fx.push({ k: 'guessed', p });
        if (this.allGuessed()) this.reveal();
        return null;
      }
      case 'draft':   // Zwischenstand beim Tippen, zählt wenn die Zeit abläuft oder jemand neu lädt
        if (this.phase === 'round' && this.song && this.song.mode === 'sing' && m.r === this.round) this.drafts[pid] = String(m.text || '').slice(0, 1500);
        return null;
      case 'reveal': if (!this.isHost(p)) return 'Nur der Host'; this.reveal(); return null;
      case 'skip': case 'retry':
        if (!this.isHost(p)) return 'Nur der Host';
        if (this.phase !== 'round' && this.phase !== 'loadfail') return null;
        this.nextRound(); return null;
      case 'toggle': {
        if (!this.isHost(p) || this.phase !== 'reveal') return 'Nur der Host';
        const t = this.players[m.i | 0], r = t && this.results[t.key];
        if (!r || !['t', 'a', 'y', 'c', 'w'].includes(m.f)) return null;
        if (m.f === 'w') { if (r.m === 'sing') { r.on = !r.on; this.rescore(); } return null; }
        if (m.f === 'y') r.y = (r.y + 1) % 4; else r[m.f] = !r[m.f];
        this.rescore(); return null;
      }
      case 'next':
        if (!this.isHost(p)) return 'Nur der Host';
        if (this.phase !== 'reveal') return null;
        if (this.players.some(x => x.score >= this.settings.target)) this.end(); else this.nextRound();
        return null;
    }
    return 'Unbekannte Aktion';
  }
  tick(now, online) {
    this.online = online;
    if (this.phase === 'round') {
      if ((this.deadline && now >= this.deadline) || this.allGuessed()) { this.reveal(); this.dirty = true; }
    }
    const d = this.dirty; this.dirty = false;
    return d;
  }
  fxFor() { return this.fx; }
  addLog(p, m) { this.log.push({ p, m, ts: Date.now() }); if (this.log.length > 100) this.log.splice(0, 50); }
  view(i, online) {
    this.online = online;
    const show = this.phase === 'reveal' || this.phase === 'ended';
    const s = this.song, me = this.players[i];
    return {
      id: this.id, me: i, cur: -1, phase: this.phase, winner: this.winner, round: this.round, endMsg: this.endMsg,
      deadline: this.deadline, T: this.T, log: [], host: i >= 0 && this.isHost(i),
      settings: { mode: this.settings.mode, target: this.settings.target, audio: this.settings.audio, era: yearsOf(this.settings) },
      players: this.players.map((p, k) => ({ name: p.name, color: p.color, online: online(p.pid), score: p.score, guessed: !!this.guesses[p.key], host: k === this.hostIdx })),
      song: s ? (show ? { t: s.t, a: s.a, y: s.y, art: s.art, url: s.url, mode: s.mode, lyr: s.lyr, choices: s.choices, ci: s.ci, full: s.full }
        : { url: s.mode === 'lyrics' ? '' : s.url, mode: s.mode, lyr: s.lyr, choices: s.choices }) : null,
      mine: me ? this.guesses[me.key] || null : null,
      draft: me && this.phase === 'round' ? this.drafts[me.key] || '' : '',
      guesses: show ? this.players.map(p => this.guesses[p.key] || null) : null,
      results: show ? this.players.map(p => this.results[p.key] || null) : null,
      pts: { title: P_TITLE, artist: P_ARTIST, lyr: P_LYR, choice: P_CHOICE, words: P_SING_WORDS, max: P_SING_MAX },
    };
  }
}

const sanitize = (cur, input) => {
  const s = { ...cur };
  for (const it of SETTINGS) {
    const v = input[it.key];
    if (it.type === 'range') {
      if (Array.isArray(v) && v.length === 2 && v.every(Number.isInteger)) {
        const a = Math.max(it.min, Math.min(it.max, Math.min(v[0], v[1]))), b = Math.max(it.min, Math.min(it.max, Math.max(v[0], v[1])));
        s[it.key] = [a, b];
      }
    } else if (it.options.some(o => o[0] === v)) s[it.key] = v;
  }
  delete s.era;
  return s;
};

module.exports = {
  id: 'ohrwurm', name: 'Ohrwurm', aliases: ["Hitster","Songs raten","Song raten","Musik raten","Lieder raten","Musikquiz"], tag: 'Hits & Lyrics raten', minPlayers: 1, maxPlayers: 99, cats: ['rate', 'gruppe', 'solo'],
  Game, SETTINGS,
  defaultSettings: () => ({ mode: 'music', years: [1980, MAX_Y], austro: 'alle', target: 15, audio: 'all', guessTime: 0 }),
  sanitize,
  _test: { LIB, titleOk, artistOk, resolveSong, resolveLyrics, resolveFull, tokenize, singMatch },
};
