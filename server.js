'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const GAMES = Object.create(null);
for (const g of ['inselreich', 'feldzug', 'ohrwurm', 'schach', 'farbwirbel', 'tiefstapler', 'agentenzoff', 'vier', 'ludo', 'murmel']) { const G = require('./games/' + g); GAMES[G.id] = G; }
const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const DATA = path.join(__dirname, 'data');
const IDEAS_FILE = path.join(DATA, 'vorschlaege.json');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
// Spiele, die als eigene Seite laufen (eigene Lobby, eigenes Netzwerk)
const LINKED_GAMES = [];

// ---------- Version & Update-Hinweise ----------
// Render setzt RENDER_GIT_COMMIT; lokal reicht die Startzeit
const VERSION = (process.env.RENDER_GIT_COMMIT || 'local-' + Date.now()).slice(0, 12);
let updatePendingUntil = 0; // solange gesetzt, sehen alle „Update steht bereit“
let shuttingDown = false;
const updatePending = () => Date.now() < updatePendingUntil;
// Zählt alle Lobbys, in denen gerade jemand ist (laufende Runde ODER wartende Lobby) –
// das Veröffentlichen wartet darauf, damit keine Lobby verloren geht
function activeGames() {
  let n = 0;
  for (const r of rooms.values()) if (r.members.some(pid => { const u = byPid.get(pid); return u && isOnline(u); })) n++;
  return n;
}
function onlineCount() { let n = 0; for (const u of users.values()) if (isOnline(u)) n++; return n; }
function broadcastAll(o) { for (const u of users.values()) if (isOnline(u)) send(u.ws, o); }

// ---------- Statische Dateien ----------
const server = http.createServer((req, res) => {
  const [rawPath, query] = req.url.split('?');
  // Status für das Veröffentlichen: wie viele Runden laufen gerade?
  // ?pending=1 zeigt allen für 90 s den Hinweis, dass ein Update wartet.
  if (rawPath === '/status') {
    if (/(^|&)pending=1(&|$)/.test(query || '')) {
      const was = updatePending();
      updatePendingUntil = Date.now() + 90e3;
      if (!was) broadcastAll({ t: 'notice', pending: true });
    }
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({ version: VERSION, activeGames: activeGames(), online: onlineCount() }));
  }
  // Spielideen zum Sichern (holt der Veröffentlichen-Ablauf kurz vor jedem Update)
  if (rawPath === '/ideen.json') {
    // Solange die alte Sicherung nicht geladen ist, nichts rausgeben – sonst würde sie mit einer leeren Liste überschrieben
    if (!ideasReady) { res.writeHead(503); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(ideas));
  }
  let p;
  try { p = decodeURIComponent(rawPath); } catch { res.writeHead(400); return res.end(); }
  const f0 = path.normalize(path.join(PUB, p));
  if (!f0.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  // Ordner ohne Schrägstrich (z. B. /ohrwurm) -> weiterleiten, damit relative Pfade stimmen
  if (!p.endsWith('/') && fs.existsSync(f0) && fs.statSync(f0).isDirectory()) {
    res.writeHead(301, { Location: rawPath + '/' + (query ? '?' + query : '') });
    return res.end();
  }
  const f = p.endsWith('/') ? path.join(f0, 'index.html') : f0;
  fs.readFile(f, (e, d) => {
    if (e) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(d);
  });
});

