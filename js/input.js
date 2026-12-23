'use strict';

/* =========================================================================
   12. INPUT HANDLING (PC KEYBOARD/MOUSE + MOBILE ANALOG TOUCH CONTROLS)
   ========================================================================= */
const keys = {};
const gpInput = { jump: false, crouch: false };
function isJumpHeld() { return !!keys['Space'] || !!gpInput.jump; }
function isCrouchHeld() { return !!keys['KeyC'] || !!gpInput.crouch; }
let pointerLocked = false, isMouseDown = false, dragMoved = false, downX = 0, downY = 0, lastMouseX = 0, lastMouseY = 0;
let touchLookId = null, lastTX = 0, lastTY = 0;
let joyTouchId = null, joyMouseDrag = false, joyCenterX = 0, joyCenterY = 0, joyMaxR = 38;
let lastTouchJumpTime = 0;

function detectTouchDevice() {
  return ('ontouchstart' in window) ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
}

function updatePointerHint() {
  const el = document.getElementById('pointer-hint');
  if (!el) return;
  const isMob = document.body.classList.contains('mobile-ui');
  const activePlay = state.started && !state.paused && !state.invOpen && !state.chestOpen && !state.tradeOpen && !state.atlasOpen && !state.chatOpen && !state.dead && !state.studioOpen;
  el.style.display = (activePlay && !pointerLocked && !isMob) ? 'block' : 'none';
}

function setMobileControlsVisible(show) {
  const tc = document.getElementById('touch-controls');
  if (tc) tc.classList.toggle('visible', !!show);
  document.body.classList.toggle('mobile-ui', !!show);
  updatePointerHint();
}

function resetJoystickUI() {
  joyTouchId = null; joyMouseDrag = false;
  state.joyX = 0; state.joyY = 0; state.joySprint = false;
  const knob = document.getElementById('joystick-knob');
  if (knob) knob.style.transform = 'translate(0px, 0px)';
  const jBase = document.getElementById('mobile-joystick');
  if (jBase) jBase.classList.remove('sprinting');
}

function clearHeldKeys() {
  for (const k in keys) keys[k] = false;
  gpInput.jump = false; gpInput.crouch = false;
  isMouseDown = false; dragMoved = false; touchLookId = null;
  resetJoystickUI();
  miningState.active = false; miningState.progress = 0;
  state.zooming = false;
  const zOv = document.getElementById('zoom-overlay'); if (zOv) zOv.style.opacity = '0';
  const mp = document.getElementById('mine-progress-wrap'); if (mp) mp.style.display = 'none';
  if (typeof crackMesh !== 'undefined') crackMesh.visible = false;
}
window.addEventListener('blur', clearHeldKeys);

function requestPointerLockSafe() {
  if (document.body.classList.contains('mobile-ui')) return;
  try { if (canvas && canvas.requestPointerLock) { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } } catch (_) {}
}
function exitPointerLockSafe() {
  clearHeldKeys();
  try { if (document.pointerLockElement && document.exitPointerLock) { const r = document.exitPointerLock(); if (r && r.catch) r.catch(() => {}); } } catch (_) {}
}
document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === canvas;
  updatePointerHint();
});

function togglePOV() {
  const inVeh = !!(state.drivingCar || state.pilotingChopper || state.drivingBoat || state.drivingHoverbike || state.drivingMinisub);
  if (inVeh) {
    state.vehCamMode = ((state.vehCamMode || 0) + 1) % 3;
    player.vehLookOffset = 0;
    state.vehCamPos.init = false;
    const names = ['Chase', 'Hood', 'Wide'];
    const labels = ['Dynamic Chase Camera', 'Clear Hood & Dash Camera', 'Wide Cinematic Chase Camera'];
    const pb = document.getElementById('btn-pov');
    if (pb) pb.textContent = `${names[state.vehCamMode]} [V]`;
    const tpb = document.getElementById('touch-pov-btn');
    if (tpb) tpb.textContent = names[state.vehCamMode];
    showToast(labels[state.vehCamMode]);
    return;
  }
  state.thirdPerson = !state.thirdPerson;
  playerAvatar.visible = state.thirdPerson;
  handGroup.visible = state.started && !state.thirdPerson;
  document.getElementById('btn-pov').textContent = state.thirdPerson ? '3rd POV [V]' : '1st POV [V]';
  showToast(state.thirdPerson ? '3rd-Person Camera' : '1st-Person Camera');
}

