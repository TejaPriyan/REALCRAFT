'use strict';

/* =========================================================================
   15. MODAL & BUTTON HANDLERS
   ========================================================================= */
function openInventory(tab = 'craft') {
  if (state.studioOpen) toggleStudioDock();
  state.invOpen = true; state.pickedInvSlot = -1; exitPointerLockSafe();
  updatePointerHint();
  document.getElementById('inv-modal').classList.add('open');
  document.getElementById('crosshair').style.display = 'none';
  document.getElementById('target-hint').style.display = 'none';
  switchInvTab(tab); renderInventoryModal();
}
function switchInvTab(tab) {
  document.querySelectorAll('#inv-modal .modal-header .tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  ['craft', 'smelt', 'enchant', 'achieve', 'mystery', 'creative'].forEach(t => {
    const el = document.getElementById('tab-' + t);
    if (el) el.style.display = tab === t ? 'block' : 'none';
  });
  if ((tab === 'enchant' || tab === 'achieve') && typeof renderEnchantsAndAchievements === 'function') {
    renderEnchantsAndAchievements();
  }
  if (tab === 'mystery' && typeof renderMysteryJournal === 'function') {
    renderMysteryJournal();
  }
}
function openPause() {
  if (state.studioOpen) toggleStudioDock();
  state.paused = true; exitPointerLockSafe();
  updatePointerHint();
  const tv = document.getElementById('val-time');
  if (tv) {
    const tod = ((state.timeOfDay % 1) + 1) % 1;
    tv.textContent = (tod >= 0.04 && tod < 0.20) ? 'Morning' : ((tod >= 0.20 && tod < 0.42) ? 'Day' : ((tod >= 0.42 && tod < 0.56) ? 'Sunset' : 'Night'));
  }
  const wv = document.getElementById('val-weather');
  if (wv && state.weather) wv.textContent = state.weather.charAt(0).toUpperCase() + state.weather.slice(1);
  const stBtn = document.getElementById('btn-toggle-style');
  if (stBtn) stBtn.textContent = `Style: ${state.gameStyle === 'story' ? 'Story Mode' : 'Free Mode'}`;
  if (typeof renderWorldManagerList === 'function') renderWorldManagerList();
  document.getElementById('pause-modal').classList.add('open');
  document.getElementById('crosshair').style.display = 'none';
}
function closeModals() {
  state.invOpen = false; state.chestOpen = false; state.tradeOpen = false; state.atlasOpen = false; state.paused = false;
  if (state.chatOpen && typeof closeCoopChatBar === 'function') closeCoopChatBar(false);
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  document.getElementById('inv-modal').classList.remove('open');
  document.getElementById('chest-modal').classList.remove('open');
  document.getElementById('trade-modal').classList.remove('open');
  document.getElementById('pause-modal').classList.remove('open');
  const aModal = document.getElementById('atlas-modal');
  if (aModal) aModal.classList.remove('open');
  document.getElementById('crosshair').style.display = 'block';
  updatePointerHint();
}
function resumeGame() { closeModals(); requestPointerLockSafe(); }

function toggleGameMode() {
  state.mode = state.mode === 'survival' ? 'creative' : 'survival';
  if (state.mode === 'survival') player.flying = false;
  document.getElementById('btn-mode').textContent = state.mode === 'creative' ? 'Creative' : 'Survival';
  renderVitals(); renderHotbar();
  showToast(`Switched to ${state.mode === 'creative' ? 'Creative' : 'Survival'} Mode`);
}

function applySelectedStartMode(selMode) {
  if (selMode === 'story') {
    state.gameStyle = 'story';
    state.mode = 'survival';
  } else if (selMode === 'creative') {
    state.gameStyle = 'free';
    state.mode = 'creative';
  } else {
    state.gameStyle = 'free';
    state.mode = 'survival';
  }
  document.querySelectorAll('#start-mode-group .seg-btn').forEach(x => x.classList.toggle('active', x.dataset.mode === selMode));
}

