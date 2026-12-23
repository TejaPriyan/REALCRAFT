'use strict';

/* =========================================================================
   16. MAIN 60FPS ANIMATION LOOP
   ========================================================================= */
let lastTime = performance.now(), fpsFrames = 0, fpsTimer = 0, hudTimer = 0, waterTimer = 0, titleAngle = 0, lowFpsStreak = 0;
const _boot = (typeof window !== 'undefined' && window.__bootConfig) ? window.__bootConfig : {};
if (_boot.autoplay && typeof launchGame === 'function') {
  launchGame(!!_boot.loadSaved, _boot.worldId || null, false);
} else {
  startNewWorld(_boot.seed || 4096, false);
  handGroup.visible = false;
}

function getFacingName(yaw) {
  const deg = (((-yaw * 180 / Math.PI) % 360) + 360) % 360;
  if (deg >= 315 || deg < 45) return 'North (-Z)';
  if (deg >= 45 && deg < 135) return 'East (+X)';
  if (deg >= 135 && deg < 225) return 'South (+Z)';
  return 'West (-X)';
}

function animate(now) {
  requestAnimationFrame(animate);
  const realDt = Math.max(0.0001, (now - lastTime) / 1000);
  const dt = Math.min(0.05, realDt);
  lastTime = now;

  if (typeof updateGamepad === 'function') updateGamepad(dt);

  if (!state.started) {
    titleAngle += dt * 0.14;
    camera.position.set(14 + Math.cos(titleAngle) * 23, 36.5 + Math.sin(titleAngle * 0.85) * 3.0, 6 + Math.sin(titleAngle) * 23);
    camera.lookAt(8, 25.5, -4);
    updateSkyAndWeather(dt * 0.25); updateChunks();
    renderFrame(); return;
  }

  if (!state.paused && !state.invOpen && !state.chestOpen && !state.tradeOpen && !state.atlasOpen && !state.dead) {
    const isNight = updateSkyAndWeather(dt);
    updateVehicles(dt, isNight);
    updatePlayer(dt);
    updateMining(dt);
    updateArrows(dt);
    updatePrimedTNTs(dt);
    updateMobs(dt, isNight);
    updateDroppedItems(dt);
    updateParticles(dt);
    if (typeof updateMultiplayer === 'function') updateMultiplayer(dt);

    state.autoSaveTimer += dt;
    if (state.autoSaveTimer >= 60) {
      state.autoSaveTimer = 0;
      if (typeof saveWorld === 'function') saveWorld(true);
    }

    const speedBoostFov = state.zooming ? -44 : (((state.drivingCar && Math.abs(state.drivingCar.speed) > 22) || (state.drivingHoverbike && Math.abs(state.drivingHoverbike.speed) > 20) || player.dashTimer > 0) ? 11 : ((player.gliding || state.pilotingChopper || player.grapple.active) ? 7 : 0));
    const targetFov = Math.max(22, state.baseFov + speedBoostFov);
    if (Math.abs(camera.fov - targetFov) > 0.08) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 10);
      camera.updateProjectionMatrix();
    }

    waterTimer += dt; if (waterTimer > 0.18) { waterTimer = 0; state.world.stepWaterFlow(); }
    updateChunks();
  }

  renderFrame();

  fpsFrames++; fpsTimer += realDt; hudTimer += dt;
  if (fpsTimer >= 0.5) {
    const curFps = Math.round(fpsFrames / fpsTimer);
    setHudText('hud-fps', `${curFps} FPS`);
    if (state.adaptiveFps && state.started) {
      const dpr = window.devicePixelRatio || 1;
      const maxDpr = (typeof IS_MOBILE_HW !== 'undefined' && IS_MOBILE_HW) ? 1.25 : 1.75;
      if (curFps < 34) {
        lowFpsStreak++;
        if (renderer.getPixelRatio() > 1.0) {
          renderer.setPixelRatio(1.0);
        } else if (lowFpsStreak >= 3 && state.bloomEnabled) {
          state.bloomEnabled = false;
          showToast('Performance Boost: Bloom tuned for smooth 60 FPS');
        } else if (lowFpsStreak >= 5 && state.shadows) {
          state.shadows = false; renderer.shadowMap.enabled = false;
          if (typeof syncPrefsUI === 'function') syncPrefsUI();
          showToast('Performance Boost: Shadows tuned for smooth FPS');
        } else if (lowFpsStreak >= 7 && state.renderDist > 3) {
          state.renderDist = 3;
          const rr = document.getElementById('rng-render'), vr = document.getElementById('val-render');
          if (rr) rr.value = '3';
          if (vr) vr.textContent = '3 Chunks';
        }
      } else {
        lowFpsStreak = 0;
        if (curFps > 55 && state.quality === 'ultra' && renderer.getPixelRatio() < Math.min(dpr, maxDpr)) {
          renderer.setPixelRatio(Math.min(dpr, maxDpr));
        }
      }
    }
    if (state.showTelemetry) {
      const ms = (1000 / Math.max(1, curFps)).toFixed(1);
      setHudText('tel-fps', `FPS: ${curFps} (${ms} ms)`);
      setHudText('tel-gpu', `Draw Calls: ${renderer.info.render.calls} · Tris: ${renderer.info.render.triangles}`);
      setHudText('tel-chunks', `Active Chunks: ${state.world.chunkMeshes.size} · Dirty: ${state.world.dirtyChunks.size}`);
    }
    if (window.syncReactStudio && state.studioOpen) window.syncReactStudio();
    fpsFrames = 0; fpsTimer = 0;
  }
  if (hudTimer >= 0.25 && state.world) {
    hudTimer = 0;
    const px = Math.floor(player.x), py = Math.floor(player.y), pz = Math.floor(player.z);
    const biomeName = state.world.getBiomeAt(px, pz);
    setHudText('hud-coords', `${px}, ${py}, ${pz}`);
    setHudText('hud-biome', biomeName);
    const hrs = Math.floor(((state.timeOfDay + 0.25) % 1) * 24);
    const mins = Math.floor((((state.timeOfDay + 0.25) % 1) * 24 - hrs) * 60);
    setHudText('hud-time', `Day ${state.dayCount} · ${String(hrs).padStart(2,'0')}:${String(mins).padStart(2,'0')}`);
    if (state.showTelemetry) {
      setHudText('tel-pos', `XYZ: ${player.x.toFixed(1)} / ${player.y.toFixed(1)} / ${player.z.toFixed(1)}`);
      setHudText('tel-dir', `Facing: ${getFacingName(player.yaw)} · Biome: ${biomeName}`);
    }
    if (typeof updateMissionHud === 'function') updateMissionHud();
    if (state.showMinimap) renderMinimap();
  }
}
