/* Meadowvale — storage.js
 * Auto-save / load / reset via localStorage (key meadowvale_save_v1).
 * The save schema matches the blueprint's §8.
 */
(function () {
  'use strict';
  var KEY = 'meadowvale_save_v1';

  function defaultState() {
    return {
      version: 1,
      time: {
        year: 1, season: 0, day: 1, minutes: 360,
        weather: 'sunny',
        forecast: ['sunny', 'sunny', 'rainy']
      },
      player: {
        zone: 'farm', x: 9, y: 6, dir: 'down',
        gold: 150, stamina: 100, water: 20, selectedSlot: 1
      },
      tools: { hoe: 0, wateringCan: 0, scythe: 0, axe: 0 },
      inventory: {
        seeds: { turnip: 6, strawberry: 2 },
        harvest: {},
        materials: { wood: 5 }
      },
      hotbar: ['tool:axe', 'tool:wateringCan', 'tool:hoe', 'tool:scythe',
               'seed:turnip', 'seed:strawberry', null, null],
      farmPlots: {},
      shippingBin: {},
      felledTrees: {},
      treeHits: {},
      npcs: {
        clara: { hearts: 0, giftedToday: false },
        bram: { hearts: 0, giftedToday: false },
        finn: { hearts: 0, giftedToday: false }
      },
      settings: { bgmVolume: 0.4, sfxVolume: 0.7, muted: false },
      stats: { earned: 0, harvested: 0 }
    };
  }

  function save(S) {
    try {
      localStorage.setItem(KEY, JSON.stringify(S));
      return true;
    } catch (e) { return false; }
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return null;
      var S = JSON.parse(raw);
      if (!S || S.version !== 1) return null;
      // Fill any missing fields from the default (forward-compatible).
      var d = defaultState();
      Object.keys(d).forEach(function (k) { if (S[k] === undefined) S[k] = d[k]; });
      return S;
    } catch (e) { return null; }
  }

  function reset() {
    try { localStorage.removeItem(KEY); } catch (e) {}
    return defaultState();
  }

  window.MV.storage = { KEY: KEY, defaultState: defaultState, save: save, load: load, reset: reset };
})();