document.querySelectorAll('#start-mode-group .seg-btn').forEach(b => {
  b.addEventListener('click', () => {
    applySelectedStartMode(b.dataset.mode);
  });
});
const PREFS_KEY = 'realcraft_prefs_v1';
let hasSavedRenderPref = false;
let hasSavedShadowsPref = false;

function saveUserPrefs() {
  try {
    const prefs = {
      renderDist: state.renderDist,
      baseFov: state.baseFov,
      sensitivity: state.sensitivity,
      autoStep: !!state.autoStep,
      shadows: !!state.shadows,
      touchScale: state.touchScale,
      haptics: !!state.haptics,
      muted: !!(typeof sfx !== 'undefined' && sfx.muted),
      musicEnabled: !!(typeof sfx !== 'undefined' && sfx.musicEnabled)
    };
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch (_) {}
}

function syncPrefsUI() {
  const rngR = document.getElementById('rng-render'), valR = document.getElementById('val-render');
  if (rngR) rngR.value = String(state.renderDist);
  if (valR) valR.textContent = `${state.renderDist} Chunks`;

  const rngF = document.getElementById('rng-fov'), valF = document.getElementById('val-fov');
  if (rngF) rngF.value = String(state.baseFov);
  if (valF) valF.textContent = `${state.baseFov}°`;
  if (typeof camera !== 'undefined') { camera.fov = state.baseFov; camera.updateProjectionMatrix(); }

  const rngS = document.getElementById('rng-sens'), valS = document.getElementById('val-sens');
  if (rngS) rngS.value = String(state.sensitivity);
  if (valS) valS.textContent = `${state.sensitivity.toFixed(1)}x`;

  const btnSh = document.getElementById('btn-toggle-shadows');
  if (btnSh) { btnSh.textContent = `Shadows: ${state.shadows ? 'On' : 'Off'}`; btnSh.classList.toggle('active', !!state.shadows); }
  if (typeof renderer !== 'undefined' && renderer.shadowMap) renderer.shadowMap.enabled = !!state.shadows;

  const btnAs = document.getElementById('btn-toggle-autostep'), valAs = document.getElementById('val-autostep');
  if (btnAs) { btnAs.textContent = `1-Block Auto-Step: ${state.autoStep ? 'On' : 'Off'}`; btnAs.classList.toggle('active', !!state.autoStep); }
  if (valAs) valAs.textContent = state.autoStep ? 'On' : 'Off';

  const rngTs = document.getElementById('rng-touch-scale'), valTs = document.getElementById('val-touch-scale');
  document.documentElement.style.setProperty('--touch-scale', String(state.touchScale));
  if (rngTs) rngTs.value = String(state.touchScale);
  if (valTs) valTs.textContent = `${state.touchScale.toFixed(2).replace(/0$/, '')}x`;

  const btnHap = document.getElementById('btn-toggle-haptics'), valHap = document.getElementById('val-haptics');
  if (btnHap) { btnHap.textContent = `Vibration: ${state.haptics ? 'On' : 'Off'}`; btnHap.classList.toggle('active', !!state.haptics); }
  if (valHap) valHap.textContent = state.haptics ? 'On' : 'Off';

  if (typeof sfx !== 'undefined') {
    const btnMute = document.getElementById('btn-mute');
    if (btnMute) { btnMute.textContent = sfx.muted ? 'SFX Off' : 'SFX On'; btnMute.classList.toggle('active', !!sfx.muted); }
    const btnMus = document.getElementById('btn-music');
    if (btnMus) { btnMus.textContent = `Music: ${sfx.musicEnabled ? 'On' : 'Off'}`; btnMus.classList.toggle('active', !!sfx.musicEnabled); }
  }
}

function loadUserPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) { syncPrefsUI(); return; }
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object') { syncPrefsUI(); return; }
    if (Number.isFinite(Number(p.renderDist))) {
      state.renderDist = Math.max(2, Math.min(10, Math.round(Number(p.renderDist))));
      hasSavedRenderPref = true;
    }
    if (Number.isFinite(Number(p.baseFov))) {
      state.baseFov = Math.max(60, Math.min(105, Math.round(Number(p.baseFov))));
    }
    if (Number.isFinite(Number(p.sensitivity))) {
      state.sensitivity = Math.max(0.4, Math.min(2.2, Number(p.sensitivity)));
    }
    if (typeof p.autoStep === 'boolean') state.autoStep = p.autoStep;
    if (typeof p.shadows === 'boolean') { state.shadows = p.shadows; hasSavedShadowsPref = true; }
    if (Number.isFinite(Number(p.touchScale))) {
      state.touchScale = Math.max(0.8, Math.min(1.3, Number(p.touchScale)));
    }
    if (typeof p.haptics === 'boolean') state.haptics = p.haptics;
    if (typeof sfx !== 'undefined') {
      if (typeof p.muted === 'boolean') sfx.muted = p.muted;
      if (typeof p.musicEnabled === 'boolean') sfx.musicEnabled = p.musicEnabled;
    }
  } catch (_) {}
  syncPrefsUI();
}

