'use strict';

/* =========================================================================
   11. RAYCASTING, INTERACTIVE BLOCKS, DIMENSION TRAVEL & COMBAT
   ========================================================================= */
function raycastVoxel(maxDist = 5.5) {
  _rayDir.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  const dx = _rayDir.x, dy = _rayDir.y, dz = _rayDir.z;
  const crouchHeld = (typeof isCrouchHeld === 'function') ? isCrouchHeld() : (typeof keys !== 'undefined' && !!keys['KeyC']);
  const eyeH = (crouchHeld && !player.flying) ? 1.42 : 1.62;
  const ox = player.x, oy = player.y + eyeH, oz = player.z;
  let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);

  const stepX = dx > 0 ? 1 : (dx < 0 ? -1 : 0);
  const stepY = dy > 0 ? 1 : (dy < 0 ? -1 : 0);
  const stepZ = dz > 0 ? 1 : (dz < 0 ? -1 : 0);
  const tDeltaX = stepX !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaY = stepY !== 0 ? Math.abs(1 / dy) : Infinity;
  const tDeltaZ = stepZ !== 0 ? Math.abs(1 / dz) : Infinity;
  let tMaxX = stepX > 0 ? (x + 1 - ox) * tDeltaX : (stepX < 0 ? (ox - x) * tDeltaX : Infinity);
  let tMaxY = stepY > 0 ? (y + 1 - oy) * tDeltaY : (stepY < 0 ? (oy - y) * tDeltaY : Infinity);
  let tMaxZ = stepZ > 0 ? (z + 1 - oz) * tDeltaZ : (stepZ < 0 ? (oz - z) * tDeltaZ : Infinity);

  let nx = 0, ny = 0, nz = 0, dist = 0;
  const maxSteps = Math.ceil(maxDist * 3) + 6;
  for (let s = 0; s < maxSteps; s++) {
    if (tMaxX <= tMaxY && tMaxX <= tMaxZ) {
      dist = tMaxX; x += stepX; tMaxX += tDeltaX; nx = -stepX; ny = 0; nz = 0;
    } else if (tMaxY <= tMaxZ) {
      dist = tMaxY; y += stepY; tMaxY += tDeltaY; nx = 0; ny = -stepY; nz = 0;
    } else {
      dist = tMaxZ; z += stepZ; tMaxZ += tDeltaZ; nx = 0; ny = 0; nz = -stepZ;
    }
    if (dist > maxDist) break;
    const b = state.world.getBlock(x, y, z);
    if (b !== BLOCK.AIR && b !== BLOCK.WATER && b !== BLOCK.LAVA) {
      return { x, y, z, block: b, placeX: x + nx, placeY: y + ny, placeZ: z + nz, nx, ny, nz, dist };
    }
  }
  return null;
}

function switchDimension(targetDim = null, silent = false) {
  exitVehicle();
  const nextDim = targetDim || (state.dimension === 'overworld' ? 'nether' : 'overworld');
  if (nextDim === state.dimension) return;
  if (!silent) {
    const pov = document.getElementById('portal-overlay');
    if (pov) {
      pov.style.background = nextDim === 'sanctum'
        ? 'radial-gradient(circle, rgba(34,211,238,0.68) 0%, rgba(76,29,149,0.92) 100%)'
        : 'radial-gradient(circle, rgba(168,85,247,0.6) 0%, rgba(88,28,135,0.88) 100%)';
      pov.style.opacity = '1';
      setTimeout(() => pov.style.opacity = '0', 650);
    }
    sfx.portal();
  }

  const oldDim = state.dimension;
  const stash = {
    mobs: mobs.splice(0),
    cars: cars.splice(0),
    choppers: choppers.splice(0),
    boats: boats.splice(0),
    hoverbikes: (typeof hoverbikes !== 'undefined') ? hoverbikes.splice(0) : [],
    minisubs: (typeof minisubs !== 'undefined') ? minisubs.splice(0) : []
  };
  ['mobs', 'cars', 'choppers', 'boats', 'hoverbikes', 'minisubs'].forEach(k => (stash[k] || []).forEach(e => scene.remove(e.mesh)));
  state.dimEntities[oldDim] = stash;

  clearDimensionTransientMeshes();
  state.dimension = nextDim;
  if (state.dimension === 'nether') {
    if (!state.netherWorld) state.netherWorld = new VoxelWorld(state.seed, 'nether');
    state.world = state.netherWorld;
    player.x = 8.5; player.z = 8.5;
    state.world.generateChunk(0, 0);
    for (let px = 7; px <= 9; px++) {
      for (let pz = 7; pz <= 9; pz++) {
        state.world.setBlock(px, 23, pz, BLOCK.OBSIDIAN, false);
        for (let py = 24; py <= 26; py++) state.world.setBlock(px, py, pz, BLOCK.AIR, false);
      }
    }
    player.y = 24.05;
  } else if (state.dimension === 'sanctum') {
    if (!state.sanctumWorld) state.sanctumWorld = new VoxelWorld(state.seed, 'sanctum');
    state.world = state.sanctumWorld;
    state.world.generateChunk(0, 0);
    state.world.generateChunk(0, 1);
    state.world.generateChunk(0, 2);
    player.x = 8.5; player.y = 29.15; player.z = 8.5;
    player.yaw = Math.PI;
  } else {
    state.world = state.overworldWorld;
    player.x = state.spawnPoint.x; player.y = state.spawnPoint.y; player.z = state.spawnPoint.z;
  }

  const restored = state.dimEntities[state.dimension];
  if (restored) {
    restored.mobs.forEach(e => { scene.add(e.mesh); mobs.push(e); });
    restored.cars.forEach(e => { scene.add(e.mesh); cars.push(e); });
    restored.choppers.forEach(e => { scene.add(e.mesh); choppers.push(e); });
    restored.boats.forEach(e => { scene.add(e.mesh); boats.push(e); });
    if (restored.hoverbikes && typeof hoverbikes !== 'undefined') restored.hoverbikes.forEach(e => { scene.add(e.mesh); hoverbikes.push(e); });
    if (restored.minisubs && typeof minisubs !== 'undefined') restored.minisubs.forEach(e => { scene.add(e.mesh); minisubs.push(e); });
    state.dimEntities[state.dimension] = null;
  } else if (state.dimension === 'nether') {
    for (let bi = 0; bi < 3; bi++) spawnMob('blaze', 14 + bi * 5, 25 + bi, -6 - bi * 4);
    spawnMob('magma', 12.5, 24.5, 14.5);
  } else if (state.dimension === 'sanctum') {
    if (!(state.storyFlags && state.storyFlags.kill_guardian)) {
      spawnMob('golem', 8.5, 29.1, 35.5);
    }
  }
  if (state.dimension === 'sanctum' && state.storyStep === 11 && typeof spawnVoidTitanBoss === 'function') {
    spawnVoidTitanBoss();
  }

  if (!silent) {
    if (state.dimension === 'nether') {
      showToast('Entered The Nether!');
      unlockAchievement('nether_walker');
    } else if (state.dimension === 'sanctum') {
      showToast('Entered THE ECHO SANCTUM — Secret Mini Portal World!');
      discoverMystery('echo_sanctum', true);
      if (typeof triggerStoryEvent === 'function') triggerStoryEvent('enter_sanctum');
    } else {
      showToast('Returned to Overworld!');
    }
  }
  if (typeof updateMissionHud === 'function') updateMissionHud();
  player.vx = player.vy = player.vz = 0;
  player.fallStartY = player.y;
  for (let i = 0; i < 4; i++) updateChunks(true);
}

