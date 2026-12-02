'use strict';
/* Tiefstapler – möglichst wenige Punkte im 3×4-Raster. Nutzt den Brettspiel-Rahmen aus boardgames.js */

const TS_COL = v => v < 0 ? '#14b8a6' : v === 0 ? '#dfe9f3' : v <= 4 ? '#3e8ef7' : v <= 8 ? '#f5b942' : '#ff5a5f';
function tsCard(c, extra = '', data = '') {
  if (c === null) return `<div class="ts-card gone" ${data}></div>`;
  if (c.h || c.v === undefined) return `<div class="ts-card back ${extra}" ${data}><span></span></div>`;
  const v = c.v;
  return `<div class="ts-card ${v === 0 ? 'zero' : ''} ${extra}" style="--tc:${TS_COL(v)}" ${data}><i class="tl">${v}</i><b>${v}</b><i class="br">${v}</i></div>`;
}
GAME_ART.tiefstapler = () => {
  const vals = [[-2, 5, 'h', 0], [3, 'h', 9, -1], ['h', 12, 'h', 4]];
  let s = '';
  vals.forEach((row, r) => row.forEach((v, c) => {
    const x = 6 + c * 27, y = 8 + r * 32;
    s += v === 'h' ? `<rect x="${x}" y="${y}" width="24" height="29" rx="4" fill="#1b3556" stroke="#fff" stroke-width="1.6"/><path d="M${x + 12} ${y + 8}l6 6.5-6 6.5-6-6.5z" fill="#f5b942"/>`
      : `<rect x="${x}" y="${y}" width="24" height="29" rx="4" fill="${TS_COL(v)}" stroke="#fff" stroke-width="1.6"/><text x="${x + 12}" y="${y + 19.5}" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="700" font-size="12" fill="${v === 0 ? '#1b3556' : '#fff'}">${v}</text>`;
  }));
  return `<svg class="mprev" viewBox="0 0 116 108">${s}</svg>`;
};

