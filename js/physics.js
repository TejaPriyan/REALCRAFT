'use strict';

/* =========================================================================
   14. PHYSICS, VEHICLES, CHOPPER, GLIDER, ARROWS, MOBS, TNT & SKY
   ========================================================================= */
function collidesFootprint(nx, y, nz, r) {
  const minX = Math.floor(nx - r), maxX = Math.floor(nx + r);
  const minZ = Math.floor(nz - r), maxZ = Math.floor(nz + r);
  const iy = Math.floor(y);
  for (let x = minX; x <= maxX; x++) for (let z = minZ; z <= maxZ; z++) {
    if (state.world.isSolid(x, iy, z)) return true;
  }
  return false;
}

function collidesPlayer(nx, ny, nz) {
  const r = 0.29, h = 1.72;
  const minX = Math.floor(nx - r), maxX = Math.floor(nx + r), minY = Math.floor(ny), maxY = Math.floor(ny + h), minZ = Math.floor(nz - r), maxZ = Math.floor(nz + r);
  for (let x = minX; x <= maxX; x++) for (let y = minY; y <= maxY; y++) for (let z = minZ; z <= maxZ; z++) {
    if (state.world.isSolid(x, y, z)) return true;
  }
  return false;
}

let lightSortTimer = 0, turretFireTimer = 0, chHitTimer = null;
function flashCrosshairHit() {
  const ch = document.getElementById('crosshair');
  if (!ch) return;
  ch.classList.add('hit');
  clearTimeout(chHitTimer);
  chHitTimer = setTimeout(() => ch.classList.remove('hit'), 150);
}

function triggerTacticalDash() {
  if (!state.started || state.paused || state.invOpen || state.chestOpen || state.tradeOpen || state.atlasOpen || state.chatOpen || state.dead) return false;
  if (state.drivingCar || state.pilotingChopper || state.drivingBoat || state.drivingHoverbike || state.drivingMinisub) return false;
  if (player.dashCd > 0) return false;
  const keyFwd = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0);
  const keyStr = (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0);
  const fwd = keyFwd !== 0 ? keyFwd : -(state.joyY || 0);
  const str = keyStr !== 0 ? keyStr : (state.joyX || 0);
  const sinY = Math.sin(player.yaw), cosY = Math.cos(player.yaw);
  let dx = -sinY * fwd + cosY * str;
  let dz = -cosY * fwd - sinY * str;
  const len = Math.hypot(dx, dz);
  if (len > 0.05) { dx /= len; dz /= len; }
  else { dx = -sinY; dz = -cosY; }
  player.dashCd = 1.35;
  player.dashTimer = 0.22;
  player.dashVx = dx * 17.5;
  player.dashVz = dz * 17.5;
  player.vx = player.dashVx;
  player.vz = player.dashVz;
  if (player.onGround) player.vy = Math.max(player.vy, 2.2);
  player.gliding = false;
  player.fallStartY = player.y;
  if (typeof sfx.dash === 'function') sfx.dash();
  triggerHaptic(14);
  spawnParticles(player.x - 0.5, player.y + 0.5, player.z - 0.5, 0x38bdf8, 8);
  return true;
}

function updateVehicles(dt, isNight) {
  const uiFree = !state.paused && !state.invOpen && !state.chestOpen && !state.tradeOpen && !state.atlasOpen && !state.chatOpen;
  const isBraking = !!keys['KeyS'] || (state.joyY || 0) > 0.2;
  for (let i = 0; i < cars.length; i++) {
    const car = cars[i];
    const isDriven = state.drivingCar === car;
    const engMult = 1 + ((car.engineTier || 1) - 1) * 0.18;
    const joyFwd = Math.abs(state.joyY || 0) > 0.08 ? -state.joyY : 0;
    const joyStr = Math.abs(state.joyX || 0) > 0.08 ? state.joyX : 0;
    const usingNitro = isDriven && uiFree && (keys['ShiftLeft'] || keys['ShiftRight'] || state.joySprint) && car.nitro > 1 && (!!keys['KeyW'] || joyFwd > 0.2);
    const jumpHeldNow = (typeof isJumpHeld === 'function') ? isJumpHeld() : !!keys['Space'];
    const isDrifting = isDriven && uiFree && jumpHeldNow && Math.abs(car.speed) > 6;

    if (usingNitro) {
      car.nitro = Math.max(0, car.nitro - 34 * dt);
      if (Math.random() < 0.25) sfx.nitro();
    } else {
      car.nitro = Math.min(100, car.nitro + 18 * dt);
    }

    if (isDriven && uiFree) {
      const kThr = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0);
      const kSteer = (keys['KeyA'] ? 1 : 0) - (keys['KeyD'] ? 1 : 0);
      const throttle = kThr !== 0 ? kThr : joyFwd;
      const steer = kSteer !== 0 ? kSteer : -joyStr;
      const accel = (usingNitro ? 40 : 23) * engMult;
      const maxSpd = (usingNitro ? 33 : 21) * engMult;
      if (throttle !== 0) car.speed += throttle * accel * dt;
      else car.speed *= Math.pow(isDrifting ? 0.35 : 0.16, dt);
      car.speed = Math.max(-10, Math.min(maxSpd, car.speed));
      if (Math.abs(car.speed) > 0.3) car.yaw += steer * (isDrifting ? 3.2 : 2.2) * dt * Math.sign(car.speed);
      const targetDrift = isDrifting ? steer * 0.32 : 0;
      car.driftAngle += (targetDrift - car.driftAngle) * Math.min(1, dt * 10);
    } else {
      car.speed *= Math.pow(0.15, dt);
      car.driftAngle *= Math.pow(0.05, dt);
    }

    const dx = Math.sin(car.yaw) * car.speed * dt;
    const dz = Math.cos(car.yaw) * car.speed * dt;
    const nx = car.x + dx, nz = car.z + dz;
    const blockedLow = collidesFootprint(nx, car.y + 0.3, nz, 0.72);
    const blockedHigh = collidesFootprint(nx, car.y + 1.3, nz, 0.72);
    const blockedHead = collidesFootprint(nx, car.y + 2.25, nz, 0.72);
    if (!blockedLow) { car.x = nx; car.z = nz; }
    else if (!blockedHigh && !blockedHead) { car.x = nx; car.z = nz; car.y += 1.02; }
    else { car.speed *= -0.3; }

    car.vy = Math.max(-28, car.vy - 22 * dt);
    const ny = Math.max(1, car.y + car.vy * dt);
    if (!collidesFootprint(car.x, ny, car.z, 0.65)) { car.y = ny; }
    else { car.vy = 0; car.y = Math.floor(ny) + 1; }

    car.mesh.position.set(car.x, car.y, car.z);
    car.mesh.rotation.y = car.yaw + car.driftAngle;
    car.wheels.forEach(w => w.rotation.x += car.speed * dt * 2.4);

    const lightsOn = isNight || isDriven;
    car.headLight.intensity = lightsOn ? (isNight ? 1.8 : 0.7) : 0;
    car.headlights.forEach(hl => hl.material.color.setHex(lightsOn ? 0xffffff : 0x94a3b8));
    car.taillights.forEach(tl => tl.material.color.setHex(isDriven && isBraking ? 0xff1e1e : 0x991b1b));
    car.nitroFlames.forEach(fl => { fl.visible = usingNitro; if (usingNitro) fl.scale.set(1, 0.75 + Math.random() * 0.5, 1); });

    if (isDriven && usingNitro && Math.random() < 0.6) {
      spawnParticles(car.x - Math.sin(car.yaw) * 2.0 - 0.5, car.y + 0.1, car.z - Math.cos(car.yaw) * 2.0 - 0.5, 0x38bdf8, 1);
    } else if (isDriven && isDrifting && Math.random() < 0.5) {
      spawnParticles(car.x - Math.sin(car.yaw) * 1.6 - 0.5, car.y, car.z - Math.cos(car.yaw) * 1.6 - 0.5, 0xf8fafc, 1);
      if (car.y >= SEA_LEVEL + 0.5 && typeof spawnGroundDecal === 'function') {
        spawnGroundDecal(car.x - Math.sin(car.yaw) * 1.15, car.y, car.z - Math.cos(car.yaw) * 1.15, car.yaw + car.driftAngle, true);
      }
    }
  }

  for (let i = 0; i < choppers.length; i++) {
    const ch = choppers[i];
    const isPiloted = state.pilotingChopper === ch;
    const targetRotor = isPiloted ? 28 : 0;
    ch.rotorSpeed += (targetRotor - ch.rotorSpeed) * Math.min(1, dt * 3.2);
    ch.mainRotor.rotation.y += ch.rotorSpeed * dt;
    ch.tailRotor.rotation.x += ch.rotorSpeed * 1.3 * dt;

    if (isPiloted && uiFree) {
      const kThr = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0);
      const kTurn = (keys['KeyA'] ? 1 : 0) - (keys['KeyD'] ? 1 : 0);
      const thrust = kThr !== 0 ? kThr : (Math.abs(state.joyY || 0) > 0.08 ? -state.joyY : 0);
      const yawTurn = kTurn !== 0 ? kTurn : (Math.abs(state.joyX || 0) > 0.08 ? -state.joyX : 0);
      const climbUp = (typeof isJumpHeld === 'function') ? isJumpHeld() : !!keys['Space'];
      const climbDn = (typeof isCrouchHeld === 'function') ? isCrouchHeld() : !!keys['KeyC'];
      const climb = (climbUp ? 1 : 0) - (climbDn ? 1 : 0);
      ch.yaw += yawTurn * 1.85 * dt;
      ch.vx += Math.sin(ch.yaw) * thrust * 24 * dt;
      ch.vz += Math.cos(ch.yaw) * thrust * 24 * dt;
      ch.vy += climb * 16 * dt;
      ch.pitchTilt += (thrust * 0.20 - ch.pitchTilt) * Math.min(1, dt * 6);
      ch.rollTilt += (-yawTurn * 0.24 - ch.rollTilt) * Math.min(1, dt * 6);
    } else {
      ch.pitchTilt *= Math.pow(0.05, dt);
      ch.rollTilt *= Math.pow(0.05, dt);
      ch.vy -= 9.5 * dt;
    }

    ch.vx *= Math.pow(0.24, dt);
    ch.vz *= Math.pow(0.24, dt);
    ch.vy *= Math.pow(isPiloted ? 0.14 : 0.65, dt);

    const nx = ch.x + ch.vx * dt, nz = ch.z + ch.vz * dt;
    const blockedH = collidesFootprint(nx, ch.y + 0.55, nz, 0.75) || collidesFootprint(nx, ch.y + 1.55, nz, 0.75);
    if (!blockedH) { ch.x = nx; ch.z = nz; }
    else { ch.vx *= -0.25; ch.vz *= -0.25; }

    let floorY = 1.0;
    const fx = Math.floor(ch.x), fz = Math.floor(ch.z);
    for (let y = Math.min(WORLD_HEIGHT - 1, Math.floor(ch.y + 0.35)); y >= 1; y--) {
      const blk = state.world.getBlock(fx, y, fz);
      if (blk === BLOCK.WATER) { floorY = Math.max(floorY, y + 1.05); break; }
      if (state.world.isSolid(fx, y, fz)) { floorY = Math.max(floorY, y + 1); break; }
    }
    let ny = Math.max(1.0, Math.min(WORLD_HEIGHT + 24, ch.y + ch.vy * dt));
    if (ch.vy > 0 && collidesFootprint(ch.x, ny + 2.15, ch.z, 0.7)) {
      ch.vy = 0;
      ny = ch.y;
    }
    if (ny <= floorY) { ch.y = floorY; ch.vy = Math.max(0, ch.vy); }
    else { ch.y = ny; }

    ch.mesh.position.set(ch.x, ch.y, ch.z);
    ch.mesh.rotation.order = 'YXZ';
    ch.mesh.rotation.y = ch.yaw;
    ch.mesh.rotation.x = ch.pitchTilt;
    ch.mesh.rotation.z = ch.rollTilt;
  }

  for (let i = 0; i < boats.length; i++) {
    const b = boats[i];
    const isDriven = state.drivingBoat === b;
    const bfx = Math.floor(b.x), bfz = Math.floor(b.z);
    const inWater = state.world.getBlock(bfx, Math.floor(b.y - 0.15), bfz) === BLOCK.WATER ||
      state.world.getBlock(bfx, Math.floor(b.y + 0.15), bfz) === BLOCK.WATER;
    const boost = isDriven && uiFree && (keys['ShiftLeft'] || keys['ShiftRight'] || state.joySprint) && (!!keys['KeyW'] || -(state.joyY || 0) > 0.2);
    if (isDriven && uiFree) {
      const kThr = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0);
      const kSteer = (keys['KeyA'] ? 1 : 0) - (keys['KeyD'] ? 1 : 0);
      const throttle = kThr !== 0 ? kThr : (Math.abs(state.joyY || 0) > 0.08 ? -state.joyY : 0);
      const steer = kSteer !== 0 ? kSteer : (Math.abs(state.joyX || 0) > 0.08 ? -state.joyX : 0);
      const accel = inWater ? (boost ? 38 : 24) : 9;
      const maxSpd = inWater ? (boost ? 34 : 23) : 5;
      if (throttle !== 0) b.speed += throttle * accel * dt;
      else b.speed *= Math.pow(0.22, dt);
      b.speed = Math.max(-9, Math.min(maxSpd, b.speed));
      if (Math.abs(b.speed) > 0.25) b.yaw += steer * 2.4 * dt * Math.sign(b.speed);
    } else {
      b.speed *= Math.pow(0.18, dt);
    }
    const dx = Math.sin(b.yaw) * b.speed * dt, dz = Math.cos(b.yaw) * b.speed * dt;
    if (!collidesFootprint(b.x + dx, b.y + 0.35, b.z + dz, 0.68)) { b.x += dx; b.z += dz; }
    else { b.speed *= -0.25; }
    if (inWater) {
      const waveY = SEA_LEVEL + 0.05 + Math.sin(postUniforms.uTime.value * 2.8 + b.x * 0.4) * 0.06;
      b.y += (waveY - b.y) * Math.min(1, dt * 8);
      b.vy = 0;
    } else {
      b.vy -= 22 * dt;
      const ny = b.y + b.vy * dt;
      if (!state.world.isSolid(Math.floor(b.x), Math.floor(ny), Math.floor(b.z))) b.y = ny;
      else { b.vy = 0; b.y = Math.floor(ny) + 1; }
    }
    b.mesh.position.set(b.x, b.y, b.z);
    b.mesh.rotation.set(isDriven ? -b.speed * 0.008 : 0, b.yaw, 0);
    b.prop.rotation.z += (Math.abs(b.speed) * 1.4 + (isDriven ? 4 : 0)) * dt;
    if (isDriven && inWater && Math.abs(b.speed) > 4 && Math.random() < 0.6) {
      spawnParticles(b.x - Math.sin(b.yaw) * 2.1 - 0.5, b.y + 0.1, b.z - Math.cos(b.yaw) * 2.1 - 0.5, 0xbae6fd, 1);
    }
  }

  if (typeof hoverbikes !== 'undefined') {
    for (let i = 0; i < hoverbikes.length; i++) {
      const hb = hoverbikes[i];
      const isDriven = state.drivingHoverbike === hb;
      const engMult = 1 + ((hb.engineTier || 1) - 1) * 0.18;
      const joyFwd = Math.abs(state.joyY || 0) > 0.08 ? -state.joyY : 0;
      const joyStr = Math.abs(state.joyX || 0) > 0.08 ? state.joyX : 0;
      const boost = isDriven && uiFree && (keys['ShiftLeft'] || keys['ShiftRight'] || state.joySprint) && hb.nitro > 1 && (!!keys['KeyW'] || joyFwd > 0.2);
      if (boost) {
        hb.nitro = Math.max(0, hb.nitro - 30 * dt);
        if (Math.random() < 0.25) sfx.nitro();
      } else {
        hb.nitro = Math.min(100, hb.nitro + 22 * dt);
      }
      let steer = 0;
      if (isDriven && uiFree) {
        const kThr = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0);
        const kSteer = (keys['KeyA'] ? 1 : 0) - (keys['KeyD'] ? 1 : 0);
        const throttle = kThr !== 0 ? kThr : joyFwd;
        steer = kSteer !== 0 ? kSteer : -joyStr;
        const accel = (boost ? 38 : 25) * engMult;
        const maxSpd = (boost ? 32 : 22) * engMult;
        if (throttle !== 0) hb.speed += throttle * accel * dt;
        else hb.speed *= Math.pow(0.22, dt);
        hb.speed = Math.max(-10, Math.min(maxSpd, hb.speed));
        if (Math.abs(hb.speed) > 0.25) hb.yaw += steer * 2.6 * dt * Math.sign(hb.speed);
      } else {
        hb.speed *= Math.pow(0.16, dt);
      }
      hb.rollTilt = (hb.rollTilt || 0) + ((-steer * 0.26) - (hb.rollTilt || 0)) * Math.min(1, dt * 8);

      const dx = Math.sin(hb.yaw) * hb.speed * dt, dz = Math.cos(hb.yaw) * hb.speed * dt;
      const nx = hb.x + dx, nz = hb.z + dz;
      if (!collidesFootprint(nx, hb.y + 0.45, nz, 0.56)) { hb.x = nx; hb.z = nz; }
      else if (!collidesFootprint(nx, hb.y + 1.45, nz, 0.56)) { hb.x = nx; hb.z = nz; hb.y += 1.02; }
      else { hb.speed *= -0.25; }

      let surfY = 1.0;
      const fx = Math.floor(hb.x), fz = Math.floor(hb.z);
      for (let y = Math.min(WORLD_HEIGHT - 1, Math.floor(hb.y + 1.1)); y >= 1; y--) {
        const blk = state.world.getBlock(fx, y, fz);
        if (blk === BLOCK.WATER || state.world.isSolid(fx, y, fz)) { surfY = y + 1.0; break; }
      }
      const hoverTarget = surfY + 0.35 + Math.sin(postUniforms.uTime.value * 4.2 + i) * 0.06;
      if (hb.y <= hoverTarget + 0.85) {
        hb.y += (hoverTarget - hb.y) * Math.min(1, dt * 10);
        hb.vy = 0;
      } else {
        hb.vy = Math.max(-22, (hb.vy || 0) - 18 * dt);
        hb.y = Math.max(surfY + 0.15, hb.y + hb.vy * dt);
      }
      hb.mesh.position.set(hb.x, hb.y, hb.z);
      hb.mesh.rotation.order = 'YXZ';
      hb.mesh.rotation.set(isDriven ? -hb.speed * 0.006 : 0, hb.yaw, hb.rollTilt);
      if (hb.thruster) {
        hb.thruster.visible = isDriven && (Math.abs(hb.speed) > 2.5 || boost);
        if (hb.thruster.visible) hb.thruster.scale.set(1, 0.75 + Math.random() * 0.5, 1);
      }
      if (isDriven && Math.abs(hb.speed) > 5 && Math.random() < 0.45) {
        spawnParticles(hb.x - Math.sin(hb.yaw) * 1.6 - 0.5, hb.y + 0.15, hb.z - Math.cos(hb.yaw) * 1.6 - 0.5, 0x22d3ee, 1);
      }
    }
  }

  if (typeof minisubs !== 'undefined') {
    for (let i = 0; i < minisubs.length; i++) {
      const sub = minisubs[i];
      const isDriven = state.drivingMinisub === sub;
      const engMult = 1 + ((sub.engineTier || 1) - 1) * 0.18;
      const sfxX = Math.floor(sub.x), sfxZ = Math.floor(sub.z);
      const inWater = state.world.getBlock(sfxX, Math.floor(sub.y + 0.35), sfxZ) === BLOCK.WATER ||
        state.world.getBlock(sfxX, Math.floor(sub.y - 0.15), sfxZ) === BLOCK.WATER;
      if (isDriven && uiFree) {
        const kThr = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0);
        const kSteer = (keys['KeyA'] ? 1 : 0) - (keys['KeyD'] ? 1 : 0);
        const throttle = kThr !== 0 ? kThr : (Math.abs(state.joyY || 0) > 0.08 ? -state.joyY : 0);
        const steer = kSteer !== 0 ? kSteer : (Math.abs(state.joyX || 0) > 0.08 ? -state.joyX : 0);
        const climbUp = (typeof isJumpHeld === 'function') ? isJumpHeld() : !!keys['Space'];
        const climbDn = (typeof isCrouchHeld === 'function') ? isCrouchHeld() : !!keys['KeyC'];
        const climb = (climbUp ? 1 : 0) - (climbDn ? 1 : 0);
        const accel = (inWater ? 22 : 7) * engMult;
        const maxSpd = (inWater ? 19 : 4.5) * engMult;
        if (throttle !== 0) sub.speed += throttle * accel * dt;
        else sub.speed *= Math.pow(0.20, dt);
        sub.speed = Math.max(-8, Math.min(maxSpd, sub.speed));
        if (Math.abs(sub.speed) > 0.2) sub.yaw += steer * 2.1 * dt * Math.sign(sub.speed || 1);
        if (inWater) {
          sub.vy += (climb * 7.5 - sub.vy) * Math.min(1, dt * 6);
          if (sub.y >= SEA_LEVEL + 0.18 && sub.vy > 0) sub.vy = 0;
        } else {
          sub.vy -= 18 * dt;
        }
      } else {
        sub.speed *= Math.pow(0.16, dt);
        if (inWater) sub.vy *= Math.pow(0.08, dt);
        else sub.vy -= 18 * dt;
      }
      const dx = Math.sin(sub.yaw) * sub.speed * dt, dz = Math.cos(sub.yaw) * sub.speed * dt;
      if (!collidesFootprint(sub.x + dx, sub.y + 0.45, sub.z + dz, 0.72)) { sub.x += dx; sub.z += dz; }
      else { sub.speed *= -0.25; }
      const ny = Math.max(1.5, sub.y + sub.vy * dt);
      if (sub.vy < 0) {
        if (!collidesFootprint(sub.x, ny, sub.z, 0.70)) sub.y = ny;
        else { sub.y = Math.floor(ny) + 1; sub.vy = 0; }
      } else {
        if (!collidesFootprint(sub.x, ny + 1.55, sub.z, 0.70)) sub.y = inWater ? Math.min(SEA_LEVEL + 0.2, ny) : ny;
        else sub.vy = 0;
      }
      sub.mesh.position.set(sub.x, sub.y, sub.z);
      sub.mesh.rotation.set(isDriven ? -sub.vy * 0.03 : 0, sub.yaw, 0);
      if (sub.prop) sub.prop.rotation.z += (Math.abs(sub.speed) * 1.8 + (isDriven ? 4.5 : 0)) * dt;
      if (sub.subLight) sub.subLight.intensity = isDriven ? 2.2 : (isNight ? 0.75 : 0);
      if (isDriven && inWater && Math.abs(sub.speed) > 2.5 && Math.random() < 0.45) {
        spawnParticles(sub.x - Math.sin(sub.yaw) * 1.7 - 0.5, sub.y + 0.5, sub.z - Math.cos(sub.yaw) * 1.7 - 0.5, 0xe0f2fe, 1);
      }
    }
  }
}