function cleanupBrokenBlock(x, y, z, b) {
  if (!state.world) return;
  if (b === BLOCK.CHEST) {
    const cKey = `${x},${y},${z}`;
    const chestArr = state.world.chests.get(cKey);
    if (chestArr) {
      for (let i = 0; i < chestArr.length; i++) {
        if (chestArr[i]) spawnDroppedItem(x + 0.5, y + 0.5, z + 0.5, chestArr[i].id, chestArr[i].count, 0.15);
      }
      state.world.chests.delete(cKey);
    }
  } else if (b === BLOCK.PISTON_BASE) {
    const pKey = `${x},${y},${z}`;
    const pInfo = state.world.pistons.get(pKey);
    if (pInfo && pInfo.extended) {
      const hx = x + pInfo.dx, hy = y + pInfo.dy, hz = z + pInfo.dz;
      if (state.world.getBlock(hx, hy, hz) === BLOCK.PISTON_HEAD) state.world.setBlock(hx, hy, hz, BLOCK.AIR);
    }
    state.world.pistons.delete(pKey);
  } else if (b === BLOCK.PISTON_HEAD) {
    for (const [pk, pv] of state.world.pistons.entries()) {
      const [px0, py0, pz0] = pk.split(',').map(Number);
      if (px0 + pv.dx === x && py0 + pv.dy === y && pz0 + pv.dz === z) {
        pv.extended = false;
        break;
      }
    }
  }
}

function triggerExplosion(cx, cy, cz, radius = 3.6) {
  const ix = Math.floor(cx), iy = Math.floor(cy), iz = Math.floor(cz);
  sfx.explode(ix + 0.5, iz + 0.5);
  triggerHaptic([32, 20, 42]);
  spawnParticles(ix, iy, iz, 0xf97316, 26); spawnParticles(ix, iy, iz, 0x52525b, 20);
  const r = Math.ceil(radius);
  const rSq = radius * radius;
  for (let dx = -r; dx <= r; dx++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx * dx + dy * dy + dz * dz <= rSq) {
          const bx = ix + dx, by = iy + dy, bz = iz + dz;
          if (by <= 0 || by >= WORLD_HEIGHT - 1) continue;
          const b = state.world.getBlock(bx, by, bz);
          if (b !== BLOCK.AIR && b !== BLOCK.BEDROCK && b !== BLOCK.OBSIDIAN && b !== BLOCK.SANCTUM_PORTAL && b !== BLOCK.ANCIENT_RELIC) {
            cleanupBrokenBlock(bx, by, bz, b);
            state.world.setBlock(bx, by, bz, BLOCK.AIR);
          }
        }
      }
    }
  }
  const ex = ix + 0.5, ey = iy + 0.5, ez = iz + 0.5;
  const mobRange = radius + 1.8;
  for (let i = mobs.length - 1; i >= 0; i--) {
    const m = mobs[i];
    if (m.tamed || m.type === 'villager') continue;
    const mdx = m.x - ex, mdy = (m.y + 0.8) - ey, mdz = m.z - ez;
    const mDist = Math.hypot(mdx, mdy, mdz);
    if (mDist < mobRange) {
      const falloff = 1 - mDist / mobRange;
      const blastDmg = Math.max(2, Math.round(falloff * 22));
      hitMob(i, blastDmg, mdx || 0.1, mdz || 0.1, falloff > 0.55);
    }
  }
  const pRange = radius + 2.5;
  const pDist = Math.hypot(player.x - ex, (player.y + 0.9) - ey, player.z - ez);
  if (state.mode === 'survival' && pDist < pRange) {
    damagePlayer(Math.max(1, Math.ceil(((pRange - pDist) / pRange) * 12)));
  }
}

function damagePlayer(rawAmount, attackerIdx = -1) {
  if (state.mode === 'creative' || state.dead || rawAmount <= 0) return;
  if (player.dashTimer > 0) {
    showToast('💨 DASH DODGE!');
    return;
  }
  if (player.parryWindow > 0) {
    player.parryWindow = 0;
    player.shieldCd = 0;
    if (typeof sfx.parry === 'function') sfx.parry();
    triggerHaptic([20, 14, 28]);
    spawnParticles(player.x - 0.5, player.y + 1.1, player.z - 0.5, 0xfacc15, 14);
    spawnParticles(player.x - 0.5, player.y + 1.2, player.z - 0.5, 0x38bdf8, 12);
    showToast('⚡ PERFECT PARRY! Counter-Shock!');
    if (attackerIdx >= 0 && mobs[attackerIdx]) {
      const am = mobs[attackerIdx];
      am.shieldBrokenTimer = 4.5;
      hitMob(attackerIdx, 14, am.x - player.x, am.z - player.z, true);
    }
    return;
  }
  if (player.shieldTimer > 0) {
    rawAmount = Math.floor(rawAmount * 0.15);
    sfx.placeBlock();
    spawnParticles(player.x - 0.5, player.y + 1.1, player.z - 0.5, 0x38bdf8, 8);
    if (rawAmount <= 0) { showToast('🛡️ Blocked with Royal Aegis Shield!'); return; }
  }
  const mitigation = Math.min(0.72, Math.max(0, player.armor * 0.03));
  const reduced = Math.max(1, Math.round(rawAmount * (1 - mitigation)));
  player.hp = Math.max(0, player.hp - reduced);
  sfx.hurt();
  const ov = document.getElementById('damage-overlay'); ov.style.opacity = '1';
  setTimeout(() => ov.style.opacity = '0', 180);
  renderVitals();
  if (player.hp <= 0) {
    state.dead = true; exitPointerLockSafe();
    document.getElementById('death-screen').classList.add('open');
  }
}

