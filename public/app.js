'use strict';
/* ================= Grundlagen ================= */
const RES = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
const RES_DE = { wood: 'Holz', brick: 'Lehm', sheep: 'Wolle', wheat: 'Getreide', ore: 'Erz', desert: 'Wüste' };
const RES_COL = {
  wood: ['#3f8f52', '#245f37'], brick: ['#cf6a3e', '#8c3a1c'], sheep: ['#93cb62', '#5b8f37'],
  wheat: ['#eec04a', '#b0861c'], ore: ['#8f9ab0', '#5c667b'], desert: ['#e3cf98', '#b59f62'],
};
const DEV_INFO = { knight: 'Ritter', road: 'Straßenbau', plenty: 'Erfindung', monopoly: 'Monopol', vp: 'Siegpunkt' };
const DEV_TEXT = {
  knight: 'Versetze den Räuber und zieh einer Person an dem Feld eine Karte. Ab 3 Rittern hast du die größte Rittermacht (+2 Punkte). Auch vor dem Würfeln spielbar.',
  road: 'Baue sofort 2 Straßen, ohne Rohstoffe zu bezahlen.',
  plenty: 'Nimm dir 2 Rohstoffe deiner Wahl aus der Bank.',
  monopoly: 'Wähle einen Rohstoff – alle anderen müssen dir alle ihre Karten davon geben.',
  vp: 'Zählt automatisch als 1 Siegpunkt. Die anderen sehen ihn nicht.',
};
const COST = {
  road: { wood: 1, brick: 1 }, settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1 },
  city: { wheat: 2, ore: 3 }, dev: { sheep: 1, wheat: 1, ore: 1 },
};
const TEAM_COL = ['#f5b942', '#5ec8f2', '#f06a8a', '#7ee08a', '#b38cff', '#ff9d5c', '#5ee0c8', '#e3e36a', '#ff7ad9', '#9ad0ff'];
const CORN = [[0, -2], [1, -1], [1, 1], [0, 2], [-1, 1], [-1, -1]];
const S3 = Math.sqrt(3), HS = 60;
const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const TIMES = [[0, '∞'], [30, '30s'], [45, '45s'], [60, '1 min'], [90, '1:30'], [120, '2 min'], [180, '3 min'], [300, '5 min']];

const S = {
  pid: null, games: [], lobbies: [], ideas: [], room: null,
  view: localStorage.getItem('view') || 'hub', gameType: localStorage.getItem('gameType'),
  screen: null, mode: null, modal: null, prevG: null, boardId: null, hitKey: '', logKey: '', chatKey: '',
  vb: null, home: null, dragged: false, dlSeen: null, dlTotal: 1, lastTickSec: -1, prevRes: null,
};
let ws = null, clockOff = 0;
const app = document.getElementById('app');
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (id, cls = 'i') => `<svg class="${cls}"><use href="#${id}"/></svg>`;
const resIcon = r => `<svg class="ri"><use href="#ico-${r}"/></svg>`;
const G = () => S.room && S.room.game;
const now = () => Date.now() + clockOff;
const sumRes = r => RES.reduce((s, k) => s + (r?.[k] || 0), 0);
const zero = () => ({ wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 });
const avatarColor = name => `hsl(${[...String(name)].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7) % 360} 55% 52%)`;
const myName = () => (localStorage.getItem('name') || '').trim();

function toast(msg, kind = '') {
  const t = document.createElement('div');
  t.className = 'toast ' + kind; t.textContent = msg;
  $('#toasts').appendChild(t);
  setTimeout(() => t.classList.add('out'), 2600);
  setTimeout(() => t.remove(), 3100);
}
function banner(text, color) {
  let b = $('#banner');
  if (!b) { b = document.createElement('div'); b.id = 'banner'; document.body.appendChild(b); }
  b.innerHTML = `<span style="${color ? `--bc:${color}` : ''}">${esc(text)}</span>`;
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
}
function confetti() {
  const cols = ['#f5b942', '#ff6b6b', '#5ec8f2', '#7ee08a', '#b38cff', '#fff'];
  for (let i = 0; i < 160; i++) {
    const c = document.createElement('i');
    c.className = 'confetto';
    c.style.left = Math.random() * 100 + 'vw';
    c.style.background = cols[i % cols.length];
    c.style.animationDuration = 2.5 + Math.random() * 2.5 + 's';
    c.style.animationDelay = Math.random() * 0.8 + 's';
    c.style.setProperty('--dx', (Math.random() * 200 - 100) + 'px');
    c.style.setProperty('--r', (Math.random() * 1080 - 540) + 'deg');
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 6000);
  }
}
function requireName() {
  if (myName()) return true;
  toast('Gib zuerst deinen Namen ein', 'err'); SFX.play('error');
  const n = $('#nameIn'); if (n) { n.focus(); n.parentElement.classList.remove('shake'); void n.offsetWidth; n.parentElement.classList.add('shake'); }
  return false;
}

/* ================= Verbindung ================= */
function connect() {
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
  const conn = $('#conn');
  conn.textContent = S.maint ? 'Update wird eingespielt – gleich wieder da…' : 'Verbindung wird hergestellt…';
  conn.onclick = null; conn.classList.remove('click');
  conn.classList.toggle('maint', !!S.maint);
  ws.onopen = () => {
    conn.classList.add('hidden');
    send({ t: 'hello', token: localStorage.getItem('token'), name: myName() });
  };
  ws.onmessage = e => { try { onMsg(JSON.parse(e.data)); } catch (err) { console.error(err); } };
  ws.onclose = () => {
    conn.classList.remove('hidden');
    if (S.replaced) {
      // In einem anderen Tab/Gerät geöffnet: nicht gegenseitig rauswerfen
      conn.textContent = 'In einem anderen Tab geöffnet · Hier weiterspielen';
      conn.classList.add('click');
      conn.onclick = () => { S.replaced = false; connect(); };
      return;
    }
    setTimeout(connect, 1500);
  };
}
const send = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
// 't' und 'a' kommen zuletzt, damit ein Feld namens 't' nie den Nachrichtentyp überschreibt
const doAct = (a, extra = {}) => send({ ...extra, t: 'act', a });

function onMsg(m) {
  switch (m.t) {
    case 'welcome':
      // Neue Version eingespielt? Dann frisch laden (außer mitten in einer Runde)
      if (S.version && m.version && S.version !== m.version) {
        const g = G();
        if (!g || g.phase === 'ended') { location.reload(); return; }
        showUpdBar('Neue Version da – tippen zum Neuladen', true);
      }
      S.version = m.version;
      S.maint = false;
      if (!S.updReload) showUpdBar(m.pending ? null : false);
      localStorage.setItem('token', m.token);
      S.pid = m.pid; S.games = m.games; clockOff = m.now - Date.now();
      if (!myName() && m.name) localStorage.setItem('name', m.name);
      render(); break;
    case 'lobbies': S.lobbies = m.list; if (!S.room) render(); break;
    case 'ideas': S.ideas = m.list; if (S.screen === 'hub') updateIdeas(); break;
    case 'room': {
      clockOff = m.now ? m.now - Date.now() : clockOff;
      const before = S.room;
      S.room = m.room;
      if (m.room) { S.view = 'lobbies'; S.gameType = m.room.gameType; saveView(); }
      if (before && m.room && before.members.length < m.room.members.length && !m.room.game) SFX.play('join');
      render();
      if (m.fx && m.fx.length) handleFx(m.fx);
      break;
    }
    case 'error': toast(m.msg, 'err'); SFX.play('error'); break;
    case 'replaced': S.replaced = true; break;
    case 'closed': toast(`Die Lobby „${m.name}“ wurde geschlossen`); SFX.play('error'); break;
    case 'notice': if (!S.updReload) showUpdBar(m.pending ? null : false); break;
    case 'maintenance': S.maint = true; showUpdBar(false); break;
  }
}
// Hinweisband oben: text=null -> Standardtext, false -> ausblenden
function showUpdBar(text, reload) {
  const b = $('#updbar'); if (!b) return;
  if (text === false) { b.classList.add('hidden'); return; }
  $('#updtext').textContent = text || 'Ein Update steht bereit – es kommt, sobald alle laufenden Runden vorbei sind';
  b.classList.remove('hidden');
  b.classList.toggle('click', !!reload);
  S.updReload = !!reload;
  b.onclick = reload ? () => location.reload() : null;
}
function saveView() { localStorage.setItem('view', S.view); if (S.gameType) localStorage.setItem('gameType', S.gameType); }

/* ================= Router ================= */
function screenName() {
  if (S.room) return S.room.game ? (S.room.gameType === 'inselreich' ? 'game' : S.room.gameType === 'ohrwurm' ? 'ow' : 'bg-' + S.room.gameType) : 'lobby';
  if (S.view === 'lobbies' && S.games.some(g => g.id === S.gameType && !g.href)) return 'lobbies';
  return 'hub';
}
function render() {
  if (!S.games.length) return;
  const sc = screenName();
  if (sc !== S.screen) {
    if (S.screen === 'ow' && typeof owSetAudio === 'function') owSetAudio('');
    S.screen = sc; S.modal = null; S.mode = null;
    app.className = 'scr-' + (sc.startsWith('bg-') ? 'game' : sc); app.innerHTML = '';
    MOUNT[sc.startsWith('bg-') ? 'bg' : sc]();
  }
  UPDATE[sc.startsWith('bg-') ? 'bg' : sc]();
}

/* ================= Topbar ================= */
const LOGO = `<svg class="logo" viewBox="-24 -24 48 48"><g stroke="#0a1b2b" stroke-width="2">
  <polygon points="0,-20 9,-15 9,-5 0,0 -9,-5 -9,-15" fill="#f5b942"/><polygon points="-9,-5 0,0 0,10 -9,15 -18,10 -18,0" fill="#5ec8f2"/>
  <polygon points="9,-5 18,0 18,10 9,15 0,10 0,0" fill="#f06a8a"/></g></svg>`;
function topbar(back) {
  return `<header class="bar">
    <div class="bar-l">${back ? `<button class="icon-btn" id="backBtn" title="Zurück">${icon('ui-back')}</button>` : ''}
      <div class="brand">${LOGO}<span>Spielhalle</span></div></div>
    <div class="bar-r">
      <label class="namefield"><span class="avatar sm" id="meAvatar"></span><input id="nameIn" maxlength="16" placeholder="Dein Name" autocomplete="off"></label>
      <button class="icon-btn" id="sndBtn" title="Sound">${icon(SFX.on ? 'ui-sound' : 'ui-mute')}</button>
    </div></header>`;
}
function bindTopbar(onBack) {
  const n = $('#nameIn');
  n.value = myName();
  const setAv = () => { const a = $('#meAvatar'); const v = n.value.trim() || '?'; a.textContent = v[0].toUpperCase(); a.style.background = avatarColor(v); };
  setAv();
  let tm;
  n.addEventListener('input', () => {
    setAv(); localStorage.setItem('name', n.value.trim());
    clearTimeout(tm); tm = setTimeout(() => send({ t: 'name', name: n.value.trim() }), 400);
  });
  bindSound();
  const b = $('#backBtn'); if (b && onBack) b.onclick = () => { SFX.play('click'); onBack(); };
}
function bindSound() {
  const b = $('#sndBtn');
  if (b) b.onclick = () => { const on = SFX.toggle(); b.innerHTML = icon(on ? 'ui-sound' : 'ui-mute'); SFX.play('click'); };
}

