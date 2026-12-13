'use strict';
/* Ohrwurm – Hits raten, direkt in der Spielhalle.
   Nutzt die globalen Helfer aus app.js (S, G, $, esc, icon, doAct, send, SFX, LOGO, now …) */

GAME_ART.ohrwurm = () => `<svg class="mprev" viewBox="0 0 100 100">
  <defs><linearGradient id="owg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd06e"/><stop offset="1" stop-color="#f0a42a"/></linearGradient></defs>
  <rect x="8" y="8" width="84" height="84" rx="24" fill="url(#owg)"/>
  <path d="M28 58v-8a22 22 0 0 1 44 0v8" fill="none" stroke="#3a2400" stroke-width="6" stroke-linecap="round"/>
  <rect x="22" y="54" width="14" height="22" rx="6" fill="#3a2400"/><rect x="64" y="54" width="14" height="22" rx="6" fill="#3a2400"/>
</svg>`;

const OW = {
  audio: new Audio(), url: '', local: { round: -1, editing: true, last: null, help: false },
  PLAY: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>',
  PAUSE: '<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z" fill="currentColor"/></svg>',
};
BG.ohrwurm = {
  fx(f, g) {
    if (f.k === 'song') SFX.play('turn');
    if (f.k === 'reveal') SFX.play('award');
    if (f.k === 'guessed' && f.p !== g.me) SFX.play('msg');
  },
};
const owWords = t => { const n = String(t || '').split(/\s+/).filter(Boolean).length; return n === 1 ? '1 Wort' : n + ' Wörter'; };
const owFmt = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const owPts = r => {
  const P = G().pts;
  return !r ? 0 : r.m === 'sing' ? (r.on ? r.p : 0) : r.m === 'choice' ? (r.c ? P.choice : 0) : r.m === 'lyrics' ? (r.t ? P.lyr : 0) + (r.a ? P.artist : 0) : (r.t ? P.title : 0) + (r.a ? P.artist : 0) + r.y;
};

/* ---------- Audio ---------- */
function owSetAudio(url) {
  const a = OW.audio;
  if (url === OW.url) return;
  OW.url = url; a.pause();
  if (url) { a.src = url; a.load(); } else { a.removeAttribute('src'); a.load(); }
  owPlayer();
}
function owToggle() {
  const a = OW.audio;
  if (!OW.url) return;
  if (a.paused) { if (a.ended) a.currentTime = 0; a.play().catch(() => {}); } else a.pause();
}
function owPlayer() {
  const a = OW.audio, playing = !a.paused && !a.ended;
  document.querySelectorAll('.ow-play').forEach(b => {
    const st = playing ? 'pause' : 'play';
    if (b.dataset.st !== st) { b.dataset.st = st; b.innerHTML = playing ? OW.PAUSE : OW.PLAY; }
    b.classList.toggle('on', playing);
  });
  document.querySelectorAll('.ow-eq').forEach(e => e.classList.toggle('on', playing));
  const pct = a.duration ? Math.min(100, a.currentTime / a.duration * 100) : 0;
  document.querySelectorAll('.ow-prog > i').forEach(el => { el.style.width = pct + '%'; });
  document.querySelectorAll('.ow-time').forEach(el => { el.textContent = owFmt(a.currentTime) + ' / ' + owFmt(a.duration || 30); });
  document.querySelectorAll('.ow-volrow').forEach(el => el.classList.toggle('off', a.muted));
}
['play', 'pause', 'ended', 'timeupdate', 'loadedmetadata'].forEach(ev => OW.audio.addEventListener(ev, owPlayer));
// Lautstärke: gemerkt pro Gerät. Am iPhone lässt der Browser sie nicht ändern (nur die Tasten) – dort kein Regler.
OW.vol = Math.min(1, Math.max(0, parseFloat(localStorage.getItem('owVol') ?? '0.8')));
OW.volOk = (() => { try { const a = new Audio(); a.volume = 0.5; return a.volume === 0.5 && !/iPhone|iPad|iPod/.test(navigator.userAgent); } catch { return false; } })();
function owApplyVol() { OW.audio.volume = OW.vol; OW.audio.muted = !SFX.on; }
owApplyVol();

