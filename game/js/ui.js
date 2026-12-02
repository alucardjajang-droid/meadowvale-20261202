/* Meadowvale — ui.js
 * DOM HUD (season/day/clock/weather/gold, calendar strip, stamina bar,
 * hotbar) and modals: Backpack (3 tabs), Season Calendar, Seed Shop,
 * Tool Upgrades, NPC Dialog, Settings, Morning Ledger, toasts.
 * Opening any modal pauses the in-game clock (main.js checks MV.ui.modalOpen).
 */
(function () {
  'use strict';
  var C = window.MV.config;
  var modalOpen = false;
  var toastTimer = null;

  function S() { return window.MV.S; }
  function el(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  function cropIcon(id, stage) {
    return 'assets/crops/' + id + '_' + (stage === undefined ? 3 : stage) + '.png';
  }
  function toolIcon(id) { return 'assets/tools/' + C.TOOL_DEFS[id].icon + '.png'; }

  // ---- HUD construction ----------------------------------------------------
  function buildHud() {
    var hud = document.createElement('div');
    hud.id = 'hud';
    hud.innerHTML =
      '<div id="hud-top-right">' +
        '<div id="hud-date"><span id="hud-season"></span> <span id="hud-day"></span></div>' +
        '<div id="hud-clock"></div>' +
        '<div id="hud-weather"></div>' +
        '<div id="hud-gold"></div>' +
        '<div id="cal-strip" title="Season calendar (C)"></div>' +
      '</div>' +
      '<div id="hud-zone"></div>' +
      '<div id="hud-bottom">' +
        '<div id="stamina-wrap"><div id="stamina-fill"></div><span id="stamina-text"></span></div>' +
        '<div id="hotbar"></div>' +
        '<button id="btn-backpack" title="Backpack (B)">🎒</button>' +
      '</div>' +
      '<div id="toast"></div>' +
      '<div id="modal-root"></div>';
    document.body.appendChild(hud);
    el('cal-strip').addEventListener('click', function () { openCalendar(); });
    el('btn-backpack').addEventListener('click', function () { openBackpack(); });
    buildHotbar();
  }

  function buildHotbar() {
    var hb = el('hotbar');
    hb.innerHTML = '';
    for (var i = 0; i < 8; i++) {
      (function (i) {
        var d = document.createElement('div');
        d.className = 'hotbar-slot'; d.id = 'slot-' + i;
        d.innerHTML = '<span class="slot-key">' + (i + 1) + '</span><span class="slot-count"></span>';
        d.addEventListener('click', function () { S().player.selectedSlot = i; refresh(); });
        hb.appendChild(d);
      })(i);
    }
  }

  function slotIcon(slot) {
    if (!slot) return '';
    var p = slot.split(':');
    if (p[0] === 'tool') return toolIcon(p[1]);
    if (p[0] === 'seed') return cropIcon(p[1], 0);
    if (p[0] === 'harvest') return cropIcon(p[1], 3);
    return '';
  }
  function slotCount(slot) {
    if (!slot) return '';
    var p = slot.split(':');
    if (p[0] === 'tool' && p[1] === 'wateringCan') return S().player.water + '';
    if (p[0] === 'seed') return S().inventory.seeds[p[1]] || 0;
    if (p[0] === 'harvest') return S().inventory.harvest[p[1]] || 0;
    return '';
  }
  function slotLabel(slot) {
    if (!slot) return '';
    var p = slot.split(':');
    if (p[0] === 'tool') return C.TOOL_DEFS[p[1]].name;
    if (p[0] === 'seed') return C.CROPS[p[1]].name + ' Seeds';
    if (p[0] === 'harvest') return C.CROPS[p[1]].name;
    return '';
  }

  function refresh() {
    var s = S(); if (!s) return;
    el('hud-season').textContent = C.SEASONS[s.time.season] + ' · Year ' + s.time.year;
    el('hud-day').textContent = 'Day ' + s.time.day + '/14';
    el('hud-clock').textContent = C.fmtClock(s.time.minutes);
    var wIcon = s.time.weather === 'rainy' ? '🌧 Rainy' : s.time.weather === 'snowy' ? '❄ Snowy' : '☀ Sunny';
    el('hud-weather').textContent = wIcon;
    el('hud-gold').textContent = '🪙 ' + s.player.gold + ' G';
    el('hud-zone').textContent = window.MV.world.ZONES[s.player.zone].name;
    var st = s.player.stamina;
    el('stamina-fill').style.width = st + '%';
    el('stamina-fill').style.background = st > 50 ? '#7bc96a' : st > 25 ? '#e8b23a' : '#d95f4b';
    el('stamina-text').textContent = 'Stamina ' + Math.round(st) + '/100';
    // calendar strip (14 mini cells)
    var strip = el('cal-strip');
    var html = '';
    for (var d = 1; d <= 14; d++) {
      var cls = 'cal-cell' + (d === s.time.day ? ' today' : '') + (d === 7 ? ' market' : '') + (d === 14 ? ' finale' : '');
      html += '<span class="' + cls + '" title="Day ' + d + (d === 7 ? ' — Market Bonus' : d === 14 ? ' — Harvest Finale' : '') + '">' + d + '</span>';
    }
    strip.innerHTML = html;
    // hotbar
    for (var i = 0; i < 8; i++) {
      var slot = s.hotbar[i];
      var dEl = el('slot-' + i);
      dEl.classList.toggle('selected', i === s.player.selectedSlot);
      dEl.classList.toggle('empty', !slot);
      var img = dEl.querySelector('img');
      if (slot) {
        if (!img) { img = document.createElement('img'); img.className = 'slot-icon'; dEl.appendChild(img); }
        img.src = slotIcon(slot); img.alt = slotLabel(slot);
        img.style.display = '';
      } else if (img) { img.style.display = 'none'; }
      dEl.querySelector('.slot-count').textContent = slotCount(slot);
      dEl.title = slotLabel(slot) || 'Empty slot';
    }
  }

  // ---- toasts ---------------------------------------------------------------
  function toast(msg) {
    var t = el('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  // ---- modals ----------------------------------------------------------------
  function openModal(html) {
    modalOpen = true;
    el('modal-root').innerHTML = '<div class="modal-backdrop"><div class="modal">' + html + '</div></div>';
    var bd = el('modal-root').querySelector('.modal-backdrop');
    bd.addEventListener('click', function (e) { if (e.target === bd) closeModal(); });
  }
  function closeModal() {
    modalOpen = false;
    el('modal-root').innerHTML = '';
  }
  function isOpen() { return modalOpen; }

  function modalHead(title, sub) {
    return '<div class="modal-head"><div><h2>' + esc(title) + '</h2>' +
      (sub ? '<div class="modal-sub">' + esc(sub) + '</div>' : '') + '</div>' +
      '<button class="modal-close" onclick="window.MV.ui.closeModal()">✕</button></div>';
  }

  // ---- Backpack ---------------------------------------------------------------
  var bpTab = 'seeds';
  function openBackpack(tab) {
    if (tab) bpTab = tab;
    var s = S();
    var tabs = [['seeds', 'Seeds'], ['harvest', 'Harvest'], ['materials', 'Materials']];
    var html = modalHead('Backpack', 'Gold: ' + s.player.gold + ' G · Stamina ' + Math.round(s.player.stamina) + '/100');
    html += '<div class="tabs">' + tabs.map(function (t) {
      return '<button class="tab' + (bpTab === t[0] ? ' active' : '') + '" data-tab="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</div><div class="bp-grid">';
    if (bpTab === 'seeds') {
      var ids = Object.keys(s.inventory.seeds).filter(function (id) { return s.inventory.seeds[id] > 0; });
      if (!ids.length) html += '<p class="empty-note">No seeds. Visit Clara’s Seed Shop in the Village Square.</p>';
      ids.forEach(function (id) {
        var c = C.CROPS[id];
        html += itemCard('seed', id, c.name + ' Seeds', s.inventory.seeds[id],
          C.SEASONS[c.season] + ' crop · grows in ' + c.grow + ' days · seed ' + c.seed + ' G',
          '<button data-act="equip" data-id="' + id + '">Equip to Hotbar</button>');
      });
    } else if (bpTab === 'harvest') {
      var hids = Object.keys(s.inventory.harvest).filter(function (id) { return s.inventory.harvest[id] > 0; });
      if (!hids.length) html += '<p class="empty-note">No harvest yet. Grow crops, then harvest them when they sparkle.</p>';
      hids.forEach(function (id) {
        var c = C.CROPS[id];
        html += itemCard('harvest', id, c.name, s.inventory.harvest[id],
          'Sells for ' + c.sell + ' G · eat for +' + c.stamina + ' stamina' + (c.regrow ? ' · regrows every ' + c.regrow + 'd' : ''),
          '<button data-act="eat" data-id="' + id + '">Eat (+' + c.stamina + ')</button>' +
          '<button data-act="equip" data-id="' + id + '">Equip (Gift / Ship)</button>' +
          '<button data-act="ship" data-id="' + id + '">Ship All</button>');
      });
    } else {
      var mids = Object.keys(s.inventory.materials).filter(function (id) { return s.inventory.materials[id] > 0; });
      if (!mids.length) html += '<p class="empty-note">No materials. Chop trees with the axe to gather wood.</p>';
      mids.forEach(function (id) {
        html += itemCard('material', id, id === 'wood' ? 'Wood' : id, s.inventory.materials[id],
          'Used for tool upgrades at Bram’s Windmill.',
          '<button data-act="equip" data-id="' + id + '">Equip</button>');
      });
    }
    html += '</div>';
    openModal(html);
    el('modal-root').querySelectorAll('.tab').forEach(function (b) {
      b.addEventListener('click', function () { openBackpack(b.getAttribute('data-tab')); });
    });
    el('modal-root').querySelectorAll('[data-act]').forEach(function (b) {
      b.addEventListener('click', function () {
        backpackAction(b.getAttribute('data-act'), b.getAttribute('data-id'));
      });
    });
  }

  function itemCard(kind, id, name, count, desc, actions) {
    var icon = kind === 'material' ? 'assets/tools/axe.png'
      : kind === 'seed' ? cropIcon(id, 0) : cropIcon(id, 3);
    return '<div class="item-card"><img src="' + icon + '" alt="">' +
      '<div class="item-info"><div class="item-name">' + esc(name) + ' <span class="count">×' + count + '</span></div>' +
      '<div class="item-desc">' + esc(desc) + '</div>' +
      '<div class="item-actions">' + actions + '</div></div></div>';
  }

  function backpackAction(act, id) {
    var s = S();
    if (act === 'equip') {
      var slot = (bpTab === 'seeds' ? 'seed:' : bpTab === 'harvest' ? 'harvest:' : 'material:') + id;
      var i = s.hotbar.indexOf(slot);
      if (i === -1) {
        for (var k = 0; k < 8; k++) {
          if (!s.hotbar[k]) { s.hotbar[k] = slot; s.player.selectedSlot = k; break; }
        }
        if (i === -1 && s.hotbar.indexOf(slot) === -1) { toast('Hotbar is full.'); return; }
      } else { s.player.selectedSlot = i; }
      toast('Equipped to hotbar slot ' + (s.player.selectedSlot + 1) + '.');
      refresh(); openBackpack();
    } else if (act === 'eat') {
      var r = window.MV.farming.eatHarvest(s, id);
      toast(r.msg); window.MV.audio.sfx(r.sfx || 'eat'); refresh(); openBackpack();
    } else if (act === 'ship') {
      var n = s.inventory.harvest[id] || 0;
      if (n > 0) {
        s.inventory.harvest[id] = 0;
        s.shippingBin[id] = (s.shippingBin[id] || 0) + n;
        window.MV.farming.refreshHotbarCounts(s);
        toast('Shipped ' + n + '× ' + C.CROPS[id].name + '. Gold arrives tomorrow morning.');
        refresh(); openBackpack();
      }
    }
  }

  // ---- Calendar ----------------------------------------------------------------
  function openCalendar() {
    var s = S();
    var season = C.SEASONS[s.time.season];
    var html = modalHead(season + ' Calendar — Year ' + s.time.year,
      'Day ' + s.time.day + ' of 14 · ' + C.fmtClock(s.time.minutes) + ' · ' + (s.time.weather === 'rainy' ? 'Rainy' : s.time.weather === 'snowy' ? 'Snowy' : 'Sunny'));
    html += '<div class="cal-grid">';
    for (var d = 1; d <= 14; d++) {
      var cls = 'cal-day' + (d === s.time.day ? ' today' : '');
      var tag = '';
      if (d === 7) tag = '<div class="cal-tag">🎪 Market Bonus +20% sell</div>';
      if (d === 14) tag = '<div class="cal-tag">🌾 Season Harvest Finale</div>';
      html += '<div class="' + cls + '"><div class="cal-num">' + d + '</div>' + tag + '</div>';
    }
    html += '</div>';
    html += '<div class="cal-forecast"><b>3-day forecast:</b> ' +
      (s.time.forecast || []).map(function (w, i) {
        return 'Day ' + (s.time.day + i + 1) + ': ' + (w === 'rainy' ? '🌧 Rain' : w === 'snowy' ? '❄ Snow' : '☀ Sunny');
      }).join(' · ') + '</div>';
    var inSeason = C.CROP_ORDER.filter(function (id) { return C.CROPS[id].season === s.time.season; });
    html += '<div class="cal-crops"><b>In-season crops:</b><div class="cal-crop-list">' +
      inSeason.map(function (id) {
        var c = C.CROPS[id];
        return '<span class="cal-crop"><img src="' + cropIcon(id, 3) + '">' + c.name +
          ' · ' + c.grow + 'd · ' + c.seed + 'G → ' + c.sell + 'G' +
          (c.regrow ? ' · regrows ' + c.regrow + 'd' : '') + '</span>';
      }).join('') + '</div></div>';
    openModal(html);
  }

  // ---- Seed shop (Clara) ---------------------------------------------------------
  function openShop() {
    var s = S();
    var disc = window.MV.npcs.hearts(s, 'clara') >= 3;
    var html = modalHead('Clara’s Seed Shop',
      'Open 8:00 AM – 6:00 PM · Gold: ' + s.player.gold + ' G' + (disc ? ' · 15% friend discount!' : ''));
    html += '<div class="shop-list">';
    C.CROP_ORDER.filter(function (id) { return C.CROPS[id].season === s.time.season; }).forEach(function (id) {
      var c = C.CROPS[id];
      var price = window.MV.npcs.seedPrice(s, id);
      html += '<div class="shop-row"><img src="' + cropIcon(id, 3) + '">' +
        '<div class="shop-info"><b>' + c.name + '</b><span>' + c.grow + ' days to grow · sells for ' + c.sell + ' G' +
        (c.regrow ? ' · regrows every ' + c.regrow + ' days' : '') + '</span></div>' +
        '<div class="shop-buy"><span class="price">' + price + ' G</span>' +
        '<button data-buy="' + id + '" data-n="1">Buy 1</button>' +
        '<button data-buy="' + id + '" data-n="5">Buy 5</button></div></div>';
    });
    html += '</div><div class="shop-sell"><b>Sell your harvest here (instant gold):</b><div class="shop-list">';
    var hids = Object.keys(s.inventory.harvest).filter(function (id) { return s.inventory.harvest[id] > 0; });
    if (!hids.length) html += '<p class="empty-note">Nothing to sell right now.</p>';
    hids.forEach(function (id) {
      var c = C.CROPS[id];
      var price = c.sell * (s.time.day === 7 ? 1.2 : 1);
      html += '<div class="shop-row"><img src="' + cropIcon(id, 3) + '">' +
        '<div class="shop-info"><b>' + c.name + '</b><span>×' + s.inventory.harvest[id] + ' in bag</span></div>' +
        '<div class="shop-buy"><span class="price">' + Math.round(price) + ' G each</span>' +
        '<button data-sell="' + id + '">Sell All</button></div></div>';
    });
    html += '</div></div>';
    openModal(html);
    el('modal-root').querySelectorAll('[data-buy]').forEach(function (b) {
      b.addEventListener('click', function () {
        var r = window.MV.npcs.buySeed(s, b.getAttribute('data-buy'), parseInt(b.getAttribute('data-n'), 10));
        toast(r.msg); window.MV.audio.sfx(r.ok ? 'coin' : 'deny'); refresh(); openShop();
      });
    });
    el('modal-root').querySelectorAll('[data-sell]').forEach(function (b) {
      b.addEventListener('click', function () {
        var r = window.MV.npcs.sellHarvest(s, b.getAttribute('data-sell'), 999);
        toast(r.msg); window.MV.audio.sfx(r.ok ? 'coin' : 'deny'); refresh(); openShop();
      });
    });
  }

  // ---- Tool upgrades (Bram) --------------------------------------------------------
  function openUpgrade() {
    var s = S();
    var disc = window.MV.npcs.hearts(s, 'bram') >= 3;
    var html = modalHead('Bram’s Windmill Workshop',
      'Gold: ' + s.player.gold + ' G · Wood: ' + (s.inventory.materials.wood || 0) + (disc ? ' · 20% friend discount!' : ''));
    html += '<div class="shop-list">';
    Object.keys(C.TOOL_DEFS).forEach(function (toolId) {
      var level = s.tools[toolId] || 0;
      var c = window.MV.npcs.upgradeCost(s, toolId);
      var area = C.TOOL_AREA[toolId][level];
      html += '<div class="shop-row"><img src="' + toolIcon(toolId) + '">' +
        '<div class="shop-info"><b>' + C.TOOL_DEFS[toolId].name + ' — ' + (level === 0 ? 'Starter' : C.UPGRADE_NAMES[level]) + '</b>' +
        '<span>Area ' + area[0] + '×' + area[1] +
        (toolId === 'wateringCan' ? ' · holds ' + C.CAN_CAPACITY[level] + ' water' : '') +
        (toolId === 'axe' ? ' · ' + C.AXE_HITS[level] + ' swings per tree' : '') + '</span></div>' +
        '<div class="shop-buy">' + (c
          ? '<span class="price">' + c.gold + ' G + ' + c.wood + ' Wood</span><button data-up="' + toolId + '">Upgrade to ' + C.UPGRADE_NAMES[c.level] + '</button>'
          : '<span class="price">Max level</span>') + '</div></div>';
    });
    html += '</div>';
    openModal(html);
    el('modal-root').querySelectorAll('[data-up]').forEach(function (b) {
      b.addEventListener('click', function () {
        var r = window.MV.npcs.buyUpgrade(s, b.getAttribute('data-up'));
        toast(r.msg); window.MV.audio.sfx(r.ok ? 'coin' : 'deny'); refresh(); openUpgrade();
      });
    });
  }

  // ---- NPC dialog --------------------------------------------------------------------
  var dlgLines = [], dlgIdx = 0, dlgNpc = null;
  function openDialog(npcId) {
    dlgNpc = npcId;
    dlgLines = window.MV.npcs.dialogLines(npcId, S());
    dlgIdx = 0;
    renderDialog();
  }
  function renderDialog() {
    var s = S();
    var def = C.NPCS[dlgNpc];
    var line = dlgLines[dlgIdx % dlgLines.length];
    var h = window.MV.npcs.hearts(s, dlgNpc);
    var heartsStr = '';
    for (var i = 0; i < 5; i++) heartsStr += i < h ? '❤' : '🤍';
    var html = modalHead(def.name + ' — ' + def.role, heartsStr + ' · Friendship ' + h + '/5');
    html += '<div class="dlg-body"><img class="dlg-portrait" src="assets/characters/' + dlgNpc + '.png">' +
      '<p class="dlg-line">“' + esc(line) + '”</p></div>';
    html += '<div class="dlg-actions">' +
      '<button data-dlg="talk">Talk</button>' +
      '<button data-dlg="gift">Give Gift</button>' +
      (dlgNpc === 'clara' ? '<button data-dlg="shop">Seed Shop</button>' : '') +
      (dlgNpc === 'bram' ? '<button data-dlg="upgrade">Upgrade Tools</button>' : '') +
      '<button data-dlg="leave">Leave</button></div>';
    openModal(html);
    el('modal-root').querySelectorAll('[data-dlg]').forEach(function (b) {
      b.addEventListener('click', function () {
        var a = b.getAttribute('data-dlg');
        if (a === 'talk') { dlgIdx++; window.MV.audio.sfx('dialog'); renderDialog(); }
        else if (a === 'gift') { toast(window.MV.npcs.gift(s, dlgNpc)); refresh(); renderDialog(); }
        else if (a === 'shop') openShop();
        else if (a === 'upgrade') openUpgrade();
        else closeModal();
      });
    });
  }

  // ---- Settings ------------------------------------------------------------------------
  function openSettings() {
    var s = S().settings;
    var html = modalHead('Settings', 'Meadowvale — a cozy farming game');
    html += '<div class="settings-body">' +
      '<label>BGM volume <input type="range" id="set-bgm" min="0" max="1" step="0.05" value="' + s.bgmVolume + '"></label>' +
      '<label>SFX volume <input type="range" id="set-sfx" min="0" max="1" step="0.05" value="' + s.sfxVolume + '"></label>' +
      '<label><input type="checkbox" id="set-mute" ' + (s.muted ? 'checked' : '') + '> Mute all audio</label>' +
      '<div class="settings-row"><button id="set-save">Save Game</button>' +
      '<button id="set-reset">Reset Save</button>' +
      '<button id="set-close">Close</button></div>' +
      '<p class="empty-note">Progress auto-saves. Save file: meadowvale_save_v1 (localStorage).</p></div>';
    openModal(html);
    function applyVol() {
      s.bgmVolume = parseFloat(el('set-bgm').value);
      s.sfxVolume = parseFloat(el('set-sfx').value);
      s.muted = el('set-mute').checked;
      window.MV.audio.setVolumes(s.bgmVolume, s.sfxVolume, s.muted);
      window.MV.storage.save(S());
    }
    el('set-bgm').addEventListener('input', applyVol);
    el('set-sfx').addEventListener('input', applyVol);
    el('set-mute').addEventListener('change', applyVol);
    el('set-save').addEventListener('click', function () { window.MV.storage.save(S()); toast('Game saved.'); });
    el('set-reset').addEventListener('click', function () {
      if (confirm('Reset everything and start a new game?')) { window.MV.main.newGame(); closeModal(); }
    });
    el('set-close').addEventListener('click', closeModal);
  }

  // ---- Morning ledger ----------------------------------------------------------------------
  function openLedger(earnings, lines) {
    var html = modalHead('Morning Earnings', 'The shipping bin paid out overnight');
    html += '<div class="ledger-body">';
    if (!lines.length) html += '<p class="empty-note">Nothing was shipped yesterday.</p>';
    lines.forEach(function (l) { html += '<div class="ledger-row"><span>' + esc(l.name) + ' ×' + l.n + '</span><span>' + l.gold + ' G</span></div>'; });
    html += '<div class="ledger-total"><span>Total</span><span>' + earnings + ' G</span></div></div>';
    html += '<div class="dlg-actions"><button id="ledger-ok">Start the Day</button></div>';
    openModal(html);
    el('ledger-ok').addEventListener('click', closeModal);
    window.MV.audio.sfx('morning');
  }

  // ---- Sleep confirm -------------------------------------------------------------------------
  function openSleep() {
    var html = modalHead('Sleep Until Tomorrow?', 'Your crops will grow overnight if their beds are watered.');
    html += '<div class="dlg-actions"><button id="sleep-yes">Sleep</button><button id="sleep-no">Not Yet</button></div>';
    openModal(html);
    el('sleep-yes').addEventListener('click', function () { closeModal(); window.MV.main.sleep(); });
    el('sleep-no').addEventListener('click', closeModal);
  }

  window.MV.ui = {
    buildHud: buildHud, refresh: refresh, toast: toast,
    openModal: openModal, closeModal: closeModal, isOpen: isOpen,
    openBackpack: openBackpack, openCalendar: openCalendar,
    openShop: openShop, openUpgrade: openUpgrade, openDialog: openDialog,
    openSettings: openSettings, openLedger: openLedger, openSleep: openSleep
  };
})();
