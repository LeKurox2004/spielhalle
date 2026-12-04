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
// Kampfkarte „Geheimplan“: Waffe oben, Buchstabe unten links, Spion unten rechts
// look: 0 = Team Schwarz (gefüllt), 1 = Team Weiß (umrandet), 'g' = Lady Grau
function azPlanArt(c, look) {
  const I = '#1c2433', P = '#ef6f9a';
  const coat = look === 0 ? I : look === 'g' ? '#b9b9b9' : '#fbf6ea';
  const weapon = c === 'A'
    ? `<g transform="rotate(38 34 26)"><path d="M31 46 L30 30 Q24 10 34 4 Q45 8 39 30 L37 46 Q34 50 31 46 Z" fill="#9c4f86" stroke="${I}" stroke-width="1.6"/><path d="M33 10 l3 2 M36 16 l3 1 M31 18 l2 2 M35 23 l3 1 M32 27 l2 1" stroke="${I}" stroke-width=".9"/></g>`
    : c === 'B'
    ? `<path d="M22 46 L26 30 Q18 22 22 10 M26 30 Q34 22 38 12" fill="none" stroke="#8f3f6e" stroke-width="5" stroke-linecap="round"/><path d="M22 11 Q30 22 38 13" fill="none" stroke="${I}" stroke-width="1.1"/><path d="M27 15 h10 l3 6 h-12 z" fill="#5cc3e8" stroke="${I}" stroke-width="1.3"/>`
    : `<g transform="rotate(-35 30 26)"><rect x="18" y="16" width="26" height="12" rx="2" fill="#e0245e" stroke="${I}" stroke-width="1.6"/><path d="M22 16 v12 M28 16 v12 M34 16 v12" stroke="${I}" stroke-width=".6" opacity=".5"/><path d="M44 22 q5 -2 6 -7" fill="none" stroke="${I}" stroke-width="1.6"/><path d="M50 15 l2 -3 M50 15 l3 0 M50 15 l0 -3" stroke="#f5a623" stroke-width="1.4" stroke-linecap="round"/></g>`;
  const letter = look === 0
    ? `<text x="15" y="90" text-anchor="middle" font-size="26" font-weight="900" font-family="Georgia, serif" fill="${I}">${c}</text>`
    : `<text x="15" y="90" text-anchor="middle" font-size="26" font-weight="400" font-family="Georgia, serif" fill="#fbf6ea" stroke="${I}" stroke-width="1">${c}</text>`;
  const spy = `<g stroke="${I}" stroke-width="1.5" stroke-linejoin="round">
      <path d="M36 98 L34 74 Q42 66 52 70 L58 98 Z" fill="${coat}"/>
      <path d="M38 66 Q37 58 44 57 Q51 57 51 65 Q49 71 43 71 Z" fill="#fbf6ea"/>
      <path d="M41 63 L27 77 L45 68 Z" fill="${P}"/>
      <path d="M39 62 h12" stroke-width="3"/>
      <path d="M30 56 L58 52" stroke-width="2.2"/><path d="M38 55 Q42 43 52 52 Z" fill="${coat}"/><path d="M39 52 Q45 50 51 51" stroke="${look === 0 ? '#fbf6ea' : I}" stroke-width="1.2"/>
      <path d="M44 84 q4 -3 6 2" fill="${P}"/>
    </g>`;
  return `<svg viewBox="0 0 60 100" class="az-plansvg"><rect x="1" y="1" width="58" height="98" rx="5" fill="#fbf6ea" stroke="#d8cfbb" stroke-width="1.5"/><g transform="translate(30 30) scale(1.22) translate(-30 -27)">${weapon}</g><text x="15" y="62" text-anchor="middle" font-size="6" font-family="Arial, sans-serif" fill="${I}">Geheim-</text><text x="15" y="68.5" text-anchor="middle" font-size="6" font-family="Arial, sans-serif" fill="${I}">plan</text>${letter}${spy}</svg>`;
}
const azStroke = role => role === 1 ? '#2a2d35' : role === 3 ? '#0d3b66' : '#fff';
const AZ_FILL = ['#1d1f25', '#f4f6fa', '#d63a5a', '#4aa8ff']; // Figuren/Botschaften (Spielerfarbe ist für Schrift)
const AZ_PLATE = ['#4a4e58', '#cfd5de', '#f07a92', '#8cc8ff']; // Platte unter der Botschaft (Teamfarbe, etwas heller/dunkler)