function wrapAnglePi(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function updateVehicleCamera(veh, kind, dt, movingSpeed) {
  if (keys['ArrowLeft']) { player.vehLookOffset += 2.0 * dt; state.vehLookIdle = 0; }
  if (keys['ArrowRight']) { player.vehLookOffset -= 2.0 * dt; state.vehLookIdle = 0; }
  state.vehLookIdle = (state.vehLookIdle || 0) + dt;
  if (state.vehLookIdle > 1.35 && Math.abs(movingSpeed) > 2.2) {
    player.vehLookOffset *= Math.pow(0.06, dt);
    if (Math.abs(player.vehLookOffset) < 0.004) player.vehLookOffset = 0;
  }

  const targetYaw = veh.yaw + (kind === 'car' ? (veh.driftAngle || 0) * 0.35 : 0);
  const diff = wrapAnglePi(targetYaw - state.vehCamYaw);
  state.vehCamYaw += diff * Math.min(1, dt * (Math.abs(movingSpeed) > 1.5 ? 7.5 : 4.0));

  const mode = state.vehCamMode || 0;
  const dashOn = mode === 1;
  document.getElementById('cockpit-overlay').style.display = dashOn ? 'block' : 'none';
  const vHud = document.getElementById('vehicle-hud');
  if (vHud) vHud.style.display = dashOn ? 'none' : 'flex';
  camera.rotation.order = 'YXZ';

  if (mode === 1) {
    /* Clear Hood / Nose / Helm Camera — mounted safely ABOVE & AHEAD of cabin roof so zero mesh clipping occurs */
    const fwdOff = kind === 'chopper' ? 2.28 : (kind === 'minisub' ? 0.96 : (kind === 'car' ? 0.74 : (kind === 'hoverbike' ? 0.42 : 0.48)));
    const upOff = kind === 'chopper' ? 1.28 : (kind === 'minisub' ? 1.08 : (kind === 'car' ? 1.44 : (kind === 'hoverbike' ? 1.28 : 1.38)));
    const clampedOff = Math.max(-1.15, Math.min(1.15, player.vehLookOffset || 0));
    const clampedPitch = Math.max(-0.48, Math.min(0.45, player.pitch * 0.7));
    camera.rotation.set(clampedPitch, veh.yaw + Math.PI + clampedOff, 0);
    camera.position.set(
      veh.x + Math.sin(veh.yaw) * fwdOff,
      veh.y + upOff,
      veh.z + Math.cos(veh.yaw) * fwdOff
    );
    state.vehCamPos.x = camera.position.x; state.vehCamPos.y = camera.position.y; state.vehCamPos.z = camera.position.z; state.vehCamPos.init = true;
    return;
  }

  /* Mode 0 (Dynamic Chase) & Mode 2 (Wide Cinematic Chase) with smooth wall raycast */
  const wide = mode === 2;
  const dist = kind === 'chopper' ? (wide ? 9.6 : 6.9) : (kind === 'hoverbike' ? (wide ? 7.2 : 5.1) : (kind === 'car' ? (wide ? 7.8 : 5.5) : (wide ? 8.0 : 5.7)));
  const pivotH = kind === 'chopper' ? (wide ? 3.1 : 2.35) : (kind === 'hoverbike' ? (wide ? 2.25 : 1.72) : (kind === 'car' ? (wide ? 2.45 : 1.85) : (wide ? 2.35 : 1.75)));
  const camYaw = state.vehCamYaw + Math.PI + (player.vehLookOffset || 0);
  const camPitch = Math.max(-0.52, Math.min(0.32, player.pitch));
  camera.rotation.set(camPitch, camYaw, 0);
  _rayDir.set(0, 0, 1).applyQuaternion(camera.quaternion).normalize();

  const px = veh.x, py = veh.y + pivotH, pz = veh.z;
  let safeDist = dist;
  for (let d = 0.6; d <= dist; d += 0.25) {
    if (state.world.isSolid(Math.floor(px + _rayDir.x * d), Math.floor(py + _rayDir.y * d), Math.floor(pz + _rayDir.z * d))) {
      safeDist = Math.max(1.2, d - 0.35);
      break;
    }
  }
  const tx = px + _rayDir.x * safeDist;
  const ty = Math.max(veh.y + 0.9, py + _rayDir.y * safeDist);
  const tz = pz + _rayDir.z * safeDist;
  if (!state.vehCamPos.init) {
    state.vehCamPos.x = tx; state.vehCamPos.y = ty; state.vehCamPos.z = tz; state.vehCamPos.init = true;
  } else {
    const smooth = Math.min(1, dt * 13);
    state.vehCamPos.x += (tx - state.vehCamPos.x) * smooth;
    state.vehCamPos.y += (ty - state.vehCamPos.y) * smooth;
    state.vehCamPos.z += (tz - state.vehCamPos.z) * smooth;
  }
  camera.position.set(state.vehCamPos.x, state.vehCamPos.y, state.vehCamPos.z);
  player.yaw = camYaw;
}

function updatePlayer(dt) {
  const inVehNow = !!(state.drivingCar || state.pilotingChopper || state.drivingBoat || state.drivingHoverbike || state.drivingMinisub);
  if (state.dimension === 'overworld' && state.exploredChunks) {
    state.exploredChunks[`${Math.floor(player.x / CHUNK_SIZE)},${Math.floor(player.z / CHUNK_SIZE)}`] = 1;
  }
  if (player.shieldTimer > 0) player.shieldTimer = Math.max(0, player.shieldTimer - dt);
  if (player.parryWindow > 0) player.parryWindow = Math.max(0, player.parryWindow - dt);
  if (player.shieldCd > 0) player.shieldCd = Math.max(0, player.shieldCd - dt);
  if (player.dashCd > 0) player.dashCd = Math.max(0, player.dashCd - dt);
  if (player.dashTimer > 0) player.dashTimer = Math.max(0, player.dashTimer - dt);
  if (state.speedBuffTimer > 0) state.speedBuffTimer = Math.max(0, state.speedBuffTimer - dt);

  if (player.fishing && player.fishing.active) {
    const f = player.fishing;
    if (inVehNow || Math.hypot(player.x - f.x, player.z - f.z) > 18 || state.world.getBlock(Math.floor(f.x), Math.floor(f.y - 0.5), Math.floor(f.z)) !== BLOCK.WATER) {
      f.active = false;
      if (typeof fishingBobberMesh !== 'undefined') fishingBobberMesh.visible = false;
      if (typeof fishingLine !== 'undefined') fishingLine.visible = false;
    } else {
      if (f.biteWindow > 0) {
        f.biteWindow -= dt;
        if (Math.random() < dt * 9) spawnParticles(f.x - 0.5, f.y, f.z - 0.5, 0x38bdf8, 2);
        if (f.biteWindow <= 0) { f.timer = 1.8 + Math.random() * 1.4; }
      } else {
        f.timer -= dt;
        if (f.timer <= 0) {
          f.biteWindow = 1.65;
          sfx.splash();
          triggerHaptic([14, 18]);
          spawnParticles(f.x - 0.5, f.y, f.z - 0.5, 0xbae6fd, 10);
          showToast('💦 SPLASH! Fish on the hook — Right-Click NOW to reel in!');
        }
      }
      if (typeof fishingBobberMesh !== 'undefined' && typeof fishingLine !== 'undefined') {
        const bobOff = f.biteWindow > 0 ? Math.sin(postUniforms.uTime.value * 26) * 0.18 - 0.08 : Math.sin(postUniforms.uTime.value * 3.5) * 0.04;
        fishingBobberMesh.position.set(f.x, f.y + bobOff, f.z);
        fishingBobberMesh.visible = true;
        const fPos = fishingLineGeo.attributes.position;
        fPos.setXYZ(0, player.x + Math.cos(player.yaw) * 0.28 - Math.sin(player.yaw) * 0.35, player.y + 1.38, player.z - Math.sin(player.yaw) * 0.28 - Math.cos(player.yaw) * 0.35);
        fPos.setXYZ(1, f.x, f.y + bobOff, f.z);
        fPos.needsUpdate = true;
        fishingLine.visible = true;
      }
    }
  }

  if (!inVehNow) {
    if (keys['ArrowLeft']) player.yaw += 2.2 * dt;
    if (keys['ArrowRight']) player.yaw -= 2.2 * dt;
  }
  if (keys['ArrowUp']) player.pitch = Math.min(1.5, player.pitch + 1.6 * dt);
  if (keys['ArrowDown']) player.pitch = Math.max(-1.5, player.pitch - 1.6 * dt);

  const wasInWater = player.inWater;
  const feetBlock = state.world.getBlock(Math.floor(player.x), Math.floor(player.y + 0.3), Math.floor(player.z));
  const headBlock = state.world.getBlock(Math.floor(player.x), Math.floor(player.y + 1.55), Math.floor(player.z));
  player.inWater = feetBlock === BLOCK.WATER || headBlock === BLOCK.WATER;
  player.headInWater = headBlock === BLOCK.WATER;
  if (!wasInWater && player.inWater && Math.abs(player.vy) > 3.5) sfx.splash();
  const waterOv = document.getElementById('water-overlay');
  const nextWaterOp = (player.headInWater && !state.drivingMinisub) ? '1' : '0';
  if (waterOv && waterOv.style.opacity !== nextWaterOp) waterOv.style.opacity = nextWaterOp;

  if (state.mode === 'survival' && !state.drivingMinisub) {
    const prevBub = Math.ceil(player.oxygen / 10);
    if (player.headInWater) {
      const aquaLv = (state.enchants && state.enchants.aqua) ? state.enchants.aqua : 0;
      player.oxygen = Math.max(0, player.oxygen - (6.8 / (1 + aquaLv)) * dt);
      if (player.oxygen <= 0) {
        player.drownTimer += dt;
        if (player.drownTimer >= 1.2) { player.drownTimer = 0; damagePlayer(2); sfx.bubble(); }
      } else if (Math.random() < dt * 0.7) {
        sfx.bubble();
      }
    } else {
      player.oxygen = Math.min(100, player.oxygen + 42 * dt);
      player.drownTimer = 0;
    }
    if (Math.ceil(player.oxygen / 10) !== prevBub) renderVitals();
  } else {
    const wasLowOx = player.oxygen < 100;
    player.oxygen = 100;
    player.drownTimer = 0;
    if (wasLowOx) renderVitals();
  }

  if (feetBlock === BLOCK.LAVA && state.mode === 'survival') {
    player.lavaCd -= dt;
    if (player.lavaCd <= 0) { damagePlayer(4); player.lavaCd = 0.7; }
  }

  if (state.drivingCar) {
    const car = state.drivingCar;
    player.x = car.x; player.y = car.y + 0.5; player.z = car.z;
    player.fallStartY = player.y; player.gliding = false;
    playerAvatar.visible = false; handGroup.visible = false;
    const kmh = Math.round(Math.abs(car.speed) * 4.5);
    if (kmh >= 115) unlockAchievement('speed_demon');
    const nit = Math.round(car.nitro);
    setHudText('veh-speed', `${kmh} KM/H`);
    setHudText('veh-extra', `NITRO ${nit}%`);
    setHudText('cockpit-title', 'GT-SUPER HOOD DASH');
    setHudText('cockpit-speed', `${kmh} KM/H`);
    setHudText('cockpit-extra', `NITRO ${nit}%`);
    updateVehicleCamera(car, 'car', dt, car.speed);
    return;
  }

  if (state.pilotingChopper) {
    const ch = state.pilotingChopper;
    player.x = ch.x; player.y = ch.y + 0.8; player.z = ch.z;
    player.fallStartY = player.y; player.gliding = false;
    playerAvatar.visible = false; handGroup.visible = false;
    const hSpd = Math.hypot(ch.vx, ch.vz);
    const kmh = Math.round(hSpd * 4.2);
    const alt = Math.round(ch.y);
    if (alt >= 48) unlockAchievement('sky_ace');
    setHudText('veh-speed', `${kmh} KM/H`);
    setHudText('veh-extra', `ALT ${alt}M`);
    setHudText('cockpit-title', 'ROYAL CHOPPER NOSE CAM');
    setHudText('cockpit-speed', `${kmh} KM/H`);
    setHudText('cockpit-extra', `ALT ${alt}M`);
    updateVehicleCamera(ch, 'chopper', dt, hSpd);
    return;
  }

  if (state.drivingBoat) {
    const b = state.drivingBoat;
    player.x = b.x; player.y = b.y + 0.45; player.z = b.z;
    player.fallStartY = player.y; player.gliding = false;
    playerAvatar.visible = false; handGroup.visible = false;
    const kmh = Math.round(Math.abs(b.speed) * 4.5);
    setHudText('veh-speed', `${kmh} KM/H`);
    setHudText('veh-extra', 'HYDRO-JET');
    setHudText('cockpit-title', 'HYDRO SPEEDBOAT HELM');
    setHudText('cockpit-speed', `${kmh} KM/H`);
    setHudText('cockpit-extra', 'WATER JET');
    updateVehicleCamera(b, 'boat', dt, b.speed);
    return;
  }

  if (state.drivingHoverbike) {
    const hb = state.drivingHoverbike;
    player.x = hb.x; player.y = hb.y + 0.55; player.z = hb.z;
    player.fallStartY = player.y; player.gliding = false;
    playerAvatar.visible = false; handGroup.visible = false;
    const kmh = Math.round(Math.abs(hb.speed) * 4.6);
    if (kmh >= 115) unlockAchievement('speed_demon');
    const nit = Math.round(hb.nitro);
    setHudText('veh-speed', `${kmh} KM/H`);
    setHudText('veh-extra', `BOOST ${nit}% · S${hb.engineTier || 1}`);
    setHudText('cockpit-title', 'NEON HOVERBIKE VISOR');
    setHudText('cockpit-speed', `${kmh} KM/H`);
    setHudText('cockpit-extra', `BOOST ${nit}%`);
    updateVehicleCamera(hb, 'hoverbike', dt, hb.speed);
    return;
  }

  if (state.drivingMinisub) {
    const sub = state.drivingMinisub;
    player.x = sub.x; player.y = sub.y + 0.5; player.z = sub.z;
    player.fallStartY = player.y; player.gliding = false;
    playerAvatar.visible = false; handGroup.visible = false;
    const kmh = Math.round(Math.abs(sub.speed) * 4.2);
    const depth = Math.max(0, Math.round(SEA_LEVEL - sub.y));
    setHudText('veh-speed', `${kmh} KM/H`);
    setHudText('veh-extra', `DEPTH ${depth}M · O₂ ∞`);
    setHudText('cockpit-title', 'DEEP-SEA MINI-SUB DOME');
    setHudText('cockpit-speed', `${kmh} KM/H`);
    setHudText('cockpit-extra', `DEPTH ${depth}M`);
    updateVehicleCamera(sub, 'minisub', dt, sub.speed);
    return;
  }

  if (player.rocketCd > 0) player.rocketCd = Math.max(0, player.rocketCd - dt);
  const cpOv = document.getElementById('cockpit-overlay');
  if (cpOv && cpOv.style.display !== 'none') cpOv.style.display = 'none';
  handGroup.visible = state.started && !state.thirdPerson && !player.gliding;

  if (player.onGround) player.coyoteTimer = 0.13;
  else player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
  if (player.jumpBufferTimer > 0) player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);

  const keyFwd = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0);
  const keyStr = (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0);
  const forward = keyFwd !== 0 ? keyFwd : -(state.joyY || 0);
  const strafe = keyStr !== 0 ? keyStr : (state.joyX || 0);
  const jumpHeld = (typeof isJumpHeld === 'function') ? isJumpHeld() : !!keys['Space'];
  const crouchHeld = (typeof isCrouchHeld === 'function') ? isCrouchHeld() : !!keys['KeyC'];
  const sneaking = crouchHeld && !player.flying;
  const sprinting = (!!keys['ShiftLeft'] || !!keys['ShiftRight'] || !!state.joySprint) && !player.flying && !sneaking;
  const swiftMult = (1 + ((state.enchants && state.enchants.swiftness) ? state.enchants.swiftness * 0.14 : 0)) * (state.speedBuffTimer > 0 ? 1.35 : 1.0);
  const aquaMult = (1 + ((state.enchants && state.enchants.aqua) ? state.enchants.aqua * 0.25 : 0)) * (state.speedBuffTimer > 0 ? 1.25 : 1.0);
  const speed = player.flying ? 11.5 : (player.inWater ? 3.4 * aquaMult : (sneaking ? 2.1 : (sprinting ? 7.0 * swiftMult : 4.8 * swiftMult)));

  const sinY = Math.sin(player.yaw), cosY = Math.cos(player.yaw);
  let mx = -sinY * forward + cosY * strafe, mz = -cosY * forward - sinY * strafe;
  const len = Math.hypot(mx, mz);
  const inputScale = Math.min(1, len);
  if (len > 0.01) { mx = (mx / len) * speed * inputScale; mz = (mz / len) * speed * inputScale; }

  if (player.dashTimer > 0) {
    player.vx = player.dashVx;
    player.vz = player.dashVz;
    player.fallStartY = player.y;
  } else {
    player.vx += (mx - player.vx) * Math.min(1, dt * 14);
    player.vz += (mz - player.vz) * Math.min(1, dt * 14);
  }

  const hasGlider = state.mode === 'creative' || countItem(BLOCK.GLIDER_WINGS) > 0;
  const hasJetpack = state.mode === 'creative' || countItem(BLOCK.JETPACK) > 0;
  const usingJetpack = hasJetpack && !!keys['KeyX'] && (state.mode === 'creative' || player.jetpackFuel > 1);
  player.jetpackActive = usingJetpack;
  const jpLv = (state.enchants && state.enchants.jetpackMk2) ? state.enchants.jetpackMk2 : 0;
  if (usingJetpack) {
    if (state.mode === 'survival') player.jetpackFuel = Math.max(0, player.jetpackFuel - (22 / (1 + jpLv * 0.55)) * dt);
    player.vy = Math.min(11.5, player.vy + 42 * dt);
    if (len > 0.01) {
      const dirX = (-sinY * forward + cosY * strafe) / len;
      const dirZ = (-cosY * forward - sinY * strafe) / len;
      player.vx += dirX * 9.5 * inputScale * dt;
      player.vz += dirZ * 9.5 * inputScale * dt;
      const jpSpd = Math.hypot(player.vx, player.vz);
      if (jpSpd > 13.5) { player.vx = (player.vx / jpSpd) * 13.5; player.vz = (player.vz / jpSpd) * 13.5; }
    }
    player.fallStartY = player.y;
    player.gliding = false;
    player.onGround = false;
    if (player.y >= 48) unlockAchievement('sky_ace');
    if (Math.random() < 0.45) {
      sfx.jetpack();
      spawnParticles(player.x - 0.5, player.y, player.z - 0.5, 0xf97316, 2);
    }
  } else {
    player.jetpackFuel = Math.min(100, player.jetpackFuel + 28 * (1 + jpLv * 0.45) * dt);
  }
  const jpHud = document.getElementById('jetpack-hud');
  if (jpHud) {
    const jpDisp = hasJetpack && (usingJetpack || player.jetpackFuel < 99.5) ? 'flex' : 'none';
    if (jpHud.style.display !== jpDisp) jpHud.style.display = jpDisp;
    if (jpDisp === 'flex') {
      const roundedFuel = Math.round(player.jetpackFuel);
      setHudText('jetpack-fuel-pct', `${roundedFuel}%`);
      const fillEl = document.getElementById('jetpack-fuel-fill');
      const pctStr = `${roundedFuel}%`;
      if (fillEl && fillEl.style.width !== pctStr) fillEl.style.width = pctStr;
    }
  }
  jetpackGroup.visible = hasJetpack;
  jetpackFlames.forEach(fl => { fl.visible = usingJetpack; if (usingJetpack) fl.scale.set(1, 0.7 + Math.random() * 0.6, 1); });

  if (player.grapple.active) {
    player.grapple.timer -= dt;
    const gdx = player.grapple.tx - player.x;
    const gdy = player.grapple.ty - (player.y + 0.9);
    const gdz = player.grapple.tz - player.z;
    const gDist = Math.hypot(gdx, gdy, gdz);
    if (gDist < 1.5 || player.grapple.timer <= 0 || crouchHeld) {
      player.grapple.active = false;
      grappleLine.visible = false;
    } else {
      const pullSpd = 22.5;
      player.vx = (gdx / gDist) * pullSpd;
      player.vy = (gdy / gDist) * pullSpd + 1.5;
      player.vz = (gdz / gDist) * pullSpd;
      player.fallStartY = player.y;
      player.gliding = false;
      grappleLine.visible = true;
      const gPos = grappleGeo.attributes.position;
      gPos.setXYZ(0, player.x + Math.cos(player.yaw) * 0.25, player.y + 1.25, player.z - Math.sin(player.yaw) * 0.25);
      gPos.setXYZ(1, player.grapple.tx, player.grapple.ty, player.grapple.tz);
      gPos.needsUpdate = true;
    }
  } else if (player.flying) {
    player.gliding = false;
    let vy = 0; if (jumpHeld) vy += 7.5; if (keys['ShiftLeft'] || crouchHeld) vy -= 7.5;
    player.vy += (vy - player.vy) * Math.min(1, dt * 10); player.fallStartY = player.y;
  } else if (player.inWater) {
    player.gliding = false;
    player.vy -= 6.5 * dt; if (jumpHeld) player.vy = 4.2;
    player.vy = Math.max(-4, Math.min(4.5, player.vy)); player.fallStartY = player.y;
  } else {
    if (!player.onGround && hasGlider && jumpHeld && (player.gliding || player.vy < -2.2)) {
      if (!player.gliding) sfx.nitro();
      player.gliding = true;
      player.vy = Math.max(-2.4, player.vy + 18 * dt);
      player.vx = -sinY * 11.0;
      player.vz = -cosY * 11.0;
      player.fallStartY = player.y;
    } else {
      if (player.onGround || !jumpHeld) player.gliding = false;
      if (!usingJetpack) player.vy -= 24.0 * dt;
      if (!usingJetpack && (jumpHeld || player.jumpBufferTimer > 0) && player.coyoteTimer > 0) {
        player.vy = state.speedBuffTimer > 0 ? 9.6 : 8.4; player.onGround = false; player.coyoteTimer = 0; player.jumpBufferTimer = 0; sfx.jump();
      }
    }
  }
  const gliderHud = document.getElementById('glider-hud');
  const nextGliderDisp = player.gliding ? 'block' : 'none';
  if (gliderHud && gliderHud.style.display !== nextGliderDisp) gliderHud.style.display = nextGliderDisp;
  gliderWingsGroup.visible = player.gliding;

  const nx = player.x + player.vx * dt;
  if (!collidesPlayer(nx, player.y, player.z)) {
    if (sneaking && player.onGround && !collidesFootprint(nx, player.y - 0.14, player.z, 0.24)) player.vx = 0;
    else player.x = nx;
  } else if (state.autoStep && player.onGround && !sneaking && !collidesPlayer(nx, player.y + 1.05, player.z)) {
    player.x = nx; player.y += 1.02;
  } else player.vx = 0;

  const nz = player.z + player.vz * dt;
  if (!collidesPlayer(player.x, player.y, nz)) {
    if (sneaking && player.onGround && !collidesFootprint(player.x, player.y - 0.14, nz, 0.24)) player.vz = 0;
    else player.z = nz;
  } else if (state.autoStep && player.onGround && !sneaking && !collidesPlayer(player.x, player.y + 1.05, nz)) {
    player.z = nz; player.y += 1.02;
  } else player.vz = 0;

  player.vy = Math.max(-28, Math.min(24, player.vy));
  const totalDy = player.vy * dt;
  const subSteps = Math.abs(totalDy) > 0.45 ? Math.ceil(Math.abs(totalDy) / 0.45) : 1;
  const stepDy = totalDy / subSteps;
  let steppedSolid = false;
  for (let s = 0; s < subSteps; s++) {
    const ny = player.y + stepDy;
    if (!collidesPlayer(player.x, ny, player.z)) {
      player.y = ny;
      player.onGround = false;
    } else {
      steppedSolid = true;
      if (player.vy < 0) {
        const groundTop = Math.floor(ny) + 1;
        if (!collidesPlayer(player.x, groundTop + 0.001, player.z)) player.y = groundTop + 0.001;
        const fy = Math.floor(ny - 0.1);
        let onSlime = false;
        const pts = [[0,0], [0.24,0.24], [-0.24,0.24], [0.24,-0.24], [-0.24,-0.24]];
        for (let k = 0; k < pts.length; k++) {
          if (state.world.getBlock(Math.floor(player.x + pts[k][0]), fy, Math.floor(player.z + pts[k][1])) === BLOCK.SLIME_BLOCK) { onSlime = true; break; }
        }
        if (onSlime && !sneaking) {
          player.vy = 16.2; player.onGround = false; player.gliding = false; player.fallStartY = player.y;
          sfx.bounce(); spawnParticles(player.x - 0.5, player.y - 0.2, player.z - 0.5, 0x4ade80, 10);
        } else {
          const fallDist = player.fallStartY - player.y;
          if (!player.flying && !player.inWater && !player.gliding && !usingJetpack && fallDist > 4.2) damagePlayer(Math.floor(fallDist - 3.2));
          player.onGround = true; player.gliding = false;
          player.vy = 0;
        }
      } else {
        const ceilY = Math.floor(ny + 1.72) - 1.72 - 0.002;
        if (ceilY >= player.y && !collidesPlayer(player.x, ceilY, player.z)) player.y = ceilY;
        player.vy = 0;
      }
      break;
    }
  }
  if (player.onGround || player.vy > 0) player.fallStartY = Math.max(player.fallStartY, player.y);
  if (player.onGround) player.fallStartY = player.y;

  const horizSpd = Math.hypot(player.vx, player.vz);
  if (player.onGround && horizSpd > 0.5) {
    player.stepDist += horizSpd * dt; player.bobPhase += horizSpd * dt * 2.4;
    if (player.stepDist > 1.85) {
      player.stepDist = 0;
      const underBlk = state.world.getBlock(Math.floor(player.x), Math.floor(player.y - 0.2), Math.floor(player.z));
      sfx.step(underBlk);
      if ((underBlk === BLOCK.SNOW || underBlk === BLOCK.SAND || underBlk === BLOCK.ICE_BRICK) && typeof spawnGroundDecal === 'function') {
        spawnGroundDecal(player.x, Math.floor(player.y - 0.05) + 1, player.z, player.yaw, false);
      }
    }
  }

  if (state.mode === 'survival') {
    player.hungerTimer += dt * (sprinting ? 1.8 : 0.7);
    if (player.hungerTimer > 28) { player.hungerTimer = 0; if (player.food > 0) { player.food--; renderVitals(); } }
    if (player.food >= 16 && player.hp < player.maxHp) {
      player.regenTimer = (player.regenTimer || 0) + dt;
      if (player.regenTimer >= 4.0) { player.regenTimer = 0; player.hp = Math.min(player.maxHp, player.hp + 1); renderVitals(); }
    } else {
      player.regenTimer = 0;
    }
  }

  const eyeH = sneaking ? 1.42 : 1.62;
  const bobY = (player.onGround && horizSpd > 0.4) ? Math.sin(player.bobPhase) * 0.04 : 0;
  const targetRoll = -strafe * (player.gliding ? 0.06 : 0.022);
  player.roll += (targetRoll - player.roll) * Math.min(1, dt * 10);
  camera.rotation.order = 'YXZ'; camera.rotation.set(player.pitch, player.yaw, player.roll);

  if (state.thirdPerson || player.gliding) {
    playerAvatar.visible = true; playerAvatar.position.set(player.x, player.y, player.z); playerAvatar.rotation.y = player.yaw + Math.PI;
    const swing = horizSpd > 0.3 ? Math.sin(player.bobPhase * 1.4) * 0.65 : 0;
    avLimbs[0].rotation.x = swing; avLimbs[1].rotation.x = -swing; avLimbs[2].rotation.x = -swing * 0.8; avLimbs[3].rotation.x = swing * 0.8;
    const camDist = 3.8; _rayDir.set(0, 0, 1).applyQuaternion(camera.quaternion).normalize();
    const camPivotY = player.y + eyeH + 0.15;
    let safeDist = camDist;
    for (let d = 0.4; d <= camDist; d += 0.2) {
      if (state.world.isSolid(Math.floor(player.x + _rayDir.x * d), Math.floor(camPivotY + _rayDir.y * d), Math.floor(player.z + _rayDir.z * d))) { safeDist = Math.max(0.55, d - 0.3); break; }
    }
    camera.position.set(player.x + _rayDir.x * safeDist, camPivotY + _rayDir.y * safeDist, player.z + _rayDir.z * safeDist);
  } else {
    playerAvatar.visible = false; camera.position.set(player.x, player.y + eyeH + bobY, player.z);
  }

  if (player.shieldTimer > 0) {
    handGroup.rotation.set(0.08, 0.28, 0);
    handGroup.position.set(0.16, -0.22, -0.44);
  } else if (player.swingTime > 0) {
    player.swingTime = Math.max(0, player.swingTime - dt);
    const s = Math.sin((player.swingTime / 0.22) * Math.PI);
    handGroup.rotation.set(-s * 0.85, 0, 0); handGroup.position.set(0.42, -0.34 - s * 0.05, -0.56 - s * 0.14);
  } else {
    handGroup.rotation.set(0, 0, 0); handGroup.position.set(0.42 + Math.cos(player.bobPhase * 0.5) * 0.015, -0.34 + bobY * 0.4, -0.56);
  }

  const held = state.inventory[state.selectedSlot];
  const isLight = state.speedBuffTimer > 0 || (held && (held.id === BLOCK.TORCH || held.id === BLOCK.GLOWSTONE || held.id === BLOCK.SENTINEL_TURRET || held.id === BLOCK.CRYO_CORE || held.id === BLOCK.ABYSS_PEARL));
  torchLight.intensity = isLight ? (state.speedBuffTimer > 0 ? 1.85 : 1.45 + Math.sin(performance.now() * 0.012) * 0.12) : 0;
  torchLight.position.set(player.x, player.y + 1.6, player.z);

  lightSortTimer += dt;
  if (lightSortTimer >= 0.22) {
    lightSortTimer = 0;
    const poolLen = placedLightPool.length;
    const best = [];
    const maxSq = 28 * 28;
    for (const lb of state.world.lightBlocks.values()) {
      const dx = lb.x - player.x, dy = lb.y - player.y, dz = lb.z - player.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= maxSq) continue;
      if (best.length < poolLen) {
        best.push({ lb, d2 });
        if (best.length === poolLen) best.sort((a, b) => a.d2 - b.d2);
      } else if (d2 < best[poolLen - 1].d2) {
        best[poolLen - 1] = { lb, d2 };
        best.sort((a, b) => a.d2 - b.d2);
      }
    }
    best.sort((a, b) => a.d2 - b.d2);
    for (let i = 0; i < poolLen; i++) {
      const pl = placedLightPool[i];
      if (i < best.length) {
        const it = best[i].lb;
        pl.position.set(it.x, it.y, it.z); pl.intensity = it.isGlow ? 1.85 : 1.4;
      } else pl.intensity = 0;
    }
  }
}