function hitMob(i, dmg, dirX, dirZ, isCrit = false) {
  const m = mobs[i];
  if (!m) return;
  let finalDmg = Math.max(1, isCrit ? Math.round(dmg * 1.5) : Math.round(dmg));
  if (m.type === 'titan' && m.phase2 && !(m.shieldBrokenTimer > 0)) {
    if (isCrit) {
      m.shieldBrokenTimer = 4.5;
      if (m.extra && m.extra.shieldRing) m.extra.shieldRing.visible = false;
      showToast('⚡ VOID TITAN SHIELD SHATTERED!');
    } else {
      finalDmg = Math.max(1, Math.round(finalDmg * 0.45));
    }
  }
  const hLen = Math.hypot(dirX, dirZ) || 1;
  m.hp -= finalDmg; m.hurtTimer = 0.28; m.vy = m.isBoss ? 2.6 : 4.8;
  m.vx = (dirX / hLen) * (m.isBoss ? 2.8 : 5.5); m.vz = (dirZ / hLen) * (m.isBoss ? 2.8 : 5.5);
  if (typeof flashCrosshairHit === 'function') flashCrosshairHit();
  if (typeof spawnDamagePopup === 'function') {
    spawnDamagePopup(m.x, m.y + (m.isBoss ? 2.5 : 1.45), m.z, isCrit ? `⚡ -${finalDmg}` : `-${finalDmg}`, isCrit);
  }
  if (isCrit) {
    sfx.crit(); triggerHaptic(22);
    spawnParticles(m.x - 0.5, m.y + 0.8, m.z - 0.5, 0xfacc15, 12);
    spawnLootChip(`CRITICAL HIT! -${finalDmg}`);
  } else {
    sfx.hurt(); triggerHaptic(12);
    spawnParticles(m.x - 0.5, m.y + 0.5, m.z - 0.5, 0xef4444, 8);
  }
  if (state.enchants && state.enchants.sharpness > 0) {
    spawnParticles(m.x - 0.5, m.y + 0.7, m.z - 0.5, 0xf97316, 6);
  }
  if (m.type === 'titan' && !m.phase2 && m.hp > 0 && m.hp <= m.maxHp * 0.5) {
    m.phase2 = true;
    if (m.extra && m.extra.shieldRing) m.extra.shieldRing.visible = true;
    if (typeof strikeLightning === 'function') strikeLightning(m.x, m.y, m.z, false);
    spawnMob('wraith', m.x + 3.5, m.y + 1.2, m.z - 2.5);
    showToast('⚡ VOID TITAN PHASE 2: Jump-Crit, Parry, or Trident to break its Aegis Shield!');
  }
  if (m.hp <= 0) {
    cleanupEntityMesh(m.mesh); mobs.splice(i, 1);
    if (m.type === 'titan') {
      document.getElementById('boss-bar-wrap').style.display = 'none';
      grantXP(350);
      addItemToInventory(BLOCK.DIAMOND, 16);
      addItemToInventory(BLOCK.EMERALD, 24);
      addItemToInventory(BLOCK.HOVERBIKE_SPAWNER, 1);
      showToast('👑 VOID TITAN VANQUISHED! Claimed Sovereign Rewards!');
      if (typeof triggerStoryEvent === 'function') triggerStoryEvent('defeat_void_titan');
    } else if (m.type === 'golem') {
      document.getElementById('boss-bar-wrap').style.display = 'none';
      grantXP(180);
      unlockAchievement('golem_slayer');
      addItemToInventory(BLOCK.DIAMOND, 8);
      addItemToInventory(BLOCK.EMERALD, 10);
      addItemToInventory(BLOCK.GOLD_INGOT, 8);
      addItemToInventory(BLOCK.CHOPPER_SPAWNER, 1);
      showToast('OBSIDIAN GOLEM DEFEATED! Claimed Royal Loot!');
      if (state.dimension === 'sanctum' && typeof triggerStoryEvent === 'function') triggerStoryEvent('kill_guardian');
    } else if (m.type === 'wraith') {
      grantXP(45);
      addItemToInventory(BLOCK.GLOWSTONE, 3);
      addItemToInventory(BLOCK.EMERALD, 3);
      spawnLootChip('+45 XP');
      if (typeof triggerStoryEvent === 'function') triggerStoryEvent('slay_frost_wraith');
    } else if (m.type === 'magma') {
      grantXP(32);
      addItemToInventory(BLOCK.COAL, 3);
      addItemToInventory(BLOCK.GOLD_INGOT, 2);
      spawnLootChip('+32 XP');
    } else if (m.type === 'blaze') {
      grantXP(35);
      unlockAchievement('blaze_hunter');
      addItemToInventory(BLOCK.GLOWSTONE, 2);
      addItemToInventory(BLOCK.GOLD_INGOT, 1);
      spawnLootChip('+35 XP');
    } else {
      grantXP(18);
      if (m.type === 'sheep') addItemToInventory(BLOCK.WOOL, 2);
      else if (m.type === 'skeleton') addItemToInventory(BLOCK.ARROW, 8);
      else if (!m.hostile && m.type !== 'villager' && m.type !== 'wolf') addItemToInventory(BLOCK.RAW_BEEF, 2);
      else addItemToInventory(BLOCK.COAL, 1);
      spawnLootChip('+18 XP');
    }
    if (m.hostile && state.storyStep >= 1 && typeof triggerStoryEvent === 'function') triggerStoryEvent('kill_hostile');
    renderVitals();
  }
}