/* ---------- Rahmen ---------- */
MOUNT.ow = () => {
  app.innerHTML = `
  <header class="ow-head"><div class="ow-top">
      <button class="icon-btn" id="leaveBtn" title="Spiel verlassen">${icon('ui-back')}</button>
      <div class="brand sm">${GAME_ART.ohrwurm()}<span>Ohrwurm</span></div>
      <div class="ow-sub" id="owSub"></div>
      <button class="icon-btn" id="sndBtn">${icon(SFX.on ? 'ui-sound' : 'ui-mute')}</button>
  </div></header>
  <div class="ow"><main class="ow-main" id="owMain"></main></div>`;
  bindSound();
  // Stummschalten gilt auch für die Musik
  $('#sndBtn').addEventListener('click', () => { owApplyVol(); owPlayer(); });
  owApplyVol();
  $('#leaveBtn').onclick = () => { const g = G(); if (g.phase === 'ended' || g.me < 0 || confirm('Spiel verlassen? Du kannst über die Lobby-Liste wieder rein.')) { owSetAudio(''); send({ t: 'leave' }); } };
  const main = $('#owMain');
  main.onclick = owClick;
  main.oninput = e => {
    if (e.target.id === 'gYear') $('#gYearOut').textContent = e.target.value;
    if (e.target.id === 'gText') {   // Zwischenstand mitschicken, damit nichts verloren geht
      $('#gTextN').textContent = owWords(e.target.value);
      clearTimeout(OW.dt); const v = e.target.value, r = G().round; OW.dt = setTimeout(() => doAct('draft', { text: v, r }), 1200);
    }
    if (e.target.classList.contains('ow-vol')) {
      OW.vol = +e.target.value; localStorage.setItem('owVol', OW.vol);
      if (!SFX.on && OW.vol > 0) { SFX.toggle(); $('#sndBtn').innerHTML = icon('ui-sound'); } // Regler hochziehen hebt Stumm auf
      owApplyVol(); owPlayer();
    }
  };
  main.onkeydown = e => {
    if (e.key !== 'Enter') return;
    if (e.target.id === 'gTitle') { e.preventDefault(); $('#gArtist').focus(); } else if (e.target.id === 'gArtist') e.target.blur();
  };
  OW.key = null;
};
UPDATE.ow = () => {
  const g = G();
  if (g.round !== OW.local.round || g.id !== OW.local.id) OW.local = { id: g.id, round: g.round, editing: true, last: null, help: false };
  if (g.mine && !OW.local.last) { OW.local.last = g.mine; OW.local.editing = false; }
  const canPlay = g.host || g.settings.audio === 'all';
  owSetAudio(g.song && g.song.url && canPlay && g.phase !== 'ended' ? g.song.url : '');
  $('#owSub').textContent = g.phase === 'ended' ? 'Spielende' : g.round ? `Runde ${g.round} · Ziel ${g.settings.target}` : 'Start';
  const key = [g.id, g.phase, g.round, OW.local.editing, !!OW.local.last, OW.local.help, g.me].join('|');
  const main = $('#owMain');
  if (key === OW.key && g.phase === 'round' && $('#owStatus')) { $('#owStatus').innerHTML = owStatus(g); owTimer(); return owPlayer(); }
  OW.key = key;
  main.innerHTML = ({ loading: owLoading, loadfail: owLoadfail, round: owRound, reveal: owReveal, ended: owEnd }[g.phase] || owLoading)(g);
  owPlayer(); owTimer();
};
function owTimer() {
  clearInterval(OW.tm);
  const g = G(), el = $('#owClock');
  if (!el || !g.deadline) return;
  const upd = () => { const s = Math.max(0, Math.ceil((g.deadline - now()) / 1000)); el.textContent = s + 's'; el.classList.toggle('low', s <= 10); };
  upd(); OW.tm = setInterval(upd, 250);
}