/* ================= Hauptmenü ================= */
function gameArt(g) {
  if (typeof GAME_ART !== 'undefined' && GAME_ART[g.id]) return GAME_ART[g.id]();
  const prev = g.maps && (g.maps.find(m => m.id === 'klassisch') || g.maps[0]);
  return prev ? mapPreviewSVG(prev.preview, 'art') : '';
}
const MOUNT = {}, UPDATE = {};
MOUNT.hub = () => {
  app.innerHTML = `${topbar(false)}
  <div class="page hub">
    <section class="hub-games">
      <h2 class="sec-title">Spiele</h2>
      <div class="cats" id="cats"></div>
      <div class="game-grid" id="gameGrid"></div>
      ${isStandalone() ? '' : `<button class="install-btn" id="installBtn">${icon('ui-phone')}<span>Als App auf den Startbildschirm</span></button>`}
    </section>
    <section class="card hub-ideas">
      <h2 class="sec-title">Was sollen wir noch spielen?</h2>
      <form id="ideaForm" class="idea-form">
        <textarea id="ideaIn" maxlength="300" rows="2" placeholder="Spielidee…"></textarea>
        <button class="btn primary">${icon('ui-send')}</button>
      </form>
      <div id="ideaList" class="idea-list"></div>
    </section>
  </div>`;
  bindTopbar();
  $('#ideaForm').onsubmit = e => {
    e.preventDefault();
    const v = $('#ideaIn').value.trim();
    if (!v) return;
    if (!requireName()) return;
    send({ t: 'idea', text: v }); $('#ideaIn').value = ''; SFX.play('click');
  };
  const ib = $('#installBtn'); if (ib) ib.onclick = () => { SFX.play('click'); installApp(); };
  $('#ideaIn').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#ideaForm').requestSubmit(); } });
  $('#cats').onclick = e => {
    const c = e.target.closest('[data-cat]'); if (!c) return;
    SFX.play('click'); S.cat = c.dataset.cat; localStorage.setItem('cat', S.cat); UPDATE.hub();
  };
  $('#gameGrid').onclick = e => {
    if (e.target.closest('[data-wish]')) {
      SFX.play('click');
      const i = $('#ideaIn'); i.value = e.target.closest('[data-wish]').dataset.wish + ': ';
      i.scrollIntoView({ behavior: 'smooth', block: 'center' }); i.focus();
      return;
    }
    if (e.target.closest('[data-link]')) { SFX.play('click'); return; }
    const t = e.target.closest('[data-game]'); if (!t) return;
    SFX.play('click'); S.view = 'lobbies'; S.gameType = t.dataset.game; saveView(); render();
  };
  $('#ideaList').onclick = e => {
    const l = e.target.closest('[data-like]'); if (l) { send({ t: 'likeIdea', id: l.dataset.like }); SFX.play('click'); }
    const d = e.target.closest('[data-del]'); if (d) send({ t: 'deleteIdea', id: d.dataset.del });
  };
  updateIdeas();
};
const CATS = [['alle', 'Alle'], ['klassiker', 'Klassiker'], ['brett', 'Brettspiele'], ['rate', 'Ratespiele'], ['karten', 'Kartenspiele'],
  ['gruppe', 'Gruppenspiele'], ['duo', 'Duo-Spiele'], ['solo', 'Singleplayer']];
const CAT_WISH = { karten: 'Kartenspiel', solo: 'Singleplayer-Spiel', rate: 'Ratespiel', duo: 'Spiel für zwei', gruppe: 'Gruppenspiel', brett: 'Brettspiel', klassiker: 'Klassiker' };
UPDATE.hub = () => {
  if (!CATS.some(c => c[0] === S.cat)) S.cat = localStorage.getItem('cat') || 'alle';
  if (!CATS.some(c => c[0] === S.cat)) S.cat = 'alle';
  const inCat = (g, c) => c === 'alle' || (g.cats || []).includes(c);
  const catsHtml = CATS.map(([id, label]) => {
    const n = S.games.filter(g => inCat(g, id)).length;
    return `<button class="cat ${S.cat === id ? 'on' : ''} ${n ? '' : 'none'}" data-cat="${id}">${label}<span>${n}</span></button>`;
  }).join('');
  const ce = $('#cats');
  if (ce.dataset.html !== catsHtml) { ce.innerHTML = catsHtml; ce.dataset.html = catsHtml; }
  const list = S.games.filter(g => inCat(g, S.cat));
  const grid = $('#gameGrid');
  const html = list.length ? list.map(g => {
    if (g.href) return `<a class="game-tile linked" href="${esc(g.href)}" data-link="1">
      <div class="gt-art"><img src="${esc(g.href)}icon-512.png" alt=""></div>
      <div class="gt-body"><div class="gt-name">${esc(g.name)}</div>
      <div class="gt-stats"><span>${esc(g.tag || '')}</span></div></div>
      </a>`;
    const ls = S.lobbies.filter(l => l.gameType === g.id);
    const players = ls.reduce((s, l) => s + l.online, 0);
    const open = ls.filter(l => l.status === 'lobby').length;
    return `<button class="game-tile" data-game="${g.id}">
      <div class="gt-art">${gameArt(g)}</div>
      <div class="gt-body"><div class="gt-name">${esc(g.name)}</div>
      <div class="gt-stats"><span>${open} ${open === 1 ? 'Lobby' : 'Lobbys'} offen</span><span class="dot-sep"></span><span>${players} online</span></div></div>
      </button>`;
  }).join('') : `<div class="cat-empty"><div class="ce-ico">${icon('ui-plus')}</div><b>Hier gibt's noch nichts</b>
      <button class="btn primary" data-wish="${esc(CAT_WISH[S.cat] || 'Spiel')}">Spiel wünschen</button></div>`;
  // Nur neu zeichnen, wenn sich etwas geändert hat (sonst springen die Animationen bei jedem Update)
  if (grid.dataset.html !== html) {
    const catChanged = grid.dataset.cat !== S.cat;
    grid.innerHTML = html; grid.dataset.html = html; grid.dataset.cat = S.cat;
    grid.classList.toggle('still', !catChanged);
  }
};
function timeAgo(ts) {
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return 'gerade eben';
  if (s < 3600) return `vor ${Math.floor(s / 60)} min`;
  if (s < 86400) return `vor ${Math.floor(s / 3600)} h`;
  return new Date(ts).toLocaleDateString('de-AT');
}
function updateIdeas() {
  const el = $('#ideaList'); if (!el) return;
  const list = [...S.ideas].sort((a, b) => (b.likes.length - a.likes.length) || (b.ts - a.ts));
  el.innerHTML = list.length ? list.map(i => {
    const liked = i.likes.includes(S.pid);
    return `<div class="idea">
      <span class="avatar sm" style="background:${avatarColor(i.name)}">${esc(i.name[0] || '?').toUpperCase()}</span>
      <div class="idea-body"><div class="idea-head"><b>${esc(i.name)}</b><span>${timeAgo(i.ts)}</span></div><div class="idea-text">${esc(i.text)}</div></div>
      <div class="idea-acts">
        <button class="like ${liked ? 'on' : ''}" data-like="${i.id}">${icon('ui-heart')}<span>${i.likes.length || ''}</span></button>
        ${i.pid === S.pid ? `<button class="del" data-del="${i.id}" title="Löschen">${icon('ui-trash')}</button>` : ''}
      </div></div>`;
  }).join('') : `<div class="empty">Noch keine Vorschläge</div>`;
}