function updateArrows(dt) {
  for (let i = arrows.length - 1; i >= 0; i--) {
    const a = arrows[i]; a.life -= dt;
    if (a.life <= 0) { scene.remove(a.mesh); arrows.splice(i, 1); continue; }
    if (a.stuck) continue;
    if (!a.isVoid) a.vy -= 18 * dt;
    const moveDist = Math.hypot(a.vx * dt, a.vy * dt, a.vz * dt);
    const pSteps = Math.max(1, Math.ceil(moveDist / 0.35));
    const subDt = dt / pSteps;
    let removed = false;
    for (let ps = 0; ps < pSteps; ps++) {
      const nx = a.x + a.vx * subDt, ny = a.y + a.vy * subDt, nz = a.z + a.vz * subDt;
      if (a.fromMob) {
        if (state.mode === 'survival' && Math.hypot(nx - player.x, nz - player.z) < 0.68 && ny >= player.y && ny <= player.y + 1.72) {
          if (player.dashTimer > 0) { a.x = nx; a.y = ny; a.z = nz; continue; }
          if (player.parryWindow > 0) {
            player.parryWindow = 0;
            player.shieldCd = 0;
            a.fromMob = false;
            a.vx = -a.vx * 1.4;
            a.vy = Math.abs(a.vy) * 0.5 + 1.2;
            a.vz = -a.vz * 1.4;
            a.life = 4.0;
            if (typeof sfx.parry === 'function') sfx.parry();
            triggerHaptic([20, 14, 28]);
            spawnParticles(nx - 0.5, ny, nz - 0.5, 0x38bdf8, 12);
            showToast('⚡ REFLECTED PROJECTILE WITH AEGIS PARRY!');
            break;
          }
          damagePlayer(a.dmg || 4);
          if (a.blastR > 0) spawnParticles(nx - 0.5, ny - 0.5, nz - 0.5, 0xf97316, 14);
          scene.remove(a.mesh); arrows.splice(i, 1); removed = true; break;
        }
        if (state.world.isSolid(Math.floor(nx), Math.floor(ny), Math.floor(nz))) {
          if (a.blastR > 0) {
            spawnParticles(nx - 0.5, ny - 0.5, nz - 0.5, 0xf97316, 12);
            scene.remove(a.mesh); arrows.splice(i, 1); removed = true; break;
          } else { a.stuck = true; sfx.placeBlock(); break; }
        }
        a.x = nx; a.y = ny; a.z = nz;
      } else {
        let hitMobFlag = false;
        for (let m = mobs.length - 1; m >= 0; m--) {
          const mb = mobs[m];
          if (mb.tamed) continue;
          const hitR = mb.isBoss ? 1.55 : 0.75;
          const hitH = mb.isBoss ? 2.8 : 1.7;
          if (Math.hypot(nx - mb.x, nz - mb.z) < hitR && ny >= mb.y && ny <= mb.y + hitH) {
            const sp = Math.hypot(a.vx, a.vz) || 1;
            const bDmg = a.isVoid ? 16 : 11;
            if (a.isVoid) {
              mb.shieldBrokenTimer = 4.5;
              if (mb.extra && mb.extra.shieldRing) mb.extra.shieldRing.visible = false;
            }
            hitMob(m, bDmg, a.vx / sp, a.vz / sp, a.isVoid || ny > mb.y + hitH * 0.72);
            scene.remove(a.mesh); arrows.splice(i, 1); hitMobFlag = true; removed = true; break;
          }
        }
        if (hitMobFlag) break;
        if (state.world.isSolid(Math.floor(nx), Math.floor(ny), Math.floor(nz))) { a.stuck = true; sfx.placeBlock(); break; }
        a.x = nx; a.y = ny; a.z = nz;
      }
    }
    if (!removed) {
      a.mesh.position.set(a.x, a.y, a.z);
      a.mesh.lookAt(a.x + a.vx, a.y + a.vy, a.z + a.vz);
    }
  }

  for (let i = tridents.length - 1; i >= 0; i--) {
    const tr = tridents[i];
    tr.life -= dt;
    if (tr.life <= 0) { scene.remove(tr.mesh); tridents.splice(i, 1); continue; }
    if (!tr.returning) {
      tr.vy -= 8 * dt;
      const tDist = Math.hypot(tr.vx * dt, tr.vy * dt, tr.vz * dt);
      const tSteps = Math.max(1, Math.ceil(tDist / 0.35));
      const subDt = dt / tSteps;
      for (let ts = 0; ts < tSteps; ts++) {
        const nx = tr.x + tr.vx * subDt, ny = tr.y + tr.vy * subDt, nz = tr.z + tr.vz * subDt;
        let struck = false;
        for (let m = mobs.length - 1; m >= 0; m--) {
          const mb = mobs[m];
          if (mb.tamed || mb.type === 'villager') continue;
          const hitR = mb.isBoss ? 1.8 : 0.9, hitH = mb.isBoss ? 2.8 : 1.8;
          if (Math.hypot(nx - mb.x, nz - mb.z) < hitR && ny >= mb.y && ny <= mb.y + hitH) {
            const sp = Math.hypot(tr.vx, tr.vz) || 1;
            mb.shieldBrokenTimer = 4.5;
            if (mb.extra && mb.extra.shieldRing) mb.extra.shieldRing.visible = false;
            hitMob(m, 15, tr.vx / sp, tr.vz / sp, true);
            strikeLightning(mb.x, mb.y, mb.z, true);
            tr.returning = true; struck = true; break;
          }
        }
        if (struck) break;
        if (state.world.isSolid(Math.floor(nx), Math.floor(ny), Math.floor(nz))) {
          strikeLightning(nx, ny, nz, true);
          tr.returning = true; break;
        }
        tr.x = nx; tr.y = ny; tr.z = nz;
      }
      if (!tr.returning) {
        tr.mesh.position.set(tr.x, tr.y, tr.z);
        tr.mesh.lookAt(tr.x + tr.vx, tr.y + tr.vy, tr.z + tr.vz);
        tr.mesh.rotateZ(dt * 12);
      }
    } else {
      const dx = player.x - tr.x, dy = (player.y + 1.2) - tr.y, dz = player.z - tr.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < 1.35) { scene.remove(tr.mesh); tridents.splice(i, 1); sfx.pickup(); continue; }
      tr.x += (dx / d) * 34 * dt; tr.y += (dy / d) * 34 * dt; tr.z += (dz / d) * 34 * dt;
      tr.mesh.position.set(tr.x, tr.y, tr.z);
      tr.mesh.lookAt(player.x, player.y + 1.2, player.z);
      if (Math.random() < 0.5) spawnParticles(tr.x - 0.5, tr.y - 0.5, tr.z - 0.5, 0x38bdf8, 1);
    }
  }

  for (let i = rockets.length - 1; i >= 0; i--) {
    const rk = rockets[i];
    rk.life -= dt;
    if (rk.life <= 0) { scene.remove(rk.mesh); rockets.splice(i, 1); continue; }
    const rDist = Math.hypot(rk.vx * dt, rk.vy * dt, rk.vz * dt);
    const rSteps = Math.max(1, Math.ceil(rDist / 0.35));
    const subDt = dt / rSteps;
    let hitSomething = false;
    for (let rs = 0; rs < rSteps; rs++) {
      const nx = rk.x + rk.vx * subDt, ny = rk.y + rk.vy * subDt, nz = rk.z + rk.vz * subDt;
      if (state.world.isSolid(Math.floor(nx), Math.floor(ny), Math.floor(nz))) {
        rk.x = nx; rk.y = ny; rk.z = nz; hitSomething = true; break;
      }
      for (let m = mobs.length - 1; m >= 0; m--) {
        const mb = mobs[m];
        if (mb.tamed || mb.type === 'villager') continue;
        if (Math.hypot(nx - mb.x, nz - mb.z) < (mb.isBoss ? 1.8 : 0.95) && ny >= mb.y && ny <= mb.y + (mb.isBoss ? 2.8 : 1.8)) {
          rk.x = nx; rk.y = ny; rk.z = nz; hitSomething = true; break;
        }
      }
      if (hitSomething) break;
      rk.x = nx; rk.y = ny; rk.z = nz;
    }
    if (hitSomething) {
      triggerExplosion(Math.floor(rk.x), Math.floor(rk.y), Math.floor(rk.z), 3.2);
      scene.remove(rk.mesh); rockets.splice(i, 1);
    } else {
      rk.mesh.position.set(rk.x, rk.y, rk.z);
      if (Math.random() < 0.7) spawnParticles(rk.x - 0.5, rk.y - 0.5, rk.z - 0.5, 0xf97316, 1);
    }
  }
}