/* ---------- Bildschirme ---------- */
function owScores(g) {
  const t = g.settings.target;
  const list = g.players.map((p, i) => ({ ...p, i })).sort((a, b) => b.score - a.score);
  return `<section class="card ow-card"><h3>Punktestand <span class="muted">Ziel ${t}</span></h3>
    ${list.map((p, n) => `<div class="ow-sc ${p.i === g.me ? 'me' : ''}">
      <span class="ow-sc-n">${n + 1}. ${esc(p.name)}${p.online ? '' : ' <span class="muted">(offline)</span>'}</span>
      <span class="ow-bar"><i style="width:${Math.min(100, p.score / t * 100)}%;background:${p.color}"></i></span><b>${p.score}</b></div>`).join('')}
  </section>`;
}
function owLoading(g) {
  return `<section class="card ow-card center"><div class="ow-spin"></div><p>Nächster Hit wird ausgesucht…</p></section>${owScores(g)}`;
}
function owLoadfail(g) {
  return `<section class="card ow-card center"><p>Es konnte kein Song geladen werden.</p>
    ${g.host ? `<button class="btn primary" data-ow="retry">Nochmal versuchen</button>` : '<p class="muted">Warte auf den Host…</p>'}</section>`;
}
function owPlayerHTML() {
  return `<div class="ow-pl">
    <button class="ow-play" data-ow="play" aria-label="Abspielen">${OW.PLAY}</button>
    <div class="ow-pl-i"><div class="ow-eq"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="ow-prog"><i></i></div><div class="ow-time">0:00 / 0:30</div></div>
    <button class="icon-btn" data-ow="replay" aria-label="Von vorne">⟲</button>
  </div>
  ${OW.volOk ? `<label class="ow-volrow"><span class="ow-volico">${icon('ui-sound')}</span><input type="range" class="ow-vol" min="0" max="1" step="0.05" value="${OW.vol}" aria-label="Lautstärke"></label>` : ''}`;
}
function owStatus(g) {
  const on = g.players.filter(p => p.online);
  const n = on.filter(p => p.guessed).length;
  return `<section class="card ow-card"><h3>Tipps <span class="pill">${n}/${on.length}</span></h3>
    <div class="ow-chips">${on.map(p => `<span class="ow-chip ${p.guessed ? 'ok' : ''}">${p.guessed ? '✓' : '…'} ${esc(p.name)}</span>`).join('')}</div></section>
  ${g.host ? `<div class="ow-row"><button class="btn" data-ow="reveal">Auflösen</button><button class="btn ghost" data-ow="skip">Überspringen</button></div>` : ''}
  ${owScores(g)}`;
}
function owRound(g) {
  const L = OW.local, P = g.pts, lyr = g.song.mode === 'lyrics';
  const last = L.last, showForm = g.me >= 0 && (!last || L.editing);
  const [from, to] = g.settings.era, mid = Math.round((from + to) / 2), yr = last && last.year ? last.year : mid;
  const clock = g.deadline ? `<span class="ow-clock" id="owClock"></span>` : '';
  let top, form;
  if (g.song.mode === 'sing') {
    top = `<section class="card ow-card"><h3>Hör zu und schreib den Text ${clock}</h3>${g.host || g.settings.audio === 'all' ? owPlayerHTML()
      : `<div class="ow-remote"><div class="ow-eq on"><i></i><i></i><i></i><i></i><i></i></div>Die Musik läuft am Handy vom Host</div>`}</section>`;
    const txt = last ? last.text || '' : g.draft || '';
    form = `<section class="card ow-card">
      <label class="ow-lbl" for="gText">Was wird gesungen? <span class="muted">je ${P.words} Wörter +1 · max +${P.max}</span></label>
      <textarea class="ow-in ow-text" id="gText" placeholder="Schreib die Zeilen, die du hörst – Reihenfolge zählt, Tippfehler sind ok" autocomplete="off" autocorrect="off" spellcheck="false">${esc(txt)}</textarea>
      <div class="ow-tn muted" id="gTextN">${owWords(txt)}</div>
      <button class="btn primary big ow-wide" data-ow="guess">Text abgeben</button></section>`;
  } else if (lyr) {
    top = `<section class="card ow-card ow-lyr"><h3>Aus welchem Song ist das? ${clock}</h3><blockquote>${(g.song.lyr || []).map(esc).join('<br>')}</blockquote></section>`;
    form = L.help ? `<section class="card ow-card"><h3>Wähl eine Antwort <span class="muted">richtig +${P.choice}</span></h3>
        <div class="ow-choices">${(g.song.choices || []).map((c, i) => `<button class="ow-choice ${last && last.choice === i ? 'on' : ''}" data-ow="choose" data-i="${i}"><span>${'ABCD'[i]}</span>${esc(c)}</button>`).join('')}</div>
        <button class="btn ghost sm" data-ow="nohelp">Doch selber tippen (+${P.lyr})</button></section>`
      : `<section class="card ow-card">
        <label class="ow-lbl" for="gTitle">Songtitel <span class="muted">+${P.lyr}</span></label>
        <input class="ow-in" id="gTitle" placeholder="Wie heißt der Song?" value="${esc(last && last.choice < 0 ? last.title : '')}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="next">
        <label class="ow-lbl" for="gArtist">Interpret <span class="muted">+${P.artist}</span></label>
        <input class="ow-in" id="gArtist" placeholder="Wer singt?" value="${esc(last && last.choice < 0 ? last.artist : '')}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done">
        <button class="btn primary big ow-wide" data-ow="guess">Tipp abgeben</button>
        <button class="btn ghost ow-wide" data-ow="help">Keine Ahnung? Auswahl zeigen <span class="muted">(nur +${P.choice})</span></button></section>`;
  } else {
    top = `<section class="card ow-card"><h3>Hör genau hin ${clock}</h3>${g.host || g.settings.audio === 'all' ? owPlayerHTML()
      : `<div class="ow-remote"><div class="ow-eq on"><i></i><i></i><i></i><i></i><i></i></div>Die Musik läuft am Handy vom Host</div>`}</section>`;
    form = `<section class="card ow-card">
      <label class="ow-lbl" for="gTitle">Songtitel <span class="muted">+${P.title}</span></label>
      <input class="ow-in" id="gTitle" placeholder="Wie heißt der Song?" value="${esc(last ? last.title : '')}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="next">
      <label class="ow-lbl" for="gArtist">Interpret <span class="muted">+${P.artist}</span></label>
      <input class="ow-in" id="gArtist" placeholder="Wer singt?" value="${esc(last ? last.artist : '')}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done">
      <label class="ow-lbl" for="gYear">Jahr <span class="muted">genau +3 · ±1 +2 · ±3 +1</span></label>
      <div class="ow-year"><button class="icon-btn" data-ow="ystep" data-d="-1">${icon('ui-minus')}</button><output id="gYearOut">${yr}</output><button class="icon-btn" data-ow="ystep" data-d="1">${icon('ui-plus')}</button></div>
      <input type="range" class="ow-range" id="gYear" min="${from}" max="${to}" value="${yr}">
      <div class="ow-range-l"><span>${from}</span><span>${to}</span></div>
      <button class="btn primary big ow-wide" data-ow="guess">Tipp abgeben</button></section>`;
  }
  const mine = !last ? '' : g.song.mode === 'sing' ? owShort(last.text) : (last.choice >= 0 ? (g.song.choices || [])[last.choice] || '' : [last.title || '—', last.artist || '—', lyr ? '' : last.year].filter(Boolean).join(' · '));
  const done = `<section class="card ow-card center ow-done"><div class="ow-check">✓</div><b>Tipp abgegeben!</b>
    ${last ? `<div class="muted">„${esc(mine)}“</div>` : ''}<button class="btn ghost sm" data-ow="edit">Ändern</button></section>`;
  return `${top}${g.me < 0 ? '' : showForm ? form : done}<div id="owStatus">${owStatus(g)}</div>`;
}
function owTag(g, i, f, on, label) {
  const cls = `ow-tg ${on ? 'y' : 'n'}`;
  return g.host ? `<button class="${cls}" data-ow="toggle" data-i="${i}" data-f="${f}">${label}</button>` : `<span class="${cls}">${label}</span>`;
}
const owShort = (t, n = 90) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n) + '…' : t || '—'; };
// Stelle im echten Songtext, die zum getippten Text passt – getroffene Wörter markiert
function owExcerpt(full, hit) {
  if (!full || !hit || !hit.length) return '<div class="muted ow-ex-none">Keine passende Stelle im Songtext gefunden.</div>';
  const set = new Set(hit), rows = [];
  let n = 0, a = -1, b = -1;
  full.forEach((l, li) => { const ws = l.split(/\s+/); rows.push(ws.map(w => ({ w, k: n++ }))); });
  rows.forEach((ws, li) => { if (ws.some(x => set.has(x.k))) { if (a < 0) a = li; b = li; } });
  return `<blockquote class="ow-ex">${rows.slice(a, Math.min(b, a + 11) + 1).map(ws => ws.map(x => set.has(x.k) ? `<mark>${esc(x.w)}</mark>` : esc(x.w)).join(' ')).join('<br>')}</blockquote>`;
}
function owResult(g, i, gs, r) {
  const s = g.song, P = g.pts;
  if (r.m === 'sing') return `<div class="ow-res-g">„${esc(owShort(gs.text, 140))}“${gs.draft ? ' <span class="muted">(automatisch abgegeben)</span>' : ''}</div>
    ${owExcerpt(s.full, r.hit)}
    <div class="ow-tags">${owTag(g, i, 'w', r.on && r.n > 0, `${r.n} ${r.n === 1 ? 'Wort' : 'Wörter'} richtig` + (r.on && r.p ? ' · +' + r.p : r.on ? '' : ' · ✗'))}</div>`;
  if (r.m === 'choice') return `<div class="ow-res-g">Auswahl: „${esc((s.choices || [])[gs.choice] || '—')}“</div><div class="ow-tags">${owTag(g, i, 'c', r.c, 'Auswahl ' + (r.c ? '+' + P.choice : '✗'))}</div>`;
  if (r.m === 'lyrics') return `<div class="ow-res-g">„${esc(gs.title || '—')}“ · ${esc(gs.artist || '—')}</div>
    <div class="ow-tags">${owTag(g, i, 't', r.t, 'Titel ' + (r.t ? '+' + P.lyr : '✗'))}${owTag(g, i, 'a', r.a, 'Interpret ' + (r.a ? '+' + P.artist : '✗'))}</div>`;
  const d = gs.year - s.y;
  return `<div class="ow-res-g">„${esc(gs.title || '—')}“ · ${esc(gs.artist || '—')} · ${gs.year}</div>
    <div class="ow-tags">${owTag(g, i, 't', r.t, 'Titel ' + (r.t ? '+' + P.title : '✗'))}${owTag(g, i, 'a', r.a, 'Interpret ' + (r.a ? '+' + P.artist : '✗'))}${owTag(g, i, 'y', r.y > 0, 'Jahr ' + (d === 0 ? 'genau!' : (d > 0 ? '+' : '') + d) + (r.y ? ' · +' + r.y : ''))}</div>`;
}
function owSongCard(g) {
  const s = g.song, canPlay = g.host || g.settings.audio === 'all';
  return `<section class="card ow-card ow-reveal">
    ${s.art ? `<img class="ow-cover" src="${esc(s.art)}" alt="">` : `<div class="ow-cover ph">♪</div>`}
    <div class="ow-ryear">${s.y}</div><div class="ow-rtitle">${esc(s.t)}</div><div class="ow-rartist">${esc(s.a)}</div>
    ${s.mode === 'lyrics' && s.lyr ? `<blockquote class="ow-rq">${s.lyr.map(esc).join('<br>')}</blockquote>` : ''}
    ${canPlay && s.url && g.phase !== 'ended' ? `<div class="ow-mini">${owPlayerHTML()}</div>` : ''}
  </section>`;
}
function owReveal(g) {
  const rows = g.players.map((p, i) => ({ p, i, gs: g.guesses[i], r: g.results[i] })).filter(x => x.gs || x.p.online).sort((a, b) => owPts(b.r) - owPts(a.r));
  const won = g.players.some(p => p.score >= g.settings.target);
  return `${owSongCard(g)}
  <section class="card ow-card"><h3>Tipps</h3>
    ${rows.map(({ p, i, gs, r }) => `<div class="ow-res"><div class="ow-res-h"><b style="color:${p.color}">${esc(p.name)}${i === g.me ? ' (du)' : ''}</b><span class="ow-plus ${owPts(r) ? '' : 'zero'}">+${owPts(r)}</span></div>
      ${gs && r ? owResult(g, i, gs, r) : '<div class="muted">kein Tipp</div>'}</div>`).join('') || '<div class="muted">Keine Tipps abgegeben.</div>'}
    ${g.host ? '<div class="muted ow-note">Tipp auf ein Feld, um Punkte zu korrigieren.</div>' : ''}
  </section>
  ${owScores(g)}
  ${g.host ? `<button class="btn primary big ow-wide" data-ow="next">${won ? 'Zum Ergebnis' : 'Nächster Song'}</button>` : '<div class="ow-wait muted">Gleich geht\'s weiter…</div>'}`;
}
function owEnd(g) {
  const top = Math.max(...g.players.map(p => p.score));
  const ws = g.players.filter(p => p.score === top);
  return `<section class="card ow-card center ow-win">
    <div class="win-crown" style="color:${ws.length === 1 ? ws[0].color : '#f5b942'}">${icon('ui-crown')}</div>
    ${g.endMsg ? `<div class="muted">${esc(g.endMsg)}</div>` : ''}
    <h1 class="win-title">${ws.map(p => esc(p.name)).join(' & ')}</h1>
    <div class="muted">${ws.length > 1 ? 'teilen sich den Sieg' : 'gewinnt'} mit ${top} Punkten!</div>
    <div class="ow-row"><button class="btn ghost" data-ow="hub">Spielhalle</button><button class="btn primary" data-ow="lobby">Nochmal</button></div>
  </section>
  ${g.song ? owSongCard(g) : ''}${owScores(g)}`;
}