BG.tiefstapler = {
  turnBanner: true,
  mount(stage) {
    stage.innerHTML = `<div class="ts">
      <div class="ts-others" id="tsOthers"></div>
      <div class="ts-mid">
        <button class="ts-pile" id="tsDeck"><div class="ts-card back"><span></span></div><em id="tsDeckN"></em></button>
        <button class="ts-pile" id="tsDisc"></button>
        <div class="ts-held" id="tsHeld"></div>
      </div>
      <div class="ts-hint" id="tsMode"></div>
      <div class="ts-mine" id="tsMine"></div>
      <div class="ts-round" id="tsRound"></div>
    </div>`;
    this.mode = null; this.key = null;
    $('#tsDeck').onclick = () => { const g = G(); if (this.my(g) && g.held == null) { SFX.play('click'); doAct('draw'); } };
    $('#tsDisc').onclick = () => {
      const g = G(); if (!this.my(g)) return;
      SFX.play('click');
      if (g.held != null) this.mode = this.mode === 'drop' ? null : 'drop';   // gezogene Karte abwerfen -> dann verdeckte aufdecken
      else this.mode = this.mode === 'take' ? null : 'take';                  // Ablagekarte nehmen -> dann Platz wählen
      this.draw(g);
    };
    $('#tsMine').onclick = e => {
      const el = e.target.closest('[data-i]'); const g = G(); if (!el || !g || g.me < 0) return;
      const i = +el.dataset.i, slot = g.players[g.me].grid[i]; if (!slot) return;
      if (g.phase === 'reveal') { if (slot.h && g.players[g.me].revealed < 2) doAct('reveal', { i }); return; }
      if (!this.my(g)) return;
      if (g.held != null) {
        if (this.mode === 'drop') { if (slot.h) { doAct('drop', { i }); this.mode = null; } else this.nope(el); }
        else { doAct('swap', { i }); this.mode = null; }
      } else if (this.mode === 'take') { doAct('take', { i }); this.mode = null; }
      else this.nope(el);
    };
    $('#tsRound').onclick = e => { if (e.target.closest('[data-next]')) { SFX.play('click'); doAct('next'); } };
  },
  nope(el) { el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); SFX.play('error'); },
  reset() { this.mode = null; },
  my(g) { return g && g.phase === 'play' && g.me === g.cur; },
  update(g) { if (!this.my(g)) this.mode = null; if (g.held == null && this.mode === 'drop') this.mode = null; if (g.held != null && this.mode === 'take') this.mode = null; this.draw(g); },
  draw(g) {
    const my = this.my(g);
    // Mitspieler (klein)
    $('#tsOthers').innerHTML = g.players.map((p, k) => k === g.me ? '' : `<div class="ts-opp ${k === g.cur && g.phase === 'play' ? 'cur' : ''} ${k === g.ender ? 'ender' : ''}" style="--pc:${p.color}">
      <div class="ts-opp-h"><span class="ts-dot"></span><b>${esc(p.name)}</b><span class="ts-sum">${p.shown}</span></div>
      <div class="ts-grid sm">${p.grid.map(c => tsCard(c)).join('')}</div></div>`).join('');
    // Stapel
    $('#tsDeckN').textContent = g.deck;
    $('#tsDisc').innerHTML = g.top == null ? '<div class="ts-card gone"></div>' : tsCard({ v: g.top }, this.mode === 'take' || this.mode === 'drop' ? 'sel' : '');
    $('#tsDeck').classList.toggle('can', my && g.held == null);
    $('#tsDisc').classList.toggle('can', my);
    const holder = g.players[g.cur];
    $('#tsHeld').innerHTML = g.held != null ? `<span>${g.cur === g.me ? 'Gezogen' : esc(holder.name)}</span>${tsCard({ v: g.held }, 'held')}` : '';
    // eigenes Raster
    if (g.me >= 0) {
      const me = g.players[g.me];
      const want = g.phase === 'reveal' ? (me.revealed < 2 ? 'hid' : '') : !my ? '' : g.held != null ? (this.mode === 'drop' ? 'hid' : 'all') : this.mode === 'take' ? 'all' : '';
      $('#tsMine').innerHTML = `<div class="ts-mine-h"><b>Dein Raster</b><span>sichtbar: <strong>${me.shown}</strong> · gesamt: <strong>${me.total}</strong></span></div>
        <div class="ts-grid big">${me.grid.map((c, i) => tsCard(c, c && (want === 'all' || (want === 'hid' && c.h)) ? 'pick' : '', `data-i="${i}"`)).join('')}</div>`;
    } else $('#tsMine').innerHTML = '';
    // Hinweis
    let h = '';
    if (g.phase === 'reveal' && g.me >= 0) h = g.players[g.me].revealed < 2 ? `Deck ${2 - g.players[g.me].revealed} Karte${g.players[g.me].revealed === 1 ? '' : 'n'} auf` : 'Warte, bis alle 2 Karten aufgedeckt haben';
    else if (my && g.held == null) h = this.mode === 'take' ? 'Tippe auf den Platz für die Ablagekarte' : 'Ziehe vom Stapel oder nimm die Ablagekarte';
    else if (my) h = this.mode === 'drop' ? 'Tippe auf eine verdeckte Karte zum Aufdecken' : 'Tausche mit einem Platz – oder tippe auf die Ablage zum Abwerfen';
    else if (g.phase === 'play' && g.ender >= 0) h = `${esc(g.players[g.ender].name)} hat alles aufgedeckt – letzte Runde!`;
    $('#tsMode').innerHTML = h;
    $('#tsMode').classList.toggle('show', !!h);
    // Rundenende
    const rEl = $('#tsRound');
    if ((g.phase === 'roundEnd' || g.phase === 'ended') && g.last) {
      const L = g.last;
      const rows = g.players.map((p, k) => ({ p, k, s: L.scores[k] })).sort((a, b) => a.p.total - b.p.total);
      const html = `<div class="ts-round-in"><h2>${g.phase === 'ended' ? 'Spielende' : `Runde ${g.round} vorbei`}</h2>
        <table><tr><th></th><th>Runde</th><th>Gesamt</th></tr>${rows.map(({ p, k, s }) => `<tr class="${k === g.me ? 'me' : ''}"><td><i style="background:${p.color}"></i>${esc(p.name)}${k === L.ender ? ' <span class="ts-tag">beendet</span>' : ''}${k === L.ender && L.doubled ? ' <span class="ts-tag red">×2</span>' : ''}</td><td>${s}</td><td><b>${p.total}</b></td></tr>`).join('')}</table>
        ${g.phase === 'roundEnd' ? `<button class="btn primary" data-next="1">Nächste Runde</button><div class="ts-auto">geht in ein paar Sekunden von selbst weiter</div>` : ''}</div>`;
      if (rEl.dataset.h !== html) { rEl.innerHTML = html; rEl.dataset.h = html; }
      rEl.classList.toggle('show', g.phase === 'roundEnd');
    } else { rEl.classList.remove('show'); rEl.dataset.h = ''; rEl.innerHTML = ''; }
  },
  hint() { return ''; },
  score(p) { return String(p.total); },
  stat(p, i, g) { return `<span>Runde: ${p.shown} sichtbar${i === g.ender ? ' · fertig' : ''}</span>`; },
  fx(f, g) {
    if (f.k === 'flip') SFX.play('dev');
    if (f.k === 'draw') SFX.play('click');
    if (f.k === 'swap') SFX.play('drop');
    if (f.k === 'column') setTimeout(() => SFX.play('award'), 200);
    if (f.k === 'ender') { SFX.play('devplay'); if (f.p !== g.me) banner('Letzte Runde!', g.players[f.p].color); }
    if (f.k === 'roundEnd') SFX.play(f.doubled ? 'robber' : 'win');
    if (f.k === 'round') SFX.play('dice');
  },
};