function updateMining(dt) {
  const hit = raycastVoxel(5.5);
  const hintEl = document.getElementById('target-hint');
  const selSlot = state.inventory[state.selectedSlot];
  const inVeh = !!(state.drivingCar || state.pilotingChopper || state.drivingBoat || state.drivingHoverbike || state.drivingMinisub);
  const nearCh = !inVeh ? findNearestChopper(4.5) : null;
  const nearCar = !inVeh ? findNearestCar(4.2) : null;
  const nearBoat = !inVeh ? findNearestBoat(4.6) : null;
  const nearHb = (!inVeh && typeof findNearestHoverbike === 'function') ? findNearestHoverbike(4.4) : null;
  const nearSub = (!inVeh && typeof findNearestMinisub === 'function') ? findNearestMinisub(4.8) : null;
  const anyNearVeh = nearCh || nearCar || nearBoat || nearHb || nearSub;
  const boardBtn = document.getElementById('touch-board');
  if (boardBtn) {
    setHudText(boardBtn, inVeh ? 'Exit' : (anyNearVeh ? 'Ride!' : 'Ride'));
    const bReady = !!(inVeh || anyNearVeh);
    if (boardBtn.classList.contains('ready') !== bReady) boardBtn.classList.toggle('ready', bReady);
  }
  const jetBtn = document.getElementById('touch-jetpack');
  if (jetBtn) {
    const canJet = state.mode === 'creative' || countItem(BLOCK.JETPACK) > 0;
    const inBoostVeh = !!(state.drivingCar || state.drivingBoat || state.drivingHoverbike);
    setHudText(jetBtn, inBoostVeh ? 'Nitro' : (canJet ? 'Jet' : 'Dash'));
    const jReady = !!(inBoostVeh || canJet || player.dashCd <= 0);
    if (jetBtn.classList.contains('ready') !== jReady) jetBtn.classList.toggle('ready', jReady);
  }
  const crouchBtn = document.getElementById('touch-crouch');
  if (crouchBtn) setHudText(crouchBtn, (state.pilotingChopper || state.drivingMinisub || player.flying) ? 'Down' : 'Sneak');
  const povBtn = document.getElementById('touch-pov-btn');
  if (povBtn) {
    if (inVeh) {
      const vNames = ['Chase', 'Hood', 'Wide'];
      setHudText(povBtn, vNames[state.vehCamMode || 0]);
    } else {
      setHudText(povBtn, state.thirdPerson ? '3rd' : '1st');
    }
  }

  const aimedVillager = findAimedMob('villager', 4.5, 0.78);
  const aimedWolf = findAimedMob('wolf', 4.2, 0.78);
  const wolfFood = selSlot && (selSlot.id === BLOCK.STEAK || selSlot.id === BLOCK.RAW_BEEF || selSlot.id === BLOCK.APPLE);
  let nextHintText = '';

  if (hit) {
    highlightBox.visible = true; highlightBox.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    const canPreview = selSlot && ITEM_DEF[selSlot.id] && !ITEM_DEF[selSlot.id].isItem && !inVeh;
    if (canPreview) {
      placePreviewBox.visible = true;
      placePreviewBox.position.set(hit.placeX + 0.5, hit.placeY + 0.5, hit.placeZ + 0.5);
    } else {
      placePreviewBox.visible = false;
    }
    const hDef = ITEM_DEF[hit.block];
    if (inVeh) nextHintText = '[V] Cockpit/Chase · [R / R-Click] Exit';
    else if (aimedVillager) nextHintText = '[R-Click] Trade with Royal Villager';
    else if (aimedWolf) nextHintText = aimedWolf.tamed ? (aimedWolf.hp < aimedWolf.maxHp && wolfFood ? '[R-Click] Feed Wolf (+HP)' : (aimedWolf.sitting ? '[R-Click] Stand & Follow' : '[R-Click] Sit Wolf')) : '[R-Click] Tame Wolf (Beef/Steak/Apple)';
    else if (nearCh) nextHintText = '[R / Aim + R-Click] Fly Royal Chopper';
    else if (nearCar) nextHintText = '[R / Aim + R-Click] Drive GT-Super · [U] Paint/Tune';
    else if (nearHb) nextHintText = '[R / Aim + R-Click] Ride Neon Hoverbike · [U] Paint/Tune';
    else if (nearSub) nextHintText = '[R / Aim + R-Click] Board Deep-Sea Mini-Sub';
    else if (nearBoat) nextHintText = '[R / Aim + R-Click] Pilot Speedboat';
    else if (selSlot && selSlot.id === BLOCK.AEGIS_SHIELD) nextHintText = player.shieldCd > 0 ? `🛡️ Aegis Shield (${player.shieldCd.toFixed(1)}s)` : '[R-Click] Raise Royal Aegis Shield (Perfect Parry)';
    else if (selSlot && selSlot.id === BLOCK.FISHING_ROD) nextHintText = player.fishing.active ? '[R-Click] Reel In Fishing Line!' : '[R-Click on Water] Cast Fishing Rod';
    else if (selSlot && selSlot.id === BLOCK.GRAPPLING_HOOK) nextHintText = '[R-Click] Fire Grappling Hook';
    else if (selSlot && selSlot.id === BLOCK.ENCHANTED_TRIDENT) nextHintText = '[R-Click] Throw Storm Trident';
    else if (selSlot && selSlot.id === BLOCK.ROCKET_LAUNCHER) nextHintText = '[R-Click] Fire Rocket';
    else if (hit.block === BLOCK.SANCTUM_PORTAL && state.dimension === 'overworld' && state.gameStyle === 'story' && !state.portalActivated) {
      nextHintText = (countItem(BLOCK.RIFT_KEY) > 0 || state.mode === 'creative')
        ? '[R-Click] Insert Ancient Rift Key to Activate Echo Portal'
        : 'Portal Sealed — Find Ancient Rift Key at Bunker Echo-09 (Follow Gold Map Arrow)';
    }
    else if (hDef && hDef.hint) nextHintText = hDef.hint;
  } else {
    highlightBox.visible = false;
    placePreviewBox.visible = false;
    if (inVeh) nextHintText = '[V] Cockpit/Chase · [R / R-Click] Exit';
    else if (aimedVillager) nextHintText = '[R-Click] Trade with Royal Villager';
    else if (aimedWolf) nextHintText = aimedWolf.tamed ? (aimedWolf.hp < aimedWolf.maxHp && wolfFood ? '[R-Click] Feed Wolf (+HP)' : (aimedWolf.sitting ? '[R-Click] Stand & Follow' : '[R-Click] Sit Wolf')) : '[R-Click] Tame Wolf (Beef/Steak/Apple)';
    else if (nearCh) nextHintText = '[R / Aim + R-Click] Fly Royal Chopper';
    else if (nearCar) nextHintText = '[R / Aim + R-Click] Drive GT-Super · [U] Paint/Tune';
    else if (nearHb) nextHintText = '[R / Aim + R-Click] Ride Neon Hoverbike · [U] Paint/Tune';
    else if (nearSub) nextHintText = '[R / Aim + R-Click] Board Deep-Sea Mini-Sub';
    else if (nearBoat) nextHintText = '[R / Aim + R-Click] Pilot Speedboat';
    else if (selSlot && selSlot.id === BLOCK.AEGIS_SHIELD) nextHintText = player.shieldCd > 0 ? `🛡️ Aegis Shield (${player.shieldCd.toFixed(1)}s)` : '[R-Click] Raise Royal Aegis Shield (Perfect Parry)';
    else if (selSlot && selSlot.id === BLOCK.FISHING_ROD && player.fishing.active) nextHintText = '[R-Click] Reel In Fishing Line!';
    else if (selSlot && selSlot.id === BLOCK.ENCHANTED_TRIDENT) nextHintText = '[R-Click] Throw Storm Trident';
    else if (selSlot && selSlot.id === BLOCK.ROCKET_LAUNCHER) nextHintText = '[R-Click] Fire Rocket';
  }
  if (hintEl) {
    if (nextHintText) {
      setHudText(hintEl, nextHintText);
      if (hintEl.style.display !== 'block') hintEl.style.display = 'block';
    } else if (hintEl.style.display !== 'none') {
      hintEl.style.display = 'none';
    }
  }

  const ringWrap = document.getElementById('mine-progress-wrap'), ring = document.getElementById('mine-progress-circle');
  const storyProtected = state.gameStyle === 'story' && hit && (
    hit.block === BLOCK.SANCTUM_PORTAL ||
    hit.block === BLOCK.ANCIENT_RELIC ||
    (hit.block === BLOCK.LEVER && Math.floor(hit.x / CHUNK_SIZE) === -2 && Math.floor(hit.z / CHUNK_SIZE) === -2)
  );
  if (!miningState.active || !hit || hit.block === BLOCK.BEDROCK || storyProtected) {
    miningState.progress = 0; ringWrap.style.display = 'none'; crackMesh.visible = false; return;
  }
  if (hit.x !== miningState.x || hit.y !== miningState.y || hit.z !== miningState.z) {
    miningState.x = hit.x; miningState.y = hit.y; miningState.z = hit.z; miningState.progress = 0;
  }

  const def = ITEM_DEF[hit.block], sel = state.inventory[state.selectedSlot];
  let speed = 1.0;
  if (sel && ITEM_DEF[sel.id] && ITEM_DEF[sel.id].toolType) speed = (ITEM_DEF[sel.id].toolType === def.tool) ? ITEM_DEF[sel.id].speed : 1.5;
  const effMult = 1 + ((state.enchants && state.enchants.efficiency) ? state.enchants.efficiency * 0.30 : 0) + Math.min(0.80, (state.peakLevel || state.level || 0) * 0.08);
  speed *= effMult;
  const breakTime = state.mode === 'creative' ? 0.05 : Math.max(0.08, (def.hardness || 1.0) / speed);
  miningState.progress += dt / breakTime;
  if (Math.random() < dt * 7) { sfx.mineTick(); player.swingTime = 0.16; }

  ringWrap.style.display = 'block'; ring.style.strokeDashoffset = String(113 * (1 - Math.min(1, miningState.progress)));
  crackMesh.visible = !def.cross; crackMesh.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
  const stage = Math.min(4, Math.floor(miningState.progress * 5));
  if (crackMesh.material.map !== crackTextures[stage]) { crackMesh.material.map = crackTextures[stage]; crackMesh.material.needsUpdate = true; }

  if (miningState.progress >= 1) {
    cleanupBrokenBlock(hit.x, hit.y, hit.z, hit.block);
    state.world.setBlock(hit.x, hit.y, hit.z, BLOCK.AIR); sfx.breakBlock(hit.block); triggerHaptic(10);
    state.stats.mined = (state.stats.mined || 0) + 1;
    if (state.stats.mined === 1) unlockAchievement('first_mine');
    const pCol = (def && def.mapCol && def.mapCol[0] === '#') ? parseInt(def.mapCol.slice(1), 16) : 0x858b94;
    spawnParticles(hit.x, hit.y, hit.z, Number.isFinite(pCol) ? pCol : 0x858b94, 10);
    if (state.mode === 'survival' && def.drop && (!def.dropChance || Math.random() < def.dropChance)) {
      spawnDroppedItem(hit.x + 0.5, hit.y + 0.45, hit.z + 0.5, def.drop, 1, 0.12);
      if (hit.block === BLOCK.CROP_WHEAT && Math.random() < 0.65) {
        spawnDroppedItem(hit.x + 0.5, hit.y + 0.45, hit.z + 0.5, BLOCK.CROP_WHEAT, 1, 0.12);
      }
      grantXP(3);
    }
    miningState.progress = 0; ringWrap.style.display = 'none'; crackMesh.visible = false;
    if (state.mode === 'creative') miningState.active = false;
  }
}