/* ================= Als App installieren ================= */
let installEvt = null;
function isStandalone() { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
window.addEventListener('appinstalled', () => {
  installEvt = null; toast('Spielhalle ist jetzt am Startbildschirm', 'ok');
  const b = $('#installBtn'); if (b) b.remove();
});
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('/sw.js').catch(() => {});
function installApp() {
  if (installEvt) {
    installEvt.prompt();
    installEvt.userChoice.finally(() => { installEvt = null; });
    return;
  }
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const share = `<span class="kbd">${icon('ui-share')}</span>`;
  const steps = ios
    ? [`Unten (oder oben) auf ${share} <b>Teilen</b> tippen`, 'Nach unten scrollen und <b>„Zum Home-Bildschirm“</b> wählen', 'Rechts oben auf <b>„Hinzufügen“</b> tippen']
    : android
      ? ['Rechts oben auf das Menü <span class="kbd">⋮</span> tippen', '<b>„App installieren“</b> oder <b>„Zum Startbildschirm hinzufügen“</b> wählen', 'Mit <b>„Installieren“</b> bestätigen']
      : ['In der Adressleiste rechts auf das <b>Installieren-Symbol</b> klicken', 'Oder im Browser-Menü <b>„App installieren“</b> wählen', `Am Handy einfach <b>${esc(location.host)}</b> öffnen und hier tippen`];
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet">
    <img src="/icon-192.png" alt="" class="sheet-icon">
    <h2>Spielhalle als App</h2>
    <ol>${steps.map(s => `<li>${s}</li>`).join('')}</ol>
    <button class="btn primary" data-close>Alles klar</button></div>`;
  wrap.onclick = e => { if (e.target === wrap || e.target.closest('[data-close]')) { SFX.play('click'); wrap.remove(); } };
  document.body.appendChild(wrap);
}

/* ================= Lobbyliste eines Spiels ================= */
MOUNT.lobbies = () => {
  const g = S.games.find(x => x.id === S.gameType);
  app.innerHTML = `${topbar(true)}
  <div class="page lobbies">
    <div class="lp-head">
      <div class="lp-title">${gameArt(g)}<h1>${esc(g.name)}</h1></div>
      <form id="createForm" class="create">
        <input id="roomName" maxlength="30" placeholder="Lobbyname" autocomplete="off">
        <button class="btn primary">Lobby erstellen</button>
      </form>
    </div>
    <div id="lobbyList" class="lobby-list"></div>
  </div>`;
  bindTopbar(() => { S.view = 'hub'; saveView(); render(); });
  $('#createForm').onsubmit = e => {
    e.preventDefault();
    if (!requireName()) return;
    SFX.play('click');
    send({ t: 'create', gameType: S.gameType, name: $('#roomName').value.trim() });
  };
  $('#lobbyList').onclick = e => {
    const x = e.target.closest('[data-closeroom]');
    if (x) {
      if (confirm('Lobby schließen? Alle Mitspieler fliegen raus.')) { SFX.play('click'); send({ t: 'closeRoom', id: x.dataset.closeroom }); }
      return;
    }
    const b = e.target.closest('[data-join]'); if (!b) return;
    if (!requireName()) return;
    SFX.play('click');
    send({ t: 'join', id: b.dataset.join, seat: b.dataset.seat != null ? +b.dataset.seat : undefined });
  };
};
UPDATE.lobbies = () => {
  const g = S.games.find(x => x.id === S.gameType);
  const ls = S.lobbies.filter(l => l.gameType === S.gameType)
    .sort((a, b) => (b.mine - a.mine) || ((a.status === 'lobby' ? 0 : 1) - (b.status === 'lobby' ? 0 : 1)));
  const mapName = id => g.maps ? ((g.maps.find(m => m.id === id) || {}).name || id) : '';
  const status = { lobby: ['Wartet', 'wait'], game: ['Läuft', 'run'], ended: ['Beendet', 'end'] };
  $('#lobbyList').innerHTML = ls.length ? ls.map(l => {
    const [st, cls] = status[l.status];
    let btn;
    if (l.mine) btn = `<button class="btn primary" data-join="${l.id}">${l.status === 'lobby' ? 'Öffnen' : 'Zurück ins Spiel'}</button>`;
    else if (l.status === 'lobby') btn = `<button class="btn" data-join="${l.id}">Beitreten</button>`;
    else btn = '';
    const free = l.seats && !l.mine ? l.seats.filter(s => !s.online) : [];
    return `<div class="lobby-item ${l.mine ? 'mine' : ''}">
      <div class="li-main">
        <div class="li-name">${esc(l.name)}</div>
        <div class="li-sub"><span>${esc(l.host)}</span><span class="dot-sep"></span><span>${icon('ui-users')} ${l.n}</span>${mapName(l.map) ? `<span class="dot-sep"></span><span>${esc(mapName(l.map))}</span>` : ''}${l.mode === 'teams' ? '<span class="dot-sep"></span><span>Teams</span>' : ''}</div>
        ${free.length && l.status === 'game' ? `<div class="seats">${free.map(s => `<button class="seat" data-join="${l.id}" data-seat="${s.i}"><i style="background:${s.color}"></i>Als ${esc(s.name)} weiterspielen</button>`).join('')}</div>` : ''}
      </div>
      <span class="pill ${cls}">${st}</span>
      ${btn}
      ${l.canClose ? `<button class="icon-btn close-room" data-closeroom="${l.id}" title="Lobby schließen">${icon('ui-trash')}</button>` : ''}
    </div>`;
  }).join('') : `<div class="empty card">Keine offenen Lobbys</div>`;
};

/* ================= Lobby (Raum) ================= */
function mapPreviewSVG(preview, cls = '') {
  if (!preview || !preview.length) return '';
  const pts = preview.map(([q, r]) => [(2 * q + r) * S3 / 2, 1.5 * r]);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs) - 1.1, y0 = Math.min(...ys) - 1.2, w = Math.max(...xs) - x0 + 1.1, h = Math.max(...ys) - y0 + 1.2;
  const poly = (cx, cy) => CORN.map(([dx, dy]) => `${(cx + dx * S3 / 2 * .94).toFixed(2)},${(cy + dy / 2 * .94).toFixed(2)}`).join(' ');
  const cols = ['#3f8f52', '#cf6a3e', '#93cb62', '#eec04a', '#8f9ab0', '#3f8f52', '#93cb62', '#eec04a'];
  return `<svg class="mprev ${cls}" viewBox="${x0} ${y0} ${w} ${h}">${pts.map(([x, y], i) => {
    const [q, r] = preview[i];
    return `<polygon points="${poly(x, y)}" fill="${cols[Math.abs(q * 7 + r * 13 + q * r) % cols.length]}"/>`;
  }).join('')}</svg>`;
}
MOUNT.lobby = () => {
  const g = S.games.find(x => x.id === S.room.gameType);
  app.innerHTML = `${topbar(true)}
  <div class="page room">
    <section class="card room-players">
      <div class="card-head"><h2 id="roomTitle"></h2><span class="pill" id="roomCount"></span>
        <button class="icon-btn close-room" id="closeRoomBtn" title="Lobby schließen">${icon('ui-trash')}</button></div>
      <div id="memberList"></div>
      <div id="botbar" class="botbar"></div>
      <div class="chat">
        <div class="chat-log" id="chatLog"></div>
        <form id="chatForm" class="chat-form"><input id="chatIn" maxlength="200" placeholder="Nachricht…" autocomplete="off"><button class="icon-btn">${icon('ui-send')}</button></form>
      </div>
    </section>
    <section class="card room-settings">
      ${g.id !== 'inselreich' ? `<div class="gen-head">${gameArt(g)}<div><h2>${esc(g.name)}</h2><span>${esc(g.tag || '')}</span></div></div>
      <div class="set-grid gen">${(g.settings || []).map((it, si) => it.type === 'range' ? rangeBlock(it, si) : `<div class="set-block wide"><h3>${esc(it.label)}</h3>
        <div class="seg" data-si="${si}">${it.options.map((o, oi) => `<button data-si="${si}" data-oi="${oi}">${esc(o[1])}</button>`).join('')}</div></div>`).join('')}</div>` : `
      <div class="set-block"><h3>Karte</h3><div class="map-grid" id="mapGrid">${g.maps.map(m => `
        <button class="map-card" data-map="${m.id}">${m.id === 'auto' ? `<div class="auto-ico">${mapPreviewSVG(m.preview)}<span>A</span></div>` : mapPreviewSVG(m.preview)}
          <span class="mc-name">${esc(m.name)}</span><span class="mc-tag">${esc(m.tag)}</span></button>`).join('')}
      </div>
      <div class="zufall" id="zufallBox">
        <div class="zufall-prev" id="zufallPrev"></div>
        <div class="zufall-ctl">
          <h3>Inselgröße</h3>
          <div class="seg" id="sizeSeg"><button data-size="s">Klein</button><button data-size="m">Mittel</button><button data-size="l">Groß</button></div>
          <button class="btn primary" id="rerollBtn">${icon('ui-dice', 'i')}Neu würfeln</button>
        </div>
      </div>
      <div class="zufall" id="landBox">
        <div class="zufall-prev" id="landPrev"></div>
        <div class="zufall-ctl">
          <h3>Welches Land?</h3>
          <input id="landIn" class="land-in" maxlength="40" placeholder="z. B. Österreich" list="landList" autocomplete="off" spellcheck="false">
          <datalist id="landList">${(g.lands || []).map(n => `<option value="${esc(n)}">`).join('')}</datalist>
          <div class="land-hit" id="landHit"></div>
          <div class="seg" id="landSize"><button data-size="s">Klein</button><button data-size="m">Mittel</button><button data-size="l">Groß</button></div>
        </div>
      </div></div>
      <div class="set-grid">
        <div class="set-block"><h3>Modus</h3><div class="seg" id="modeSeg">
          <button data-mode="solo">Jeder für sich</button><button data-mode="teams" data-ts="2">2er-Teams</button><button data-mode="teams" data-ts="3">3er-Teams</button></div></div>
        <div class="set-block"><h3>Siegpunkte</h3><div class="stepper" id="vpStep">
          <button data-vp="-1">${icon('ui-minus')}</button><b id="vpVal"></b><button data-vp="1">${icon('ui-plus')}</button></div></div>
        <div class="set-block wide"><h3>Zugzeit</h3><div class="seg" id="timeSeg">${TIMES.map(([v, l]) => `<button data-time="${v}">${l}</button>`).join('')}</div></div>
      </div>`}
      <div class="start-row"><button class="btn primary big" id="startBtn">Spiel starten</button><div class="waiting" id="waiting">Warten auf den Host…</div></div>
    </section>
  </div>`;
  bindTopbar(() => send({ t: 'leave' }));
  const set = patch => { SFX.play('click'); send({ t: 'settings', settings: { ...S.room.settings, ...patch } }); };
  if (g.id === 'inselreich') {
    $('#mapGrid').onclick = e => { const b = e.target.closest('[data-map]'); if (b && S.room.isHost) set({ map: b.dataset.map }); };
    const newSeed = () => 1 + Math.floor(Math.random() * 2e9);
    $('#sizeSeg').onclick = e => { const b = e.target.closest('[data-size]'); if (b && S.room.isHost) set({ mapSize: b.dataset.size, seed: newSeed() }); };
    $('#rerollBtn').onclick = () => { if (S.room.isHost) { SFX.play('dice'); set({ seed: newSeed() }); } };
    // Länderkarte: nach kurzer Tipp-Pause an den Server, der sucht das Land und schickt die Vorschau
    let landT = 0;
    const sendLand = () => {
      clearTimeout(landT);
      const v = $('#landIn').value.trim();
      if (S.room.isHost && v && v !== S.room.settings.country) send({ t: 'settings', settings: { ...S.room.settings, country: v } });
    };
    $('#landIn').oninput = () => { clearTimeout(landT); landT = setTimeout(sendLand, 450); };
    $('#landIn').onchange = sendLand;
    $('#landIn').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); sendLand(); } };
    $('#landSize').onclick = e => { const b = e.target.closest('[data-size]'); if (b && S.room.isHost) set({ mapSize: b.dataset.size }); };
    $('#modeSeg').onclick = e => {
      const b = e.target.closest('[data-mode]'); if (!b || !S.room.isHost) return;
      set({ mode: b.dataset.mode, teamSize: b.dataset.ts ? +b.dataset.ts : S.room.settings.teamSize });
    };
    $('#vpStep').onclick = e => { const b = e.target.closest('[data-vp]'); if (b && S.room.isHost) set({ vp: Math.max(3, Math.min(30, S.room.settings.vp + +b.dataset.vp)) }); };
    $('#timeSeg').onclick = e => { const b = e.target.closest('[data-time]'); if (b && S.room.isHost) set({ turnTime: +b.dataset.time }); };
  } else {
    $('.set-grid.gen').onclick = e => {
      const b = e.target.closest('[data-oi],[data-pi]'); if (!b || !S.room.isHost) return;
      const it = g.settings[+b.dataset.si];
      if (b.dataset.pi != null) return set({ [it.key]: it.presets[+b.dataset.pi][1].slice() });
      set({ [it.key]: it.options[+b.dataset.oi][0] });
    };
    // Zeitraum-Leiste: beim Ziehen nur anzeigen, beim Loslassen an den Server schicken
    $('.set-grid.gen').oninput = e => {
      const inp = e.target.closest('.rng input'); if (!inp) return;
      const w = inp.closest('.rng'), it = g.settings[+w.dataset.si], [ia, ib] = w.querySelectorAll('input');
      w.dataset.busy = '1';
      let a = +ia.value, b = +ib.value;
      if (a > b) { if (inp === ia) b = a; else a = b; ia.value = a; ib.value = b; }
      rangePaint(w, it, a, b, S.room.settings.austro);
    };
    $('.set-grid.gen').onchange = e => {
      const inp = e.target.closest('.rng input'); if (!inp || !S.room.isHost) return;
      const w = inp.closest('.rng'), it = g.settings[+w.dataset.si], [ia, ib] = w.querySelectorAll('input');
      delete w.dataset.busy;
      set({ [it.key]: [+ia.value, +ib.value] });
    };
  }
  $('#startBtn').onclick = () => { SFX.play('click'); send({ t: 'start' }); };
  $('#closeRoomBtn').onclick = () => {
    if (confirm('Lobby schließen? Alle Mitspieler fliegen raus.')) { SFX.play('click'); send({ t: 'closeRoom', id: S.room.id }); }
  };
  $('#botbar').onclick = e => {
    const l = e.target.closest('[data-blv]');
    if (l) { SFX.play('click'); S.botLevel = l.dataset.blv; localStorage.setItem('botLevel', S.botLevel); UPDATE.lobby(); return; }
    if (e.target.closest('[data-addbot]')) { SFX.play('join'); send({ t: 'addBot', level: S.botLevel || 'medium' }); }
    if (e.target.closest('[data-addlocal]')) {
      const n = prompt('Name des Mitspielers an deinem Gerät:', '');
      if (n !== null) { SFX.play('join'); send({ t: 'addLocal', name: n.trim() }); }
    }
  };
  $('#memberList').onclick = e => {
    const rb = e.target.closest('[data-rmbot]'); if (rb) { SFX.play('click'); send({ t: 'removeBot', id: rb.dataset.rmbot }); return; }
    const rl = e.target.closest('[data-rmlocal]'); if (rl) { SFX.play('click'); send({ t: 'removeLocal', id: rl.dataset.rmlocal }); return; }
    const t = e.target.closest('[data-team]'); if (t) { SFX.play('click'); send({ t: 'team', team: +t.dataset.team }); }
    if (e.target.closest('#shuffleBtn')) { SFX.play('click'); send({ t: 'shuffleTeams' }); }
  };
  bindChat();
};
const BOT_LV = [['easy', 'Leicht'], ['medium', 'Mittel'], ['hard', 'Schwer'], ['expert', 'Experte']];
function memberChip(m) {
  if (m.local) {
    return `<div class="member local ${m.online ? '' : 'off'}">
      <span class="avatar" style="background:${avatarColor(m.name)}">${esc((m.name || '?')[0].toUpperCase())}</span>
      <span class="m-name">${esc(m.name)}</span><span class="lvpill">${icon('ui-phone')}${m.mine ? 'dein Gerät' : esc(m.owner)}</span>
      ${S.room && !S.room.game && (m.mine || S.room.isHost) ? `<button class="rmbot" data-rmlocal="${esc(m.pid)}" title="Entfernen">${icon('ui-x')}</button>` : ''}</div>`;
  }
  if (m.bot) {
    const gmb = S.room && S.games.find(x => x.id === S.room.gameType);
    const lv = gmb && gmb.botLevels === false ? '' : (BOT_LV.find(x => x[0] === m.level) || [, ''])[1];
    return `<div class="member bot lv-${m.level}">
      <span class="avatar botav">${icon('ui-bot')}</span>
      <span class="m-name">${esc(m.name)}</span>${lv ? `<span class="lvpill">${lv}</span>` : ''}
      ${S.room && S.room.isHost && !S.room.game ? `<button class="rmbot" data-rmbot="${esc(m.pid)}" title="Entfernen">${icon('ui-x')}</button>` : ''}</div>`;
  }
  return `<div class="member ${m.online ? '' : 'off'} ${m.me ? 'me' : ''}">
    <span class="avatar" style="background:${avatarColor(m.name)}">${esc((m.name || '?')[0].toUpperCase())}</span>
    <span class="m-name">${esc(m.name)}</span>${m.host ? `<span class="host" title="Host">${icon('ui-crown')}</span>` : ''}${m.me ? '<span class="you">du</span>' : ''}</div>`;
}
// Einstellung als Leiste mit zwei Schiebern (z. B. Zeitraum von–bis)
function rangeBlock(it, si) {
  const inp = k => `<input type="range" min="${it.min}" max="${it.max}" step="1" aria-label="${k ? 'bis' : 'von'}">`;
  return `<div class="set-block wide"><h3>${esc(it.label)}</h3>
    <div class="rng-box"><div class="rng-val"><b class="rng-a-v"></b><span>–</span><b class="rng-b-v"></b><em class="rng-n"></em></div>
    <div class="rng" data-si="${si}"><div class="rng-track"><i class="rng-fill"></i></div>${inp(0)}${inp(1)}</div>
    <div class="rng-scale">${[it.min, ...Array.from({ length: 20 }, (_, k) => Math.ceil(it.min / 10) * 10 + k * 10).filter(y => y - it.min >= 8 && it.max - y >= 8), it.max].map(y => `<span style="--p:${(y - it.min) / (it.max - it.min)}">${y === it.min || y === it.max ? y : "'" + String(y).slice(2)}</span>`).join('')}</div></div>
    ${it.presets ? `<div class="seg sm rng-pre">${it.presets.map((p, pi) => `<button data-si="${si}" data-pi="${pi}">${esc(p[0])}</button>`).join('')}</div>` : ''}</div>`;
}
function rangePaint(w, it, a, b, austro) {
  const box = w.closest('.rng-box'), span = it.max - it.min || 1, pa = (a - it.min) / span, pb = (b - it.min) / span;
  const f = w.querySelector('.rng-fill');
  f.style.left = pa * 100 + '%'; f.style.width = (pb - pa) * 100 + '%';
  box.querySelector('.rng-a-v').textContent = a; box.querySelector('.rng-b-v').textContent = b;
  const h = it.hist && (austro === 'at' ? it.hist.at : it.hist.alle);
  if (h) { let n = 0; for (let y = a; y <= b; y++) n += h[y] || 0; const el = box.querySelector('.rng-n'); el.textContent = n === 1 ? '1 Song' : n + ' Songs'; el.classList.toggle('none', !n); }
}
UPDATE.lobby = () => {
  const r = S.room, s = r.settings, host = r.isHost;
  const gm = S.games.find(x => x.id === r.gameType) || {};
  $('#roomTitle').textContent = r.name;
  $('#roomCount').textContent = r.members.length + ' Spieler';
  if (s.mode === 'teams') {
    const cols = [];
    for (let t = 0; t < r.teamCount; t++) {
      const ms = r.members.filter(m => m.team === t);
      cols.push(`<div class="team-col" style="--tc:${TEAM_COL[t % TEAM_COL.length]}">
        <button class="team-head" data-team="${t}"><i></i>Team ${t + 1}<span>${ms.length}</span></button>
        ${ms.map(memberChip).join('') || '<div class="team-empty"></div>'}</div>`);
    }
    $('#memberList').innerHTML = `<div class="teams">${cols.join('')}</div>${host ? `<button class="btn ghost sm" id="shuffleBtn">Teams mischen</button>` : ''}`;
  } else {
    // Wer über der Spielerzahl liegt, schaut zu (nur anwesende Spieler zählen beim Start)
    let seat = 0;
    $('#memberList').innerHTML = `<div class="members">${r.members.map(m => {
      const watch = m.online && seat++ >= gm.maxPlayers;
      return memberChip(m).replace('</div>', `${watch ? '<span class="watch">Zuschauer</span>' : ''}</div>`);
    }).join('')}</div>`;
  }
  if (gm.id === 'inselreich') {
    document.querySelectorAll('#mapGrid [data-map]').forEach(b => { b.classList.toggle('on', b.dataset.map === s.map); b.disabled = !host; });
    // Zufallsinsel: Regler, Neu würfeln und Vorschau
    const zb = $('#zufallBox'), isZ = s.map === 'zufall';
    zb.classList.toggle('show', isZ);
    if (isZ) {
      const key = JSON.stringify(r.preview);
      if (zb.dataset.key !== key) { zb.dataset.key = key; $('#zufallPrev').innerHTML = mapPreviewSVG(r.preview || [], 'big') + `<span class="zufall-n">${(r.preview || []).length} Felder</span>`; }
      document.querySelectorAll('#sizeSeg [data-size]').forEach(b => { b.classList.toggle('on', b.dataset.size === (s.mapSize || 'm')); b.disabled = !host; });
      $('#rerollBtn').disabled = !host;
      $('#rerollBtn').style.display = host ? '' : 'none';
    }
    const lb = $('#landBox'), isL = s.map === 'land';
    lb.classList.toggle('show', isL);
    if (isL) {
      const inp = $('#landIn'), L = r.land || { name: null, shape: [] };
      inp.disabled = !host;
      if (document.activeElement !== inp) inp.value = s.country || '';
      const key = JSON.stringify(L);
      if (lb.dataset.key !== key) {
        lb.dataset.key = key;
        $('#landPrev').innerHTML = L.name ? mapPreviewSVG(L.shape, 'big') + `<span class="zufall-n">${L.shape.length} Felder</span>` : '<span class="land-miss">?</span>';
        $('#landHit').innerHTML = L.name ? `Karte: <b>${esc(L.name)}</b>` : '<span class="warn">Land nicht gefunden – es wird eine Zufallsinsel gespielt</span>';
      }
      document.querySelectorAll('#landSize [data-size]').forEach(b => { b.classList.toggle('on', b.dataset.size === (s.mapSize || 'm')); b.disabled = !host; });
    }
    document.querySelectorAll('#modeSeg [data-mode]').forEach(b => {
      b.classList.toggle('on', b.dataset.mode === s.mode && (s.mode === 'solo' || +b.dataset.ts === s.teamSize)); b.disabled = !host;
    });
    $('#vpVal').textContent = s.vp + (s.mode === 'teams' ? ' Team' : '');
    document.querySelectorAll('#vpStep button').forEach(b => { b.disabled = !host; });
    document.querySelectorAll('#timeSeg [data-time]').forEach(b => { b.classList.toggle('on', +b.dataset.time === s.turnTime); b.disabled = !host; });
  } else {
    document.querySelectorAll('.set-grid.gen [data-oi]').forEach(b => {
      const it = gm.settings[+b.dataset.si];
      b.classList.toggle('on', it.options[+b.dataset.oi][0] === s[it.key]); b.disabled = !host;
    });
    document.querySelectorAll('.set-grid.gen .rng').forEach(w => {
      const it = gm.settings[+w.dataset.si], v = Array.isArray(s[it.key]) ? s[it.key] : [it.min, it.max];
      const [ia, ib] = w.querySelectorAll('input');
      if (!w.dataset.busy || !host) { ia.value = v[0]; ib.value = v[1]; }
      ia.disabled = ib.disabled = !host;
      rangePaint(w, it, +ia.value, +ib.value, s.austro);
    });
    document.querySelectorAll('.set-grid.gen [data-pi]').forEach(b => {
      const it = gm.settings[+b.dataset.si], p = it.presets[+b.dataset.pi][1], v = s[it.key] || [];
      b.classList.toggle('on', p[0] === v[0] && p[1] === v[1]); b.disabled = !host;
    });
  }
  const present = r.members.filter(m => m.online).length;
  const enough = present >= gm.minPlayers;
  // Bots hinzufügen (nur Host, nur wenn das Spiel Bots kann und noch Platz ist)
  const bb = $('#botbar');
  const full = present >= gm.maxPlayers;
  let bhtml = '';
  if (host && gm.bots) {
    S.botLevel = S.botLevel || localStorage.getItem('botLevel') || 'medium';
    // Schwierigkeit nur, wo sie einen Unterschied macht (nicht bei Ludo)
    if (gm.botLevels !== false) bhtml += `<div class="seg sm">${BOT_LV.map(([k, l]) => `<button data-blv="${k}" class="${S.botLevel === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    bhtml += `
      <button class="btn sm addbot" data-addbot="1" ${full ? 'disabled' : ''}>${icon('ui-bot')}${full ? 'Alle Plätze belegt' : 'Bot hinzufügen'}</button>`;
  }
  if (gm.local) bhtml += `<button class="btn sm addlocal" data-addlocal="1" ${full ? 'disabled' : ''}>${icon('ui-phone')}Spieler an diesem Gerät</button>`;
  if (bb.dataset.html !== bhtml) { bb.innerHTML = bhtml; bb.dataset.html = bhtml; }
  bb.style.display = bhtml ? '' : 'none';
  $('#startBtn').disabled = !enough;
  $('#startBtn').textContent = enough ? 'Spiel starten' : `Warte auf ${gm.minPlayers - present} ${gm.minPlayers - present === 1 ? 'Mitspieler' : 'Mitspieler'}…`;
  $('#startBtn').style.display = host ? '' : 'none';
  $('#closeRoomBtn').style.display = host ? '' : 'none';
  $('#waiting').style.display = host ? 'none' : '';
  renderChat($('#chatLog'), r.chat.map(c => ({ ...c, chat: !c.sys })), null);
};

/* ================= Chat/Log ================= */
function bindChat() {
  $('#chatForm').onsubmit = e => {
    e.preventDefault();
    const i = $('#chatIn'); const v = i.value.trim(); if (!v) return;
    send({ t: 'chat', text: v, team: !!(S.teamChat && G() && G().teams) }); i.value = '';
  };
  const tb = $('#teamChatBtn');
  if (tb) tb.onclick = () => { S.teamChat = !S.teamChat; tb.classList.toggle('on', S.teamChat); $('#chatIn').placeholder = S.teamChat ? 'Nachricht ans Team…' : 'Nachricht…'; SFX.play('click'); };
}
function renderChat(el, entries, players) {
  const key = entries.length + ':' + (entries.length ? entries[entries.length - 1].ts : 0);
  if (el.dataset.key === key) return;
  const last = entries[entries.length - 1];
  if (el.dataset.key && last && last.chat && last.pid !== S.pid) SFX.play('msg');
  el.dataset.key = key;
  const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
  el.innerHTML = entries.map(e => {
    if (e.chat) return `<div class="le chat ${e.team != null ? 'teammsg' : ''}">${e.team != null ? '<em class="tchip">Team</em>' : ''}<b style="color:${avatarColor(e.name)}">${esc(e.name)}</b><span>${esc(e.m)}</span></div>`;
    if (e.p != null && players && players[e.p]) return `<div class="le"><b style="color:${players[e.p].color}">${esc(players[e.p].name)}</b> ${esc(e.m)}</div>`;
    return `<div class="le sys">${esc(e.m)}</div>`;
  }).join('');
  if (atBottom || !el.dataset.init) el.scrollTop = el.scrollHeight;
  el.dataset.init = '1';
}

/* ================= Spiel ================= */
const vxy = (X, Y) => [X * S3 / 2 * HS, Y * HS / 2];
const hexC = (q, r) => vxy(2 * q + r, 3 * r);
const hexPoly = (k = 1) => CORN.map(([dx, dy]) => { const [x, y] = vxy(dx, dy); return `${(x * k).toFixed(1)},${(y * k).toFixed(1)}`; }).join(' ');

MOUNT.game = () => {
  app.innerHTML = `
  <div class="game">
    <header class="gbar">
      <div class="bar-l"><button class="icon-btn" id="leaveBtn" title="Spiel verlassen">${icon('ui-back')}</button><div class="brand sm">${LOGO}<span>Inselreich</span></div></div>
      <div class="turninfo" id="turnInfo"></div>
      <div class="bar-r"><div class="bankinfo" id="bankInfo"></div><button class="icon-btn" id="sndBtn">${icon(SFX.on ? 'ui-sound' : 'ui-mute')}</button></div>
    </header>
    <aside class="players" id="players"></aside>
    <section class="boardwrap" id="boardWrap">
      <div class="timer"><div id="timerBar"></div></div>
      <svg id="board" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="shine" cx="50%" cy="30%" r="70%"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".55" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#000" stop-opacity=".16"/></radialGradient>
          <filter id="shadow" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="2.5" stdDeviation="1.8" flood-color="#000" flood-opacity=".5"/></filter>
          <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
        </defs>
        <g id="L-water"></g><g id="L-shore"></g><g id="L-tiles"></g><g id="L-dark"></g><g id="L-glow"></g><g id="L-harbors"></g>
        <g id="L-roads"></g><g id="L-bld"></g><g id="L-robber"></g><g id="L-hits"></g><g id="L-fx"></g>
      </svg>
      <div class="bank" id="bank"></div>
      <div class="dice" id="dice"><div class="die" id="d1"></div><div class="die" id="d2"></div></div>
      <div class="hint" id="hint"></div>
      <div class="offer" id="offer"></div>
      <div class="zoomctl">
        <button class="icon-btn" data-zoom="in">${icon('ui-plus')}</button><button class="icon-btn" data-zoom="out">${icon('ui-minus')}</button><button class="icon-btn" data-zoom="fit">${icon('ui-fit')}</button>
      </div>
    </section>
    <aside class="side">
      <div class="log" id="log"></div>
      <form id="chatForm" class="chat-form"><button type="button" class="team-chat" id="teamChatBtn" title="Nur an dein Team">Team</button><input id="chatIn" maxlength="200" placeholder="Nachricht…" autocomplete="off"><button class="icon-btn">${icon('ui-send')}</button></form>
    </aside>
    <footer class="handbar">
      <div class="hand" id="hand"></div>
      <div class="devs" id="devs"></div>
      <div class="actions" id="actions"></div>
    </footer>
    <div id="modal"></div>
  </div>`;
  S.boardId = null; S.prevG = null; S.hitKey = ''; S.prevRes = null; S.prevBank = null;
  S.ifxHide = { e: new Set(), v: new Set() }; S.robAt = null; S.robFrom = null; S.darkH = null;
  bindSound();
  bindChat();
  $('#leaveBtn').onclick = () => {
    const g = G();
    if (g.phase === 'ended' || confirm('Spiel verlassen?')) send({ t: 'leave' });
  };
  bindBoard();
  $('#actions').onclick = onActionClick;
  $('#devs').onclick = onDevClick;
  $('#offer').onclick = onOfferClick;
  // Abkürzungen: Rohstoffkarte antippen = Handel mit dieser Karte, Würfel antippen = würfeln
  $('#hand').onclick = e => {
    const c = e.target.closest('.rcard'), g = G(); if (!c || !g) return;
    if (g.me !== g.cur || g.phase !== 'main') { c.classList.remove('nope'); void c.offsetWidth; c.classList.add('nope'); return; }
    SFX.play('click');
    const r = c.dataset.res, give = zero();
    if ((g.res?.[r] || 0) > 0) give[r] = 1;
    const bankOk = (g.res?.[r] || 0) >= (g.ratios?.[r] || 4);
    openModal('trade', { tab: 'p', give, get: zero(), bg: bankOk ? r : null, bget: null });
  };
  $('#dice').onclick = () => { const g = G(); if (g && g.me === g.cur && g.phase === 'roll') { SFX.play('click'); doAct('roll'); } };
  $('#modal').onclick = onModalClick;
  setDie($('#d1'), 1); setDie($('#d2'), 1);
};

function buildBoard(g) {
  const B = g.board;
  S.boardId = g.id;
  const land = new Set(B.hexes.map(h => h.q + ',' + h.r));
  // Wasser + zusätzlicher Ring für einen schönen Rand
  const water = new Map(B.water.map(w => [w.join(','), w]));
  const ring2 = new Map();
  const DIR = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  for (const [q, r] of water.values()) for (const [dq, dr] of DIR) {
    const k = (q + dq) + ',' + (r + dr);
    if (!land.has(k) && !water.has(k)) ring2.set(k, [q + dq, r + dr]);
  }
  const wpoly = hexPoly(0.96);
  $('#L-water').innerHTML = [...water.values()].map(([q, r]) => { const [x, y] = hexC(q, r); return `<polygon class="wt" transform="translate(${x},${y})" points="${wpoly}"/>`; }).join('')
    + [...ring2.values()].map(([q, r]) => { const [x, y] = hexC(q, r); return `<polygon class="wt far" transform="translate(${x},${y})" points="${wpoly}"/>`; }).join('');
  const full = hexPoly(1);
  $('#L-shore').innerHTML = B.hexes.map(h => { const [x, y] = hexC(h.q, h.r); return `<polygon class="foam" transform="translate(${x},${y})" points="${full}"/>`; }).join('')
    + B.hexes.map(h => { const [x, y] = hexC(h.q, h.r); return `<polygon class="sand" transform="translate(${x},${y})" points="${full}"/>`; }).join('');
  const inner = hexPoly(0.975), shine = hexPoly(0.86);
  $('#L-tiles').innerHTML = B.hexes.map((h, i) => {
    const [x, y] = hexC(h.q, h.r), c = RES_COL[h.res];
    const d = Math.round(Math.hypot(x, y) * 1.6 + Math.random() * 60);
    const deco = h.res === 'desert'
      ? `<use href="#ico-desert" x="-32" y="-36" width="64" height="64"/>`
      : `<use href="#ico-${h.res}" x="-23" y="-52" width="46" height="46"/>`;
    return `<g transform="translate(${x},${y})"><g class="pop" style="animation-delay:${d}ms">
      <polygon points="${inner}" fill="${c[0]}" stroke="${c[1]}" stroke-width="3" stroke-linejoin="round"/>
      <polygon points="${shine}" fill="url(#shine)" stroke="rgba(255,255,255,.18)" stroke-width="1.5"/>
      ${deco}${h.num ? token(h.num) : ''}</g></g>`;
  }).join('');
  const hpts = [];
  $('#L-harbors').innerHTML = B.harbors.map(hb => {
    const [a, b] = B.edges[hb.e];
    const [ax, ay] = vxy(...B.verts[a]), [bx, by] = vxy(...B.verts[b]);
    const hx = B.hexes[hb.h], [cx, cy] = hexC(hx.q, hx.r);
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    const l = Math.hypot(mx - cx, my - cy), dx = (mx - cx) / l, dy = (my - cy) / l;
    const px = mx + dx * 34, py = my + dy * 34;
    hpts.push({ e: hb.e, type: hb.type, x: px, y: py, dx, dy });
    const plank = (vx2, vy2) => `M${px.toFixed(1)},${py.toFixed(1)} L${(px + (vx2 - px) * 0.82).toFixed(1)},${(py + (vy2 - py) * 0.82).toFixed(1)}`;
    const ratio = hb.type === 'any' ? '3:1' : '2:1';
    const inside = hb.type === 'any'
      ? `<circle r="16" fill="#f8f1dc" stroke="#3b2614" stroke-width="2.2"/><text class="hb-t" y="4.5">${ratio}</text>`
      : `<circle r="16" fill="${RES_COL[hb.type][0]}" stroke="#3b2614" stroke-width="2.2"/><use href="#ico-${hb.type}" x="-11" y="-14" width="22" height="22"/><text class="hb-s" y="13">${ratio}</text>`;
    return `<g class="harbor"><path d="${plank(ax, ay)} ${plank(bx, by)}" stroke="#3b2614" stroke-width="8" stroke-linecap="round"/>
      <path d="${plank(ax, ay)} ${plank(bx, by)}" stroke="#a87443" stroke-width="4.5" stroke-linecap="round"/>
      <g transform="translate(${px.toFixed(1)},${py.toFixed(1)})">${inside}</g></g>`;
  }).join('');
  S.harborPts = hpts;
  $('#L-robber').innerHTML = `<g id="robber"><g class="robber-in">
    <ellipse cx="0" cy="16" rx="12" ry="4.5" fill="rgba(0,0,0,.4)"/>
    <path d="M-10 15 Q-11 -1 -4.5 -4 A7.5 7.5 0 1 1 4.5 -4 Q11 -1 10 15Z" fill="#262a33" stroke="#0d0f13" stroke-width="1.6"/>
    <ellipse cx="-3" cy="-13" rx="2.2" ry="3" fill="rgba(255,255,255,.22)"/></g></g>`;
  // Ansicht anpassen
  const all = [...B.hexes.map(h => [h.q, h.r]), ...water.values()].map(([q, r]) => hexC(q, r));
  const xs = all.map(p => p[0]), ys = all.map(p => p[1]);
  const x0 = Math.min(...xs) - HS * 0.6, y0 = Math.min(...ys) - HS * 0.6;
  S.home = { x: x0, y: y0, w: Math.max(...xs) - x0 + HS * 0.6, h: Math.max(...ys) - y0 + HS * 0.6 };
  S.vb = { ...S.home };
  setVB();
  S.darkH = null;
}
function token(n) {
  const red = n === 6 || n === 8, pips = 6 - Math.abs(7 - n);
  let dots = '';
  for (let k = 0; k < pips; k++) dots += `<circle cx="${((k - (pips - 1) / 2) * 4.4).toFixed(1)}" cy="9.5" r="1.6"/>`;
  return `<g class="tok${red ? ' red' : ''}" data-num="${n}" transform="translate(0,14)"><g class="tok-in">
    <circle r="17.5" class="tok-bg"/><text y="3.5">${n}</text><g class="pips">${dots}</g></g></g>`;
}
function setVB() { const v = S.vb; $('#board').setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`); }
function svgPoint(cx, cy) {
  const svg = $('#board'), m = svg.getScreenCTM();
  if (!m) return { x: 0, y: 0 };
  const p = new DOMPoint(cx, cy).matrixTransform(m.inverse());
  return { x: p.x, y: p.y };
}
function zoomAt(cx, cy, k) {
  const v = S.vb, p = svgPoint(cx, cy);
  const w = Math.max(S.home.w * 0.3, Math.min(S.home.w * 2.2, v.w * k)), s = w / v.w;
  v.x = p.x - (p.x - v.x) * s; v.y = p.y - (p.y - v.y) * s; v.w = w; v.h *= s;
  setVB();
}
function bindBoard() {
  const svg = $('#board');
  svg.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, e.deltaY > 0 ? 1.12 : 1 / 1.12); }, { passive: false });
  let drag = null, pinch = null;
  const pts = new Map(); // aktive Finger/Zeiger
  const twoFinger = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  svg.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) {
      // zweiter Finger: Ziehen beenden, Zwei-Finger-Zoom starten
      drag = null; pinch = twoFinger(); S.dragged = true; svg.classList.add('panning');
    } else if (pts.size === 1 && !pinch) {
      drag = { x: e.clientX, y: e.clientY, vx: S.vb.x, vy: S.vb.y, k: svg.getScreenCTM().a, moved: false };
    }
  });
  window.addEventListener('pointermove', e => {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size >= 2) {
      // Abstand der Finger = Zoom um die Fingermitte, Bewegung der Mitte = Verschieben
      const now = twoFinger();
      if (now.d > 10 && pinch.d > 10) zoomAt(now.x, now.y, pinch.d / now.d);
      const m = svg.getScreenCTM();
      if (m) { S.vb.x -= (now.x - pinch.x) / m.a; S.vb.y -= (now.y - pinch.y) / m.d; setVB(); }
      pinch = now;
      return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 6) { drag.moved = true; S.dragged = true; svg.classList.add('panning'); }
    if (drag.moved) { S.vb.x = drag.vx - dx / drag.k; S.vb.y = drag.vy - dy / drag.k; setVB(); }
  });
  const up = e => {
    pts.delete(e.pointerId);
    if (pinch) {
      // nach dem Zoomen erst wieder ziehen, wenn alle Finger weg sind (sonst springt die Karte)
      if (pts.size === 0) { pinch = null; svg.classList.remove('panning'); setTimeout(() => { S.dragged = false; }, 0); }
      return;
    }
    if (drag && drag.moved) setTimeout(() => { S.dragged = false; }, 0);
    drag = null; svg.classList.remove('panning');
  };
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  svg.addEventListener('click', e => {
    if (S.dragged) return;
    const t = e.target.closest('[data-v],[data-e],[data-h]');
    const g = G(); if (!t || !g) return;
    if (t.dataset.v != null) {
      const v = +t.dataset.v;
      if (g.phase === 'setup') doAct('setupSettlement', { v });
      else doAct(S.mode === 'city' ? 'city' : 'settlement', { v });
      S.mode = null;
    } else if (t.dataset.e != null) {
      const e2 = +t.dataset.e;
      if (g.phase === 'setup') doAct('setupRoad', { e: e2 });
      else doAct('road', { e: e2 });
      if (g.phase === 'main') S.mode = null;
    } else if (t.dataset.h != null) doAct('robber', { h: +t.dataset.h });
  });
  $('.zoomctl').onclick = e => {
    const b = e.target.closest('[data-zoom]'); if (!b) return;
    const r = svg.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (b.dataset.zoom === 'in') zoomAt(cx, cy, 1 / 1.25);
    else if (b.dataset.zoom === 'out') zoomAt(cx, cy, 1.25);
    else { S.vb = { ...S.home }; setVB(); }
  };
}
function vertexXY(g, v) { return vxy(...g.board.verts[v]); }
function robberXY(g) {
  const h = g.board.hexes[g.robber], [x, y] = hexC(h.q, h.r);
  return h.num ? [x - 30, y + 2] : [x, y + 4];
}
function renderPieces(g) {
  const prev = S.prevG && S.prevG.id === g.id ? S.prevG : null;
  const roads = [];
  g.roads.forEach((p, e) => {
    if (p < 0) return;
    const [a, b] = g.board.edges[e];
    const [ax, ay] = vertexXY(g, a), [bx, by] = vertexXY(g, b);
    const k = 0.16, x1 = ax + (bx - ax) * k, y1 = ay + (by - ay) * k, x2 = bx + (ax - bx) * k, y2 = by + (ay - by) * k;
    const isNew = prev && prev.roads[e] !== p;
    const hid = S.ifxHide && S.ifxHide.e.has(e) ? ' style="opacity:0"' : '';
    roads.push(`<g class="piece${isNew ? ' grow' : ''}" data-e="${e}"${hid}><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#14161a" stroke-width="12.5" stroke-linecap="round"/>
      <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${g.players[p].color}" stroke-width="7.5" stroke-linecap="round"/></g>`);
  });
  $('#L-roads').innerHTML = roads.join('');
  const blds = [];
  g.bld.forEach((b, v) => {
    if (!b) return;
    const [x, y] = vertexXY(g, v);
    const pb = prev && prev.bld[v];
    const isNew = prev && (!pb || pb.type !== b.type);
    const sz = b.type === 'city' ? 58 : 46;
    const hid = S.ifxHide && S.ifxHide.v.has(v) ? ' style="opacity:0"' : '';
    blds.push(`<g transform="translate(${x},${y})" data-v="${v}"${hid}><g class="piece${isNew ? ' drop' : ''}">
      <use href="#pc-${b.type}" x="${-sz / 2}" y="${-sz / 2 - 2}" width="${sz}" height="${sz}" style="color:${g.players[b.p].color}" filter="url(#shadow)"/></g></g>`);
  });
  $('#L-bld').innerHTML = blds.join('');
  const [rx, ry] = robberXY(g);
  if (!S.robAt || S.robAt[0] !== rx || S.robAt[1] !== ry) { S.robFrom = S.robAt; S.robAt = [rx, ry]; }
  // Räuberfeld bleibt abgedunkelt
  if (S.darkH !== g.robber) {
    S.darkH = g.robber;
    const hx = g.board.hexes[g.robber], [dx, dy] = hexC(hx.q, hx.r);
    $('#L-dark').innerHTML = `<polygon class="robdark" transform="translate(${dx},${dy})" points="${hexPoly(0.975)}"/>`;
  }
  const rob = $('#robber');
  if (rob) {
    rob.style.transform = `translate(${rx}px,${ry}px)`;
    if (!rob.classList.contains('ready')) { void rob.getBBox(); requestAnimationFrame(() => rob.classList.add('ready')); }
  }
}
function hitsFor(g) {
  if (g.me !== g.cur) return {};
  const val = g.valid || {};
  if (g.phase === 'setup') return g.setupStep === 'settlement' ? { v: val.settlements } : { e: val.roads };
  if (g.phase === 'roadBuilding') return { e: val.roads };
  if (g.phase === 'robber') return { h: g.board.hexes.map((_, i) => i).filter(i => i !== g.robber) };
  if (g.phase === 'main' && S.mode === 'road') return { e: val.roads };
  if (g.phase === 'main' && S.mode === 'settlement') return { v: val.settlements };
  if (g.phase === 'main' && S.mode === 'city') return { v: val.cities, city: true };
  return {};
}
function renderHits(g) {
  const h = hitsFor(g);
  const key = JSON.stringify(h) + g.id;
  if (key === S.hitKey) return;
  S.hitKey = key;
  let out = '';
  if (h.h) {
    const poly = hexPoly(0.9);
    out += h.h.map(i => { const hx = g.board.hexes[i], [x, y] = hexC(hx.q, hx.r); return `<polygon class="hit-h" data-h="${i}" transform="translate(${x},${y})" points="${poly}"/>`; }).join('');
  }
  if (h.e) out += h.e.map(e => {
    const [a, b] = g.board.edges[e], [ax, ay] = vertexXY(g, a), [bx, by] = vertexXY(g, b);
    const k = 0.2;
    return `<line class="hit-e" data-e="${e}" x1="${ax + (bx - ax) * k}" y1="${ay + (by - ay) * k}" x2="${bx + (ax - bx) * k}" y2="${by + (ay - by) * k}"/>`;
  }).join('');
  if (h.v) out += h.v.map(v => { const [x, y] = vertexXY(g, v); return `<circle class="hit-v${h.city ? ' city' : ''}" data-v="${v}" cx="${x}" cy="${y}" r="${h.city ? 17 : 11}"/>`; }).join('');
  $('#L-hits').innerHTML = out;
  $('#board').classList.toggle('picking', !!out);
}