document.querySelectorAll('#start-quality-group .seg-btn').forEach(b => {
  b.addEventListener('click', () => {
    document.querySelectorAll('#start-quality-group .seg-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active'); state.quality = b.dataset.quality; applyQuality(true);
  });
});
document.querySelectorAll('#start-device-group .seg-btn').forEach(b => {
  b.addEventListener('click', () => {
    document.querySelectorAll('#start-device-group .seg-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    const dev = b.dataset.device;
    state.touchForced = dev === 'mobile' ? true : (dev === 'pc' ? false : null);
    const tBtn = document.getElementById('btn-toggle-touch');
    if (tBtn) tBtn.textContent = `Touch Controls: ${state.touchForced === null ? 'Auto' : (state.touchForced ? 'On' : 'Off')}`;
  });
});

(function parseLaunchQuery() {
  try {
    const sp = new URLSearchParams(window.location.search);
    const qMode = sp.get('mode');
    const qStyle = sp.get('style');
    if (qMode === 'story' || qMode === 'survival' || qMode === 'creative') {
      applySelectedStartMode(qMode);
    } else if (qStyle === 'free') {
      applySelectedStartMode('survival');
    } else {
      applySelectedStartMode('story');
    }
    if (qStyle === 'story') state.gameStyle = 'story';
    else if (qStyle === 'free') state.gameStyle = 'free';
    const qQual = sp.get('quality');
    if (qQual === 'smooth' || qQual === 'ultra') {
      state.quality = qQual;
      document.querySelectorAll('#start-quality-group .seg-btn').forEach(x => x.classList.toggle('active', x.dataset.quality === qQual));
    } else if (typeof IS_MOBILE_HW !== 'undefined' && IS_MOBILE_HW) {
      state.quality = 'smooth';
      document.querySelectorAll('#start-quality-group .seg-btn').forEach(x => x.classList.toggle('active', x.dataset.quality === 'smooth'));
    }
    const qDev = sp.get('device');
    if (qDev === 'pc' || qDev === 'mobile' || qDev === 'auto') {
      state.touchForced = qDev === 'mobile' ? true : (qDev === 'pc' ? false : null);
      document.querySelectorAll('#start-device-group .seg-btn').forEach(x => x.classList.toggle('active', x.dataset.device === qDev));
    }
    const qSeed = sp.get('seed');
    if (qSeed && qSeed.trim()) {
      document.getElementById('seed-input').value = qSeed.trim();
      document.querySelectorAll('.seed-preset').forEach(p => p.classList.toggle('active', p.dataset.seed === qSeed.trim()));
    }
    const qWorldId = sp.get('worldId');
    window.__bootConfig = {
      seed: document.getElementById('seed-input').value,
      loadSaved: (sp.get('load') === '1' || !!qWorldId) && hasSavedWorld(),
      worldId: qWorldId || null,
      autoplay: sp.get('autoplay') === '1'
    };
  } catch (_) {
    window.__bootConfig = { seed: '4096', loadSaved: false, worldId: null, autoplay: false };
  }
})();
function applyQuality(userTriggered = false) {
  const ultra = state.quality === 'ultra';
  const mob = typeof IS_MOBILE_HW !== 'undefined' && IS_MOBILE_HW;
  if (userTriggered || !hasSavedShadowsPref) state.shadows = ultra && !mob;
  if (userTriggered || !hasSavedRenderPref) state.renderDist = ultra ? (mob ? 4 : 5) : 3;
  state.bloomEnabled = ultra && !mob;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ultra ? (mob ? 1.3 : 1.75) : 1.1));
  renderer.shadowMap.enabled = state.shadows;
  syncPrefsUI();
  if (userTriggered) {
    hasSavedShadowsPref = true;
    hasSavedRenderPref = true;
    saveUserPrefs();
  }
}
loadUserPrefs();
document.getElementById('btn-rand-seed').addEventListener('click', () => {
  const s = Math.floor(1000 + Math.random() * 90000);
  document.getElementById('seed-input').value = s;
  document.querySelectorAll('.seed-preset').forEach(p => p.classList.remove('active'));
});