function updatePrimedTNTs(dt) {
  for (let i = primedTNTs.length - 1; i >= 0; i--) {
    const t = primedTNTs[i]; t.fuse -= dt; t.vy -= 18 * dt;
    const ny = t.y + t.vy * dt;
    if (!state.world.isSolid(Math.floor(t.x), Math.floor(ny - 0.5), Math.floor(t.z))) { t.y = ny; t.x += t.vx * dt; t.z += t.vz * dt; }
    else { const damp = Math.pow(0.05, dt); t.vy = 0; t.vx *= damp; t.vz *= damp; }
    t.mesh.position.set(t.x, t.y, t.z);
    const flash = Math.sin(t.fuse * 26) > 0;
    t.mat.emissive.setHex(flash ? 0xffffff : 0x000000); t.mesh.scale.setScalar(1 + (flash ? 0.06 : 0));
    if (t.fuse <= 0) { scene.remove(t.mesh); t.mat.dispose(); primedTNTs.splice(i, 1); triggerExplosion(Math.floor(t.x), Math.floor(t.y), Math.floor(t.z), 3.8); }
  }
}

function updateSentinelTurrets(dt) {
  if (!state.world || !state.world.turrets || state.world.turrets.size === 0 || mobs.length === 0) return;
  turretFireTimer += dt;
  if (turretFireTimer < 1.35) return;
  turretFireTimer = 0;
  for (const tKey of state.world.turrets) {
    const [tx, ty, tz] = tKey.split(',').map(Number);
    if (Math.hypot(tx + 0.5 - player.x, tz + 0.5 - player.z) > 36) continue;
    let bestIdx = -1, bestD = 12.5;
    for (let m = 0; m < mobs.length; m++) {
      if (!mobs[m].hostile) continue;
      const d = Math.hypot(mobs[m].x - (tx + 0.5), (mobs[m].y + 0.9) - (ty + 0.7), mobs[m].z - (tz + 0.5));
      if (d < bestD) { bestD = d; bestIdx = m; }
    }
    if (bestIdx !== -1) {
      const tm = mobs[bestIdx];
      const lGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(tx + 0.5, ty + 0.85, tz + 0.5),
        new THREE.Vector3(tm.x, tm.y + (tm.isBoss ? 1.5 : 0.9), tm.z)
      ]);
      const lMat = new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 1 });
      const lLine = new THREE.Line(lGeo, lMat);
      scene.add(lLine);
      lightningBolts.push({ line: lLine, geo: lGeo, mat: lMat, life: 0.28 });
      if (typeof sfx.laser === 'function') sfx.laser(tx + 0.5, tz + 0.5);
      spawnParticles(tm.x - 0.5, tm.y + 0.7, tm.z - 0.5, 0x22d3ee, 6);
      hitMob(bestIdx, 9, tm.x - (tx + 0.5), tm.z - (tz + 0.5), false);
    }
  }
}

