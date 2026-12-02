/* Meadowvale — config.js
 * Constants, crop/tool/season/NPC data. All game tuning lives here.
 * Part of the window.MV namespace (classic scripts, file:// safe).
 */
(function () {
  'use strict';
  window.MV = window.MV || {};

  var TILE = 48;              // px per tile at zoom 1
  var VIEW_W = 1280, VIEW_H = 720;

  var SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
  var SEASON_DAYS = 14;
  var DAY_START_MIN = 360;    // 6:00 AM
  var DAY_END_MIN = 1440;     // 12:00 AM (midnight)
  var MIN_PER_TICK = 10;      // in-game minutes per tick
  var TICK_MS = 1400;         // real ms per tick (~2.5 min per day)

  // id, season, seed price, sell price, grow days, regrow days (0 = single), stamina when eaten
  var CROPS = {
    turnip:      { name: 'Turnip',       season: 0, seed: 20,  sell: 45,  grow: 3, regrow: 0, stamina: 15 },
    potato:      { name: 'Potato',       season: 0, seed: 35,  sell: 80,  grow: 4, regrow: 0, stamina: 22 },
    strawberry:  { name: 'Strawberry',   season: 0, seed: 80,  sell: 65,  grow: 5, regrow: 2, stamina: 20 },
    radish:      { name: 'Radish',       season: 1, seed: 30,  sell: 70,  grow: 3, regrow: 0, stamina: 18 },
    tomato:      { name: 'Tomato',       season: 1, seed: 65,  sell: 55,  grow: 5, regrow: 2, stamina: 20 },
    corn:        { name: 'Golden Corn',  season: 1, seed: 100, sell: 90,  grow: 6, regrow: 3, stamina: 28 },
    carrot:      { name: 'Carrot',       season: 2, seed: 30,  sell: 75,  grow: 3, regrow: 0, stamina: 18 },
    pumpkin:     { name: 'Pumpkin',      season: 2, seed: 75,  sell: 185, grow: 6, regrow: 0, stamina: 30 },
    sweet_yam:   { name: 'Sweet Yam',    season: 2, seed: 60,  sell: 65,  grow: 4, regrow: 2, stamina: 24 },
    snow_turnip: { name: 'Snow Turnip',  season: 3, seed: 35,  sell: 85,  grow: 4, regrow: 0, stamina: 20 },
    frost_berry: { name: 'Frost Berry',  season: 3, seed: 85,  sell: 75,  grow: 5, regrow: 2, stamina: 22 },
    crystal_herb:{ name: 'Crystal Herb', season: 3, seed: 110, sell: 260, grow: 6, regrow: 0, stamina: 40 }
  };
  var CROP_ORDER = ['turnip', 'potato', 'strawberry', 'radish', 'tomato', 'corn',
                    'carrot', 'pumpkin', 'sweet_yam', 'snow_turnip', 'frost_berry', 'crystal_herb'];

  // Tool upgrade ladder. level 0 = starter.
  var TOOL_DEFS = {
    hoe:         { name: 'Hoe',          icon: 'hoe',          stamina: [3, 2, 2, 1] },
    wateringCan: { name: 'Watering Can', icon: 'watering_can', stamina: [2, 2, 1, 1] },
    scythe:      { name: 'Scythe',       icon: 'scythe',       stamina: [2, 2, 1, 0] },
    axe:         { name: 'Axe',          icon: 'axe',          stamina: [3, 3, 2, 2] }
  };
  // Area (w x h tiles, facing the player's direction) per tool level.
  var TOOL_AREA = {
    hoe:         [[1, 1], [1, 3], [2, 3], [3, 3]],
    wateringCan: [[1, 1], [1, 3], [2, 3], [3, 3]],
    scythe:      [[1, 1], [1, 3], [3, 3], [3, 3]],
    axe:         [[1, 1], [1, 1], [1, 1], [1, 1]]
  };
  var CAN_CAPACITY = [20, 35, 50, 80];
  var AXE_HITS = [4, 3, 2, 1];       // swings to fell a tree / clear a branch
  var UPGRADE_COST = [               // index = target level
    null,
    { gold: 250,  wood: 10 },
    { gold: 600,  wood: 25 },
    { gold: 1200, wood: 45 }
  ];
  var UPGRADE_NAMES = ['', 'Copper', 'Silver', 'Gold'];

  var NPCS = {
    clara: {
      name: 'Clara', role: 'Seed Shop Owner',
      likes: ['strawberry', 'pumpkin', 'crystal_herb'],
      schedule: [
        { from: 480,  to: 1080, zone: 'village',   x: 11, y: 5,  label: 'at the Seed Shop' },
        { from: 1080, to: 1260, zone: 'village',   x: 14, y: 10, label: 'strolling the plaza' }
      ],
      greet: [
        'Fresh seeds, fresh start! What are you growing this season?',
        'The soil smells lovely today. Need anything for the farm?',
        'A strawberry a day keeps the weeds away — or so I tell myself.'
      ]
    },
    bram: {
      name: 'Bram', role: 'Windmill Keeper & Tool Smith',
      likes: ['potato', 'corn', 'wood'],
      schedule: [
        { from: 420,  to: 1020, zone: 'village',   x: 3,  y: 7,  label: 'at the Windmill' },
        { from: 1020, to: 1230, zone: 'riverside', x: 20, y: 7,  label: 'watching the river' }
      ],
      greet: [
        'Tools looking dull? Bring gold and wood, I will make them sing.',
        'The windmill turns, the grain grinds, the farm grows. That is the way.',
        'A sharp hoe is a happy farmer. Remember that.'
      ]
    },
    finn: {
      name: 'Old Finn', role: 'Fisherman',
      likes: ['turnip', 'tomato', 'sweet_yam'],
      schedule: [
        { from: 390,  to: 960,  zone: 'riverside', x: 18, y: 8,  label: 'fishing at the pier' },
        { from: 960,  to: 1200, zone: 'village',   x: 16, y: 9,  label: 'visiting the plaza' }
      ],
      greet: [
        'The river tells you everything, if you sit still long enough.',
        'Fish bite best when the wind is from the west. Mark my words.',
        'You remind me of myself at your age. Less beard, though.'
      ]
    }
  };

  // Seasonal ground / ambience palettes (code-drawn terrain).
  var SEASON_STYLE = [
    { name: 'Spring', grass: '#79c25a', grassDark: '#68b04b', grassLight: '#8bd06e',
      dirt: '#9a6b3f', soil: '#6b4a2f', soilWet: '#4e3421', path: '#c9a86a',
      water: '#5fb7e8', waterDark: '#3f97cc', leaf: '#ffb7d5', sky: '#bfe3ff', tint: null },
    { name: 'Summer', grass: '#5da83f', grassDark: '#4e9334', grassLight: '#6fb84e',
      dirt: '#8f6238', soil: '#6b4a2f', soilWet: '#4e3421', path: '#c2a05e',
      water: '#4fb0e8', waterDark: '#2f8fc8', leaf: '#fff3a0', sky: '#a8dcff', tint: null },
    { name: 'Autumn', grass: '#b59a4e', grassDark: '#a3863f', grassLight: '#c4ac62',
      dirt: '#8a5f36', soil: '#6b4a2f', soilWet: '#4e3421', path: '#b08d55',
      water: '#5a9ec8', waterDark: '#3f7ea8', leaf: '#ff9d4d', sky: '#ffd9a8', tint: null },
    { name: 'Winter', grass: '#e8eef2', grassDark: '#d8e2ea', grassLight: '#f4f8fa',
      dirt: '#7d6a58', soil: '#5d4630', soilWet: '#453322', path: '#cbb896',
      water: '#7fb8d8', waterDark: '#5a97b8', leaf: '#ffffff', sky: '#dfe9f2', tint: null }
  ];

  // Weather: sunny / rainy (snowy in Winter). Rain waters every tilled bed.
  var WEATHER = ['sunny', 'rainy'];
  function rollWeather(season) {
    var r = Math.random();
    if (season === 3) return r < 0.25 ? 'snowy' : 'sunny';
    return r < 0.28 ? 'rainy' : 'sunny';
  }

  function fmtClock(minutes) {
    var h = Math.floor(minutes / 60), m = minutes % 60;
    var ap = h >= 12 ? 'PM' : 'AM';
    var hh = h % 12; if (hh === 0) hh = 12;
    return hh + ':' + (m < 10 ? '0' : '') + m + ' ' + ap;
  }

  function cropStage(waterDays, growDays) {
    if (waterDays >= growDays) return 3;
    if (waterDays >= Math.ceil(growDays * 2 / 3)) return 2;
    if (waterDays >= Math.ceil(growDays / 3)) return 1;
    return 0;
  }

  window.MV.config = {
    TILE: TILE, VIEW_W: VIEW_W, VIEW_H: VIEW_H,
    SEASONS: SEASONS, SEASON_DAYS: SEASON_DAYS,
    DAY_START_MIN: DAY_START_MIN, DAY_END_MIN: DAY_END_MIN,
    MIN_PER_TICK: MIN_PER_TICK, TICK_MS: TICK_MS,
    CROPS: CROPS, CROP_ORDER: CROP_ORDER,
    TOOL_DEFS: TOOL_DEFS, TOOL_AREA: TOOL_AREA,
    CAN_CAPACITY: CAN_CAPACITY, AXE_HITS: AXE_HITS,
    UPGRADE_COST: UPGRADE_COST, UPGRADE_NAMES: UPGRADE_NAMES,
    NPCS: NPCS, SEASON_STYLE: SEASON_STYLE, WEATHER: WEATHER,
    rollWeather: rollWeather, fmtClock: fmtClock, cropStage: cropStage
  };
})();