document.querySelectorAll('.seed-preset').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.seed-preset').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    const seedVal = btn.dataset.seed;
    document.getElementById('seed-input').value = seedVal;
    if (!state.started) startNewWorld(seedVal, false);
  });
});

document.getElementById('seed-input').addEventListener('input', (e) => {
  const val = e.target.value.trim();
  document.querySelectorAll('.seed-preset').forEach(p => p.classList.toggle('active', p.dataset.seed === val));
});

const startShaderBtn = document.getElementById('btn-start-shader');
if (startShaderBtn) {
  startShaderBtn.addEventListener('click', () => {
    toggleShaderStyle();
    startShaderBtn.textContent = `Shader: ${state.celShaded ? 'Anime Cel' : '4K PBR'}`;
  });
}

const START_TIMES = [
  { label: 'Morning', t: 0.125 },
  { label: 'Sunset', t: 0.48 },
  { label: 'Midnight', t: 0.75 }
];
let startTimeIdx = 0;
const startTimeBtn = document.getElementById('btn-start-time');
if (startTimeBtn) {
  startTimeBtn.addEventListener('click', () => {
    startTimeIdx = (startTimeIdx + 1) % START_TIMES.length;
    const slot = START_TIMES[startTimeIdx];
    state.timeOfDay = slot.t;
    startTimeBtn.textContent = `Sky: ${slot.label}`;
    const tv = document.getElementById('val-time'); if (tv) tv.textContent = slot.label;
  });
}

function hasSavedWorld() {
  try {
    if (typeof listSavedWorlds === 'function' && listSavedWorlds().length > 0) return true;
    return !!(localStorage.getItem('realcraft_save') || localStorage.getItem('voxelcraft4k_save'));
  } catch (_) { return false; }
}

function launchGame(loadSaved = false, worldId = null, fromUserGesture = true) {
  if (fromUserGesture) sfx.init();
  applyQuality();
  startNewWorld(document.getElementById('seed-input').value, loadSaved, worldId);
  state.started = true; state.paused = false; handGroup.visible = !state.thirdPerson;
  const mb = document.getElementById('btn-mode');
  if (mb) mb.textContent = state.mode === 'creative' ? 'Creative' : 'Survival';
  const ssb = document.getElementById('btn-start-shader');
  if (ssb) ssb.textContent = `Shader: ${state.celShaded ? 'Anime Cel' : '4K PBR'}`;
  const useMobile = state.touchForced !== null ? state.touchForced : detectTouchDevice();
  setMobileControlsVisible(useMobile);
  const tBtn = document.getElementById('btn-toggle-touch');
  if (tBtn) tBtn.textContent = `Touch Controls: ${state.touchForced === null ? 'Auto' : (state.touchForced ? 'On' : 'Off')}`;
  document.getElementById('start-screen').style.display = 'none';
  document.getElementById('hud-top').style.display = 'flex';
  document.getElementById('hud-bottom').style.display = 'flex';
  document.getElementById('crosshair').style.display = 'block';
  const styleBtn = document.getElementById('btn-toggle-style');
  if (styleBtn) styleBtn.textContent = `Style: ${state.gameStyle === 'story' ? 'Story Mode' : 'Free Mode'}`;
  if (state.gameStyle === 'story') {
    state.showMinimap = true;
    const mmWrap = document.getElementById('minimap-wrap');
    if (mmWrap) mmWrap.classList.add('visible');
    const mapBtn = document.getElementById('btn-map');
    if (mapBtn) mapBtn.classList.add('active');
    if (typeof renderMinimap === 'function') renderMinimap();
  }
  if (typeof updateMissionHud === 'function') updateMissionHud();
  updatePointerHint();
  requestPointerLockSafe();
  if (state.gameStyle === 'story' && !loadSaved && state.storyStep === 0 && typeof triggerCinematic === 'function') {
    triggerCinematic(
      'ACT I · OPERATION SHATTERED ECHO',
      '🗝️ A Signal Beneath the Palace',
      '“Follow the golden Radar Arrow into the Royal Palace and descend the hidden stairs behind the golden throne.”',
      6200
    );
  }
  showToast(state.gameStyle === 'story'
    ? 'Story Mode Active! Follow the Gold Radar Map Arrow & Mission HUD'
    : (useMobile ? 'Free Mode! Swipe to look · Joystick to move' : 'Free Mode! Press R to board Vehicles · E to Craft'));
}

