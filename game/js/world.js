/* Meadowvale — world.js
 * The three zones (Farm, Village Square, Riverside & Woods), built
 * programmatically: base grass + border trees, paths, river, fences,
 * structures (farmhouse, windmill, well, shipping bin, seed shop),
 * decorative trees/flowers, and zone exits with fade transitions.
 *
 * Tile legend (in the grids):
 *   '.' grass   ',' path   '~' water   '=' bridge   '#' solid (structure)
 *   'F' fence   'V' vertical post fence (garden sides)   'T' tree
 *   'P' plaza stone   'B' shipping bin   'W' well
 *   'D' farmhouse door (walkable, interactable)   'X' exit tile
 */
(function () {
  'use strict';
  var C = window.MV.config;

  function blank(w, h) {
    var g = [];
    for (var y = 0; y < h; y++) {
      var row = [];
      for (var x = 0; x < w; x++) row.push('.');
      g.push(row);
    }
    return g;
  }
  function rect(g, x, y, w, h, ch) {
    for (var j = y; j < y + h; j++)
      for (var i = x; i < x + w; i++)
        if (g[j] && g[j][i] !== undefined) g[j][i] = ch;
  }
  function borderScatter(g, w, h, gaps) {
    // Scattered border trees (organic edge, not a wall) — deterministic
    // hash so the layout is stable. `gaps` are tiles left open (exits,
    // river mouths). Later writes (river, structures) overwrite as needed.
    function isGap(x, y) {
      return gaps.some(function (gp) { return gp.x === x && gp.y === y; });
    }
    function hash2(x, y) {
      var hh = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
      hh = (hh ^ (hh >> 13)) * 1274126177;
      return ((hh ^ (hh >> 16)) >>> 0) / 4294967296;
    }
    for (var x = 0; x < w; x++) {
      if (!isGap(x, 0) && hash2(x, 0) < 0.45) g[0][x] = 'T';
      if (!isGap(x, h - 1) && hash2(x, h - 1) < 0.45) g[h - 1][x] = 'T';
    }
    for (var y = 0; y < h; y++) {
      if (!isGap(0, y) && hash2(0, y) < 0.45) g[y][0] = 'T';
      if (!isGap(w - 1, y) && hash2(w - 1, y) < 0.45) g[y][w - 1] = 'T';
    }
  }
  function borderTrees(g, w, h, gaps) {
    // Solid border wall (Village / Riverside keep the old look).
    function isGap(x, y) {
      return gaps.some(function (gp) { return gp.x === x && gp.y === y; });
    }
    for (var x = 0; x < w; x++) {
      if (!isGap(x, 0)) g[0][x] = 'T';
      if (!isGap(x, h - 1)) g[h - 1][x] = 'T';
    }
    for (var y = 0; y < h; y++) {
      if (!isGap(0, y)) g[y][0] = 'T';
      if (!isGap(w - 1, y)) g[y][w - 1] = 'T';
    }
  }
  function pathH(g, x0, x1, y) { for (var x = x0; x <= x1; x++) if (g[y][x] === '.') g[y][x] = ','; }
  function pathV(g, y0, y1, x) { for (var y = y0; y <= y1; y++) if (g[y][x] === '.') g[y][x] = ','; }
  function fenceRect(g, x, y, w, h, gates) {
    function isGate(gx, gy) {
      return gates.some(function (gt) { return gt.x === gx && gt.y === gy; });
    }
    for (var i = x; i < x + w; i++) {
      if (!isGate(i, y)) g[y][i] = 'F';
      if (!isGate(i, y + h - 1)) g[y + h - 1][i] = 'F';
    }
    for (var j = y; j < y + h; j++) {
      if (!isGate(x, j)) g[j][x] = 'F';
      if (!isGate(x + w - 1, j)) g[j][x + w - 1] = 'F';
    }
  }

  // ---- Farm (32 x 22) ------------------------------------------------------
  // Original-layout garden (Aidil: one big central field like the first
  // build, his screenshot): a big rectangular fenced field in the centre
  // of the map, farmhouse top-left, well just north of the field, the
  // windmill hero north-east of the field, a straight
  // river along the bottom edge crossed by a wooden bridge, and paths
  // connecting farmhouse -> field gate -> bridge -> windmill -> east exit.
  function buildFarm() {
    var W = 32, H = 22;
    var g = blank(W, H);
    borderScatter(g, W, H, [
      { x: 31, y: 10 }                  // east exit to Village
    ]);
    // left/right edges: thin straight vertical fence lines (top to bottom),
    // replacing the dense blossom-tree wall. The fence is solid ('F'), so
    // the player still cannot walk off the map. The east exit (31,10)
    // stays open. Top and bottom edges keep their scattered tree hedge.
    for (var y = 0; y < H; y++) {
      g[y][0] = 'F';
      if (y !== 10) g[y][W - 1] = 'F';
    }
    // farmhouse (top-left), door faces south; shipping bin beside it
    rect(g, 7, 2, 5, 4, '#');
    g[5][9] = 'D';
    g[3][12] = 'B';
    // hero windmill north-east of the field. Same sprite as Bram's
    // Village windmill, but here it is the landmark: bigger, with
    // rotating blades (body + blades split). Shifted +3 east from
    // the old (21,7) so it clears the field's north-east corner.
    // NO stone plaza around it (Aidil: the grey checkerboard looked
    // weird against the grass). The tower stands on plain grass; its
    // own sprite already carries a rounded stone plinth at the base,
    // which is the foundation. The Village plaza is untouched.
    rect(g, 24, 7, 3, 4, '#');
    // well just north of the field, by the path (refill the can near the beds)
    g[7][14] = 'W';
    // straight river along the bottom edge (original position), 2 rows,
    // with a walkable wooden bridge; the south exit sits on the bridge.
    for (var rx = 1; rx <= 30; rx++) {
      g[20][rx] = '~';
      g[21][rx] = '~';
    }
    [14, 15, 16, 17].forEach(function (x) { g[20][x] = '='; g[21][x] = '='; });
    // ONE big central field, like the original: fence rect x10..22, y9..17.
    // Horizontal sides (top/bottom) are 'F' rails in the ORIGINAL style
    // (chunky posts + two rails, see renderer drawFence). Vertical sides
    // (left/right) are 'V' chunky-post fences (Aidil's reference, kept).
    // Gate gap (1 tile) in the top row at x12, facing the farmhouse path.
    for (var fx = 11; fx <= 21; fx++) {
      if (fx !== 12) g[9][fx] = 'F';
      g[17][fx] = 'F';
    }
    for (var fy = 9; fy <= 17; fy++) {
      g[fy][10] = 'V';
      g[fy][22] = 'V';
    }
    // paths: farmhouse door -> field gate, then east past the well to
    // the windmill plaza; west side runs south to the bridge; plaza east
    // to the Village exit.
    // farmhouse door -> field gate (top row, x12)
    [[9, 6], [9, 7], [9, 8], [10, 8], [11, 8], [12, 8]].forEach(function (p) {
      if (g[p[1]][p[0]] === '.') g[p[1]][p[0]] = ',';
    });
    // gate -> well -> windmill (east along y8, now reaching the tower)
    [[13, 8], [14, 8], [15, 8], [16, 8], [17, 8], [18, 8], [19, 8], [20, 8], [21, 8], [22, 8], [23, 8]].forEach(function (p) {
      if (g[p[1]][p[0]] === '.') g[p[1]][p[0]] = ',';
    });
    // west side -> bridge -> south exit (bridge is x14-17, exit on it)
    [[9, 9], [9, 10], [9, 11], [9, 12], [9, 13], [9, 14], [9, 15], [9, 16], [9, 17], [9, 18], [9, 19],
     [10, 19], [11, 19], [12, 19], [13, 19], [14, 19]].forEach(function (p) {
      if (g[p[1]][p[0]] === '.') g[p[1]][p[0]] = ',';
    });
    // windmill -> east exit
    [[27, 10], [28, 10], [29, 10], [30, 10]].forEach(function (p) {
      if (g[p[1]][p[0]] === '.') g[p[1]][p[0]] = ',';
    });
    // farmhouse door -> shipping bin
    [[10, 5], [11, 5], [12, 5], [12, 4]].forEach(function (p) {
      if (g[p[1]][p[0]] === '.') g[p[1]][p[0]] = ',';
    });
    // scenic spur north-east of the windmill (bench overlook)
    [[25, 5], [26, 4]].forEach(function (p) {
      if (g[p[1]][p[0]] === '.') g[p[1]][p[0]] = ',';
    });
    // scattered trees (kept off paths / river / field / exits)
    [[14, 2], [16, 4], [29, 6], [28, 8], [30, 13], [28, 19], [5, 19], [6, 17], [4, 18]].forEach(function (p) {
      g[p[1]][p[0]] = 'T';
    });
    // flower patches along the paths (walkable decoration)
    var flowers = [[10, 6], [12, 7], [6, 15], [3, 17], [10, 19], [26, 4], [15, 18], [28, 12], [4, 8]];
    // chop trees in the little wood south-west (axe -> wood)
    var chopTrees = [[1, 9], [2, 9], [1, 10], [2, 11], [1, 12]];
    // chop trees are real trees on the grid (drawn, solid, fellable)
    chopTrees.forEach(function (p) { g[p[1]][p[0]] = 'T'; });
    return {
      id: 'farm', name: 'Meadowvale Farm', w: W, h: H, grid: g, flowers: flowers,
      chopTrees: chopTrees,
      structures: [
        { kind: 'farmhouse', x: 7, y: 2, w: 5, h: 4, sprite: 'structures/farmhouse', drawW: 5, drawH: 5 },
        { kind: 'shipping_bin', x: 12, y: 3, w: 1, h: 1, sprite: 'structures/shipping_bin', drawW: 1.6, drawH: 1.8 },
        { kind: 'well', x: 14, y: 7, w: 1, h: 1, sprite: 'structures/well', drawW: 1.8, drawH: 2 },
        { kind: 'windmill', x: 24, y: 7, w: 3, h: 4, sprite: 'structures/windmill_body', blades: 'structures/windmill_blades', hubX: 0.5, hubY: 0.3158, bladeSpan: 0.9717, drawW: 4, drawH: 6.2 }
      ],
      decor: [
        { kind: 'bench', x: 27, y: 4 }
      ],
      npcs: [],
      exits: [
        { x: 31, y: 10, to: 'village', tx: 1, ty: 10 },
        { x: 15, y: 21, to: 'riverside', tx: 5, ty: 1 }
      ]
    };
  }

  // ---- Village Square (30 x 20) --------------------------------------------
  function buildVillage() {
    var W = 30, H = 20;
    var g = blank(W, H);
    borderTrees(g, W, H, [{ x: 0, y: 10 }, { x: 15, y: 19 }]);
    // windmill (west edge, same windmill as the Farm side)
    rect(g, 0, 3, 3, 4, '#');
    // Clara's seed shop
    rect(g, 10, 3, 3, 2, '#');
    // plaza (stone) + fountain
    rect(g, 12, 8, 7, 5, 'P');
    g[10][15] = 'W'; // fountain (reuses the well look as a stone basin)
    // paths
    pathH(g, 1, 12, 10); pathV(g, 5, 10, 11); pathH(g, 12, 15, 10);
    pathV(g, 13, 19, 15); pathH(g, 3, 11, 7); pathV(g, 7, 10, 3);
    // benches + signpost are decoration (non-solid, drawn by renderer)
    var trees = [[5, 2], [8, 2], [20, 2], [25, 2], [27, 8], [27, 14], [5, 16], [24, 16], [2, 17]];
    trees.forEach(function (p) { g[p[1]][p[0]] = 'T'; });
    var flowers = [[6, 6], [14, 6], [19, 6], [9, 12], [21, 12], [7, 14], [24, 10]];
    return {
      id: 'village', name: 'Village Square', w: W, h: H, grid: g, flowers: flowers,
      chopTrees: [],
      structures: [
        { kind: 'windmill', x: 0, y: 3, w: 3, h: 4, sprite: 'structures/windmill', drawW: 3, drawH: 4.6 },
        { kind: 'seed_shop', x: 10, y: 3, w: 3, h: 2, sprite: 'structures/seed_shop', drawW: 3.4, drawH: 3.4 }
      ],
      decor: [
        { kind: 'signpost', x: 15, y: 8 },
        { kind: 'bench', x: 13, y: 10 },
        { kind: 'bench', x: 17, y: 10 }
      ],
      exits: [
        { x: 0, y: 10, to: 'farm', tx: 30, ty: 10 },
        { x: 15, y: 19, to: 'riverside', tx: 20, ty: 1 }
      ]
    };
  }

  // ---- Riverside & Woods (32 x 22) -----------------------------------------
  function buildRiverside() {
    var W = 32, H = 22;
    var g = blank(W, H);
    borderTrees(g, W, H, [{ x: 5, y: 0 }, { x: 20, y: 0 }]);
    // winding river, north to south (x 14-17), bridge at y 10
    rect(g, 14, 0, 4, 22, '~');
    g[10][14] = '='; g[10][15] = '='; g[10][16] = '='; g[10][17] = '=';
    // pier on the east bank (Finn's spot)
    g[8][18] = 'P'; g[8][19] = 'P';
    // paths
    pathV(g, 1, 9, 5); pathH(g, 5, 13, 9); pathH(g, 18, 20, 9);
    pathV(g, 1, 9, 20); pathH(g, 20, 27, 5); pathV(g, 5, 9, 27);
    // woods: chop trees west + east
    var chopTrees = [];
    [[2, 2], [4, 3], [6, 2], [8, 4], [3, 6], [6, 7], [9, 2], [11, 5], [2, 14], [4, 17],
     [24, 14], [27, 16], [29, 13], [25, 18], [28, 19], [22, 16], [30, 17]].forEach(function (p) {
      g[p[1]][p[0]] = 'T'; chopTrees.push(p);
    });
    // a few fixed decorative trees
    [[12, 3], [12, 18], [20, 14], [10, 13]].forEach(function (p) { g[p[1]][p[0]] = 'T'; });
    var flowers = [[6, 10], [9, 9], [21, 10], [26, 9], [13, 15], [19, 15], [7, 13]];
    return {
      id: 'riverside', name: 'Riverside & Woods', w: W, h: H, grid: g, flowers: flowers,
      chopTrees: chopTrees,
      structures: [],
      exits: [
        { x: 5, y: 0, to: 'farm', tx: 15, ty: 20 },
        { x: 20, y: 0, to: 'village', tx: 15, ty: 18 }
      ]
    };
  }

  var ZONES = {
    farm: buildFarm(),
    village: buildVillage(),
    riverside: buildRiverside()
  };

  var SOLID = { '#': 1, 'T': 1, 'F': 1, 'B': 1, 'W': 1, 'V': 1 };

  function tileAt(zone, x, y) {
    if (x < 0 || y < 0 || x >= zone.w || y >= zone.h) return '#';
    return zone.grid[y][x];
  }
  function isSolid(zone, x, y) {
    var t = tileAt(zone, x, y);
    return !!SOLID[t];
  }
  function isWater(zone, x, y) { return tileAt(zone, x, y) === '~'; }
  function findExit(zone, x, y) {
    for (var i = 0; i < zone.exits.length; i++) {
      if (zone.exits[i].x === x && zone.exits[i].y === y) return zone.exits[i];
    }
    return null;
  }
  // Chop trees are stored per-zone as live state (felled trees regrow).
  function chopTreeAt(zone, x, y, felledSet) {
    for (var i = 0; i < zone.chopTrees.length; i++) {
      var p = zone.chopTrees[i];
      if (p[0] === x && p[1] === y && !felledSet[p[0] + ',' + p[1]]) return p;
    }
    return null;
  }

  window.MV.world = {
    ZONES: ZONES, tileAt: tileAt, isSolid: isSolid, isWater: isWater,
    findExit: findExit, chopTreeAt: chopTreeAt
  };
})();
