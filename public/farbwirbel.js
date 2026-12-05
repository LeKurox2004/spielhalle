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
// wish: bei Farbwahl/+4 auf dem Stapel die gewünschte Farbe annehmen
function fwCard(c, extra = '', wish) {
  const wished = c.c === 'w' && FW_COL[wish];
  return `<div class="fw-card ${c.c === 'w' ? 'wild' : ''} ${wished ? 'wished' : ''} ${extra}" style="--fc:${wished || FW_COL[c.c] || '#1b2a44'}" data-id="${c.id}">
    <span class="fw-c tl">${fwLabel(c)}</span><span class="fw-mid"><i>${fwLabel(c, true)}</i></span><span class="fw-c br">${fwLabel(c)}</span></div>`;
}
GAME_ART.farbwirbel = () => `<svg class="mprev" viewBox="0 0 120 100">
  ${[['g', -18, 18], ['b', -6, 30], ['y', 6, 42], ['r', 18, 54]].map(([c, rot, x]) => `<g transform="translate(${x} 18) rotate(${rot} 16 30)"><rect width="34" height="52" rx="6" fill="${FW_COL[c]}" stroke="#fff" stroke-width="2.5"/><rect x="9" y="17" width="16" height="16" rx="3" transform="rotate(45 17 25)" fill="rgba(255,255,255,.9)"/></g>`).join('')}
  <g transform="translate(76 52)"><circle r="17" fill="#0e2238" stroke="#fff" stroke-width="2.5"/>${FW_ICON.swirl.replace('<svg viewBox="0 0 40 40">', '<svg x="-14" y="-14" width="28" height="28" viewBox="0 0 40 40">')}</g></svg>`;

