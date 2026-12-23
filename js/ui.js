'use strict';

/* =========================================================================
   10. UI RENDERING (VITALS, ARMOR, SPLIT-PANE CRAFTING, CHEST, MINIMAP)
   ========================================================================= */
function escapeHtml(val) {
  return String(val === undefined || val === null ? '' : val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function setHudText(elOrId, text) {
  const el = typeof elOrId === 'string' ? document.getElementById(elOrId) : elOrId;
  if (!el) return null;
  const str = String(text);
  if (el.textContent !== str) el.textContent = str;
  return el;
}

function renderVitals() {
  computePlayerArmor();
  syncLevelStats();
  const vRow = document.getElementById('vitals-row');
  const aRow = document.getElementById('armor-row');
  const bRow = document.getElementById('breath-row');
  vRow.style.visibility = state.mode === 'creative' ? 'hidden' : 'visible';
  aRow.style.display = (state.mode === 'survival' && player.armor > 0) ? 'flex' : 'none';
  if (aRow.style.display === 'flex') {
    aRow.innerHTML = '';
    for (let i = 0; i < 10; i++) {
      const full = player.armor >= (i + 1) * 2;
      const col = full ? '#38bdf8' : '#334155';
      aRow.innerHTML += `<svg class="armor-icon" viewBox="0 0 24 24"><path fill="${col}" stroke="#0f172a" stroke-width="1.6" d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3z"/></svg>`;
    }
  }
  if (bRow) {
    const showBreath = state.mode === 'survival' && (player.headInWater || player.oxygen < 99.5);
    bRow.style.display = showBreath ? 'flex' : 'none';
    if (showBreath) {
      bRow.innerHTML = '';
      const bubbles = Math.ceil(player.oxygen / 10);
      for (let i = 0; i < 10; i++) {
        const filled = i < bubbles;
        bRow.innerHTML += `<svg class="breath-icon" viewBox="0 0 20 20"><circle cx="10" cy="10" r="7" fill="${filled ? '#38bdf8' : 'rgba(51,65,85,0.4)'}" stroke="${filled ? '#e0f2fe' : '#334155'}" stroke-width="1.8"/>${filled ? '<circle cx="7.5" cy="7.5" r="2" fill="#ffffff"/>' : ''}</svg>`;
      }
    }
  }
  const hBar = document.getElementById('hearts-bar'), fBar = document.getElementById('food-bar');
  hBar.innerHTML = ''; fBar.innerHTML = '';
  const totalHearts = Math.ceil(player.maxHp / 2);
  for (let i = 0; i < totalHearts; i++) {
    const full = player.hp >= (i + 1) * 2, half = !full && player.hp === i * 2 + 1;
    const col = full ? '#ef4444' : (half ? '#f87171' : '#334155');
    const sheen = full ? '<ellipse cx="7.8" cy="7.2" rx="2.1" ry="1.3" fill="rgba(255,255,255,0.45)"/>' : '';
    hBar.innerHTML += `<svg class="heart-icon" viewBox="0 0 24 24"><path fill="${col}" stroke="#090d16" stroke-width="1.8" d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>${sheen}</svg>`;
  }
  for (let i = 0; i < 10; i++) {
    const full = player.food >= (i + 1) * 2;
    const col = full ? '#f59e0b' : '#334155';
    const sheen = full ? '<circle cx="11.5" cy="7.5" r="2" fill="rgba(255,255,255,0.4)"/>' : '';
    fBar.innerHTML += `<svg class="food-icon" viewBox="0 0 24 24"><circle cx="14" cy="10" r="7" fill="${col}" stroke="#090d16" stroke-width="1.8"/>${sheen}<path d="M9 15L4 20" stroke="#e2e8f0" stroke-width="3" stroke-linecap="round"/></svg>`;
  }
  document.getElementById('xp-bar-fill').style.width = `${state.xp % 100}%`;
  const lvlEl = document.getElementById('xp-level-badge');
  if (lvlEl) lvlEl.textContent = `LVL ${state.level}`;
}

function updateHandVisual() {
  const slot = state.inventory[state.selectedSlot];
  if (!slot) {
    handArmMesh.visible = true; heldBlockMesh.visible = false; heldItemMesh.visible = false;
    if (typeof held3DToolRoot !== 'undefined') held3DToolRoot.visible = false;
    return;
  }
  const def = ITEM_DEF[slot.id];
  if (def && !def.isItem && slot.id !== BLOCK.TORCH && !def.cross && slot.id !== BLOCK.DOOR_CLOSED) {
    handArmMesh.visible = false; heldItemMesh.visible = false; heldBlockMesh.visible = true;
    if (typeof held3DToolRoot !== 'undefined') held3DToolRoot.visible = false;
    setBoxAtlasUVs(heldBlockGeo, slot.id);
    heldBlockMat.opacity = slot.id === BLOCK.GLASS ? 0.62 : 1.0;
  } else {
    const model3D = (typeof get3DHeldToolModel === 'function') ? get3DHeldToolModel(slot.id) : null;
    if (model3D && typeof held3DToolRoot !== 'undefined') {
      handArmMesh.visible = false; heldBlockMesh.visible = false; heldItemMesh.visible = false;
      while (held3DToolRoot.children.length > 0) held3DToolRoot.remove(held3DToolRoot.children[0]);
      held3DToolRoot.add(model3D);
      held3DToolRoot.visible = true;
    } else {
      handArmMesh.visible = false; heldBlockMesh.visible = false;
      if (typeof held3DToolRoot !== 'undefined') held3DToolRoot.visible = false;
      heldItemMesh.visible = true;
      if (!heldItemTexCache[slot.id]) {
        const tex = new THREE.CanvasTexture(getItemIconCanvas(slot.id, colCanvas));
        tex.encoding = THREE.sRGBEncoding; heldItemTexCache[slot.id] = tex;
      }
      heldItemMat.map = heldItemTexCache[slot.id]; heldItemMat.needsUpdate = true;
    }
  }
}

function renderHotbar() {
  const hb = document.getElementById('hotbar'); hb.innerHTML = '';
  for (let i = 0; i < 9; i++) {
    const div = document.createElement('div');
    div.className = 'slot' + (i === state.selectedSlot ? ' selected' : '');
    const num = document.createElement('span'); num.className = 'slot-num'; num.textContent = i + 1;
    div.appendChild(num);
    const item = state.inventory[i];
    if (item) {
      const imgCanvas = document.createElement('canvas'); imgCanvas.width = 48; imgCanvas.height = 48;
      imgCanvas.getContext('2d').drawImage(getItemIconCanvas(item.id, colCanvas), 0, 0);
      div.appendChild(imgCanvas);
      if (item.count > 1 && state.mode === 'survival') {
        const cnt = document.createElement('span'); cnt.className = 'slot-count'; cnt.textContent = item.count;
        div.appendChild(cnt);
      }
    }
    div.addEventListener('click', () => { state.selectedSlot = i; renderHotbar(); });
    hb.appendChild(div);
  }
  const sel = state.inventory[state.selectedSlot];
  document.getElementById('selected-label').textContent = sel && ITEM_DEF[sel.id] ? ITEM_DEF[sel.id].name : 'Empty Hand';
  updateHandVisual();
}

function craftMultiple(recipe, times) {
  let crafted = 0, batches = 0, fullBlocked = false;
  for (let t = 0; t < times; t++) {
    const can = state.mode === 'creative' || recipe.req.every(([id, q]) => countItem(id) >= q);
    if (!can) break;
    if (typeof canFitItem === 'function' && !canFitItem(recipe.out, recipe.count)) { fullBlocked = true; break; }
    if (state.mode === 'survival') recipe.req.forEach(([id, q]) => consumeItem(id, q));
    addItemToInventory(recipe.out, recipe.count, true);
    crafted += recipe.count;
    batches++;
  }
  if (crafted > 0) {
    state.stats.crafted = (state.stats.crafted || 0) + batches;
    grantXP(batches * 6); sfx.craft(); triggerHaptic(14);
    if (state.stats.crafted >= 5) unlockAchievement('master_craft');
    spawnLootChip(`+${crafted} ${ITEM_DEF[recipe.out].name}`);
    renderVitals(); renderInventoryModal();
  } else if (fullBlocked) {
    showToast('Backpack full! Free a slot before crafting');
  } else {
    showToast('Missing ingredients!');
  }
}

function renderCraftDetail(recipe) {
  const box = document.getElementById('craft-detail');
  if (!recipe) { box.innerHTML = '<div style="color:#94a3b8;font-size:12px;">Select a recipe</div>'; return; }
  const can1 = state.mode === 'creative' || recipe.req.every(([id, q]) => countItem(id) >= q);
  const reqHtml = recipe.req.map(([id, q]) => {
    const have = countItem(id);
    const ok = state.mode === 'creative' || have >= q;
    return `<div class="ing-row"><span>${ITEM_DEF[id].name}</span><span class="${ok ? 'ing-ok' : 'ing-miss'}">${have} / ${q}</span></div>`;
  }).join('');
  box.innerHTML = `
      <div>
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
          <div id="detail-icon-slot"></div>
          <div>
            <div style="font-size:15px;font-weight:800;">${ITEM_DEF[recipe.out].name} ×${recipe.count}</div>
            <div style="font-size:11px;color:#94a3b8;">${ITEM_DEF[recipe.out].armorVal ? 'Auto-equips in backpack' : 'Adds to backpack'}</div>
          </div>
        </div>
        ${reqHtml}
      </div>
      <div style="display:flex;gap:8px;margin-top:10px;">
        <button class="btn-primary" style="margin-top:0;padding:9px;" id="btn-craft-1" ${can1 ? '' : 'disabled'}>Craft ×1</button>
        <button class="btn-secondary" style="padding:9px;" id="btn-craft-5" ${can1 ? '' : 'disabled'}>Craft ×5</button>
      </div>`;
  const ic = document.createElement('canvas'); ic.width = 48; ic.height = 48; ic.style.width = '40px'; ic.style.height = '40px';
  ic.getContext('2d').drawImage(getItemIconCanvas(recipe.out, colCanvas), 0, 0);
  document.getElementById('detail-icon-slot').appendChild(ic);
  document.getElementById('btn-craft-1').addEventListener('click', () => craftMultiple(recipe, 1));
  document.getElementById('btn-craft-5').addEventListener('click', () => craftMultiple(recipe, 5));
}

function transferStackToArray(arr, maxSlots, item, startIdx = 0) {
  if (!item || item.count <= 0) return true;
  const def = ITEM_DEF[item.id];
  const stackable = !(def && (def.toolType || def.armorVal));
  if (stackable) {
    for (let j = startIdx; j < maxSlots; j++) {
      if (arr[j] && arr[j].id === item.id && arr[j].count < 64) {
        const add = Math.min(64 - arr[j].count, item.count);
        arr[j].count += add;
        item.count -= add;
        if (item.count <= 0) return true;
      }
    }
  }
  for (let j = startIdx; j < maxSlots; j++) {
    if (!arr[j]) {
      const put = stackable ? Math.min(64, item.count) : 1;
      arr[j] = { id: item.id, count: put };
      item.count -= put;
      if (item.count <= 0) return true;
    }
  }
  return item.count <= 0;
}

function renderInventoryModal() {
  computePlayerArmor();
  const grid = document.getElementById('inv-grid'); grid.innerHTML = '';
  for (let i = 0; i < 36; i++) {
    const cell = document.createElement('div');
    cell.className = 'inv-slot' + (i < 9 ? ' hotbar-inv-slot' : '') + (state.pickedInvSlot === i ? ' picked' : '');
    if (i < 9) {
      const sNum = document.createElement('span'); sNum.className = 'slot-num'; sNum.textContent = i + 1;
      cell.appendChild(sNum);
    }
    const item = state.inventory[i];
    if (item) {
      const c = document.createElement('canvas'); c.width = 48; c.height = 48;
      c.getContext('2d').drawImage(getItemIconCanvas(item.id, colCanvas), 0, 0);
      cell.appendChild(c); cell.title = (ITEM_DEF[item.id] ? ITEM_DEF[item.id].name : '') + ' (Shift-Click: Quick Move · Right-Click: Split)';
      if (item.count > 1) { const cnt = document.createElement('span'); cnt.className = 'slot-count'; cnt.textContent = item.count; cell.appendChild(cnt); }
    }
    cell.addEventListener('click', (ev) => {
      if (ev.shiftKey && state.inventory[i]) {
        const moving = state.inventory[i];
        const inHotbar = i < 9;
        transferStackToArray(state.inventory, inHotbar ? 36 : 9, moving, inHotbar ? 9 : 0);
        if (moving.count <= 0) state.inventory[i] = null;
        state.pickedInvSlot = -1;
        renderInventoryModal(); renderHotbar();
        return;
      }
      if (state.pickedInvSlot === -1) { if (state.inventory[i]) state.pickedInvSlot = i; }
      else {
        const srcIdx = state.pickedInvSlot;
        const src = state.inventory[srcIdx], dst = state.inventory[i];
        const sDef = src && ITEM_DEF[src.id];
        const stackable = sDef && !(sDef.toolType || sDef.armorVal);
        if (srcIdx !== i && src && dst && src.id === dst.id && stackable && dst.count < 64) {
          const add = Math.min(64 - dst.count, src.count);
          dst.count += add; src.count -= add;
          if (src.count <= 0) state.inventory[srcIdx] = null;
        } else {
          state.inventory[srcIdx] = dst;
          state.inventory[i] = src;
        }
        state.pickedInvSlot = -1;
      }
      renderInventoryModal(); renderHotbar();
    });
    cell.addEventListener('contextmenu', (ev) => {
      ev.preventDefault();
      const cur = state.inventory[i];
      if (!cur || cur.count <= 1) return;
      const emptyIdx = state.inventory.findIndex(x => !x);
      if (emptyIdx === -1) { showToast('Backpack full!'); return; }
      const half = Math.floor(cur.count / 2);
      cur.count -= half;
      state.inventory[emptyIdx] = { id: cur.id, count: half };
      state.pickedInvSlot = -1;
      renderInventoryModal(); renderHotbar();
    });
    grid.appendChild(cell);
  }

  const q = (document.getElementById('craft-search').value || '').toLowerCase();
  const filtered = CRAFT_RECIPES.filter(r =>
    (state.craftCat === 'all' || r.cat === state.craftCat) &&
    ITEM_DEF[r.out].name.toLowerCase().includes(q)
  );
  if (state.selectedRecipeIdx >= filtered.length) state.selectedRecipeIdx = 0;

  const cEl = document.getElementById('craft-list'); cEl.innerHTML = '';
  filtered.forEach((r, idx) => {
    const canCraft = state.mode === 'creative' || r.req.every(([id, q]) => countItem(id) >= q);
    const card = document.createElement('div');
    card.className = 'recipe-card' + (canCraft ? '' : ' disabled') + (idx === state.selectedRecipeIdx ? ' selected-rec' : '');
    const c = document.createElement('canvas'); c.width = 48; c.height = 48;
    c.getContext('2d').drawImage(getItemIconCanvas(r.out, colCanvas), 0, 0);
    card.appendChild(c);
    const info = document.createElement('div'); info.className = 'recipe-info';
    const reqTxt = r.req.map(([id, q]) => `${q}× ${ITEM_DEF[id].name}`).join(', ');
    info.innerHTML = `<div class="recipe-name">${ITEM_DEF[r.out].name} ×${r.count}</div><div class="recipe-req">${reqTxt}</div>`;
    card.appendChild(info);
    card.addEventListener('click', () => {
      state.selectedRecipeIdx = idx;
      renderInventoryModal();
    });
    cEl.appendChild(card);
  });
  renderCraftDetail(filtered[state.selectedRecipeIdx] || null);

  const sEl = document.getElementById('smelt-list'); sEl.innerHTML = '';
  SMELT_RECIPES.forEach(r => {
    const canCraft = state.mode === 'creative' || r.req.every(([id, q]) => countItem(id) >= q);
    const card = document.createElement('div'); card.className = 'recipe-card' + (canCraft ? '' : ' disabled');
    const c = document.createElement('canvas'); c.width = 48; c.height = 48;
    c.getContext('2d').drawImage(getItemIconCanvas(r.out, colCanvas), 0, 0); card.appendChild(c);
    const info = document.createElement('div'); info.className = 'recipe-info';
    info.innerHTML = `<div class="recipe-name">${ITEM_DEF[r.out].name} ×${r.count}</div><div class="recipe-req">${r.req.map(([id, q]) => `${q}× ${ITEM_DEF[id].name}`).join(', ')}</div>`;
    card.appendChild(info);
    card.addEventListener('click', () => craftMultiple(r, 1));
    sEl.appendChild(card);
  });

  const cGrid = document.getElementById('creative-grid'); cGrid.innerHTML = '';
  Object.keys(ITEM_DEF).map(Number).forEach(id => {
    if (id === BLOCK.WATER || id === BLOCK.BEDROCK || id === BLOCK.LAVA || id === BLOCK.TALL_GRASS || id === BLOCK.DOOR_OPEN || id === BLOCK.REDSTONE_LAMP_ON || id === BLOCK.PISTON_HEAD) return;
    const cell = document.createElement('div'); cell.className = 'inv-slot'; cell.title = ITEM_DEF[id].name;
    const c = document.createElement('canvas'); c.width = 48; c.height = 48;
    c.getContext('2d').drawImage(getItemIconCanvas(id, colCanvas), 0, 0); cell.appendChild(c);
    cell.addEventListener('click', () => {
      addItemToInventory(id, (ITEM_DEF[id].toolType || ITEM_DEF[id].armorVal) ? 1 : 64);
      sfx.craft(); renderInventoryModal();
    });
    cGrid.appendChild(cell);
  });

  renderEnchantsAndAchievements();
  if (typeof renderMysteryJournal === 'function') renderMysteryJournal();
}

function renderMysteryJournal() {
  const mList = document.getElementById('mystery-list');
  if (!mList || typeof MYSTERY_CHRONICLES === 'undefined') return;
  mList.innerHTML = '';
  const foundCount = Object.keys(state.discoveries || {}).length;
  const hdr = document.getElementById('mystery-progress-lbl');
  if (hdr) {
    const stTxt = state.gameStyle === 'story' ? `Story ${Math.min(state.storyStep, STORY_MISSIONS.length)}/${STORY_MISSIONS.length} · ` : 'Free Mode · ';
    hdr.textContent = `${stTxt}${foundCount}/${MYSTERY_CHRONICLES.length} Chronicles`;
  }
  if (typeof STORY_MISSIONS !== 'undefined') {
    STORY_MISSIONS.forEach((ms, idx) => {
      const done = idx < state.storyStep;
      const active = state.gameStyle === 'story' && idx === state.storyStep;
      const row = document.createElement('div');
      row.className = 'achieve-card' + (done ? ' done' : '');
      if (active) row.style.borderColor = '#facc15';
      row.innerHTML = `
        <span style="font-size:18px;">${done ? '✅' : (active ? '🎯' : '🔒')}</span>
        <div style="flex:1;min-width:0;">
          <div style="font-size:12px;font-weight:800;color:${done ? '#4ade80' : (active ? '#fde047' : '#94a3b8')};">Mission ${ms.step}: ${ms.title}</div>
          <div style="font-size:10.5px;color:#cbd5e1;">${ms.instruction}</div>
        </div>
        <span style="font-family:'JetBrains Mono',monospace;font-size:9.5px;font-weight:800;color:${done ? '#4ade80' : (active ? '#facc15' : '#64748b')};">${done ? 'DONE' : (active ? 'ACTIVE' : '+' + ms.xp + ' XP')}</span>
      `;
      mList.appendChild(row);
    });
  }
  MYSTERY_CHRONICLES.forEach(ch => {
    const done = !!(state.discoveries && state.discoveries[ch.id]);
    const row = document.createElement('div');
    row.className = 'achieve-card' + (done ? ' done' : '');
    row.style.cursor = done ? 'pointer' : 'default';
    row.innerHTML = `
      <span style="font-size:20px;filter:${done ? 'none' : 'grayscale(1) opacity(0.55)'};">${ch.icon}</span>
      <div style="flex:1;min-width:0;">
        <div style="font-size:12px;font-weight:800;color:${done ? '#7dd3fc' : '#cbd5e1'};">${done ? ch.title : '??? Undiscovered Mystery'}</div>
        <div style="font-size:10.5px;color:#9ca3af;">${done ? ch.line : ch.clue}</div>
      </div>
      <span style="font-family:'JetBrains Mono',monospace;font-size:10px;font-weight:800;color:${done ? '#4ade80' : '#f59e0b'};">${done ? '▶ REPLAY' : '+' + ch.xp + ' XP'}</span>
    `;
    if (done) {
      row.addEventListener('click', () => {
        closeModals();
        discoverMystery(ch.id, true);
      });
    }
    mList.appendChild(row);
  });
}

function renderEnchantsAndAchievements() {
  const eList = document.getElementById('enchant-list');
  if (eList) {
    eList.innerHTML = '';
    const curEm = state.mode === 'creative' ? 999 : countItem(BLOCK.EMERALD);
    ENCHANT_DEFS.forEach(en => {
      const lv = state.enchants[en.id] || 0;
      const maxed = lv >= en.maxLv;
      const lvCost = en.baseLvCost + lv;
      const emCost = en.baseEmCost + lv * 2;
      const canBuy = !maxed && (state.mode === 'creative' || (state.level >= lvCost && curEm >= emCost));
      const btnLabel = maxed ? 'MAXED' : ('LVL ' + lvCost + ' · ' + emCost + '💎');
      const card = document.createElement('div');
      card.className = 'enchant-card' + (maxed ? ' maxed' : '');
      card.innerHTML = `
        <div style="display:flex;align-items:center;gap:9px;">
          <span style="font-size:20px;">${en.icon}</span>
          <div>
            <div style="font-size:12.5px;font-weight:800;color:#fef3c7;">${en.name} <span style="color:#fbbf24;">Tier ${lv}/${en.maxLv}</span></div>
            <div style="font-size:11px;color:#9ca3af;">${en.desc}</div>
          </div>
        </div>
        <button class="tab-btn ${canBuy ? 'active' : ''}" ${canBuy ? '' : 'disabled'}>${btnLabel}</button>
      `;
      const btn = card.querySelector('button');
      if (btn && !maxed) {
        btn.addEventListener('click', () => {
          if (state.mode === 'survival') {
            if (state.level < lvCost || countItem(BLOCK.EMERALD) < emCost) { showToast('Need more XP Levels or Emeralds!'); return; }
            state.xp = Math.max(0, state.xp - lvCost * 100);
            consumeItem(BLOCK.EMERALD, emCost);
            syncLevelStats();
          }
          state.enchants[en.id] = lv + 1;
          sfx.levelUp(); triggerHaptic([16, 20, 22]);
          showToast(`Upgraded ${en.name} to Tier ${lv + 1}!`);
          renderVitals(); renderEnchantsAndAchievements();
        });
      }
      eList.appendChild(card);
    });
  }

  const aList = document.getElementById('achieve-list');
  if (aList) {
    aList.innerHTML = '';
    const unlockedCount = Object.keys(state.achievements).length;
    const hdr = document.getElementById('achieve-progress-lbl');
    if (hdr) hdr.textContent = `${unlockedCount} / ${ACHIEVEMENT_DEFS.length} Unlocked`;
    ACHIEVEMENT_DEFS.forEach(a => {
      const done = !!state.achievements[a.id];
      const row = document.createElement('div');
      row.className = 'achieve-card' + (done ? ' done' : '');
      row.innerHTML = `
        <span style="font-size:20px;filter:${done ? 'none' : 'grayscale(1) opacity(0.5)'};">${a.icon}</span>
        <div style="flex:1;min-width:0;">
          <div style="font-size:12px;font-weight:800;color:${done ? '#fde68a' : '#9ca3af'};">${a.title}</div>
          <div style="font-size:10.5px;color:#9ca3af;">${a.desc}</div>
        </div>
        <span style="font-family:'JetBrains Mono',monospace;font-size:10px;font-weight:800;color:${done ? '#4ade80' : '#6b7280'};">${done ? '✓ DONE' : '+' + a.xp + ' XP'}</span>
      `;
      aList.appendChild(row);
    });
  }
}

function renderWorldManagerList() {
  const wrap = document.getElementById('worlds-list');
  if (!wrap || typeof listSavedWorlds !== 'function') return;
  const worlds = listSavedWorlds();
  wrap.innerHTML = '';
  if (worlds.length === 0) {
    wrap.innerHTML = '<div style="font-size:12px;color:#9ca3af;padding:8px;">No saved worlds yet. Click Save World to store your current realm!</div>';
    return;
  }
  worlds.forEach(w => {
    const isCur = w.id === state.worldId && state.started;
    const row = document.createElement('div');
    row.className = 'world-slot-row' + (isCur ? ' active' : '');
    const dtStr = w.updatedAt ? new Date(w.updatedAt).toLocaleDateString() : '';
    const maxMs = (typeof STORY_MISSIONS !== 'undefined') ? STORY_MISSIONS.length : 12;
    const safeName = escapeHtml(w.name || 'Royal Realm');
    const safeSeed = escapeHtml(Number.isFinite(Number(w.seed)) ? Math.trunc(Number(w.seed)) : 4096);
    const safeMode = escapeHtml(w.mode === 'creative' ? 'creative' : 'survival');
    const safeDay = escapeHtml(Number.isFinite(Number(w.dayCount)) ? Math.max(1, Math.trunc(Number(w.dayCount))) : 1);
    const safeLevel = escapeHtml(Number.isFinite(Number(w.level)) ? Math.max(0, Math.trunc(Number(w.level))) : 0);
    const safeStep = Number.isFinite(Number(w.storyStep)) ? Math.max(0, Math.min(maxMs, Math.trunc(Number(w.storyStep)))) : 0;
    const styleTag = escapeHtml(w.gameStyle === 'free' ? 'Free' : `Story ${safeStep}/${maxMs}`);
    const safeDt = escapeHtml(dtStr);
    row.innerHTML = `
      <div style="min-width:0;flex:1;">
        <div style="font-size:12.5px;font-weight:800;color:#fff;">${safeName} ${isCur ? '<span style="color:#4ade80;font-size:10px;">(Active)</span>' : ''}</div>
        <div style="font-size:10.5px;color:#9ca3af;font-family:'JetBrains Mono',monospace;">Seed ${safeSeed} · ${styleTag} · ${safeMode} · Day ${safeDay} · LVL ${safeLevel} ${safeDt ? '· ' + safeDt : ''}</div>
      </div>
      <div style="display:flex;gap:5px;flex-shrink:0;">
        <button class="tab-btn active" data-act="load">Load</button>
        <button class="tab-btn" data-act="export" title="Export JSON">⬇</button>
        <button class="tab-btn" data-act="del" title="Delete World" style="color:#fca5a5;">✕</button>
      </div>
    `;
    row.querySelector('[data-act="load"]').addEventListener('click', () => {
      closeModals();
      startNewWorld(w.seed, true, w.id, w.name);
      state.started = true;
      document.getElementById('start-screen').style.display = 'none';
      document.getElementById('hud-top').style.display = 'flex';
      document.getElementById('hud-bottom').style.display = 'flex';
      document.getElementById('crosshair').style.display = 'block';
      const stBtn = document.getElementById('btn-toggle-style');
      if (stBtn) stBtn.textContent = `Style: ${state.gameStyle === 'story' ? 'Story Mode' : 'Free Mode'}`;
      if (state.gameStyle === 'story') {
        state.showMinimap = true;
        const mmWrap = document.getElementById('minimap-wrap'); if (mmWrap) mmWrap.classList.add('visible');
        renderMinimap();
      }
      if (typeof updateMissionHud === 'function') updateMissionHud();
      showToast(`Loaded "${w.name}"!`);
    });
    row.querySelector('[data-act="export"]').addEventListener('click', () => exportWorldJson(w.id));
    row.querySelector('[data-act="del"]').addEventListener('click', () => {
      deleteSavedWorld(w.id);
      renderWorldManagerList();
      showToast(`Deleted "${w.name}"`);
    });
    wrap.appendChild(row);
  });
}

const VILLAGER_TRADES = [
  { costId: BLOCK.COAL, costCount: 12, giveId: BLOCK.EMERALD, giveCount: 2, label: 'Sell Coal for Emeralds' },
  { costId: BLOCK.GOLD_INGOT, costCount: 4, giveId: BLOCK.EMERALD, giveCount: 5, label: 'Sell Gold for Emeralds' },
  { costId: BLOCK.CROP_WHEAT, costCount: 6, giveId: BLOCK.EMERALD, giveCount: 3, label: 'Sell Golden Wheat Harvest' },
  { costId: BLOCK.EMERALD, costCount: 2, giveId: BLOCK.STEAK, giveCount: 6, label: 'Royal Feast Pack' },
  { costId: BLOCK.EMERALD, costCount: 3, giveId: BLOCK.SPEED_ELIXIR, giveCount: 2, label: 'Swiftness & Night Elixir' },
  { costId: BLOCK.EMERALD, costCount: 4, giveId: BLOCK.AEGIS_SHIELD, giveCount: 1, label: 'Royal Aegis Parry Shield' },
  { costId: BLOCK.EMERALD, costCount: 5, giveId: BLOCK.SPEEDBOAT_SPAWNER, giveCount: 1, label: 'Hydro-Jet Speedboat' },
  { costId: BLOCK.EMERALD, costCount: 6, giveId: BLOCK.SENTINEL_TURRET, giveCount: 2, label: 'Sentinel Laser Turrets' },
  { costId: BLOCK.EMERALD, costCount: 8, giveId: BLOCK.JETPACK, giveCount: 1, label: 'Turbo Jetpack' },
  { costId: BLOCK.EMERALD, costCount: 9, giveId: BLOCK.HOVERBIKE_SPAWNER, giveCount: 1, label: 'Neon All-Terrain Hoverbike' },
  { costId: BLOCK.EMERALD, costCount: 10, giveId: BLOCK.ROCKET_LAUNCHER, giveCount: 1, label: 'Royal Rocket Launcher' },
  { costId: BLOCK.EMERALD, costCount: 12, giveId: BLOCK.ENCHANTED_TRIDENT, giveCount: 1, label: 'Enchanted Storm Trident' }
];

function openTradeModal() {
  if (state.studioOpen) toggleStudioDock();
  state.tradeOpen = true;
  exitPointerLockSafe();
  if (typeof updatePointerHint === 'function') updatePointerHint();
  document.getElementById('trade-modal').classList.add('open');
  document.getElementById('crosshair').style.display = 'none';
  renderTradeModal();
}

function renderTradeModal() {
  const emCount = state.mode === 'creative' ? '∞' : countItem(BLOCK.EMERALD);
  document.getElementById('trade-emerald-count').textContent = `Emeralds: ${emCount}`;
  const list = document.getElementById('trade-list');
  list.innerHTML = '';
  VILLAGER_TRADES.forEach(tr => {
    const can = state.mode === 'creative' || countItem(tr.costId) >= tr.costCount;
    const card = document.createElement('div');
    card.className = 'trade-card';
    card.style.opacity = can ? '1' : '0.52';
    const cCost = document.createElement('canvas'); cCost.width = 48; cCost.height = 48; cCost.style.width = '28px'; cCost.style.height = '28px';
    cCost.getContext('2d').drawImage(getItemIconCanvas(tr.costId, colCanvas), 0, 0);
    const cGive = document.createElement('canvas'); cGive.width = 48; cGive.height = 48; cGive.style.width = '30px'; cGive.style.height = '30px';
    cGive.getContext('2d').drawImage(getItemIconCanvas(tr.giveId, colCanvas), 0, 0);
    const left = document.createElement('div'); left.style.display = 'flex'; left.style.alignItems = 'center'; left.style.gap = '6px';
    left.appendChild(cCost);
    const txt = document.createElement('div');
    txt.innerHTML = `<div style="font-size:11.5px;font-weight:800;">${tr.label}</div><div style="font-size:10px;color:#94a3b8;">${tr.costCount}× ${ITEM_DEF[tr.costId].name} → ${tr.giveCount}× ${ITEM_DEF[tr.giveId].name}</div>`;
    left.appendChild(txt);
    const right = document.createElement('div'); right.style.display = 'flex'; right.style.alignItems = 'center'; right.style.gap = '6px';
    right.appendChild(cGive);
    const btn = document.createElement('button');
    btn.className = 'tab-btn active';
    btn.textContent = 'Trade';
    btn.disabled = !can;
    btn.addEventListener('click', () => {
      if (state.mode === 'survival' && countItem(tr.costId) < tr.costCount) { showToast('Not enough materials!'); return; }
      if (typeof canFitItem === 'function' && !canFitItem(tr.giveId, tr.giveCount)) { showToast('Backpack full! Free a slot to trade'); return; }
      if (state.mode === 'survival') consumeItem(tr.costId, tr.costCount);
      addItemToInventory(tr.giveId, tr.giveCount);
      state.stats.trades = (state.stats.trades || 0) + 1;
      grantXP(10);
      unlockAchievement('royal_trader');
      sfx.craft();
      renderTradeModal();
    });
    right.appendChild(btn);
    card.appendChild(left); card.appendChild(right);
    list.appendChild(card);
  });
}

function openChestModal(cKey) {
  if (state.studioOpen) toggleStudioDock();
  state.chestOpen = true;
  state.activeChestKey = cKey;
  if (!state.world.chests.has(cKey)) state.world.chests.set(cKey, new Array(18).fill(null));
  exitPointerLockSafe();
  if (typeof updatePointerHint === 'function') updatePointerHint();
  document.getElementById('chest-modal').classList.add('open');
  document.getElementById('crosshair').style.display = 'none';
  renderChestModal();
}

function renderChestModal() {
  const chestArr = state.world.chests.get(state.activeChestKey);
  const cGrid = document.getElementById('chest-grid'); cGrid.innerHTML = '';
  for (let i = 0; i < 18; i++) {
    const cell = document.createElement('div'); cell.className = 'inv-slot';
    const item = chestArr[i];
    if (item) {
      const c = document.createElement('canvas'); c.width = 48; c.height = 48;
      c.getContext('2d').drawImage(getItemIconCanvas(item.id, colCanvas), 0, 0); cell.appendChild(c);
      cell.title = ITEM_DEF[item.id] ? ITEM_DEF[item.id].name : '';
      if (item.count > 1) { const cnt = document.createElement('span'); cnt.className = 'slot-count'; cnt.textContent = item.count; cell.appendChild(cnt); }
      cell.addEventListener('click', () => {
        const pickedId = item.id;
        const tmp = { id: item.id, count: item.count };
        transferStackToArray(state.inventory, 36, tmp, 0);
        if (tmp.count <= 0) chestArr[i] = null;
        else { chestArr[i].count = tmp.count; showToast('Backpack full!'); }
        sfx.placeBlock();
        if (pickedId === BLOCK.RIFT_KEY && typeof triggerStoryEvent === 'function') triggerStoryEvent('collect_key');
        else if (pickedId === BLOCK.CRYO_CORE && typeof triggerStoryEvent === 'function') triggerStoryEvent('solve_citadel_puzzle');
        else if (pickedId === BLOCK.ABYSS_PEARL && typeof triggerStoryEvent === 'function') triggerStoryEvent('dive_abyss_vault');
        renderChestModal(); renderHotbar(); computePlayerArmor();
      });
    }
    cGrid.appendChild(cell);
  }
  const pGrid = document.getElementById('chest-player-grid'); pGrid.innerHTML = '';
  for (let i = 0; i < 36; i++) {
    const cell = document.createElement('div'); cell.className = 'inv-slot';
    const item = state.inventory[i];
    if (item) {
      const c = document.createElement('canvas'); c.width = 48; c.height = 48;
      c.getContext('2d').drawImage(getItemIconCanvas(item.id, colCanvas), 0, 0); cell.appendChild(c);
      cell.title = (ITEM_DEF[item.id] ? ITEM_DEF[item.id].name : '') + (i < 9 ? ' [Hotbar]' : '');
      if (item.count > 1) { const cnt = document.createElement('span'); cnt.className = 'slot-count'; cnt.textContent = item.count; cell.appendChild(cnt); }
      cell.addEventListener('click', () => {
        const tmp = { id: item.id, count: item.count };
        transferStackToArray(chestArr, 18, tmp, 0);
        if (tmp.count <= 0) state.inventory[i] = null;
        else { state.inventory[i].count = tmp.count; showToast('Chest is full!'); }
        sfx.placeBlock();
        renderChestModal(); renderHotbar(); computePlayerArmor();
      });
    }
    pGrid.appendChild(cell);
  }
}

const minimapCanvas = document.getElementById('minimap-canvas');
const minimapCtx = minimapCanvas.getContext('2d');
const minimapBgCanvas = document.createElement('canvas');
minimapBgCanvas.width = 124; minimapBgCanvas.height = 124;
const minimapBgCtx = minimapBgCanvas.getContext('2d');
let lastMapX = 999999, lastMapZ = 999999, lastMapDim = '', lastMapModVer = -1, lastMapSeed = -1;

function renderMinimap() {
  if (!state.showMinimap || !state.world) return;
  const rad = 15, step = 124 / (rad * 2 + 1);
  const px = Math.floor(player.x), pz = Math.floor(player.z);
  const modVer = typeof state.world.modVersion === 'number' ? state.world.modVersion : (state.world.modified ? state.world.modified.size : 0);
  if (px !== lastMapX || pz !== lastMapZ || state.dimension !== lastMapDim || modVer !== lastMapModVer || state.seed !== lastMapSeed) {
    lastMapX = px; lastMapZ = pz; lastMapDim = state.dimension; lastMapModVer = modVer; lastMapSeed = state.seed;
    const topScan = state.dimension === 'nether' ? 42 : WORLD_HEIGHT - 2;
    for (let dx = -rad; dx <= rad; dx++) {
      for (let dz = -rad; dz <= rad; dz++) {
        const wx = px + dx, wz = pz + dz;
        let topCol = state.dimension === 'sanctum' ? '#090418' : '#1e293b';
        for (let y = topScan; y >= 1; y--) {
          const b = state.world.getBlock(wx, y, wz);
          if (b !== BLOCK.AIR) { topCol = (ITEM_DEF[b] && ITEM_DEF[b].mapCol) ? ITEM_DEF[b].mapCol : '#64748b'; break; }
        }
        minimapBgCtx.fillStyle = topCol;
        minimapBgCtx.fillRect((dx + rad) * step, (dz + rad) * step, Math.ceil(step), Math.ceil(step));
      }
    }
  }
  minimapCtx.drawImage(minimapBgCanvas, 0, 0);
  const plotMarker = (wx, wz, col, sz = 3) => {
    const mx = (wx - px + rad + 0.5) * step;
    const mz = (wz - pz + rad + 0.5) * step;
    if (mx >= 0 && mx <= 124 && mz >= 0 && mz <= 124) {
      minimapCtx.fillStyle = col;
      minimapCtx.fillRect(mx - sz * 0.5, mz - sz * 0.5, sz, sz);
    }
  };
  for (let i = 0; i < cars.length; i++) plotMarker(cars[i].x, cars[i].z, '#facc15', 4);
  for (let i = 0; i < choppers.length; i++) plotMarker(choppers[i].x, choppers[i].z, '#facc15', 4);
  for (let i = 0; i < boats.length; i++) plotMarker(boats[i].x, boats[i].z, '#facc15', 4);
  if (typeof hoverbikes !== 'undefined') {
    for (let i = 0; i < hoverbikes.length; i++) plotMarker(hoverbikes[i].x, hoverbikes[i].z, '#22d3ee', 4);
  }
  if (typeof minisubs !== 'undefined') {
    for (let i = 0; i < minisubs.length; i++) plotMarker(minisubs[i].x, minisubs[i].z, '#38bdf8', 4);
  }
  if (typeof mpState !== 'undefined' && mpState.peers) {
    for (const p of mpState.peers.values()) {
      if (p.dim === state.dimension) plotMarker(p.x, p.z, '#4ade80', 4);
    }
  }
  if (state.coopPing && state.coopPing.life > 0 && state.coopPing.dim === state.dimension) {
    plotMarker(state.coopPing.x, state.coopPing.z, '#4ade80', 6);
  }
  for (let i = 0; i < mobs.length; i++) {
    const mb = mobs[i];
    const col = mb.isBoss ? '#f97316' : (mb.isStoryTarget ? '#f43f5e' : (mb.type === 'villager' ? '#34d399' : (mb.tamed ? '#38bdf8' : (mb.hostile ? '#ef4444' : '#f8fafc'))));
    plotMarker(mb.x, mb.z, col, (mb.isBoss || mb.isStoryTarget) ? 5 : 3);
  }

  /* Story Mode Mission Target Waypoint & Perimeter Direction Arrow */
  const distBadge = document.getElementById('minimap-mission-dist');
  const activeMs = (typeof getActiveStoryMission === 'function') ? getActiveStoryMission() : null;
  if (activeMs && activeMs.targetDim === state.dimension) {
    const nav = getStoryRelativeArrow(activeMs.tx, activeMs.tz);
    if (distBadge) distBadge.textContent = `🎯 ${Math.round(nav.dist)}m ${nav.arrow}`;
    const mx = (activeMs.tx - px + rad + 0.5) * step;
    const mz = (activeMs.tz - pz + rad + 0.5) * step;
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.008);
    const col = (activeMs.event === 'kill_hostile' || activeMs.event === 'kill_guardian' || activeMs.event === 'slay_frost_wraith' || activeMs.event === 'defeat_void_titan') ? '#f43f5e'
      : ((activeMs.event === 'activate_portal' || activeMs.event === 'enter_sanctum' || activeMs.event === 'ignite_sanctum_core') ? '#22d3ee' : '#facc15');
    if (mx >= 7 && mx <= 117 && mz >= 7 && mz <= 117) {
      /* Target inside radar: pulsing beacon ring + diamond */
      minimapCtx.strokeStyle = col;
      minimapCtx.lineWidth = 1.6;
      minimapCtx.beginPath();
      minimapCtx.arc(mx, mz, 5 + pulse * 4, 0, Math.PI * 2);
      minimapCtx.stroke();
      minimapCtx.fillStyle = col;
      minimapCtx.beginPath();
      minimapCtx.moveTo(mx, mz - 4.5); minimapCtx.lineTo(mx + 4.5, mz);
      minimapCtx.lineTo(mx, mz + 4.5); minimapCtx.lineTo(mx - 4.5, mz);
      minimapCtx.closePath(); minimapCtx.fill();
    } else {
      /* Target outside radar: glowing dashed guide + perimeter directional arrow */
      const ang = Math.atan2(mz - 62, mx - 62);
      const ex = 62 + Math.cos(ang) * 53;
      const ey = 62 + Math.sin(ang) * 53;
      minimapCtx.save();
      minimapCtx.strokeStyle = col;
      minimapCtx.globalAlpha = 0.45;
      minimapCtx.setLineDash([3, 3]);
      minimapCtx.lineWidth = 1.4;
      minimapCtx.beginPath();
      minimapCtx.moveTo(62, 62); minimapCtx.lineTo(ex, ey);
      minimapCtx.stroke();
      minimapCtx.restore();

      minimapCtx.save();
      minimapCtx.translate(ex, ey);
      minimapCtx.rotate(ang + Math.PI * 0.5);
      minimapCtx.fillStyle = col;
      minimapCtx.strokeStyle = '#090d16';
      minimapCtx.lineWidth = 1.3;
      const sc = 1 + pulse * 0.16;
      minimapCtx.scale(sc, sc);
      minimapCtx.beginPath();
      minimapCtx.moveTo(0, -6.5); minimapCtx.lineTo(5, 5); minimapCtx.lineTo(0, 2.2); minimapCtx.lineTo(-5, 5);
      minimapCtx.closePath();
      minimapCtx.fill(); minimapCtx.stroke();
      minimapCtx.restore();
    }
  } else if (distBadge) {
    distBadge.textContent = 'N ▲';
  }

  minimapCtx.fillStyle = 'rgba(255,255,255,0.85)';
  minimapCtx.font = 'bold 9px Inter, sans-serif';
  minimapCtx.textAlign = 'center';
  minimapCtx.fillText('N', 62, 10);
  minimapCtx.save(); minimapCtx.translate(62, 62); minimapCtx.rotate(-player.yaw);
  minimapCtx.fillStyle = '#ffffff'; minimapCtx.beginPath();
  minimapCtx.moveTo(0, -6); minimapCtx.lineTo(4.5, 5); minimapCtx.lineTo(-4.5, 5); minimapCtx.closePath(); minimapCtx.fill();
  minimapCtx.restore();
}

/* =========================================================================
   10b. FULL-SCREEN INTERACTIVE WORLD ATLAS & 1-CLICK LANDMARK FAST-TRAVEL
   ========================================================================= */
const ATLAS_LANDMARKS = [
  { id: 'palace', icon: '🏰', name: 'Royal Courtyard', x: 8.5, z: 8.5, dim: 'overworld', sub: 'X 8 · Z 8' },
  { id: 'crypt', icon: '🗝️', name: 'Palace Crypt', x: 6.5, z: -9.5, dim: 'overworld', isCrypt: true, sub: 'X 7 · Z -10' },
  { id: 'stonehenge', icon: '🗿', name: 'Stonehenge Portal', x: -23.5, z: -7.5, dim: 'overworld', sub: 'X -24 · Z -8' },
  { id: 'bunker', icon: '☢️', name: 'Bunker Echo-09', x: 39.5, z: 18.5, dim: 'overworld', sub: 'X 40 · Z 19' },
  { id: 'citadel', icon: '❄️', name: 'Ice Citadel', x: -23.5, z: -19.5, dim: 'overworld', sub: 'X -24 · Z -20' },
  { id: 'abyss', icon: '🔱', name: 'Abyss Lagoon', x: -24.5, z: 33.5, dim: 'overworld', sub: 'X -24 · Z 34' },
  { id: 'well', icon: '⛲', name: 'Wishing Well', x: 24.5, z: -18.5, dim: 'overworld', sub: 'X 24 · Z -19' },
  { id: 'sky', icon: '🏝️', name: 'Sky Monolith', x: -7.5, z: 24.5, dim: 'overworld', fixedY: 50.5, sub: 'X -8 · Y 50 · Z 24' }
];

const atlasState = {
  zoom: 3.2,
  panX: 8,
  panZ: 8,
  dragging: false,
  moved: false,
  lastX: 0,
  lastY: 0,
  pin: null
};

const BIOME_ATLAS_COL = {
  'Plains': '#4b9c3d',
  'Forest': '#2d6a32',
  'Cherry Grove': '#ec4899',
  'Snowy Peaks': '#dbeafe',
  'Desert': '#dfc179',
  'Volcanic Badlands': '#451a14',
  'Nether Wastes': '#5c1916',
  'Echo Sanctum': '#180a38'
};

function fastTravelToLandmark(lm) {
  if (!lm || !state.started || state.dead) return;
  if (typeof exitVehicle === 'function') exitVehicle();
  if (state.dimension !== lm.dim && typeof switchDimension === 'function') {
    switchDimension(lm.dim, true);
  }
  const cx = Math.floor(lm.x / CHUNK_SIZE), cz = Math.floor(lm.z / CHUNK_SIZE);
  state.world.generateChunk(cx, cz);
  const palY = state.world.getPalaceFloorY();
  let ty = lm.fixedY || (lm.isCrypt ? Math.max(6, palY - 6) + 1.05 : Math.max(SEA_LEVEL + 1.2, state.world.getSurfaceY(Math.floor(lm.x), Math.floor(lm.z)) + 1.1));
  if (typeof collidesPlayer === 'function') {
    while (collidesPlayer(lm.x, ty, lm.z) && ty < WORLD_HEIGHT - 3) ty += 1;
  }
  player.x = lm.x; player.y = ty; player.z = lm.z;
  player.vx = player.vy = player.vz = 0;
  player.fallStartY = ty;
  player.gliding = false;
  if (typeof updateChunks === 'function') updateChunks(true);
  if (typeof sfx !== 'undefined') sfx.portal();
  if (typeof closeModals === 'function') closeModals();
  if (typeof requestPointerLockSafe === 'function') requestPointerLockSafe();
  showToast(`⚡ Fast-Traveled to ${lm.name}!`);
}

function renderWorldAtlas() {
  const cvs = document.getElementById('atlas-canvas');
  if (!cvs || !state.world) return;
  const g = cvs.getContext('2d');
  const W = cvs.width, H = cvs.height;
  g.fillStyle = '#070b12';
  g.fillRect(0, 0, W, H);

  const dimBadge = document.getElementById('atlas-dim-badge');
  if (dimBadge) dimBadge.textContent = state.dimension.toUpperCase();

  const zoom = atlasState.zoom;
  const cellPx = Math.max(3, Math.round(zoom * 2));
  const cols = Math.ceil(W / cellPx), rows = Math.ceil(H / cellPx);
  const topScan = state.dimension === 'nether' ? 42 : WORLD_HEIGHT - 2;

  for (let r = 0; r < rows; r++) {
    const sy = r * cellPx + cellPx * 0.5;
    const wz = Math.floor(atlasState.panZ + (sy - H * 0.5) / zoom);
    const cz = Math.floor(wz / CHUNK_SIZE);
    for (let c = 0; c < cols; c++) {
      const sx = c * cellPx + cellPx * 0.5;
      const wx = Math.floor(atlasState.panX + (sx - W * 0.5) / zoom);
      const cx = Math.floor(wx / CHUNK_SIZE);
      const cKey = `${cx},${cz}`;
      const loaded = state.world.chunks.has(cKey);
      let col = BIOME_ATLAS_COL[state.world.getBiomeAt(wx, wz)] || '#334155';
      if (loaded) {
        for (let y = topScan; y >= 1; y--) {
          const b = state.world.getBlock(wx, y, wz);
          if (b !== BLOCK.AIR) { col = (ITEM_DEF[b] && ITEM_DEF[b].mapCol) ? ITEM_DEF[b].mapCol : col; break; }
        }
      }
      g.fillStyle = col;
      g.fillRect(c * cellPx, r * cellPx, cellPx, cellPx);
      if (state.dimension === 'overworld' && state.exploredChunks && !state.exploredChunks[cKey] && !loaded) {
        g.fillStyle = 'rgba(7, 11, 18, 0.42)';
        g.fillRect(c * cellPx, r * cellPx, cellPx, cellPx);
      }
    }
  }

  const toScreen = (wx, wz) => [
    W * 0.5 + (wx - atlasState.panX) * zoom,
    H * 0.5 + (wz - atlasState.panZ) * zoom
  ];

  /* Subtle Chunk Grid */
  g.strokeStyle = 'rgba(255,255,255,0.06)';
  g.lineWidth = 1;
  const startGridX = Math.floor((atlasState.panX - W * 0.5 / zoom) / 16) * 16;
  const endGridX = Math.ceil((atlasState.panX + W * 0.5 / zoom) / 16) * 16;
  for (let gx = startGridX; gx <= endGridX; gx += 16) {
    const [sx] = toScreen(gx, 0);
    g.beginPath(); g.moveTo(sx, 0); g.lineTo(sx, H); g.stroke();
  }
  const startGridZ = Math.floor((atlasState.panZ - H * 0.5 / zoom) / 16) * 16;
  const endGridZ = Math.ceil((atlasState.panZ + H * 0.5 / zoom) / 16) * 16;
  for (let gz = startGridZ; gz <= endGridZ; gz += 16) {
    const [, sz] = toScreen(0, gz);
    g.beginPath(); g.moveTo(0, sz); g.lineTo(W, sz); g.stroke();
  }

  /* Overworld Landmarks */
  if (state.dimension === 'overworld') {
    g.font = 'bold 10px Inter, sans-serif';
    g.textAlign = 'center';
    for (let i = 0; i < ATLAS_LANDMARKS.length; i++) {
      const lm = ATLAS_LANDMARKS[i];
      const [lx, lz] = toScreen(lm.x, lm.z);
      if (lx < -30 || lx > W + 30 || lz < -20 || lz > H + 20) continue;
      g.fillStyle = 'rgba(9, 13, 22, 0.82)';
      g.fillRect(lx - 38, lz + 6, 76, 14);
      g.fillStyle = '#fde68a';
      g.beginPath(); g.arc(lx, lz, 4.2, 0, Math.PI * 2); g.fill();
      g.fillText(lm.name, lx, lz + 16);
    }
  }

  /* Active Story Mission Route Line */
  const activeMs = (typeof getActiveStoryMission === 'function') ? getActiveStoryMission() : null;
  if (activeMs && activeMs.targetDim === state.dimension) {
    const [pxS, pzS] = toScreen(player.x, player.z);
    const [txS, tzS] = toScreen(activeMs.tx, activeMs.tz);
    g.save();
    g.strokeStyle = '#facc15';
    g.lineWidth = 2;
    g.setLineDash([5, 4]);
    g.beginPath(); g.moveTo(pxS, pzS); g.lineTo(txS, tzS); g.stroke();
    g.restore();
    g.fillStyle = '#facc15';
    g.beginPath(); g.arc(txS, tzS, 6, 0, Math.PI * 2); g.fill();
  }

  /* Vehicles, Co-op Peers, Pings & Custom Pin */
  const drawDot = (wx, wz, col, r = 4) => {
    const [sx, sz] = toScreen(wx, wz);
    if (sx < 0 || sx > W || sz < 0 || sz > H) return;
    g.fillStyle = col;
    g.strokeStyle = '#090d16';
    g.lineWidth = 1.4;
    g.beginPath(); g.arc(sx, sz, r, 0, Math.PI * 2); g.fill(); g.stroke();
  };
  cars.forEach(v => drawDot(v.x, v.z, '#22d3ee', 4));
  choppers.forEach(v => drawDot(v.x, v.z, '#38bdf8', 4.5));
  boats.forEach(v => drawDot(v.x, v.z, '#0ea5e9', 4));
  if (typeof hoverbikes !== 'undefined') hoverbikes.forEach(v => drawDot(v.x, v.z, '#67e8f9', 4));
  if (typeof minisubs !== 'undefined') minisubs.forEach(v => drawDot(v.x, v.z, '#a5f3fc', 4));
  if (typeof mpState !== 'undefined' && mpState.peers) {
    for (const p of mpState.peers.values()) {
      if (p.dim === state.dimension) drawDot(p.x, p.z, '#4ade80', 5);
    }
  }
  if (state.coopPing && state.coopPing.life > 0 && state.coopPing.dim === state.dimension) {
    drawDot(state.coopPing.x, state.coopPing.z, '#4ade80', 6.5);
  }
  if (atlasState.pin && atlasState.pin.dim === state.dimension) {
    drawDot(atlasState.pin.x, atlasState.pin.z, '#f43f5e', 5.5);
  }

  /* Player Arrow */
  const [ux, uz] = toScreen(player.x, player.z);
  g.save();
  g.translate(ux, uz);
  g.rotate(-player.yaw);
  g.fillStyle = '#ffffff';
  g.strokeStyle = '#090d16';
  g.lineWidth = 1.8;
  g.beginPath();
  g.moveTo(0, -8); g.lineTo(6, 6); g.lineTo(0, 3); g.lineTo(-6, 6);
  g.closePath();
  g.fill(); g.stroke();
  g.restore();
}

function openWorldAtlas() {
  if (!state.started || state.dead) return;
  if (state.studioOpen && typeof toggleStudioDock === 'function') toggleStudioDock();
  if (typeof closeModals === 'function') closeModals();
  state.atlasOpen = true;
  atlasState.panX = player.x;
  atlasState.panZ = player.z;
  exitPointerLockSafe();
  if (typeof updatePointerHint === 'function') updatePointerHint();
  const modal = document.getElementById('atlas-modal');
  if (modal) modal.classList.add('open');
  document.getElementById('crosshair').style.display = 'none';
  const ftGrid = document.getElementById('atlas-fast-travel');
  if (ftGrid && ftGrid.children.length === 0) {
    ATLAS_LANDMARKS.forEach(lm => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'atlas-ft-btn';
      btn.innerHTML = `<span>${lm.icon} ${lm.name}</span><small>${lm.sub}</small>`;
      btn.addEventListener('click', () => fastTravelToLandmark(lm));
      ftGrid.appendChild(btn);
    });
  }
  renderWorldAtlas();
}

