'use strict';
/* Farbwirbel – Ablege-Kartenspiel. Nutzt den Brettspiel-Rahmen aus boardgames.js */

const FW_COL = { r: '#ff5a5f', y: '#ffc23d', g: '#2fbf8f', b: '#3e8ef7' };
const FW_DE = { r: 'Rot', y: 'Gelb', g: 'Grün', b: 'Blau' };
const FW_ICON = {
  skip: `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="13" fill="none" stroke="currentColor" stroke-width="5"/><path d="M11 29L29 11" stroke="currentColor" stroke-width="5" stroke-linecap="round"/></svg>`,
  rev: `<svg viewBox="0 0 40 40"><path d="M8 16h20l-6-6M32 24H12l6 6" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  swirl: `<svg viewBox="0 0 40 40"><path d="M20 20L20 4A16 16 0 0 1 36 20Z" fill="${FW_COL.r}"/><path d="M20 20L36 20A16 16 0 0 1 20 36Z" fill="${FW_COL.b}"/><path d="M20 20L20 36A16 16 0 0 1 4 20Z" fill="${FW_COL.g}"/><path d="M20 20L4 20A16 16 0 0 1 20 4Z" fill="${FW_COL.y}"/><circle cx="20" cy="20" r="5" fill="#0e2238"/></svg>`,
};
function fwLabel(c, big) {
  if (/^\d$/.test(c.v)) return c.v === '6' || c.v === '9' ? `<u>${c.v}</u>` : c.v;
  if (c.v === 'd2') return '+2';
  if (c.v === 'skip') return FW_ICON.skip;
  if (c.v === 'rev') return FW_ICON.rev;
  if (c.v === 'wild') return big ? FW_ICON.swirl : '★';
  if (c.v === 'w4') return big ? `<span class="fw-w4">${FW_ICON.swirl}<b>+4</b></span>` : '+4';
  return '?';
}
function fwCard(c, extra = '') {
  return `<div class="fw-card ${c.c === 'w' ? 'wild' : ''} ${extra}" style="--fc:${FW_COL[c.c] || '#1b2a44'}" data-id="${c.id}">
    <span class="fw-c tl">${fwLabel(c)}</span><span class="fw-mid"><i>${fwLabel(c, true)}</i></span><span class="fw-c br">${fwLabel(c)}</span></div>`;
}
GAME_ART.farbwirbel = () => `<svg class="mprev" viewBox="0 0 120 100">
  ${[['g', -18, 18], ['b', -6, 30], ['y', 6, 42], ['r', 18, 54]].map(([c, rot, x]) => `<g transform="translate(${x} 18) rotate(${rot} 16 30)"><rect width="34" height="52" rx="6" fill="${FW_COL[c]}" stroke="#fff" stroke-width="2.5"/><rect x="9" y="17" width="16" height="16" rx="3" transform="rotate(45 17 25)" fill="rgba(255,255,255,.9)"/></g>`).join('')}
  <g transform="translate(76 52)"><circle r="17" fill="#0e2238" stroke="#fff" stroke-width="2.5"/>${FW_ICON.swirl.replace('<svg viewBox="0 0 40 40">', '<svg x="-14" y="-14" width="28" height="28" viewBox="0 0 40 40">')}</g></svg>`;

BG.farbwirbel = {
  turnBanner: true,
  mount(stage) {
    stage.innerHTML = `<div class="fw">
      <div class="fw-table">
        <div class="fw-dir" id="fwDir"></div>
        <button class="fw-pile" id="fwDraw"><div class="fw-card back"><span>${FW_ICON.swirl}</span></div><b id="fwDeck"></b></button>
        <div class="fw-discard" id="fwTop"></div>
        <div class="fw-color" id="fwColor"></div>
        <div class="fw-stack" id="fwStack"></div>
      </div>
      <div class="fw-acts" id="fwActs"></div>
      <div class="fw-hand" id="fwHand"></div>
      <div class="fw-pick" id="fwPick"></div>
    </div>`;
    this.pickFor = null; this.topId = null; this.handIds = new Set(); this.handKey = null; this.preCall = false;
    if (!this.onResize) { this.onResize = () => this.fitHand(); window.addEventListener('resize', this.onResize); }
    $('#fwHand').onclick = e => {
      const c = e.target.closest('.fw-card'); const g = G(); if (!c || !g || g.me !== g.cur || g.phase === 'ended') return;
      const id = +c.dataset.id;
      if (!g.playable.includes(id)) { c.classList.remove('nope'); void c.offsetWidth; c.classList.add('nope'); SFX.play('error'); return; }
      const card = g.hand.find(x => x.id === id);
      if (card.c === 'w') { this.pickFor = id; this.drawPick(); return; }
      this.play(id);
    };
    $('#fwPick').onclick = e => {
      const b = e.target.closest('[data-col]');
      if (b && this.pickFor != null) this.play(this.pickFor, b.dataset.col);
      this.pickFor = null; this.drawPick();
    };
    $('#fwDraw').onclick = () => { const g = G(); if (g && g.me === g.cur && g.phase !== 'ended' && g.drawn == null) { SFX.play('click'); doAct('draw'); } };
    $('#fwActs').onclick = e => {
      const b = e.target.closest('[data-fw]'); if (!b) return;
      const k = b.dataset.fw;
      if (k === 'pass') doAct('pass');
      if (k === 'call') { const g = G(); if (g.hand.length === 2 && g.me === g.cur) { this.preCall = true; this.drawActs(g); SFX.play('click'); } else doAct('call'); }
      if (k === 'catch') doAct('catch');
    };
  },
  play(id, color) {
    const g = G();
    const call = this.preCall && g.hand.length === 2;
    doAct('play', { id, color, call });
    this.preCall = false;
  },
  reset() { this.topId = null; this.handIds = new Set(); this.handKey = null; this.pickFor = null; this.preCall = false; },
  drawPick() {
    const el = $('#fwPick');
    if (this.pickFor == null) { el.className = 'fw-pick'; el.innerHTML = ''; return; }
    el.className = 'fw-pick show';
    el.innerHTML = `<div class="fw-pick-in"><b>Welche Farbe?</b><div>${Object.keys(FW_COL).map(c => `<button data-col="${c}" style="--fc:${FW_COL[c]}">${FW_DE[c]}</button>`).join('')}</div></div>`;
  },
  drawActs(g) {
    let h = '';
    const my = g.me === g.cur && g.phase !== 'ended';
    if (my && g.drawn != null) h += `<button class="btn sm" data-fw="pass">Behalten & weiter</button>`;
    if (g.callRule && g.me >= 0 && g.phase !== 'ended') {
      const mine = g.players[g.me];
      if ((g.hand.length === 2 && my) || g.vuln === g.me) h += `<button class="btn primary sm fw-callbtn ${this.preCall ? 'on' : ''}" data-fw="call">${this.preCall ? 'Gerufen ✓' : 'Letzte Karte!'}</button>`;
      if (g.vuln >= 0 && g.vuln !== g.me) h += `<button class="btn no sm fw-catch" data-fw="catch">${esc(g.players[g.vuln].name)} erwischt!</button>`;
      if (mine && mine.called) h += `<span class="fw-called">Letzte Karte!</span>`;
    }
    const el = $('#fwActs');
    if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; }
  },
  update(g) {
    // Ablagestapel
    if (g.top.id !== this.topId) {
      const fresh = this.topId !== null;
      $('#fwTop').innerHTML = fwCard(g.top, fresh ? 'land' : '');
      this.topId = g.top.id;
    }
    $('#fwColor').style.setProperty('--fc', FW_COL[g.color]);
    $('#fwColor').textContent = FW_DE[g.color];
    $('#fwDir').className = 'fw-dir ' + (g.dir === 1 ? 'cw' : 'ccw');
    $('#fwDir').innerHTML = `<svg viewBox="0 0 100 100"><path d="M50 8a42 42 0 1 1-35 19" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="6 6"/><path d="M8 18l7 10 11-5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`;
    $('#fwDeck').textContent = g.deck;
    $('#fwStack').innerHTML = g.stack ? `+${g.stack}` : '';
    $('#fwStack').classList.toggle('show', !!g.stack);
    const my = g.me === g.cur && g.phase !== 'ended';
    $('#fwDraw').classList.toggle('can', my && g.drawn == null);
    // Hand
    const order = { r: 0, y: 1, g: 2, b: 3, w: 4 }, vo = v => /^\d$/.test(v) ? +v : { skip: 10, rev: 11, d2: 12, wild: 13, w4: 14 }[v];
    const hand = [...g.hand].sort((a, b) => order[a.c] - order[b.c] || vo(a.v) - vo(b.v));
    const el = $('#fwHand');
    // Nur neu zeichnen, wenn sich an der eigenen Hand etwas ändert – sonst gehen Tipper verloren
    const key = JSON.stringify([hand.map(c => c.id), my, g.playable, g.drawn]);
    if (key !== this.handKey) {
      this.handKey = key;
      const next = new Set(hand.map(c => c.id));
      el.innerHTML = hand.map(c => fwCard(c, [my && g.playable.includes(c.id) ? 'ok' : my ? 'dim' : '', this.handIds.size && !this.handIds.has(c.id) ? 'new' : '', g.drawn === c.id ? 'drawn' : ''].join(' '))).join('');
      this.handIds = next;
      this.fitHand();
    }
    if (!my) { this.pickFor = null; this.drawPick(); }
    if (g.hand.length !== 2) this.preCall = false;
    this.drawActs(g);
  },
  // Karten so weit überlappen lassen, dass die ganze Hand ins Bild passt
  fitHand() {
    const el = $('#fwHand'); if (!el) return;
    const cards = el.children, n = cards.length; if (!n) return;
    const w = cards[0].getBoundingClientRect().width, avail = el.clientWidth - 24;
    const overlap = n > 1 ? Math.min(w * 0.42, Math.max(0, (n * w - avail) / (n - 1))) : 0;
    el.style.setProperty('--ov', Math.min(overlap, w * 0.78) + 'px');
  },
  hint(g) {
    if (g.stack) return g.playable.length ? `Stapeln oder +${g.stack} ziehen (Stapel antippen)` : `Du musst ${g.stack} Karten ziehen – tippe auf den Stapel`;
    if (g.drawn != null) return 'Gezogene Karte spielen oder behalten';
    return g.playable.length ? 'Leg eine passende Karte' : 'Nichts passt – zieh eine Karte';
  },
  score(p) { return String(p.cards); },
  stat(p) { return p.called ? '<span class="fw-called sm">Letzte Karte!</span>' : `<span>${p.cards === 1 ? 'nur noch 1 Karte!' : p.cards + ' Karten auf der Hand'}</span>`; },
  fx(f, g) {
    if (f.k === 'play') setTimeout(() => SFX.play(['skip', 'rev', 'd2', 'w4'].includes(f.card.v) ? 'devplay' : 'drop'), 40);
    if (f.k === 'draw') SFX.play(f.n > 1 ? 'steal' : 'dev');
    if (f.k === 'call') SFX.play('award');
    if (f.k === 'caught') { SFX.play('robber'); if (f.t === g.me) banner('Erwischt! +2 Karten', '#ff5a5f'); }
    if (f.k === 'shuffle') SFX.play('dice');
  },
};