// ---------- Vorschläge ----------
let ideas = [], ideasReady = true;
try { ideas = JSON.parse(fs.readFileSync(IDEAS_FILE, 'utf8')); } catch { ideas = []; ideasReady = false; restoreIdeas(); }
setTimeout(() => { if (ideasReady) dropDoneIdeas(); }, 0);
// Nach einem Neustart (Render löscht dann alles) die Sicherung aus dem GitHub-Zweig "daten" laden
async function restoreIdeas() {
  const repo = process.env.GITHUB_REPO || 'LeKurox2004/spielhalle';
  // 1. GitHub-API (immer aktuell, aber Limit pro IP), 2. raw.githubusercontent (kein Limit)
  const sources = [
    [`https://api.github.com/repos/${repo}/contents/vorschlaege.json?ref=daten`, { Accept: 'application/vnd.github.raw', 'User-Agent': 'spielhalle' }],
    [`https://raw.githubusercontent.com/${repo}/daten/vorschlaege.json`, { 'User-Agent': 'spielhalle', 'Cache-Control': 'no-cache' }],
  ];
  // so lange probieren, bis es klappt (vorher wird die Sicherung nie überschrieben)
  for (let attempt = 0; attempt < 120; attempt++) {
    for (const [url, headers] of sources) {
      try {
        const r = await fetch(url + (url.includes('raw.') ? '?t=' + Date.now() : ''), { headers, signal: AbortSignal.timeout(10000) });
        if (r.status === 404) { ideasReady = true; return; }
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const list = await r.json();
        if (!Array.isArray(list)) throw new Error('keine Liste');
        const have = new Set(ideas.map(i => i.id));
        const ok = list.filter(i => i && typeof i.id === 'string' && typeof i.text === 'string' && !have.has(i.id))
          .map(i => ({ id: i.id, pid: String(i.pid || ''), name: String(i.name || 'Anonym').slice(0, 16), text: i.text.slice(0, 300), ts: +i.ts || Date.now(), likes: Array.isArray(i.likes) ? i.likes.map(String) : [] }));
        ideas = [...ok, ...ideas].sort((a, b) => a.ts - b.ts);
        console.log(`${ok.length} Spielideen aus der Sicherung geladen (${url.includes('raw.') ? 'raw' : 'API'})`);
        ideasReady = true;
        if (ok.length) { saveIdeas(); broadcastIdeas(); }
        dropDoneIdeas();
        return;
      } catch (e) { console.error('Ideen-Sicherung nicht ladbar:', url.split('/')[2], e.message); }
    }
    await new Promise(r => setTimeout(r, attempt < 5 ? 5000 : 30000));
  }
}
// Vorschläge für Spiele, die es schon gibt, fliegen raus (auch unter anderem Namen, z. B. „Uno“ → Farbwirbel)
const normIdea = t => String(t || '').toLowerCase().replace(/(^|[^a-zäöüß])(spielmodus|spielmode|modus|mode|variante)(?![a-zäöüß])/g, '$1').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '');
function existingGame(text) {
  const n = normIdea(text);
  for (const G of Object.values(GAMES)) if ([G.name, ...(G.aliases || []), ...(G.done || [])].some(a => normIdea(a) === n)) return G;
  return null;
}
function dropDoneIdeas() {
  const before = ideas.length;
  ideas = ideas.filter(i => { const G = existingGame(i.text); if (G) console.log('Vorschlag entfernt, gibt es schon:', i.text, '→', G.name); return !G; });
  if (ideas.length !== before) { saveIdeas(); broadcastIdeas(); }
}
function saveIdeas() {
  fs.mkdir(DATA, { recursive: true }, () => fs.writeFile(IDEAS_FILE, JSON.stringify(ideas, null, 1), () => {}));
}

