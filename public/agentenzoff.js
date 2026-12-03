'use strict';
/* Agentenzoff – Spionage-Brettspiel. Nutzt den Brettspiel-Rahmen aus boardgames.js */

const AZ_ROLE = ['Schwarz', 'Weiß', 'Rot', 'Blau'];
const AZ_TRAP = { schlange: 'Schlange', magnet: 'Magnet', gift: 'Giftflasche' };
const AZ_BEATS = { schlange: 'Magnet', magnet: 'Giftflasche', gift: 'Schlange' };
const AZ_CARD = {
  m2: ['2 Felder', 'Ziehe einen Spion genau 2 Felder vor'], m3: ['3 Felder', 'Ziehe einen Spion genau 3 Felder vor'], m4: ['4 Felder', 'Ziehe einen Spion genau 4 Felder vor'],
  pause: ['Pause', 'Nichts passiert'], scheck: ['Scheck', '+3 Taler aus der Kiste'], grau: ['Lady Grau', 'Räumt eine Falle weg und kämpft für dich'],
  spaeh: ['Spähen', 'Sieh die Nummer eines Feind-Spions – dann nochmal dran'], pech: ['Pech', 'Deine Spione verlieren ihre Akten'],
};
const AZ_PLAN = { A: 'Keule', B: 'Schleuder', C: 'Dynamit' };
const azStroke = role => role === 1 ? '#2a2d35' : role === 3 ? '#0d3b66' : '#fff';
const AZ_FILL = ['#1d1f25', '#f4f6fa', '#d63a5a', '#4aa8ff']; // Figuren/Botschaften (Spielerfarbe ist für Schrift)

