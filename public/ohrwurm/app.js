'use strict';
/* =========================================================
   Ohrwurm – Hits raten
   Host hält den Spielstand, alle anderen verbinden sich über
   einen öffentlichen MQTT-Relay-Server mit einem 4-stelligen Raumcode.
   ========================================================= */

const NS = 'ohrwurm-hitraten/v2/';
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const LIB = SONGS.map(([a, t, y, at]) => ({ a, t, y, at: !!at, k: a + '|' + t }));
const MIN_Y = Math.min(...LIB.map(s => s.y));
const MAX_Y = Math.max(...LIB.map(s => s.y));
const P_TITLE = 2, P_ARTIST = 1;
const PRESETS = [['Alles', MIN_Y, MAX_Y], ['60er', 1960, 1969], ['70er', 1970, 1979], ['80er', 1980, 1989],
  ['90er', 1990, 1999], ['2000er', 2000, 2009], ['2010er', 2010, 2019], ['ab 2020', 2020, MAX_Y]];
const TARGETS = [10, 15, 20, 30, 50];
const ICON_PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>';
const ICON_PAUSE = '<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z" fill="currentColor"/></svg>';

const app = document.getElementById('app');
const audio = new Audio();
let curUrl = '';

function uid() {
  return crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
}
// Spieler-ID bleibt am Gerät gespeichert → nach Rausfallen kommt man mit seinen Punkten zurück
const me = { id: localStorage.getItem('ow_id') || uid(), name: localStorage.getItem('ow_name') || '' };
localStorage.setItem('ow_id', me.id);
const REJOIN_MS = 3 * 60 * 60 * 1000;  // 3 Stunden lang kann man zurück ins Spiel
function loadJSON(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
function saveLast(code, r) { localStorage.setItem('ow_last', JSON.stringify({ code, role: r, name: me.name, ts: Date.now() })); }
function lastSession() {
  const l = loadJSON('ow_last');
  if (!l || Date.now() - l.ts > REJOIN_MS) return null;
  if (l.role === 'host') {
    const g = loadJSON('ow_host');
    if (!g || g.code !== l.code) return null;
    l.game = g;
  }
  return l;
}
function forgetSession() { localStorage.removeItem('ow_last'); localStorage.removeItem('ow_host'); }

let role = null;          // 'host' | 'client'
let mq = null;            // Verbindung zum Relay-Server
let hbTimer = null, pingTimer = null, lostTimer = null;
let G = null;            // Host: kompletter Spielstand
let S = null;             // öffentlicher Spielstand (wird gerendert)
let roundToken = 0, joinTimer = null, wakeLock = null, installEvt = null;
const view = { screen: 'home', error: '', code: (new URLSearchParams(location.search).get('join') || '').toUpperCase().slice(0, 4) };
let local = { round: -1, editing: true, last: null, help: false };

/* ---------------- Helfer ---------------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rand = n => Math.floor(Math.random() * n);
const $ = id => document.getElementById(id);

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), 2600);
}
function makeCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let c = '';
  for (let i = 0; i < 4; i++) c += A[rand(A.length)];
  return c;
}
const fmt = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/* ---------------- Antwort-Prüfung (tolerant bei Tippfehlern) ---------------- */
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
const ptsOf = r => !r ? 0
  : r.m === 'choice' ? (r.c ? P_CHOICE : 0)
  : r.m === 'lyrics' ? (r.t ? P_LYR : 0) + (r.a ? P_ARTIST : 0)
  : (r.t ? P_TITLE : 0) + (r.a ? P_ARTIST : 0) + r.y;

/* ---------------- Song-Vorschau finden (iTunes, Fallback Deezer) ---------------- */
function jsonp(url, ms = 8000) {
  return new Promise((resolve, reject) => {
    const cb = 'owcb_' + Math.random().toString(36).slice(2);
    const el = document.createElement('script');
    const done = () => { clearTimeout(timer); window[cb] = () => {}; el.remove(); };
    const timer = setTimeout(() => { done(); reject(new Error('timeout')); }, ms);
    window[cb] = data => { done(); resolve(data); };
    el.onerror = () => { done(); reject(new Error('network')); };
    el.src = url + '&callback=' + cb;
    document.head.appendChild(el);
  });
}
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
/* ---------------- Lyrics (live von lrclib.net) ---------------- */
const lyricsCache = {};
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
async function resolveLyrics(s) {
  if (s.k in lyricsCache) return lyricsCache[s.k];
  let text = '';
  try {
    const q = new URLSearchParams({ q: s.a.replace(/\s(feat\.|vs\.?|&).*$/i, '') + ' ' + s.t.replace(/\(.*?\)/g, ' ') });
    let list;
    try { list = await fetchJSON('https://lrclib.net/api/search?' + q); }
    catch (e) { return null; }   // Netzfehler: nicht merken, später nochmal probieren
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
  const snip = text ? pickSnippet(text, s.t) : null;
  lyricsCache[s.k] = snip;
  return snip;
}
function maskTitle(line, title) {
  const core = title.replace(/\(.*?\)/g, '').trim();
  if (core.length < 3) return line;
  const re = new RegExp(core.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'), 'gi');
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
    if (!hasTitle(lines[i]) && !hasTitle(lines[i + 1]) && (lines[i] + lines[i + 1]).length >= 30) ok.push(i);
  }
  const i = ok.length ? ok[rand(ok.length)] : 1 + rand(lines.length - 2);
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

const previewCache = {};
async function resolveSong(s) {
  if (previewCache[s.k]) return previewCache[s.k];
  const term = s.a.replace(/\s(feat\.|vs\.?|&).*$/i, '') + ' ' + s.t.replace(/\(.*?\)/g, ' ');
  let r = null;
  try {
    const q = new URLSearchParams({ term, entity: 'song', limit: '20', country: 'AT', media: 'music' });
    const d = await jsonp('https://itunes.apple.com/search?' + q);
    r = pickBest((d.results || []).map(x => ({
      artist: x.artistName, title: x.trackName, url: x.previewUrl,
      art: (x.artworkUrl100 || '').replace('100x100bb', '600x600bb')
    })), s);
  } catch (e) { /* weiter mit Deezer */ }
  if (!r) {
    try {
      const q = new URLSearchParams({ q: term, output: 'jsonp', limit: '20' });
      const d = await jsonp('https://api.deezer.com/search?' + q);
      r = pickBest((d.data || []).map(x => ({
        artist: x.artist && x.artist.name, title: x.title, url: x.preview,
        art: x.album && x.album.cover_big
      })), s);
    } catch (e) { /* nix gefunden */ }
  }
  if (r) previewCache[s.k] = r;
  return r;
}

/* ---------------- Audio ---------------- */
function setAudio(url) {
  if (url === curUrl) return;
  curUrl = url;
  audio.pause();
  if (url) { audio.src = url; audio.load(); } else { audio.removeAttribute('src'); audio.load(); }
  updatePlayer();
}
function togglePlay() {
  if (!curUrl) return toast('Kein Song geladen');
  if (audio.paused) {
    if (audio.ended) audio.currentTime = 0;
    audio.play().catch(() => toast('Abspielen nicht möglich – nochmal tippen'));
  } else audio.pause();
}
['play', 'pause', 'ended', 'timeupdate', 'loadedmetadata'].forEach(ev => audio.addEventListener(ev, updatePlayer));
audio.addEventListener('error', () => { if (curUrl) toast('Song konnte nicht geladen werden'); });
function updatePlayer() {
  const playing = !audio.paused && !audio.ended;
  document.body.classList.toggle('playing', playing);
  document.querySelectorAll('.play').forEach(b => {
    const st = playing ? 'pause' : 'play';
    if (b.dataset.st !== st) { b.dataset.st = st; b.innerHTML = playing ? ICON_PAUSE : ICON_PLAY; }
  });
  const pct = audio.duration ? Math.min(100, audio.currentTime / audio.duration * 100) : 0;
  document.querySelectorAll('.prog > i').forEach(el => { el.style.width = pct + '%'; });
  document.querySelectorAll('.time').forEach(el => { el.textContent = fmt(audio.currentTime) + ' / ' + fmt(audio.duration || 30); });
}

/* ---------------- Bildschirm wach halten ---------------- */
async function keepAwake() {
  try {
    if ('wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    }
  } catch (e) { /* egal */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && role) keepAwake(); });

/* =========================================================
   HOST
   ========================================================= */
function hostCreate(saved) {
  stopRoomWatch();
  role = 'host';
  let reload = false;
  if (saved) {
    // Gespeichertes Spiel fortsetzen (z.B. nach Absturz / App geschlossen)
    G = Object.assign({}, saved, { used: new Set(saved.used || []), net: 'connecting' });
    delete G.savedAt;
    G.players.forEach(p => { if (p.id === me.id) { p.online = true; p.host = true; } else p.online = false; });
    if (G.phase === 'loading' || G.phase === 'loadfail') { G.phase = 'loadfail'; reload = true; }
  } else {
    G = {
      code: makeCode(), net: 'connecting', phase: 'lobby', endMsg: '',
      settings: { from: 1980, to: MAX_Y, target: 15, audio: 'host', austro: false },
      players: [{ id: me.id, name: me.name, score: 0, online: true, host: true }],
      round: 0, song: null, guesses: {}, results: {}, base: {}, used: new Set()
    };
  }
  view.screen = 'game';
  keepAwake();
  broadcast();
  hostConnect().then(() => { if (reload && G.net === 'ok') nextRound(); });
}
function saveHost() {
  if (role !== 'host' || !G) return;
  try {
    localStorage.setItem('ow_host', JSON.stringify(Object.assign({}, G, { used: [...G.used], savedAt: Date.now() })));
    saveLast(G.code, 'host');
  } catch (e) { /* Speicher voll – egal */ }
}
let roomPub = { at: 0, sig: '' };
function publishRoom(force) {
  if (!mq || !mq.connected || role !== 'host') return;
  const info = { code: G.code, host: me.name, n: G.players.filter(p => p.online).length, phase: G.phase, round: G.round };
  const sig = JSON.stringify(info);
  if (!force && sig === roomPub.sig && Date.now() - roomPub.at < 20000) return;
  roomPub = { at: Date.now(), sig };
  mq.publish(NS + 'rooms/' + G.code, JSON.stringify(Object.assign(info, { ts: Date.now() })), { qos: 1, retain: true });
}
async function hostConnect() {
  const topic = NS + G.code;
  try {
    // "Testament": stirbt der Host unerwartet, löscht der Server den Raum
    mq = await connectBroker({ topic: topic + '/state', payload: '', retain: true, qos: 1 });
  } catch (e) {
    G.net = 'error'; return broadcast();
  }
  mq.on('message', (t, buf) => {
    let msg;
    try { msg = JSON.parse(buf.toString()); } catch (e) { return; }
    if (msg && typeof msg === 'object') onHostMsg(msg);
  });
  mq.on('connect', () => { mq.subscribe(topic + '/host', { qos: 1 }); G.net = 'ok'; broadcast(); });
  mq.on('offline', () => { G.net = 'connecting'; broadcast(); });
  mq.subscribe(topic + '/host', { qos: 1 });
  G.net = 'ok';
  broadcast();
  clearInterval(hbTimer);
  hbTimer = setInterval(hostHeartbeat, 4000);
}
function onHostMsg(msg) {
  const id = String(msg.id || '').slice(0, 60);
  if (!id || id === me.id) return;
  let p = G.players.find(x => x.id === id);
  if (msg.type === 'join') {
    const name = String(msg.name || '').trim().slice(0, 20) || 'Gast';
    if (!p) {
      // Gleicher Name, aber neues Handy/Browser? → übernimmt den alten (offline) Platz samt Punkten
      const twin = G.players.find(x => !x.online && x.id !== me.id && x.name.toLowerCase() === name.toLowerCase());
      if (twin) { moveId(twin.id, id); p = twin; }
    }
    if (!p) { p = { id, name, score: 0, online: true }; G.players.push(p); }
    p.name = name; p.online = true; p.seen = Date.now();
    return broadcast();
  }
  if (!p) return;
  if (msg.type === 'leave') {
    p.online = false;
    if (G.phase === 'round' && allGuessed()) return reveal();
    return broadcast();
  }
  p.seen = Date.now();
  if (!p.online) { p.online = true; broadcast(); }
  if (msg.type !== 'ping') hostHandle(id, msg);
}
function moveId(oldId, newId) {
  const p = G.players.find(x => x.id === oldId);
  if (p) p.id = newId;
  for (const m of [G.guesses, G.results, G.base]) if (oldId in m) { m[newId] = m[oldId]; delete m[oldId]; }
}
function hostHeartbeat() {
  let changed = false;
  for (const p of G.players) {
    if (p.id !== me.id && p.online && Date.now() - (p.seen || 0) > 20000) { p.online = false; changed = true; }
  }
  if (changed && G.phase === 'round' && allGuessed()) return reveal();
  if (changed) broadcast(); else { publish(publicState()); publishRoom(); saveHost(); }
}
function hostHandle(pid, msg) {
  if (msg.type === 'guess' && G.phase === 'round') {
    G.guesses[pid] = {
      title: String(msg.title || '').slice(0, 80),
      artist: String(msg.artist || '').slice(0, 80),
      year: parseInt(msg.year, 10) || 0,
      choice: Number.isInteger(msg.choice) && msg.choice >= 0 && msg.choice < 4 ? msg.choice : -1
    };
    if (allGuessed()) reveal(); else broadcast();
  }
}
function allGuessed() {
  const on = G.players.filter(p => p.online);
  return on.length > 0 && on.every(p => G.guesses[p.id]);
}
const pool = () => LIB.filter(s => s.y >= G.settings.from && s.y <= G.settings.to && (!G.settings.austro || s.at));

function setSetting(k, v) {
  if (role !== 'host' || G.phase !== 'lobby') return;
  const s = G.settings;
  s[k] = v;
  if (s.from > s.to) { if (k === 'from') s.to = s.from; else s.from = s.to; }
  broadcast();
}
function setRange(f, t) {
  if (role !== 'host' || G.phase !== 'lobby') return;
  G.settings.from = f; G.settings.to = t;
  broadcast();
}
function startGame() {
  if (!pool().length) return toast('Keine Songs in diesem Zeitraum');
  G.players = G.players.filter(p => p.online);
  G.players.forEach(p => { p.score = 0; });
  G.used = new Set();
  G.round = 0;
  G.endMsg = '';
  nextRound();
}
async function nextRound() {
  const token = ++roundToken;
  const avail = pool().filter(s => !G.used.has(s.k));
  if (!avail.length) { G.phase = 'end'; G.endMsg = 'Alle Songs aus dem Zeitraum wurden gespielt!'; return broadcast(); }
  G.phase = 'loading'; G.song = null; G.guesses = {}; G.results = {};
  broadcast();
  const mode = G.settings.mode === 'lyrics' ? 'lyrics' : 'music';
  for (let i = 0; i < (mode === 'lyrics' ? 14 : 8) && avail.length; i++) {
    const s = avail.splice(rand(avail.length), 1)[0];
    let r, lyr = null;
    if (mode === 'lyrics') {
      lyr = await resolveLyrics(s);
      if (token !== roundToken) return;
      if (!lyr) continue;                                 // kein Text gefunden → anderer Song
      r = (await resolveSong(s)) || { url: '', art: '' }; // Musik nur für die Auflösung
    } else r = await resolveSong(s);
    if (token !== roundToken) return;
    G.used.add(s.k);
    if (r) {
      G.song = { t: s.t, a: s.a, y: s.y, url: r.url, art: r.art || '', mode };
      if (mode === 'lyrics') Object.assign(G.song, { lyr }, makeChoices(s));
      G.round++;
      G.phase = 'round';
      G.base = Object.fromEntries(G.players.map(p => [p.id, p.score]));
      return broadcast();
    }
  }
  G.phase = 'loadfail';
  broadcast();
}
function reveal() {
  if (role !== 'host' || G.phase !== 'round') return;
  G.phase = 'reveal';
  G.results = {};
  for (const p of G.players) {
    const g = G.guesses[p.id];
    if (!g) continue;
    if (G.song.mode === 'lyrics') {
      G.results[p.id] = g.choice >= 0
        ? { m: 'choice', c: g.choice === G.song.ci }
        : { m: 'lyrics', t: titleOk(g.title, G.song.t), a: artistOk(g.artist, G.song.a), y: 0 };
    } else G.results[p.id] = { m: 'music', t: titleOk(g.title, G.song.t), a: artistOk(g.artist, G.song.a), y: yearPts(g.year, G.song.y) };
  }
  rescore();
  broadcast();
}
function rescore() {
  for (const p of G.players) p.score = (G.base[p.id] || 0) + ptsOf(G.results[p.id]);
}
function toggleResult(pid, f) {
  if (role !== 'host' || G.phase !== 'reveal') return;
  const r = G.results[pid];
  if (!r) return;
  if (f === 'y') r.y = (r.y + 1) % 4; else r[f] = !r[f];
  rescore();
  broadcast();
}
function nextAfterReveal() {
  if (G.players.some(p => p.score >= G.settings.target)) { G.phase = 'end'; G.endMsg = ''; broadcast(); }
  else nextRound();
}
function backToLobby() {
  roundToken++;
  Object.assign(G, { phase: 'lobby', song: null, round: 0, guesses: {}, results: {}, endMsg: '' });
  G.players = G.players.filter(p => p.online);
  G.players.forEach(p => { p.score = 0; });
  broadcast();
}
function publicState() {
  const show = G.phase === 'reveal' || G.phase === 'end';
  return {
    code: G.code, net: G.net, phase: G.phase, endMsg: G.endMsg, settings: G.settings,
    players: G.players.map(({ id, name, score, online, host }) => ({ id, name, score, online, host })), round: G.round, poolSize: pool().length,
    song: G.song ? (show
      ? { t: G.song.t, a: G.song.a, y: G.song.y, art: G.song.art, url: G.song.url, mode: G.song.mode, lyr: G.song.lyr, choices: G.song.choices, ci: G.song.ci }
      : { url: G.song.mode === 'lyrics' ? '' : G.song.url, mode: G.song.mode, lyr: G.song.lyr, choices: G.song.choices }) : null,
    guessed: Object.keys(G.guesses),
    guesses: show ? G.guesses : null,
    results: show ? G.results : null
  };
}
function publish(ps) {
  if (mq && mq.connected) mq.publish(NS + G.code + '/state', JSON.stringify(ps), { qos: 1, retain: true });
}
function broadcast() {
  const ps = publicState();
  publish(ps);
  if (role === 'host') { publishRoom(); saveHost(); }
  applyState(ps);
}

/* =========================================================
   Verbindung (MQTT-Relay über sicheres WebSocket –
   funktioniert in jedem WLAN und mit mobilen Daten)
   ========================================================= */
function connectBroker(will) {
  if (!window.mqtt) return Promise.reject(new Error('mqtt fehlt'));
  const tryOne = url => new Promise((resolve, reject) => {
    const c = mqtt.connect(url, {
      clientId: 'ow_' + Math.random().toString(16).slice(2, 12),
      clean: true, keepalive: 20, connectTimeout: 7000, reconnectPeriod: 2000, will
    });
    const t = setTimeout(() => { c.end(true); reject(new Error('timeout')); }, 8000);
    c.once('connect', () => { clearTimeout(t); resolve(c); });
  });
  return BROKERS.reduce((p, url) => p.catch(() => tryOne(url)), Promise.reject(new Error('start')));
}
function cleanupNet() {
  clearInterval(hbTimer); clearInterval(pingTimer); clearTimeout(joinTimer); clearTimeout(lostTimer);
  if (mq) {
    const c = mq;
    mq = null;
    try {
      if (role === 'host' && G) {
        c.publish(NS + G.code + '/state', '', { qos: 1, retain: true });
        c.publish(NS + 'rooms/' + G.code, '', { qos: 1, retain: true });
      }
      if (role === 'client') c.publish(NS + view.code + '/host', JSON.stringify({ type: 'leave', id: me.id }), { qos: 1 });
    } catch (e) { /* */ }
    setTimeout(() => { try { c.end(); } catch (e) { /* */ } }, 300);
  }
}

/* =========================================================
   CLIENT
   ========================================================= */
async function clientJoin(code) {
  code = String(code || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  if (code.length !== 4) return toast('Der Code hat 4 Buchstaben');
  stopRoomWatch();
  cleanupNet();
  role = 'client'; S = null;
  view.code = code; view.screen = 'connecting'; view.error = '';
  render();
  const topic = NS + code;
  let c;
  try {
    c = await connectBroker({ topic: topic + '/host', payload: JSON.stringify({ type: 'leave', id: me.id }), qos: 1 });
  } catch (e) {
    return failJoin('Keine Verbindung zum Server – ist das Internet an?');
  }
  if (role !== 'client' || view.code !== code) { c.end(true); return; }
  mq = c;
  const hello = () => sendRaw({ type: 'join', name: me.name });
  c.on('message', (t, buf) => {
    if (!buf.length) {   // Raum wurde geschlossen
      if (S) { view.error = 'Der Host ist weg – warte, bis er zurückkommt…'; render(); }
      return;
    }
    let s;
    try { s = JSON.parse(buf.toString()); } catch (e) { return; }
    if (!S && !(s.players || []).some(p => p.id === me.id)) return;  // warten bis der Host uns aufgenommen hat
    clearTimeout(joinTimer);
    clearTimeout(lostTimer);
    lostTimer = setTimeout(() => { view.error = 'Keine Verbindung zum Host…'; render(); }, 15000);
    if (view.error) view.error = '';
    view.screen = 'game';
    saveLast(code, 'client');
    applyState(s);
  });
  c.on('connect', () => { c.subscribe(topic + '/state', { qos: 1 }); hello(); });
  c.on('offline', () => { if (S) { view.error = 'Verbindung unterbrochen – verbinde neu…'; render(); } });
  c.subscribe(topic + '/state', { qos: 1 }, hello);
  joinTimer = setTimeout(() => { if (!S) failJoin('Raum „' + code + '“ nicht gefunden – ist der Code richtig und der Host noch da?'); }, 10000);
  pingTimer = setInterval(() => sendRaw({ type: 'ping' }), 5000);
  keepAwake();
}
function sendRaw(msg) {
  if (!mq || !mq.connected) return false;
  mq.publish(NS + view.code + '/host', JSON.stringify(Object.assign({ id: me.id }, msg)), { qos: 1 });
  return true;
}
function failJoin(msg) {
  cleanupNet();
  role = null; S = null;
  view.screen = 'home'; view.error = msg;
  render();
}
function sendAction(msg) {
  if (role === 'host') hostHandle(me.id, msg);
  else if (!sendRaw(msg)) toast('Keine Verbindung zum Host');
}

/* =========================================================
   Gemeinsam
   ========================================================= */
function applyState(s) {
  S = s;
  if (s.round !== local.round) local = { round: s.round, editing: true, last: null, help: false };
  const url = s.song && s.song.url && (role === 'host' || s.settings.audio === 'all') ? s.song.url : '';
  setAudio(url);
  render();
}
function leave() {
  if (role === 'host') forgetSession();  // Host beendet bewusst → nichts zum Fortsetzen
  cleanupNet();
  role = null;
  setTimeout(() => { location.href = location.pathname; }, 400);
}
function share() {
  const url = location.origin + location.pathname + '?join=' + S.code;
  const text = 'Spiel mit bei Ohrwurm – Hits raten! Code: ' + S.code;
  if (navigator.share) navigator.share({ title: 'Ohrwurm', text, url }).catch(() => {});
  else if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toast('Link kopiert!'), () => toast(url));
  else toast(url);
}
function readName() {
  const el = $('name');
  const v = (el ? el.value : me.name).trim().slice(0, 20);
  if (!v) { toast('Bitte gib zuerst deinen Namen ein'); if (el) el.focus(); return ''; }
  me.name = v;
  localStorage.setItem('ow_name', v);
  return v;
}
function submitGuess(choice) {
  const lyr = !!(S.song && S.song.mode === 'lyrics');
  let g;
  if (choice != null) g = { title: '', artist: '', year: 0, choice };
  else {
    const title = $('g-title').value.trim(), artist = $('g-artist').value.trim();
    const year = lyr ? 0 : +$('g-year').value;
    if (!title && !artist && !confirm(lyr ? 'Ohne Titel abgeben? Dann gibt es keine Punkte.' : 'Ohne Titel abgeben? Dann gibt es nur Jahres-Punkte.')) return;
    g = { title, artist, year, choice: -1 };
  }
  local.last = g;
  local.editing = false;
  sendAction(Object.assign({ type: 'guess' }, g));
  render();
}
function stepYear(d) {
  const r = $('g-year');
  if (!r) return;
  r.value = Math.min(+r.max, Math.max(+r.min, +r.value + d));
  $('g-year-out').textContent = r.value;
}

/* =========================================================
   RENDER
   ========================================================= */
function render() {
  const mine = !!(S && S.guessed && S.guessed.includes(me.id));
  const key = [view.screen, role, S && S.phase, S && S.round, local.editing, !!local.last, mine, local.help].join('|');
  // Während der Runde nur den Status aktualisieren, damit Eingaben/Tastatur nicht verloren gehen
  if (view.screen === 'game' && S && S.phase === 'round' && app.dataset.key === key && $('status')) {
    $('status').innerHTML = roundStatusHTML();
    return updatePlayer();
  }
  app.dataset.key = key;
  let html;
  if (view.screen === 'home') html = homeHTML();
  else if (view.screen === 'connecting' || !S) html = connectingHTML();
  else html = ({ lobby: lobbyHTML, loading: loadingHTML, loadfail: loadfailHTML, round: roundHTML, reveal: revealHTML, end: endHTML }[S.phase] || connectingHTML)();
  app.innerHTML = html;
  updatePlayer();
  if (view.screen === 'home') { startRoomWatch(); updateRooms(); } else stopRoomWatch();
}

function topbar(sub) {
  return `<div class="top">
    <div class="brand"><span class="logo-sm">🎧</span><b>Ohr<span>wurm</span></b></div>
    <div class="sub">${esc(sub)}</div>
    <button class="x" data-act="leave" aria-label="Spiel verlassen">✕</button>
  </div>
  ${role === 'host' && S && S.net !== 'ok' && S.phase !== 'lobby' ? `<div class="alert"><span>⏳ Verbindung zum Server unterbrochen – verbinde neu…</span></div>` : ''}
  ${view.error && role === 'client' ? `<div class="alert"><span>${esc(view.error)}</span><button class="btn small" data-act="reconnect">Neu verbinden</button></div>` : ''}`;
}

const isStandalone = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches;
function installHTML() {
  if (isStandalone()) return '';
  return `<button class="btn install wide" data-act="install">📲 Als App aufs Handy</button>`;
}
function installApp() {
  if (installEvt) {
    installEvt.prompt();
    installEvt.userChoice.finally(() => { installEvt = null; render(); });
    return;
  }
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const android = /android/i.test(ua);
  const iosSafari = ios && !/crios|fxios|edgios|opios/i.test(ua);
  let steps;
  if (ios && !iosSafari) steps = [
    'Öffne diese Seite in <b>Safari</b> (nur dort geht das am iPhone).',
    'Tippe unten auf <b>Teilen</b> <span class="ico">□↑</span>.',
    'Wähle <b>„Zum Home-Bildschirm“</b> → <b>Hinzufügen</b>.'];
  else if (ios) steps = [
    'Tippe unten in Safari auf <b>Teilen</b> <span class="ico">□↑</span>.',
    'Scroll runter und wähle <b>„Zum Home-Bildschirm“</b>.',
    'Tippe oben rechts auf <b>Hinzufügen</b> – fertig! 🎉'];
  else if (android) steps = [
    'Tippe oben rechts in Chrome auf das Menü <span class="ico">⋮</span>.',
    'Wähle <b>„App installieren“</b> oder <b>„Zum Startbildschirm hinzufügen“</b>.',
    'Bestätigen – das Ohrwurm-Icon ist jetzt am Startbildschirm! 🎉'];
  else steps = [
    'Öffne diese Seite am <b>Handy</b>.',
    'iPhone: Safari → <b>Teilen</b> → <b>„Zum Home-Bildschirm“</b>.',
    'Android: Chrome → Menü <b>⋮</b> → <b>„App installieren“</b>.'];
  const m = $('modal');
  m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="App installieren">
    <div class="logo">🎧</div>
    <h2>Ohrwurm als App</h2>
    <ol>${steps.map(s => `<li>${s}</li>`).join('')}</ol>
    ${!android && !ios ? `<div class="muted small">Link fürs Handy: <b>${esc(location.href.split('?')[0])}</b></div>` : ''}
    <button class="btn primary" data-close>Alles klar</button>
  </div>`;
  m.classList.add('show');
}

function rejoinHTML() {
  const l = lastSession();
  if (!l) return '';
  const g = l.game;
  const info = g ? (g.phase === 'lobby' ? 'Lobby' : 'Runde ' + g.round) + ' · ' + g.players.length + ' Spieler' : '';
  return `<div class="card rejoin">
    <div>
      <div class="lbl">${l.role === 'host' ? 'Dein Spiel läuft noch' : 'Rausgeflogen?'}</div>
      <b>Raum ${esc(l.code)}</b>${info ? ` <span class="muted">· ${esc(info)}</span>` : ''}
    </div>
    <div class="row">
      <button class="btn primary" data-act="rejoin">${l.role === 'host' ? '▶ Fortsetzen' : '↩ Zurück ins Spiel'}</button>
      <button class="btn ghost small" data-act="forget" aria-label="Verwerfen">✕</button>
    </div>
  </div>`;
}

/* ---------- Liste offener Räume (live vom Server) ---------- */
let rw = null, rwState = 'idle';
const rooms = {};
async function startRoomWatch() {
  if (rwState !== 'idle') return;
  rwState = 'connecting';
  let c;
  try { c = await connectBroker(); } catch (e) { rwState = 'idle'; return updateRooms('Server gerade nicht erreichbar.'); }
  if (rwState !== 'connecting' || view.screen !== 'home') { c.end(true); rwState = 'idle'; return; }
  rw = c; rwState = 'on';
  c.on('message', (t, buf) => {
    const code = t.split('/').pop();
    if (!buf.length) delete rooms[code];
    else try { rooms[code] = JSON.parse(buf.toString()); } catch (e) { /* */ }
    updateRooms();
  });
  c.on('connect', () => c.subscribe(NS + 'rooms/+', { qos: 0 }));
  c.subscribe(NS + 'rooms/+', { qos: 0 });
  setTimeout(() => updateRooms(), 1500);
}
function stopRoomWatch() {
  if (rw) try { rw.end(true); } catch (e) { /* */ }
  rw = null; rwState = 'idle';
}
function updateRooms(err) {
  const el = $('rooms');
  if (!el) return;
  if (err) { el.innerHTML = `<div class="muted">${esc(err)}</div>`; return; }
  const list = Object.values(rooms)
    .filter(r => r && r.code && Math.abs(Date.now() - (r.ts || 0)) < 50000)
    .sort((a, b) => b.ts - a.ts);
  if (!list.length) {
    el.innerHTML = `<div class="muted">${rwState === 'on' ? 'Gerade kein offener Raum. Hoste einfach selbst einen!' : 'Suche Räume…'}</div>`;
    return;
  }
  el.innerHTML = list.map(r => `<button class="room" data-act="pick" data-code="${esc(r.code)}">
      <span class="room-code">${esc(r.code)}</span>
      <span class="room-info"><b>${esc(r.host || 'Host')}</b><span class="muted">${r.phase === 'lobby' ? 'wartet in der Lobby' : r.phase === 'end' ? 'Spielende' : 'spielt gerade · Runde ' + (r.round || 1)} · ${r.n} Spieler</span></span>
      <span class="room-go">Beitreten ›</span>
    </button>`).join('');
}
setInterval(() => { if (view.screen === 'home') updateRooms(); }, 10000);

function homeHTML() {
  return `
  <a class="hall-back" href="../">‹ Spielhalle</a>
  <div class="hero">
    <div class="logo">🎧</div>
    <h1>Ohr<span>wurm</span></h1>
    <p class="tag">Das Hit-Ratespiel für eure Runde 🇦🇹</p>
  </div>
  ${view.error ? `<div class="alert"><span>${esc(view.error)}</span></div>` : ''}
  ${rejoinHTML()}
  <div class="card">
    <label class="lbl" for="name">Dein Name</label>
    <input id="name" maxlength="20" placeholder="z.B. Lisa" value="${esc(me.name)}" autocomplete="nickname">
  </div>
  <div class="card">
    <button class="btn primary" data-act="host">🎤 Spiel hosten</button>
    <div class="or">oder beitreten</div>
    <div class="row">
      <input id="code" class="code-in" maxlength="4" placeholder="CODE" value="${esc(view.code)}" autocapitalize="characters" autocomplete="off" spellcheck="false">
      <button class="btn" data-act="join">Beitreten</button>
    </div>
  </div>
  <div class="card">
    <h3>Offene Räume <span class="live">● live</span></h3>
    <div id="rooms"><div class="muted">Suche Räume…</div></div>
  </div>
  ${installHTML()}
  <details class="card rules">
    <summary>So funktioniert's</summary>
    <ul>
      <li>Einer <b>hostet</b> und legt Zeitraum &amp; Punkteziel fest, alle anderen <b>treten mit dem Code bei</b>.</li>
      <li>Der Host drückt <b>Play</b> – am besten Handy an eine Box hängen.</li>
      <li>Jeder tippt <b>Songtitel</b>, <b>Interpret</b> und <b>Jahr</b>.</li>
      <li>🎵 <b>Song hören:</b> Titel <b>+${P_TITLE}</b> · Interpret <b>+${P_ARTIST}</b> · Jahr genau <b>+3</b> · ±1 Jahr <b>+2</b> · ±2–3 Jahre <b>+1</b></li>
      <li>📝 <b>Lyrics raten:</b> Ein Stück Songtext erscheint. Titel selbst getippt <b>+${P_LYR}</b> · Interpret <b>+${P_ARTIST}</b>. Keine Ahnung? Auswahl mit 4 Antworten – richtig <b>+${P_CHOICE}</b></li>
      <li>Wer zuerst das Punkteziel erreicht, gewinnt! 🏆</li>
    </ul>
  </details>
  <p class="foot">${LIB.length} echte Hits von ${MIN_Y} bis ${MAX_Y} · Tippfehler werden verziehen</p>`;
}

function connectingHTML() {
  return `${topbar('Verbinde…')}
  <div class="card center"><div class="spin"></div><p>Verbinde mit Raum <b>${esc(view.code)}</b>…</p></div>`;
}

function yearOpts(sel) {
  let o = '';
  for (let y = MIN_Y; y <= MAX_Y; y++) o += `<option value="${y}" ${y === sel ? 'selected' : ''}>${y}</option>`;
  return o;
}
const chip = (k, v, on, label) => `<button class="chip ${on ? 'on' : ''}" data-act="set" data-k="${k}" data-v="${v}">${label}</button>`;

function lobbyHTML() {
  const host = role === 'host', st = S.settings;
  const net = { connecting: '⏳ Verbinde mit Server…', error: '⚠️ Server nicht erreichbar – andere können gerade nicht beitreten.', offline: '⚠️ Offline – nur alleine spielbar.' }[S.net] || '';
  const mode = st.mode === 'lyrics' ? 'lyrics' : 'music';
  const settings = host ? `
    <div class="lbl">Spielmodus</div>
    <div class="seg">${chip('mode', 'music', mode === 'music', '🎵 Song hören')}${chip('mode', 'lyrics', mode === 'lyrics', '📝 Lyrics raten')}</div>
    <div class="muted small">${mode === 'lyrics' ? 'Ein Stück Songtext wird gezeigt – wer keine Ahnung hat, kann sich 4 Antworten anzeigen lassen.' : 'Song anhören und Titel, Interpret &amp; Jahr tippen.'}</div>
    <div class="lbl">Zeitraum</div>
    <div class="row">
      <select data-set="from" aria-label="Von Jahr">${yearOpts(st.from)}</select>
      <span class="dash">bis</span>
      <select data-set="to" aria-label="Bis Jahr">${yearOpts(st.to)}</select>
    </div>
    <div class="chips mt">${PRESETS.map(([n, f, t]) => `<button class="chip ${st.from === f && st.to === t ? 'on' : ''}" data-act="preset" data-f="${f}" data-t="${t}">${n}</button>`).join('')}</div>
    <div class="lbl">Punkte zum Sieg</div>
    <div class="chips">${TARGETS.map(v => chip('target', v, st.target === v, v)).join('')}</div>
    <div class="lbl">${mode === 'lyrics' ? 'Musik bei der Auflösung auf' : 'Musik abspielen auf'}</div>
    <div class="seg">${chip('audio', 'host', st.audio === 'host', '🔊 Nur Host-Handy')}${chip('audio', 'all', st.audio === 'all', '📱 Allen Handys')}</div>
    <label class="check"><input type="checkbox" data-set="austro" ${st.austro ? 'checked' : ''}> Nur Austro-Hits 🇦🇹</label>
    <div class="muted small">🎵 ${S.poolSize} Hits im Topf</div>`
    : `
    <div class="kv"><span>Spielmodus</span><b>${mode === 'lyrics' ? '📝 Lyrics raten' : '🎵 Song hören'}</b></div>
    <div class="kv"><span>Zeitraum</span><b>${st.from} – ${st.to}</b></div>
    <div class="kv"><span>Punkte zum Sieg</span><b>${st.target}</b></div>
    <div class="kv"><span>Musik</span><b>${st.audio === 'all' ? 'auf allen Handys' : 'nur beim Host'}</b></div>
    ${st.austro ? '<div class="kv"><span>Songs</span><b>nur Austro-Hits 🇦🇹</b></div>' : ''}
    <div class="muted small">🎵 ${S.poolSize} Hits im Topf</div>`;
  return `${topbar('Lobby')}
  <div class="card center">
    <div class="lbl">Raumcode</div>
    <div class="bigcode">${esc(S.code)}</div>
    ${host ? `<button class="btn small" data-act="share">🔗 Freunde einladen</button>` : ''}
    ${host && net ? `<div class="muted small">${net}</div>` : ''}
  </div>
  <div class="card">
    <h3>Spieler <span class="badge">${S.players.length}</span></h3>
    <div class="players">${S.players.map(p => `<span class="pl ${p.online ? '' : 'off'}">${p.host ? '👑 ' : ''}${esc(p.name)}${p.id === me.id ? ' (du)' : ''}</span>`).join('')}</div>
  </div>
  <div class="card"><h3>Einstellungen</h3>${settings}</div>
  ${host ? `<button class="btn primary big" data-act="start" ${S.poolSize ? '' : 'disabled'}>▶ Los geht's</button>`
    : `<div class="wait"><div class="spin sm"></div>Warte bis der Host startet…</div>`}`;
}

function loadingHTML() {
  return `${topbar(S.round ? 'Runde ' + (S.round + 1) : 'Start')}
  <div class="card center"><div class="spin"></div><p>Nächster Hit wird ausgesucht…</p></div>
  ${scoresHTML()}`;
}
function loadfailHTML() {
  return `${topbar('Hoppla')}
  <div class="card center">
    <p>😕 Es konnte kein Song geladen werden.<br><span class="muted">Ist das Internet am Host-Handy an?</span></p>
    ${role === 'host' ? `<button class="btn primary" data-act="retry">Nochmal versuchen</button>` : '<p class="muted">Warte auf den Host…</p>'}
  </div>`;
}

function playerHTML() {
  return `<div class="pl-wrap">
    <button class="play" data-act="play" aria-label="Abspielen / Pause">${ICON_PLAY}</button>
    <div class="pl-info">
      <div class="eq"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
      <div class="prog"><i></i></div>
      <div class="time">0:00 / 0:30</div>
    </div>
    <button class="replay" data-act="replay" aria-label="Von vorne">⟲</button>
  </div>`;
}

function lyricsRoundHTML() {
  const st = S.settings, song = S.song;
  const last = local.last;
  const submitted = S.guessed.includes(me.id) || !!last;
  const showForm = !submitted || local.editing;
  const quote = `<div class="card lyr">
    <div class="lbl">📝 Aus welchem Song ist das?</div>
    <blockquote>${(song.lyr || []).map(esc).join('<br>')}</blockquote>
  </div>`;
  const free = `
  <div class="card">
    <label class="lbl" for="g-title">Songtitel <span class="muted">(+${P_LYR})</span></label>
    <input id="g-title" placeholder="Wie heißt der Song?" value="${esc(last && last.choice < 0 ? last.title : '')}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="next">
    <label class="lbl" for="g-artist">Interpret <span class="muted">(+${P_ARTIST})</span></label>
    <input id="g-artist" placeholder="Wer singt?" value="${esc(last && last.choice < 0 ? last.artist : '')}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done">
    <button class="btn primary big" data-act="guess">✓ Tipp abgeben</button>
    <button class="btn ghost wide help" data-act="help">🤷 Keine Ahnung? Auswahl zeigen <span class="muted">(nur +${P_CHOICE})</span></button>
  </div>`;
  const choices = `
  <div class="card">
    <div class="lbl">Wähl eine Antwort <span class="muted">(richtig = +${P_CHOICE})</span></div>
    <div class="choices">${(song.choices || []).map((c, i) => `<button class="choice ${last && last.choice === i ? 'on' : ''}" data-act="choose" data-i="${i}"><span class="ch-l">${'ABCD'[i]}</span>${esc(c)}</button>`).join('')}</div>
    <button class="btn ghost small mt" data-act="nohelp">← Doch selber tippen (+${P_LYR})</button>
  </div>`;
  const mine = last ? (last.choice >= 0 ? (song.choices || [])[last.choice] || '' : (last.title || '—') + ' · ' + (last.artist || '—')) : '';
  const done = `
  <div class="card done">
    <div class="check-big">✓</div>
    <b>Tipp abgegeben!</b>
    ${last ? `<div class="muted">„${esc(mine)}“${last.choice >= 0 ? ' (Auswahl)' : ''}</div>` : ''}
    <button class="btn small ghost" data-act="edit">✎ Ändern</button>
  </div>`;
  return `${topbar('📝 Runde ' + S.round + ' · Ziel ' + st.target)}
  ${quote}
  ${showForm ? (local.help ? choices : free) : done}
  <div id="status">${roundStatusHTML()}</div>`;
}

function roundHTML() {
  if (S.song && S.song.mode === 'lyrics') return lyricsRoundHTML();
  const st = S.settings, canPlay = role === 'host' || st.audio === 'all';
  const mid = Math.round((st.from + st.to) / 2);
  const last = local.last;
  const submitted = S.guessed.includes(me.id) || !!last;
  const showForm = !submitted || local.editing;
  const yr = last ? last.year : mid;
  const form = `
  <div class="card">
    <label class="lbl" for="g-title">Songtitel <span class="muted">(+${P_TITLE})</span></label>
    <input id="g-title" placeholder="Wie heißt der Song?" value="${esc(last ? last.title : '')}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="next">
    <label class="lbl" for="g-artist">Interpret <span class="muted">(+${P_ARTIST})</span></label>
    <input id="g-artist" placeholder="Wer singt?" value="${esc(last ? last.artist : '')}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done">
    <label class="lbl" for="g-year">Jahr <span class="muted">(genau +3 · ±1 +2 · ±3 +1)</span></label>
    <div class="year">
      <button class="yb" data-act="ystep" data-d="-1" aria-label="Ein Jahr früher">−</button>
      <output id="g-year-out">${yr}</output>
      <button class="yb" data-act="ystep" data-d="1" aria-label="Ein Jahr später">+</button>
    </div>
    <input type="range" id="g-year" min="${st.from}" max="${st.to}" value="${yr}">
    <div class="range-l"><span>${st.from}</span><span>${st.to}</span></div>
    <button class="btn primary big" data-act="guess">✓ Tipp abgeben</button>
  </div>`;
  const done = `
  <div class="card done">
    <div class="check-big">✓</div>
    <b>Tipp abgegeben!</b>
    ${last ? `<div class="muted">„${esc(last.title || '—')}“ · ${esc(last.artist || '—')} · ${last.year}</div>` : ''}
    <button class="btn small ghost" data-act="edit">✎ Ändern</button>
  </div>`;
  return `${topbar('Runde ' + S.round + ' · Ziel ' + st.target)}
  <div class="card">
    ${canPlay ? playerHTML() : `<div class="remote"><div class="eq on"><i></i><i></i><i></i><i></i><i></i></div>Die Musik läuft am Handy vom Host</div>`}
  </div>
  ${showForm ? form : done}
  <div id="status">${roundStatusHTML()}</div>`;
}

function roundStatusHTML() {
  const on = S.players.filter(p => p.online);
  const n = on.filter(p => S.guessed.includes(p.id)).length;
  return `<div class="card">
    <h3>Tipps <span class="badge">${n}/${on.length}</span></h3>
    <div class="players">${on.map(p => {
      const ok = S.guessed.includes(p.id);
      return `<span class="pl ${ok ? 'ok' : ''}">${ok ? '✓' : '…'} ${esc(p.name)}</span>`;
    }).join('')}</div>
  </div>
  ${role === 'host' ? `<div class="row gap"><button class="btn" data-act="reveal">👀 Auflösen</button><button class="btn ghost" data-act="skip">⏭ Überspringen</button></div>` : ''}
  ${scoresHTML()}`;
}

function tag(pid, f, on, label) {
  const cls = `tg ${on ? 'y' : 'n'}`;
  return role === 'host'
    ? `<button class="${cls}" data-act="toggle" data-pid="${esc(pid)}" data-f="${f}">${label}</button>`
    : `<span class="${cls}">${label}</span>`;
}
function diffTxt(g, y) {
  const d = g - y;
  return d === 0 ? 'genau!' : (d > 0 ? '+' : '') + d;
}

function resultRow(p, g, r, s) {
  if (r.m === 'choice') return `<div class="res-g">🤷 Auswahl: „${esc((s.choices || [])[g.choice] || '—')}“</div>
      <div class="tags">${tag(p.id, 'c', r.c, 'Auswahl ' + (r.c ? '+' + P_CHOICE : '✗'))}</div>`;
  if (r.m === 'lyrics') return `<div class="res-g">„${esc(g.title || '—')}“ · ${esc(g.artist || '—')}</div>
      <div class="tags">
        ${tag(p.id, 't', r.t, 'Titel ' + (r.t ? '+' + P_LYR : '✗'))}
        ${tag(p.id, 'a', r.a, 'Interpret ' + (r.a ? '+' + P_ARTIST : '✗'))}
      </div>`;
  return `<div class="res-g">„${esc(g.title || '—')}“ · ${esc(g.artist || '—')} · ${g.year}</div>
      <div class="tags">
        ${tag(p.id, 't', r.t, 'Titel ' + (r.t ? '+' + P_TITLE : '✗'))}
        ${tag(p.id, 'a', r.a, 'Interpret ' + (r.a ? '+' + P_ARTIST : '✗'))}
        ${tag(p.id, 'y', r.y > 0, 'Jahr ' + diffTxt(g.year, s.y) + (r.y ? ' · +' + r.y : ''))}
      </div>`;
}

function revealHTML() {
  const s = S.song, host = role === 'host', canPlay = host || S.settings.audio === 'all';
  const rows = S.players
    .filter(p => S.guesses[p.id] || p.online)
    .map(p => ({ p, g: S.guesses[p.id], r: S.results[p.id] }))
    .sort((a, b) => ptsOf(b.r) - ptsOf(a.r));
  const someoneWon = S.players.some(p => p.score >= S.settings.target);
  return `${topbar('Runde ' + S.round + ' · Auflösung')}
  <div class="card reveal">
    ${s.art ? `<img class="cover" src="${esc(s.art)}" alt="Cover">` : `<div class="cover ph">♪</div>`}
    <div class="ryear">${s.y}</div>
    <div class="rtitle">${esc(s.t)}</div>
    <div class="rartist">${esc(s.a)}</div>
    ${s.mode === 'lyrics' && s.lyr ? `<blockquote class="rq">${s.lyr.map(esc).join('<br>')}</blockquote>` : ''}
    ${canPlay && s.url ? `<div class="mini">${playerHTML()}</div>` : ''}
  </div>
  <div class="card">
    <h3>Tipps</h3>
    ${rows.map(({ p, g, r }) => `<div class="res">
      <div class="res-h"><b>${esc(p.name)}${p.id === me.id ? ' (du)' : ''}</b><span class="plus ${ptsOf(r) ? '' : 'zero'}">+${ptsOf(r)}</span></div>
      ${g && r ? resultRow(p, g, r, s) : `<div class="muted small">kein Tipp</div>`}
    </div>`).join('') || '<div class="muted">Keine Tipps abgegeben.</div>'}
    ${host ? `<div class="muted small">Als Host kannst du auf die Felder tippen, um Punkte zu korrigieren.</div>` : ''}
  </div>
  ${scoresHTML()}
  ${host ? `<button class="btn primary big" data-act="next">${someoneWon ? '🏆 Zum Ergebnis' : '▶ Nächster Song'}</button>`
    : `<div class="wait"><div class="spin sm"></div>Gleich geht's weiter…</div>`}`;
}

function scoresHTML() {
  const t = S.settings.target;
  const list = [...S.players].sort((a, b) => b.score - a.score);
  return `<div class="card">
    <h3>Punktestand <span class="muted small0">Ziel ${t}</span></h3>
    ${list.map((p, i) => `<div class="sc ${p.id === me.id ? 'me' : ''}">
      <span class="sc-n">${i + 1}. ${esc(p.name)}${p.online ? '' : ' 💤'}</span>
      <span class="sc-bar"><i style="width:${Math.min(100, p.score / t * 100)}%"></i></span>
      <b>${p.score}</b>
    </div>`).join('')}
  </div>`;
}

function endHTML() {
  const list = [...S.players].sort((a, b) => b.score - a.score);
  const top = list.length ? list[0].score : 0;
  const winners = list.filter(p => p.score === top);
  return `${topbar('Spielende')}
  <div class="card center win">
    <div class="trophy">🏆</div>
    ${S.endMsg ? `<div class="muted">${esc(S.endMsg)}</div>` : ''}
    <div class="wname">${winners.map(p => esc(p.name)).join(' & ')}</div>
    <div class="muted">${winners.length > 1 ? 'teilen sich den Sieg' : 'gewinnt'} mit ${top} Punkten!</div>
  </div>
  ${scoresHTML()}
  ${role === 'host' ? `<button class="btn primary big" data-act="lobby">🔁 Nochmal spielen</button>`
    : `<div class="wait">Der Host kann eine neue Runde starten.</div>`}`;
}

/* =========================================================
   Events
   ========================================================= */
app.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const d = el.dataset;
  switch (d.act) {
    case 'host': if (readName()) hostCreate(); break;
    case 'join': if (readName()) clientJoin($('code').value); break;
    case 'install': installApp(); break;
    case 'leave':
      if (confirm(role === 'host' ? 'Spiel beenden? Alle Mitspieler fliegen raus.' : 'Spiel verlassen? Mit „Zurück ins Spiel“ kommst du wieder rein.')) leave();
      break;
    case 'rejoin': {
      const l = lastSession();
      if (!l) { render(); break; }
      if (!(($('name') || {}).value || '').trim() && l.name) $('name').value = l.name;
      if (!readName()) break;
      if (l.role === 'host') hostCreate(l.game); else clientJoin(l.code);
      break;
    }
    case 'forget': forgetSession(); render(); break;
    case 'pick': if (readName()) clientJoin(d.code); break;
    case 'share': share(); break;
    case 'preset': setRange(+d.f, +d.t); break;
    case 'set': setSetting(d.k, d.k === 'target' ? +d.v : d.v); break;
    case 'start': startGame(); break;
    case 'play': togglePlay(); break;
    case 'replay': audio.currentTime = 0; if (audio.paused) togglePlay(); break;
    case 'ystep': stepYear(+d.d); break;
    case 'guess': submitGuess(); break;
    case 'help': local.help = true; render(); break;
    case 'nohelp': local.help = false; render(); break;
    case 'choose': submitGuess(+d.i); break;
    case 'edit': local.editing = true; render(); break;
    case 'reveal': reveal(); break;
    case 'skip': if (confirm('Diesen Song überspringen?')) nextRound(); break;
    case 'toggle': toggleResult(d.pid, d.f); break;
    case 'next': nextAfterReveal(); break;
    case 'retry': nextRound(); break;
    case 'lobby': backToLobby(); break;
    case 'reconnect': clientJoin(view.code); break;
  }
});
app.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'g-year') $('g-year-out').textContent = t.value;
  else if (t.id === 'name') me.name = t.value;
  else if (t.id === 'code') { t.value = t.value.toUpperCase().replace(/[^A-Z]/g, ''); view.code = t.value; }
});
app.addEventListener('change', e => {
  const k = e.target.dataset.set;
  if (k) setSetting(k, e.target.type === 'checkbox' ? e.target.checked : +e.target.value);
});
app.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  const id = e.target.id;
  if (id === 'code') { if (readName()) clientJoin(e.target.value); }
  else if (id === 'name' && view.code.length === 4) { if (readName()) clientJoin(view.code); }
  else if (id === 'g-title') { e.preventDefault(); $('g-artist').focus(); }
  else if (id === 'g-artist') e.target.blur();
});
$('modal').addEventListener('click', e => {
  if (e.target.id === 'modal' || e.target.closest('[data-close]')) $('modal').classList.remove('show');
});
window.addEventListener('appinstalled', () => { installEvt = null; toast('Installiert! 🎉'); render(); });
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installEvt = e;
  if (view.screen === 'home') render();
});
window.addEventListener('pagehide', e => { if (!e.persisted && role) cleanupNet(); });
window.addEventListener('beforeunload', e => {
  if (role && S && S.phase !== 'lobby') { e.preventDefault(); e.returnValue = ''; }
});

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
render();