function updateMobs(dt, isNight) {
  updateSentinelTurrets(dt);
  const bloodSiege = !!(state.bloodMoon || (isNight && state.dayCount > 1 && state.dayCount % 5 === 0));
  const nightCap = bloodSiege ? 22 : 16;
  const nightRate = bloodSiege ? 0.65 : 0.35;
  if (state.dimension === 'overworld' && (isNight || bloodSiege) && state.mode === 'survival' && mobs.length < nightCap && Math.random() < dt * nightRate) {
    const ang = Math.random() * Math.PI * 2, dist = 16 + Math.random() * 14;
    const mx = Math.floor(player.x + Math.cos(ang) * dist), mz = Math.floor(player.z + Math.sin(ang) * dist);
    if (state.world.chunks.has(state.world.chunkKey(Math.floor(mx / CHUNK_SIZE), Math.floor(mz / CHUNK_SIZE)))) {
      const my = state.world.getSurfaceY(mx, mz);
      if (my > SEA_LEVEL) {
        const bAt = state.world.getBiomeAt(mx, mz);
        const roll = Math.random();
        const mType = (bAt === 'Volcanic Badlands' && roll < 0.5) ? 'magma'
          : ((bAt === 'Snowy Peaks' && roll < 0.45) ? 'wraith'
          : (roll < 0.45 ? 'zombie' : (roll < 0.75 ? 'skeleton' : 'creeper')));
        spawnMob(mType, mx + 0.5, my, mz + 0.5);
      }
    }
  } else if (state.dimension === 'nether' && state.mode === 'survival' && mobs.length < 10 && Math.random() < dt * 0.25) {
    const ang = Math.random() * Math.PI * 2, dist = 14 + Math.random() * 12;
    const mx = Math.floor(player.x + Math.cos(ang) * dist), mz = Math.floor(player.z + Math.sin(ang) * dist);
    if (state.world.chunks.has(state.world.chunkKey(Math.floor(mx / CHUNK_SIZE), Math.floor(mz / CHUNK_SIZE)))) {
      const mType = Math.random() < 0.35 ? 'magma' : 'blaze';
      const sy = state.world.getSurfaceY(mx, mz);
      const belowBlk = state.world.getBlock(mx, sy - 1, mz);
      const feetBlk = state.world.getBlock(mx, sy, mz);
      const headBlk = state.world.getBlock(mx, sy + 1, mz);
      if (belowBlk !== BLOCK.LAVA && belowBlk !== BLOCK.AIR && feetBlk === BLOCK.AIR && headBlk === BLOCK.AIR) {
        const spawnY = mType === 'blaze' ? Math.min(40, Math.max(sy + 1.5, 22)) : sy;
        if (state.world.getBlock(mx, Math.floor(spawnY), mz) === BLOCK.AIR && state.world.getBlock(mx, Math.floor(spawnY) + 1, mz) === BLOCK.AIR) {
          spawnMob(mType, mx + 0.5, spawnY, mz + 0.5);
        }
      }
    }
  }

  for (let i = mobs.length - 1; i >= 0; i--) {
    const m = mobs[i], distP = Math.hypot(player.x - m.x, player.z - m.z);
    if (state.dimension === 'sanctum' && m.isBoss && m.y < 6) {
      m.x = 8.5; m.y = 29.5; m.z = 35.5;
      m.vx = 0; m.vy = 0; m.vz = 0;
      m.mesh.position.set(m.x, m.y, m.z);
    }
    if ((m.y < -4 && !m.isBoss) || (distP > 95 && !m.isBoss && !m.tamed && !m.isStoryTarget && m.type !== 'villager')) {
      cleanupEntityMesh(m.mesh); mobs.splice(i, 1); continue;
    }
    if (!isNight && !bloodSiege && !m.sunImmune && !m.isStoryTarget && (m.type === 'zombie' || m.type === 'skeleton') && state.dimension === 'overworld') {
      m.hp -= dt * 3.5; m.hurtTimer = 0.15; if (m.hp <= 0) { cleanupEntityMesh(m.mesh); mobs.splice(i, 1); continue; }
    }
    if (m.hurtTimer > 0) m.hurtTimer = Math.max(0, m.hurtTimer - dt);
    if (m.shieldBrokenTimer > 0) {
      m.shieldBrokenTimer = Math.max(0, m.shieldBrokenTimer - dt);
      if (m.shieldBrokenTimer <= 0 && m.type === 'titan' && m.phase2 && m.extra && m.extra.shieldRing) {
        m.extra.shieldRing.visible = true;
      }
    }
    const baseEmissive = m.type === 'blaze' ? 0xf97316 : (m.type === 'wraith' ? 0x0284c7 : (m.type === 'magma' ? 0xea580c : 0x000000));
    for (let k = 0; k < m.mats.length; k++) m.mats[k].emissive.setHex(m.hurtTimer > 0 ? 0x991b1b : baseEmissive);
    if (m.attackCd > 0) m.attackCd -= dt;
    if (m.fireCd > 0) m.fireCd -= dt;

    if (m.type === 'blaze' || m.type === 'wraith') {
      if (m.extra && m.extra.rods) m.extra.rods.rotation.y += dt * 4.5;
      const surf = state.world.getSurfaceY(Math.floor(m.x), Math.floor(m.z));
      const targetY = Math.max(surf + (m.type === 'wraith' ? 1.6 : 2.2), player.y + 1.4) + Math.sin(postUniforms.uTime.value * 3 + i) * 0.4;
      m.y += (targetY - m.y) * Math.min(1, dt * 3.2);
      m.yaw = Math.atan2(player.x - m.x, player.z - m.z);
      if (distP > 8 && distP < 26) { m.x += Math.sin(m.yaw) * 2.6 * dt; m.z += Math.cos(m.yaw) * 2.6 * dt; }
      if (state.mode === 'survival' && distP < 24 && m.fireCd <= 0) {
        m.fireCd = m.type === 'wraith' ? 2.1 : 2.2;
        shootHostileBolt(m, 19, 0.3, m.type === 'wraith' ? 0x38bdf8 : 0xf97316, 5, m.type === 'wraith' ? 0 : 0.8, true);
      }
      m.mesh.position.set(m.x, m.y, m.z); m.mesh.rotation.y = m.yaw;
      continue;
    }

    if (m.type === 'wolf' && m.tamed) {
      if (m.sitting) {
        m.vx = 0; m.vz = 0;
      } else {
        if (distP > 30) {
          const wSpots = [[1.4,0,1.4],[-1.4,0,1.4],[1.4,0,-1.4],[-1.4,0,-1.4],[0,0.2,0]];
          for (let ws = 0; ws < wSpots.length; ws++) {
            const wx = player.x + wSpots[ws][0], wy = player.y + 0.3 + wSpots[ws][1], wz = player.z + wSpots[ws][2];
            if (!state.world.isSolid(Math.floor(wx), Math.floor(wy), Math.floor(wz)) && !state.world.isSolid(Math.floor(wx), Math.floor(wy + 0.8), Math.floor(wz))) {
              m.x = wx; m.y = wy; m.z = wz; m.vx = m.vy = m.vz = 0; break;
            }
          }
        }
        let targetIdx = -1, bestD = 15;
        for (let h = 0; h < mobs.length; h++) {
          if (!mobs[h].hostile) continue;
          const hd = Math.hypot(mobs[h].x - m.x, mobs[h].z - m.z);
          if (hd < bestD) { bestD = hd; targetIdx = h; }
        }
        if (targetIdx !== -1) {
          const tm = mobs[targetIdx];
          m.yaw = Math.atan2(tm.x - m.x, tm.z - m.z);
          m.vx = Math.sin(m.yaw) * 5.2; m.vz = Math.cos(m.yaw) * 5.2;
          if (bestD < 1.8 && m.attackCd <= 0) {
            m.attackCd = 0.85; sfx.bark();
            const prevLen = mobs.length;
            hitMob(targetIdx, 6, Math.sin(m.yaw), Math.cos(m.yaw), false);
            if (mobs.length < prevLen && targetIdx < i) i--;
          }
        } else if (distP > 3.2) {
          m.yaw = Math.atan2(player.x - m.x, player.z - m.z);
          m.vx = Math.sin(m.yaw) * 4.5; m.vz = Math.cos(m.yaw) * 4.5;
        } else {
          m.vx = 0; m.vz = 0;
        }
      }
    } else {
      const aggroR = m.type === 'titan' ? 30 : (m.isBoss ? 24 : 20);
      if (m.type === 'titan' && m.extra && m.extra.shieldRing && m.extra.shieldRing.visible) {
        m.extra.shieldRing.rotation.y += dt * 2.4;
      }
      if (m.hostile && state.mode === 'survival' && distP < aggroR) {
        m.yaw = Math.atan2(player.x - m.x, player.z - m.z);
        if (m.type === 'skeleton') {
          const desired = distP > 11 ? 2.4 : (distP < 6 ? -1.8 : 0);
          m.vx = Math.sin(m.yaw) * desired; m.vz = Math.cos(m.yaw) * desired;
          if (m.fireCd <= 0) {
            m.fireCd = 2.4;
            shootHostileBolt(m, 22, 1.4, 0xf8fafc, 4, 0, false);
          }
        } else {
          const spd = m.type === 'titan' ? (m.phase2 ? 2.9 : 2.3) : (m.isBoss ? 2.2 : (m.type === 'magma' ? 3.1 : (m.type === 'zombie' ? 2.4 : 2.1)));
          m.vx = Math.sin(m.yaw) * spd; m.vz = Math.cos(m.yaw) * spd;
          if (m.type === 'magma' && m.vy === 0 && distP > 3 && distP < 12 && m.fireCd <= 0) {
            m.fireCd = 2.4;
            m.vy = 7.4;
            spawnParticles(m.x - 0.5, m.y, m.z - 0.5, 0xf97316, 6);
          }
          if (m.type === 'titan') {
            if (distP > 4.5 && distP < 28 && m.fireCd <= 0) {
              m.fireCd = m.phase2 ? 2.0 : 2.9;
              shootHostileBolt(m, 20, 0.25, 0xa855f7, m.phase2 ? 7 : 5, 0.6, true);
            }
            m.slamCd = (m.slamCd || 5.5) - dt;
            if (distP < 9.0 && m.slamCd <= 0) {
              m.slamCd = m.phase2 ? 4.4 : 5.8;
              sfx.explode(m.x, m.z);
              spawnParticles(m.x - 0.5, m.y + 0.3, m.z - 0.5, 0x22d3ee, 16);
              spawnParticles(m.x - 0.5, m.y + 0.4, m.z - 0.5, 0xa855f7, 14);
              if (player.onGround && distP < 6.8) {
                player.vy = 6.2; player.onGround = false;
                damagePlayer(m.phase2 ? 8 : 6, i);
                if (m.hp <= 0 || mobs[i] !== m) continue;
              }
            }
          }
          if (m.type === 'creeper' && distP < 2.6) {
            if (m.fuseTimer === 0) sfx.hiss();
            m.fuseTimer += dt; m.mesh.scale.setScalar(1 + Math.sin(m.fuseTimer * 28) * 0.08);
            if (m.fuseTimer > 1.25) {
              const ex = Math.floor(m.x), ey = Math.floor(m.y), ez = Math.floor(m.z);
              const nextMobRef = i > 0 ? mobs[i - 1] : null;
              cleanupEntityMesh(m.mesh);
              mobs.splice(i, 1);
              triggerExplosion(ex, ey, ez, 3.0);
              if (nextMobRef) {
                const nextIdx = mobs.indexOf(nextMobRef);
                i = nextIdx !== -1 ? nextIdx + 1 : Math.min(i, mobs.length);
              } else {
                i = Math.min(i, mobs.length);
              }
              continue;
            }
          } else {
            if (m.type === 'creeper' && m.fuseTimer > 0 && distP > 4.2) {
              m.fuseTimer = Math.max(0, m.fuseTimer - dt * 2.0);
              m.mesh.scale.setScalar(1);
            }
            if ((m.type === 'zombie' || m.type === 'magma' || m.isBoss) && distP < (m.isBoss ? 2.6 : 1.65) && m.attackCd <= 0) {
              damagePlayer(m.type === 'titan' ? 8 : (m.isBoss ? 6 : (m.type === 'magma' ? 5 : 3)), i);
              if (m.hp <= 0 || mobs[i] !== m) continue;
              m.attackCd = m.isBoss ? 1.45 : 1.1;
            }
          }
        }
      } else {
        m.aiTimer -= dt;
        if (m.aiTimer <= 0) {
          m.aiTimer = 2 + Math.random() * 4;
          if (m.type === 'villager' && distP < 6) {
            m.yaw = Math.atan2(player.x - m.x, player.z - m.z); m.vx = 0; m.vz = 0;
          } else if (Math.random() < 0.65) { m.yaw = Math.random() * Math.PI * 2; m.vx = Math.sin(m.yaw) * 1.3; m.vz = Math.cos(m.yaw) * 1.3; }
          else { m.vx = 0; m.vz = 0; }
        }
      }
    }

    m.vy = Math.max(-28, m.vy - 22 * dt);
    const nx = m.x + m.vx * dt, nz = m.z + m.vz * dt;
    const mobR = m.isBoss ? 0.55 : 0.28;
    const tallMob = m.type === 'zombie' || m.type === 'skeleton' || m.type === 'creeper' || m.type === 'villager' || m.isBoss;
    const hitX = collidesFootprint(nx, m.y + 0.3, m.z, mobR) || (tallMob && collidesFootprint(nx, m.y + 1.35, m.z, mobR));
    if (!hitX) m.x = nx; else if (m.vy === 0) m.vy = 6.8;
    const hitZ = collidesFootprint(m.x, m.y + 0.3, nz, mobR) || (tallMob && collidesFootprint(m.x, m.y + 1.35, nz, mobR));
    if (!hitZ) m.z = nz; else if (m.vy === 0) m.vy = 6.8;

    const mTotalDy = m.vy * dt;
    const mSub = Math.abs(mTotalDy) > 0.45 ? Math.ceil(Math.abs(mTotalDy) / 0.45) : 1;
    const mStepDy = mTotalDy / mSub;
    for (let ms = 0; ms < mSub; ms++) {
      const ny = m.y + mStepDy;
      if (m.vy < 0) {
        if (!collidesFootprint(m.x, ny, m.z, mobR)) m.y = ny;
        else { m.y = Math.floor(ny) + 1; m.vy = 0; break; }
      } else if (m.vy > 0) {
        const headY = ny + (tallMob ? 1.85 : 0.9);
        if (!collidesFootprint(m.x, headY, m.z, mobR)) m.y = ny;
        else { m.vy = 0; break; }
      }
    }

    const spdH = Math.hypot(m.vx, m.vz);
    if (spdH > 0.15) {
      m.walkPhase += dt * spdH * 4.5; const swing = Math.sin(m.walkPhase) * 0.55;
      for (let l = 0; l < m.legs.length; l++) m.legs[l].rotation.x = (l % 2 === 0 ? swing : -swing);
    } else {
      const legDamp = Math.pow(0.001, dt);
      for (let l = 0; l < m.legs.length; l++) m.legs[l].rotation.x *= legDamp;
    }

    m.mesh.position.set(m.x, m.y, m.z); m.mesh.rotation.y = m.yaw;
  }

  let activeBoss = null, bestBossD = state.dimension === 'sanctum' ? 42 : 26;
  for (let i = 0; i < mobs.length; i++) {
    if (!mobs[i].isBoss) continue;
    const d = Math.hypot(player.x - mobs[i].x, player.z - mobs[i].z);
    if (d < bestBossD) { bestBossD = d; activeBoss = mobs[i]; }
  }
  const bWrap = document.getElementById('boss-bar-wrap');
  if (activeBoss) {
    if (bWrap && bWrap.style.display !== 'block') bWrap.style.display = 'block';
    const titleEl = document.getElementById('boss-title');
    const fillEl = document.getElementById('boss-bar-fill');
    if (activeBoss.type === 'titan') {
      const nextTitle = activeBoss.phase2
        ? (activeBoss.shieldBrokenTimer > 0 ? '⚡ VOID TITAN · SHIELD SHATTERED!' : '🛡️ VOID TITAN · PHASE 2 AEGIS')
        : '👑 VOID TITAN · HEART OF ECHO';
      setHudText(titleEl, nextTitle);
      if (titleEl && titleEl.style.color !== 'rgb(56, 189, 248)') titleEl.style.color = '#38bdf8';
      if (fillEl && !fillEl.dataset.titanBg) {
        fillEl.style.background = 'linear-gradient(90deg, #7c3aed, #06b6d4, #facc15)';
        fillEl.dataset.titanBg = '1';
      }
    } else {
      setHudText(titleEl, 'OBSIDIAN GOLEM BOSS');
      if (titleEl && titleEl.style.color !== 'rgb(251, 146, 60)') titleEl.style.color = '#fb923c';
      if (fillEl && fillEl.dataset.titanBg !== '0') {
        fillEl.style.background = 'linear-gradient(90deg, #dc2626, #f97316, #facc15)';
        fillEl.dataset.titanBg = '0';
      }
    }
    setHudText('boss-hp-txt', `${Math.max(0, activeBoss.hp)} / ${activeBoss.maxHp}`);
    const pctW = `${Math.max(0, (activeBoss.hp / activeBoss.maxHp) * 100).toFixed(1)}%`;
    if (fillEl && fillEl.style.width !== pctW) fillEl.style.width = pctW;
  } else if (bWrap && bWrap.style.display !== 'none') {
    bWrap.style.display = 'none';
  }
}