function toggleShaderStyle() {
  state.celShaded = !state.celShaded;
  document.getElementById('btn-style').textContent = state.celShaded ? 'Anime Cel [G]' : '4K PBR [G]';
  document.getElementById('btn-style').classList.toggle('active', state.celShaded);
  const startSb = document.getElementById('btn-start-shader');
  if (startSb) startSb.textContent = `Shader: ${state.celShaded ? 'Anime Cel' : '4K PBR'}`;
  for (let i = 0; i < celOutlines.length; i++) celOutlines[i].visible = state.celShaded;
  opaqueMat.roughness = state.celShaded ? 0.95 : 0.78;
  renderer.toneMappingExposure = state.celShaded ? 1.10 : 1.02;
  showToast(state.celShaded ? 'Cel-Shaded Anime Daylight Mode' : '4K PBR Realism Mode');
}

function toggleTelemetry() {
  state.showTelemetry = !state.showTelemetry;
  document.getElementById('telemetry-hud').style.display = state.showTelemetry ? 'block' : 'none';
  document.getElementById('btn-f3').classList.toggle('active', state.showTelemetry);
}

function toggleMinimap() {
  state.showMinimap = !state.showMinimap;
  document.getElementById('minimap-wrap').classList.toggle('visible', state.showMinimap);
  document.getElementById('btn-map').classList.toggle('active', state.showMinimap);
  if (state.showMinimap) renderMinimap();
}

function toggleStudioDock() {
  if (!window.React || !window.ReactDOM || window.__studioUnavailable) {
    state.studioOpen = false;
    document.body.classList.remove('studio-open');
    const btn = document.getElementById('btn-studio');
    if (btn) btn.classList.remove('active');
    showToast('World Studio requires React 18 (unavailable offline / CDN blocked)');
    return;
  }
  state.studioOpen = !state.studioOpen;
  document.body.classList.toggle('studio-open', state.studioOpen);
  const btn = document.getElementById('btn-studio');
  if (btn) btn.classList.toggle('active', state.studioOpen);
  if (state.studioOpen) exitPointerLockSafe();
  updatePointerHint();
  if (window.syncReactStudio) window.syncReactStudio();
}