document.getElementById('btn-play').addEventListener('click', () => launchGame(false));
document.getElementById('btn-load-saved').addEventListener('click', () => launchGame(true));
const zipPauseBtn = document.getElementById('btn-download-zip-pause');
if (zipPauseBtn) zipPauseBtn.addEventListener('click', downloadFullZip);
if (hasSavedWorld()) document.getElementById('btn-load-saved').style.display = 'block';

const btnMissionMap = document.getElementById('btn-mission-map');
if (btnMissionMap) btnMissionMap.addEventListener('click', () => {
  if (typeof toggleWorldAtlas === 'function') toggleWorldAtlas();
  else toggleMinimap();
});
const mmWrapClick = document.getElementById('minimap-wrap');
if (mmWrapClick) mmWrapClick.addEventListener('click', () => {
  if (state.started && typeof toggleWorldAtlas === 'function') toggleWorldAtlas();
});
const btnAtlas = document.getElementById('btn-atlas');
if (btnAtlas) btnAtlas.addEventListener('click', () => {
  document.getElementById('quick-drawer').classList.remove('open');
  if (typeof toggleWorldAtlas === 'function') toggleWorldAtlas();
});
const btnCloseAtlas = document.getElementById('btn-close-atlas');
if (btnCloseAtlas) btnCloseAtlas.addEventListener('click', resumeGame);
const btnCoopSend = document.getElementById('btn-coop-send');
if (btnCoopSend) btnCoopSend.addEventListener('click', () => { if (typeof sendCoopChat === 'function') sendCoopChat(); });
const btnCoopPing = document.getElementById('btn-coop-ping');
if (btnCoopPing) btnCoopPing.addEventListener('click', () => {
  if (typeof sendCoopPing === 'function') sendCoopPing();
  if (typeof closeCoopChatBar === 'function') closeCoopChatBar(true);
});
const btnCoopClose = document.getElementById('btn-coop-close');
if (btnCoopClose) btnCoopClose.addEventListener('click', () => { if (typeof closeCoopChatBar === 'function') closeCoopChatBar(true); });
const btnToggleStyle = document.getElementById('btn-toggle-style');
if (btnToggleStyle) {
  btnToggleStyle.addEventListener('click', () => {
    state.gameStyle = state.gameStyle === 'story' ? 'free' : 'story';
    btnToggleStyle.textContent = `Style: ${state.gameStyle === 'story' ? 'Story Mode' : 'Free Mode'}`;
    if (state.gameStyle === 'story' && state.storyStep === 1 && typeof spawnStoryStalker === 'function') spawnStoryStalker();
    if (typeof updateMissionHud === 'function') updateMissionHud();
    if (typeof renderMinimap === 'function' && state.showMinimap) renderMinimap();
    showToast(state.gameStyle === 'story' ? 'Switched to Story Campaign Mode (Mission Waypoints On)' : 'Switched to Free Roam Mode (All Portals Unlocked)');
  });
}