function toggleWorldAtlas() {
  if (state.atlasOpen) {
    if (typeof resumeGame === 'function') resumeGame();
    else closeModals();
  } else {
    openWorldAtlas();
  }
}

(function bindAtlasCanvasInteractions() {
  const cvs = document.getElementById('atlas-canvas');
  if (!cvs) return;
  const getCanvasPt = (clientX, clientY) => {
    const r = cvs.getBoundingClientRect();
    return {
      x: (clientX - r.left) * (cvs.width / Math.max(1, r.width)),
      y: (clientY - r.top) * (cvs.height / Math.max(1, r.height))
    };
  };
  cvs.addEventListener('pointerdown', (e) => {
    atlasState.dragging = true;
    atlasState.moved = false;
    atlasState.lastX = e.clientX;
    atlasState.lastY = e.clientY;
    try { cvs.setPointerCapture(e.pointerId); } catch (_) {}
  });
  cvs.addEventListener('pointermove', (e) => {
    const pt = getCanvasPt(e.clientX, e.clientY);
    const wx = Math.round(atlasState.panX + (pt.x - cvs.width * 0.5) / atlasState.zoom);
    const wz = Math.round(atlasState.panZ + (pt.y - cvs.height * 0.5) / atlasState.zoom);
    const lbl = document.getElementById('atlas-cursor-lbl');
    if (lbl && state.world) lbl.textContent = `X ${wx} · Z ${wz} · ${state.world.getBiomeAt(wx, wz)}`;
    if (!atlasState.dragging) return;
    const dx = e.clientX - atlasState.lastX, dy = e.clientY - atlasState.lastY;
    if (Math.hypot(dx, dy) > 4) atlasState.moved = true;
    atlasState.lastX = e.clientX; atlasState.lastY = e.clientY;
    const scale = cvs.width / Math.max(1, cvs.getBoundingClientRect().width);
    atlasState.panX -= (dx * scale) / atlasState.zoom;
    atlasState.panZ -= (dy * scale) / atlasState.zoom;
    renderWorldAtlas();
  });
  cvs.addEventListener('pointerup', (e) => {
    if (!atlasState.dragging) return;
    atlasState.dragging = false;
    if (!atlasState.moved) {
      const pt = getCanvasPt(e.clientX, e.clientY);
      const wx = Math.round(atlasState.panX + (pt.x - cvs.width * 0.5) / atlasState.zoom);
      const wz = Math.round(atlasState.panZ + (pt.y - cvs.height * 0.5) / atlasState.zoom);
      atlasState.pin = { x: wx, z: wz, dim: state.dimension };
      sfx.placeBlock();
      showToast(`📌 Custom Map Pin set at (${wx}, ${wz})`);
      renderWorldAtlas();
    }
  });
  cvs.addEventListener('pointercancel', () => { atlasState.dragging = false; });
  cvs.addEventListener('wheel', (e) => {
    if (!state.atlasOpen) return;
    e.preventDefault();
    atlasState.zoom = Math.max(1.4, Math.min(6.5, atlasState.zoom * (e.deltaY < 0 ? 1.18 : 0.85)));
    renderWorldAtlas();
  }, { passive: false });

  const zIn = document.getElementById('btn-atlas-zoom-in');
  if (zIn) zIn.addEventListener('click', () => { atlasState.zoom = Math.min(6.5, atlasState.zoom * 1.25); renderWorldAtlas(); });
  const zOut = document.getElementById('btn-atlas-zoom-out');
  if (zOut) zOut.addEventListener('click', () => { atlasState.zoom = Math.max(1.4, atlasState.zoom * 0.8); renderWorldAtlas(); });
  const zCtr = document.getElementById('btn-atlas-center');
  if (zCtr) zCtr.addEventListener('click', () => { atlasState.panX = player.x; atlasState.panZ = player.z; renderWorldAtlas(); });
})();