// kleine Grafiken
function azSpySvg(color, stroke, x = 0, y = 0, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-15 16 L0 -14 L15 16 Z" fill="${color}" stroke="${stroke}" stroke-width="3" stroke-linejoin="round"/>
    <ellipse cx="0" cy="-12" rx="19" ry="5.5" fill="${color}" stroke="${stroke}" stroke-width="3"/><path d="M-7 -13 Q0 -30 7 -13" fill="${color}" stroke="${stroke}" stroke-width="3"/>
    <path d="M-3 -4 L-14 4 L-2 1 Z" fill="${stroke}" opacity=".85"/></g>`;
}
// Fallen-Münze: hellblaue Scheibe, rosa Zackenstern, schwarzes Feld, Motiv in der Mitte (Maße auf 100 gerechnet)
function azTrapSvg(t, size = 44) {
  const I = '#1c2433';
  const star = Array.from({ length: 32 }, (_, k) => { const r = k % 2 ? 31 : 43, w = k * Math.PI / 16; return (r * Math.cos(w)).toFixed(1) + ',' + (r * Math.sin(w)).toFixed(1); }).join(' ');
  const field = t === 'gift' ? '<rect x="-25" y="-25" width="50" height="50" fill="#111"/>' : '<rect x="-25" y="-25" width="50" height="50" fill="#111" transform="rotate(45)"/>';
  const ic = azTrapIcon(t);
  return `<g class="az-trap" transform="scale(${size / 100})"><circle r="50" fill="#8ec5e6" stroke="${I}" stroke-width="2.5"/><circle r="45" fill="none" stroke="${I}" stroke-width="1.2"/><polygon points="${star}" fill="#f08cb4" stroke="${I}" stroke-width="1.2"/>${field}${ic}</g>`;
}
function azTrapIcon(t) {
  const I = '#1c2433';
  return t === 'schlange'
    ? `<path d="M2 26 C-14 20 14 8 -2 -2 C-12 -8 6 -14 0 -20" fill="none" stroke="#ffd43b" stroke-width="6" stroke-linecap="round"/><path d="M-6 -22 Q2 -32 10 -22 Q4 -16 -6 -22 Z" fill="#ffd43b"/><circle cx="3" cy="-23" r="1.6" fill="${I}"/>`
    : t === 'magnet'
    ? `<path d="M12 -12 H-6 A12 12 0 0 0 -6 12 H12" fill="none" stroke="#8ec5e6" stroke-width="9"/><path d="M10 -16.5 h8 v9 h-8z M10 7.5 h8 v9 h-8z" fill="#e0245e"/>`
    : `<path d="M-4 -20 h8 v6 l8 6 v24 h-24 v-24 l8 -6z" fill="#1f8a4c" stroke="#0b3d24" stroke-width="1.5"/><path d="M-8 2 l16 9 M8 2 l-16 9" stroke="#f4f1e6" stroke-width="3.2" stroke-linecap="round"/><circle cx="-9" cy="1" r="2.2" fill="#f4f1e6"/><circle cx="9" cy="1" r="2.2" fill="#f4f1e6"/><circle cx="-9" cy="12" r="2.2" fill="#f4f1e6"/><circle cx="9" cy="12" r="2.2" fill="#f4f1e6"/>`;
}
// Fallen-Würfel (schräg von oben): vorne das gewürfelte Bild, oben und rechts die anderen beiden
function azDieSvg(face, px = 60) {
  const I = '#1c2433', others = ['schlange', 'magnet', 'gift'].filter(t => t !== face);
  return `<svg class="az-die" viewBox="-4 -6 106 106" width="${px}" height="${px}">
    <path d="M0 18 L20 -2 H98 L78 18 Z" fill="#e9e2cf" stroke="${I}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M78 18 L98 -2 V76 L78 96 Z" fill="#d6ceb8" stroke="${I}" stroke-width="3" stroke-linejoin="round"/>
    <rect x="0" y="18" width="78" height="78" rx="6" fill="#fbf6ea" stroke="${I}" stroke-width="3"/>
    <g transform="translate(39 57) scale(.95)">${azTrapIcon(face)}</g>
    <g transform="translate(49 8) scale(.42 .2)">${azTrapIcon(others[0])}</g>
    <g transform="translate(88 47) scale(.2 .55) skewY(-45)">${azTrapIcon(others[1])}</g>
  </svg>`;
}
// Taler: Goldmünze mit großem T und „EIN TALER“
function azCoinSvg(id) {
  const I = '#4a3000';
  return `<g class="az-coin"><circle r="50" fill="#f2b51d" stroke="${I}" stroke-width="3"/><circle r="42" fill="#f7c63f" stroke="${I}" stroke-width="1.5"/>
    <path id="azArcT${id}" d="M-34 0 A34 34 0 0 1 34 0" fill="none"/><path id="azArcB${id}" d="M-36 2 A36 36 0 0 0 36 2" fill="none"/>
    <text font-size="15" font-weight="900" font-family="Georgia, serif" fill="${I}" letter-spacing="2"><textPath href="#azArcT${id}" startOffset="50%" text-anchor="middle">EIN</textPath></text>
    <text font-size="14" font-weight="900" font-family="Georgia, serif" fill="${I}" letter-spacing="2"><textPath href="#azArcB${id}" startOffset="50%" text-anchor="middle" dominant-baseline="hanging">TALER</textPath></text>
    <path d="M-20 -22 H20 V-10 H7 V24 H-7 V-10 H-20 Z" fill="#f9d566" stroke="${I}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M-16 -18 l6 6 M-6 -18 l6 6 M4 -18 l6 6 M-3 -6 l6 6 M-3 4 l6 6 M-3 14 l6 6" stroke="${I}" stroke-width="1.3" opacity=".55"/></g>`;
}
let azCoinN = 0;
const azCoin = (px = 18) => `<svg class="az-coin-ic" viewBox="-52 -52 104 104" width="${px}" height="${px}">${azCoinSvg('c' + (azCoinN++))}</svg>`;
const azTrapIc = (t, px = 22) => `<svg class="az-coin-ic" viewBox="-52 -52 104 104" width="${px}" height="${px}">${azTrapSvg(t, 100)}</svg>`;
// Bazong-Form (kleiner Kopf, schmaler Hals, dicker Bauch), liegend, Mitte bei 0
const AZ_BAZONG = 'M-16 -6 L-1.1 -6 A20 20 0 1 1 -1.1 6 L-16 6 A11 11 0 1 1 -16 -6 Z';
function azAkteSvg(team, x = 0, y = 0, s = 1) {
  const c = team === 0 ? '#26272c' : '#f3f4f7', st = team === 0 ? '#f5b942' : '#b07a10';
  return `<g transform="translate(${x} ${y}) scale(${s * .42})" class="az-akte"><path d="${AZ_BAZONG}" fill="${c}" stroke="${st}" stroke-width="5" stroke-linejoin="round"/><path d="M8 -9 q8 -3 14 4" fill="none" stroke="${st}" stroke-width="3.5" stroke-linecap="round" opacity=".8"/></g>`;
}
// Lady Grau: breiter Hut, Brille, graues kariertes Kleid
function azLadySvg(sc = 1) {
  const I = '#1c2433';
  return `<g transform="scale(${sc})" stroke="${I}" stroke-linejoin="round" stroke-linecap="round">
    <path d="M0 -6 L-15 20 H15 Z" fill="#b9b9b9" stroke-width="2.6"/>
    <path d="M-11 12 H11 M-7 4 H7 M-13 17 L5 -1 M-7 20 L9 4 M1 20 L12 9" stroke-width="1" opacity=".55"/>
    <circle cy="-10" r="6" fill="#fbf6ea" stroke-width="2.4"/>
    <path d="M-4 -11 h3 M1 -11 h3" stroke-width="1.8"/>
    <ellipse cy="-15" rx="15" ry="3.6" fill="#b9b9b9" stroke-width="2.4"/>
    <path d="M-6 -15 Q0 -26 6 -15" fill="#b9b9b9" stroke-width="2.4"/>
    <path d="M9 4 L19 -6" stroke-width="2"/>
  </g>`;
}
// Spion im Profil (Hut, lange Nase, Mantel) – F = Füllung, I = Tinte
function azInkSpy(x, y, s, F, I, flip) {
  return `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})" stroke="${I}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
    <path d="M-7 4 L-10 22 L10 22 L6 4 Z" fill="${F}"/>
    <path d="M-5 -6 Q-6 4 2 4 L18 -1 L4 -4 Z" fill="#fbf6ea"/>
    <circle cx="1" cy="-3" r="1.3" fill="${I}" stroke="none"/>
    <path d="M-13 -7 L13 -9" stroke-width="2.6"/><path d="M-7 -8 Q-4 -19 6 -9 Z" fill="${F}"/>
  </g>`;
}
function azCardArt(c, id, team) {
  const I = '#1c2433', F = team === 1 ? '#fbf6ea' : I, v = +(String(id || '').split('.')[1] || 0);
  const num = { m2: 2, m3: 3, m4: 4, pause: 0 }[c];
  const head = num != null ? `<text x="8" y="17" font-size="15" font-weight="800" font-family="Fredoka, sans-serif" fill="${team === 1 ? '#fbf6ea' : I}" stroke="${I}" stroke-width="${team === 1 ? 1.4 : 0}">${num}</text>`
    : c === 'grau' ? `<text x="30" y="17" text-anchor="middle" font-size="11" font-weight="900" font-family="Fredoka, sans-serif" fill="${I}" transform="rotate(-6 30 14)">LECHZ!</text>`
    : c === 'pech' ? `<text x="30" y="17" text-anchor="middle" font-size="8" font-weight="900" font-family="Fredoka, sans-serif" fill="${I}" transform="rotate(-6 30 14)">SCHLUCHZ!</text>`
    : c === 'scheck' ? `<text x="30" y="17" text-anchor="middle" font-size="10" font-weight="900" font-family="Fredoka, sans-serif" fill="${I}">SCHECK</text>`
    : `<text x="30" y="17" text-anchor="middle" font-size="10" font-weight="900" font-family="Fredoka, sans-serif" fill="${I}">GUCK!</text>`;
  const wheel = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fbf6ea" stroke="${I}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="1.5" fill="${I}"/>`;
  const speed = (y) => `<path d="M4 ${y} h7 M2 ${y + 5} h9 M5 ${y + 10} h6" stroke="${I}" stroke-width="1.5" stroke-linecap="round"/>`;
  let art = '';
  if (c === 'm2' && v === 0) art = `${speed(50)}${wheel(20, 64, 8)}${wheel(44, 64, 8)}<path d="M20 64 L28 52 L40 52 L44 64 M28 52 L32 64 L40 52 M40 52 L38 46" fill="none" stroke="${I}" stroke-width="2.2"/>${azInkSpy(30, 34, .95, F, I)}`;
  else if (c === 'm2' && v === 1) art = `<circle cx="30" cy="40" r="17" fill="${F}" stroke="${I}" stroke-width="2"/><path d="M13 40 Q30 30 47 40 M14 33 Q30 24 46 33 M30 23 V57 M20 26 Q24 40 22 56 M40 26 Q36 40 38 56" fill="none" stroke="${team === 1 ? I : '#fbf6ea'}" stroke-width="1.1"/><path d="M18 52 L25 66 M42 52 L35 66" stroke="${I}" stroke-width="1.5"/><rect x="24" y="64" width="12" height="9" rx="2" fill="#fbf6ea" stroke="${I}" stroke-width="2"/>${azInkSpy(30, 58, .55, F, I)}`;
  else if (c === 'm2') art = `<rect x="8" y="56" width="44" height="14" rx="7" fill="${F}" stroke="${I}" stroke-width="2"/>${[15, 25, 35, 45].map(x => wheel(x, 63, 3.6)).join('')}<rect x="14" y="44" width="30" height="12" rx="3" fill="${F}" stroke="${I}" stroke-width="2"/><path d="M44 49 h12" stroke="${I}" stroke-width="3"/>${azInkSpy(26, 30, .85, F, I)}`;
  else if (c === 'm3' && v === 0) art = `<circle cx="44" cy="24" r="4" fill="none" stroke="${I}" stroke-width="1.5"/><circle cx="50" cy="19" r="5" fill="none" stroke="${I}" stroke-width="1.5"/><rect x="8" y="38" width="14" height="20" fill="${F}" stroke="${I}" stroke-width="2"/><rect x="22" y="44" width="28" height="14" rx="6" fill="${F}" stroke="${I}" stroke-width="2"/><path d="M40 44 V32 h6 V44" fill="${F}" stroke="${I}" stroke-width="2"/><path d="M6 36 h18" stroke="${I}" stroke-width="3"/>${wheel(15, 64, 6)}${wheel(30, 64, 5)}${wheel(43, 64, 5)}<path d="M4 72 H56" stroke="${I}" stroke-width="1.5"/>${azInkSpy(15, 32, .6, F, I)}`;
  else if (c === 'm3') art = `<path d="M8 30 H52" stroke="${I}" stroke-width="2.4"/><path d="M30 30 V36" stroke="${I}" stroke-width="2"/><ellipse cx="28" cy="48" rx="14" ry="11" fill="${F}" stroke="${I}" stroke-width="2"/><path d="M41 46 L56 42 L56 48 L41 52" fill="${F}" stroke="${I}" stroke-width="2"/><path d="M20 60 L18 66 M36 60 L38 66 M12 66 H44" stroke="${I}" stroke-width="2"/><circle cx="24" cy="46" r="6" fill="#fbf6ea" stroke="${I}" stroke-width="1.6"/>${azInkSpy(24, 46, .42, F, I)}`;
  else if (c === 'm4') art = `<g transform="rotate(-40 30 46)"><path d="M30 18 Q40 30 38 60 H22 Q20 30 30 18 Z" fill="${F}" stroke="${I}" stroke-width="2"/><path d="M22 52 L14 64 L22 60 M38 52 L46 64 L38 60" fill="${F}" stroke="${I}" stroke-width="2" stroke-linejoin="round"/><path d="M25 61 L30 76 L35 61" fill="#fbf6ea" stroke="${I}" stroke-width="2"/><circle cx="30" cy="36" r="5" fill="#fbf6ea" stroke="${I}" stroke-width="1.6"/></g>${speed(64)}`;
  else if (c === 'pause') art = `<path d="M16 58 L20 74 H40 L44 58 Z" fill="#c9c3b5" stroke="${I}" stroke-width="2"/><text x="30" y="70" text-anchor="middle" font-size="6.5" font-weight="900" fill="${I}">ZEMENT</text>${azInkSpy(30, 40, 1, F, I)}<path d="M14 30 l-4 -3 M14 36 h-5 M46 30 l4 -3 M46 36 h5" stroke="${I}" stroke-width="1.5" stroke-linecap="round"/>`;
  else if (c === 'scheck') art = `<g transform="translate(30 46) scale(.34)">${azCoinSvg('k' + (azCoinN++))}</g><text x="30" y="76" text-anchor="middle" font-size="11" font-weight="900" font-family="Fredoka, sans-serif" fill="${I}">+3</text><path d="M10 28 l4 4 M50 28 l-4 4 M30 24 v5" stroke="${I}" stroke-width="1.6" stroke-linecap="round"/>`;
  else if (c === 'grau') art = `<path d="M30 40 L16 72 H44 Z" fill="#b9b9b9" stroke="${I}" stroke-width="2"/><path d="M16 72 H44 M20 64 H40 M24 56 H36 M18 68 L42 48 M24 72 L44 58" stroke="${I}" stroke-width=".8" opacity=".7"/><circle cx="30" cy="34" r="6" fill="#fbf6ea" stroke="${I}" stroke-width="2"/><ellipse cx="30" cy="29" rx="14" ry="3.5" fill="#b9b9b9" stroke="${I}" stroke-width="2"/><path d="M24 29 Q30 20 36 29" fill="#b9b9b9" stroke="${I}" stroke-width="2"/><path d="M27 34 h2 M31 34 h2" stroke="${I}" stroke-width="1.6"/><path d="M38 46 L50 38" stroke="${I}" stroke-width="1.6"/><path d="M48 34 l4 2 -2 4" fill="none" stroke="${I}" stroke-width="1.4"/>`;
  else if (c === 'spaeh') art = `${azInkSpy(26, 50, 1.1, F, I)}<g transform="translate(40 44)"><rect x="-3" y="-5" width="7" height="10" rx="2" fill="${F}" stroke="${I}" stroke-width="1.8"/><rect x="5" y="-5" width="7" height="10" rx="2" fill="${F}" stroke="${I}" stroke-width="1.8"/></g><path d="M52 40 l4 -3 M53 46 h4 M52 52 l4 3" stroke="${I}" stroke-width="1.4" stroke-linecap="round"/>`;
  else art = `${azInkSpy(30, 46, 1.15, F, I)}<path d="M34 46 q-2 6 0 9 q2 -3 0 -9 M38 44 q-2 7 0 11 q2 -4 0 -11" fill="#7cc3ff" stroke="${I}" stroke-width="1"/><path d="M20 30 q2 -4 6 -3" fill="none" stroke="${I}" stroke-width="1.4"/><path d="M14 72 q16 -6 32 0" fill="none" stroke="${I}" stroke-width="1.4" stroke-dasharray="2 3"/>`;
  return `<svg viewBox="0 0 60 84" class="az-cardsvg"><rect x="1" y="1" width="58" height="82" rx="6" fill="#fbf6ea" stroke="#d8cfbb" stroke-width="1.5"/>${head}${art}</svg>`;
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
      // Fußspuren: schwarze laufen in Pfeilrichtung, weiße entgegen (Sohle vorn, Absatz hinten)
      const ang = Math.atan2(dy, dx) * 180 / Math.PI, len = Math.hypot(x1 - x0, y1 - y0);
      const gap = dot ? 52 : 30, cnt = Math.max(2, Math.floor(len / gap));
      if (dot) paths += `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" class="az-trk dot"/>`;
      for (let k = 0; k < cnt; k++) {
        const f = (k + .5) / cnt, side = k % 2 ? 1 : -1;
        const bx = x0 + (x1 - x0) * f, by = y0 + (y1 - y0) * f;
        paths += `<g class="az-foot blk" transform="translate(${bx + nx * (off + 2 + side * 3)} ${by + ny * (off + 2 + side * 3)}) rotate(${ang})"><ellipse cx="3" cy="0" rx="7.5" ry="4.6"/><ellipse cx="-8.5" cy="0" rx="3.6" ry="3.4"/></g>`;
        const wf = 1 - f;
        const wx = x0 + (x1 - x0) * wf, wy = y0 + (y1 - y0) * wf;
        paths += `<g class="az-foot wht" transform="translate(${wx - nx * (off + 2 + side * 3)} ${wy - ny * (off + 2 + side * 3)}) rotate(${ang + 180})"><ellipse cx="3" cy="0" rx="7.5" ry="4.6"/><ellipse cx="-8.5" cy="0" rx="3.6" ry="3.4"/></g>`;
      }
    }
    // Knast in der Mitte
    const cx = B.w / 2, cy = B.h / 2;
    let jail = '';
    // Zellen in der Farbe des Spielers, dem sie gehören
    const cell = (x, y, o) => `<g transform="translate(${x} ${y})"><circle r="19" class="az-cell" style="fill:${AZ_FILL[o]}"/><path d="M-8 -15 V15 M0 -18 V18 M8 -15 V15" class="az-bars" style="stroke:${azStroke(o)}"/></g>`;
    const coin = (x, y, r) => `<g transform="translate(${x} ${y}) scale(${r / 50})">${azCoinSvg('map')}</g>`;
    if (g.n === 4) {
      let cells = '';
      for (let o = 0; o < 4; o++) for (let k = 0; k < 3; k++) { const [x, y] = this.jailSpot(g, o, k); cells += cell(x, y, o); }
      jail = `<circle cx="${cx}" cy="${cy}" r="168" class="az-roof"/><circle cx="${cx}" cy="${cy}" r="168" class="az-roof-t"/>
        <circle cx="${cx}" cy="${cy}" r="142" class="az-floor"/>
        ${[0, 90, 180, 270].map(a => `<line x1="${cx}" y1="${cy}" x2="${cx + Math.cos(a * Math.PI / 180) * 142}" y2="${cy + Math.sin(a * Math.PI / 180) * 142}" class="az-wall"/>`).join('')}
        ${cells}<circle cx="${cx}" cy="${cy}" r="44" class="az-lawn"/>${coin(cx, cy, 34)}
        <g transform="translate(${cx} ${cy - 112})"><rect x="-42" y="-13" width="84" height="24" rx="4" class="az-sign"/><text y="5" class="az-sign-t">KNAST</text></g>`;
    } else {
      let cells = '';
      for (let o = 0; o < 2; o++) for (let k = 0; k < 3; k++) { const [x, y] = this.jailSpot(g, o, k); cells += cell(x, y, o); }
      const palm = (x, y, f) => `<g transform="translate(${x} ${y}) scale(${f} 1)" class="az-palm"><path d="M0 0 Q6 -30 2 -58" class="az-trunk"/><path d="M2 -58 Q-24 -66 -40 -48 Q-20 -58 2 -58 Q-6 -84 -30 -92 Q-6 -78 2 -58 Q18 -86 44 -84 Q20 -74 2 -58 Q30 -62 44 -40 Q24 -56 2 -58Z"/></g>`;
      jail = `<rect x="${cx - 185}" y="${cy - 132}" width="355" height="204" rx="60" class="az-island"/>
        ${palm(cx + 140, cy + 60, -.55)}${palm(cx - 160, cy + 62, .5)}
        <rect x="${cx - 160}" y="${cy - 108}" width="180" height="66" rx="8" class="az-floor"/><rect x="${cx - 166}" y="${cy - 118}" width="192" height="12" class="az-roof-s"/>
        <rect x="${cx - 160}" y="${cy - 10}" width="180" height="66" rx="8" class="az-floor"/><rect x="${cx - 166}" y="${cy - 20}" width="192" height="12" class="az-roof-s"/>
        ${cells}${coin(cx + 92, cy - 30, 34)}
        <g transform="translate(${cx - 70} ${cy - 31})"><rect x="-42" y="-12" width="84" height="22" rx="4" class="az-sign"/><text y="5" class="az-sign-t">KNAST</text></g>`;
    }
    let nodes = '';
    for (const n of B.nodes) {
      if (n.kind === 'emb') {
        const col = AZ_FILL[n.role];
        const st = azStroke(n.role);
        // Botschaft = Platte in Teamfarbe mit zwei Plätzen für Spione und einer Mulde für die Akte
        const slot = AZ_PLATE[n.role];
        nodes += `<g class="az-node emb" data-node="${n.id}" transform="translate(${n.x} ${n.y})">
          <rect x="-84" y="-74" width="168" height="146" rx="34" fill="${col}" class="az-emb-team ${n.role % 2 ? 'w' : 'b'}"/><rect x="-84" y="-74" width="168" height="146" rx="34" fill="${col}" class="az-emb" stroke="${st}"/>
          <path transform="translate(0 -38) scale(1.25)" d="${AZ_BAZONG}" fill="${slot}" stroke="${st}" stroke-width="2.4"/>
          <circle cx="-36" cy="26" r="30" fill="${slot}" stroke="${st}" stroke-width="3"/><circle cx="36" cy="26" r="30" fill="${slot}" stroke="${st}" stroke-width="3"/>
          <circle r="78" class="az-hit"/></g>`;
      } else if (n.kind === 'cross') {
        nodes += `<g class="az-node cross" data-node="${n.id}" transform="translate(${n.x} ${n.y})"><circle r="38" class="az-cross"/><path d="M-14 0 Q0 -14 14 0 Q0 14 -14 0z" fill="#fff"/><circle r="5" fill="#13233a"/><circle r="44" class="az-hit"/></g>`;
      } else {
        nodes += `<g class="az-node" data-node="${n.id}" transform="translate(${n.x} ${n.y})"><circle r="34" class="az-field"/><circle r="44" class="az-hit"/></g>`;
      }
    }
    const W = B.w, H = B.h;
    const fin = (x, y) => `<g transform="translate(${x} ${y})" class="az-doodle"><path d="M-18 0 Q-4 -6 0 -30 Q8 -10 22 0"/><path d="M-34 6 q8 -6 16 0 t16 0 t16 0 t16 0"/></g>`;
    const fish = (x, y) => `<g transform="translate(${x} ${y})" class="az-doodle"><path d="M-16 0 Q0 -12 14 0 Q0 12 -16 0 Z M14 0 l10 -8 v16 z"/><circle cx="-8" cy="-2" r="1.6"/></g>`;
    const gull = (x, y) => `<g transform="translate(${x} ${y})" class="az-doodle"><path d="M-16 0 q8 -10 16 0 q8 -10 16 0"/></g>`;
    const doodles = g.n === 4
      ? fin(W * .5, H * .1) + fish(W * .08, H * .5) + gull(W * .9, H * .45) + fin(W * .5, H * .93) + gull(W * .2, H * .82) + fish(W * .82, H * .2)
      : fin(W * .3, H * .66) + fish(W * .2, H * .38) + gull(W * .85, H * .62) + fish(W * .82, H * .35);
    svg.innerHTML = `<rect x="-30" y="-30" width="${B.w + 60}" height="${B.h + 60}" rx="40" class="az-bg"/>${doodles}${jail}<g>${paths}</g><g id="azNodes">${nodes}</g><g id="azMarks"></g><g id="azItems"></g><g id="azPieces"></g>`;
    this.built = g.id + ':' + g.n;
  },
  jailSpot(g, owner, k) {
    const B = g.board, cx = B.w / 2, cy = B.h / 2;
    if (g.n === 4) {
      const ang = [-45, 45, 135, -135][owner] * Math.PI / 180, base = 92;
      const bx = cx + Math.cos(ang) * base, by = cy + Math.sin(ang) * base;
      return [bx + (k - 1) * 40 * Math.cos(ang + Math.PI / 2), by + (k - 1) * 40 * Math.sin(ang + Math.PI / 2)];
    }
    return [cx - 135 + k * 55, owner === 0 ? cy - 74 : cy + 22];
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
        const spread = nd.kind === 'emb' ? (n <= 2 ? 72 : 50) : 30;
        x = nd.x + (n > 1 ? (k - (n - 1) / 2) * spread : nd.kind === 'emb' ? -36 : 0); y = nd.y + (n > 2 && nd.kind !== 'emb' ? (k % 2 ? 10 : -10) : 0) + (nd.kind === 'emb' ? 26 : 0);
      }
      const role = s.owner, col = AZ_FILL[role], st = azStroke(role);
      let el = pieces.querySelector(`[data-spy="${s.id}"]`);
      if (!el) { el = document.createElementNS(SVGNS, 'g'); el.setAttribute('data-spy', s.id); el.setAttribute('class', 'az-spy'); pieces.appendChild(el); }
      const inner = `${azSpySvg(col, st, 0, 0, s.pos === 'K' ? 1.1 : 1.55)}${s.num != null ? `<g transform="translate(19 17) scale(1.35)"><circle r="10" class="az-num ${s.pub ? 'pub' : ''}"/><text y="4.5" class="az-num-t">${s.num || '–'}</text></g>` : ''}${s.carry != null ? `<g class="az-carry">${azAkteSvg(g.akten[s.carry].team, 0, -44, 1.7)}</g>` : ''}<circle r="30" class="az-hit"/>`;
      if (el.dataset.h !== inner) { el.innerHTML = inner; el.dataset.h = inner; }
      el.style.transform = `translate(${x}px, ${y}px)`;
      el.classList.toggle('sel', this.sel === s.id);
      el.classList.toggle('can', clickable.has(s.id));
      el.classList.toggle('foe', clickable.has(s.id) && s.owner !== g.me);
      seen.add(String(s.id));
    }
    pieces.querySelectorAll('[data-spy]').forEach(el => { if (!seen.has(el.dataset.spy)) el.remove(); });
    // Lady Grau: sitzt im Knast-Hof, beim Angriff steht sie neben ihrem Ziel
    {
      let lady = pieces.querySelector('[data-lady]');
      if (!lady) { lady = document.createElementNS(SVGNS, 'g'); lady.setAttribute('data-lady', '1'); lady.setAttribute('class', 'az-spy az-lady'); lady.innerHTML = azLadySvg(1.6); pieces.appendChild(lady); }
      const B = g.board, cx = B.w / 2, cy = B.h / 2;
      let lx = g.n === 4 ? cx : cx + 92, ly = g.n === 4 ? cy + 222 : cy + 34;
      const z = g.zoff && g.zoff.gray ? g.zoff : null;
      const atk = z && N[z.at];
      if (atk) { lx = atk.x - 34; ly = atk.y - 6; }
      lady.style.transform = `translate(${lx}px, ${ly}px)`;
      lady.classList.toggle('busy', !!atk);
    }
    // Fallen & liegende Akten & Akten in Botschaften
    let items = '';
    g.traps.forEach(t => { if (t.pos && N[t.pos]) items += `<g transform="translate(${N[t.pos].x} ${N[t.pos].y})">${azTrapSvg(t.t)}</g>`; });
    g.akten.forEach(a => {
      if (a.carrier != null || !N[a.pos]) return;
      const nd = N[a.pos];
      items += nd.kind === 'emb' ? azAkteSvg(a.team, nd.x + (a.pos === a.home ? 0 : 20), nd.y - 38 + (a.pos === a.home ? 0 : 8), a.pos === a.home ? 2.5 : 1.8) : azAkteSvg(a.team, nd.x + 26, nd.y - 28, 1.3);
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
    if ((this.mode || '').startsWith('trap:') && nodeEl) { SFX.play('click'); doAct('trap', { trap: this.mode.slice(5), at: nodeEl.dataset.node }); this.mode = null; this.update(g); return; }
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
    let html = `<div class="az-teams">${[0, 1].map(t => `<div class="az-team t${t}"><b>Team ${t ? 'Weiß' : 'Schwarz'}</b><span>${azCoin(14)} ${teamMoney(t)} / ${g.goal} Taler</span><i style="width:${Math.min(100, teamMoney(t) / g.goal * 100)}%"></i></div>`).join('')}</div>`;
    if (me && g.mole) {
      html += `<div class="az-env"><span class="az-env-ic">✉</span><div>Maulwurf bei <b style="color:${g.players[me.target].color}">${AZ_ROLE[me.target]}</b>: Nr. <b>${me.env || '?'}</b>${me.envUsed ? ' <em>(geöffnet)</em>' : ''}
        ${g.n === 4 && g.players[(g.me + 2) % 4] ? `<small>Partner ${esc(g.players[(g.me + 2) % 4].name)}: ${AZ_ROLE[g.players[(g.me + 2) % 4].target]} Nr. ${g.players[(g.me + 2) % 4].env || '?'}</small>` : ''}</div></div>`;
    }
    // Phase: Umschlag
    if (g.phase === 'setup' && g.mole) {
      if (me && !me.ready) html += `<div class="az-box"><h3>Geheimer Umschlag</h3><p>Einer der drei Spione von <b>${AZ_ROLE[me.target]}</b> ist ein Maulwurf. Welche Nummer?</p>
        <div class="az-row">${[1, 2, 3].map(n => `<button class="btn primary" data-env="${n}">Nr. ${n}</button>`).join('')}</div></div>`;
      else html += `<div class="az-box"><p>Warte, bis alle ihren Umschlag versteckt haben… (${g.players.filter(p => p.ready).length}/${g.players.length})</p></div>`;
    } else if (g.phase === 'play' && my) {
      const step = g.step;
      if (step === 'pre' || step === 'bonus') {
        html += `<div class="az-box"><h3>${step === 'bonus' ? 'Nochmal dran!' : 'Dein Zug'}</h3>
          <p>${this.sel != null ? 'Tippe auf ein leuchtendes Feld' : g.moves.length ? 'Tippe einen Spion an, um ihn 1 Feld zu ziehen – oder nimm eine Einsatzkarte:' : 'Kein Spion kann 1 Feld ziehen – nimm eine Einsatzkarte:'}</p>
          <div class="az-cards"><button class="az-cardback" data-card="1" ${g.dice && g.dice.left ? 'disabled' : ''}><span>Karte<br>ziehen</span></button><small>oberste Karte vom ${me.team ? 'weißen' : 'schwarzen'} Stapel – sie kommt danach wieder unter den Stapel</small></div></div>`;
        if (step === 'pre') {
          const jailed = g.spies.filter(s => s.owner === g.me && s.pos === 'K');
          const free = g.traps.filter(t => !t.pos), placed = g.traps.filter(t => t.pos);
          let pre = '';
          if (jailed.length) pre += `<div class="az-opt"><b>Knast</b><span>${jailed.length} Spion${jailed.length > 1 ? 'e' : ''} – tippe ihn an: Freikaufen 1 Taler</span></div>`;
          if (!g.pre.trap) pre += `<div class="az-opt"><b>Falle stellen</b> <span>2 Taler</span>${g.canTrap ? `<div class="az-row">${free.map(t => `<button class="btn sm ${this.mode === 'trap:' + t.t ? 'primary' : 'ghost'}" data-trap="${t.t}">${azTrapIc(t.t, 20)} ${AZ_TRAP[t.t]}</button>`).join('') || '<em>alle gestellt</em>'}</div>` : '<em>erst wenn eine Akte unterwegs ist</em>'}</div>`;
          if (placed.length && !g.pre.dice) pre += `<div class="az-opt"><b>Fallen-Würfel</b> <span>vorher zahlen</span><div class="az-row">${[1, 2, 3].map(n => `<button class="btn sm ghost" data-dice="${n}">${n}× (${[0, 1, 3, 5][n]} T)</button>`).join('')}</div></div>`;
          if (g.dice && g.dice.left) pre += `<div class="az-opt"><b>Würfeln</b><span>noch ${g.dice.left}×</span><div class="az-row"><button class="btn sm primary" data-roll="1">${azDieSvg(['schlange', 'magnet', 'gift'][g.dice.rolls.length % 3], 20)} Würfeln</button><button class="btn sm ghost" data-stopdice="1">Aufhören</button></div></div>`;
          if (g.dice && g.dice.rolls.length) pre += `<div class="az-rolls">${g.dice.rolls.map(r => `<span>${azDieSvg(r.face, 34)} ${AZ_TRAP[r.face]} – ${r.hit ? AZ_TRAP[r.hit] + ' ist weg!' : 'nichts passiert'}</span>`).join('')}</div>`;
          if (g.mole && !me.envUsed) pre += `<div class="az-opt"><b>Maulwurf entlarven</b><button class="btn sm ${this.mode === 'expose' ? 'primary' : 'ghost'}" data-expose="1">${this.mode === 'expose' ? 'Spion antippen…' : 'Umschlag öffnen'}</button></div>`;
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
      html += `<div class="az-last"><div class="az-card face">${azCardArt(lc.c, lc.id, g.players[lc.p].team)}</div><div><small>${esc(g.players[lc.p].name)} zog</small><b>${AZ_CARD[lc.c][0]}</b><p>${AZ_CARD[lc.c][1]}</p></div></div>`;
    }
    // Taler an den Partner schenken (nur zu viert)
    const pi = g.me >= 0 && g.n === 4 ? (g.me + 2) % 4 : -1;
    if (g.phase === 'play' && me && !me.out && pi >= 0 && g.players[pi] && !g.players[pi].out && me.money > 0) {
      html += `<div class="az-box give"><h3>Taler an ${esc(g.players[pi].name)}</h3><div class="az-row">${[1, 2, 5].filter(n => n <= me.money).map(n => `<button class="btn sm ghost" data-give="${n}">${azCoin(16)} ${n} schenken</button>`).join('')}</div></div>`;
    }
    html += `<div class="az-box info"><span>${azCoin(16)} Kiste: <b>${g.box}</b> Taler</span><span>Fallen: ${g.traps.map(t => `<i class="${t.pos ? 'on' : ''}">${azTrapIc(t.t, 18)} ${AZ_TRAP[t.t]}</i>`).join(' ')}</span></div>`;
    const el = $('#azPanel');
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
  },
  clickPanel(e) {
    const g = G(); if (!g) return;
    const b = e.target.closest('button'); if (!b) return;
    SFX.play('click');
    const d = b.dataset;
    if (d.env) return doAct('envelope', { num: +d.env });
    if (d.card) { this.sel = null; return doAct('card'); }
    if (d.give) return doAct('give', { n: +d.give });
    if (d.trap) { this.mode = this.mode === 'trap:' + d.trap ? null : 'trap:' + d.trap; this.sel = null; return this.update(g); }
    if (d.dice) { if (confirm(`${d.dice}× würfeln für ${[0, 1, 3, 5][+d.dice]} Taler? Geld gibt es nicht zurück.`)) doAct('dice', { n: +d.dice }); return; }
    if (d.roll) return doAct('roll');
    if (d.stopdice) return doAct('stopDice');
    if (d.expose) { this.mode = this.mode === 'expose' ? null : 'expose'; this.sel = null; return this.update(g); }
    if (d.gtrap) return doAct('grauTrap', { trap: d.gtrap });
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
          ${(iAtt || iDef) && !done ? `<div class="az-plans">${['A', 'B', 'C'].map(c => `<button class="az-plan" data-plan="${c}">${azPlanArt(c, g.players[g.me].team)}<span>${AZ_PLAN[c]}</span></button>`).join('')}</div>` : `<p class="az-wait">${done && (iAtt || iDef) ? 'Gewählt – warte auf den anderen…' : ''}</p>`}
          <small>Angreifer gewinnt, wenn die Pläne verschieden sind (2:1).</small></div>`;
      }
    } else if (g.lastZoff && now() - g.lastZoff.t < 5000) {
      const L = g.lastZoff;
      const winName = L.attWins ? (L.gray ? 'Lady Grau' : AZ_ROLE[L.attP]) : AZ_ROLE[L.defP];
      html = `<div class="az-zin res"><h2>${winName} gewinnt den Zoff</h2>
        <div class="az-plans show"><div class="az-plan ${L.attWins ? 'win' : ''}"><small>${L.gray ? 'Lady Grau' : AZ_ROLE[L.attP]}</small>${azPlanArt(L.a, L.gray ? 'g' : g.players[L.attP].team)}<span>${AZ_PLAN[L.a]}</span></div>
        <div class="az-vs">gegen</div><div class="az-plan ${L.attWins ? '' : 'win'}"><small>${AZ_ROLE[L.defP]}</small>${azPlanArt(L.d, g.players[L.defP].team)}<span>${AZ_PLAN[L.d]}</span></div></div>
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
    if (f.k === 'roll') {
      SFX.play('dice');
      const el = $('#azFlash');
      if (el) {
        el.innerHTML = `<div class="az-die-roll">${azDieSvg(f.face, 120)}</div><b>${AZ_TRAP[f.face]}${f.hit ? ' – ' + AZ_TRAP[f.hit] + ' ist weg!' : ' – nichts passiert'}</b>`;
        el.className = 'az-flash'; void el.offsetWidth; el.className = 'az-flash show';
        clearTimeout(this.flashT); this.flashT = setTimeout(() => { el.className = 'az-flash'; }, 2400);
      }
    }
    if (f.k === 'expose') { SFX.play(f.ok ? 'award' : 'robber'); banner(f.ok ? 'Maulwurf entlarvt!' : 'Falscher Verdacht!', g.players[f.p].color); }
    if (f.k === 'out') SFX.play('robber');
    if (f.k === 'bonus' && f.p === g.me) banner('Nochmal dran!', g.players[g.me].color);
  },
};