document.getElementById('btn-quick').addEventListener('click', () => {
  document.getElementById('quick-drawer').classList.toggle('open');
});
document.getElementById('btn-studio').addEventListener('click', toggleStudioDock);
document.getElementById('btn-style').addEventListener('click', toggleShaderStyle);
document.getElementById('btn-pov').addEventListener('click', togglePOV);
document.getElementById('btn-map').addEventListener('click', toggleMinimap);
document.getElementById('btn-f3').addEventListener('click', toggleTelemetry);
document.getElementById('btn-music').addEventListener('click', () => {
  sfx.init();
  sfx.musicEnabled = !sfx.musicEnabled;
  const mb = document.getElementById('btn-music');
  mb.textContent = `Music: ${sfx.musicEnabled ? 'On' : 'Off'}`;
  mb.classList.toggle('active', sfx.musicEnabled);
  saveUserPrefs();
  if (window.syncReactStudio) window.syncReactStudio();
  showToast(sfx.musicEnabled ? 'Ambient Soundtrack Enabled' : 'Ambient Soundtrack Muted');
});
document.getElementById('btn-photo').addEventListener('click', () => {
  if (state.started) capturePhotoScreenshot();
});
document.getElementById('btn-inv').addEventListener('click', () => openInventory('craft'));
document.getElementById('btn-mode').addEventListener('click', toggleGameMode);
document.getElementById('btn-mute').addEventListener('click', () => {
  sfx.muted = !sfx.muted;
  const mBtn = document.getElementById('btn-mute');
  mBtn.textContent = sfx.muted ? 'SFX Off' : 'SFX On';
  mBtn.classList.toggle('active', sfx.muted);
  saveUserPrefs();
});
document.getElementById('btn-pause').addEventListener('click', openPause);
document.getElementById('btn-close-inv').addEventListener('click', resumeGame);
document.getElementById('btn-close-chest').addEventListener('click', resumeGame);
document.getElementById('btn-close-trade').addEventListener('click', resumeGame);
document.getElementById('btn-close-pause').addEventListener('click', resumeGame);
document.getElementById('btn-resume').addEventListener('click', resumeGame);

document.querySelectorAll('#inv-modal .modal-header .tab-btn').forEach(b => {
  b.addEventListener('click', () => switchInvTab(b.dataset.tab));
});
document.querySelectorAll('#craft-cats .tab-btn').forEach(b => {
  b.addEventListener('click', () => {
    document.querySelectorAll('#craft-cats .tab-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active'); state.craftCat = b.dataset.cat; state.selectedRecipeIdx = 0;
    renderInventoryModal();
  });
});
document.getElementById('craft-search').addEventListener('input', () => {
  state.selectedRecipeIdx = 0; renderInventoryModal();
});

