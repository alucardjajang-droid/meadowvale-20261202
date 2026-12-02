/* Meadowvale — farming.js
 * Crop plots (farm zone only), tool use, growth on sleep, withering,
 * harvest / regrow, stamina, and the watering-can water level.
 * Plots live in state.farmPlots keyed "x,y".
 */
(function () {
  'use strict';
  var C = window.MV.config;

  // The tillable field: the one big central fenced field (interior
  // x11-21, y10-16 inside the fence rect x10-22, y9-17).
  var FIELD = { x0: 11, y0: 10, x1: 21, y1: 16 };

  function key(x, y) { return x + ',' + y; }
  function inField(x, y) {
    return x >= FIELD.x0 && x <= FIELD.x1 && y >= FIELD.y0 && y <= FIELD.y1;
  }
  function getPlot(S, x, y) { return S.farmPlots[key(x, y)] || null; }
  function setPlot(S, x, y, plot) {
    if (plot) S.farmPlots[key(x, y)] = plot; else delete S.farmPlots[key(x, y)];
  }

  // Area of tiles a tool affects, facing dir ('up'|'down'|'left'|'right').
  function toolTiles(toolId, level, fx, fy, dir) {
    var area = C.TOOL_AREA[toolId][level];
    var w = area[0], h = area[1], out = [];
    // w = tiles across (perpendicular), h = tiles deep (along facing dir)
    for (var d = 0; d < h; d++) {
      for (var a = 0; a < w; a++) {
        var off = a - Math.floor(w / 2), tx, ty;
        if (dir === 'down') { tx = fx + off; ty = fy + 1 + d; }
        else if (dir === 'up') { tx = fx + off; ty = fy - 1 - d; }
        else if (dir === 'right') { tx = fx + 1 + d; ty = fy + off; }
        else { tx = fx - 1 - d; ty = fy + off; }
        out.push([tx, ty]);
      }
    }
    return out;
  }

  function staminaCost(toolId, level) {
    return C.TOOL_DEFS[toolId].stamina[level];
  }

  // Use the currently selected hotbar item on the tile in front of the player.
  // Returns { ok, msg, sfx } for feedback.
  function useSelected(S, zone, fx, fy, dir) {
    var slot = S.hotbar[S.player.selectedSlot];
    if (!slot) return { ok: false, msg: 'Empty slot.' };
    var parts = slot.split(':');
    if (parts[0] === 'tool') return useTool(S, zone, parts[1], fx, fy, dir);
    if (parts[0] === 'seed') return plantSeed(S, parts[1], fx, fy, dir);
    if (parts[0] === 'harvest') return eatHarvest(S, parts[1]);
    return { ok: false, msg: '' };
  }

  function useTool(S, zone, toolId, fx, fy, dir) {
    var level = S.tools[toolId] || 0;
    var cost = staminaCost(toolId, level);
    if (S.player.stamina < cost) return { ok: false, msg: 'Too tired! Eat something or sleep.', sfx: 'deny' };
    var tiles = toolTiles(toolId, level, fx, fy, dir);
    var acted = false, msg = '';
    if (toolId === 'hoe') {
      tiles.forEach(function (t) {
        // solid tiles (fence posts, structures, trees) can never be tilled,
        // even inside the field rect — otherwise a soil patch would draw
        // over a fence post.
        if (zone.id === 'farm' && inField(t[0], t[1]) && !getPlot(S, t[0], t[1]) && !window.MV.world.isSolid(zone, t[0], t[1])) {
          setPlot(S, t[0], t[1], { soil: 'tilled', crop: null });
          acted = true;
        }
      });
      if (acted) { S.player.stamina -= cost; return { ok: true, sfx: 'hoe', msg: '' }; }
      return { ok: false, msg: 'Hoe only works on grass inside the fenced field.' };
    }
    if (toolId === 'wateringCan') {
      if (S.player.water <= 0) return { ok: false, msg: 'The can is empty — refill at the well or river.', sfx: 'deny' };
      tiles.forEach(function (t) {
        var p = getPlot(S, t[0], t[1]);
        if (p && p.soil === 'tilled') {
          p.soil = 'watered'; acted = true;
        }
      });
      if (acted) {
        S.player.water = Math.max(0, S.player.water - 1);
        S.player.stamina -= cost;
        return { ok: true, sfx: 'water', msg: '', watered: tiles };
      }
      return { ok: false, msg: 'Nothing to water here.' };
    }
    if (toolId === 'scythe') {
      tiles.forEach(function (t) {
        var p = getPlot(S, t[0], t[1]);
        if (p && p.crop && p.crop.withered) {
          p.crop = null; p.soil = 'tilled'; acted = true;
        }
      });
      if (acted) { S.player.stamina -= cost; return { ok: true, sfx: 'scythe', msg: 'Cleared the withered crop.' }; }
      return { ok: false, msg: 'The scythe clears withered crops.' };
    }
    if (toolId === 'axe') {
      var target = tiles[0];
      var tree = window.MV.world.chopTreeAt(zone, target[0], target[1], S.felledTrees);
      if (!tree) return { ok: false, msg: 'No tree to chop here.' };
      var hits = AXE_HITS[level];
      var k = key(target[0], target[1]);
      S.treeHits[k] = (S.treeHits[k] || 0) + 1;
      S.player.stamina -= cost;
      if (S.treeHits[k] >= hits) {
        S.felledTrees[k] = true;
        delete S.treeHits[k];
        S.inventory.materials.wood = (S.inventory.materials.wood || 0) + 3;
        return { ok: true, sfx: 'chop', msg: 'Chopped down a tree! +3 Wood.' };
      }
      return { ok: true, sfx: 'chop', msg: 'Chop… (' + S.treeHits[k] + '/' + hits + ')' };
    }
    return { ok: false, msg: '' };
  }

  function plantSeed(S, cropId, fx, fy, dir) {
    var crop = C.CROPS[cropId];
    if (!crop) return { ok: false, msg: '' };
    var t = toolTiles('hoe', 0, fx, fy, dir)[0];
    var p = getPlot(S, t[0], t[1]);
    if (!p || p.soil === 'grass' || p.crop) {
      return { ok: false, msg: p && p.crop ? 'Something is already growing here.' : 'Till the soil with the hoe first.' };
    }
    if (crop.season !== S.time.season) {
      return { ok: false, msg: crop.name + ' is a ' + C.SEASONS[crop.season] + ' crop — it would wither now.' };
    }
    if ((S.inventory.seeds[cropId] || 0) <= 0) return { ok: false, msg: 'No ' + crop.name + ' seeds left.' };
    S.inventory.seeds[cropId]--;
    p.crop = { id: cropId, stage: 0, waterDays: 0, withered: false, regrow: 0 };
    S.player.stamina = Math.max(0, S.player.stamina - 1);
    refreshHotbarCounts(S);
    return { ok: true, sfx: 'plant', msg: 'Planted ' + crop.name + '.' };
  }

  function harvestAt(S, x, y) {
    var p = getPlot(S, x, y);
    if (!p || !p.crop || p.crop.withered) return null;
    if (p.crop.stage < 3) return null;
    var crop = C.CROPS[p.crop.id];
    S.inventory.harvest[p.crop.id] = (S.inventory.harvest[p.crop.id] || 0) + 1;
    var name = crop.name;
    if (crop.regrow > 0) {
      p.crop.stage = 2; p.crop.regrow = crop.regrow; p.crop.waterDays = crop.grow - crop.regrow;
      p.soil = p.soil === 'watered' ? 'watered' : 'tilled';
    } else {
      p.crop = null;
    }
    refreshHotbarCounts(S);
    return { id: p.crop ? p.crop.id : null, name: name };
  }

  function eatHarvest(S, cropId) {
    if ((S.inventory.harvest[cropId] || 0) <= 0) return { ok: false, msg: 'None left.' };
    var crop = C.CROPS[cropId];
    S.inventory.harvest[cropId]--;
    S.player.stamina = Math.min(100, S.player.stamina + crop.stamina);
    refreshHotbarCounts(S);
    return { ok: true, sfx: 'eat', msg: 'Ate a ' + crop.name + '. +' + crop.stamina + ' Stamina.' };
  }

  // Remove empty seed/harvest entries from the hotbar.
  function refreshHotbarCounts(S) {
    for (var i = 0; i < S.hotbar.length; i++) {
      var slot = S.hotbar[i];
      if (!slot) continue;
      var parts = slot.split(':');
      var n = parts[0] === 'seed' ? (S.inventory.seeds[parts[1]] || 0)
            : parts[0] === 'harvest' ? (S.inventory.harvest[parts[1]] || 0) : 1;
      if (n <= 0) S.hotbar[i] = null;
    }
  }

  // ---- daily growth (runs on sleep / new day) -------------------------------
  function advanceDay(S) {
    var season = S.time.season;
    var rainy = S.time.weather === 'rainy' || S.time.weather === 'snowy';
    Object.keys(S.farmPlots).forEach(function (k) {
      var p = S.farmPlots[k];
      if (!p.crop) return;
      var crop = C.CROPS[p.crop.id];
      if (p.crop.withered) return;
      // Out-of-season crops wither on the day the season changes (handled
      // by the caller via witherOutOfSeason); here we only grow.
      if (p.soil === 'watered' || rainy) {
        if (p.crop.regrow > 0) {
          p.crop.regrow--;
          if (p.crop.regrow <= 0) { p.crop.stage = 3; p.crop.regrow = 0; }
        } else {
          p.crop.waterDays++;
          p.crop.stage = C.cropStage(p.crop.waterDays, crop.grow);
        }
      }
      // soil dries out overnight unless it rained
      p.soil = rainy ? 'watered' : 'tilled';
    });
  }

  function witherOutOfSeason(S) {
    Object.keys(S.farmPlots).forEach(function (k) {
      var p = S.farmPlots[k];
      if (p.crop && !p.crop.withered && C.CROPS[p.crop.id].season !== S.time.season) {
        p.crop.withered = true;
      }
    });
  }

  // Refill the watering can at a well / river edge.
  function refillAt(S, zone, fx, fy) {
    // adjacent to a well tile or a water tile
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (var i = 0; i < dirs.length; i++) {
      var t = window.MV.world.tileAt(zone, fx + dirs[i][0], fy + dirs[i][1]);
      if (t === 'W' || t === '~') {
        var cap = C.CAN_CAPACITY[S.tools.wateringCan || 0];
        S.player.water = cap;
        return true;
      }
    }
    return false;
  }

  window.MV.farming = {
    FIELD: FIELD, inField: inField, getPlot: getPlot, setPlot: setPlot,
    toolTiles: toolTiles, useSelected: useSelected, harvestAt: harvestAt,
    eatHarvest: eatHarvest, advanceDay: advanceDay,
    witherOutOfSeason: witherOutOfSeason, refillAt: refillAt,
    refreshHotbarCounts: refreshHotbarCounts, key: key
  };
})();