// ---------- Nutzer & Räume ----------
const users = new Map();  // token -> user
const byPid = new Map();  // pid -> user
const rooms = new Map();  // id -> room
const newId = n => crypto.randomBytes(n).toString('hex');
const cleanText = (s, max) => String(s || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);
const send = (ws, o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
const isOnline = u => !!(u && u.ws && u.ws.readyState === 1);
const isBot = pid => typeof pid === 'string' && pid.startsWith('bot-');
const isLocal = pid => typeof pid === 'string' && pid.startsWith('loc-');
// Spieler am selben Gerät sind da, solange ihr „Besitzer“ da ist
const present = (pid, room) => {
  if (isBot(pid)) return true;
  if (isLocal(pid)) { const l = (room.locals || []).find(x => x.id === pid); return !!l && present(l.owner, room); }
  const u = byPid.get(pid); return isOnline(u) && u.roomId === room.id;
};
// Welche Plätze im Spiel darf dieser Nutzer steuern? (eigener + seine Gerät-Mitspieler)
const controlled = (r, u) => r.game ? r.game.players.map((p, i) => p.pid === u.pid || (r.locals || []).some(l => l.id === p.pid && l.owner === u.pid) ? i : -1).filter(i => i >= 0) : [];
const err = (u, msg) => send(u.ws, { t: 'error', msg });

// ---------- Bots ----------
const BOT_LEVELS = ['easy', 'medium', 'hard', 'expert'];
const BOT_NAMES = ['Rudi', 'Berta', 'Charly', 'Paula', 'Bruno', 'Nina', 'Max', 'Tina', 'Otto', 'Greta', 'Kurt', 'Lotte', 'Fritz', 'Hilde', 'Egon', 'Frieda'];
const BOT_THINK = { easy: [1100, 1900], medium: [800, 1400], hard: [650, 1100], expert: [550, 950] };
const allSeats = r => [...r.members, ...(r.locals || []).map(l => l.id), ...r.bots.map(b => b.id)];

function teamCount(r) { return r.settings.teamSize ? Math.max(2, Math.ceil(allSeats(r).length / r.settings.teamSize)) : 2; }
function balancedTeam(r, extra = 0) {
  if (!r.settings.teamSize) return 0;
  const seats = allSeats(r);
  const n = Math.max(2, Math.ceil((seats.length + extra) / r.settings.teamSize));
  const cnt = new Array(n).fill(0);
  seats.forEach(pid => { const t = r.teams[pid]; if (t < n) cnt[t]++; });
  return cnt.indexOf(Math.min(...cnt));
}

function gameViewFor(r, u) {
  const g = r.game, ctrl = controlled(r, u);
  const own = g.players.findIndex(p => p.pid === u.pid);
  const idx = ctrl.includes(g.cur) ? g.cur : own >= 0 ? own : (ctrl.length ? ctrl[0] : -1);
  const v = g.view(idx, pid => present(pid, r));
  if (ctrl.length > 1) { v.hot = true; v.ctrl = ctrl; }
  return v;
}
function roomView(r, u) {
  const g = r.game;
  return {
    id: r.id, gameType: r.gameType, name: r.name, isHost: r.host === u.pid, settings: r.settings,
    // Vorschau der Zufallsinsel (gleicher Startwert = gleiche Karte im Spiel)
    preview: r.gameType === 'inselreich' && r.settings.map === 'zufall' && !r.game ? GAMES.inselreich.zufallShape(r.settings.seed, r.settings.mapSize, allSeats(r).length) : null,
    // Länderkarte: gefundener Name + Form (name null = Land nicht gefunden)
    land: r.gameType === 'inselreich' && r.settings.map === 'land' && !r.game ? (GAMES.inselreich.landShape(r.settings.country, r.settings.mapSize, allSeats(r).length) || { name: null, shape: [] }) : null,
    teamCount: teamCount(r),
    members: r.members.map(pid => {
      const m = byPid.get(pid);
      return { pid, name: m ? m.name : '?', team: r.teams[pid] || 0, online: present(pid, r), host: pid === r.host, me: pid === u.pid };
    }).concat((r.locals || []).map(l => ({ pid: l.id, name: l.name, team: r.teams[l.id] || 0, online: present(l.id, r), local: true, owner: (byPid.get(l.owner) || {}).name || '?', mine: l.owner === u.pid })))
      .concat(r.bots.map(b => ({ pid: b.id, name: b.name, team: r.teams[b.id] || 0, online: true, bot: true, level: b.level }))),
    chat: r.chat.filter(c => c.team == null || r.teams[u.pid] === c.team).slice(-60),
    game: g ? gameViewFor(r, u) : null,
  };
}
function syncRoom(r) {
  const g = r.game;
  for (const pid of r.members) {
    const u = byPid.get(pid);
    if (!present(pid, r)) continue;
    const fx = g ? g.fxFor(g.players.findIndex(p => p.pid === pid)) : [];
    send(u.ws, { t: 'room', room: roomView(r, u), fx, now: Date.now() });
  }
  if (g) g.fx = [];
}
// Schließen darf der Host – oder jedes Mitglied, wenn der Host nicht mehr da ist
function canClose(r, u) {
  if (!r.members.includes(u.pid)) return false;
  return r.host === u.pid || !present(r.host, r);
}
function closeRoom(r, by) {
  rooms.delete(r.id);
  for (const pid of r.members) {
    const x = byPid.get(pid);
    if (!x || x.roomId !== r.id) continue;
    x.roomId = null;
    send(x.ws, { t: 'room', room: null });
    if (x !== by) send(x.ws, { t: 'closed', name: r.name });
  }
  broadcastLobbies();
}
function lobbyList(u) {
  return [...rooms.values()].map(r => ({
    id: r.id, gameType: r.gameType, name: r.name,
    host: (byPid.get(r.host) || {}).name || '?',
    n: r.members.length + (r.locals || []).length + r.bots.length,
    online: r.members.filter(pid => present(pid, r)).length,
    status: r.game ? (r.game.phase === 'ended' ? 'ended' : 'game') : 'lobby',
    map: r.settings.map, mode: r.settings.mode,
    mine: r.members.includes(u.pid),
    canClose: canClose(r, u),
    seats: r.game ? r.game.players.map((p, i) => ({ i, name: p.name, color: p.color, online: present(p.pid, r) })) : null,
  }));
}
function broadcastLobbies() {
  for (const u of users.values()) if (isOnline(u)) send(u.ws, { t: 'lobbies', list: lobbyList(u) });
}
function broadcastIdeas() {
  for (const u of users.values()) if (isOnline(u)) send(u.ws, { t: 'ideas', list: ideas.slice(-100) });
}

function leave(u) {
  const r = rooms.get(u.roomId);
  u.roomId = null;
  send(u.ws, { t: 'room', room: null });
  if (!r) return;
  if (!r.game) {
    r.members = r.members.filter(p => p !== u.pid);
    delete r.teams[u.pid];
    (r.locals || []).filter(l => l.owner === u.pid).forEach(l => delete r.teams[l.id]);
    r.locals = (r.locals || []).filter(l => l.owner !== u.pid);
    if (!r.members.length) { rooms.delete(r.id); return; }
    if (r.host === u.pid) r.host = r.members[0];
    r.chat.push({ sys: true, m: `${u.name} hat die Lobby verlassen`, ts: Date.now() });
  }
  syncRoom(r);
}

function handle(u, m) {
  const room = rooms.get(u.roomId);
  switch (m.t) {
    case 'name': {
      const n = cleanText(m.name, 16);
      if (n) u.name = n;
      if (room) syncRoom(room);
      broadcastLobbies();
      break;
    }
    case 'idea': {
      const text = cleanText(m.text, 300);
      if (!text) return;
      const have = existingGame(text);
      if (have) return err(u, `${have.name} gibt es schon in der Spielhalle`);
      const last = ideas.filter(i => i.pid === u.pid).pop();
      if (last && Date.now() - last.ts < 5000) return err(u, 'Kurz warten');
      ideas.push({ id: newId(4), pid: u.pid, name: u.name || 'Anonym', text, ts: Date.now(), likes: [] });
      if (ideas.length > 300) ideas.splice(0, ideas.length - 300);
      saveIdeas(); broadcastIdeas();
      break;
    }
    case 'likeIdea': {
      const i = ideas.find(x => x.id === m.id);
      if (!i) return;
      i.likes = i.likes.includes(u.pid) ? i.likes.filter(x => x !== u.pid) : [...i.likes, u.pid];
      saveIdeas(); broadcastIdeas();
      break;
    }
    case 'deleteIdea': {
      const i = ideas.findIndex(x => x.id === m.id && x.pid === u.pid);
      if (i >= 0) { ideas.splice(i, 1); saveIdeas(); broadcastIdeas(); }
      break;
    }
    case 'create': {
      const G = GAMES[m.gameType];
      if (!G) return err(u, 'Unbekanntes Spiel');
      if (room) leave(u);
      const r = {
        id: newId(4), gameType: m.gameType, name: cleanText(m.name, 30) || (/[sßxz]$/i.test(u.name) ? `${u.name}' Runde` : `${u.name}s Runde`),
        host: u.pid, members: [u.pid], teams: { [u.pid]: 0 }, settings: G.defaultSettings(),
        game: null, chat: [], emptySince: null, bots: [], locals: [],
      };
      rooms.set(r.id, r);
      u.roomId = r.id;
      syncRoom(r); broadcastLobbies();
      break;
    }
    case 'join': {
      const r = rooms.get(m.id);
      if (!r) return err(u, 'Lobby gibt es nicht mehr');
      if (r.members.includes(u.pid)) {
        if (room && room !== r) leave(u);
        u.roomId = r.id;
        if (r.game) {
          const i = r.game.players.findIndex(p => p.pid === u.pid);
          if (i >= 0) r.game.addLog(i, 'ist wieder da');
        }
        syncRoom(r); broadcastLobbies();
        return;
      }
      if (r.game) {
        const g = r.game, pl = g.players[m.seat | 0];
        if (!pl || present(pl.pid, r)) return err(u, 'Der Platz ist besetzt');
        if (room) leave(u);
        const old = pl.pid;
        pl.pid = u.pid; pl.name = u.name;
        r.members = r.members.map(x => x === old ? u.pid : x);
        r.teams[u.pid] = r.teams[old]; delete r.teams[old];
        if (r.host === old) r.host = u.pid;
        const ou = byPid.get(old);
        if (ou && ou.roomId === r.id) ou.roomId = null;
        u.roomId = r.id;
        g.addLog(m.seat | 0, 'übernimmt den Platz');
        syncRoom(r); broadcastLobbies();
        return;
      }
      if (room) leave(u);
      r.teams[u.pid] = balancedTeam(r, 1);
      r.members.push(u.pid);
      u.roomId = r.id;
      r.chat.push({ sys: true, m: `${u.name} ist beigetreten`, ts: Date.now() });
      syncRoom(r); broadcastLobbies();
      break;
    }
    case 'closeRoom': {
      const r = rooms.get(m.id) || room;
      if (!r) return;
      if (!canClose(r, u)) return err(u, 'Nur der Host kann die Lobby schließen');
      closeRoom(r, u);
      break;
    }
    case 'leave':
      if (room) leave(u);
      broadcastLobbies();
      break;
    case 'settings': {
      if (!room || room.host !== u.pid || room.game) return;
      const G = GAMES[room.gameType];
      room.settings = G.sanitize(room.settings, m.settings && typeof m.settings === 'object' ? m.settings : {});
      const tc = teamCount(room);
      room.members.forEach(pid => { if ((room.teams[pid] || 0) >= tc) room.teams[pid] = balancedTeam(room); });
      syncRoom(room); broadcastLobbies();
      break;
    }
    case 'team': {
      if (!room || room.game) return;
      const t = m.team | 0;
      if (t < 0 || t >= teamCount(room)) return;
      room.teams[u.pid] = t;
      syncRoom(room);
      break;
    }
    case 'shuffleTeams': {
      if (!room || room.host !== u.pid || room.game) return;
      const tc = teamCount(room);
      const list = allSeats(room).sort(() => Math.random() - 0.5);
      list.forEach((pid, i) => { room.teams[pid] = i % tc; });
      syncRoom(room);
      break;
    }
    case 'addBot': {
      if (!room || room.host !== u.pid || room.game) return;
      const G = GAMES[room.gameType];
      if (!G.bot) return err(u, 'Für dieses Spiel gibt es keine Bots');
      // Spiele mit fester Bot-Stärke (z. B. Ludo) ignorieren die Auswahl
      const level = G.botLevel || (BOT_LEVELS.includes(m.level) ? m.level : 'medium');
      const humans = room.members.filter(pid => present(pid, room)).length;
      if (humans + (room.locals || []).length + room.bots.length >= (G.maxFor ? G.maxFor(room.settings) : G.maxPlayers)) return err(u, 'Alle Plätze sind belegt');
      if (room.bots.length >= 12) return err(u, 'Maximal 12 Bots');
      const used = new Set(room.bots.map(b => b.name));
      const free = BOT_NAMES.filter(n => !used.has('Bot ' + n));
      const name = 'Bot ' + (free.length ? free[Math.floor(Math.random() * free.length)] : room.bots.length + 1);
      const b = { id: 'bot-' + newId(4), name, level, waitUntil: 0 };
      room.teams[b.id] = balancedTeam(room, 1);
      room.bots.push(b);
      syncRoom(room); broadcastLobbies();
      break;
    }
    case 'addLocal': {
      if (!room || room.game || !room.members.includes(u.pid)) return;
      const G = GAMES[room.gameType];
      if (!G.local) return err(u, 'Geht bei diesem Spiel nicht');
      room.locals = room.locals || [];
      const humans = room.members.filter(pid => present(pid, room)).length;
      if (humans + room.locals.length + room.bots.length >= (G.maxFor ? G.maxFor(room.settings) : G.maxPlayers)) return err(u, 'Alle Plätze sind belegt');
      if (room.locals.filter(l => l.owner === u.pid).length >= 7) return err(u, 'Das reicht für ein Gerät');
      const name = cleanText(m.name, 16) || ('Gast ' + (room.locals.length + 2));
      const l = { id: 'loc-' + newId(4), name, owner: u.pid };
      room.teams[l.id] = balancedTeam(room, 1);
      room.locals.push(l);
      syncRoom(room); broadcastLobbies();
      break;
    }
    case 'removeLocal': {
      if (!room || room.game) return;
      const l = (room.locals || []).find(x => x.id === m.id);
      if (!l || (l.owner !== u.pid && room.host !== u.pid)) return;
      room.locals = room.locals.filter(x => x !== l); delete room.teams[l.id];
      syncRoom(room); broadcastLobbies();
      break;
    }
    case 'removeBot': {
      if (!room || room.host !== u.pid || room.game) return;
      room.bots = room.bots.filter(b => b.id !== m.id);
      delete room.teams[m.id];
      syncRoom(room); broadcastLobbies();
      break;
    }
    case 'start': {
      if (!room || room.host !== u.pid || room.game) return;
      const here = room.members.filter(pid => present(pid, room));
      const G = GAMES[room.gameType];
      const minP = G.minFor ? G.minFor(room.settings) : G.minPlayers;
      const locs = (room.locals || []).filter(l => here.includes(l.owner));
      if (here.length + locs.length + room.bots.length < minP) return err(u, `Mindestens ${minP} Spieler`);
      room.members = here; room.locals = locs;
      // Menschen zuerst, dann Bots; wer über der Spielerzahl liegt, schaut zu
      const seats = [
        ...here.map(pid => ({ pid, name: byPid.get(pid).name, team: room.teams[pid] || 0 })),
        ...locs.map(l => ({ pid: l.id, name: l.name, team: room.teams[l.id] || 0 })),
        ...room.bots.map(b => ({ pid: b.id, name: b.name, team: room.teams[b.id] || 0 })),
      ].slice(0, G.maxFor ? G.maxFor(room.settings) : G.maxPlayers);
      if (G.countOk && !G.countOk(seats.length)) return err(u, G.countMsg || 'Falsche Spielerzahl');
      room.bots.forEach(b => { b.waitUntil = 0; });
      room.game = new G.Game(seats, { ...room.settings }, { host: room.host });
      syncRoom(room); broadcastLobbies();
      break;
    }
    case 'act': {
      if (!room || !room.game) return;
      const ctrl = controlled(room, u);
      const own = room.game.players.findIndex(p => p.pid === u.pid);
      const i = ctrl.includes(room.game.cur) ? room.game.cur : own >= 0 ? own : (ctrl.length ? ctrl[0] : -1);
      const e = room.game.act(i, m);
      if (e) err(u, e);
      syncRoom(room);
      if (room.game.phase === 'ended') broadcastLobbies();
      break;
    }
    case 'backToLobby': {
      if (!room || !room.game || room.game.phase !== 'ended') return;
      room.game = null;
      room.members = room.members.filter(pid => present(pid, room));
      if (!room.members.includes(room.host)) room.host = room.members[0];
      syncRoom(room); broadcastLobbies();
      break;
    }
    case 'chat': {
      if (!room) return;
      const text = cleanText(m.text, 200);
      if (!text) return;
      // Teamchat: nur für das eigene Team sichtbar (Team-Modus mit laufender Runde)
      const teamMsg = !!m.team && room.game && room.game.teams && room.teams[u.pid] != null;
      room.chat.push({ name: u.name, pid: u.pid, m: text, ts: Date.now(), ...(teamMsg ? { team: room.teams[u.pid] } : {}) });
      if (room.chat.length > 150) room.chat.splice(0, 50);
      syncRoom(room);
      break;
    }
  }
}

const wss = new WebSocketServer({ server });
wss.on('connection', ws => {
  let user = null;
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'hello') {
      const token = typeof m.token === 'string' && m.token.length < 100 ? m.token : null;
      user = token && users.get(token);
      if (!user) {
        user = { token: newId(16), pid: newId(6), name: '', ws: null, roomId: null };
        users.set(user.token, user); byPid.set(user.pid, user);
      }
      if (user.ws && user.ws !== ws) { send(user.ws, { t: 'replaced' }); try { user.ws.close(); } catch {} }
      user.ws = ws;
      const n = cleanText(m.name, 16);
      if (n) user.name = n;
      send(ws, {
        t: 'welcome', token: user.token, pid: user.pid, name: user.name, now: Date.now(),
        version: VERSION, pending: updatePending(),
        games: [...Object.values(GAMES).map(G => ({
          id: G.id, name: G.name, tag: G.tag, cats: G.cats || [], maps: G.MAP_INFO, lands: G.LAND_NAMES || null, settings: G.SETTINGS, bots: !!G.bot, botLevels: !G.botLevel, local: !!G.local,
          minPlayers: G.minPlayers, maxPlayers: G.maxPlayers,
        })), ...LINKED_GAMES],
      });
      send(ws, { t: 'ideas', list: ideas.slice(-100) });
      const r = rooms.get(user.roomId);
      if (r) syncRoom(r); else { user.roomId = null; send(ws, { t: 'room', room: null }); }
      broadcastLobbies();
      return;
    }
    if (!user || user.ws !== ws) return;
    try { handle(user, m); } catch (e) { console.error(e); err(user, 'Serverfehler'); }
  });
  ws.on('close', () => {
    if (user && user.ws === ws) {
      user.ws = null;
      const r = rooms.get(user.roomId);
      if (r) syncRoom(r);
      broadcastLobbies();
    }
  });
});

