/* Meadowvale — npcs.js
 * NPC schedules (position by time of day), dialogue, gifting / hearts,
 * Clara's seed shop and Bram's tool-upgrade workshop.
 */
(function () {
  'use strict';
  var C = window.MV.config;

  // Where is an NPC right now? Returns { zone, x, y, label } or null (asleep).
  function npcWhere(npcId, minutes) {
    var def = C.NPCS[npcId];
    for (var i = 0; i < def.schedule.length; i++) {
      var s = def.schedule[i];
      if (minutes >= s.from && minutes < s.to) return s;
    }
    return null;
  }

  function hearts(S, npcId) { return (S.npcs[npcId] && S.npcs[npcId].hearts) || 0; }

  function seedPrice(S, cropId) {
    var p = C.CROPS[cropId].seed;
    if (hearts(S, 'clara') >= 3) p = Math.max(1, Math.round(p * 0.85));
    return p;
  }

  function upgradeCost(S, toolId) {
    var level = S.tools[toolId] || 0;
    if (level >= 3) return null;
    var c = C.UPGRADE_COST[level + 1];
    var gold = c.gold, wood = c.wood;
    if (hearts(S, 'bram') >= 3) gold = Math.round(gold * 0.8);
    return { level: level + 1, gold: gold, wood: wood };
  }

  function buyUpgrade(S, toolId) {
    var c = upgradeCost(S, toolId);
    if (!c) return { ok: false, msg: 'Already at Gold — the finest there is!' };
    if (S.player.gold < c.gold) return { ok: false, msg: 'Not enough gold (' + c.gold + ' G needed).' };
    if ((S.inventory.materials.wood || 0) < c.wood) {
      return { ok: false, msg: 'Not enough wood (' + c.wood + ' needed). Chop trees with the axe!' };
    }
    S.player.gold -= c.gold;
    S.inventory.materials.wood -= c.wood;
    S.tools[toolId] = c.level;
    return { ok: true, msg: C.TOOL_DEFS[toolId].name + ' upgraded to ' + C.UPGRADE_NAMES[c.level] + '!' };
  }

  function buySeed(S, cropId, n) {
    var price = seedPrice(S, cropId) * n;
    if (S.player.gold < price) return { ok: false, msg: 'Not enough gold.' };
    S.player.gold -= price;
    S.inventory.seeds[cropId] = (S.inventory.seeds[cropId] || 0) + n;
    // auto-fill an empty hotbar slot with the new seeds
    var slot = 'seed:' + cropId;
    if (S.hotbar.indexOf(slot) === -1) {
      for (var i = 4; i < 8; i++) {
        if (!S.hotbar[i]) { S.hotbar[i] = slot; break; }
      }
    }
    return { ok: true, msg: 'Bought ' + n + '× ' + C.CROPS[cropId].name + ' seeds.' };
  }

  function sellHarvest(S, cropId, n) {
    var have = S.inventory.harvest[cropId] || 0;
    if (have <= 0) return { ok: false, msg: 'Nothing to sell.' };
    n = Math.min(n, have);
    var price = C.CROPS[cropId].sell;
    if (S.time.day === 7) price = Math.round(price * 1.2); // Market Bonus Day
    S.inventory.harvest[cropId] -= n;
    S.player.gold += price * n;
    window.MV.farming.refreshHotbarCounts(S);
    return { ok: true, msg: 'Sold ' + n + '× ' + C.CROPS[cropId].name + ' for ' + (price * n) + ' G.' };
  }

  // Gift the held harvest item to an NPC. Returns a message.
  function gift(S, npcId) {
    var slot = S.hotbar[S.selectedSlot];
    if (!slot || slot.split(':')[0] !== 'harvest') {
      return 'Hold a harvested crop in your hand to give it as a gift.';
    }
    var cropId = slot.split(':')[1];
    if (S.npcs[npcId].giftedToday) return C.NPCS[npcId].name + ' already got a gift today.';
    if ((S.inventory.harvest[cropId] || 0) <= 0) return 'You have none left.';
    S.inventory.harvest[cropId]--;
    S.npcs[npcId].giftedToday = true;
    var liked = C.NPCS[npcId].likes.indexOf(cropId) !== -1;
    var bonus = '';
    if (liked) {
      S.npcs[npcId].hearts = Math.min(5, hearts(S, npcId) + 1);
      bonus = ' ' + C.NPCS[npcId].name + ' loves it! (+1 heart)';
      if (npcId === 'finn' && hearts(S, 'finn') >= 2) {
        // Finn sometimes shares free seeds
        var id = ['turnip', 'radish', 'carrot', 'snow_turnip'][S.time.season];
        S.inventory.seeds[id] = (S.inventory.seeds[id] || 0) + 2;
        bonus += ' Finn slips you 2× ' + C.CROPS[id].name + ' seeds.';
      }
    } else {
      bonus = ' ' + C.NPCS[npcId].name + ' accepts it politely.';
    }
    window.MV.farming.refreshHotbarCounts(S);
    return 'You gave a ' + C.CROPS[cropId].name + ' to ' + C.NPCS[npcId].name + '.' + bonus;
  }

  function weatherTip(S) {
    if (hearts(S, 'finn') < 2) return null;
    var f = S.time.forecast || [];
    if (!f.length) return null;
    var w = f[0];
    if (w === 'rainy') return 'Finn: "Rain tomorrow — the river says so. Your beds will water themselves."';
    if (w === 'snowy') return 'Finn: "Snow tomorrow. Bundle up, and mind the winter crops."';
    return 'Finn: "Clear skies tomorrow. Good drying weather."';
  }

  function dialogLines(npcId, S) {
    var def = C.NPCS[npcId];
    var lines = def.greet.slice();
    var h = hearts(S, npcId);
    if (h >= 3) lines.push('We are good friends now, ' + (npcId === 'clara' ? 'dear' : 'friend') + '.');
    if (npcId === 'clara' && h >= 3) lines.push('For you, seeds are 15% off — friends look after friends.');
    if (npcId === 'bram' && h >= 3) lines.push('Your upgrades are 20% off with me. A friend’s discount.');
    var tip = npcId === 'finn' ? weatherTip(S) : null;
    if (tip) lines.push(tip);
    return lines;
  }

  window.MV.npcs = {
    npcWhere: npcWhere, hearts: hearts, seedPrice: seedPrice,
    upgradeCost: upgradeCost, buyUpgrade: buyUpgrade, buySeed: buySeed,
    sellHarvest: sellHarvest, gift: gift, weatherTip: weatherTip,
    dialogLines: dialogLines
  };
})();