// kleine Grafiken
function azSpySvg(color, stroke, x = 0, y = 0, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-15 16 L0 -14 L15 16 Z" fill="${color}" stroke="${stroke}" stroke-width="3" stroke-linejoin="round"/>
    <ellipse cx="0" cy="-12" rx="19" ry="5.5" fill="${color}" stroke="${stroke}" stroke-width="3"/><path d="M-7 -13 Q0 -30 7 -13" fill="${color}" stroke="${stroke}" stroke-width="3"/>
    <path d="M-3 -4 L-14 4 L-2 1 Z" fill="${stroke}" opacity=".85"/></g>`;
}
function azTrapSvg(t, size = 44) {
  const ic = t === 'schlange' ? '<path d="M-10 12 C-14 2 8 4 4 -4 C0 -12 -12 -6 -6 -14" fill="none" stroke="#ffd43b" stroke-width="5" stroke-linecap="round"/><circle cx="-6" cy="-14" r="4" fill="#ffd43b"/>'
    : t === 'magnet' ? '<path d="M-10 -10 V2 A10 10 0 0 0 10 2 V-10" fill="none" stroke="#ff4d6d" stroke-width="7"/><path d="M-13.5 -12 h7 M6.5 -12 h7" stroke="#dfe6ee" stroke-width="5"/>'
    : '<path d="M-5 -15 h10 v6 l6 6 v16 h-22 v-16 l6 -6z" fill="#2fbf71" stroke="#0b3d24" stroke-width="2"/><path d="M-5 4 l10 6 M5 4 l-10 6" stroke="#fff" stroke-width="2.5"/>';
  return `<g class="az-trap"><circle r="${size / 2}" fill="#13233a" stroke="#ff6b6b" stroke-width="3" stroke-dasharray="6 4"/>${ic}</g>`;
}
function azAkteSvg(team, x = 0, y = 0, s = 1) {
  const c = team === 0 ? '#26272c' : '#f3f4f7', st = team === 0 ? '#f5b942' : '#b07a10';
  return `<g transform="translate(${x} ${y}) scale(${s})" class="az-akte"><path d="M-14 -9 h9 l3 3 h16 v16 h-28z" fill="${c}" stroke="${st}" stroke-width="2.6" stroke-linejoin="round"/><rect x="-6" y="-1" width="12" height="5" rx="1" fill="${st}"/></g>`;
}
function azCardArt(c) {
  const steps = { m2: 2, m3: 3, m4: 4 }[c];
  if (steps) return `<svg viewBox="0 0 60 60">${Array.from({ length: steps }, (_, i) => `<ellipse cx="${12 + i * 12}" cy="${i % 2 ? 22 : 38}" rx="4.5" ry="7.5" transform="rotate(70 ${12 + i * 12} ${i % 2 ? 22 : 38})" fill="#1c2433"/>`).join('')}<text x="30" y="58" text-anchor="middle" font-size="13" font-weight="700" fill="#1c2433">${steps}</text></svg>`;
  if (c === 'pause') return '<svg viewBox="0 0 60 60"><text x="30" y="38" text-anchor="middle" font-size="22" font-weight="700" fill="#1c2433">Zzz</text></svg>';
  if (c === 'scheck') return '<svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="18" fill="#f5b942" stroke="#a36d00" stroke-width="3"/><text x="30" y="37" text-anchor="middle" font-size="18" font-weight="800" fill="#6b4500">+3</text></svg>';
  if (c === 'grau') return `<svg viewBox="0 0 60 60">${azSpySvg('#9aa3ad', '#40464f', 30, 34, 1)}</svg>`;
  if (c === 'spaeh') return '<svg viewBox="0 0 60 60"><path d="M8 30 Q30 10 52 30 Q30 50 8 30z" fill="#fff" stroke="#1c2433" stroke-width="3"/><circle cx="30" cy="30" r="8" fill="#1c2433"/></svg>';
  return `<svg viewBox="0 0 60 60">${azAkteSvg(0, 30, 28, 1.3)}<path d="M14 46 L46 14" stroke="#e5484d" stroke-width="5"/></svg>`;
}

GAME_ART.agentenzoff = () => `<svg class="mprev" viewBox="0 0 120 100">
  <rect x="2" y="2" width="116" height="96" rx="12" fill="#1d6f7a"/>
  <path d="M20 22 Q60 6 100 22 M20 78 Q60 94 100 78" stroke="#fff" stroke-width="2" stroke-dasharray="3 5" fill="none" opacity=".6"/>
  ${[[34, 18], [60, 14], [86, 18], [34, 82], [60, 86], [86, 82]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="#ff8fb1" stroke="#2a1b2b" stroke-width="1.4"/>`).join('')}
  ${azSpySvg('#26272c', '#fff', 42, 52, 1.05)}${azSpySvg('#eef0f4', '#2a2d35', 78, 52, 1.05)}
  <text x="60" y="58" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="800" font-size="15" fill="#ffd43b">!</text>
</svg>`;

BG.agentenzoff = {
  turnBanner: true,
  mount(stage) {
    stage.innerHTML = `<div class="az">
      <div class="az-boardbox"><svg class="az-board" id="azBoard"></svg><div class="az-flash" id="azFlash"></div></div>
      <div class="az-side"><div class="az-res" id="azRes"></div><div class="az-panel" id="azPanel"></div></div>
      <div class="az-zoff" id="azZoff"></div>
    </div>`;
    this.sel = null; this.mode = null; this.built = null; this.flashT = null;
    $('#azBoard').addEventListener('click', e => this.clickBoard(e));
    $('#azPanel').addEventListener('click', e => this.clickPanel(e));
    $('#azZoff').addEventListener('click', e => {
      const b = e.target.closest('[data-plan]'); if (b) { SFX.play('click'); doAct('zoff', { c: b.dataset.plan }); return; }
      const t = e.target.closest('[data-ztarget]'); if (t) { SFX.play('click'); doAct('target', { s: +t.dataset.ztarget }); }
      
    });
  },
  reset() { this.sel = null; this.mode = null; this.built = null; },
  my(g) { return g && g.phase === 'play' && g.me === g.cur && g.me >= 0; },
  /* ---------- Spielplan ---------- */
  build(g) {
    const B = g.board, N = {}; B.nodes.forEach(n => { N[n.id] = n; });
    this.N = N;
    const svg = $('#azBoard');
    svg.setAttribute('viewBox', `-30 -30 ${B.w + 60} ${B.h + 60}`);
    const dotted = new Set((B.dotted || []).map(([a, b]) => a + '>' + b));
    let paths = '';
    for (const [a, b] of B.edges) {
      const A = N[a], C = N[b], dx = C.x - A.x, dy = C.y - A.y, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
      const off = 7, r0 = (A.kind === 'emb' ? 78 : 36), r1 = (C.kind === 'emb' ? 78 : 36);
      const x0 = A.x + ux * r0, y0 = A.y + uy * r0, x1 = C.x - ux * r1, y1 = C.y - uy * r1;
      const dot = dotted.has(a + '>' + b);
      // Spuren: schwarz in Pfeilrichtung, weiß entgegen
      paths += `<line x1="${x0 + nx * off}" y1="${y0 + ny * off}" x2="${x1 + nx * off}" y2="${y1 + ny * off}" class="az-trk blk ${dot ? 'dot' : ''}"/>`;
      paths += `<line x1="${x1 - nx * off}" y1="${y1 - ny * off}" x2="${x0 - nx * off}" y2="${y0 - ny * off}" class="az-trk wht ${dot ? 'dot' : ''}"/>`;
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, ang = Math.atan2(dy, dx) * 180 / Math.PI;
      paths += `<path d="M-6 -6 L4 0 L-6 6" class="az-chev blk" transform="translate(${mx + nx * off} ${my + ny * off}) rotate(${ang})"/>`;
      paths += `<path d="M-6 -6 L4 0 L-6 6" class="az-chev wht" transform="translate(${mx - nx * off} ${my - ny * off}) rotate(${ang + 180})"/>`;
    }
    // Knast in der Mitte
    const cx = B.w / 2, cy = B.h / 2;
    let jail = '';
    if (g.n === 4) {
      jail = `<circle cx="${cx}" cy="${cy}" r="165" class="az-jail"/><text x="${cx}" y="${cy + 6}" class="az-jail-t">KNAST</text>`;
    } else {
      jail = `<rect x="${cx - 160}" y="${cy - 170}" width="200" height="110" rx="18" class="az-jail"/><rect x="${cx - 160}" y="${cy + 10}" width="200" height="110" rx="18" class="az-jail"/>
        <text x="${cx - 60}" y="${cy - 40}" class="az-jail-t">KNAST</text>`;
    }
    let nodes = '';
    for (const n of B.nodes) {
      if (n.kind === 'emb') {
        const col = AZ_FILL[n.role];
        nodes += `<g class="az-node emb" data-node="${n.id}" transform="translate(${n.x} ${n.y})"><rect x="-74" y="-44" width="148" height="96" rx="18" fill="${col}" class="az-emb" stroke="${azStroke(n.role)}"/>
          <path d="M-82 -38 L0 -92 L82 -38 Z" fill="${col}" stroke="${azStroke(n.role)}" stroke-width="5" stroke-linejoin="round"/>
          <text y="84" class="az-emb-t">${AZ_ROLE[n.role]}</text><circle r="74" class="az-hit"/></g>`;
      } else if (n.kind === 'cross') {
        nodes += `<g class="az-node cross" data-node="${n.id}" transform="translate(${n.x} ${n.y})"><circle r="38" class="az-cross"/><path d="M-14 0 Q0 -14 14 0 Q0 14 -14 0z" fill="#fff"/><circle r="5" fill="#13233a"/><circle r="44" class="az-hit"/></g>`;
      } else {
        nodes += `<g class="az-node" data-node="${n.id}" transform="translate(${n.x} ${n.y})"><circle r="34" class="az-field"/><circle r="44" class="az-hit"/></g>`;
      }
    }
    svg.innerHTML = `<rect x="-30" y="-30" width="${B.w + 60}" height="${B.h + 60}" rx="40" class="az-bg"/>${jail}<g>${paths}</g><g id="azNodes">${nodes}</g><g id="azMarks"></g><g id="azItems"></g><g id="azPieces"></g>`;
    this.built = g.id + ':' + g.n;
  },
  jailSpot(g, owner, k) {
    const B = g.board, cx = B.w / 2, cy = B.h / 2;
    if (g.n === 4) {
      const ang = [-45, 45, 135, -135][owner] * Math.PI / 180, base = 92;
      const bx = cx + Math.cos(ang) * base, by = cy + Math.sin(ang) * base;
      return [bx + (k - 1) * 40 * Math.cos(ang + Math.PI / 2), by + (k - 1) * 40 * Math.sin(ang + Math.PI / 2)];
    }
    return [cx - 125 + k * 55, owner === 0 ? cy - 112 : cy + 68];
  },
  update(g) {
    if (this.built !== g.id + ':' + g.n) this.build(g);
    const my = this.my(g);
    if (!my) { this.mode = null; }
    if (!(my && ['pre', 'bonus', 'card'].includes(g.step))) this.sel = null;
    if (this.sel != null && !g.moves.some(m => m.s === this.sel)) this.sel = null;
    // Spione: nach Feld gruppieren
    const N = this.N, groups = {};
    g.spies.forEach(s => { if (N[s.pos]) (groups[s.pos] = groups[s.pos] || []).push(s); });
    const jailCount = {};
    const pieces = $('#azPieces');
    const seen = new Set();
    const exposeTarget = this.mode === 'expose' ? g.players[g.me].target : -1;
    const clickable = new Set();
    if (my && ['pre', 'bonus', 'card'].includes(g.step) && this.mode !== 'expose' && !(this.mode || '').startsWith('trap')) g.moves.forEach(m => clickable.add(m.s));
    if (my && g.step === 'spaeh') g.spaeh.forEach(s => clickable.add(s));
    if (my && g.step === 'grau') g.grauT.forEach(s => clickable.add(s));
    if (my && g.step === 'pre') g.spies.forEach(s => { if (s.owner === g.me && s.pos === 'K') clickable.add(s.id); });
    if (exposeTarget >= 0) g.spies.forEach(s => { if (s.owner === exposeTarget && s.pos !== 'X') clickable.add(s.id); });
    const zq = g.zoff && g.zoff.def == null && g.zoff.p === g.me ? g.zoff.queue : [];
    zq.forEach(s => clickable.add(s));
    for (const s of g.spies) {
      if (s.pos === 'X') continue;
      let x, y;
      if (s.pos === 'K') { const k = jailCount[s.owner] = (jailCount[s.owner] || 0); jailCount[s.owner]++; [x, y] = this.jailSpot(g, s.owner, k); }
      else {
        const grp = groups[s.pos], k = grp.indexOf(s), n = grp.length, nd = N[s.pos];
        const spread = nd.kind === 'emb' ? 42 : 30;
        x = nd.x + (n > 1 ? (k - (n - 1) / 2) * spread : 0); y = nd.y + (n > 2 && nd.kind !== 'emb' ? (k % 2 ? 10 : -10) : 0) + (nd.kind === 'emb' ? 14 : 0);
      }
      const role = s.owner, col = AZ_FILL[role], st = azStroke(role);
      let el = pieces.querySelector(`[data-spy="${s.id}"]`);
      if (!el) { el = document.createElementNS(SVGNS, 'g'); el.setAttribute('data-spy', s.id); el.setAttribute('class', 'az-spy'); pieces.appendChild(el); }
      const inner = `${azSpySvg(col, st, 0, 0, s.pos === 'K' ? 1.1 : 1.55)}${s.num != null ? `<g transform="translate(19 17) scale(1.35)"><circle r="10" class="az-num ${s.pub ? 'pub' : ''}"/><text y="4.5" class="az-num-t">${s.num || '–'}</text></g>` : ''}${s.carry != null ? azAkteSvg(g.akten[s.carry].team, -22, -30, 1.05) : ''}<circle r="30" class="az-hit"/>`;
      if (el.dataset.h !== inner) { el.innerHTML = inner; el.dataset.h = inner; }
      el.style.transform = `translate(${x}px, ${y}px)`;
      el.classList.toggle('sel', this.sel === s.id);
      el.classList.toggle('can', clickable.has(s.id));
      el.classList.toggle('foe', clickable.has(s.id) && s.owner !== g.me);
      seen.add(String(s.id));
    }
    pieces.querySelectorAll('[data-spy]').forEach(el => { if (!seen.has(el.dataset.spy)) el.remove(); });
    // Fallen & liegende Akten & Akten in Botschaften
    let items = '';
    g.traps.forEach(t => { if (t.pos && N[t.pos]) items += `<g transform="translate(${N[t.pos].x} ${N[t.pos].y})">${azTrapSvg(t.t)}</g>`; });
    g.akten.forEach(a => {
      if (a.carrier != null || !N[a.pos]) return;
      const nd = N[a.pos];
      items += nd.kind === 'emb' ? azAkteSvg(a.team, nd.x + (a.pos === a.home ? 0 : 36), nd.y - 56, 1.5) : azAkteSvg(a.team, nd.x + 26, nd.y - 28, 1.3);
    });
    $('#azItems').innerHTML = items;
    // Markierungen: Ziele
    let marks = '';
    if (my && this.sel != null) g.moves.filter(m => m.s === this.sel).forEach(m => { const nd = N[m.to]; marks += `<circle cx="${nd.x}" cy="${nd.y}" r="${nd.kind === 'emb' ? 80 : 42}" class="az-target" data-node="${m.to}"/>`; });
    if (my && (this.mode || '').startsWith('trap:')) {
      g.board.nodes.forEach(nd => {
        if (nd.kind === 'emb' || g.spies.some(s => s.pos === nd.id) || g.traps.some(t => t.pos === nd.id) || g.akten.some(a => a.carrier == null && a.pos === nd.id)) return;
        marks += `<circle cx="${nd.x}" cy="${nd.y}" r="40" class="az-target trap" data-node="${nd.id}"/>`;
      });
    }
    if (g.lastZoff && now() - g.lastZoff.t < 4000 && N[g.lastZoff.at]) { const nd = N[g.lastZoff.at]; marks += `<circle cx="${nd.x}" cy="${nd.y}" r="56" class="az-boom"/>`; }
    $('#azMarks').innerHTML = marks;
    this.panel(g);
    this.zoffBox(g);
  },
  clickBoard(e) {
    const g = G(); if (!g || g.me < 0) return;
    const spyEl = e.target.closest('[data-spy]'), nodeEl = e.target.closest('[data-node]');
    const my = this.my(g);
    // Zoff: Gegner wählen
    if (g.zoff && g.zoff.def == null && g.zoff.p === g.me && spyEl && g.zoff.queue.includes(+spyEl.dataset.spy)) { SFX.play('click'); doAct('target', { s: +spyEl.dataset.spy }); return; }
    if (!my) return;
    // Ziel anklicken (auch wenn ein Spion darüber liegt)
    if (this.sel != null) {
      const to = nodeEl && nodeEl.dataset.node || (spyEl && this.nodeOfSpy(g, +spyEl.dataset.spy));
      if (to && g.moves.some(m => m.s === this.sel && m.to === to) && !(spyEl && +spyEl.dataset.spy === this.sel)) { SFX.play('drop'); doAct('move', { s: this.sel, to }); this.sel = null; return; }
    }
    if ((this.mode || '').startsWith('trap:') && nodeEl) { SFX.play('click'); doAct('trap', { t: this.mode.slice(5), at: nodeEl.dataset.node }); this.mode = null; this.update(g); return; }
    if (spyEl) {
      const s = g.spies[+spyEl.dataset.spy];
      if (this.mode === 'expose' && s.owner === g.players[g.me].target) {
        if (confirm(`Bist du sicher? Wenn ${AZ_ROLE[s.owner]} ${s.num != null ? 'Nr. ' + s.num : 'dieser Spion'} nicht der Maulwurf ist, scheidest du aus.`)) doAct('expose', { s: s.id });
        this.mode = null; this.update(g); return;
      }
      if (g.step === 'spaeh' && g.spaeh.includes(s.id)) { SFX.play('click'); doAct('spaeh', { s: s.id }); return; }
      if (g.step === 'grau' && g.grauT.includes(s.id)) { SFX.play('click'); doAct('grauAttack', { s: s.id }); return; }
      if (g.step === 'pre' && s.owner === g.me && s.pos === 'K') { SFX.play('click'); doAct('free', { s: s.id }); return; }
      if (g.moves.some(m => m.s === s.id)) { SFX.play('click'); this.sel = this.sel === s.id ? null : s.id; this.update(g); return; }
    }
    if (this.sel != null) { this.sel = null; this.update(g); }
  },
  nodeOfSpy(g, id) { const s = g.spies[id]; return s && this.N[s.pos] ? s.pos : null; },
  /* ---------- Bedienfeld ---------- */
  panel(g) {
    const my = this.my(g), me = g.me >= 0 ? g.players[g.me] : null;
    const teamMoney = t => g.players.reduce((a, p) => a + (p.team === t ? p.money : 0), 0);
    let html = `<div class="az-teams">${[0, 1].map(t => `<div class="az-team t${t}"><b>Team ${t ? 'Weiß' : 'Schwarz'}</b><span>${teamMoney(t)} / ${g.goal} Taler</span><i style="width:${Math.min(100, teamMoney(t) / g.goal * 100)}%"></i></div>`).join('')}</div>`;
    if (me) {
      html += `<div class="az-env"><span class="az-env-ic">✉</span><div>Maulwurf bei <b style="color:${g.players[me.target].color}">${AZ_ROLE[me.target]}</b>: Nr. <b>${me.env || '?'}</b>${me.envUsed ? ' <em>(geöffnet)</em>' : ''}
        ${g.n === 4 && g.players[(g.me + 2) % 4] ? `<small>Partner ${esc(g.players[(g.me + 2) % 4].name)}: ${AZ_ROLE[g.players[(g.me + 2) % 4].target]} Nr. ${g.players[(g.me + 2) % 4].env || '?'}</small>` : ''}</div></div>`;
    }
    // Phase: Umschlag
    if (g.phase === 'setup') {
      if (me && !me.ready) html += `<div class="az-box"><h3>Geheimer Umschlag</h3><p>Einer der drei Spione von <b>${AZ_ROLE[me.target]}</b> ist ein Maulwurf. Welche Nummer?</p>
        <div class="az-row">${[1, 2, 3].map(n => `<button class="btn primary" data-env="${n}">Nr. ${n}</button>`).join('')}</div></div>`;
      else html += `<div class="az-box"><p>Warte, bis alle ihren Umschlag versteckt haben… (${g.players.filter(p => p.ready).length}/${g.players.length})</p></div>`;
    } else if (g.phase === 'play' && my) {
      const step = g.step;
      if (step === 'pre' || step === 'bonus') {
        html += `<div class="az-box"><h3>${step === 'bonus' ? 'Nochmal dran!' : 'Dein Zug'}</h3>
          <p>${this.sel != null ? 'Tippe auf ein leuchtendes Feld' : g.moves.length ? 'Tippe einen Spion an, um ihn 1 Feld zu ziehen – oder nimm eine Einsatzkarte:' : 'Kein Spion kann 1 Feld ziehen – nimm eine Einsatzkarte:'}</p>
          <div class="az-cards">${[0, 1, 2].map(i => `<button class="az-cardback" data-card="${i}" ${g.dice && g.dice.left ? 'disabled' : ''}><span>${i + 1}.</span></button>`).join('')}<small>Stapel ${g.deck[me.team]} Karten</small></div></div>`;
        if (step === 'pre') {
          const jailed = g.spies.filter(s => s.owner === g.me && s.pos === 'K');
          const free = g.traps.filter(t => !t.pos), placed = g.traps.filter(t => t.pos);
          let pre = '';
          if (jailed.length) pre += `<div class="az-opt"><b>Knast</b><span>${jailed.length} Spion${jailed.length > 1 ? 'e' : ''} – tippe ihn an: Freikaufen 1 Taler</span></div>`;
          if (!g.pre.trap) pre += `<div class="az-opt"><b>Falle stellen</b> <span>2 Taler</span>${g.canTrap ? `<div class="az-row">${free.map(t => `<button class="btn sm ${this.mode === 'trap:' + t.t ? 'primary' : 'ghost'}" data-trap="${t.t}">${AZ_TRAP[t.t]}</button>`).join('') || '<em>alle gestellt</em>'}</div>` : '<em>erst wenn eine Akte unterwegs ist</em>'}</div>`;
          if (placed.length && !g.pre.dice) pre += `<div class="az-opt"><b>Fallen-Würfel</b> <span>vorher zahlen</span><div class="az-row">${[1, 2, 3].map(n => `<button class="btn sm ghost" data-dice="${n}">${n}× (${[0, 1, 3, 5][n]} T)</button>`).join('')}</div></div>`;
          if (g.dice && g.dice.left) pre += `<div class="az-opt"><b>Würfeln</b><span>noch ${g.dice.left}×</span><div class="az-row"><button class="btn sm primary" data-roll="1">Würfeln</button><button class="btn sm ghost" data-stopdice="1">Aufhören</button></div></div>`;
          if (g.dice && g.dice.rolls.length) pre += `<div class="az-rolls">${g.dice.rolls.map(r => `<span>${AZ_TRAP[r.face]}${r.hit ? ' → ' + AZ_TRAP[r.hit] + ' weg' : ''}</span>`).join('')}</div>`;
          if (!me.envUsed) pre += `<div class="az-opt"><b>Maulwurf entlarven</b><button class="btn sm ${this.mode === 'expose' ? 'primary' : 'ghost'}" data-expose="1">${this.mode === 'expose' ? 'Spion antippen…' : 'Umschlag öffnen'}</button></div>`;
          html += `<div class="az-box pre"><h3>Vor dem Zug</h3>${pre}</div>`;
        }
      } else if (step === 'card') {
        html += `<div class="az-box"><h3>${AZ_CARD[g.card.c][0]}</h3><p>${this.sel != null ? 'Tippe auf ein leuchtendes Feld' : 'Tippe den Spion an, der genau ' + g.card.steps + ' Felder ziehen soll'}</p></div>`;
      } else if (step === 'spaeh') {
        html += `<div class="az-box"><h3>Spähen</h3><p>Tippe einen Feind-Spion an – du (und dein Partner) seht seine Nummer.</p></div>`;
      } else if (step === 'grau') {
        const placed = g.traps.filter(t => t.pos);
        html += `<div class="az-box"><h3>Lady Grau</h3>
          ${!g.grau.trapDone && placed.length ? `<p>Falle wegräumen:</p><div class="az-row">${placed.map(t => `<button class="btn sm ghost" data-gtrap="${t.t}">${AZ_TRAP[t.t]}</button>`).join('')}</div>` : ''}
          <p>${g.grauT.length ? 'Tippe einen Feind-Spion außerhalb der Botschaften an – sie greift ihn an.' : 'Kein Feind außerhalb einer Botschaft.'}</p>
          <button class="btn ghost" data-gdone="1">Fertig</button></div>`;
      }
    } else if (g.phase === 'play') {
      const c = g.players[g.cur];
      html += `<div class="az-box wait"><p><b style="color:${c.color}">${esc(c.name)}</b> (${AZ_ROLE[g.cur]}) ist am Zug…</p></div>`;
    }
    if (g.lastCard && now() - g.lastCard.t < 30000) {
      const lc = g.lastCard;
      html += `<div class="az-last"><div class="az-card face">${azCardArt(lc.c)}<b>${AZ_CARD[lc.c][0]}</b></div><div><small>${esc(g.players[lc.p].name)} nahm die ${lc.pos + 1}. Karte</small><p>${AZ_CARD[lc.c][1]}</p></div></div>`;
    }
    html += `<div class="az-box info"><span>Kiste: <b>${g.box}</b> Taler</span><span>Fallen: ${g.traps.map(t => `<i class="${t.pos ? 'on' : ''}">${AZ_TRAP[t.t]}</i>`).join(' ')}</span></div>`;
    const el = $('#azPanel');
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
  },
  clickPanel(e) {
    const g = G(); if (!g) return;
    const b = e.target.closest('button'); if (!b) return;
    SFX.play('click');
    const d = b.dataset;
    if (d.env) return doAct('envelope', { num: +d.env });
    if (d.card) { this.sel = null; return doAct('card', { pos: +d.card }); }
    if (d.trap) { this.mode = this.mode === 'trap:' + d.trap ? null : 'trap:' + d.trap; this.sel = null; return this.update(g); }
    if (d.dice) { if (confirm(`${d.dice}× würfeln für ${[0, 1, 3, 5][+d.dice]} Taler? Geld gibt es nicht zurück.`)) doAct('dice', { n: +d.dice }); return; }
    if (d.roll) return doAct('roll');
    if (d.stopdice) return doAct('stopDice');
    if (d.expose) { this.mode = this.mode === 'expose' ? null : 'expose'; this.sel = null; return this.update(g); }
    if (d.gtrap) return doAct('grauTrap', { t: d.gtrap });
    if (d.gdone) return doAct('grauDone');
  },
  /* ---------- Zoff ---------- */
  zoffBox(g) {
    const el = $('#azZoff'), z = g.zoff;
    let html = '';
    const passive = !z || !(z.p === g.me || z.defP === g.me || (z.def == null && z.p === g.me));
    if (z && g.phase === 'play' && g.me >= 0) {
      const att = z.gray ? 'Lady Grau' : `${AZ_ROLE[z.p]}`;
      const defName = z.defP != null ? AZ_ROLE[z.defP] : '?';
      if (z.def == null) {
        html = z.p === g.me ? `<div class="az-zin"><h2>Zoff!</h2><p>Mehrere Gegner – gegen wen zuerst?</p><div class="az-row">${z.queue.map(s => { const sp = g.spies[s]; return `<button class="btn primary" data-ztarget="${s}">${AZ_ROLE[sp.owner]}${sp.num != null ? ' Nr. ' + sp.num : ''}${sp.carry != null ? ' (Akte)' : ''}</button>`; }).join('')}</div></div>`
          : `<div class="az-zin"><h2>Zoff!</h2><p>${att} wählt den Gegner…</p></div>`;
      } else {
        const iAtt = z.p === g.me, iDef = z.defP === g.me;
        const done = iAtt ? z.aDone : iDef ? z.dDone : true;
        const title = iAtt ? (z.gray ? 'Lady Grau greift an!' : 'Du greifst an!') : iDef ? `${att} greift dich an!` : `Zoff: ${att} gegen ${defName}`;
        const txt = iAtt ? 'Wähle geheim deinen Plan. Errät der Gegner ihn, verlierst du.' : iDef ? 'Errate den Plan des Angreifers – dann gewinnst du.' : 'Die beiden wählen ihre Pläne…';
        html = `<div class="az-zin"><h2>${title}</h2><p>${txt}</p>
          ${(iAtt || iDef) && !done ? `<div class="az-plans">${['A', 'B', 'C'].map(c => `<button class="az-plan" data-plan="${c}"><b>${c}</b><span>${AZ_PLAN[c]}</span></button>`).join('')}</div>` : `<p class="az-wait">${done && (iAtt || iDef) ? 'Gewählt – warte auf den anderen…' : ''}</p>`}
          <small>Angreifer gewinnt, wenn die Pläne verschieden sind (2:1).</small></div>`;
      }
    } else if (g.lastZoff && now() - g.lastZoff.t < 5000) {
      const L = g.lastZoff;
      const winName = L.attWins ? (L.gray ? 'Lady Grau' : AZ_ROLE[L.attP]) : AZ_ROLE[L.defP];
      html = `<div class="az-zin res"><h2>${winName} gewinnt den Zoff</h2>
        <div class="az-plans show"><div class="az-plan ${L.attWins ? 'win' : ''}"><small>${L.gray ? 'Lady Grau' : AZ_ROLE[L.attP]}</small><b>${L.a}</b><span>${AZ_PLAN[L.a]}</span></div>
        <div class="az-vs">gegen</div><div class="az-plan ${L.attWins ? '' : 'win'}"><small>${AZ_ROLE[L.defP]}</small><b>${L.d}</b><span>${AZ_PLAN[L.d]}</span></div></div>
</div>`;
    }
    // nur wer selbst wählen muss, bekommt das große Fenster; alles andere steht in der Seitenleiste
    const big = html && !passive ? html : '', small = html && passive ? html : '';
    if (el.dataset.h !== big) { el.innerHTML = big; el.dataset.h = big; }
    el.className = 'az-zoff' + (big ? ' show' : '');
    const rs = $('#azRes');
    if (rs.dataset.h !== small) { rs.innerHTML = small; rs.dataset.h = small; }
    // Ergebnis-Anzeige nach ein paar Sekunden ausblenden
    clearTimeout(this.zT);
    if (!z && html) this.zT = setTimeout(() => { const gg = G(); if (gg && gg.id === g.id) this.zoffBox(gg); else { el.className = 'az-zoff'; el.innerHTML = ''; el.dataset.h = ''; $('#azRes').innerHTML = ''; $('#azRes').dataset.h = ''; } }, Math.max(200, 5200 - (now() - g.lastZoff.t)));
  },
  hint(g) { return ''; },
  score(p) { return `${p.money} T`; },
  stat(p, i, g) {
    const n = g.spies.filter(s => s.owner === i);
    const jail = n.filter(s => s.pos === 'K').length, carry = n.some(s => s.carry != null);
    return `<span>${AZ_ROLE[i]} · Team ${p.team ? 'Weiß' : 'Schwarz'}</span>${p.out ? '<span class="az-out">ausgeschieden</span>' : `<span>${jail ? jail + ' im Knast' : ''}${carry ? (jail ? ' · ' : '') + 'trägt Akte' : ''}</span>`}`;
  },
  fx(f, g) {
    if (f.k === 'move') SFX.play('drop');
    if (f.k === 'zoff') { SFX.play('robber'); }
    if (f.k === 'zoffEnd') { SFX.play(f.attWins ? 'capture' : 'error'); }
    if (f.k === 'card') SFX.play('dev');
    if (f.k === 'grab') { SFX.play('devplay'); banner('Akte geschnappt!', g.players[g.spies[f.s].owner].color); }
    if (f.k === 'trap') SFX.play('settlement');
    if (f.k === 'roll') SFX.play('dice');
    if (f.k === 'expose') { SFX.play(f.ok ? 'award' : 'robber'); banner(f.ok ? 'Maulwurf entlarvt!' : 'Falscher Verdacht!', g.players[f.p].color); }
    if (f.k === 'out') SFX.play('robber');
    if (f.k === 'bonus' && f.p === g.me) banner('Nochmal dran!', g.players[g.me].color);
  },
};