function attackMobCheck() {
  _rayDir.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  const sel = state.inventory[state.selectedSlot];
  const baseDmg = (sel && ITEM_DEF[sel.id] && ITEM_DEF[sel.id].damage) ? ITEM_DEF[sel.id].damage : 2;
  const dmg = baseDmg + ((state.enchants && state.enchants.sharpness) ? state.enchants.sharpness * 4 : 0);
  const isCrit = !player.onGround && !player.flying && !player.inWater && player.vy < -0.5;
  const crouchHeld = (typeof isCrouchHeld === 'function') ? isCrouchHeld() : (typeof keys !== 'undefined' && !!keys['KeyC']);
  const eyeH = (crouchHeld && !player.flying) ? 1.42 : 1.62;
  const wallHit = raycastVoxel(5.2);
  const maxWallDist = wallHit ? wallHit.dist + 0.35 : 999;

  let bestIdx = -1, bestDist = Infinity;
  for (let i = 0; i < mobs.length; i++) {
    const m = mobs[i];
    if (m.tamed) continue;
    const reach = m.isBoss ? 5.0 : 4.2;
    const aimH = m.isBoss ? 1.5 : 0.85;
    _toMob.set(m.x - player.x, (m.y + aimH) - (player.y + eyeH), m.z - player.z);
    const dist = _toMob.length();
    if (dist < 0.001 || dist >= reach || dist > maxWallDist) continue;
    const dot = _toMob.divideScalar(dist).dot(_rayDir);
    if (dot > 0.82 && dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  if (bestIdx !== -1) {
    hitMob(bestIdx, dmg, _rayDir.x, _rayDir.z, isCrit);
    return true;
  }
  return false;
}

let miningState = { active: false, x: 0, y: 0, z: 0, progress: 0 };

function exitVehicle() {
  const name = state.drivingCar ? 'GT-Super'
    : (state.pilotingChopper ? 'Royal Chopper'
    : (state.drivingBoat ? 'Hydro-Jet Speedboat'
    : (state.drivingHoverbike ? 'Neon Hoverbike'
    : (state.drivingMinisub ? 'Deep-Sea Mini-Sub' : null))));
  if (!name) return false;
  const src = state.drivingCar || state.pilotingChopper || state.drivingBoat || state.drivingHoverbike || state.drivingMinisub;
  if (state.drivingMinisub && state.drivingMinisub.subLight) state.drivingMinisub.subLight.intensity = 0;
  state.drivingCar = null; state.pilotingChopper = null; state.drivingBoat = null; state.drivingHoverbike = null; state.drivingMinisub = null;
  document.getElementById('vehicle-hud').style.display = 'none';
  document.getElementById('cockpit-overlay').style.display = 'none';
  const offsets = [[0, 1.0, 0], [1.5, 0.6, 0], [-1.5, 0.6, 0], [0, 0.6, 1.5], [0, 0.6, -1.5], [0, 2.2, 0]];
  let placed = false;
  for (let i = 0; i < offsets.length; i++) {
    const cx = src.x + offsets[i][0], cy = src.y + offsets[i][1], cz = src.z + offsets[i][2];
    if (!collidesPlayer(cx, cy, cz)) { player.x = cx; player.y = cy; player.z = cz; placed = true; break; }
  }
  if (!placed) { player.x = src.x; player.y = src.y + 1.4; player.z = src.z; }
  player.vx = player.vy = player.vz = 0;
  player.fallStartY = player.y;
  state.vehCamPos.init = false;
  const pb = document.getElementById('btn-pov');
  if (pb) pb.textContent = state.thirdPerson ? '3rd POV [V]' : '1st POV [V]';
  showToast(`Exited ${name}`);
  return true;
}

function isLookingToward(tx, ty, tz, minDot = 0.55) {
  _rayDir.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  const dx = tx - player.x, dy = ty - (player.y + 1.55), dz = tz - player.z;
  const dist = Math.hypot(dx, dy, dz) || 1;
  return (dx * _rayDir.x + dy * _rayDir.y + dz * _rayDir.z) / dist >= minDot;
}

function boardVehicle(kind, veh) {
  if (!veh) return false;
  player.flying = false;
  player.vehLookOffset = 0;
  player.pitch = -0.14;
  player.yaw = veh.yaw + Math.PI;
  state.vehCamMode = 0;
  state.vehCamYaw = veh.yaw;
  state.vehLookIdle = 0;
  state.vehCamPos.init = false;
  const pb = document.getElementById('btn-pov');
  if (pb) pb.textContent = 'Chase [V]';
  document.getElementById('vehicle-hud').style.display = 'flex';
  if (kind === 'chopper') {
    state.pilotingChopper = veh; sfx.nitro();
    document.getElementById('veh-name').textContent = 'ROYAL CHOPPER';
    document.getElementById('veh-hint').textContent = '[Space/C] Altitude · [WASD] Fly · [V] Chase/Hood/Wide · [R] Exit';
    showToast('Piloting Royal Chopper! Press V to cycle Chase / Nose / Wide Cam');
  } else if (kind === 'car') {
    state.drivingCar = veh; sfx.horn();
    document.getElementById('veh-name').textContent = 'GT-SUPER';
    document.getElementById('veh-hint').textContent = '[Shift] Nitro · [Space] Drift · [V] Chase/Hood/Wide · [R] Exit';
    showToast('Driving GT-Super! Press V to cycle Chase / Hood / Wide Cam');
  } else if (kind === 'boat') {
    state.drivingBoat = veh; sfx.splash();
    document.getElementById('veh-name').textContent = 'HYDRO SPEEDBOAT';
    document.getElementById('veh-hint').textContent = '[Shift] Hydro-Boost · [WASD] Steer · [V] Cam · [R] Exit';
    showToast('Piloting Hydro-Jet Speedboat! Press V to cycle Camera Views');
  } else if (kind === 'hoverbike') {
    state.drivingHoverbike = veh; sfx.nitro();
    document.getElementById('veh-name').textContent = 'NEON HOVERBIKE';
    document.getElementById('veh-hint').textContent = '[Shift] Boost · Glides Land & Water · [U] Paint/Tune · [R] Exit';
    showToast('Riding Neon Hoverbike! Glides over Land & Ocean · Press [U] to Tune!');
  } else if (kind === 'minisub') {
    state.drivingMinisub = veh; sfx.splash();
    if (veh.subLight) veh.subLight.intensity = 2.0;
    document.getElementById('veh-name').textContent = 'DEEP-SEA MINI-SUB';
    document.getElementById('veh-hint').textContent = '[Space/C] Ascend/Dive · Infinite Oxygen · [V] Cam · [R] Exit';
    showToast('Aboard Deep-Sea Mini-Sub! Hold [C] to dive · Infinite Oxygen!');
  }
  return true;
}

function tuneActiveVehicle(upgradeEngine = false) {
  const veh = state.drivingCar || state.drivingHoverbike || state.drivingMinisub || findNearestCar(5.5) || (typeof findNearestHoverbike === 'function' ? findNearestHoverbike(5.5) : null);
  if (!veh) {
    showToast('Board or stand next to a GT-Super, Hoverbike, or Mini-Sub to tune!');
    return false;
  }
  if (upgradeEngine) {
    const curTier = veh.engineTier || 1;
    if (curTier >= 3) { showToast('Engine already at MAX Stage III Overdrive!'); return false; }
    const cost = curTier * 3;
    if (state.mode === 'survival' && countItem(BLOCK.EMERALD) < cost) {
      showToast(`Need ${cost} Royal Emeralds to upgrade to Stage ${curTier + 1} Engine!`);
      return false;
    }
    if (state.mode === 'survival') consumeItem(BLOCK.EMERALD, cost);
    veh.engineTier = curTier + 1;
    sfx.levelUp();
    spawnParticles(veh.x - 0.5, veh.y + 0.8, veh.z - 0.5, 0xfacc15, 16);
    showToast(`🔧 Upgraded Vehicle to Stage ${veh.engineTier} Turbo Engine (+${(veh.engineTier - 1) * 18}% Speed)!`);
    return true;
  }
  if (typeof VEHICLE_PAINTS !== 'undefined' && veh.bodyMat) {
    veh.paintIdx = ((veh.paintIdx || 0) + 1) % VEHICLE_PAINTS.length;
    const p = VEHICLE_PAINTS[veh.paintIdx];
    veh.bodyMat.color.setHex(p.body);
    if (veh.glowMat) veh.glowMat.color.setHex(p.glow);
    sfx.craft();
    spawnParticles(veh.x - 0.5, veh.y + 0.8, veh.z - 0.5, p.glow, 14);
    showToast(`🎨 Garage Paint Applied: ${p.name}!`);
    return true;
  }
  return false;
}

function castOrReelFishingRod() {
  if (player.fishing.active) {
    const caught = player.fishing.biteWindow > 0;
    player.fishing.active = false;
    if (typeof fishingBobberMesh !== 'undefined') fishingBobberMesh.visible = false;
    if (typeof fishingLine !== 'undefined') fishingLine.visible = false;
    if (caught) {
      if (typeof sfx.reel === 'function') sfx.reel();
      triggerHaptic([16, 22, 26]);
      grantXP(18);
      const nearAbyss = Math.hypot(player.x - (-24), player.z - 40) < 20;
      if (nearAbyss && countItem(BLOCK.ABYSS_PEARL) === 0) {
        addItemToInventory(BLOCK.ABYSS_PEARL, 1);
        if (typeof triggerStoryEvent === 'function') triggerStoryEvent('dive_abyss_vault');
        showToast('🎣 Caught the legendary Abyssal Resonance Pearl!');
      } else {
        const roll = Math.random();
        if (roll < 0.42) { addItemToInventory(BLOCK.STEAK, 2); showToast('🎣 Caught Fresh Royal Salmon (2× Cooked Fillet)!'); }
        else if (roll < 0.72) { addItemToInventory(BLOCK.GOLDEN_BREAD, 2); showToast('🎣 Reeled in Sunken Supply Crate!'); }
        else if (roll < 0.90) { addItemToInventory(BLOCK.EMERALD, 3); showToast('🎣 Reeled in 3× Sunken Royal Emeralds!'); }
        else { addItemToInventory(BLOCK.DIAMOND, 2); showToast('🎣 JACKPOT! Reeled in 2× Deep-Sea Diamonds!'); }
      }
    } else {
      sfx.placeBlock();
      showToast('Reeled in line — wait for the splash & tug to catch fish!');
    }
    return;
  }
  _rayDir.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  let waterSpot = null;
  for (let d = 1.8; d <= 16.0; d += 0.35) {
    const tx = Math.floor(player.x + _rayDir.x * d);
    const ty = Math.floor(player.y + 1.55 + _rayDir.y * d);
    const tz = Math.floor(player.z + _rayDir.z * d);
    const blk = state.world.getBlock(tx, ty, tz);
    if (blk === BLOCK.WATER) {
      let wy = ty;
      while (wy < WORLD_HEIGHT - 2 && state.world.getBlock(tx, wy + 1, tz) === BLOCK.WATER) wy++;
      waterSpot = { x: tx + 0.5, y: wy + 0.92, z: tz + 0.5 };
      break;
    }
    if (blk === BLOCK.AIR && d >= 2.8 && _rayDir.y <= 0.08 && state.world.getBlock(tx, ty - 1, tz) === BLOCK.WATER) {
      waterSpot = { x: tx + 0.5, y: (ty - 1) + 0.92, z: tz + 0.5 };
      break;
    }
    if (blk !== BLOCK.AIR && ITEM_DEF[blk] && ITEM_DEF[blk].solid) break;
  }
  if (!waterSpot) {
    showToast('Aim at water within 16m and Right-Click to cast Fishing Rod!');
    return;
  }
  player.fishing.active = true;
  player.fishing.x = waterSpot.x; player.fishing.y = waterSpot.y; player.fishing.z = waterSpot.z;
  player.fishing.timer = 1.6 + Math.random() * 1.3;
  player.fishing.biteWindow = 0;
  player.swingTime = 0.24;
  sfx.splash();
  spawnParticles(waterSpot.x - 0.5, waterSpot.y, waterSpot.z - 0.5, 0xbae6fd, 8);
  showToast('🎣 Line cast! Right-Click again as soon as it splashes!');
}

function togglePistonAt(x, y, z) {
  const pKey = `${x},${y},${z}`;
  let pInfo = state.world.pistons.get(pKey);
  if (!pInfo) {
    pInfo = { dx: 0, dy: 1, dz: 0, extended: false };
    state.world.pistons.set(pKey, pInfo);
  }
  const { dx, dy, dz } = pInfo;
  if (!pInfo.extended) {
    let pushLen = 0;
    for (let s = 1; s <= 4; s++) {
      const bx = x + dx * s, by = y + dy * s, bz = z + dz * s;
      if (by < 1 || by >= WORLD_HEIGHT - 1 || bx < -10000 || bx > 10000) {
        showToast('Piston blocked at world limit!'); return;
      }
      const blk = state.world.getBlock(bx, by, bz);
      if (blk === BLOCK.AIR || blk === BLOCK.WATER) { pushLen = s; break; }
      if (blk === BLOCK.BEDROCK || blk === BLOCK.OBSIDIAN || blk === BLOCK.CHEST || blk === BLOCK.NETHER_PORTAL || blk === BLOCK.SANCTUM_PORTAL || blk === BLOCK.ANCIENT_RELIC || blk === BLOCK.PISTON_BASE || blk === BLOCK.PISTON_HEAD) {
        showToast('Piston blocked!'); return;
      }
    }
    if (pushLen === 0) { showToast('Piston push limit (3 blocks) reached'); return; }
    for (let s = pushLen; s >= 2; s--) {
      const prevB = state.world.getBlock(x + dx * (s - 1), y + dy * (s - 1), z + dz * (s - 1));
      state.world.setBlock(x + dx * s, y + dy * s, z + dz * s, prevB);
    }
    state.world.setBlock(x + dx, y + dy, z + dz, BLOCK.PISTON_HEAD);
    pInfo.extended = true;
    sfx.piston();
  } else {
    const hx = x + dx, hy = y + dy, hz = z + dz;
    if (state.world.getBlock(hx, hy, hz) === BLOCK.PISTON_HEAD) {
      const frontX = x + dx * 2, frontY = y + dy * 2, frontZ = z + dz * 2;
      const frontB = state.world.getBlock(frontX, frontY, frontZ);
      const immovable = frontB === BLOCK.AIR || frontB === BLOCK.WATER || frontB === BLOCK.LAVA || frontB === BLOCK.BEDROCK || frontB === BLOCK.OBSIDIAN || frontB === BLOCK.CHEST || frontB === BLOCK.NETHER_PORTAL || frontB === BLOCK.SANCTUM_PORTAL || frontB === BLOCK.ANCIENT_RELIC || frontB === BLOCK.PISTON_BASE || frontB === BLOCK.PISTON_HEAD;
      if (!immovable) {
        state.world.setBlock(hx, hy, hz, frontB);
        state.world.setBlock(frontX, frontY, frontZ, BLOCK.AIR);
      } else {
        state.world.setBlock(hx, hy, hz, BLOCK.AIR);
      }
    }
    pInfo.extended = false;
    sfx.piston();
  }
}

function activateLeverAt(x, y, z) {
  sfx.door();
  const dirs = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
  let triggered = 0;
  for (let i = 0; i < dirs.length; i++) {
    const nx = x + dirs[i][0], ny = y + dirs[i][1], nz = z + dirs[i][2];
    const nb = state.world.getBlock(nx, ny, nz);
    if (nb === BLOCK.REDSTONE_LAMP_OFF) { state.world.setBlock(nx, ny, nz, BLOCK.REDSTONE_LAMP_ON); triggered++; }
    else if (nb === BLOCK.REDSTONE_LAMP_ON) { state.world.setBlock(nx, ny, nz, BLOCK.REDSTONE_LAMP_OFF); triggered++; }
    else if (nb === BLOCK.PISTON_BASE) { togglePistonAt(nx, ny, nz); triggered++; }
    else if (nb === BLOCK.TNT) { state.world.setBlock(nx, ny, nz, BLOCK.AIR); sfx.hiss(); spawnPrimedTNT(nx, ny, nz); triggered++; }
  }
  showToast(triggered > 0 ? `Lever switched (${triggered} powered)` : 'Place next to Lamps, Pistons, or TNT');
  if (state.dimension === 'overworld' && Math.floor(x / CHUNK_SIZE) === -2 && Math.floor(z / CHUNK_SIZE) === -2) {
    discoverMystery('ice_citadel', true);
    if (typeof triggerStoryEvent === 'function') triggerStoryEvent('solve_citadel_puzzle');
  }
}

function handleSecondaryAction() {
  if (!state.started || state.paused || state.invOpen || state.chestOpen || state.tradeOpen || state.atlasOpen || state.chatOpen || state.dead) return;
  sfx.init();
  const sel = state.inventory[state.selectedSlot];
  if (exitVehicle()) return;

  const nearVillager = findAimedMob('villager', 4.5, 0.78);
  if (nearVillager) { openTradeModal(); return; }

  const nearWolf = findAimedMob('wolf', 4.2, 0.78);
  if (nearWolf) {
    const holdingFood = sel && (sel.id === BLOCK.STEAK || sel.id === BLOCK.RAW_BEEF || sel.id === BLOCK.APPLE);
    if (!nearWolf.tamed) {
      const hasTreat = state.mode === 'creative' || holdingFood || countItem(BLOCK.RAW_BEEF) > 0 || countItem(BLOCK.STEAK) > 0;
      if (hasTreat) {
        if (state.mode === 'survival') {
          if (holdingFood) consumeItem(sel.id, 1);
          else if (countItem(BLOCK.STEAK) > 0) consumeItem(BLOCK.STEAK, 1);
          else consumeItem(BLOCK.RAW_BEEF, 1);
        }
        nearWolf.tamed = true; nearWolf.sitting = false;
        if (nearWolf.extra && nearWolf.extra.collar) nearWolf.extra.collar.visible = true;
        sfx.bark();
        unlockAchievement('pack_leader');
        spawnParticles(nearWolf.x - 0.5, nearWolf.y + 0.8, nearWolf.z - 0.5, 0xef4444, 12);
        showToast('Tamed Loyal Wolf Companion! Right-Click to Sit/Follow');
        return;
      } else {
        showToast('Feed Beef, Steak, or Apple to tame Wolf!');
        return;
      }
    } else if (nearWolf.hp < nearWolf.maxHp && holdingFood) {
      if (state.mode === 'survival') consumeItem(sel.id, 1);
      nearWolf.hp = Math.min(nearWolf.maxHp, nearWolf.hp + 6);
      sfx.eat(); sfx.bark();
      spawnParticles(nearWolf.x - 0.5, nearWolf.y + 0.8, nearWolf.z - 0.5, 0x22c55e, 10);
      showToast(`Fed Wolf! HP ${nearWolf.hp}/${nearWolf.maxHp}`);
      return;
    } else {
      nearWolf.sitting = !nearWolf.sitting;
      sfx.bark();
      showToast(nearWolf.sitting ? 'Wolf is now Sitting' : 'Wolf is Following & Protecting You!');
      return;
    }
  }

  const nearChopper = findNearestChopper(4.5);
  if (nearChopper && isLookingToward(nearChopper.x, nearChopper.y + 1.0, nearChopper.z, 0.55)) {
    boardVehicle('chopper', nearChopper); return;
  }

  const nearCar = findNearestCar(4.2);
  if (nearCar && isLookingToward(nearCar.x, nearCar.y + 0.7, nearCar.z, 0.55)) {
    boardVehicle('car', nearCar); return;
  }

  const nearBoat = findNearestBoat(4.6);
  if (nearBoat && isLookingToward(nearBoat.x, nearBoat.y + 0.6, nearBoat.z, 0.55)) {
    boardVehicle('boat', nearBoat); return;
  }
  const nearHb = (typeof findNearestHoverbike === 'function') ? findNearestHoverbike(4.4) : null;
  if (nearHb && isLookingToward(nearHb.x, nearHb.y + 0.7, nearHb.z, 0.55)) {
    boardVehicle('hoverbike', nearHb); return;
  }
  const nearSub = (typeof findNearestMinisub === 'function') ? findNearestMinisub(4.8) : null;
  if (nearSub && isLookingToward(nearSub.x, nearSub.y + 0.8, nearSub.z, 0.55)) {
    boardVehicle('minisub', nearSub); return;
  }

  if (sel && sel.id === BLOCK.BOW) { shootArrow(); return; }
  if (sel && sel.id === BLOCK.AEGIS_SHIELD) {
    if (player.shieldCd > 0) {
      showToast(`🛡️ Aegis Shield recharging (${player.shieldCd.toFixed(2)}s)`);
      return;
    }
    player.shieldTimer = 0.95;
    player.parryWindow = 0.34;
    player.shieldCd = 0.75;
    player.swingTime = 0.22;
    sfx.door();
    showToast('🛡️ Royal Aegis Shield Raised! (0.34s Perfect Parry Window)');
    return;
  }
  if (sel && sel.id === BLOCK.FISHING_ROD) { castOrReelFishingRod(); return; }
  if (sel && sel.id === BLOCK.SPEED_ELIXIR) {
    state.speedBuffTimer = 45;
    if (state.mode === 'survival') consumeItem(BLOCK.SPEED_ELIXIR, 1);
    sfx.wishingChime();
    spawnParticles(player.x - 0.5, player.y + 1.0, player.z - 0.5, 0x38bdf8, 16);
    showToast('⚡ Swiftness & Night-Vision Elixir Active (45s)!');
    return;
  }
  if (sel && sel.id === BLOCK.HOVERBIKE_SPAWNER) {
    const h2 = raycastVoxel(6.5);
    const sx = h2 ? h2.placeX + 0.5 : player.x - Math.sin(player.yaw) * 3.0;
    const sz = h2 ? h2.placeZ + 0.5 : player.z - Math.cos(player.yaw) * 3.0;
    const sy = h2 ? h2.placeY + 0.2 : player.y + 0.2;
    spawnHoverbike(sx, sy, sz, 0x0ea5e9);
    if (state.mode === 'survival') consumeItem(BLOCK.HOVERBIKE_SPAWNER, 1);
    sfx.nitro(); showToast('Deployed All-Terrain Neon Hoverbike!');
    return;
  }
  if (sel && sel.id === BLOCK.MINISUB_SPAWNER) {
    const h2 = raycastVoxel(7.5);
    const sx = h2 ? h2.placeX + 0.5 : player.x - Math.sin(player.yaw) * 3.5;
    const sz = h2 ? h2.placeZ + 0.5 : player.z - Math.cos(player.yaw) * 3.5;
    const sy = h2 ? h2.placeY + 0.2 : SEA_LEVEL + 0.2;
    spawnMinisub(sx, sy, sz);
    if (state.mode === 'survival') consumeItem(BLOCK.MINISUB_SPAWNER, 1);
    sfx.splash(); showToast('Launched Deep-Sea Mini-Sub!');
    return;
  }
  if (sel && sel.id === BLOCK.ENCHANTED_TRIDENT) { throwTrident(); return; }
  if (sel && sel.id === BLOCK.ROCKET_LAUNCHER) { fireRocket(); return; }
  if (sel && sel.id === BLOCK.GRAPPLING_HOOK) {
    const gHit = raycastVoxel(32.0);
    if (gHit) {
      player.grapple.active = true;
      player.grapple.tx = gHit.x + 0.5;
      player.grapple.ty = gHit.y + 0.6;
      player.grapple.tz = gHit.z + 0.5;
      player.grapple.timer = 1.35;
      player.fallStartY = player.y;
      player.swingTime = 0.22;
      sfx.grapple();
      spawnParticles(gHit.x, gHit.y, gHit.z, 0x38bdf8, 8);
      showToast('Grappling Hook Anchored!');
    } else {
      showToast('Aim at a block within 32m to grapple');
    }
    return;
  }
  if (sel && sel.id === BLOCK.CAR_SPAWNER) {
    const h2 = raycastVoxel(5.5);
    if (h2) {
      spawnCar(h2.placeX + 0.5, h2.placeY + 0.1, h2.placeZ + 0.5, 0x0ea5e9);
      if (state.mode === 'survival') consumeItem(BLOCK.CAR_SPAWNER, 1);
      sfx.placeBlock(); showToast('Spawned GT-Super Sports Car!');
    }
    return;
  }
  if (sel && sel.id === BLOCK.CHOPPER_SPAWNER) {
    const h2 = raycastVoxel(5.5);
    if (h2) {
      spawnChopper(h2.placeX + 0.5, h2.placeY + 0.1, h2.placeZ + 0.5);
      if (state.mode === 'survival') consumeItem(BLOCK.CHOPPER_SPAWNER, 1);
      sfx.nitro(); showToast('Deployed Royal Voxel Chopper!');
    }
    return;
  }
  if (sel && sel.id === BLOCK.SPEEDBOAT_SPAWNER) {
    const h2 = raycastVoxel(7.5);
    const sx = h2 ? h2.placeX + 0.5 : player.x - Math.sin(player.yaw) * 3.5;
    const sz = h2 ? h2.placeZ + 0.5 : player.z - Math.cos(player.yaw) * 3.5;
    const sy = h2 ? h2.placeY + 0.2 : SEA_LEVEL + 0.2;
    spawnBoat(sx, sy, sz);
    if (state.mode === 'survival') consumeItem(BLOCK.SPEEDBOAT_SPAWNER, 1);
    sfx.placeBlock(); showToast('Launched Hydro-Jet Speedboat!');
    return;
  }

  const hit = raycastVoxel(5.5);
  if (hit) {
    if (hit.block === BLOCK.CRAFTING_TABLE) { openInventory('craft'); return; }
    if (hit.block === BLOCK.FURNACE) { openInventory('smelt'); return; }
    if (hit.block === BLOCK.CHEST) {
      if (state.dimension === 'overworld' && typeof triggerStoryEvent === 'function') {
        if (hit.x === 42 && hit.z === 21) triggerStoryEvent('collect_key');
        else if (hit.x === -24 && hit.z === -28) triggerStoryEvent('solve_citadel_puzzle');
        else if (hit.x === -26 && hit.z === 40) triggerStoryEvent('dive_abyss_vault');
      }
      openChestModal(`${hit.x},${hit.y},${hit.z}`); return;
    }
    if (hit.block === BLOCK.DOOR_CLOSED || hit.block === BLOCK.DOOR_OPEN) {
      const nextDoor = hit.block === BLOCK.DOOR_CLOSED ? BLOCK.DOOR_OPEN : BLOCK.DOOR_CLOSED;
      state.world.setBlock(hit.x, hit.y, hit.z, nextDoor);
      if (state.world.getBlock(hit.x, hit.y + 1, hit.z) === hit.block) state.world.setBlock(hit.x, hit.y + 1, hit.z, nextDoor);
      if (state.world.getBlock(hit.x, hit.y - 1, hit.z) === hit.block) state.world.setBlock(hit.x, hit.y - 1, hit.z, nextDoor);
      sfx.door(); return;
    }
    if (hit.block === BLOCK.REDSTONE_LAMP_OFF) { state.world.setBlock(hit.x, hit.y, hit.z, BLOCK.REDSTONE_LAMP_ON); sfx.door(); return; }
    if (hit.block === BLOCK.REDSTONE_LAMP_ON) { state.world.setBlock(hit.x, hit.y, hit.z, BLOCK.REDSTONE_LAMP_OFF); sfx.door(); return; }
    if (hit.block === BLOCK.PISTON_BASE) { togglePistonAt(hit.x, hit.y, hit.z); return; }
    if (hit.block === BLOCK.PISTON_HEAD) {
      for (const [pk, pv] of state.world.pistons.entries()) {
        const [px0, py0, pz0] = pk.split(',').map(Number);
        if (px0 + pv.dx === hit.x && py0 + pv.dy === hit.y && pz0 + pv.dz === hit.z) {
          togglePistonAt(px0, py0, pz0); break;
        }
      }
      return;
    }
    if (hit.block === BLOCK.LEVER) { activateLeverAt(hit.x, hit.y, hit.z); return; }
    if (hit.block === BLOCK.NETHER_PORTAL) { switchDimension(state.dimension === 'nether' ? 'overworld' : 'nether'); return; }
    if (hit.block === BLOCK.SANCTUM_PORTAL) {
      if (state.dimension === 'overworld' && state.gameStyle === 'story' && !state.portalActivated) {
        if (countItem(BLOCK.RIFT_KEY) > 0 || state.mode === 'creative') {
          state.portalActivated = true;
          if (typeof strikeLightning === 'function') strikeLightning(hit.x + 0.5, hit.y, hit.z + 0.5, false);
          spawnParticles(hit.x, hit.y + 0.5, hit.z, 0x22d3ee, 18);
          spawnParticles(hit.x, hit.y + 0.8, hit.z, 0xfacc15, 14);
          if (typeof sfx !== 'undefined') sfx.wishingChime();
          if (typeof triggerStoryEvent === 'function') triggerStoryEvent('activate_portal');
          showToast('Echo Rift Portal Activated! Right-Click again to cross into The Echo Sanctum!');
        } else {
          if (typeof sfx !== 'undefined') sfx.whisperBell();
          showToast('Portal Sealed! Recover the Ancient Rift Key at Bunker Echo-09 first (Follow Gold Map Arrow)');
        }
        return;
      }
      switchDimension(state.dimension === 'sanctum' ? 'overworld' : 'sanctum'); return;
    }
    if (hit.block === BLOCK.ANCIENT_RELIC) { inspectRelicAt(hit.x, hit.y, hit.z); return; }
    if (hit.block === BLOCK.BED) {
      if (state.dimension !== 'overworld') { showToast('You can only sleep in the Overworld!'); return; }
      state.spawnPoint = { x: hit.x + 0.5, y: hit.y + 1.1, z: hit.z + 0.5 };
      state.timeOfDay = 0.125; state.dayCount++; player.hp = player.maxHp;
      sfx.craft(); renderVitals(); showToast('Slept until 09:00 morning · Respawn set!'); return;
    }
    if (hit.block === BLOCK.TNT) {
      state.world.setBlock(hit.x, hit.y, hit.z, BLOCK.AIR); sfx.hiss();
      spawnPrimedTNT(hit.x, hit.y, hit.z); showToast('TNT Ignited!'); return;
    }
  }

  if (sel && ITEM_DEF[sel.id] && ITEM_DEF[sel.id].food) {
    if (state.mode === 'survival' && (player.food < player.maxFood || player.hp < player.maxHp)) {
      const def = ITEM_DEF[sel.id];
      player.food = Math.min(player.maxFood, player.food + def.food);
      player.hp = Math.min(player.maxHp, player.hp + def.heal);
      consumeItem(sel.id, 1); sfx.eat(); renderVitals(); showToast(`Ate ${def.name}`); return;
    }
  }

  if (sel && sel.id === BLOCK.RIFT_KEY) {
    showToast(state.portalActivated ? 'Echo Rift Portal is already activated! Right-Click the portal to enter.' : 'Ancient Rift Key — Right-Click the Echo Rift Portal at Stonehenge (-24, -12)!');
    return;
  }

  if (hit && sel && ITEM_DEF[sel.id] && !ITEM_DEF[sel.id].isItem) {
    const { placeX: px, placeY: py, placeZ: pz } = hit;
    if (py < 1 || py >= WORLD_HEIGHT) return;
    const existing = state.world.getBlock(px, py, pz);
    if (existing !== BLOCK.AIR && existing !== BLOCK.WATER && existing !== BLOCK.LAVA && existing !== BLOCK.TALL_GRASS) return;
    const inPlayer = (px + 1 > player.x - 0.29 && px < player.x + 0.29 && pz + 1 > player.z - 0.29 && pz < player.z + 0.29 && py + 1 > player.y && py < player.y + 1.72);
    if (inPlayer && ITEM_DEF[sel.id].solid) return;
    if (sel.id === BLOCK.PISTON_BASE) {
      _rayDir.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
      let dx = 0, dy = 0, dz = 0;
      if (Math.abs(_rayDir.y) > 0.65) dy = _rayDir.y < 0 ? 1 : -1;
      else if (Math.abs(_rayDir.x) > Math.abs(_rayDir.z)) dx = Math.sign(_rayDir.x);
      else dz = Math.sign(_rayDir.z);
      state.world.pistons.set(`${px},${py},${pz}`, { dx, dy, dz, extended: false });
    }
    state.world.setBlock(px, py, pz, sel.id);
    if (state.mode === 'survival') consumeItem(sel.id, 1);
    sfx.placeBlock(); player.swingTime = 0.22;
  }
}

function handlePickBlock() {
  const hit = raycastVoxel(6.5);
  if (!hit) return;
  let pickId = hit.block;
  if (pickId === BLOCK.DOOR_OPEN) pickId = BLOCK.DOOR_CLOSED;
  else if (pickId === BLOCK.REDSTONE_LAMP_ON) pickId = BLOCK.REDSTONE_LAMP_OFF;
  else if (pickId === BLOCK.PISTON_HEAD) pickId = BLOCK.PISTON_BASE;
  if (!ITEM_DEF[pickId] || pickId === BLOCK.BEDROCK || pickId === BLOCK.WATER || pickId === BLOCK.LAVA) return;
  for (let i = 0; i < 9; i++) {
    if (state.inventory[i] && state.inventory[i].id === pickId) {
      state.selectedSlot = i; renderHotbar(); sfx.placeBlock(); return;
    }
  }
  for (let i = 9; i < 36; i++) {
    if (state.inventory[i] && state.inventory[i].id === pickId) {
      const tmp = state.inventory[state.selectedSlot];
      state.inventory[state.selectedSlot] = state.inventory[i];
      state.inventory[i] = tmp;
      renderHotbar(); sfx.placeBlock(); return;
    }
  }
  if (state.mode === 'creative') {
    const isTool = ITEM_DEF[pickId].toolType || ITEM_DEF[pickId].armorVal;
    state.inventory[state.selectedSlot] = { id: pickId, count: isTool ? 1 : 64 };
    renderHotbar(); sfx.placeBlock();
  }
}
