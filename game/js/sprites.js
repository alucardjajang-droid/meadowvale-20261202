/* Meadowvale — sprites.js
 * Loads the AI sprite PNGs (assets/) and generates the code-drawn terrain
 * tiles (grass, soil, path, water, fence, flowers) on offscreen canvases.
 * Terrain is re-skinned per season; object sprites are shared.
 */
(function () {
  'use strict';
  var C = window.MV.config;

  var ASSET_LIST = [];
  // crops: 12 crops x 4 stages
  C.CROP_ORDER.forEach(function (id) {
    for (var s = 0; s < 4; s++) ASSET_LIST.push('crops/' + id + '_' + s);
  });
  ['farmhouse', 'windmill', 'windmill_body', 'windmill_blades', 'well', 'shipping_bin', 'seed_shop'].forEach(function (n) {
    ASSET_LIST.push('structures/' + n);
  });
  ['tree_green', 'tree_blossom', 'tree_autumn', 'tree_pine', 'bush'].forEach(function (n) {
    ASSET_LIST.push('trees/' + n);
  });
  ['farmer', 'clara', 'bram', 'finn'].forEach(function (n) {
    ASSET_LIST.push('characters/' + n);
  });
  ['hoe', 'watering_can', 'scythe', 'axe'].forEach(function (n) {
    ASSET_LIST.push('tools/' + n);
  });

  var images = {};   // key -> HTMLImageElement
  var tiles = {};    // key -> canvas (code-drawn terrain), per season where needed
  var loaded = 0, total = ASSET_LIST.length, onReady = null, failed = [];

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function loadAll(cb) {
    onReady = cb;
    ASSET_LIST.forEach(function (key) {
      var img = new Image();
      img.onload = function () { images[key] = img; bump(); };
      img.onerror = function () { failed.push(key); bump(); };
      img.src = 'assets/' + key + '.png';
    });
    buildTerrain();
  }

  function bump() {
    loaded++;
    if (loaded >= total && onReady) { var cb = onReady; onReady = null; cb(failed); }
  }

  // ---- code-drawn terrain tiles -------------------------------------------
  function cv(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function speckle(ctx, w, h, colors, n, rnd, size) {
    for (var i = 0; i < n; i++) {
      ctx.fillStyle = colors[Math.floor(rnd() * colors.length)];
      var s = size || (2 + Math.floor(rnd() * 3));
      ctx.fillRect(Math.floor(rnd() * (w - s)), Math.floor(rnd() * (h - s)), s, s);
    }
  }

  function buildTerrain() {
    var T = C.TILE;
    for (var s = 0; s < 4; s++) {
      var st = C.SEASON_STYLE[s];
      // grass (2 variants for a checker feel)
      [0, 1].forEach(function (v) {
        var g = cv(T, T), ctx = g.getContext('2d');
        ctx.fillStyle = v === 0 ? st.grass : st.grassDark;
        ctx.fillRect(0, 0, T, T);
        var rnd = mulberry32(s * 100 + v * 7 + 3);
        speckle(ctx, T, T, [st.grassLight, st.grassDark, st.grass], 26, rnd);
        // a few blades
        ctx.strokeStyle = st.grassDark; ctx.lineWidth = 1;
        for (var i = 0; i < 5; i++) {
          var x = 4 + rnd() * (T - 8), y = 4 + rnd() * (T - 8);
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 2, y - 4); ctx.stroke();
        }
        tiles['grass_' + s + '_' + v] = g;
      });
      // tilled soil
      var so = cv(T, T), sctx = so.getContext('2d');
      sctx.fillStyle = st.soil; sctx.fillRect(0, 0, T, T);
      var rnd2 = mulberry32(s * 31 + 11);
      speckle(sctx, T, T, [st.dirt, st.soilWet, '#7d5a3a'], 30, rnd2);
      sctx.fillStyle = 'rgba(0,0,0,0.18)';
      for (var r = 0; r < 3; r++) sctx.fillRect(3, 8 + r * 14, T - 6, 3);
      tiles['soil_' + s] = so;
      // watered soil (darker + sheen)
      var ws = cv(T, T), wctx = ws.getContext('2d');
      wctx.fillStyle = st.soilWet; wctx.fillRect(0, 0, T, T);
      speckle(wctx, T, T, [st.soil, '#3a2415', '#5d4630'], 26, mulberry32(s * 17 + 5));
      wctx.fillStyle = 'rgba(0,0,0,0.18)';
      for (var r2 = 0; r2 < 3; r2++) wctx.fillRect(3, 8 + r2 * 14, T - 6, 3);
      wctx.fillStyle = 'rgba(120,180,255,0.18)';
      wctx.fillRect(4, 4, T - 8, 5);
      tiles['soilwet_' + s] = ws;
      // dirt path
      var p = cv(T, T), pctx = p.getContext('2d');
      pctx.fillStyle = st.path; pctx.fillRect(0, 0, T, T);
      speckle(pctx, T, T, [st.dirt, '#b89a68', '#8a6f45'], 24, mulberry32(s * 13 + 2));
      pctx.strokeStyle = 'rgba(0,0,0,0.12)'; pctx.lineWidth = 1;
      pctx.strokeRect(0.5, 0.5, T - 1, T - 1);
      tiles['path_' + s] = p;
      // water (base; animated sparkle drawn live)
      var wa = cv(T, T), wactx = wa.getContext('2d');
      wactx.fillStyle = st.water; wactx.fillRect(0, 0, T, T);
      wactx.fillStyle = st.waterDark;
      wactx.fillRect(0, 0, T, 4); wactx.fillRect(0, T - 4, T, 4);
      speckle(wactx, T, T, [st.waterDark, '#ffffff'], 8, mulberry32(s * 7 + 9));
      tiles['water_' + s] = wa;
      // wooden bridge planks
      var b = cv(T, T), bctx = b.getContext('2d');
      bctx.fillStyle = '#8a6238'; bctx.fillRect(0, 0, T, T);
      bctx.fillStyle = '#a87a48';
      for (var pl = 0; pl < 4; pl++) bctx.fillRect(2, 3 + pl * 12, T - 4, 9);
      bctx.fillStyle = 'rgba(0,0,0,0.25)';
      for (var pl2 = 0; pl2 < 4; pl2++) bctx.fillRect(2, 11 + pl2 * 12, T - 4, 2);
      tiles['bridge_' + s] = b;
      // stone plaza tile
      var st1 = cv(T, T), stx = st1.getContext('2d');
      stx.fillStyle = '#b9b3a4'; stx.fillRect(0, 0, T, T);
      stx.fillStyle = '#a39d8d';
      stx.fillRect(0, 0, T / 2 - 1, T / 2 - 1); stx.fillRect(T / 2 + 1, T / 2 + 1, T / 2 - 1, T / 2 - 1);
      stx.fillStyle = '#c9c3b2';
      stx.fillRect(T / 2 + 1, 0, T / 2 - 1, T / 2 - 1); stx.fillRect(0, T / 2 + 1, T / 2 - 1, T / 2 - 1);
      tiles['plaza_' + s] = st1;
    }
    // fence (season-independent wood)
    var f = cv(T, T), fctx = f.getContext('2d');
    fctx.clearRect(0, 0, T, T);
    fctx.fillStyle = '#8a6238';
    fctx.fillRect(4, 8, 5, T - 12); fctx.fillRect(T - 9, 8, 5, T - 12);
    fctx.fillRect(0, 12, T, 6); fctx.fillRect(0, T - 18, T, 6);
    fctx.fillStyle = '#a87a48';
    fctx.fillRect(4, 8, 5, 3); fctx.fillRect(T - 9, 8, 5, 3);
    tiles.fence = f;
    // flowers (two kinds, drawn on grass)
    [['#ff8fb5', '#ffd24d'], ['#ffffff', '#c9a0ff']].forEach(function (cols, k) {
      var fl = cv(T, T), fx = fl.getContext('2d');
      fx.clearRect(0, 0, T, T);
      var rnd3 = mulberry32(40 + k);
      for (var i = 0; i < 4; i++) {
        var fx0 = 8 + rnd3() * (T - 16), fy0 = 8 + rnd3() * (T - 16);
        fx.fillStyle = '#3f7d2c'; fx.fillRect(fx0 + 2, fy0 + 4, 2, 8);
        fx.fillStyle = cols[0];
        fx.fillRect(fx0, fy0, 6, 6);
        fx.fillStyle = cols[1]; fx.fillRect(fx0 + 2, fy0 + 2, 2, 2);
      }
      tiles['flowers_' + k] = fl;
    });
    // sparkle (mature crop glint)
    var sp = cv(24, 24), spx = sp.getContext('2d');
    spx.clearRect(0, 0, 24, 24);
    spx.fillStyle = 'rgba(255,244,170,0.95)';
    spx.beginPath();
    spx.moveTo(12, 0); spx.lineTo(15, 9); spx.lineTo(24, 12); spx.lineTo(15, 15);
    spx.lineTo(12, 24); spx.lineTo(9, 15); spx.lineTo(0, 12); spx.lineTo(9, 9);
    spx.closePath(); spx.fill();
    tiles.sparkle = sp;
    // droplet (watering)
    var dr = cv(10, 14), drx = dr.getContext('2d');
    drx.clearRect(0, 0, 10, 14);
    drx.fillStyle = '#7fc8ff';
    drx.beginPath(); drx.moveTo(5, 0); drx.quadraticCurveTo(10, 8, 5, 13);
    drx.quadraticCurveTo(0, 8, 5, 0); drx.fill();
    drx.fillStyle = 'rgba(255,255,255,0.7)'; drx.fillRect(3, 6, 2, 4);
    tiles.droplet = dr;
  }

  // Tree sprite per season (which AI tree to draw on grass).
  function treeForSeason(season) {
    if (season === 0) return 'trees/tree_blossom';
    if (season === 1) return 'trees/tree_green';
    if (season === 2) return 'trees/tree_autumn';
    return 'trees/tree_pine';
  }

  window.MV.sprites = {
    loadAll: loadAll, images: images, tiles: tiles,
    treeForSeason: treeForSeason,
    get: function (key) { return images[key] || null; }
  };
})();