// Zeitlimits & Aufräumen
setInterval(() => {
  const now = Date.now();
  for (const r of rooms.values()) {
    if (r.game && r.game.tick(now, pid => present(pid, r))) { syncRoom(r); if (r.game.phase === 'ended') broadcastLobbies(); }
  }
}, 500);
setInterval(() => {
  const now = Date.now();
  let changed = false;
  for (const r of rooms.values()) {
    const anyone = r.members.some(pid => present(pid, r));
    if (anyone) { r.emptySince = null; continue; }
    r.emptySince = r.emptySince || now;
    // Laufende Runde: 30 min Zeit zum Zurückkommen. Lobby ohne laufende Runde: weg, sobald
    // niemand mehr drin ist (20 s Puffer für Neuladen oder kurz kein Netz)
    const limit = r.game && r.game.phase !== 'ended' ? 30 * 60e3 : 20e3;
    if (now - r.emptySince > limit) {
      r.members.forEach(pid => { const u = byPid.get(pid); if (u && u.roomId === r.id) u.roomId = null; });
      rooms.delete(r.id); changed = true;
    }
  }
  if (changed) broadcastLobbies();
}, 5e3);

// Bots ziehen lassen (mit kurzer Denkpause, höchstens eine Aktion pro Raum und Takt)
setInterval(() => {
  const now = Date.now();
  for (const r of rooms.values()) {
    const g = r.game;
    if (!g || g.phase === 'ended' || !r.bots.length) continue;
    const AI = GAMES[r.gameType].bot;
    if (!AI) continue;
    for (let i = 0; i < g.players.length; i++) {
      const b = r.bots.find(x => x.id === g.players[i].pid);
      if (!b) continue;
      let needs = false;
      try { needs = AI.needs(g, i); } catch (e) { console.error('bot needs', e); }
      if (!needs) { b.waitUntil = 0; continue; }
      if (!b.waitUntil) {
        const [a, z] = BOT_THINK[b.level], k = AI.speed || 1;
        b.waitUntil = now + (a + Math.random() * (z - a)) * k;
        continue;
      }
      if (now < b.waitUntil) continue;
      b.waitUntil = 0;
      let action = null;
      try { action = AI.act(g, i, b.level); } catch (e) { console.error('bot act', r.gameType, e); }
      const e = action ? g.act(i, action) : 'keine Aktion';
      if (e) {
        // Notbremse: Bot kommt nicht weiter -> wie bei abgelaufener Zeit automatisch ziehen
        console.log('Bot-Fehler', r.gameType, b.level, JSON.stringify(action), e);
        if (g.cur === i || g.phase === 'discard') { g.timeout(); if (g.checkWin) g.checkWin(); }
      }
      syncRoom(r);
      if (g.phase === 'ended') broadcastLobbies();
      break;
    }
  }
}, 150);