/* ---------- Klicks ---------- */
function owClick(e) {
  const b = e.target.closest('[data-ow]'); if (!b || b.disabled) return;
  const d = b.dataset, g = G(), L = OW.local;
  switch (d.ow) {
    case 'play': owToggle(); break;
    case 'replay': OW.audio.currentTime = 0; if (OW.audio.paused) owToggle(); break;
    case 'ystep': { const r = $('#gYear'); r.value = Math.min(+r.max, Math.max(+r.min, +r.value + +d.d)); $('#gYearOut').textContent = r.value; break; }
    case 'guess': {
      if (g.song.mode === 'sing') {
        const text = $('#gText').value.trim();
        if (!text && !confirm('Ohne Text abgeben? Dann gibt es keine Punkte.')) return;
        clearTimeout(OW.dt);
        L.last = { text }; L.editing = false;
        SFX.play('click'); doAct('guess', { text }); UPDATE.ow(); break;
      }
      const lyr = g.song.mode === 'lyrics';
      const title = $('#gTitle').value.trim(), artist = $('#gArtist').value.trim(), year = lyr ? 0 : +$('#gYear').value;
      if (!title && !artist && !confirm(lyr ? 'Ohne Titel abgeben? Dann gibt es keine Punkte.' : 'Ohne Titel abgeben? Dann gibt es nur Jahres-Punkte.')) return;
      L.last = { title, artist, year, choice: -1 }; L.editing = false;
      SFX.play('click'); doAct('guess', L.last); UPDATE.ow(); break;
    }
    case 'choose': L.last = { title: '', artist: '', year: 0, choice: +d.i }; L.editing = false; SFX.play('click'); doAct('guess', L.last); UPDATE.ow(); break;
    case 'help': L.help = true; UPDATE.ow(); break;
    case 'nohelp': L.help = false; UPDATE.ow(); break;
    case 'edit': L.editing = true; UPDATE.ow(); break;
    case 'reveal': SFX.play('click'); doAct('reveal'); break;
    case 'skip': if (confirm('Diesen Song überspringen?')) doAct('skip'); break;
    case 'retry': doAct('retry'); break;
    case 'toggle': doAct('toggle', { i: +d.i, f: d.f }); break;
    case 'next': SFX.play('click'); doAct('next'); break;
    case 'lobby': SFX.play('click'); send({ t: 'backToLobby' }); break;
    case 'hub': S.view = 'hub'; saveView(); send({ t: 'leave' }); break;
  }
}