function setDie(el, n) { el.innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => `<i class="${PIPS[n].includes(i) ? 'on' : ''}"></i>`).join(''); }
let rolling = false;
function rollDice(d, cb) {
  const a = $('#d1'), b = $('#d2'); if (!a) return;
  rolling = true;
  $('#dice').classList.add('show', 'rolling');
  SFX.play('dice');
  let n = 0;
  const iv = setInterval(() => {
    setDie(a, 1 + Math.floor(Math.random() * 6)); setDie(b, 1 + Math.floor(Math.random() * 6));
    if (++n >= 9) {
      clearInterval(iv); setDie(a, d[0]); setDie(b, d[1]);
      $('#dice').classList.remove('rolling'); $('#dice').classList.add('landed');
      setTimeout(() => $('#dice').classList.remove('landed'), 400);
      rolling = false; cb && cb();
      const g2 = G(); if (g2) $('#dice').classList.toggle('can', g2.me === g2.cur && g2.phase === 'roll');
    }
  }, 65);
}
function floatChips(g, items) {
  const layer = $('#L-fx'); if (!layer) return;
  items.forEach((it, i) => {
    const [x, y] = vertexXY(g, it.v);
    for (let k = 0; k < it.n; k++) {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      el.setAttribute('transform', `translate(${x + k * 8},${y - 6})`);
      el.innerHTML = `<g class="chip" style="animation-delay:${i * 60 + k * 120}ms"><circle r="13" fill="${RES_COL[it.res][0]}" stroke="#fff" stroke-width="2.5"/><use href="#ico-${it.res}" x="-10" y="-10" width="20" height="20"/></g>`;
      layer.appendChild(el);
      setTimeout(() => el.remove(), 2200 + i * 60);
    }
  });
}
function glowHexes(g, sum) {
  const layer = $('#L-glow'); if (!layer) return;
  const poly = hexPoly(0.95);
  const hs = g.board.hexes.map((h, i) => ({ h, i })).filter(({ h }) => h.num === sum);
  layer.innerHTML = hs.map(({ h, i }) => {
    const [x, y] = hexC(h.q, h.r);
    return `<polygon class="hexglow${i === g.robber ? ' blocked' : ''}" transform="translate(${x},${y})" points="${poly}"/>`;
  }).join('');
  document.querySelectorAll(`#L-tiles .tok[data-num="${sum}"]`).forEach(t => { t.classList.remove('hit'); void t.getBBox(); t.classList.add('hit'); });
  setTimeout(() => { layer.innerHTML = ''; }, 1800);
}