// Hinweis wieder ausblenden, wenn kein Update mehr wartet
let pendingShown = false;
setInterval(() => {
  const p = updatePending();
  if (pendingShown && !p) broadcastAll({ t: 'notice', pending: false });
  pendingShown = p;
}, 5000);

// Beim Update (Render schickt SIGTERM) allen Bescheid geben, dann sauber beenden
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log('Update/Neustart – verabschiede Spieler');
  broadcastAll({ t: 'maintenance' });
  setTimeout(() => process.exit(0), 1500);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

server.listen(PORT, () => {
  console.log(`Spielhalle läuft auf http://localhost:${PORT}`);
  const nets = require('os').networkInterfaces();
  for (const list of Object.values(nets)) for (const n of list || []) {
    if (n.family === 'IPv4' && !n.internal) console.log(`  im Netzwerk:  http://${n.address}:${PORT}`);
  }
});

// Wach halten: auf Render ruft sich der Server alle 10 Minuten selbst über seine öffentliche Adresse auf,
// damit er nicht nach 15 Minuten einschläft (die GitHub-Action läuft dafür zu unzuverlässig).
if (process.env.RENDER_EXTERNAL_URL) {
  const pingSelf = () => fetch(process.env.RENDER_EXTERNAL_URL + '/status').catch(() => {});
  setInterval(pingSelf, 10 * 60 * 1000).unref();
}
