'use strict';
// SVG-Symbole (Rohstoffe, Figuren, UI)
(() => {
  const grains = (x, top, lean) => {
    let s = '';
    for (let i = 0; i < 4; i++) {
      const y = top + i * 3.6, cx = x + lean * (i * 0.4);
      s += `<ellipse cx="${cx - 2.1}" cy="${y}" rx="1.7" ry="3" transform="rotate(-28 ${cx - 2.1} ${y})"/>`;
      s += `<ellipse cx="${cx + 2.1}" cy="${y}" rx="1.7" ry="3" transform="rotate(28 ${cx + 2.1} ${y})"/>`;
    }
    return s + `<ellipse cx="${x}" cy="${top - 3}" rx="1.6" ry="2.8"/>`;
  };
  const sym = (id, body, vb = '-20 -20 40 40') => `<symbol id="${id}" viewBox="${vb}">${body}</symbol>`;
  const S = [
    sym('ico-wood', `
      <rect x="-9" y="5" width="2.4" height="6" rx="1" fill="#5a3a1c"/><rect x="5" y="3" width="2.4" height="8" rx="1" fill="#5a3a1c"/>
      <path d="M-8 -11 l6 9 h-3 l5 8 h-16 l5 -8 h-3z" fill="#1d5a32"/>
      <path d="M6 -17 l7 11 h-3 l6 9 h-20 l6 -9 h-3z" fill="#174d2a"/>
      <path d="M6 -17 l7 11 h-3 l6 9 h-10z" fill="#0f3d20" opacity=".5"/>`),
    sym('ico-brick', `
      <g stroke="#7a2c12" stroke-width="1.3" stroke-linejoin="round">
        <rect x="-16" y="3" width="15" height="7.5" rx="1.2" fill="#e88a5f"/><rect x="1" y="3" width="15" height="7.5" rx="1.2" fill="#d9744a"/>
        <rect x="-8" y="-5.5" width="15" height="7.5" rx="1.2" fill="#f09a6e"/>
        <rect x="-3" y="-14" width="11" height="7.5" rx="1.2" fill="#e07b50"/>
      </g>`),
    sym('ico-sheep', `
      <rect x="-7" y="4" width="2.6" height="7" rx="1" fill="#33302b"/><rect x="4.5" y="4" width="2.6" height="7" rx="1" fill="#33302b"/>
      <g fill="#fbf9f2" stroke="#d9d4c3" stroke-width=".8">
        <circle cx="-5" cy="-1" r="6"/><circle cx="2" cy="-4" r="6.5"/><circle cx="8" cy="0" r="5.5"/><circle cx="1" cy="3" r="6"/><circle cx="-6" cy="3" r="4.5"/>
      </g>
      <ellipse cx="-12" cy="-3" rx="4" ry="5" fill="#33302b"/><circle cx="-13" cy="-4" r=".9" fill="#fff"/>`),
    sym('ico-wheat', `
      <g stroke="#8a5a0a" stroke-width="1.5" stroke-linecap="round" fill="none"><path d="M0 14 V-6 M-7 14 Q-6 2 -9 -4 M7 14 Q6 2 9 -4"/></g>
      <g fill="#fff0a8" stroke="#a8730f" stroke-width=".7">${grains(0, -13, 0)}${grains(-9, -11, -1)}${grains(9, -11, 1)}</g>`),
    sym('ico-ore', `
      <path d="M-18 11 L-6 -8 L0 1 L6 -13 L18 11Z" fill="#4c5566"/>
      <path d="M6 -13 L18 11 H6Z" fill="#3a4250"/>
      <path d="M6 -13 L9.3 -5.6 L7.5 -6.6 L6 -5 L4.5 -6.7 L3.3 -6.4Z" fill="#fff"/>
      <path d="M-6 -8 L-3.3 -4 L-4.8 -4.8 L-6 -3.6 L-7.4 -4.8 L-8.8 -3.6Z" fill="#fff"/>
      <circle cx="-3" cy="6" r="1.6" fill="#b9c3d6"/><circle cx="9" cy="5" r="1.3" fill="#b9c3d6"/>`),
    sym('ico-desert', `
      <path d="M-19 10 Q-8 1 2 7 T19 6 V12 H-19Z" fill="#c8a45f"/>
      <g fill="#4f8a3c"><rect x="0" y="-13" width="6" height="21" rx="3"/><rect x="-6" y="-7" width="3.5" height="9" rx="1.75"/><rect x="-6" y="-1" width="7" height="3.5" rx="1.75"/>
      <rect x="9" y="-9" width="3.5" height="9" rx="1.75"/><rect x="5" y="-3" width="7.5" height="3.5" rx="1.75"/></g>`),
    sym('dev-knight', `<path d="M0 -15 L12 -10 V0 Q12 10 0 16 Q-12 10 -12 0 V-10Z" fill="currentColor"/><path d="M0 -9 V9 M-5 -3 H5" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".9"/>`),
    sym('dev-road', `<path d="M-7 15 L-3 -15 M7 15 L3 -15" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M0 12 V8 M0 3 V-1 M0 -6 V-10" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>`),
    sym('dev-plenty', `<path d="M0 -16 Q2 -2 16 0 Q2 2 0 16 Q-2 2 -16 0 Q-2 -2 0 -16Z" fill="currentColor"/><circle cx="10" cy="-10" r="2.5" fill="currentColor"/><circle cx="-10" cy="10" r="1.8" fill="currentColor"/>`),
    sym('dev-monopoly', `<path d="M-14 8 L-15 -9 L-7 -1 L0 -13 L7 -1 L15 -9 L14 8Z" fill="currentColor"/><rect x="-14" y="10" width="28" height="4" rx="1.5" fill="currentColor"/>`),
    sym('dev-vp', `<path d="M0 -15 L4.4 -5 L15 -4.6 L6.8 2.2 L9.4 13 L0 7 L-9.4 13 L-6.8 2.2 L-15 -4.6 L-4.4 -5Z" fill="currentColor"/>`),
    sym('pc-settlement', `<path d="M-10 11 V-1 L0 -11 L10 -1 V11Z" fill="currentColor" stroke="#1a1a1a" stroke-width="2" stroke-linejoin="round"/>`),
    sym('pc-city', `<path d="M-15 11 V-3 L-8 -11 L-1 -3 V-1 H15 V11Z" fill="currentColor" stroke="#1a1a1a" stroke-width="2" stroke-linejoin="round"/>`),
    sym('pc-road', `<rect x="-15" y="-4" width="30" height="8" rx="3" fill="currentColor" stroke="#1a1a1a" stroke-width="2" transform="rotate(-30)"/>`),
    sym('pc-dev', `<rect x="-10" y="-14" width="20" height="28" rx="3" fill="currentColor" stroke="#1a1a1a" stroke-width="2"/><path d="M0 -6 L5 0 L0 6 L-5 0Z" fill="#1a1a1a" opacity=".5"/>`),
    sym('ui-cards', `<rect x="-11" y="-12" width="15" height="21" rx="2.5" fill="none" stroke="currentColor" stroke-width="2.4" transform="rotate(-12)"/><rect x="-3" y="-10" width="15" height="21" rx="2.5" fill="currentColor"/>`),
    sym('ui-dev', `<rect x="-8" y="-12" width="16" height="24" rx="3" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M0 -5 L4 0 L0 5 L-4 0Z" fill="currentColor"/>`),
    sym('ui-knight', `<path d="M0 -14 L11 -9 V0 Q11 9 0 15 Q-11 9 -11 0 V-9Z" fill="currentColor"/>`),
    sym('ui-roadlen', `<path d="M-8 14 L-3 -14 M8 14 L3 -14" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M0 11 V7 M0 2 V-2 M0 -7 V-11" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>`),
    sym('ui-sound', `<path d="M-12 -5 H-5 L3 -12 V12 L-5 5 H-12Z" fill="currentColor"/><path d="M7 -6 Q11 0 7 6 M10 -10 Q17 0 10 10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>`),
    sym('ui-mute', `<path d="M-12 -5 H-5 L3 -12 V12 L-5 5 H-12Z" fill="currentColor"/><path d="M8 -5 L16 5 M16 -5 L8 5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>`),
    sym('ui-back', `<path d="M6 -12 L-6 0 L6 12" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`),
    sym('ui-trade', `<path d="M-12 -5 H10 M4 -11 L10 -5 L4 1 M12 5 H-10 M-4 -1 L-10 5 L-4 11" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`),
    sym('ui-heart', `<path d="M0 12 C-14 2 -14 -10 -6 -10 C-2 -10 0 -6 0 -6 C0 -6 2 -10 6 -10 C14 -10 14 2 0 12Z" fill="currentColor"/>`),
    sym('ui-crown', `<path d="M-13 8 L-14 -8 L-6 -1 L0 -12 L6 -1 L14 -8 L13 8Z" fill="currentColor"/>`),
    sym('ui-check', `<path d="M-10 0 L-3 7 L11 -8" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`),
    sym('ui-x', `<path d="M-8 -8 L8 8 M8 -8 L-8 8" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/>`),
    sym('ui-plus', `<path d="M0 -10 V10 M-10 0 H10" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/>`),
    sym('ui-minus', `<path d="M-10 0 H10" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/>`),
    sym('ui-dice', `<rect x="-13" y="-13" width="26" height="26" rx="6" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="-6" cy="-6" r="2.6" fill="currentColor"/><circle cx="0" cy="0" r="2.6" fill="currentColor"/><circle cx="6" cy="6" r="2.6" fill="currentColor"/>`),
    sym('ui-fit', `<path d="M-12 -4 V-12 H-4 M4 -12 H12 V-4 M12 4 V12 H4 M-4 12 H-12 V4" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`),
    sym('ui-send', `<path d="M-13 -11 L14 0 L-13 11 L-8 0Z" fill="currentColor"/>`),
    sym('ui-trash', `<path d="M-9 -7 H9 L7 12 H-7Z M-12 -9 H12 M-4 -13 H4" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`),
    sym('ui-phone', `<rect x="-9" y="-16" width="18" height="32" rx="4" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M-3 11 H3" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M0 -9 V3 M-4.5 -1.5 L0 3 L4.5 -1.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`),
    sym('ui-share', `<path d="M0 -15 V4 M-6 -9 L0 -15 L6 -9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M-6 -4 H-10 V14 H10 V-4 H6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>`),
    sym('ui-bot', `<path d="M0 -15 V-10" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="0" cy="-16" r="2.2" fill="currentColor"/>
      <rect x="-12" y="-10" width="24" height="19" rx="6" fill="currentColor"/><circle cx="-5" cy="-1" r="2.8" fill="#0a1b2b"/><circle cx="5" cy="-1" r="2.8" fill="#0a1b2b"/>
      <rect x="-5" y="4" width="10" height="2" rx="1" fill="#0a1b2b"/><rect x="-15" y="-4" width="3" height="8" rx="1.5" fill="currentColor"/><rect x="12" y="-4" width="3" height="8" rx="1.5" fill="currentColor"/>
      <rect x="-7" y="10" width="14" height="5" rx="2" fill="currentColor" opacity=".7"/>`),
    sym('ui-users', `<circle cx="-5" cy="-5" r="5" fill="currentColor"/><path d="M-15 12 Q-15 2 -5 2 Q5 2 5 12Z" fill="currentColor"/><circle cx="8" cy="-3" r="4" fill="currentColor" opacity=".6"/><path d="M4 12 Q5 4 8 4 Q15 4 15 12Z" fill="currentColor" opacity=".6"/>`),
  ];
  document.getElementById('symbols').innerHTML = S.join('');
})();