function handleFx(list) {
  const g = G(); if (!g) return;
  if (S.room.gameType !== 'inselreich') return bgFx(list);
  for (const f of list) {
    const pn = f.p != null && g.players[f.p] ? g.players[f.p] : null;
    switch (f.k) {
      case 'dice': {
        const sum = f.d[0] + f.d[1];
        rollDice(f.d, () => {
          glowHexes(g, sum);
          if (sum === 7) { banner('7 – Räuber!', '#ff6b6b'); SFX.play('robber'); }
          else if (f.items.length) {
            if (window.IFX) IFX.harvest(g, f.items, () => floatChips(g, f.items)); else floatChips(g, f.items);
            if (f.items.some(it => it.p === g.me)) setTimeout(() => SFX.play('gain'), 250);
          }
        });
        break;
      }
      case 'prod': floatChips(g, f.items); if (f.p === g.me || f.items.some(it => it.p === g.me)) SFX.play('gain'); break;
      case 'build':
        SFX.play(f.type);
        if (window.IFX) {
          if (f.type === 'road') IFX.road(g, f.e, f.p);
          else if (f.type === 'city') IFX.city(g, f.v, f.p);
          else if (f.type === 'settlement') IFX.settle(g, f.v, f.p);
        }
        break;
      case 'robber': SFX.play('robber'); if (window.IFX) IFX.robber(g, S.robFrom); break;
      case 'steal':
        SFX.play('steal');
        if (window.IFX) IFX.steal(g, f);
        if (f.t === g.me && f.res) toast(`${pn.name} raubt dir 1 ${RES_DE[f.res]}`, 'err');
        else if (f.p === g.me && f.res) toast(`+1 ${RES_DE[f.res]} von ${g.players[f.t].name}`, 'ok');
        break;
      case 'turn':
        if (f.p === g.me) { SFX.play('turn'); banner('Du bist dran!', g.players[g.me].color); }
        break;
      case 'dev': SFX.play('dev'); break;
      case 'devplay':
        SFX.play('devplay'); if (f.p !== g.me) toast(`${pn.name}: ${DEV_INFO[f.type]}`);
        if (window.IFX) { if (f.type === 'knight') IFX.knight(g, f.p); else if (f.type === 'monopoly') IFX.monopoly(g, f); }
        break;
      case 'trade': SFX.play('trade'); if (window.IFX && f.give) IFX.trade(g, f); break;
      case 'offer': if (f.p !== g.me) SFX.play('offer'); break;
      case 'accept': if (g.trade && g.trade.from === g.me) SFX.play('click'); break;
      case 'award': SFX.play('award'); if (window.IFX) IFX.award(g, f); break;
      case 'win': setTimeout(() => { SFX.play('win'); confetti(); }, 300); if (window.IFX) IFX.win(g, f.p); break;
    }
  }
}