document.getElementById('rng-render').addEventListener('input', (e) => {
  state.renderDist = parseInt(e.target.value, 10);
  hasSavedRenderPref = true;
  document.getElementById('val-render').textContent = `${state.renderDist} Chunks`;
  saveUserPrefs();
});
document.getElementById('rng-fov').addEventListener('input', (e) => {
  state.baseFov = parseInt(e.target.value, 10);
  document.getElementById('val-fov').textContent = `${state.baseFov}°`;
  camera.fov = state.baseFov; camera.updateProjectionMatrix();
  saveUserPrefs();
});
document.getElementById('rng-sens').addEventListener('input', (e) => {
  state.sensitivity = parseFloat(e.target.value);
  document.getElementById('val-sens').textContent = `${state.sensitivity.toFixed(1)}x`;
  saveUserPrefs();
});
document.getElementById('btn-set-day').addEventListener('click', () => { state.timeOfDay = 0.125; document.getElementById('val-time').textContent = 'Morning'; });
document.getElementById('btn-set-sunset').addEventListener('click', () => { state.timeOfDay = 0.48; document.getElementById('val-time').textContent = 'Sunset'; });
document.getElementById('btn-set-night').addEventListener('click', () => { state.timeOfDay = 0.75; document.getElementById('val-time').textContent = 'Midnight'; });
document.getElementById('btn-toggle-rain').addEventListener('click', () => {
  const order = ['clear', 'rain', 'storm', 'snow'];
  const next = order[(order.indexOf(state.weather) + 1) % order.length];
  setWeatherMode(next);
});
document.getElementById('btn-toggle-shadows').addEventListener('click', (e) => {
  state.shadows = !state.shadows; hasSavedShadowsPref = true; renderer.shadowMap.enabled = state.shadows;
  e.target.textContent = `Shadows: ${state.shadows ? 'On' : 'Off'}`;
  e.target.classList.toggle('active', state.shadows);
  for (const m of state.world.chunkMeshes.values()) {
    if (m.opaque) { m.opaque.castShadow = state.shadows; m.opaque.receiveShadow = state.shadows; }
    if (m.trans) m.trans.receiveShadow = state.shadows;
    if (m.water) m.water.receiveShadow = state.shadows;
  }
  saveUserPrefs();
});
document.getElementById('btn-toggle-autostep').addEventListener('click', (e) => {
  state.autoStep = !state.autoStep;
  document.getElementById('val-autostep').textContent = state.autoStep ? 'On' : 'Off';
  e.target.textContent = `1-Block Auto-Step: ${state.autoStep ? 'On' : 'Off'}`;
  e.target.classList.toggle('active', state.autoStep);
  saveUserPrefs();
});
document.getElementById('btn-toggle-touch').addEventListener('click', (e) => {
  state.touchForced = state.touchForced === null ? true : (state.touchForced === true ? false : null);
  const show = state.touchForced !== null ? state.touchForced : detectTouchDevice();
  setMobileControlsVisible(show);
  e.target.textContent = `Touch Controls: ${state.touchForced === null ? 'Auto' : (state.touchForced ? 'On' : 'Off')}`;
});
const rngTouchScale = document.getElementById('rng-touch-scale');
if (rngTouchScale) {
  rngTouchScale.addEventListener('input', (e) => {
    state.touchScale = parseFloat(e.target.value) || 1.0;
    document.documentElement.style.setProperty('--touch-scale', String(state.touchScale));
    const lbl = document.getElementById('val-touch-scale');
    if (lbl) lbl.textContent = `${state.touchScale.toFixed(2).replace(/0$/, '')}x`;
    saveUserPrefs();
  });
}
const btnHaptics = document.getElementById('btn-toggle-haptics');
if (btnHaptics) {
  btnHaptics.addEventListener('click', () => {
    state.haptics = !state.haptics;
    btnHaptics.textContent = `Vibration: ${state.haptics ? 'On' : 'Off'}`;
    btnHaptics.classList.toggle('active', state.haptics);
    const lbl = document.getElementById('val-haptics');
    if (lbl) lbl.textContent = state.haptics ? 'On' : 'Off';
    if (state.haptics) triggerHaptic(18);
    saveUserPrefs();
  });
}
const btnExportJson = document.getElementById('btn-export-json');
if (btnExportJson) {
  btnExportJson.addEventListener('click', () => {
    if (typeof exportWorldJson === 'function') exportWorldJson(state.worldId);
  });
}
const btnImportJson = document.getElementById('btn-import-json');
const inpImportJson = document.getElementById('inp-import-json');
if (btnImportJson && inpImportJson) {
  btnImportJson.addEventListener('click', () => inpImportJson.click());
  inpImportJson.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof importWorldJson === 'function') {
        const meta = importWorldJson(String(reader.result || ''));
        if (meta && typeof renderWorldManagerList === 'function') renderWorldManagerList();
        const lb = document.getElementById('btn-load-saved');
        if (lb && hasSavedWorld()) lb.style.display = 'block';
      }
      inpImportJson.value = '';
    };
    reader.readAsText(file);
  });
}
const btnMpJoin = document.getElementById('btn-mp-join');
if (btnMpJoin) {
  btnMpJoin.addEventListener('click', () => {
    const rm = (document.getElementById('mp-room') || {}).value || 'REAL';
    const nm = (document.getElementById('mp-name') || {}).value || 'Explorer';
    if (typeof joinMultiplayerRoom === 'function') joinMultiplayerRoom(rm, nm);
  });
}
const btnMpLeave = document.getElementById('btn-mp-leave');
if (btnMpLeave) {
  btnMpLeave.addEventListener('click', () => {
    if (typeof leaveMultiplayerRoom === 'function') leaveMultiplayerRoom(false);
  });
}
document.getElementById('btn-save-world').addEventListener('click', () => {
  if (saveWorld(false) && typeof renderWorldManagerList === 'function') renderWorldManagerList();
});
document.getElementById('btn-new-world').addEventListener('click', () => {
  if (typeof leaveMultiplayerRoom === 'function') leaveMultiplayerRoom(true);
  exitVehicle(); clearHeldKeys();
  closeModals(); state.started = false; state.studioOpen = false;
  document.body.classList.remove('studio-open');
  setMobileControlsVisible(false);
  const sb = document.getElementById('btn-studio'); if (sb) sb.classList.remove('active');
  if (window.syncReactStudio) window.syncReactStudio();
  handGroup.visible = false; playerAvatar.visible = false;
  document.getElementById('hud-top').style.display = 'none';
  document.getElementById('hud-bottom').style.display = 'none';
  document.getElementById('crosshair').style.display = 'none';
  document.getElementById('target-hint').style.display = 'none';
  document.getElementById('pointer-hint').style.display = 'none';
  document.getElementById('vehicle-hud').style.display = 'none';
  document.getElementById('glider-hud').style.display = 'none';
  document.getElementById('jetpack-hud').style.display = 'none';
  document.getElementById('boss-bar-wrap').style.display = 'none';
  document.getElementById('telemetry-hud').style.display = 'none';
  document.getElementById('cockpit-overlay').style.display = 'none';
  const mHud = document.getElementById('mission-hud'); if (mHud) mHud.style.display = 'none';
  const cinOv = document.getElementById('cinema-overlay'); if (cinOv) cinOv.classList.remove('active');
  const dPop = document.getElementById('dmg-popups'); if (dPop) dPop.innerHTML = '';
  ['water-overlay', 'damage-overlay', 'lightning-overlay', 'portal-overlay', 'zoom-overlay'].forEach(id => {
    const ov = document.getElementById(id); if (ov) ov.style.opacity = '0';
  });
  document.getElementById('minimap-wrap').classList.remove('visible');
  state.showMinimap = false;
  state.showTelemetry = false;
  const mapBtnReset = document.getElementById('btn-map'); if (mapBtnReset) mapBtnReset.classList.remove('active');
  const f3BtnReset = document.getElementById('btn-f3'); if (f3BtnReset) f3BtnReset.classList.remove('active');
  document.getElementById('btn-load-saved').style.display = hasSavedWorld() ? 'block' : 'none';
  document.getElementById('start-screen').style.display = 'flex';
});
document.getElementById('btn-respawn').addEventListener('click', () => {
  if (state.dimension !== 'overworld') switchDimension('overworld');
  state.dead = false; player.hp = player.maxHp; player.food = player.maxFood;
  player.oxygen = player.maxOxygen; player.drownTimer = 0;
  player.shieldTimer = 0; player.parryWindow = 0; player.shieldCd = 0;
  player.dashTimer = 0; player.dashCd = 0;
  player.grapple.active = false;
  if (typeof grappleLine !== 'undefined') grappleLine.visible = false;
  player.fishing.active = false;
  if (typeof fishingBobberMesh !== 'undefined') fishingBobberMesh.visible = false;
  if (typeof fishingLine !== 'undefined') fishingLine.visible = false;
  player.x = state.spawnPoint.x; player.y = state.spawnPoint.y; player.z = state.spawnPoint.z;
  player.yaw = 0; player.pitch = -0.10; player.vx = player.vy = player.vz = 0;
  player.fallStartY = player.y; player.onGround = false; player.gliding = false; player.jetpackActive = false; player.lavaCd = 0;
  document.getElementById('death-screen').classList.remove('open');
  renderVitals(); requestPointerLockSafe();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  bloomRT.setSize(Math.max(112, Math.floor(window.innerWidth / 4)), Math.max(64, Math.floor(window.innerHeight / 4)));
});

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && window.location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
