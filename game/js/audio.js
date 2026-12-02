/* Meadowvale — audio.js
 * Procedural Web Audio: a gentle pentatonic BGM loop per season
 * (triangle + sine through a low-pass filter) plus farming SFX.
 * Everything is lazy-initialised on the first user gesture; if the
 * AudioContext is unavailable the module silently no-ops.
 */
(function () {
  'use strict';
  var ctx = null, master = null, bgmGain = null, sfxGain = null;
  var bgmTimer = null, bgmStep = 0, currentSeason = -1, muted = false;
  var bgmVol = 0.4, sfxVol = 0.7;

  // Pentatonic-ish melodies (MIDI notes), one per season.
  var THEMES = [
    [69, 72, 74, 76, 79, 81, 79, 76, 74, 72, 69, 0, 67, 69, 0, 0],   // Spring
    [67, 71, 74, 76, 79, 76, 74, 71, 69, 71, 74, 0, 67, 0, 0, 0],   // Summer
    [69, 72, 76, 74, 72, 69, 67, 69, 72, 0, 71, 69, 0, 0, 0, 0],     // Autumn
    [72, 76, 79, 81, 79, 76, 74, 72, 71, 72, 0, 0, 69, 0, 0, 0]      // Winter
  ];
  var TEMPO = [520, 480, 560, 640]; // ms per note

  function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function ensure() {
    if (ctx) return true;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
      bgmGain = ctx.createGain(); bgmGain.gain.value = bgmVol * 0.5; bgmGain.connect(master);
      sfxGain = ctx.createGain(); sfxGain.gain.value = sfxVol; sfxGain.connect(master);
      return true;
    } catch (e) { return false; }
  }

  function unlock() {
    if (ensure() && ctx.state === 'suspended') ctx.resume().catch(function () {});
  }

  function note(midi, t, dur, type, vol, dest) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'triangle';
    o.frequency.value = midiToFreq(midi);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1600;
    o.connect(f); f.connect(g); g.connect(dest || bgmGain);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function startBgm(season) {
    if (!ensure()) return;
    currentSeason = season;
    stopBgm();
    bgmStep = 0;
    var theme = THEMES[season], tempo = TEMPO[season];
    function tick() {
      if (muted || !ctx) return;
      var m = theme[bgmStep % theme.length];
      if (m) {
        var t = ctx.currentTime;
        note(m, t, tempo / 1000 * 1.8, 'triangle', 0.16);
        note(m - 12, t, tempo / 1000 * 2.2, 'sine', 0.07);
        if (bgmStep % 4 === 0) note(m - 24, t, tempo / 1000 * 3, 'sine', 0.05);
      }
      bgmStep++;
      bgmTimer = setTimeout(tick, tempo);
    }
    tick();
  }

  function stopBgm() { if (bgmTimer) { clearTimeout(bgmTimer); bgmTimer = null; } }

  function setSeason(season) {
    if (season !== currentSeason) startBgm(season);
  }

  function setVolumes(bgm, sfx, isMuted) {
    bgmVol = bgm; sfxVol = sfx; muted = isMuted;
    if (bgmGain) bgmGain.gain.value = muted ? 0 : bgmVol * 0.5;
    if (sfxGain) sfxGain.gain.value = muted ? 0 : sfxVol;
    if (muted) stopBgm();
    else if (currentSeason >= 0 && !bgmTimer) startBgm(currentSeason);
  }

  function blip(freq, dur, type, vol) {
    if (!ensure() || muted) return;
    var t = ctx.currentTime;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(sfxGain);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function noise(dur, filterFreq, vol) {
    if (!ensure() || muted) return;
    var t = ctx.currentTime;
    var len = Math.floor(ctx.sampleRate * dur);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterFreq || 1200;
    var g = ctx.createGain(); g.gain.value = vol || 0.25;
    src.connect(f); f.connect(g); g.connect(sfxGain);
    src.start(t);
  }

  var SFX = {
    hoe: function () { noise(0.18, 500, 0.3); blip(120, 0.12, 'triangle', 0.15); },
    water: function () { noise(0.35, 2400, 0.22); blip(660, 0.1, 'sine', 0.08); },
    plant: function () { blip(520, 0.09, 'sine', 0.18); blip(780, 0.12, 'sine', 0.14); },
    harvest: function () { blip(880, 0.1, 'triangle', 0.2); setTimeout(function () { blip(1174, 0.14, 'triangle', 0.18); }, 70); },
    coin: function () { blip(1318, 0.09, 'sine', 0.2); setTimeout(function () { blip(1760, 0.16, 'sine', 0.18); }, 80); },
    chop: function () { noise(0.1, 900, 0.35); blip(180, 0.08, 'triangle', 0.2); },
    scythe: function () { noise(0.16, 3000, 0.2); },
    eat: function () { blip(440, 0.08, 'sine', 0.2); setTimeout(function () { blip(560, 0.1, 'sine', 0.18); }, 90); },
    dialog: function () { blip(740, 0.06, 'sine', 0.12); },
    deny: function () { blip(220, 0.15, 'square', 0.08); },
    step: function () { noise(0.05, 700, 0.05); },
    sleep: function () { [523, 659, 784].forEach(function (f, i) { setTimeout(function () { blip(f, 0.4, 'sine', 0.12); }, i * 160); }); },
    morning: function () { [784, 988, 1175].forEach(function (f, i) { setTimeout(function () { blip(f, 0.35, 'triangle', 0.14); }, i * 140); }); }
  };

  function sfx(name) {
    if (SFX[name]) { try { SFX[name](); } catch (e) {} }
  }

  window.MV.audio = {
    unlock: unlock, setSeason: setSeason, setVolumes: setVolumes, sfx: sfx,
    startBgm: startBgm, stopBgm: stopBgm
  };
})();