UPDATE.game = () => {
  const g = G();
  if (S.boardId !== g.id) buildBoard(g);
  const my = g.me === g.cur;
  if (!my || g.phase !== 'main') S.mode = null;
  renderPieces(g);
  renderHits(g);
  renderTop(g);
  renderPlayers(g);
  renderHand(g);
  renderActions(g);
  renderOffer(g);
  renderHint(g);
  autoModal(g);
  const entries = [...g.log, ...S.room.chat.filter(c => !c.sys).map(c => ({ ...c, chat: true }))].sort((a, b) => a.ts - b.ts).slice(-120);
  renderChat($('#log'), entries, g.players);
  if (!rolling && g.dice) { setDie($('#d1'), g.dice[0]); setDie($('#d2'), g.dice[1]); $('#dice').classList.add('show'); }
  // Würfel direkt antippbar, wenn du würfeln darfst
  const canRoll = g.me === g.cur && g.phase === 'roll';
  $('#dice').classList.toggle('can', canRoll && !rolling);
  if (canRoll && !rolling) $('#dice').classList.add('show');
  // Rohstoffkarten antippbar zum Handeln
  $('#hand').classList.toggle('can-trade', g.me === g.cur && g.phase === 'main');
  const tcb = $('#teamChatBtn'); if (tcb) tcb.style.display = g.teams && g.me >= 0 ? '' : 'none';
  S.prevG =JSON.parse(JSON.stringify({ id: g.id, bld: g.bld, roads: g.roads }));
};