function setWeatherMode(mode) {
  const wasWet = state.weather === 'rain' || state.weather === 'storm';
  state.weather = mode;
  state.rain = (mode === 'rain' || mode === 'storm');
  if (wasWet && mode === 'clear') state.rainbowTimer = 45;
  const btn = document.getElementById('btn-toggle-rain');
  const lbl = document.getElementById('val-weather');
  const pretty = mode.charAt(0).toUpperCase() + mode.slice(1);
  if (btn) { btn.textContent = `Weather: ${pretty}`; btn.classList.toggle('active', mode !== 'clear'); }
  if (lbl) lbl.textContent = pretty;
  if (window.syncReactStudio && state.studioOpen) window.syncReactStudio();
}

const _skyBlood = new THREE.Color(0x2a0610), _skyBloodTop = new THREE.Color(0x140208);

function updateCoopPingVisual(dt) {
  if (typeof coopPingMesh === 'undefined' || !coopPingMesh) return;
  if (!state.coopPing || state.coopPing.life <= 0) {
    coopPingMesh.visible = false;
    state.coopPing = null;
    return;
  }
  state.coopPing.life -= dt;
  if (state.coopPing.dim !== state.dimension) {
    coopPingMesh.visible = false;
    return;
  }
  coopPingMesh.visible = true;
  coopPingMesh.position.set(state.coopPing.x, state.coopPing.y + 22, state.coopPing.z);
  coopPingMat.opacity = 0.22 + Math.sin(postUniforms.uTime.value * 5.2) * 0.14;
}