BG.farbwirbel = {
  turnBanner: true,
  mount(stage) {
    stage.innerHTML = `<div class="fw">
      <div class="fw-table" id="fwTable">
        <div class="fw-felt"></div>
        <div class="fw-needle" id="fwNeedle"><svg viewBox="-50 -10 100 20"><path d="M8 -5 L44 0 L8 5 Z" fill="currentColor"/></svg></div>
        <div class="fw-seats" id="fwSeats"></div>
        <div class="fw-dir" id="fwDir"></div>
        <button class="fw-pile" id="fwDraw"><div class="fw-card back"><span>${FW_ICON.swirl}</span></div><b id="fwDeck"></b></button>
        <div class="fw-discard" id="fwTop"></div>
        <div class="fw-stack" id="fwStack"></div>
      </div>
      <div class="fw-acts" id="fwActs"></div>
      <div class="fw-hand" id="fwHand"></div>
      <div class="fw-pick" id="fwPick"></div>
      <div class="fw-fly" id="fwFly"></div>
    </div>`;
    this.pickFor = null; this.topId = null; this.handIds = new Set(); this.handKey = null; this.preCall = false; this.needleA = null; this.q = 0;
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
  reset() { this.topCol = null; this.topId = null; this.handIds = new Set(); this.handKey = null; this.pickFor = null; this.preCall = false; },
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
    if (g.top.id !== this.topId || g.color !== this.topCol) {
      const fresh = this.topId !== null && g.top.id !== this.topId;
      $('#fwTop').innerHTML = fwCard(g.top, fresh ? 'land' : '', g.color);
      this.topId = g.top.id; this.topCol = g.color;
    }
    // aktuelle Farbe zeigt die oberste Karte selbst (Wunschkarten nehmen die gewünschte Farbe an)
    $('#fwDir').className = 'fw-dir ' + (g.dir === 1 ? 'cw' : 'ccw');
    $('#fwDir').innerHTML = `<svg viewBox="0 0 100 100"><path d="M50 8a42 42 0 1 1-35 19" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="6 6"/><path d="M8 18l7 10 11-5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`;
    $('#fwDeck').textContent = g.deck;
    $('#fwStack').innerHTML = g.stack ? `+${g.stack}` : '';
    $('#fwStack').classList.toggle('show', !!g.stack);
    const my = g.me === g.cur && g.phase !== 'ended';
    $('#fwDraw').classList.toggle('can', my && g.drawn == null);
    this.seats(g);
    $('#fwHand').classList.toggle('my', my);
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
  /* ---------- Tisch: Plätze rundherum, du unten ---------- */
  seatAngle(g, i) { const n = g.players.length, base = g.me >= 0 ? g.me : 0; return 90 + (((i - base) % n + n) % n) * 360 / n; },
  seats(g) {
    const box = $('#fwSeats'); if (!box) return;
    const n = g.players.length, wide = box.clientWidth > box.clientHeight * 1.3;
    let h = '';
    g.players.forEach((p, i) => {
      const a = this.seatAngle(g, i) * Math.PI / 180, x = 50 + Math.cos(a) * (wide ? 44 : 40), y = 50 + Math.sin(a) * 42;
      const fan = Math.min(p.cards, 8);
      h += `<div class="fw-seat ${i === g.cur && g.phase !== 'ended' ? 'cur' : ''} ${p.online ? '' : 'off'} ${i === g.me ? 'me' : ''}" id="fwSeat${i}" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;--pc:${p.color}">
        <div class="fw-fan">${Array.from({ length: fan }, (_, k) => `<i style="--k:${k - (fan - 1) / 2}"></i>`).join('')}</div>
        <div class="fw-ava">${esc(((p.name || '?').replace(/^Bot\s+/, '') || '?')[0].toUpperCase())}</div>
        <div class="fw-nm">${i === g.me && !g.hot ? 'Du' : esc(p.name)}<b>${p.cards}</b></div>${p.called ? '<span class="fw-uno">!</span>' : ''}
      </div>`;
    });
    if (box.dataset.h !== h) { box.innerHTML = h; box.dataset.h = h; }
    // Zeiger in der Tischmitte dreht sich zum Spieler, der dran ist (kürzester Weg)
    const want = this.seatAngle(g, g.cur);
    if (this.needleA == null) this.needleA = want;
    else { let d = ((want - this.needleA) % 360 + 540) % 360 - 180; this.needleA += d; }
    const nd = $('#fwNeedle'); nd.style.transform = `translate(-50%,-50%) rotate(${this.needleA}deg)`; nd.style.color = g.players[g.cur].color;
    nd.classList.toggle('hide', g.phase === 'ended');
  },
  /* ---------- Animationen ---------- */
  pt(el) { const L = $('#fwFly'); if (!el || !L) return null; const a = el.getBoundingClientRect(), b = L.getBoundingClientRect(); return [a.left - b.left + a.width / 2, a.top - b.top + a.height / 2]; },
  seatEl(g, i) { return i === g.me && !g.hot ? $('#fwHand') : $('#fwSeat' + i); },
  // Zeitfenster für eine Aktion: kommen mehrere Effekte auf einmal (Karte legen, dann +2 ziehen), laufen sie nacheinander
  slot(len) { const b = this.q; this.q += len; if (!this.qReset) { this.qReset = true; setTimeout(() => { this.q = 0; this.qReset = false; }, 0); } return b; },
  fly(html, from, to, { ms = 450, rot = 0, cls = '', scale = 1, end = 1 } = {}) {
    const L = $('#fwFly'); if (!L || !from || !to) return Promise.resolve();
    const e = document.createElement('div'); e.className = 'fw-flyer ' + cls; e.innerHTML = html; L.appendChild(e);
    const a = e.animate([{ transform: `translate(${from[0]}px,${from[1]}px) translate(-50%,-50%) rotate(0) scale(${scale})` }, { transform: `translate(${to[0]}px,${to[1]}px) translate(-50%,-50%) rotate(${rot}deg) scale(${end})` }], { duration: ms, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' });
    return a.finished.catch(() => {}).then(() => e.remove());
  },
  pop(html, at, cls = '', ms = 900) {
    const L = $('#fwFly'); if (!L || !at) return;
    const e = document.createElement('div'); e.className = 'fw-pop ' + cls; e.innerHTML = html; e.style.left = at[0] + 'px'; e.style.top = at[1] + 'px'; L.appendChild(e);
    setTimeout(() => e.remove(), ms);
  },
  shake(el) { if (!el) return; el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); },
  fxAnim(f, g) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (f.k === 'play') {
      const v = f.card.v, special = ['skip', 'rev', 'd2', 'w4'].includes(v) || f.card.c === 'w';
      const base = this.slot(special ? 1000 : 450), at = (d, fn) => setTimeout(fn, base + d);
      const from = this.pt(this.seatEl(g, f.p)), top = $('#fwTop'), to = this.pt(top);
      if (top) top.style.visibility = 'hidden';
      // 1. Karte fliegt vom Platz auf den Stapel
      at(0, () => this.fly(fwCard(f.card, '', f.color), from, to, { ms: 420, rot: (Math.random() - .5) * 30, scale: .7 }).then(() => {
        if (top) { top.style.visibility = ''; const c = top.querySelector('.fw-card'); if (c) { c.classList.remove('land'); void c.offsetWidth; c.classList.add('land'); } }
      }));
      // 2. nach der Landung: Wirkung der Sonderkarte
      const tgtEl = f.tgt != null ? this.seatEl(g, f.tgt) : null, tgt = this.pt(tgtEl);
      if (v === 'skip' || (v === 'rev' && g.players.length === 2)) at(430, () => { this.pop(FW_ICON.skip, tgt, 'block'); this.shake(tgtEl); SFX.play('error'); });
      else if (v === 'rev') at(430, () => { const d = $('#fwDir'); d.classList.remove('flip'); void d.offsetWidth; d.classList.add('flip'); this.pop(FW_ICON.rev, to, 'rev'); });
      if (v === 'd2' || v === 'w4') at(430, () => this.fly(`<div class="fw-plus" style="--fc:${FW_COL[f.color] || '#e5484d'}">+${v === 'd2' ? 2 : 4}</div>`, to, tgt, { ms: 520, scale: .6, end: 1.25 }).then(() => this.shake(tgtEl)));
      if (f.card.c === 'w') { $('#fwFly').style.setProperty('--wave', FW_COL[f.color]); at(420, () => this.pop('', to, 'wave', 900)); }
    }
    if (f.k === 'draw' && f.n > 0) {
      // gezogene Karten fliegen vom Stapel zum Platz (bei +2/+4 nach der Strafe)
      const from = this.pt($('#fwDraw')), el = this.seatEl(g, f.p), to = this.pt(el), n = Math.min(f.n, 8);
      const base = this.slot(n * 90 + 450);
      for (let k = 0; k < n; k++) setTimeout(() => this.fly(`<div class="fw-card back sm"><span>${FW_ICON.swirl}</span></div>`, from, to, { ms: 380, rot: 20 - k * 6, scale: .55, end: .45 }), base + k * 90);
      if (f.n > 1) setTimeout(() => this.shake(el), base + n * 90 + 380);
    }
  },
  hint(g) {
    if (g.lastBlocked) return 'Mit einer Sonderkarte darfst du nicht beenden – zieh eine Karte';
    if (g.stack) return g.playable.length ? `Stapeln oder +${g.stack} ziehen (Stapel antippen)` : `Du musst ${g.stack} Karten ziehen – tippe auf den Stapel`;
    if (g.drawn != null) return 'Gezogene Karte spielen oder behalten';
    return g.playable.length ? 'Leg eine passende Karte' : 'Nichts passt – zieh eine Karte';
  },
  score(p) { return String(p.cards); },
  stat(p) { return p.called ? '<span class="fw-called sm">Letzte Karte!</span>' : `<span>${p.cards === 1 ? 'nur noch 1 Karte!' : p.cards + ' Karten auf der Hand'}</span>`; },
  fx(f, g) {
    this.fxAnim(f, g);
    if (f.k === 'play') setTimeout(() => SFX.play(['skip', 'rev', 'd2', 'w4'].includes(f.card.v) ? 'devplay' : 'drop'), 40);
    if (f.k === 'draw') SFX.play(f.n > 1 ? 'steal' : 'dev');
    if (f.k === 'call') SFX.play('award');
    if (f.k === 'caught') { SFX.play('robber'); if (f.t === g.me) banner('Erwischt! +2 Karten', '#ff5a5f'); }
    if (f.k === 'shuffle') SFX.play('dice');
  },
};
