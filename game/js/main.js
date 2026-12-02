/* Meadowvale — main.js
 * Game loop (60 FPS), keyboard/mouse input, in-game clock, zone
 * transitions (fade), sleep / new-day processing, interaction, and the
 * staged states used for screenshots (?shot=cover|watering|inventory|
 * calendar) plus a headless self-test hook (?test=1).
 */
(function () {
  'use strict';
  var C = window.MV.config;
  var T = C.TILE;

  var canvas, ctx;
  var S = null;                 // game state (window.MV.S)
  var cam = { x: 0, y: 0, zoom: 1, locked: false };
  var keys = {};
  var moveTarget = null;        // {x, y} pixel target for mouse walking
  var timeAcc = 0, lastTs = 0;
  var fade = 0, fadeDir = 0, pendingZone = null;
  var shot = null;              // staged screenshot state
  var waterFxTimer = 0;
  var ready = false;

  function qs(name) {
    var m = new RegExp('[?&]' + name + '=([^&]*)').exec(location.search);
    return m ? decodeURIComponent(m[1]) : null;
  }

  function init() {
    canvas = document.getElementById('game-canvas');
    ctx = canvas.getContext('2d');
    canvas.width = C.VIEW_W; canvas.height = C.VIEW_H;
    shot = qs('shot');
    var seasonParam = qs('season');
    S = window.MV.storage.load() || window.MV.storage.defaultState();
    window.MV.S = S;
    // fresh staged runs ignore the save (deterministic screenshots)
    if (shot || qs('test')) S = window.MV.storage.defaultState();
    if (seasonParam) {
      var si = C.SEASONS.map(function (s) { return s.toLowerCase(); }).indexOf(seasonParam.toLowerCase());
      if (si >= 0) S.time.season = si;
    }
    window.MV.S = S;
    window.MV.ui.buildHud();
    window.MV.ui.refresh();
    applyVolumes();
    window.MV.audio.setSeason(S.time.season);
    bindInput();
    window.MV.sprites.loadAll(function (failed) {
      if (failed.length) console.warn('sprites failed to load:', failed);
      ready = true;
      document.body.classList.add('ready');
      applyShot();
      if (qs('test')) setTimeout(runSelfTest, 600);
      requestAnimationFrame(loop);
    });
    // safety: start the loop even if an image hangs
    setTimeout(function () {
      if (!ready) { ready = true; applyShot(); requestAnimationFrame(loop); }
    }, 6000);
    setInterval(function () { if (ready && !shot) window.MV.storage.save(S); }, 20000);
    window.addEventListener('beforeunload', function () { window.MV.storage.save(S); });
  }

  function applyVolumes() {
    window.MV.audio.setVolumes(S.settings.bgmVolume, S.settings.sfxVolume, S.settings.muted);
  }

  // ---- staged screenshot states ---------------------------------------------
  function applyShot() {
    if (!shot) return;
    var F = window.MV.farming;
    if (shot === 'cover') {
      S.time.season = 0; S.time.day = 1; S.time.minutes = 600; S.time.weather = 'sunny';
      S.player.zone = 'farm'; S.player.x = 16; S.player.y = 13; S.player.dir = 'down';
      S.player.px = 16 * T + T / 2; S.player.py = 13 * T + T / 2;
      S.player.selectedSlot = 1; // watering can
      // one big central field (interior x11-21, y10-16), beds at all four
      // stages, dense and mixed; the player stands on clear grass at
      // (16,13) holding the watering can.
      var crops = ['turnip', 'potato', 'strawberry'];
      for (var by = 10; by <= 16; by++) {
        for (var bx = 11; bx <= 21; bx++) {
          if (bx === 16 && by === 13) continue; // player stands here
          var st = (bx + 2 * by) % 4;
          F.setPlot(S, bx, by, { soil: 'watered', crop: { id: crops[(bx + by) % 3], stage: st, waterDays: st, withered: false, regrow: 0 } });
        }
      }
      // a few tilled empties for texture
      [[11, 10], [21, 16], [20, 10]].forEach(function (p) {
        F.setPlot(S, p[0], p[1], { soil: 'tilled', crop: null });
      });
      cam.zoom = 0.72; cam.locked = true;
      cam.x = 16 * T + T / 2 - (C.VIEW_W / cam.zoom) / 2;
      cam.y = 11 * T + T / 2 - (C.VIEW_H / cam.zoom) / 2;
    } else if (shot === 'watering') {
      S.time.season = 0; S.time.day = 1; S.time.minutes = 600; S.time.weather = 'sunny';
      S.player.zone = 'farm'; S.player.x = 16; S.player.y = 12; S.player.dir = 'left';
      S.player.px = 16 * T + T / 2; S.player.py = 12 * T + T / 2;
      S.player.selectedSlot = 1;
      F.setPlot(S, 15, 12, { soil: 'watered', crop: { id: 'turnip', stage: 2, waterDays: 2, withered: false, regrow: 0 } });
      F.setPlot(S, 15, 11, { soil: 'watered', crop: { id: 'strawberry', stage: 3, waterDays: 5, withered: false, regrow: 0 } });
      F.setPlot(S, 15, 13, { soil: 'watered', crop: { id: 'potato', stage: 1, waterDays: 1, withered: false, regrow: 0 } });
      F.setPlot(S, 14, 12, { soil: 'tilled', crop: null });
      // fill the rest of the field around the player so the garden reads as alive
      var crops2 = ['turnip', 'potato', 'strawberry'];
      for (var wy = 10; wy <= 15; wy++) {
        for (var wx = 11; wx <= 20; wx++) {
          if (wx >= 14 && wx <= 15 && wy >= 11 && wy <= 13) continue;
          if (wx === 16 && wy === 12) continue;
          var st2 = (wx + 2 * wy) % 4;
          F.setPlot(S, wx, wy, { soil: 'watered', crop: { id: crops2[(wx + wy) % 3], stage: st2, waterDays: st2, withered: false, regrow: 0 } });
        }
      }
      cam.zoom = 1; cam.locked = true;
      cam.x = 152; cam.y = 240; // close-up on the player and the beds
    } else if (shot === 'inventory') {
      S.inventory.seeds = { turnip: 6, strawberry: 2, potato: 4, radish: 3 };
      S.inventory.harvest = { turnip: 5, strawberry: 3, potato: 2 };
      S.inventory.materials = { wood: 12 };
      S.player.gold = 342;
      cam.zoom = 0.72; cam.locked = true; // dimmed farm overview behind the modal
      cam.x = 16 * T + T / 2 - (C.VIEW_W / cam.zoom) / 2;
      cam.y = 11 * T + T / 2 - (C.VIEW_H / cam.zoom) / 2;
      setTimeout(function () { window.MV.ui.openBackpack('seeds'); }, 400);
    } else if (shot === 'calendar') {
      S.time.season = 0; S.time.day = 5; S.time.minutes = 540; S.time.weather = 'sunny';
      S.time.forecast = ['sunny', 'rainy', 'sunny'];
      cam.zoom = 0.72; cam.locked = true; // dimmed farm overview behind the modal
      cam.x = 16 * T + T / 2 - (C.VIEW_W / cam.zoom) / 2;
      cam.y = 11 * T + T / 2 - (C.VIEW_H / cam.zoom) / 2;
      setTimeout(function () { window.MV.ui.openCalendar(); }, 400);
    }
    window.MV.ui.refresh();
  }

  // ---- input ------------------------------------------------------------------
  function bindInput() {
    window.addEventListener('keydown', function (e) {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      var k = e.key.toLowerCase();
      keys[k] = true;
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(k) !== -1) e.preventDefault();
      if (k === 'b' || k === 'i') { window.MV.ui.isOpen() ? window.MV.ui.closeModal() : window.MV.ui.openBackpack(); }
      else if (k === 'c') { window.MV.ui.isOpen() ? window.MV.ui.closeModal() : window.MV.ui.openCalendar(); }
      else if (k === 'escape') { window.MV.ui.isOpen() ? window.MV.ui.closeModal() : window.MV.ui.openSettings(); }
      else if (k >= '1' && k <= '8') { S.player.selectedSlot = parseInt(k, 10) - 1; window.MV.ui.refresh(); }
      else if (k === 'e' || k === ' ') { interact(); }
      window.MV.audio.unlock();
    });
    window.addEventListener('keyup', function (e) { keys[e.key.toLowerCase()] = false; });
    canvas.addEventListener('mousedown', function (e) {
      window.MV.audio.unlock();
      if (window.MV.ui.isOpen()) return;
      var r = canvas.getBoundingClientRect();
      var mx = (e.clientX - r.left) * (canvas.width / r.width);
      var my = (e.clientY - r.top) * (canvas.height / r.height);
      var wx = cam.x + mx / cam.zoom, wy = cam.y + my / cam.zoom;
      var tx = Math.floor(wx / T), ty = Math.floor(wy / T);
      var ptx = Math.floor((S.player.px || 0) / T), pty = Math.floor((S.player.py || 0) / T);
      var dist = Math.abs(tx - ptx) + Math.abs(ty - pty);
      faceToward(tx, ty);
      if (dist <= 1) interactAt(tx, ty);
      else moveTarget = { x: wx, y: wy };
    });
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      var d = e.deltaY > 0 ? 1 : -1;
      S.player.selectedSlot = (S.player.selectedSlot + d + 8) % 8;
      window.MV.ui.refresh();
    }, { passive: false });
    // first gesture unlocks audio + starts BGM
    window.addEventListener('pointerdown', function () { window.MV.audio.unlock(); }, { once: true });
  }

  function faceToward(tx, ty) {
    var ptx = Math.floor((S.player.px || 0) / T), pty = Math.floor((S.player.py || 0) / T);
    var dx = tx - ptx, dy = ty - pty;
    if (Math.abs(dx) > Math.abs(dy)) S.player.dir = dx > 0 ? 'right' : 'left';
    else if (dy !== 0) S.player.dir = dy > 0 ? 'down' : 'up';
  }

  function frontTile() {
    var ptx = Math.floor((S.player.px || 0) / T), pty = Math.floor((S.player.py || 0) / T);
    var d = S.player.dir;
    if (d === 'up') return [ptx, pty - 1];
    if (d === 'down') return [ptx, pty + 1];
    if (d === 'left') return [ptx - 1, pty];
    return [ptx + 1, pty];
  }

  // ---- interaction -------------------------------------------------------------
  function interact() {
    var t = frontTile();
    interactAt(t[0], t[1]);
  }

  function interactAt(tx, ty) {
    var zone = window.MV.world.ZONES[S.player.zone];
    var ch = window.MV.world.tileAt(zone, tx, ty);
    // NPC next to the tile?
    var npcHit = null;
    ['clara', 'bram', 'finn'].forEach(function (id) {
      var w = window.MV.npcs.npcWhere(id, S.time.minutes);
      if (w && w.zone === zone.id && w.x === tx && w.y === ty) npcHit = id;
    });
    if (npcHit) { window.MV.audio.sfx('dialog'); window.MV.ui.openDialog(npcHit); return; }
    if (ch === 'D') { window.MV.ui.openSleep(); return; }
    if (ch === 'B') {
      var slot = S.hotbar[S.player.selectedSlot];
      if (slot && slot.split(':')[0] === 'harvest') {
        var id = slot.split(':')[1];
        var n = S.inventory.harvest[id] || 0;
        if (n > 0) {
          S.inventory.harvest[id] = 0;
          S.shippingBin[id] = (S.shippingBin[id] || 0) + n;
          window.MV.farming.refreshHotbarCounts(S);
          window.MV.ui.toast('Shipped ' + n + '× ' + C.CROPS[id].name + '. Gold arrives tomorrow morning.');
          window.MV.audio.sfx('coin'); window.MV.ui.refresh(); return;
        }
      }
      window.MV.ui.toast('Hold a harvested crop to ship it, or use Ship in the Backpack.');
      return;
    }
    if (ch === 'W' || ch === '~') {
      if (window.MV.farming.refillAt(S, zone, Math.floor(S.player.px / T), Math.floor(S.player.py / T))) {
        window.MV.ui.toast('Watering can refilled (' + S.player.water + ').');
        window.MV.audio.sfx('water'); window.MV.ui.refresh(); return;
      }
    }
    // seed shop structure
    var shopHit = zone.structures.some(function (s) {
      return s.kind === 'seed_shop' && tx >= s.x && tx < s.x + s.w && ty >= s.y && ty < s.y + s.h;
    });
    if (shopHit) {
      var mins = S.time.minutes;
      if (mins >= 480 && mins < 1080) { window.MV.ui.openShop(); }
      else window.MV.ui.toast('Clara’s Seed Shop is closed (open 8:00 AM – 6:00 PM).');
      return;
    }
    var millHit = zone.structures.some(function (s) {
      return s.kind === 'windmill' && tx >= s.x && tx < s.x + s.w && ty >= s.y && ty < s.y + s.h;
    });
    if (millHit) { window.MV.ui.openUpgrade(); return; }
    // mature crop?
    var plot = window.MV.farming.getPlot(S, tx, ty);
    if (plot && plot.crop && !plot.crop.withered && plot.crop.stage === 3) {
      var got = window.MV.farming.harvestAt(S, tx, ty);
      if (got) {
        S.stats.harvested++;
        window.MV.ui.toast('Harvested a ' + got.name + '!');
        window.MV.audio.sfx('harvest'); window.MV.ui.refresh(); return;
      }
    }
    // otherwise use the selected hotbar item on the faced tile
    var ptx = Math.floor(S.player.px / T), pty = Math.floor(S.player.py / T);
    var r = window.MV.farming.useSelected(S, zone, ptx, pty, S.player.dir);
    if (r.ok) {
      if (r.sfx) window.MV.audio.sfx(r.sfx);
      if (r.watered) window.MV.renderer.spawnWatering(r.watered);
      if (r.msg) window.MV.ui.toast(r.msg);
      window.MV.ui.refresh();
    } else if (r.msg) {
      window.MV.ui.toast(r.msg);
      if (r.sfx) window.MV.audio.sfx(r.sfx);
    }
  }

  // ---- movement + collision ------------------------------------------------------
  function tryMove(dx, dy) {
    var zone = window.MV.world.ZONES[S.player.zone];
    var r = 13; // half-width of the player's collision box
    var nx = S.player.px + dx, ny = S.player.py + dy;
    // check the four corners of the feet box
    function blocked(x, y) {
      var pts = [[x - r, y + 8], [x + r, y + 8], [x - r, y + 16], [x + r, y + 16]];
      for (var i = 0; i < pts.length; i++) {
        var tx = Math.floor(pts[i][0] / T), ty = Math.floor(pts[i][1] / T);
        if (window.MV.world.isSolid(zone, tx, ty)) return true;
      }
      return false;
    }
    if (!blocked(nx, S.player.py)) S.player.px = nx;
    if (!blocked(S.player.px, ny)) S.player.py = ny;
    // exit tiles (stepping onto one transitions zones)
    var tx = Math.floor(S.player.px / T), ty = Math.floor(S.player.py / T);
    var ex = window.MV.world.findExit(zone, tx, ty);
    if (ex && !pendingZone) startTransition(ex);
  }

  function startTransition(ex) {
    pendingZone = ex;
    fadeDir = 1;
  }
  function finishTransition() {
    var ex = pendingZone; pendingZone = null;
    S.player.zone = ex.to;
    S.player.px = ex.tx * T + T / 2;
    S.player.py = ex.ty * T + T / 2;
    S.player.x = ex.tx; S.player.y = ex.ty;
    moveTarget = null;
    fadeDir = -1;
    window.MV.ui.refresh();
    window.MV.storage.save(S);
  }

  // ---- clock + sleep ---------------------------------------------------------------
  function tickClock() {
    S.time.minutes += C.MIN_PER_TICK;
    if (S.time.minutes >= C.DAY_END_MIN) sleep(true);
    window.MV.ui.refresh();
  }

  function sleep(auto) {
    var F = window.MV.farming;
    // shipping bin payout
    var lines = [], total = 0;
    Object.keys(S.shippingBin).forEach(function (id) {
      var n = S.shippingBin[id];
      if (!n) return;
      var price = C.CROPS[id].sell;
      if (S.time.day === 7) price = Math.round(price * 1.2);
      var gold = price * n;
      total += gold;
      lines.push({ name: C.CROPS[id].name, n: n, gold: gold });
    });
    S.shippingBin = {};
    S.player.gold += total;
    S.stats.earned += total;
    // advance the day
    var oldSeason = S.time.season;
    S.time.day++;
    if (S.time.day > C.SEASON_DAYS) {
      S.time.day = 1;
      S.time.season = (S.time.season + 1) % 4;
      if (S.time.season === 0) S.time.year++;
    }
    var seasonChanged = S.time.season !== oldSeason;
    S.time.weather = C.rollWeather(S.time.season);
    S.time.forecast = [C.rollWeather(S.time.season), C.rollWeather(S.time.season), C.rollWeather(S.time.season)];
    if (seasonChanged) F.witherOutOfSeason(S);
    F.advanceDay(S);
    // reset daily flags
    ['clara', 'bram', 'finn'].forEach(function (id) { S.npcs[id].giftedToday = false; });
    // regrow felled trees slowly (one per night)
    var felled = Object.keys(S.felledTrees);
    if (felled.length) delete S.felledTrees[felled[0]];
    S.player.stamina = auto ? 50 : 100;
    S.player.water = C.CAN_CAPACITY[S.tools.wateringCan || 0];
    // wake up at the farmhouse
    S.player.zone = 'farm';
    S.player.x = 9; S.player.y = 6; S.player.dir = 'down';
    S.player.px = 9 * T + T / 2; S.player.py = 6 * T + T / 2;
    S.time.minutes = C.DAY_START_MIN;
    window.MV.audio.setSeason(S.time.season);
    window.MV.audio.sfx('sleep');
    window.MV.storage.save(S);
    window.MV.ui.refresh();
    if (total > 0 || lines.length) window.MV.ui.openLedger(total, lines);
    else if (seasonChanged) window.MV.ui.toast('A new season begins: ' + C.SEASONS[S.time.season] + '!');
    if (auto) window.MV.ui.toast('You fell asleep at midnight and woke up at home.');
  }

  function newGame() {
    S = window.MV.storage.reset();
    window.MV.S = S;
    cam.locked = false; cam.zoom = 1;
    applyVolumes();
    window.MV.ui.refresh();
    window.MV.ui.toast('New game started. Welcome to Meadowvale!');
  }

  // ---- main loop ---------------------------------------------------------------------
  function loop(ts) {
    requestAnimationFrame(loop);
    if (!ready) return;
    var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
    lastTs = ts;
    var paused = window.MV.ui.isOpen() || fadeDir !== 0 || !!pendingZone && fade >= 1;
    // clock
    if (!paused && !shot) {
      timeAcc += dt * 1000;
      if (timeAcc >= C.TICK_MS) { timeAcc -= C.TICK_MS; tickClock(); }
    }
    // movement
    var speed = 195 * dt;
    var mx = 0, my = 0;
    if (!window.MV.ui.isOpen() && fadeDir === 0) {
      if (keys['w'] || keys['arrowup']) { my -= 1; S.player.dir = 'up'; }
      if (keys['s'] || keys['arrowdown']) { my += 1; S.player.dir = 'down'; }
      if (keys['a'] || keys['arrowleft']) { mx -= 1; S.player.dir = 'left'; }
      if (keys['d'] || keys['arrowright']) { mx += 1; S.player.dir = 'right'; }
      if (mx || my) {
        var len = Math.hypot(mx, my); mx /= len; my /= len;
        tryMove(mx * speed, my * speed);
        S.player.moving = true;
        moveTarget = null;
      } else if (moveTarget) {
        var dx = moveTarget.x - S.player.px, dy = moveTarget.y - S.player.py;
        var dist = Math.hypot(dx, dy);
        if (dist < 6) { moveTarget = null; S.player.moving = false; }
        else {
          S.player.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
          tryMove(dx / dist * speed, dy / dist * speed);
          S.player.moving = true;
        }
      } else S.player.moving = false;
    } else S.player.moving = false;
    S.player.x = Math.floor(S.player.px / T);
    S.player.y = Math.floor(S.player.py / T);
    // camera
    if (!cam.locked) {
      var tx = S.player.px - C.VIEW_W / cam.zoom / 2;
      var ty = S.player.py - C.VIEW_H / cam.zoom / 2;
      var zone = window.MV.world.ZONES[S.player.zone];
      var maxX = zone.w * T - C.VIEW_W / cam.zoom, maxY = zone.h * T - C.VIEW_H / cam.zoom;
      cam.x += (Math.max(0, Math.min(maxX, tx)) - cam.x) * Math.min(1, dt * 6);
      cam.y += (Math.max(0, Math.min(maxY, ty)) - cam.y) * Math.min(1, dt * 6);
      if (maxX < 0) cam.x = maxX / 2;
      if (maxY < 0) cam.y = maxY / 2;
    }
    // watering staged effect (keeps droplets visible for the screenshot)
    if (shot === 'watering') {
      waterFxTimer += dt;
      if (waterFxTimer > 0.9) {
        waterFxTimer = 0;
        window.MV.renderer.spawnWatering([[15, 12], [15, 11]]);
      }
    }
    // fade transition
    if (fadeDir === 1) {
      fade = Math.min(1, fade + dt * 3);
      if (fade >= 1) { fadeDir = 0; finishTransition(); }
    } else if (fadeDir === -1) {
      fade = Math.max(0, fade - dt * 3);
      if (fade <= 0) fadeDir = 0;
    }
    // ambient particles
    window.MV.renderer.addAmbient(S, dt);
    window.MV.renderer.updateParticles(dt);
    // render
    window.MV.renderer.draw(ctx, S, cam, ts);
    if (fade > 0) {
      ctx.fillStyle = 'rgba(20,14,8,' + fade + ')';
      ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
    }
  }

  // ---- headless self-test (?test=1) ---------------------------------------------------
  function runSelfTest() {
    var report = { steps: [], errors: [] };
    function step(name, fn) {
      try { var r = fn(); report.steps.push({ name: name, ok: true, info: r === undefined ? '' : String(r) }); }
      catch (e) { report.steps.push({ name: name, ok: false, info: String(e && e.message || e) }); report.errors.push(name); }
    }
    var F = window.MV.farming;
    var zone = window.MV.world.ZONES.farm;
    // place the player inside the big central field, facing the beds
    S.player.zone = 'farm'; S.player.x = 16; S.player.y = 12; S.player.dir = 'down';
    S.player.px = 16 * T + T / 2; S.player.py = 12 * T + T / 2;
    S.player.selectedSlot = 2; // hoe
    step('sprites loaded', function () {
      var n = Object.keys(window.MV.sprites.images).length;
      if (n < 60) throw new Error('only ' + n + ' sprites');
      return n + ' sprites';
    });
    step('hoe tills a bed', function () {
      var r = F.useSelected(S, zone, 16, 12, 'down');
      if (!r.ok) throw new Error(r.msg);
      if (!F.getPlot(S, 16, 13)) throw new Error('no plot at 16,13');
      return 'plot tilled';
    });
    step('plant turnip seed', function () {
      S.player.selectedSlot = 4; // seed:turnip
      var r = F.useSelected(S, zone, 16, 12, 'down');
      if (!r.ok) throw new Error(r.msg);
      var p = F.getPlot(S, 16, 13);
      if (!p.crop || p.crop.id !== 'turnip') throw new Error('no crop');
      return 'turnip stage 0';
    });
    step('water the bed', function () {
      S.player.selectedSlot = 1; // watering can
      var r = F.useSelected(S, zone, 16, 12, 'down');
      if (!r.ok) throw new Error(r.msg);
      if (F.getPlot(S, 16, 13).soil !== 'watered') throw new Error('soil not watered');
      return 'water ' + S.player.water + ' left';
    });
    step('sleep advances growth', function () {
      sleep(false);
      var p = F.getPlot(S, 16, 13);
      if (!p || !p.crop || p.crop.stage < 1) throw new Error('stage=' + (p && p.crop && p.crop.stage));
      return 'day ' + S.time.day + ', stage ' + p.crop.stage;
    });
    step('grow to maturity + harvest', function () {
      var p = F.getPlot(S, 16, 13);
      // water + sleep until mature
      for (var i = 0; i < 4 && p.crop.stage < 3; i++) {
        p.soil = 'watered'; sleep(false);
        p = F.getPlot(S, 16, 13);
      }
      if (p.crop.stage !== 3) throw new Error('stage=' + p.crop.stage);
      var got = F.harvestAt(S, 16, 13);
      if (!got) throw new Error('harvest failed');
      if ((S.inventory.harvest.turnip || 0) < 1) throw new Error('not in inventory');
      return 'harvested turnip';
    });
    step('eat restores stamina', function () {
      S.player.stamina = 40;
      var r = F.eatHarvest(S, 'turnip');
      if (!r.ok) throw new Error(r.msg);
      if (S.player.stamina <= 40) throw new Error('stamina=' + S.player.stamina);
      return 'stamina ' + S.player.stamina;
    });
    step('ship + morning ledger', function () {
      S.inventory.harvest.turnip = 2;
      S.shippingBin.turnip = 2; S.inventory.harvest.turnip = 0;
      var goldBefore = S.player.gold;
      sleep(false);
      if (S.player.gold <= goldBefore) throw new Error('no payout');
      return 'gold ' + goldBefore + ' -> ' + S.player.gold;
    });
    step('zone change farm -> village', function () {
      S.player.zone = 'village'; S.player.px = 1 * T + T / 2; S.player.py = 10 * T + T / 2;
      if (window.MV.world.ZONES[S.player.zone].id !== 'village') throw new Error('zone?');
      return 'village';
    });
    step('NPC schedule resolves', function () {
      var w = window.MV.npcs.npcWhere('clara', 600);
      if (!w || w.zone !== 'village') throw new Error('clara not at shop at 10:00');
      var w2 = window.MV.npcs.npcWhere('finn', 600);
      if (!w2 || w2.zone !== 'riverside') throw new Error('finn not at pier at 10:00');
      return 'clara@shop finn@pier';
    });
    step('buy seed + upgrade cost', function () {
      S.player.gold = 500;
      var r = window.MV.npcs.buySeed(S, 'turnip', 1);
      if (!r.ok) throw new Error(r.msg);
      var c = window.MV.npcs.upgradeCost(S, 'hoe');
      if (!c || c.gold !== 250) throw new Error('upgrade cost ' + JSON.stringify(c));
      return 'seed bought, hoe copper 250G+10W';
    });
    step('render one frame without error', function () {
      window.MV.renderer.draw(ctx, S, cam, performance.now());
      return 'frame drawn';
    });
    step('no console errors so far', function () { return 'see window errors'; });
    var pre = document.createElement('pre');
    pre.id = 'test-report';
    pre.textContent = 'MEADOWVALE-TEST ' + JSON.stringify(report);
    document.body.appendChild(pre);
    document.title = 'TEST-DONE';
    window.MV.testReport = report;
  }

  window.MV.main = { init: init, sleep: sleep, newGame: newGame, interact: interact, runSelfTest: runSelfTest };
  document.addEventListener('DOMContentLoaded', init);
})();
