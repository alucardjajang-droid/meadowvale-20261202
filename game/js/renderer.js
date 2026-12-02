/* Meadowvale — renderer.js
 * Canvas 2D renderer: camera + zoom, seasonal terrain, Y-sorted
 * structures / trees / NPCs / player, crop plots, water animation,
 * particles (petals, fireflies, leaves, snow, rain, droplets) and the
 * day-night tint with warm window glow after dark.
 */
(function () {
  'use strict';
  var C = window.MV.config;
  var T = C.TILE;

  var particles = [];
  var waterFx = []; // {x, y, t} droplet bursts on watered tiles

  function hash(x, y) {
    var h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
    h = (h ^ (h >> 13)) * 1274126177;
    return ((h ^ (h >> 16)) >>> 0) / 4294967296;
  }

  function spawnWatering(tileList) {
    tileList.forEach(function (t) {
      waterFx.push({ x: t[0], y: t[1], t: 0 });
    });
  }

  function addAmbient(S, dt) {
    var season = S.time.season, weather = S.time.weather;
    var mins = S.time.minutes;
    var rate = 0;
    var kind = null;
    if (weather === 'rainy') { kind = 'rain'; rate = 0.5; }
    else if (weather === 'snowy') { kind = 'snow'; rate = 0.25; }
    else if (season === 0) { kind = 'petal'; rate = 0.12; }
    else if (season === 2) { kind = 'leaf'; rate = 0.15; }
    else if (season === 3) { kind = 'snow'; rate = 0.1; }
    else if (season === 1 && (mins >= 1140 || mins < 360)) { kind = 'firefly'; rate = 0.1; }
    if (kind && Math.random() < rate * dt * 60 && particles.length < 90) {
      particles.push({
        kind: kind,
        x: Math.random() * C.VIEW_W, y: -10,
        vx: (Math.random() - 0.5) * 20,
        vy: kind === 'rain' ? 320 : kind === 'firefly' ? 8 : 22 + Math.random() * 20,
        life: 6 + Math.random() * 4, t: 0,
        size: kind === 'rain' ? 1 : 2 + Math.random() * 3,
        ph: Math.random() * Math.PI * 2
      });
    }
  }

  function updateParticles(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.t += dt;
      p.x += p.vx * dt + Math.sin(p.t * 2 + p.ph) * 12 * dt;
      p.y += p.vy * dt;
      if (p.t > p.life || p.y > C.VIEW_H + 20) particles.splice(i, 1);
    }
    for (var j = waterFx.length - 1; j >= 0; j--) {
      waterFx[j].t += dt;
      if (waterFx[j].t > 1.1) waterFx.splice(j, 1);
    }
  }

  // Day-night tint: returns {color, alpha} overlay, or null in full daylight.
  function dayTint(minutes) {
    if (minutes < 420) return { color: '255,190,140', alpha: 0.10 };      // dawn peach
    if (minutes < 1020) return null;                                       // day
    if (minutes < 1140) return { color: '255,150,60', alpha: 0.13 };       // golden hour
    if (minutes < 1260) return { color: '40,60,140', alpha: 0.20 };        // dusk
    return { color: '16,24,64', alpha: 0.34 };                             // night
  }

  function draw(ctx, S, cam, now) {
    var zone = window.MV.world.ZONES[S.player.zone];
    var season = S.time.season;
    var st = C.SEASON_STYLE[season];
    var zoom = cam.zoom;
    var ts = T * zoom; // tile size in screen px
    var ox = -cam.x * zoom, oy = -cam.y * zoom;

    ctx.clearRect(0, 0, C.VIEW_W, C.VIEW_H);
    ctx.imageSmoothingEnabled = false;

    var x0 = Math.max(0, Math.floor(cam.x / T) - 1);
    var y0 = Math.max(0, Math.floor(cam.y / T) - 1);
    var x1 = Math.min(zone.w - 1, Math.ceil((cam.x + C.VIEW_W / zoom) / T) + 1);
    var y1 = Math.min(zone.h - 1, Math.ceil((cam.y + C.VIEW_H / zoom) / T) + 1);

    // ---- ground tiles ------------------------------------------------------
    for (var y = y0; y <= y1; y++) {
      for (var x = x0; x <= x1; x++) {
        var ch = zone.grid[y][x];
        var px = ox + x * ts, py = oy + y * ts;
        var tile = null;
        if (ch === ',') tile = window.MV.sprites.tiles['path_' + season];
        else if (ch === '~') tile = window.MV.sprites.tiles['water_' + season];
        else if (ch === '=') tile = window.MV.sprites.tiles['bridge_' + season];
        else if (ch === 'P') tile = window.MV.sprites.tiles['plaza_' + season];
        else tile = window.MV.sprites.tiles['grass_' + season + '_' + (hash(x, y) > 0.5 ? 1 : 0)];
        if (tile) ctx.drawImage(tile, px, py, ts, ts);
        // farm plot soil replaces grass
        var plot = window.MV.farming.getPlot(S, x, y);
        if (plot) {
          var soilTile = window.MV.sprites.tiles[(plot.soil === 'watered' ? 'soilwet_' : 'soil_') + season];
          ctx.drawImage(soilTile, px, py, ts, ts);
        }
        // water shimmer
        if (ch === '~') {
          ctx.fillStyle = 'rgba(255,255,255,0.25)';
          var off = (Math.sin(now / 700 + x * 1.3 + y) * 0.5 + 0.5) * ts * 0.5;
          ctx.fillRect(px + off, py + ts * 0.3, ts * 0.25, 2);
        }
        // flowers (walkable decoration)
        if (ch === '.') {
          var fl = zone.flowers.some(function (f) { return f[0] === x && f[1] === y; });
          if (fl) {
            var ft = window.MV.sprites.tiles['flowers_' + (hash(x, y) > 0.5 ? 1 : 0)];
            ctx.drawImage(ft, px, py, ts, ts);
          }
        }
      }
    }

    // ---- Y-sorted drawables (structures, trees, crops, NPCs, player) ------
    var items = [];
    zone.structures.forEach(function (s) {
      items.push({ y: (s.y + s.h) * T, kind: 'struct', s: s });
    });
    // trees (border + scattered + chop trees)
    for (var ty = y0; ty <= y1; ty++) {
      for (var tx = x0; tx <= x1; tx++) {
        if (zone.grid[ty][tx] === 'T') {
          var felled = S.felledTrees[tx + ',' + ty];
          items.push({ y: (ty + 1) * T, kind: felled ? 'stump' : 'tree', x: tx, y: ty });
        }
        if (zone.grid[ty][tx] === 'F') {
          // vertical runs (fence above/below, none left/right) draw the
          // tile rotated 90 degrees so the rails run top-to-bottom —
          // used by the Farm's left/right border fence lines.
          var vert = (ty > 0 && zone.grid[ty - 1][tx] === 'F') || (ty < zone.h - 1 && zone.grid[ty + 1][tx] === 'F');
          var horiz = (tx > 0 && zone.grid[ty][tx - 1] === 'F') || (tx < zone.w - 1 && zone.grid[ty][tx + 1] === 'F');
          items.push({ y: (ty + 1) * T, kind: 'fence', x: tx, y: ty, vertical: vert && !horiz });
        }
        if (zone.grid[ty][tx] === 'V') {
          // chunky post fence (garden vertical sides, Aidil's reference).
          // joinLeft/joinRight mark the corner posts where a horizontal
          // 'F' rail meets the post, so the corner reads as connected.
          var jl = tx > 0 && zone.grid[ty][tx - 1] === 'F';
          var jr = tx < zone.w - 1 && zone.grid[ty][tx + 1] === 'F';
          items.push({ y: (ty + 1) * T, kind: 'postfence', x: tx, y: ty, joinLeft: jl, joinRight: jr });
        }
      }
    }
    // crops (drawn at their tile, sorted by tile y)
    Object.keys(S.farmPlots).forEach(function (k) {
      var p = S.farmPlots[k];
      if (!p.crop) return;
      var parts = k.split(',');
      items.push({ y: (parseInt(parts[1], 10) + 1) * T, kind: 'crop', x: parseInt(parts[0], 10), y: parseInt(parts[1], 10), plot: p });
    });
    // NPCs in this zone
    ['clara', 'bram', 'finn'].forEach(function (id) {
      var w = window.MV.npcs.npcWhere(id, S.time.minutes);
      if (w && w.zone === zone.id) {
        items.push({ y: (w.y + 1) * T, kind: 'npc', id: id, x: w.x, y: w.y });
      }
    });
    // player
    items.push({ y: (S.player.y + 1) * T, kind: 'player' });
    // decor (signpost, benches)
    (zone.decor || []).forEach(function (d) {
      items.push({ y: (d.y + 1) * T, kind: 'decor', d: d });
    });
    items.sort(function (a, b) { return a.y - b.y; });

    items.forEach(function (it) {
      if (it.kind === 'struct') drawStruct(ctx, it.s, ox, oy, zoom, now);
      else if (it.kind === 'tree') drawTree(ctx, it.x, it.y, season, ox, oy, zoom);
      else if (it.kind === 'stump') drawStump(ctx, it.x, it.y, ox, oy, zoom);
      else if (it.kind === 'fence') drawFence(ctx, it.x, it.y, ox, oy, zoom, it.vertical);
      else if (it.kind === 'postfence') drawPostFence(ctx, it.x, it.y, ox, oy, zoom, it.joinLeft, it.joinRight);
      else if (it.kind === 'crop') drawCrop(ctx, S, it.x, it.y, it.plot, ox, oy, zoom, now);
      else if (it.kind === 'npc') drawNpc(ctx, it.id, it.x, it.y, ox, oy, zoom);
      else if (it.kind === 'player') drawPlayer(ctx, S, ox, oy, zoom, now);
      else if (it.kind === 'decor') drawDecor(ctx, it.d, ox, oy, zoom);
    });

    // ---- watering droplets -------------------------------------------------
    waterFx.forEach(function (w) {
      var px = ox + (w.x + 0.5) * ts, py = oy + (w.y + 0.4) * ts;
      var n = 12;
      for (var i = 0; i < n; i++) {
        var dx = (hash(i, w.x * 7 + w.y) - 0.5) * ts * 0.9;
        var fall = (w.t * 110 + i * 11) % 40;
        var d = window.MV.sprites.tiles.droplet;
        var dw = 9 * zoom + 3, dh = 13 * zoom + 4;
        ctx.drawImage(d, px + dx - dw / 2, py + fall - dh, dw, dh);
        // bright glint so droplets read against dark wet soil
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillRect(px + dx - 1, py + fall - dh + 2, 2, 3);
      }
    });

    // ---- particles ---------------------------------------------------------
    particles.forEach(function (p) {
      if (p.kind === 'rain') {
        ctx.strokeStyle = 'rgba(180,210,255,0.7)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 3, p.y + 12); ctx.stroke();
      } else if (p.kind === 'firefly') {
        ctx.fillStyle = 'rgba(255,240,150,' + (0.5 + 0.5 * Math.sin(p.t * 3 + p.ph)) + ')';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      } else if (p.kind === 'petal') {
        ctx.fillStyle = 'rgba(255,183,213,0.9)';
        ctx.fillRect(p.x, p.y, p.size, p.size * 0.7);
      } else if (p.kind === 'leaf') {
        ctx.fillStyle = 'rgba(255,157,77,0.9)';
        ctx.fillRect(p.x, p.y, p.size, p.size * 0.7);
      } else if (p.kind === 'snow') {
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.6, 0, Math.PI * 2); ctx.fill();
      }
    });

    // ---- day-night tint + window glow --------------------------------------
    var tint = dayTint(S.time.minutes);
    if (tint) {
      ctx.fillStyle = 'rgba(' + tint.color + ',' + tint.alpha + ')';
      ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
      if (S.time.minutes >= 1140) {
        // warm glow at the farmhouse / shop / windmill
        zone.structures.forEach(function (s) {
          if (s.kind === 'farmhouse' || s.kind === 'seed_shop' || s.kind === 'windmill') {
            var gx = ox + (s.x + s.w / 2) * ts, gy = oy + (s.y + s.h) * ts - ts * 0.5;
            var g = ctx.createRadialGradient(gx, gy, 4, gx, gy, ts * 2.2);
            g.addColorStop(0, 'rgba(255,200,110,0.35)');
            g.addColorStop(1, 'rgba(255,200,110,0)');
            ctx.fillStyle = g;
            ctx.fillRect(gx - ts * 2.2, gy - ts * 2.2, ts * 4.4, ts * 4.4);
          }
        });
      }
    }
  }

  function drawImageAnchored(ctx, img, cx, bottomY, w, h) {
    if (!img) return;
    ctx.drawImage(img, cx - w / 2, bottomY - h, w, h);
  }

  function drawStruct(ctx, s, ox, oy, zoom, now) {
    var img = window.MV.sprites.get(s.sprite);
    var cx = ox + (s.x + s.w / 2) * T * zoom;
    var bottomY = oy + (s.y + s.h) * T * zoom;
    var dw = s.drawW * T * zoom, dh = s.drawH * T * zoom;
    drawImageAnchored(ctx, img, cx, bottomY, dw, dh);
    // rotating windmill blades (hero windmill only; the Village windmill
    // keeps the static single sprite). The blades image is square with
    // the hub at its centre; it is drawn centred on the body's hub point.
    if (s.blades) {
      var bimg = window.MV.sprites.get(s.blades);
      if (bimg) {
        var bw = dw * (s.bladeSpan || 0.97);
        var hubX = cx - dw / 2 + (s.hubX || 0.5) * dw;
        var hubY = bottomY - dh + (s.hubY || 0.3) * dh;
        ctx.save();
        ctx.translate(hubX, hubY);
        ctx.rotate(((now || 0) / 5000) % (Math.PI * 2));
        ctx.drawImage(bimg, -bw / 2, -bw / 2, bw, bw);
        ctx.restore();
      }
    }
  }

  function drawTree(ctx, x, y, season, ox, oy, zoom) {
    var img = window.MV.sprites.get(window.MV.sprites.treeForSeason(season));
    if (!img) return;
    var w = 2.1 * T * zoom, h = 2.6 * T * zoom;
    var cx = ox + (x + 0.5) * T * zoom;
    var bottomY = oy + (y + 1) * T * zoom + 4 * zoom;
    drawImageAnchored(ctx, img, cx, bottomY, w, h);
  }

  function drawStump(ctx, x, y, ox, oy, zoom) {
    var px = ox + x * T * zoom, py = oy + y * T * zoom;
    ctx.fillStyle = '#7a5230';
    ctx.beginPath(); ctx.ellipse(px + T * zoom / 2, py + T * zoom * 0.8, T * zoom * 0.22, T * zoom * 0.12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c9a06a';
    ctx.beginPath(); ctx.ellipse(px + T * zoom / 2, py + T * zoom * 0.78, T * zoom * 0.16, T * zoom * 0.08, 0, 0, Math.PI * 2); ctx.fill();
  }

  function drawFence(ctx, x, y, ox, oy, zoom, vertical) {
    // Vertical runs (the Farm's left/right border lines) stay one single
    // straight line (Aidil). Horizontal runs use the ORIGINAL fence style
    // (Aidil's screenshot): chunky upright posts with rounded tops, one
    // per tile, joined by TWO horizontal rails.
    if (vertical) {
      var px = ox + x * T * zoom, py = oy + y * T * zoom, s = T * zoom;
      var w = Math.max(3, Math.round(s * 0.10));
      var core = Math.max(1, Math.round(w / 2));
      var cx = px + s / 2;
      ctx.fillStyle = '#8a6238';
      ctx.fillRect(cx - w / 2, py, w, s);
      ctx.fillStyle = '#a87a48';
      ctx.fillRect(cx - core / 2, py, core, s);
    } else {
      drawPostFenceH(ctx, x, y, ox, oy, zoom);
    }
  }

  function drawPostFenceH(ctx, x, y, ox, oy, zoom) {
    // Original horizontal fence (Aidil's reference): one chunky post with
    // a rounded top per tile, joined by TWO horizontal rails. The post is
    // the dominant visual element; rails span the full tile so stacked
    // tiles join into continuous rails.
    var px = ox + x * T * zoom, py = oy + y * T * zoom, s = T * zoom;
    var cx = px + s / 2;
    // two horizontal rails behind the post
    var rh = Math.max(3, Math.round(s * 0.09));
    var r1 = py + s * 0.36, r2 = py + s * 0.60;
    ctx.fillStyle = '#8a6238';
    ctx.fillRect(px, r1 - rh / 2, s, rh);
    ctx.fillRect(px, r2 - rh / 2, s, rh);
    ctx.fillStyle = '#a87a48';
    ctx.fillRect(px, r1 - rh / 4, s, Math.max(1, Math.round(rh / 2)));
    ctx.fillRect(px, r2 - rh / 4, s, Math.max(1, Math.round(rh / 2)));
    // chunky post: rounded-top silhouette, then a lighter front face
    var pw = Math.max(8, Math.round(s * 0.30));
    var top = py + s * 0.08, bot = py + s * 0.94;
    var capY = top + pw / 2; // centre of the rounded top
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(cx - pw / 2, capY, pw, bot - capY);
    ctx.beginPath(); ctx.arc(cx, capY, pw / 2, Math.PI, 0); ctx.fill();
    var fw = pw * 0.62;
    ctx.fillStyle = '#8a6238';
    ctx.fillRect(cx - fw / 2, capY, fw, bot - capY);
    ctx.beginPath(); ctx.arc(cx, capY, fw / 2, Math.PI, 0); ctx.fill();
    // pale wood cap highlight on the rounded top
    ctx.fillStyle = '#c9a06a';
    ctx.beginPath();
    ctx.ellipse(cx, capY - pw * 0.08, fw * 0.30, pw * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPostFence(ctx, x, y, ox, oy, zoom, joinLeft, joinRight) {
    // Chunky upright post fence (Aidil's reference): one chunky post with
    // a rounded top per tile, joined by a single vertical rail — a proper
    // fence, NOT a ladder/train track and NOT a single thin line. The post
    // is the dominant visual element. Corner posts also draw a short
    // horizontal stub so they connect to the adjacent horizontal rail.
    var px = ox + x * T * zoom, py = oy + y * T * zoom, s = T * zoom;
    var cx = px + s / 2, cy = py + s / 2;
    // vertical rail behind the post (one line, full tile height)
    var rw = Math.max(3, Math.round(s * 0.09));
    ctx.fillStyle = '#8a6238';
    ctx.fillRect(cx - rw / 2, py, rw, s);
    ctx.fillStyle = '#a87a48';
    ctx.fillRect(cx - rw / 4, py, Math.max(1, Math.round(rw / 2)), s);
    // corner stubs to the horizontal rails (same height as the 'F' rail)
    ctx.fillStyle = '#8a6238';
    if (joinLeft) ctx.fillRect(px, cy - rw / 2, s / 2, rw);
    if (joinRight) ctx.fillRect(cx, cy - rw / 2, s / 2, rw);
    // chunky post: rounded-top silhouette, then a lighter front face
    var pw = Math.max(8, Math.round(s * 0.30));
    var top = py + s * 0.08, bot = py + s * 0.94;
    var capY = top + pw / 2; // centre of the rounded top
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(cx - pw / 2, capY, pw, bot - capY);
    ctx.beginPath(); ctx.arc(cx, capY, pw / 2, Math.PI, 0); ctx.fill();
    var fw = pw * 0.62;
    ctx.fillStyle = '#8a6238';
    ctx.fillRect(cx - fw / 2, capY, fw, bot - capY);
    ctx.beginPath(); ctx.arc(cx, capY, fw / 2, Math.PI, 0); ctx.fill();
    // pale wood cap highlight on the rounded top
    ctx.fillStyle = '#c9a06a';
    ctx.beginPath();
    ctx.ellipse(cx, capY - pw * 0.08, fw * 0.30, pw * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCrop(ctx, S, x, y, plot, ox, oy, zoom, now) {
    var crop = plot.crop;
    var img = window.MV.sprites.get('crops/' + crop.id + '_' + crop.stage);
    if (!img) return;
    var ts = T * zoom;
    var w = ts * 1.05, h = w * (img.height / img.width);
    var cx = ox + (x + 0.5) * ts;
    var bottomY = oy + (y + 1) * ts + 2 * zoom;
    if (crop.withered) {
      ctx.save();
      ctx.filter = 'grayscale(0.85) sepia(0.5) brightness(0.75)';
      ctx.drawImage(img, cx - w / 2, bottomY - h, w, h);
      ctx.restore();
    } else {
      ctx.drawImage(img, cx - w / 2, bottomY - h, w, h);
    }
    if (crop.stage === 3 && !crop.withered) {
      var sp = window.MV.sprites.tiles.sparkle;
      var pulse = 0.6 + 0.4 * Math.sin(now / 450 + x * 2 + y);
      ctx.globalAlpha = pulse;
      ctx.drawImage(sp, cx + ts * 0.22, bottomY - h - 6 * zoom, 14 * zoom, 14 * zoom);
      ctx.globalAlpha = 1;
    }
  }

  function drawNpc(ctx, id, x, y, ox, oy, zoom) {
    var img = window.MV.sprites.get('characters/' + id);
    var ts = T * zoom;
    var w = ts * 0.95, h = w * (img ? img.height / img.width : 2.2);
    var cx = ox + (x + 0.5) * ts;
    var bottomY = oy + (y + 1) * ts + 2 * zoom;
    var bob = Math.sin(Date.now() / 900 + x) * 1.5 * zoom;
    if (img) ctx.drawImage(img, cx - w / 2, bottomY - h + bob, w, h);
    // name tag
    ctx.font = 'bold ' + Math.max(10, 11 * zoom) + 'px Calibri, Arial, sans-serif';
    ctx.textAlign = 'center';
    var label = window.MV.config.NPCS[id].name;
    var tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(60,40,20,0.75)';
    ctx.fillRect(cx - tw / 2 - 4, bottomY - h + bob - 18 * zoom, tw + 8, 14 * zoom);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, cx, bottomY - h + bob - 7 * zoom);
  }

  function drawPlayer(ctx, S, ox, oy, zoom, now) {
    var img = window.MV.sprites.get('characters/farmer');
    var ts = T * zoom;
    var w = ts * 0.95, h = img ? w * (img.height / img.width) : ts * 2;
    var px = S.player.px !== undefined ? S.player.px : S.player.x * T + T / 2;
    var py = S.player.py !== undefined ? S.player.py : S.player.y * T + T / 2;
    var cx = ox + px * zoom;
    var bottomY = oy + (py + T * 0.45) * zoom;
    var bob = S.player.moving ? Math.abs(Math.sin(now / 130)) * 2.5 * zoom : 0;
    if (img) ctx.drawImage(img, cx - w / 2, bottomY - h - bob, w, h);
    // held tool overlay (the farmer sprite already holds a can; draw other tools)
    var slot = S.hotbar[S.selectedSlot];
    if (slot && slot.split(':')[0] === 'tool') {
      var toolId = slot.split(':')[1];
      if (toolId !== 'wateringCan') {
        var timg = window.MV.sprites.get('tools/' + window.MV.config.TOOL_DEFS[toolId].icon);
        if (timg) {
          var tw2 = ts * 0.62, th2 = tw2 * (timg.height / timg.width);
          var dx = S.player.dir === 'left' ? -ts * 0.42 : S.player.dir === 'right' ? ts * 0.42 : 0;
          var dy = S.player.dir === 'up' ? -ts * 0.3 : ts * 0.1;
          ctx.drawImage(timg, cx + dx - tw2 / 2, bottomY - h * 0.62 + dy - th2 / 2, tw2, th2);
        }
      }
    }
    // interaction hint ring on the faced tile
    if (S.player.moving) return;
  }

  function drawDecor(ctx, d, ox, oy, zoom) {
    var ts = T * zoom;
    var px = ox + d.x * ts, py = oy + d.y * ts;
    if (d.kind === 'signpost') {
      ctx.fillStyle = '#7a5230';
      ctx.fillRect(px + ts * 0.45, py + ts * 0.3, ts * 0.1, ts * 0.6);
      ctx.fillStyle = '#a87a48';
      ctx.fillRect(px + ts * 0.2, py + ts * 0.18, ts * 0.6, ts * 0.22);
      ctx.fillStyle = '#5d3f22';
      ctx.font = 'bold ' + Math.max(8, 10 * zoom) + 'px Calibri, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('MEADOWVALE', px + ts * 0.5, py + ts * 0.35);
    } else if (d.kind === 'bench') {
      ctx.fillStyle = '#8a6238';
      ctx.fillRect(px + ts * 0.1, py + ts * 0.45, ts * 0.8, ts * 0.12);
      ctx.fillRect(px + ts * 0.15, py + ts * 0.6, ts * 0.08, ts * 0.25);
      ctx.fillRect(px + ts * 0.77, py + ts * 0.6, ts * 0.08, ts * 0.25);
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(px + ts * 0.1, py + ts * 0.3, ts * 0.8, ts * 0.1);
    }
  }

  window.MV.renderer = {
    draw: draw, spawnWatering: spawnWatering,
    addAmbient: addAmbient, updateParticles: updateParticles
  };
})();