function renderTop(g) {
  const c = g.players[g.cur];
  const my = g.me === g.cur;
  const phaseLbl = { setup: 'Aufbau', roll: 'Würfeln', discard: 'Abwerfen', robber: 'Räuber', steal: 'Räuber', main: 'Bauen & Handeln', roadBuilding: 'Straßenbau', ended: 'Ende' }[g.phase];
  $('#turnInfo').innerHTML = g.phase === 'ended' ? `<span class="ti-name">Spielende</span>` :
    `<span class="ti-dot" style="background:${c.color}"></span><span class="ti-name">${my ? 'Du bist dran' : esc(c.name)}</span><span class="ti-phase">${phaseLbl}</span><span class="ti-time" id="tiTime"></span>`;
  $('#bankInfo').innerHTML = `<span class="ti-target" title="Siegpunkte zum Sieg">${icon('dev-vp')}${g.target}</span>`;
  renderBank(g);
}
function renderBank(g) {
  const el = $('#bank'), prev = S.prevBank;
  const stack = (key, n, c, c2, ico, title, low) => {
    const ch = prev && prev[key] !== n ? (n > prev[key] ? ' up' : ' down') : '';
    const layers = n >= 6 ? 2 : n >= 2 ? 1 : 0;
    return `<div class="bstack${n <= low ? ' low' : ''}${n === 0 ? ' none' : ''}${ch}" data-layers="${layers}" style="--c:${c};--c2:${c2}" title="${title}: ${n}">
      ${ico}<b>${n}</b></div>`;
  };
  el.innerHTML = `<span class="bank-lbl">Bank</span>`
    + RES.map(r => stack(r, g.bank[r], RES_COL[r][0], RES_COL[r][1], resIcon(r), RES_DE[r], 3)).join('')
    + `<span class="bank-sep"></span>`
    + stack('dev', g.deck, '#2a3e6a', '#1b2847', icon('ui-dev', 'ri dev'), 'Entwicklungskarten', 2);
  S.prevBank = { ...g.bank, dev: g.deck };
}
function renderPlayers(g) {
  const tot = {};
  if (g.teams) g.players.forEach(p => { tot[p.team] = (tot[p.team] || 0) + p.vp; });
  const card = (p, i) => {
    const badges = [];
    if (g.lr.p === i) badges.push(`<span class="badge" title="Längste Handelsstraße">${icon('ui-roadlen')}+2</span>`);
    if (g.la.p === i) badges.push(`<span class="badge" title="Größte Rittermacht">${icon('ui-knight')}+2</span>`);
    let status = '';
    if (g.phase === 'discard' && g.discard[i] != null) status = `<span class="pstat warn">wirft ${g.discard[i]} ab…</span>`;
    if (g.trade && g.trade.from !== i) {
      if (g.trade.acc.includes(i)) status = `<span class="pstat ok">${icon('ui-check')} Handel</span>`;
      else if (g.trade.dec.includes(i)) status = `<span class="pstat no">${icon('ui-x')} Handel</span>`;
    }
    return `<div data-p="${i}" class="pcard ${i === g.cur && g.phase !== 'ended' ? 'cur' : ''} ${i === g.me ? 'me' : ''} ${p.online ? '' : 'off'}" style="--pc:${p.color}">
      <div class="pc-top"><span class="pc-color"></span><span class="pc-name">${esc(p.name)}</span>
        ${g.teams ? `<span class="tbadge" style="--tc:${TEAM_COL[p.team % TEAM_COL.length]}">T${p.team + 1}</span>` : ''}
        <span class="pc-vp">${p.vp}</span></div>
      <div class="pc-stats">
        <span title="Rohstoffe" class="${p.cards > 7 ? 'hot' : ''}">${icon('ui-cards')}${p.cards}</span>
        <span title="Entwicklungskarten">${icon('ui-dev')}${p.dev}</span>
        <span title="Ritter">${icon('ui-knight')}${p.knights}</span>
        <span title="Straßenlänge">${icon('ui-roadlen')}${p.roadLen}</span>
      </div>
      ${badges.length || status ? `<div class="pc-badges">${badges.join('')}${status}</div>` : ''}
      ${p.online ? '' : '<span class="offline">offline</span>'}
    </div>`;
  };
  let html = '';
  if (g.teams) {
    const teams = [...new Set(g.players.map(p => p.team))].sort((a, b) => a - b);
    html = teams.map(t => `<div class="pteam" style="--tc:${TEAM_COL[t % TEAM_COL.length]}">
      <div class="pteam-head"><span>Team ${t + 1}</span><b>${tot[t]} / ${g.target}</b></div>
      ${g.players.map((p, i) => p.team === t ? card(p, i) : '').join('')}</div>`).join('');
  } else html = g.players.map(card).join('');
  $('#players').innerHTML = html;
}
function costDots(cost) {
  // Kosten als Rohstoff-Symbole mit Anzahl, z. B. 2× Getreide 3× Erz
  return `<span class="cost">${RES.filter(r => cost[r]).map(r => `<i class="cc" style="--c:${RES_COL[r][0]}" title="${cost[r]} ${RES_DE[r]}"><svg><use href="#ico-${r}"/></svg>${cost[r] > 1 ? `<b>${cost[r]}</b>` : ''}</i>`).join('')}</span>`;
}
function canAfford(g, cost) { return RES.every(r => (g.res?.[r] || 0) >= (cost[r] || 0)); }
function renderHand(g) {
  const res = g.res || zero();
  const prev = S.prevRes;
  $('#hand').innerHTML = RES.map(r => {
    const up = prev && res[r] > prev[r], down = prev && res[r] < prev[r];
    return `<div class="rcard ${res[r] ? '' : 'empty'} ${up ? 'up' : ''} ${down ? 'down' : ''}" data-res="${r}" style="--c:${RES_COL[r][0]};--c2:${RES_COL[r][1]}" title="${RES_DE[r]}">
      <svg class="rc-ico"><use href="#ico-${r}"/></svg><b>${res[r]}</b><span>${RES_DE[r]}</span>
      ${g.ratios && g.ratios[r] < 4 ? `<em>${g.ratios[r]}:1</em>` : ''}</div>`;
  }).join('');
  S.prevRes = { ...res };
  // Entwicklungskarten
  const my = g.me === g.cur;
  const groups = {};
  (g.dev || []).forEach(d => { const x = groups[d.type] || (groups[d.type] = { n: 0, ready: 0 }); x.n++; if (!d.fresh) x.ready++; });
  $('#devs').innerHTML = Object.entries(groups).map(([t, x]) => {
    const phaseOk = t === 'knight' ? (g.phase === 'roll' || g.phase === 'main') : g.phase === 'main';
    const can = t !== 'vp' && my && !g.devPlayed && x.ready > 0 && phaseOk;
    // warum (noch) nicht spielbar?
    const why = t === 'vp' ? '' : !my ? 'Spielbar, wenn du dran bist.' : g.devPlayed ? 'Pro Zug nur eine Karte.' : !x.ready ? 'Gerade gekauft – erst ab deinem nächsten Zug spielbar.' : !phaseOk ? 'Jetzt gerade nicht spielbar.' : '';
    return `<button class="dcard ${t} ${can ? 'can' : 'off'} ${S.devTip === t ? 'tip' : ''}" data-dev="${t}" data-can="${can ? 1 : ''}" data-why="${esc(why)}" aria-label="${DEV_INFO[t]}: ${esc(DEV_TEXT[t])}">
      ${icon('dev-' + t, 'dc-ico')}<span>${DEV_INFO[t]}</span>${x.n > 1 ? `<b>${x.n}</b>` : ''}
      <span class="dtip"><strong>${DEV_INFO[t]}</strong>${DEV_TEXT[t]}${why ? `<em>${why}</em>` : ''}</span></button>`;
  }).join('');
}
function renderActions(g) {
  const my = g.me === g.cur, el = $('#actions');
  let html = '';
  if (g.phase === 'ended' || g.me < 0) html = '';
  else {
    // Baumenü ist immer da – grau, wenn gerade nicht möglich; leuchtet, wenn du es dir leisten kannst
    const main = my && g.phase === 'main';
    const v = g.valid || {}, pc = g.players[g.me].pieces;
    const costText = c => RES.filter(r => c[r]).map(r => c[r] + ' ' + RES_DE[r]).join(', ');
    const b = (k, label, can, ok) => `<button class="build ${S.mode === k ? 'on' : ''} ${can ? 'can' : ''}" data-build="${k}" ${ok ? '' : 'disabled'} title="${label}: ${costText(COST[k])}">
      ${icon('pc-' + (k === 'dev' ? 'dev' : k), 'b-ico')}<span>${label}</span>${costDots(COST[k])}</button>`;
    const aff = k => canAfford(g, COST[k]);
    const c = g.players[g.cur];
    const status = my ? '' : `<div class="waitbox"><span class="ti-dot" style="background:${c.color}"></span>${esc(c.name)} ist dran</div>`;
    const mainBtn = my && g.phase === 'roll' ? `<button class="btn primary roll" data-a="roll">Würfeln</button>`
      : my && (g.phase === 'main' || g.phase === 'roadBuilding') ? `<button class="btn primary end" data-a="end">Zug beenden</button>`
      : `<button class="btn primary end" disabled>Zug beenden</button>`;
    html = `${status}<div class="builds">
      ${b('road', 'Straße', aff('road') && pc.road > 0, main && aff('road') && pc.road > 0 && v.roads?.length)}
      ${b('settlement', 'Siedlung', aff('settlement') && pc.settlement > 0, main && aff('settlement') && pc.settlement > 0 && v.settlements?.length)}
      ${b('city', 'Stadt', aff('city') && pc.city > 0, main && aff('city') && pc.city > 0 && v.cities?.length)}
      ${b('dev', 'Karte', aff('dev') && g.deck > 0, main && aff('dev') && g.deck > 0)}
      <button class="build trade" data-a="trade" ${main ? '' : 'disabled'}>${icon('ui-trade', 'b-ico')}<span>Handel</span></button>
    </div>${mainBtn}`;
  }
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
}
function onActionClick(e) {
  const g = G();
  const bb = e.target.closest('[data-build]');
  if (bb) {
    SFX.play('click');
    const k = bb.dataset.build;
    if (k === 'dev') { doAct('buyDev'); return; }
    S.mode = S.mode === k ? null : k;
    renderActions(g); renderHits(g); renderHint(g);
    return;
  }
  const a = e.target.closest('[data-a]'); if (!a) return;
  SFX.play('click');
  if (a.dataset.a === 'roll') doAct('roll');
  else if (a.dataset.a === 'end') { S.mode = null; doAct('end'); }
  else if (a.dataset.a === 'trade') openModal('trade', { tab: 'p', give: zero(), get: zero(), bg: null, bget: null });
}
function onDevClick(e) {
  const d = e.target.closest('[data-dev]'); if (!d) return;
  const touch = matchMedia('(hover: none)').matches;
  // Am Handy: erster Tipp zeigt, was die Karte macht; zweiter Tipp spielt sie aus
  const setTip = t => { S.devTip = t; document.querySelectorAll('.dcard').forEach(x => x.classList.toggle('tip', x.dataset.dev === t)); };
  if (!d.dataset.can || (touch && S.devTip !== d.dataset.dev)) {
    setTip(S.devTip === d.dataset.dev ? null : d.dataset.dev);
    clearTimeout(S.devTipT); S.devTipT = setTimeout(() => setTip(null), 5000);
    return;
  }
  setTip(null);
  SFX.play('click');
  const t = d.dataset.dev;
  if (t === 'plenty') openModal('plenty', { pick: zero() });
  else if (t === 'monopoly') openModal('monopoly', {});
  else doAct('playDev', { type: t });
}
function renderHint(g) {
  const my = g.me === g.cur;
  let t = '';
  if (my) {
    if (g.phase === 'setup') t = g.setupStep === 'settlement' ? 'Setze eine Siedlung' : 'Setze eine Straße';
    else if (g.phase === 'robber') t = 'Versetze den Räuber';
    else if (g.phase === 'roadBuilding') t = `Noch ${g.freeRoads} ${g.freeRoads === 1 ? 'Straße' : 'Straßen'}`;
    else if (g.phase === 'discard') t = 'Warten auf Abwurf…';
    else if (S.mode) t = { road: 'Straße platzieren', settlement: 'Siedlung platzieren', city: 'Siedlung zur Stadt ausbauen' }[S.mode];
  } else if (g.phase === 'setup' || g.phase === 'robber' || g.phase === 'steal') {
    t = `${g.players[g.cur].name} ${g.phase === 'setup' ? 'baut auf…' : 'versetzt den Räuber…'}`;
  }
  const h = $('#hint');
  h.textContent = t; h.classList.toggle('show', !!t);
}
function resList(r) {
  return RES.filter(k => r[k]).map(k => `<span class="rchip" style="--c:${RES_COL[k][0]}">${resIcon(k)}${r[k]}</span>`).join('');
}
function renderOffer(g) {
  const el = $('#offer'), t = g.trade;
  let html = '';
  if (t && g.phase === 'main') {
    if (t.from === g.me) {
      const others = g.players.map((p, i) => ({ p, i })).filter(x => x.i !== g.me);
      html = `<div class="offer-card mine">
        <div class="of-row"><span class="of-l">Du gibst</span>${resList(t.give)}</div>
        <div class="of-row"><span class="of-l">Du willst</span>${resList(t.get)}</div>
        <div class="of-resp">${others.map(({ p, i }) => {
          if (t.acc.includes(i)) return `<button class="btn ok sm" data-confirm="${i}"><i class="pdot" style="background:${p.color}"></i>${esc(p.name)} ${icon('ui-check')}</button>`;
          if (t.dec.includes(i)) return `<span class="resp no"><i class="pdot" style="background:${p.color}"></i>${esc(p.name)}</span>`;
          return `<span class="resp wait"><i class="pdot" style="background:${p.color}"></i>${esc(p.name)}</span>`;
        }).join('')}</div>
        <button class="btn ghost sm" data-cancel="1">Zurückziehen</button></div>`;
    } else if (g.me >= 0) {
      const from = g.players[t.from];
      const mateBlock = g.teams && g.players[t.from].team === g.players[g.me].team && sumRes(t.give) !== sumRes(t.get);
      const canPay = RES.every(r => (g.res[r] || 0) >= (t.get[r] || 0)) && !mateBlock;
      const acc = t.acc.includes(g.me), dec = t.dec.includes(g.me);
      html = `<div class="offer-card">
        <div class="of-head"><i class="pdot" style="background:${from.color}"></i><b>${esc(from.name)}</b> bietet</div>
        <div class="of-row"><span class="of-l">Du bekommst</span>${resList(t.give)}</div>
        <div class="of-row"><span class="of-l">Du gibst</span>${resList(t.get)}</div>
        <div class="of-btns">
          <button class="btn ok sm ${acc ? 'on' : ''}" data-resp="1" ${canPay ? '' : 'disabled'}>${icon('ui-check')}Annehmen</button>
          <button class="btn no sm ${dec ? 'on' : ''}" data-resp="0">${icon('ui-x')}Ablehnen</button></div>${mateBlock ? '<div class="of-note">Im Team nur 1:1 – gleich viele Karten hin wie her</div>' : ''}</div>`;
    }
  }
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
}
function onOfferClick(e) {
  const c = e.target.closest('[data-confirm]'); if (c) { doAct('confirm', { to: +c.dataset.confirm }); return; }
  if (e.target.closest('[data-cancel]')) { SFX.play('click'); doAct('cancelTrade'); return; }
  const r = e.target.closest('[data-resp]'); if (r) { SFX.play('click'); doAct('respond', { ok: r.dataset.resp === '1' }); }
}

