'use strict';
// Synthetisierte Soundeffekte (WebAudio, keine Dateien nötig)
const SFX = (() => {
  let ctx = null, master = null, on = localStorage.getItem('sfx') !== '0';
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
  }
  ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, init, { passive: true }));

  function tone(freq, dur, o = {}) {
    if (!ctx || !on) return;
    const { type = 'sine', vol = 0.25, at = 0, slide = 0, attack = 0.006 } = o;
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(master);
    osc.start(t); osc.stop(t + dur + 0.05);
  }
  let noiseBuf = null;
  function noise(dur, o = {}) {
    if (!ctx || !on) return;
    const { vol = 0.25, at = 0, freq = 1200, q = 1, type = 'bandpass' } = o;
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t = ctx.currentTime + at;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(master);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }
  const chord = (notes, o = {}) => notes.forEach((f, i) => tone(f, o.dur || 0.3, { ...o, at: (o.at || 0) + i * (o.gap || 0.08) }));

  const fx = {
    click: () => tone(720, 0.05, { type: 'triangle', vol: 0.08 }),
    hover: () => tone(1100, 0.03, { type: 'sine', vol: 0.03 }),
    dice: () => {
      for (let i = 0; i < 8; i++) noise(0.05, { at: i * 0.065 + Math.random() * 0.03, freq: 1600 + Math.random() * 1800, vol: 0.4, q: 4 });
      tone(170, 0.09, { at: 0.56, type: 'triangle', vol: 0.25 });
      noise(0.06, { at: 0.56, freq: 900, vol: 0.3, q: 2 });
    },
    road: () => { noise(0.08, { freq: 500, vol: 0.35, q: 2 }); tone(150, 0.12, { type: 'triangle', vol: 0.22, slide: -40 }); },
    settlement: () => {
      tone(240, 0.12, { type: 'triangle', vol: 0.3, slide: -90 }); noise(0.05, { freq: 800, vol: 0.3 });
      tone(320, 0.12, { at: 0.1, type: 'triangle', vol: 0.22, slide: -80 }); noise(0.05, { at: 0.1, freq: 900, vol: 0.25 });
    },
    city: () => { fx.settlement(); chord([523, 659, 784], { at: 0.2, vol: 0.12, dur: 0.4 }); },
    gain: () => chord([988, 1319], { vol: 0.1, dur: 0.2, gap: 0.06 }),
    turn: () => chord([523, 659, 784], { vol: 0.14, dur: 0.45, gap: 0.09 }),
    robber: () => { tone(95, 0.6, { type: 'sawtooth', vol: 0.12, slide: -40 }); noise(0.4, { freq: 220, vol: 0.25, type: 'lowpass' }); },
    steal: () => tone(1000, 0.18, { slide: -700, type: 'square', vol: 0.05 }),
    dev: () => { noise(0.15, { freq: 3500, vol: 0.12, type: 'highpass' }); tone(740, 0.14, { at: 0.06, vol: 0.1 }); tone(988, 0.16, { at: 0.12, vol: 0.08 }); },
    devplay: () => chord([440, 554, 659, 880], { vol: 0.1, dur: 0.3, gap: 0.05, type: 'triangle' }),
    trade: () => { tone(600, 0.08, { vol: 0.12 }); tone(900, 0.14, { at: 0.08, vol: 0.12 }); },
    offer: () => { tone(760, 0.1, { vol: 0.12, type: 'triangle' }); tone(760, 0.1, { at: 0.16, vol: 0.12, type: 'triangle' }); },
    error: () => tone(190, 0.16, { type: 'square', vol: 0.06 }),
    tick: () => tone(1250, 0.035, { vol: 0.05, type: 'square' }),
    award: () => chord([659, 784, 988, 1319], { vol: 0.13, dur: 0.35, gap: 0.08, type: 'triangle' }),
    win: () => {
      chord([523, 659, 784, 1047], { vol: 0.16, dur: 0.35, gap: 0.12, type: 'triangle' });
      chord([784, 988, 1175, 1568], { at: 0.55, vol: 0.14, dur: 0.7, gap: 0.04, type: 'triangle' });
    },
    join: () => chord([660, 880], { vol: 0.08, dur: 0.15 }),
    drop: () => {
      tone(900, 0.28, { type: 'sine', vol: 0.06, slide: -650 });
      noise(0.07, { at: 0.26, freq: 700, vol: 0.4, q: 2 }); tone(140, 0.12, { at: 0.26, type: 'triangle', vol: 0.3, slide: -40 });
      noise(0.04, { at: 0.36, freq: 900, vol: 0.15, q: 2 });
    },
    step: () => { tone(520 + Math.random() * 80, 0.05, { type: 'triangle', vol: 0.09 }); noise(0.03, { freq: 2500, vol: 0.08, q: 3 }); },
    capture: () => { tone(330, 0.12, { type: 'square', vol: 0.07, slide: 200 }); tone(200, 0.35, { at: 0.1, type: 'sawtooth', vol: 0.08, slide: -120 }); noise(0.15, { at: 0.05, freq: 400, vol: 0.25 }); },
    marble: () => { tone(1900, 0.06, { vol: 0.12 }); tone(2600, 0.05, { at: 0.012, vol: 0.06 }); noise(0.03, { freq: 4000, vol: 0.12, q: 5 }); },
    push: () => { [0, 0.05, 0.1].forEach((t, i) => { tone(1700 - i * 200, 0.06, { at: t, vol: 0.11 }); noise(0.03, { at: t, freq: 3500, vol: 0.1, q: 5 }); }); },
    out: () => { tone(500, 0.45, { type: 'triangle', vol: 0.12, slide: -380 }); noise(0.12, { at: 0.4, freq: 300, vol: 0.3, type: 'lowpass' }); },
    msg: () => tone(1320, 0.08, { vol: 0.05 }),
  };
  return {
    play(k) { try { fx[k] && fx[k](); } catch (e) { /* egal */ } },
    toggle() { on = !on; localStorage.setItem('sfx', on ? '1' : '0'); if (on) init(); return on; },
    get on() { return on; },
  };
})();