function capturePhotoScreenshot() {
  renderFrame();
  try {
    const url = renderer.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `REALCRAFT_Photo_${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    sfx.craft();
    showToast('Saved REALCRAFT 4K Photo (.png)!');
  } catch (err) {
    showToast('Photo capture blocked by browser security');
  }
}

function throwSelectedItem() {
  const slot = state.inventory[state.selectedSlot];
  if (!slot) return;
  if ((slot.id === BLOCK.RIFT_KEY || slot.id === BLOCK.CRYO_CORE || slot.id === BLOCK.ABYSS_PEARL) && state.gameStyle === 'story') {
    showToast('Cannot drop key Story Relics in Story Mode!');
    return;
  }
  _rayDir.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  const id = slot.id;
  if (state.mode === 'survival') {
    slot.count--;
    if (slot.count <= 0) state.inventory[state.selectedSlot] = null;
    computePlayerArmor(); renderHotbar();
  }
  spawnDroppedItem(player.x + _rayDir.x * 0.9, player.y + 1.35 + _rayDir.y * 0.6, player.z + _rayDir.z * 0.9, id, 1, 1.35);
  const d = droppedItems[droppedItems.length - 1];
  if (d) { d.vx = _rayDir.x * 6.5; d.vy = _rayDir.y * 5.0 + 2.5; d.vz = _rayDir.z * 6.5; }
  sfx.placeBlock();
}

function tryToggleVehicleBoarding() {
  if (exitVehicle()) return true;
  const ch = findNearestChopper(4.5);
  if (ch) { boardVehicle('chopper', ch); return true; }
  const nc = findNearestCar(4.5);
  if (nc) { boardVehicle('car', nc); return true; }
  const hb = (typeof findNearestHoverbike === 'function') ? findNearestHoverbike(4.4) : null;
  if (hb) { boardVehicle('hoverbike', hb); return true; }
  const sub = (typeof findNearestMinisub === 'function') ? findNearestMinisub(4.8) : null;
  if (sub) { boardVehicle('minisub', sub); return true; }
  const nb = findNearestBoat(4.6);
  if (nb) { boardVehicle('boat', nb); return true; }
  return false;
}

function applyLookDelta(dx, dy, scale = 0.0023) {
  const sens = scale * state.sensitivity;
  player.yaw -= dx * sens;
  player.pitch = Math.max(-Math.PI / 2 + 0.02, Math.min(Math.PI / 2 - 0.02, player.pitch - dy * sens));
  if (state.drivingCar || state.pilotingChopper || state.drivingBoat || state.drivingHoverbike || state.drivingMinisub) {
    const maxOff = state.vehCamMode === 1 ? 1.15 : Math.PI;
    player.vehLookOffset = Math.max(-maxOff, Math.min(maxOff, player.vehLookOffset - dx * sens));
    state.vehLookIdle = 0;
  }
}

window.addEventListener('keydown', (e) => {
  const act = document.activeElement;
  if (act && act.id === 'coop-chat-input') {
    if (e.code === 'Enter') { e.preventDefault(); if (typeof sendCoopChat === 'function') sendCoopChat(); }
    else if (e.code === 'Escape') { e.preventDefault(); if (typeof closeCoopChatBar === 'function') closeCoopChatBar(true); }
    return;
  }
  if (act && act.tagName === 'INPUT' && ['text', 'search', 'number', 'password'].includes((act.type || 'text').toLowerCase())) {
    if (e.code === 'Escape') act.blur();
    return;
  }
  if (e.code === 'F2') {
    e.preventDefault();
    if (e.repeat) return;
    if (state.started) capturePhotoScreenshot();
    return;
  }
  if (e.code === 'F3') {
    e.preventDefault();
    if (e.repeat) return;
    if (state.started) toggleTelemetry();
    return;
  }
  keys[e.code] = true;
  if (!state.started) return;
  if (e.code === 'Space' || e.code === 'Tab') e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (state.dead) return;
    if (state.chatOpen && typeof closeCoopChatBar === 'function') { closeCoopChatBar(true); return; }
    if (state.studioOpen) { toggleStudioDock(); requestPointerLockSafe(); return; }
    if (state.invOpen || state.chestOpen || state.tradeOpen || state.atlasOpen) { closeModals(); return; }
    if (state.paused) resumeGame(); else openPause();
    return;
  }
  if (state.paused || state.dead) return;
  if (e.code === 'KeyJ') {
    e.preventDefault();
    if (typeof toggleWorldAtlas === 'function') toggleWorldAtlas();
    return;
  }
  if (e.code === 'KeyE') {
    e.preventDefault();
    if (state.chestOpen || state.invOpen || state.tradeOpen || state.atlasOpen) { closeModals(); requestPointerLockSafe(); }
    else openInventory('craft');
    return;
  }
  if (state.invOpen || state.chestOpen || state.tradeOpen || state.atlasOpen || state.chatOpen) return;
  if (e.code === 'Tab') { toggleMinimap(); return; }
  if (e.code === 'KeyB') { e.preventDefault(); toggleStudioDock(); return; }
  if (e.code === 'KeyT' || e.code === 'Slash') {
    e.preventDefault();
    if (typeof openCoopChatBar === 'function') openCoopChatBar(e.code === 'Slash' ? '/' : '');
    return;
  }
  if (e.code === 'ControlLeft' || e.code === 'AltLeft') {
    if (typeof triggerTacticalDash === 'function') triggerTacticalDash();
  }
  if (e.code === 'KeyZ') {
    state.zooming = true;
    document.getElementById('zoom-overlay').style.opacity = '1';
  }
  if (e.code === 'KeyM') toggleGameMode();
  else if (e.code === 'KeyV') togglePOV();
  else if (e.code === 'KeyG') toggleShaderStyle();
  else if (e.code === 'KeyU') {
    if (typeof tuneActiveVehicle === 'function') tuneActiveVehicle(e.shiftKey);
  }
  else if (e.code === 'KeyY') {
    if (typeof sendCoopPing === 'function') sendCoopPing();
  }
  else if (e.code === 'KeyN') {
    sfx.init();
    sfx.musicEnabled = !sfx.musicEnabled;
    const mb = document.getElementById('btn-music');
    if (mb) { mb.textContent = `Music: ${sfx.musicEnabled ? 'On' : 'Off'}`; mb.classList.toggle('active', sfx.musicEnabled); }
    if (typeof saveUserPrefs === 'function') saveUserPrefs();
    if (window.syncReactStudio) window.syncReactStudio();
    showToast(sfx.musicEnabled ? 'Ambient Soundtrack Enabled' : 'Ambient Soundtrack Muted');
  }
  else if (e.code === 'KeyQ') throwSelectedItem();
  else if (e.code === 'KeyF') handleSecondaryAction();
  else if (e.code === 'KeyH' && state.drivingCar) { sfx.horn(); }
  else if (e.code === 'KeyK') {
    if (typeof triggerSignalEasterEgg === 'function') triggerSignalEasterEgg();
  }
  else if (e.code === 'KeyR') { tryToggleVehicleBoarding(); }
  else if (e.code === 'Space') {
    player.jumpBufferTimer = 0.14;
    const now = performance.now();
    if (state.mode === 'creative' && now - player.lastSpaceTime < 280) {
      player.flying = !player.flying; player.vy = 0; showToast(player.flying ? 'Flight Enabled' : 'Flight Disabled');
    }
    player.lastSpaceTime = now;
  } else if (e.code.startsWith('Digit')) {
    const n = parseInt(e.code.slice(5), 10);
    if (n >= 1 && n <= 9) { state.selectedSlot = n - 1; renderHotbar(); }
  }
});
window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
  if (e.code === 'KeyZ') {
    state.zooming = false;
    document.getElementById('zoom-overlay').style.opacity = '0';
  }
});

canvas.addEventListener('mousedown', (e) => {
  if (e.button === 1) {
    e.preventDefault();
    if (state.started && !state.paused && !state.invOpen && !state.chestOpen && !state.tradeOpen && !state.atlasOpen && !state.chatOpen && !state.dead) handlePickBlock();
    return;
  }
  if (!state.started || state.paused || state.invOpen || state.chestOpen || state.tradeOpen || state.atlasOpen || state.chatOpen || state.dead) return;
  sfx.init();
  document.getElementById('quick-drawer').classList.remove('open');
  if (!pointerLocked) requestPointerLockSafe();
  if (e.button === 0) {
    isMouseDown = true; dragMoved = false; downX = lastMouseX = e.clientX; downY = lastMouseY = e.clientY;
    player.swingTime = 0.22;
    if (!attackMobCheck()) miningState.active = true;
  } else if (e.button === 2) handleSecondaryAction();
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) {
    isMouseDown = false; dragMoved = false; miningState.active = false; miningState.progress = 0;
    document.getElementById('mine-progress-wrap').style.display = 'none'; crackMesh.visible = false;
  }
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('mousemove', (e) => {
  if (!state.started || state.paused || state.invOpen || state.chestOpen || state.tradeOpen || state.atlasOpen || state.chatOpen || state.dead) return;
  let dx = 0, dy = 0;
  if (pointerLocked) { dx = e.movementX || 0; dy = e.movementY || 0; }
  else if (isMouseDown && !joyMouseDrag) {
    dx = e.clientX - lastMouseX; dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX; lastMouseY = e.clientY;
    if (!dragMoved && Math.hypot(e.clientX - downX, e.clientY - downY) > 5) {
      dragMoved = true; miningState.active = false; miningState.progress = 0;
      document.getElementById('mine-progress-wrap').style.display = 'none'; crackMesh.visible = false;
    }
  } else return;
  applyLookDelta(dx, dy, 0.0023);
});
window.addEventListener('wheel', (e) => {
  if (!state.started || state.paused || state.invOpen || state.chestOpen || state.tradeOpen || state.atlasOpen || state.chatOpen || state.dead) return;
  state.selectedSlot = (state.selectedSlot + (e.deltaY > 0 ? 1 : 8)) % 9;
  renderHotbar();
}, { passive: true });

/* Multi-Touch Viewport Look (Strictly Per-Touch Identifier) */
canvas.addEventListener('touchstart', (e) => {
  if (!state.started || state.paused || state.invOpen || state.chestOpen || state.tradeOpen || state.atlasOpen || state.chatOpen || state.dead) return;
  sfx.init();
  document.getElementById('quick-drawer').classList.remove('open');
  if (state.touchForced === null && !document.body.classList.contains('mobile-ui')) setMobileControlsVisible(true);
  if (touchLookId === null && e.changedTouches.length > 0) {
    const t = e.changedTouches[0];
    touchLookId = t.identifier; lastTX = t.clientX; lastTY = t.clientY;
  }
}, { passive: true });
canvas.addEventListener('touchmove', (e) => {
  if (touchLookId === null) return;
  for (const t of e.changedTouches) {
    if (t.identifier === touchLookId) {
      const dx = t.clientX - lastTX, dy = t.clientY - lastTY;
      lastTX = t.clientX; lastTY = t.clientY;
      applyLookDelta(dx, dy, 0.0052);
      break;
    }
  }
}, { passive: true });
function releaseTouchLook(e) {
  if (touchLookId === null) return;
  for (const t of e.changedTouches) {
    if (t.identifier === touchLookId) { touchLookId = null; break; }
  }
}
canvas.addEventListener('touchend', releaseTouchLook, { passive: true });
canvas.addEventListener('touchcancel', releaseTouchLook, { passive: true });

/* 360° Smooth Analog Virtual Joystick */
const joyBase = document.getElementById('mobile-joystick');
const joyKnob = document.getElementById('joystick-knob');
function updateJoystickFromPoint(cx, cy) {
  if (!joyBase || !joyKnob) return;
  const dx = cx - joyCenterX, dy = cy - joyCenterY;
  const dist = Math.hypot(dx, dy);
  const clamped = Math.min(joyMaxR, dist);
  const ang = Math.atan2(dy, dx);
  const kx = Math.cos(ang) * clamped, ky = Math.sin(ang) * clamped;
  joyKnob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;
  const norm = dist / Math.max(1, joyMaxR);
  state.joyX = kx / Math.max(1, joyMaxR);
  state.joyY = ky / Math.max(1, joyMaxR);
  state.joySprint = norm > 0.82 && (-state.joyY > 0.35);
  joyBase.classList.toggle('sprinting', state.joySprint);
}
if (joyBase) {
  joyBase.addEventListener('touchstart', (e) => {
    e.preventDefault(); sfx.init();
    const r = joyBase.getBoundingClientRect();
    joyCenterX = r.left + r.width * 0.5;
    joyCenterY = r.top + r.height * 0.5;
    joyMaxR = Math.max(28, r.width * 0.36);
    const t = e.changedTouches[0];
    joyTouchId = t.identifier;
    updateJoystickFromPoint(t.clientX, t.clientY);
  }, { passive: false });
  joyBase.addEventListener('touchmove', (e) => {
    if (joyTouchId === null) return;
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId) { updateJoystickFromPoint(t.clientX, t.clientY); break; }
    }
  }, { passive: false });
  const endJoy = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId) { resetJoystickUI(); break; }
    }
  };
  joyBase.addEventListener('touchend', endJoy);
  joyBase.addEventListener('touchcancel', endJoy);

  joyBase.addEventListener('mousedown', (e) => {
    e.preventDefault(); e.stopPropagation(); sfx.init();
    const r = joyBase.getBoundingClientRect();
    joyCenterX = r.left + r.width * 0.5;
    joyCenterY = r.top + r.height * 0.5;
    joyMaxR = Math.max(28, r.width * 0.36);
    joyMouseDrag = true;
    updateJoystickFromPoint(e.clientX, e.clientY);
  });
  window.addEventListener('mousemove', (e) => {
    if (joyMouseDrag) updateJoystickFromPoint(e.clientX, e.clientY);
  });
  window.addEventListener('mouseup', () => {
    if (joyMouseDrag) resetJoystickUI();
  });
}

/* Mobile Action Arc Buttons */
const canMobileAct = () => state.started && !state.paused && !state.invOpen && !state.chestOpen && !state.tradeOpen && !state.atlasOpen && !state.chatOpen && !state.dead;
const tMine = document.getElementById('touch-mine');
if (tMine) {
  const stopMine = () => {
    miningState.active = false; miningState.progress = 0; crackMesh.visible = false;
    document.getElementById('mine-progress-wrap').style.display = 'none';
  };
  tMine.addEventListener('touchstart', (e) => { e.preventDefault(); if (!canMobileAct()) return; sfx.init(); player.swingTime = 0.22; if (!attackMobCheck()) miningState.active = true; }, { passive: false });
  tMine.addEventListener('touchend', stopMine);
  tMine.addEventListener('touchcancel', stopMine);
  tMine.addEventListener('mousedown', (e) => { e.preventDefault(); if (!canMobileAct()) return; sfx.init(); player.swingTime = 0.22; if (!attackMobCheck()) miningState.active = true; });
  tMine.addEventListener('mouseup', stopMine);
}

const tPlace = document.getElementById('touch-place');
if (tPlace) {
  tPlace.addEventListener('touchstart', (e) => { e.preventDefault(); if (!canMobileAct()) return; sfx.init(); handleSecondaryAction(); }, { passive: false });
  tPlace.addEventListener('click', (e) => { if (e.detail !== 0 && canMobileAct()) { sfx.init(); handleSecondaryAction(); } });
}

const tJump = document.getElementById('touch-jump');
if (tJump) {
  const pressJump = (e) => {
    e.preventDefault(); if (!canMobileAct()) return; sfx.init();
    keys['Space'] = true; player.jumpBufferTimer = 0.14;
    const now = performance.now();
    if (state.mode === 'creative' && now - lastTouchJumpTime < 300) {
      player.flying = !player.flying; player.vy = 0; showToast(player.flying ? 'Flight Enabled' : 'Flight Disabled');
    }
    lastTouchJumpTime = now;
  };
  const relJump = () => { keys['Space'] = false; };
  tJump.addEventListener('touchstart', pressJump, { passive: false });
  tJump.addEventListener('touchend', relJump);
  tJump.addEventListener('touchcancel', relJump);
  tJump.addEventListener('mousedown', pressJump);
  tJump.addEventListener('mouseup', relJump);
}

const tBoard = document.getElementById('touch-board');
if (tBoard) {
  tBoard.addEventListener('click', () => {
    if (!canMobileAct()) return;
    sfx.init();
    if (!tryToggleVehicleBoarding()) showToast('Walk near a Car, Chopper, or Boat to ride!');
  });
}

const tCrouch = document.getElementById('touch-crouch');
if (tCrouch) {
  const pressCrouch = (e) => { e.preventDefault(); if (!canMobileAct()) return; keys['KeyC'] = true; tCrouch.classList.add('active'); };
  const relCrouch = () => { keys['KeyC'] = false; tCrouch.classList.remove('active'); };
  tCrouch.addEventListener('touchstart', pressCrouch, { passive: false });
  tCrouch.addEventListener('touchend', relCrouch);
  tCrouch.addEventListener('touchcancel', relCrouch);
  tCrouch.addEventListener('mousedown', pressCrouch);
  tCrouch.addEventListener('mouseup', relCrouch);
}

const tJet = document.getElementById('touch-jetpack');
if (tJet) {
  const pressJet = (e) => {
    e.preventDefault();
    if (!canMobileAct()) return;
    sfx.init();
    const inBoostVeh = !!(state.drivingCar || state.drivingBoat || state.drivingHoverbike);
    const canJet = state.mode === 'creative' || countItem(BLOCK.JETPACK) > 0;
    if (!inBoostVeh && !canJet && typeof triggerTacticalDash === 'function') {
      triggerTacticalDash();
      return;
    }
    keys['KeyX'] = true; keys['ShiftLeft'] = true; tJet.classList.add('active');
  };
  const relJet = () => { keys['KeyX'] = false; keys['ShiftLeft'] = false; tJet.classList.remove('active'); };
  tJet.addEventListener('touchstart', pressJet, { passive: false });
  tJet.addEventListener('touchend', relJet);
  tJet.addEventListener('touchcancel', relJet);
  tJet.addEventListener('mousedown', pressJet);
  tJet.addEventListener('mouseup', relJet);
}

const tPov = document.getElementById('touch-pov-btn');
if (tPov) {
  tPov.addEventListener('click', () => { if (!canMobileAct()) return; sfx.init(); togglePOV(); });
}

/* =========================================================================
   12b. W3C GAMEPAD API SUPPORT (XBOX / DUALSENSE / MOBILE CONTROLLERS)
   ========================================================================= */
const gpPrevBtns = {};
let gpStickActive = false, gpMineActive = false;
function updateGamepad(dt) {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
  let pads;
  try { pads = navigator.getGamepads(); } catch (_) { return; }
  if (!pads) return;
  let gp = null;
  for (let i = 0; i < pads.length; i++) {
    if (pads[i] && pads[i].connected) { gp = pads[i]; break; }
  }
  if (!gp) {
    if (gpStickActive) { gpStickActive = false; state.joyX = 0; state.joyY = 0; state.joySprint = false; }
    gpInput.jump = false;
    gpInput.crouch = false;
    return;
  }

  const btn = (idx) => !!(gp.buttons[idx] && (gp.buttons[idx].pressed || gp.buttons[idx].value > 0.45));
  const justPressed = (idx) => {
    const cur = btn(idx);
    const was = !!gpPrevBtns[idx];
    gpPrevBtns[idx] = cur;
    return cur && !was;
  };

  if (!state.started) {
    if (justPressed(0) || justPressed(9)) {
      if (typeof launchGame === 'function') launchGame(false);
    }
    return;
  }

  if (justPressed(9)) {
    if (state.invOpen || state.chestOpen || state.tradeOpen || state.atlasOpen) closeModals();
    else if (state.paused) resumeGame();
    else openPause();
    return;
  }
  if (justPressed(8)) {
    if (typeof toggleWorldAtlas === 'function') toggleWorldAtlas();
    return;
  }
  if (state.paused || state.invOpen || state.chestOpen || state.tradeOpen || state.atlasOpen || state.chatOpen || state.dead) return;

  const lx = gp.axes[0] || 0, ly = gp.axes[1] || 0;
  const rx = gp.axes[2] || 0, ry = gp.axes[3] || 0;
  if (Math.hypot(lx, ly) > 0.16) {
    gpStickActive = true;
    state.joyX = lx;
    state.joyY = ly;
    state.joySprint = btn(10) || Math.hypot(lx, ly) > 0.88;
  } else if (gpStickActive && joyTouchId === null && !joyMouseDrag) {
    gpStickActive = false;
    state.joyX = 0;
    state.joyY = 0;
    state.joySprint = false;
  }

  if (Math.hypot(rx, ry) > 0.16) {
    applyLookDelta(rx * dt * 780, ry * dt * 580, 0.0023);
  }

  const aCur = btn(0);
  const aJust = aCur && !gpPrevBtns[0];
  gpPrevBtns[0] = aCur;
  gpInput.jump = aCur;
  if (aJust) player.jumpBufferTimer = 0.14;

  const bCur = btn(1);
  const bJust = bCur && !gpPrevBtns[1];
  gpPrevBtns[1] = bCur;
  if (state.pilotingChopper || state.drivingMinisub) {
    gpInput.crouch = bCur;
  } else {
    gpInput.crouch = false;
    if (bJust && typeof triggerTacticalDash === 'function') triggerTacticalDash();
  }

  if (justPressed(2) || justPressed(6)) handleSecondaryAction();
  if (justPressed(3)) tryToggleVehicleBoarding();
  if (justPressed(4)) { state.selectedSlot = (state.selectedSlot + 8) % 9; renderHotbar(); }
  if (justPressed(5)) { state.selectedSlot = (state.selectedSlot + 1) % 9; renderHotbar(); }
  if (justPressed(12)) togglePOV();
  if (justPressed(13) && typeof tuneActiveVehicle === 'function') tuneActiveVehicle(false);
  if (justPressed(14) && typeof sendCoopPing === 'function') sendCoopPing();
  if (justPressed(15)) openInventory('craft');

  const rtDown = btn(7);
  if (rtDown && !gpMineActive) {
    gpMineActive = true;
    player.swingTime = 0.22;
    if (!attackMobCheck()) miningState.active = true;
  } else if (!rtDown && gpMineActive) {
    gpMineActive = false;
    miningState.active = false; miningState.progress = 0;
    document.getElementById('mine-progress-wrap').style.display = 'none';
    crackMesh.visible = false;
  }
}