/* ================= Dialoge ================= */
function openModal(type, data) { S.modal = { type, ...data }; renderModal(); }
function closeModal() { S.modal = null; renderModal(); }
function autoModal(g) {
  const my = g.me === g.cur, m = S.modal;
  if (g.phase === 'ended') { if (!m || m.type !== 'win') openModal('win', {}); else renderModal(); return; }
  if (g.phase === 'discard' && g.discard[g.me] != null) { if (!m || m.type !== 'discard') openModal('discard', { d: zero() }); else renderModal(); return; }
  if (g.phase === 'steal' && my) { if (!m || m.type !== 'steal') openModal('steal', {}); return; }
  if (m && ['discard', 'steal', 'win'].includes(m.type)) { closeModal(); return; }
  if (m && ['trade', 'plenty', 'monopoly'].includes(m.type) && (!my || g.phase !== 'main')) { closeModal(); return; }
  if (m && m.type === 'trade') renderModal();
}
// own: eigene Karten – wird als „hast N“ auf der Karte angezeigt
function stepRow(row, vals, max, own) {
  return `<div class="steps">${RES.map(r => `<div class="step" style="--c:${RES_COL[r][0]};--c2:${RES_COL[r][1]}">
    <button class="sc" data-m="inc" data-row="${row}" data-res="${r}" ${max && (vals[r] || 0) >= max[r] ? 'disabled' : ''}>${resIcon(r)}<b>${vals[r] || 0}</b>${own ? `<em class="own">hast ${own[r] || 0}</em>` : ''}</button>
    <button class="mini" data-m="dec" data-row="${row}" data-res="${r}" ${vals[r] ? '' : 'disabled'}>${icon('ui-minus')}</button></div>`).join('')}</div>`;
}
const MODALS = {
  trade(g, m) {
    const tabs = `<div class="tabs"><button data-m="tab" data-tab="p" class="${m.tab === 'p' ? 'on' : ''}">Spieler</button><button data-m="tab" data-tab="b" class="${m.tab === 'b' ? 'on' : ''}">Bank</button></div>`;
    if (m.tab === 'p') {
      const ok = sumRes(m.give) > 0 && sumRes(m.get) > 0;
      return `<h2>Handel</h2>${tabs}
        <h4>Du gibst</h4>${stepRow('give', m.give, g.res, g.res)}
        <h4>Du willst</h4>${stepRow('get', m.get, { wood: 19, brick: 19, sheep: 19, wheat: 19, ore: 19 })}
        <div class="m-btns"><button class="btn ghost" data-m="close">Schließen</button><button class="btn primary" data-m="offer" ${ok ? '' : 'disabled'}>Anbieten</button></div>`;
    }
    const giveBtns = RES.map(r => {
      const n = g.ratios[r], can = g.res[r] >= n;
      return `<button class="bk ${m.bg === r ? 'on' : ''}" data-m="bg" data-res="${r}" ${can ? '' : 'disabled'} style="--c:${RES_COL[r][0]}">${resIcon(r)}<span>${n}:1</span></button>`;
    }).join('');
    const getBtns = RES.map(r => `<button class="bk ${m.bget === r ? 'on' : ''}" data-m="bget" data-res="${r}" ${g.bank[r] > 0 && r !== m.bg ? '' : 'disabled'} style="--c:${RES_COL[r][0]}">${resIcon(r)}<span>${g.bank[r]}</span></button>`).join('');
    const ok = m.bg && m.bget && m.bg !== m.bget && g.res[m.bg] >= g.ratios[m.bg];
    return `<h2>Handel</h2>${tabs}
      <h4>Du gibst</h4><div class="bks">${giveBtns}</div>
      <h4>Du bekommst</h4><div class="bks">${getBtns}</div>
      <div class="m-btns"><button class="btn ghost" data-m="close">Schließen</button><button class="btn primary" data-m="bank" ${ok ? '' : 'disabled'}>Tauschen</button></div>`;
  },
  discard(g, m) {
    const need = g.discard[g.me], n = sumRes(m.d);
    return `<h2>${need} Karten abwerfen</h2>${stepRow('d', m.d, g.res, g.res)}
      <div class="m-btns"><span class="m-count ${n === need ? 'ok' : ''}">${n} / ${need}</span><button class="btn primary" data-m="discard" ${n === need ? '' : 'disabled'}>Abwerfen</button></div>`;
  },
  steal(g) {
    return `<h2>Wen beraubst du?</h2><div class="victims">${g.victims.map(i => {
      const p = g.players[i];
      return `<button class="victim" data-m="steal" data-t="${i}" style="--pc:${p.color}"><i class="pdot"></i><b>${esc(p.name)}</b><span>${icon('ui-cards')}${p.cards}</span></button>`;
    }).join('')}</div>`;
  },
  plenty(g, m) {
    const n = sumRes(m.pick);
    return `<h2>${DEV_INFO.plenty}</h2>${stepRow('pick', m.pick, n >= 2 ? m.pick : null)}
      <div class="m-btns"><button class="btn ghost" data-m="close">Abbrechen</button><button class="btn primary" data-m="plenty" ${n === 2 ? '' : 'disabled'}>Nehmen</button></div>`;
  },
  monopoly() {
    return `<h2>${DEV_INFO.monopoly}</h2><div class="bks">${RES.map(r => `<button class="bk" data-m="mono" data-res="${r}" style="--c:${RES_COL[r][0]}">${resIcon(r)}<span>${RES_DE[r]}</span></button>`).join('')}</div>
      <div class="m-btns"><button class="btn ghost" data-m="close">Abbrechen</button></div>`;
  },
  win(g) {
    const w = g.winner, wp = g.players[w.p];
    const title = g.teams ? `Team ${w.team + 1} gewinnt!` : `${esc(wp.name)} gewinnt!`;
    const rank = g.players.map((p, i) => ({ ...p, i })).sort((a, b) => b.vp - a.vp);
    return `<div class="win-crown" style="color:${g.teams ? TEAM_COL[w.team % TEAM_COL.length] : wp.color}">${icon('ui-crown')}</div><h1 class="win-title">${title}</h1>
      <div class="ranking">${rank.map((p, k) => `<div class="rk ${p.i === w.p || (g.teams && p.team === w.team) ? 'w' : ''}"><span class="rk-n">${k + 1}</span><i class="pdot" style="background:${p.color}"></i><span class="rk-name">${esc(p.name)}</span>${g.teams ? `<span class="tbadge" style="--tc:${TEAM_COL[p.team % TEAM_COL.length]}">T${p.team + 1}</span>` : ''}<b>${p.vp}</b></div>`).join('')}</div>
      <div class="m-btns"><button class="btn ghost" data-m="hub">Spielhalle</button><button class="btn primary" data-m="lobby">Zurück zur Lobby</button></div>`;
  },
};
function renderModal() {
  const el = $('#modal'); if (!el) return;
  const m = S.modal, g = G();
  if (!m || !g) { el.className = ''; el.innerHTML = ''; return; }
  const html = `<div class="modal-back"></div><div class="modal ${m.type}">${MODALS[m.type](g, m)}</div>`;
  const fresh = !el.classList.contains('show');
  // Beim Abwerfen bleiben Spielfeld und Rohstoffleiste klar sichtbar
  el.className = 'show' + (m.type === 'discard' ? ' clear' : '') + (fresh ? ' enter' : '');
  el.innerHTML = html;
}
function onModalClick(e) {
  const m = S.modal, g = G(); if (!m || !g) return;
  if (e.target.classList.contains('modal-back')) { if (['trade', 'plenty', 'monopoly'].includes(m.type)) closeModal(); return; }
  const b = e.target.closest('[data-m]'); if (!b || b.disabled) return;
  SFX.play('click');
  const k = b.dataset.m, r = b.dataset.res;
  switch (k) {
    case 'inc': m[b.dataset.row][r] = (m[b.dataset.row][r] || 0) + 1; break;
    case 'dec': m[b.dataset.row][r] = Math.max(0, (m[b.dataset.row][r] || 0) - 1); break;
    case 'tab': m.tab = b.dataset.tab; break;
    case 'close': closeModal(); return;
    case 'offer': doAct('offer', { give: m.give, get: m.get }); closeModal(); return;
    case 'bg': m.bg = r; if (m.bget === r) m.bget = null; break;
    case 'bget': m.bget = r; break;
    case 'bank': doAct('bank', { give: m.bg, get: m.bget }); break;
    case 'discard': doAct('discard', { res: m.d }); return;
    case 'steal': doAct('steal', { to: +b.dataset.t }); return;
    case 'plenty': {
      const picks = RES.flatMap(x => Array(m.pick[x]).fill(x));
      doAct('playDev', { type: 'plenty', r1: picks[0], r2: picks[1] }); closeModal(); return;
    }
    case 'mono': doAct('playDev', { type: 'monopoly', res: r }); closeModal(); return;
    case 'lobby': send({ t: 'backToLobby' }); return;
    case 'hub': S.view = 'hub'; saveView(); send({ t: 'leave' }); return;
  }
  renderModal();
}

/* ================= Timer ================= */
setInterval(() => {
  const g = G();
  const bar = $('#timerBar');
  if (!g || !bar) return;
  if (!g.deadline || g.phase === 'ended') { bar.style.width = '0%'; const t = $('#tiTime'); if (t) t.textContent = ''; return; }
  const rem = g.deadline - now();
  if (S.dlSeen !== g.deadline) { S.dlSeen = g.deadline; S.dlTotal = Math.max(rem, 1000); }
  const pct = Math.max(0, Math.min(1, rem / S.dlTotal));
  bar.style.width = (pct * 100) + '%';
  bar.classList.toggle('low', rem < 10000);
  const sec = Math.max(0, Math.ceil(rem / 1000));
  const t = $('#tiTime');
  if (t) { t.textContent = sec >= 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : sec + 's'; t.classList.toggle('low', rem < 10000); }
  const mine = (g.phase === 'discard' && g.discard[g.me] != null) || (g.phase !== 'discard' && g.me === g.cur);
  if (mine && sec <= 5 && sec > 0 && sec !== S.lastTickSec) { S.lastTickSec = sec; SFX.play('tick'); }
}, 200);

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (S.modal && ['trade', 'plenty', 'monopoly'].includes(S.modal.type)) closeModal();
    else if (S.mode) { S.mode = null; const g = G(); if (g) { renderActions(g); renderHits(g); renderHint(g); } }
  }
});
setInterval(() => { if (S.screen === 'hub') updateIdeas(); }, 60000);
connect();