function updateSkyAndWeather(dt) {
  state.timeOfDay += dt / 300;
  if (state.timeOfDay >= 1) { state.timeOfDay -= 1; state.dayCount++; }
  updateCoopPingVisual(dt);
  waterTex.offset.x = (waterTex.offset.x + dt * 0.08) % 1;
  waterTex.offset.y = (waterTex.offset.y + dt * 0.05) % 1;
  waterUniforms.uTime.value += dt;
  auroraUniforms.uTime.value += dt;
  causticUniforms.uTime.value += dt;
  postUniforms.uTime.value += dt;

  for (let i = lightningBolts.length - 1; i >= 0; i--) {
    const b = lightningBolts[i];
    b.life -= dt;
    if (b.life <= 0) {
      scene.remove(b.line); b.geo.dispose(); b.mat.dispose();
      lightningBolts.splice(i, 1);
    } else {
      b.mat.opacity = Math.min(1, b.life / 0.25);
    }
  }

  skyDomeMesh.position.copy(camera.position);
  const farNeed = Math.max(420, state.renderDist * 46);
  if (camera.far !== farNeed) { camera.far = farNeed; camera.updateProjectionMatrix(); }

  if (state.dimension === 'sanctum') {
    if (player.y < 6) {
      if (typeof exitVehicle === 'function') exitVehicle();
      player.x = 8.5; player.y = 29.5; player.z = 8.5;
      player.vx = player.vy = player.vz = 0; player.fallStartY = 29.5;
      sfx.portal();
      showToast('Rift Catch: Returned to Echo Sanctum Plinth!');
    }
    causticUniforms.uEnabled.value = 0.0;
    scene.background.copy(_skySanctum); scene.fog.color.copy(_skySanctum);
    scene.fog.density = 0.0105;
    skyUniforms.uHorizonColor.value.copy(_skySanctum);
    skyUniforms.uTopColor.value.copy(_skySanctumTop);
    skyUniforms.uSunGlow.value = 0.18; skyUniforms.uHorizonGlow.value = 0.0;
    sunLight.intensity = 0.72; hemiLight.intensity = 0.78; starMat.opacity = 0.95;
    starField.position.set(player.x, player.y * 0.2, player.z);
    sunMesh.visible = moonMesh.visible = cloudGroup.visible = rainPoints.visible = snowPoints.visible = rainbowMesh.visible = false;
    fireflyPoints.visible = bubblePoints.visible = emberPoints.visible = false;
    auroraMesh.visible = true;
    auroraMesh.position.set(player.x, player.y + 34, player.z);
    auroraUniforms.uOpacity.value = 0.92;
    sanctumOrbPoints.visible = true;
    sanctumOrbPoints.position.set(player.x, player.y, player.z);
    const oPos = sanctumOrbGeo.attributes.position.array;
    const tOrb = postUniforms.uTime.value;
    for (let i = 0; i < sanctumOrbCount; i++) {
      oPos[i * 3] += Math.sin(tOrb * 0.9 + i) * dt * 0.35;
      oPos[i * 3 + 1] += Math.cos(tOrb * 1.1 + i * 1.3) * dt * 0.35;
      oPos[i * 3 + 2] += Math.cos(tOrb * 0.8 + i * 0.7) * dt * 0.35;
    }
    sanctumOrbGeo.attributes.position.needsUpdate = true;
    updateMissionBeacon();
    checkMysteryProximity(dt, true);
    sfx.updateMusic(dt, 'sanctum', true);
    return true;
  }
  sanctumOrbPoints.visible = false;

  if (state.dimension === 'nether') {
    updateMissionBeacon();
    causticUniforms.uEnabled.value = 0.0;
    scene.background.copy(_skyNether); scene.fog.color.copy(_skyNether);
    scene.fog.density = 0.017;
    skyUniforms.uHorizonColor.value.copy(_skyNether);
    skyUniforms.uTopColor.value.copy(_skyNetherTop);
    skyUniforms.uSunGlow.value = 0.0; skyUniforms.uHorizonGlow.value = 0.0;
    sunLight.intensity = 0.45; hemiLight.intensity = 0.65; starMat.opacity = 0;
    sunMesh.visible = moonMesh.visible = cloudGroup.visible = rainPoints.visible = snowPoints.visible = auroraMesh.visible = rainbowMesh.visible = false;
    fireflyPoints.visible = bubblePoints.visible = false;
    emberPoints.visible = true;
    emberPoints.position.set(player.x, player.y, player.z);
    const ePos = emberGeo.attributes.position.array;
    const tEm = postUniforms.uTime.value;
    for (let i = 0; i < emberCount; i++) {
      ePos[i * 3] += Math.sin(tEm * 1.4 + i) * dt * 0.4;
      ePos[i * 3 + 1] += dt * (1.2 + (i % 5) * 0.25);
      if (ePos[i * 3 + 1] > 14) ePos[i * 3 + 1] = -6;
    }
    emberGeo.attributes.position.needsUpdate = true;
    sfx.updateMusic(dt, 'nether', true);
    return true;
  }
  emberPoints.visible = false;
  causticUniforms.uEnabled.value = (player.headInWater || player.inWater) ? 1.0 : 0.0;
  sunMesh.visible = moonMesh.visible = cloudGroup.visible = true;
  auroraMesh.visible = state.auroraEnabled;

  const angle = state.timeOfDay * Math.PI * 2, sunY = Math.sin(angle), sunX = Math.cos(angle);
  const sunDist = Math.max(160, state.renderDist * 26);
  const sunScale = sunDist / 110;
  sunMesh.scale.setScalar(sunScale);
  moonMesh.scale.setScalar(sunScale);
  sunMesh.position.set(player.x + sunX * sunDist, player.y + sunY * sunDist, player.z - 20 * sunScale);
  moonMesh.position.set(player.x - sunX * sunDist, player.y - sunY * sunDist, player.z - 20 * sunScale);
  sunHalo.visible = sunY > -0.12 && !state.rain;
  moonHalo.visible = sunY < 0.12 && !state.rain;
  starField.position.set(player.x, player.y * 0.2, player.z);
  const auroraScale = Math.max(1.25, state.renderDist * 0.22);
  auroraMesh.scale.set(auroraScale, 1, auroraScale);
  sunLight.position.set(player.x + sunX * 55, player.y + Math.max(12, sunY * 55), player.z - 15);
  sunLight.target.position.set(player.x, player.y, player.z);
  skyUniforms.uSunDir.value.set(sunX * sunDist, sunY * sunDist, -20 * sunScale).normalize();

  const dayFactor = Math.max(0, Math.min(1, (sunY + 0.15) / 0.55));
  const sunsetFactor = Math.max(0, 1 - Math.abs(sunY) * 4.5);
  const bloodNight = (state.bloodMoon || (state.dayCount > 1 && state.dayCount % 5 === 0)) && dayFactor < 0.45;
  _skyWork.copy(bloodNight ? _skyBlood : _skyNight).lerp(state.celShaded ? _skyAnime : _skyDay, dayFactor);
  _skyTopWork.copy(bloodNight ? _skyBloodTop : _skyNightTop).lerp(state.celShaded ? _skyAnimeTop : _skyDayTop, dayFactor);
  _cloudWork.copy(_cloudNight).lerp(_cloudDay, dayFactor);
  if (bloodNight && moonHalo && moonHalo.material) moonHalo.material.color.setHex(0xef4444);
  else if (moonHalo && moonHalo.material) moonHalo.material.color.setHex(0xe2e8f0);

  if (sunsetFactor > 0.05) {
    _skyWork.lerp(_skySunset, sunsetFactor * 0.58);
    _skyTopWork.lerp(_skySunsetTop, sunsetFactor * 0.45);
    _cloudWork.lerp(_cloudSunset, sunsetFactor * 0.72);
  }
  if (state.rain) {
    const rw = state.weather === 'storm' ? 0.72 : 0.48;
    _skyWork.lerp(_skyRain, rw);
    _skyTopWork.lerp(_skyRainTop, rw);
    _cloudWork.lerp(_cloudStorm, rw);
  } else if (state.weather === 'snow') {
    _skyWork.lerp(_skyRain, 0.28);
    _cloudWork.lerp(_cloudDay, 0.35);
  }

  scene.background.copy(_skyWork); scene.fog.color.copy(_skyWork);
  const baseFog = Math.min(0.015, Math.max(0.0052, 0.62 / Math.max(42, state.renderDist * 16)));
  scene.fog.density = baseFog + (state.rain ? (state.weather === 'storm' ? 0.0065 : 0.0042) : 0);
  if (player.headInWater) {
    scene.fog.color.copy(_underwaterFog);
    scene.fog.density = 0.068;
  }
  skyUniforms.uHorizonColor.value.copy(_skyWork);
  skyUniforms.uTopColor.value.copy(_skyTopWork);
  skyUniforms.uSunGlow.value = state.rain ? 0.12 : Math.max(0.18, dayFactor * 0.85 + sunsetFactor * 0.55);
  skyUniforms.uHorizonGlow.value = state.rain ? 0.0 : sunsetFactor * 0.9;
  cloudMat.color.copy(_cloudWork);

  sunLight.intensity = (state.celShaded ? 0.36 : 0.22) + dayFactor * (state.rain ? (state.weather === 'storm' ? 0.42 : 0.58) : 0.86);
  hemiLight.intensity = (state.celShaded ? 0.36 : 0.26) + dayFactor * 0.42;
  starMat.opacity = Math.max(0, (1 - dayFactor * 1.5) * 0.9);
  auroraMesh.position.set(player.x, player.y + 42, player.z);
  if (state.auroraOverdrive > 0) {
    state.auroraOverdrive = Math.max(0, state.auroraOverdrive - dt);
    auroraMesh.visible = true;
    auroraUniforms.uOpacity.value = 0.95;
  } else {
    auroraUniforms.uOpacity.value = state.auroraEnabled ? Math.max(0, (1 - dayFactor * 1.65) * 0.78) : 0;
  }

  if (state.rainbowTimer > 0 && dayFactor > 0.35 && !state.rain) {
    state.rainbowTimer = Math.max(0, state.rainbowTimer - dt);
    rainbowMesh.visible = true;
    rainbowMesh.position.set(player.x, player.y + 6, player.z - 42);
    rainbowUniforms.uOpacity.value = Math.min(1, state.rainbowTimer / 5) * dayFactor;
  } else {
    rainbowMesh.visible = false;
  }

  cloudGroup.position.x = player.x; cloudGroup.position.z = player.z;
  cloudGroup.children.forEach(c => { c.position.x += dt * 1.4; if (c.position.x > 100) c.position.x = -100; });

  const biomeNow = state.world ? state.world.getBiomeAt(Math.floor(player.x), Math.floor(player.z)) : 'Plains';
  const snowActive = state.weather === 'snow' || (biomeNow === 'Snowy Peaks' && !state.rain);
  rainPoints.visible = state.rain && !snowActive;
  if (rainPoints.visible) {
    rainPoints.position.set(player.x, player.y, player.z);
    const pos = rainGeo.attributes.position.array;
    for (let i = 0; i < rainCount; i++) { pos[i * 3 + 1] -= dt * 24; if (pos[i * 3 + 1] < -8) pos[i * 3 + 1] = 22; }
    rainGeo.attributes.position.needsUpdate = true;
  }

  snowPoints.visible = snowActive;
  if (snowActive) {
    snowPoints.position.set(player.x, player.y, player.z);
    const sPos = snowGeo.attributes.position.array;
    const tNow = postUniforms.uTime.value;
    for (let i = 0; i < snowCount; i++) {
      sPos[i * 3] += Math.sin(tNow + i) * dt * 0.85;
      sPos[i * 3 + 1] -= dt * 3.6;
      if (sPos[i * 3 + 1] < -8) sPos[i * 3 + 1] = 24;
    }
    snowGeo.attributes.position.needsUpdate = true;
  }

  if (state.weather === 'storm' && state.started) {
    state.stormTimer -= dt;
    if (state.stormTimer <= 0) {
      state.stormTimer = 7 + Math.random() * 8;
      const ang = Math.random() * Math.PI * 2, dist = 18 + Math.random() * 22;
      const lx = Math.floor(player.x + Math.cos(ang) * dist), lz = Math.floor(player.z + Math.sin(ang) * dist);
      const ly = state.world.getSurfaceY(lx, lz);
      strikeLightning(lx + 0.5, ly, lz + 0.5, true);
    }
  }

  const isNightNow = sunY < -0.1;
  bubblePoints.visible = !!player.headInWater;
  if (bubblePoints.visible) {
    bubblePoints.position.set(player.x, player.y, player.z);
    const bPos = bubbleGeo.attributes.position.array;
    const tBu = postUniforms.uTime.value;
    for (let i = 0; i < bubbleCount; i++) {
      bPos[i * 3] += Math.sin(tBu * 2.2 + i) * dt * 0.25;
      bPos[i * 3 + 1] += dt * (1.5 + (i % 4) * 0.3);
      if (bPos[i * 3 + 1] > 6) bPos[i * 3 + 1] = -4;
    }
    bubbleGeo.attributes.position.needsUpdate = true;
  }

  fireflyPoints.visible = isNightNow && !state.rain && !player.headInWater;
  if (fireflyPoints.visible) {
    fireflyPoints.position.set(player.x, player.y, player.z);
    const fPos = fireflyGeo.attributes.position.array;
    const tFf = postUniforms.uTime.value;
    for (let i = 0; i < fireflyCount; i++) {
      fPos[i * 3] += Math.sin(tFf * 1.1 + i * 1.7) * dt * 0.45;
      fPos[i * 3 + 1] += Math.cos(tFf * 1.6 + i) * dt * 0.25;
      fPos[i * 3 + 2] += Math.cos(tFf * 0.9 + i * 2.1) * dt * 0.45;
    }
    fireflyGeo.attributes.position.needsUpdate = true;
    fireflyMat.opacity = 0.55 + Math.sin(tFf * 3.2) * 0.32;
  }

  updateMissionBeacon();
  checkMysteryProximity(dt, isNightNow);
  sfx.updateMusic(dt, 'overworld', isNightNow);
  return isNightNow;
}

function updateMissionBeacon() {
  if (typeof missionBeaconMesh === 'undefined' || !missionBeaconMesh) return;
  const m = (state.started && typeof getActiveStoryMission === 'function') ? getActiveStoryMission() : null;
  if (!m || m.targetDim !== state.dimension) {
    missionBeaconMesh.visible = false;
    return;
  }
  missionBeaconMesh.visible = true;
  missionBeaconMesh.position.set(m.tx, m.ty + 28, m.tz);
  const pulse = 0.20 + Math.sin(postUniforms.uTime.value * 3.8) * 0.11;
  missionBeaconMat.opacity = pulse;
  const col = (m.event === 'kill_hostile' || m.event === 'kill_guardian' || m.event === 'slay_frost_wraith' || m.event === 'defeat_void_titan') ? 0xf43f5e
    : ((m.event === 'activate_portal' || m.event === 'enter_sanctum' || m.event === 'ignite_sanctum_core') ? 0x22d3ee : 0xfacc15);
  missionBeaconMat.color.setHex(col);
}

let mysteryCheckTimer = 0, midnightRadioCd = 0;
function checkMysteryProximity(dt, isNightNow) {
  if (!state.started || typeof discoverMystery !== 'function') return;
  if (midnightRadioCd > 0) midnightRadioCd = Math.max(0, midnightRadioCd - dt);
  mysteryCheckTimer += dt;
  if (mysteryCheckTimer < 0.5) return;
  mysteryCheckTimer = 0;

  if (state.dimension === 'sanctum') {
    if (state.gameStyle === 'story' && state.storyStep === 11 && typeof spawnVoidTitanBoss === 'function' && !mobs.some(mb => mb.type === 'titan')) {
      spawnVoidTitanBoss();
    }
    if (Math.hypot(player.x - 8.5, player.z - 44.5) < 4.5) {
      if (!state.discoveries['creator_room']) {
        addItemToInventory(BLOCK.DIAMOND, 10, true);
        addItemToInventory(BLOCK.EMERALD, 16, true);
        discoverMystery('creator_room');
      }
      if (typeof triggerStoryEvent === 'function') {
        triggerStoryEvent('creator_room');
        if (state.storyStep === 10) triggerStoryEvent('ignite_sanctum_core');
      }
    }
    return;
  }
  if (state.dimension !== 'overworld') return;

  /* Ensure Crypt Stalker & Frost Wraith stay available during their active Story Missions */
  if (state.gameStyle === 'story' && state.storyStep === 1 && typeof spawnStoryStalker === 'function' && !mobs.some(mb => mb.type === 'zombie' && mb.isStoryTarget)) {
    spawnStoryStalker();
  }
  if (state.gameStyle === 'story' && state.storyStep === 8 && typeof spawnStoryWraith === 'function' && !mobs.some(mb => mb.type === 'wraith' && mb.isStoryTarget)) {
    spawnStoryWraith();
  }

  /* 1. Hidden Palace Crypt (below Palace throne floor) */
  if (player.x > 4 && player.x < 12 && player.z > -13 && player.z < -6 && player.y < (state.world.palaceRoofY - 9)) {
    if (!state.discoveries['palace_crypt']) discoverMystery('palace_crypt');
    if (typeof triggerStoryEvent === 'function') triggerStoryEvent('visit_crypt');
  }
  /* 2. Whispering Stonehenge (-24, -8) */
  const dStone = Math.hypot(player.x - (-24), player.z - (-8));
  if (!state.discoveries['stonehenge'] && dStone < 7.5) {
    discoverMystery('stonehenge');
  }
  /* 3. Abandoned Research Bunker Echo-09 (40, 24) */
  const dBunk = Math.hypot(player.x - 40, player.z - 24);
  if (dBunk < 6.5) {
    if (!state.discoveries['bunker_09']) discoverMystery('bunker_09');
    if (typeof triggerStoryEvent === 'function') triggerStoryEvent('collect_key');
  }
  /* 4. Sunken Abyss Shrine (-24, 40, y <= 19) */
  if (Math.hypot(player.x - (-24), player.z - 40) < 6.5 && player.y <= 19) {
    if (!state.discoveries['abyss_shrine']) discoverMystery('abyss_shrine');
    if (typeof triggerStoryEvent === 'function') triggerStoryEvent('dive_abyss_vault');
  }
  /* 4b. Sub-Zero Ice Citadel (-24, -24) */
  if (!state.discoveries['ice_citadel'] && Math.hypot(player.x - (-24), player.z - (-24)) < 7.5) {
    discoverMystery('ice_citadel');
  }
  /* 5. Floating Sky Monolith (-8, 24, y >= 47) */
  if (!state.discoveries['sky_monolith'] && Math.hypot(player.x - (-8), player.z - 24) < 7.0 && player.y >= 47) {
    discoverMystery('sky_monolith');
  }
  /* 6. Easter Egg: The Mystic Wishing Well (24, -24) */
  if (!state.discoveries['wishing_well'] && Math.hypot(player.x - 24, player.z - (-24)) < 5.0) {
    addItemToInventory(BLOCK.DIAMOND, 3, true);
    addItemToInventory(BLOCK.SLIME_BLOCK, 6, true);
    addItemToInventory(BLOCK.EMERALD, 5, true);
    spawnParticles(24, player.y + 1.5, -24, 0xfde047, 16);
    spawnParticles(24, player.y + 1.8, -24, 0x4ade80, 14);
    discoverMystery('wishing_well');
  }
  /* 7. Midnight Phantom Radio Intercept near Stonehenge or Bunker */
  if (isNightNow && midnightRadioCd <= 0 && (dStone < 13 || dBunk < 13)) {
    midnightRadioCd = 45;
    sfx.whisperBell();
    triggerCinematic('MIDNIGHT RADIO INTERCEPT', '📻 Unknown Frequency', '“...static... if anyone hears this... tune frequency [K] and find the door behind the Palace throne...”', 4800);
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]; p.life -= dt;
    if (p.life <= 0) { scene.remove(p.mesh); particles.splice(i, 1); continue; }
    p.vy -= 14 * dt;
    p.mesh.position.x += p.vx * dt; p.mesh.position.y += p.vy * dt; p.mesh.position.z += p.vz * dt;
    p.mesh.rotation.x += dt * 6; p.mesh.rotation.y += dt * 5; p.mesh.scale.setScalar(Math.max(0.01, p.life));
  }
}
