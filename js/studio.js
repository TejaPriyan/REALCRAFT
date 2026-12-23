'use strict';

/* =========================================================================
   17. REACT 18 LIVE WORLD STUDIO, 3D BUILDER & FAST-TRAVEL DOCK
   ========================================================================= */
function teleportPlayerTo(tx, tz, label, ty = null, keepDim = false) {
  exitVehicle();
  if (!keepDim && state.dimension !== 'overworld') switchDimension('overworld');
  const cx = Math.floor(tx / CHUNK_SIZE), cz = Math.floor(tz / CHUNK_SIZE);
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) state.world.generateChunk(cx + dx, cz + dz);
  player.x = tx; player.z = tz;
  player.y = typeof ty === 'number'
    ? ty
    : (label === 'Rooftop Helipad' && state.dimension === 'overworld')
      ? state.world.palaceRoofY + 0.5
      : state.world.getSurfaceY(Math.floor(tx), Math.floor(tz)) + 0.6;
  player.vx = player.vy = player.vz = 0;
  player.fallStartY = player.y;
  for (let i = 0; i < 8; i++) updateChunks(true);
  sfx.portal();
  showToast(`Teleported to ${label}!`);
  if (window.syncReactStudio) window.syncReactStudio();
}

const builderUndoStack = [];
function applyBuilderShape(shape, blockId) {
  if (!state.world) return;
  const hit = raycastVoxel(14);
  const ax = hit ? (shape === 'clear' ? hit.x : hit.placeX) : Math.floor(player.x - Math.sin(player.yaw) * 7);
  const ay = hit ? (shape === 'clear' ? hit.y : hit.placeY) : Math.max(1, Math.floor(player.y));
  const az = hit ? (shape === 'clear' ? hit.z : hit.placeZ) : Math.floor(player.z - Math.cos(player.yaw) * 7);

  const seen = new Map();
  const changes = [];
  const put = (x, y, z, id) => {
    if (y <= 0 || y >= WORLD_HEIGHT - 1) return;
    const key = `${x},${y},${z}`;
    if (seen.has(key)) return;
    const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE);
    if (!state.world.chunks.has(`${cx},${cz}`)) state.world.generateChunk(cx, cz);
    const prev = state.world.getBlock(x, y, z);
    if (prev === BLOCK.BEDROCK || prev === BLOCK.SANCTUM_PORTAL || prev === BLOCK.ANCIENT_RELIC) return;
    seen.set(key, true);
    if (prev !== id) {
      changes.push({ x, y, z, prev });
      state.world.setBlock(x, y, z, id);
    }
  };

  if (shape === 'sphere') {
    for (let dx = -4; dx <= 4; dx++) {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dz = -4; dz <= 4; dz++) {
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 <= 17.5 && d2 >= 9.0) put(ax + dx, ay + 4 + dy, az + dz, blockId);
        }
      }
    }
  } else if (shape === 'dome') {
    for (let dy = 0; dy <= 5; dy++) {
      for (let dx = -5; dx <= 5; dx++) {
        for (let dz = -5; dz <= 5; dz++) {
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 <= 26 && (d2 >= 16 || dy === 0)) put(ax + dx, ay + dy, az + dz, blockId);
        }
      }
    }
  } else if (shape === 'pyramid') {
    for (let dy = 0; dy <= 4; dy++) {
      const w = 4 - dy;
      for (let dx = -w; dx <= w; dx++) {
        for (let dz = -w; dz <= w; dz++) {
          if ((dy === 1 || dy === 2) && Math.abs(dx) < w && Math.abs(dz) < w) continue;
          put(ax + dx, ay + dy, az + dz, blockId);
        }
      }
    }
  } else if (shape === 'tower') {
    for (let dy = 0; dy <= 8; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          const edge = Math.abs(dx) === 2 || Math.abs(dz) === 2;
          if (dy === 0 || dy === 7) put(ax + dx, ay + dy, az + dz, blockId);
          else if (dy === 8) {
            if (edge && ((dx + dz) & 1) === 0) put(ax + dx, ay + dy, az + dz, blockId);
          } else if (edge) {
            if (dx === 0 && dz === 2 && (dy === 1 || dy === 2)) continue;
            put(ax + dx, ay + dy, az + dz, (dy === 4 && (dx === 0 || dz === 0)) ? BLOCK.GLASS : blockId);
          }
        }
      }
    }
    put(ax, ay + 6, az, BLOCK.GLOWSTONE);
  } else if (shape === 'bridge') {
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    const stepX = Math.abs(fx) >= Math.abs(fz) ? (fx >= 0 ? 1 : -1) : 0;
    const stepZ = Math.abs(fz) > Math.abs(fx) ? (fz >= 0 ? 1 : -1) : 0;
    const perpX = stepZ !== 0 ? 1 : 0;
    const perpZ = stepX !== 0 ? 1 : 0;
    for (let i = 0; i < 12; i++) {
      const archY = Math.round(Math.sin((i / 11) * Math.PI) * 2);
      for (let w = -1; w <= 1; w++) {
        const bx = ax + stepX * i + perpX * w;
        const bz = az + stepZ * i + perpZ * w;
        put(bx, ay + archY, bz, blockId);
        if (Math.abs(w) === 1) put(bx, ay + archY + 1, bz, blockId === BLOCK.GLASS ? BLOCK.GLOWSTONE : BLOCK.GLASS);
      }
    }
  } else if (shape === 'clear') {
    for (let dx = -3; dx <= 3; dx++) {
      for (let dy = 0; dy <= 5; dy++) {
        for (let dz = -3; dz <= 3; dz++) put(ax + dx, ay + dy, az + dz, BLOCK.AIR);
      }
    }
  }

  if (changes.length > 0) {
    builderUndoStack.push({ seed: state.seed, dimension: state.dimension, changes });
    if (builderUndoStack.length > 15) builderUndoStack.shift();
    updateChunks(true);
    if (shape === 'clear') sfx.breakBlock(); else sfx.placeBlock();
    if (shape !== 'clear' && typeof unlockAchievement === 'function') unlockAchievement('architect');
    showToast(shape === 'clear' ? `Cleared ${changes.length} blocks!` : `Built 3D ${shape} (${changes.length} blocks)!`);
  } else {
    showToast('Nothing modified in build zone');
  }
}

function undoLastBuild() {
  if (!state.world || builderUndoStack.length === 0) {
    showToast('No 3D builds to undo');
    return;
  }
  const top = builderUndoStack[builderUndoStack.length - 1];
  if (top.seed !== state.seed || top.dimension !== state.dimension) {
    showToast(`Return to ${top.dimension} world to undo last build`);
    return;
  }
  builderUndoStack.pop();
  for (let i = 0; i < top.changes.length; i++) {
    const c = top.changes[i];
    state.world.setBlock(c.x, c.y, c.z, c.prev);
  }
  updateChunks(true);
  sfx.breakBlock();
  showToast(`Undid last 3D build (${top.changes.length} blocks)!`);
}

if (window.React && window.ReactDOM) {
  const e = React.createElement;
  function VoxelStudioApp() {
    const [, setTick] = React.useState(0);
    const [tab, setTab] = React.useState('world');
    const [matId, setMatId] = React.useState(BLOCK.SNOW);
    const [pinName, setPinName] = React.useState('');
    const [pins, setPins] = React.useState(() => {
      try { return JSON.parse(localStorage.getItem('realcraft_pins') || localStorage.getItem('voxelcraft4k_pins') || '[]'); }
      catch (err) { return []; }
    });

    React.useEffect(() => {
      window.syncReactStudio = () => setTick(t => t + 1);
      return () => { window.syncReactStudio = null; };
    }, []);

    if (!state.started || !state.studioOpen) return null;

    const savePins = (next) => {
      setPins(next);
      try { localStorage.setItem('realcraft_pins', JSON.stringify(next)); } catch (err) {}
    };
    const addPin = () => {
      const clean = pinName.trim() || `Pin ${pins.length + 1}`;
      const next = [...pins, {
        name: clean,
        x: +player.x.toFixed(1),
        y: +player.y.toFixed(1),
        z: +player.z.toFixed(1),
        dim: state.dimension
      }];
      savePins(next);
      setPinName('');
      sfx.craft();
      showToast(`Saved Waypoint "${clean}"!`);
    };

    const waypoints = [
      { name: '🗺️ World Atlas [J]', action: () => { if (typeof toggleWorldAtlas === 'function') toggleWorldAtlas(); } },
      { name: '🏰 Royal Palace', x: 8.5, z: -3.5, label: 'Grand Royal Palace' },
      { name: '🚁 Helipad Roof', x: 8.5, z: -9.5, label: 'Rooftop Helipad' },
      { name: '❄️ Ice Citadel', x: -23.5, z: -19.5, label: 'Sub-Zero Ice Citadel' },
      { name: '🏝️ Sky Island', x: -8.5, z: 24.5, y: 50.6, label: 'Floating Sky Island' },
      { name: '🗿 Stonehenge', x: -24.5, z: -8.5, label: 'Whispering Stonehenge' },
      { name: '🏚️ Bunker 09', x: 40.5, z: 18.5, label: 'Abandoned Bunker Echo-09' },
      { name: '⛲ Wishing Well', x: 24.5, z: -24.5, label: 'Mystic Wishing Well' },
      { name: '🌊 Abyss Shrine', x: -24.5, z: 40.5, y: 14.5, label: 'Sunken Abyss Shrine' },
      { name: '🌌 Echo Sanctum', action: () => switchDimension(state.dimension === 'sanctum' ? 'overworld' : 'sanctum') },
      { name: '🔥 The Nether', action: () => switchDimension(state.dimension === 'nether' ? 'overworld' : 'nether') }
    ];

    const builderMats = [
      { id: BLOCK.SNOW, label: '❄️ Snow Marble' },
      { id: BLOCK.ICE_BRICK, label: '🧊 Glacial Brick' },
      { id: BLOCK.BRICK, label: '🧱 Red Brick' },
      { id: BLOCK.STONE, label: '🪨 Stone' },
      { id: BLOCK.PLANKS, label: '🪵 Oak Planks' },
      { id: BLOCK.GLASS, label: '💎 Crystal Glass' },
      { id: BLOCK.OBSIDIAN, label: '🟣 Obsidian' },
      { id: BLOCK.GLOWSTONE, label: '✨ Glowstone' },
      { id: BLOCK.SLIME_BLOCK, label: '🟩 Slime Pad' },
      { id: BLOCK.SENTINEL_TURRET, label: '💠 Sentinel Turret' }
    ];

    const builderShapes = [
      { id: 'sphere', label: '🌐 Hollow Sphere' },
      { id: 'dome', label: '🏛️ Marble Dome' },
      { id: 'pyramid', label: '🔺 Stepped Pyramid' },
      { id: 'tower', label: '🗼 Watchtower' },
      { id: 'bridge', label: '🌉 Sky Bridge' },
      { id: 'clear', label: '🧹 Clear 7x6x7' }
    ];

    let tabBody = null;
    if (tab === 'world') {
      tabBody = e(React.Fragment, null,
        e('div', { className: 'studio-sec' }, 'Fast-Travel Waypoints'),
        e('div', { className: 'studio-grid' },
          waypoints.map((w, idx) =>
            e('button', {
              key: idx,
              className: 'studio-chip',
              onClick: () => w.action ? w.action() : teleportPlayerTo(w.x, w.z, w.label, w.y)
            }, e('span', null, w.name), e('span', { style: { color: '#38bdf8' } }, '→'))
          )
        ),
        e('div', { className: 'studio-sec' }, 'Custom Waypoint Pins'),
        e('div', { className: 'studio-row' },
          e('input', {
            id: 'studio-pin-input',
            name: 'studio-pin',
            'aria-label': 'Custom waypoint pin name',
            className: 'studio-input',
            placeholder: 'Pin name at current XYZ...',
            value: pinName,
            onChange: ev => setPinName(ev.target.value),
            onKeyDown: ev => {
              if (ev.key === 'Enter') { ev.preventDefault(); addPin(); }
              else if (ev.key === 'Escape') { ev.target.blur(); }
            }
          }),
          e('button', { className: 'studio-chip', onClick: addPin }, '+ Pin')
        ),
        pins.length > 0 && e('div', { style: { display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6, maxHeight: 120, overflowY: 'auto' } },
          pins.map((p, idx) =>
            e('div', { key: idx, className: 'studio-row', style: { marginTop: 0 } },
              e('button', {
                className: 'studio-chip',
                style: { flex: 1 },
                onClick: () => {
                  if (p.dim && p.dim !== state.dimension) switchDimension(p.dim);
                  teleportPlayerTo(p.x, p.z, p.name, p.y, true);
                }
              }, e('span', null, `📍 ${p.dim === 'nether' ? '[NETH] ' : (p.dim === 'sanctum' ? '[ECHO] ' : '')}${p.name}`), e('span', { style: { color: '#94a3b8', fontSize: 10 } }, `${Math.floor(p.x)},${Math.floor(p.z)}`)),
              e('button', {
                className: 'studio-chip',
                style: { padding: '5px 8px' },
                onClick: () => savePins(pins.filter((_, j) => j !== idx))
              }, '✕')
            )
          )
        )
      );
    } else if (tab === 'builder') {
      tabBody = e(React.Fragment, null,
        e('div', { className: 'studio-sec' }, '1. Pick Build Material'),
        e('div', { className: 'studio-grid' },
          builderMats.map(m =>
            e('button', {
              key: m.id,
              className: 'studio-chip' + (matId === m.id ? ' active' : ''),
              onClick: () => setMatId(m.id)
            }, m.label)
          )
        ),
        e('div', { className: 'studio-sec' }, '2. Build At Crosshair (or Ahead)'),
        e('div', { className: 'studio-grid' },
          builderShapes.map(s =>
            e('button', {
              key: s.id,
              className: 'studio-chip',
              onClick: () => { applyBuilderShape(s.id, matId); setTick(t => t + 1); }
            }, s.label)
          )
        ),
        e('div', { className: 'studio-row', style: { marginTop: 8 } },
          e('button', {
            className: 'studio-chip',
            style: { flex: 1, justifyContent: 'center' },
            onClick: () => { undoLastBuild(); setTick(t => t + 1); }
          }, `↩ Undo Build (${builderUndoStack.length}/15)`)
        )
      );
    } else if (tab === 'spawn') {
      tabBody = e(React.Fragment, null,
        e('div', { className: 'studio-sec' }, 'Vehicles, Companions & Bosses'),
        e('div', { className: 'studio-grid' },
          e('button', {
            className: 'studio-chip',
            onClick: () => {
              const y = state.world.getSurfaceY(Math.floor(player.x + 2), Math.floor(player.z + 2));
              spawnCar(player.x + 2.2, y + 0.2, player.z + 2.2, 0x38bdf8);
              sfx.horn(); showToast('Spawned Turbo GT-Super!');
            }
          }, '🏎️ GT Supercar'),
          e('button', {
            className: 'studio-chip',
            onClick: () => {
              const y = state.world.getSurfaceY(Math.floor(player.x + 3), Math.floor(player.z - 2));
              spawnChopper(player.x + 3.0, y + 0.3, player.z - 2.0);
              sfx.nitro(); showToast('Spawned Royal Chopper!');
            }
          }, '🚁 Royal Chopper'),
          e('button', {
            className: 'studio-chip',
            onClick: () => {
              const y = state.world.getSurfaceY(Math.floor(player.x - 2), Math.floor(player.z + 3));
              spawnBoat(player.x - 2.2, Math.max(SEA_LEVEL + 0.2, y + 0.2), player.z + 2.8);
              sfx.splash(); showToast('Spawned Hydro Speedboat!');
            }
          }, '🚤 Speedboat'),
          e('button', {
            className: 'studio-chip',
            onClick: () => {
              const y = state.world.getSurfaceY(Math.floor(player.x + 2.5), Math.floor(player.z));
              spawnHoverbike(player.x + 2.5, Math.max(SEA_LEVEL + 0.4, y + 0.4), player.z, 0x0ea5e9);
              sfx.nitro(); showToast('Spawned Neon Hoverbike!');
            }
          }, '🏍️ Neon Hoverbike'),
          e('button', {
            className: 'studio-chip',
            onClick: () => {
              const y = state.world.getSurfaceY(Math.floor(player.x - 2.5), Math.floor(player.z));
              spawnMinisub(player.x - 2.5, Math.max(SEA_LEVEL + 0.2, y + 0.2), player.z);
              sfx.splash(); showToast('Spawned Deep-Sea Mini-Sub!');
            }
          }, '🤿 Deep-Sea Mini-Sub'),
          e('button', {
            className: 'studio-chip',
            onClick: () => { if (typeof tuneActiveVehicle === 'function') tuneActiveVehicle(false); }
          }, '🎨 Paint Ride [U]'),
          e('button', {
            className: 'studio-chip',
            onClick: () => { if (typeof tuneActiveVehicle === 'function') tuneActiveVehicle(true); }
          }, '🔧 Turbo Stage +1'),
          e('button', {
            className: 'studio-chip',
            onClick: () => {
              const y = state.world.getSurfaceY(Math.floor(player.x + 1.5), Math.floor(player.z + 1.5));
              const w = spawnMob('wolf', player.x + 1.8, y + 0.1, player.z + 1.8);
              if (w) { w.tamed = true; if (w.extra && w.extra.collar) w.extra.collar.visible = true; }
              sfx.bark(); showToast('Summoned Tamed Wolf Companion!');
            }
          }, '🐺 Tamed Wolf'),
          e('button', {
            className: 'studio-chip',
            onClick: () => {
              spawnMob('wraith', player.x + 5, player.y + 2.2, player.z - 5);
              sfx.whisperBell(); showToast('Summoned Frost Wraith!');
            }
          }, '❄️ Frost Wraith'),
          e('button', {
            className: 'studio-chip',
            onClick: () => {
              const y = state.world.getSurfaceY(Math.floor(player.x + 6), Math.floor(player.z - 6));
              spawnMob('golem', player.x + 6, y, player.z - 6);
              sfx.explode(); showToast('Summoned Obsidian Golem Boss!');
            }
          }, '👹 Obsidian Golem'),
          e('button', {
            className: 'studio-chip',
            onClick: () => {
              const y = state.world.getSurfaceY(Math.floor(player.x + 7), Math.floor(player.z - 7));
              spawnMob('titan', player.x + 7, y, player.z - 7);
              sfx.explode(); showToast('Summoned 2-Phase Void Titan Boss!');
            }
          }, '👑 Void Titan Boss'),
          e('button', {
            className: 'studio-chip',
            onClick: () => {
              addItemToInventory(BLOCK.ENCHANTED_TRIDENT, 1, true);
              addItemToInventory(BLOCK.AEGIS_SHIELD, 1, true);
              addItemToInventory(BLOCK.JETPACK, 1, true);
              addItemToInventory(BLOCK.ROCKET_LAUNCHER, 1, true);
              addItemToInventory(BLOCK.FISHING_ROD, 1, true);
              addItemToInventory(BLOCK.SPEED_ELIXIR, 4, true);
              addItemToInventory(BLOCK.SENTINEL_TURRET, 4, true);
              addItemToInventory(BLOCK.HOVERBIKE_SPAWNER, 1, true);
              addItemToInventory(BLOCK.MINISUB_SPAWNER, 1, true);
              addItemToInventory(BLOCK.DIAMOND_SWORD, 1, true);
              addItemToInventory(BLOCK.DIAMOND_PICKAXE, 1, true);
              addItemToInventory(BLOCK.DIAMOND_ARMOR, 1, true);
              addItemToInventory(BLOCK.EMERALD, 32, true);
              computePlayerArmor(); renderHotbar();
              sfx.craft(); showToast('Equipped Ultimate Sovereign Loadout!');
            }
          }, '⚡ God Gear Loadout')
        )
      );
    } else {
      tabBody = e(React.Fragment, null,
        e('div', { className: 'studio-sec' }, 'Shaders, Bloom & Audio'),
        e('div', { className: 'studio-grid' },
          e('button', {
            className: 'studio-chip' + (state.bloomEnabled ? ' active' : ''),
            onClick: () => { state.bloomEnabled = !state.bloomEnabled; setTick(t => t + 1); }
          }, `✨ HDR Bloom: ${state.bloomEnabled ? 'On' : 'Off'}`),
          e('button', {
            className: 'studio-chip' + (state.auroraEnabled ? ' active' : ''),
            onClick: () => { state.auroraEnabled = !state.auroraEnabled; setTick(t => t + 1); }
          }, `🌌 Aurora: ${state.auroraEnabled ? 'On' : 'Off'}`),
          e('button', {
            className: 'studio-chip' + (state.celShaded ? ' active' : ''),
            onClick: () => { toggleShaderStyle(); setTick(t => t + 1); }
          }, `🎨 ${state.celShaded ? 'Anime Shader' : '4K PBR Mode'}`),
          e('button', {
            className: 'studio-chip' + (state.adaptiveFps ? ' active' : ''),
            onClick: () => { state.adaptiveFps = !state.adaptiveFps; setTick(t => t + 1); }
          }, `⚡ Auto-60FPS: ${state.adaptiveFps ? 'On' : 'Off'}`),
          e('button', {
            className: 'studio-chip' + (sfx.musicEnabled ? ' active' : ''),
            onClick: () => {
              sfx.init();
              sfx.musicEnabled = !sfx.musicEnabled;
              const mb = document.getElementById('btn-music');
              if (mb) { mb.textContent = `Music: ${sfx.musicEnabled ? 'On' : 'Off'}`; mb.classList.toggle('active', sfx.musicEnabled); }
              if (typeof saveUserPrefs === 'function') saveUserPrefs();
              setTick(t => t + 1);
              showToast(sfx.musicEnabled ? 'Ambient Soundtrack Enabled' : 'Ambient Soundtrack Muted');
            }
          }, `🎵 Music: ${sfx.musicEnabled ? 'On' : 'Off'}`)
        ),
        e('div', { className: 'studio-sec' }, 'Weather & Atmosphere'),
        e('div', { className: 'studio-grid' },
          e('button', {
            className: 'studio-chip' + (state.weather === 'clear' ? ' active' : ''),
            onClick: () => { setWeatherMode('clear'); setTick(t => t + 1); }
          }, '☀️ Clear Sky'),
          e('button', {
            className: 'studio-chip' + (state.weather === 'rain' ? ' active' : ''),
            onClick: () => { setWeatherMode('rain'); setTick(t => t + 1); }
          }, '🌧️ Heavy Rain'),
          e('button', {
            className: 'studio-chip' + (state.weather === 'storm' ? ' active' : ''),
            onClick: () => { setWeatherMode('storm'); setTick(t => t + 1); }
          }, '⛈️ Thunderstorm'),
          e('button', {
            className: 'studio-chip' + (state.weather === 'snow' ? ' active' : ''),
            onClick: () => { setWeatherMode('snow'); setTick(t => t + 1); }
          }, '❄️ Snowfall'),
          e('button', {
            className: 'studio-chip',
            onClick: () => {
              setWeatherMode('clear');
              state.rainbowTimer = 60;
              if (Math.sin(state.timeOfDay * Math.PI * 2) <= 0.35) state.timeOfDay = 0.22;
              setTick(t => t + 1);
              showToast('Spectral Rainbow Summoned!');
            }
          }, '🌈 Rainbow Arc'),
          e('button', {
            className: 'studio-chip',
            onClick: () => {
              const hit = raycastVoxel(28);
              const lx = hit ? hit.x : Math.floor(player.x - Math.sin(player.yaw) * 10);
              const lz = hit ? hit.z : Math.floor(player.z - Math.cos(player.yaw) * 10);
              const ly = hit ? hit.y + 1 : state.world.getSurfaceY(lx, lz);
              strikeLightning(lx + 0.5, ly, lz + 0.5, true);
              showToast('Lightning Strike!');
            }
          }, '⚡ Strike Bolt'),
          e('button', {
            className: 'studio-chip',
            onClick: () => {
              player.hp = player.maxHp; player.food = player.maxFood;
              renderVitals(); sfx.eat(); showToast('Restored Full Health & Hunger!');
            }
          }, '❤️ Full Heal'),
          e('button', {
            className: 'studio-chip' + (state.bloodMoon ? ' active' : ''),
            onClick: () => {
              state.bloodMoon = !state.bloodMoon;
              if (state.bloodMoon) state.timeOfDay = 0.75;
              setTick(t => t + 1);
              showToast(state.bloodMoon ? '🩸 Blood Moon Siege Activated!' : 'Blood Moon Cleared');
            }
          }, `🩸 Blood Moon: ${state.bloodMoon ? 'On' : 'Off'}`),
          e('button', {
            className: 'studio-chip',
            onClick: () => capturePhotoScreenshot()
          }, '📸 4K Photo [F2]')
        ),
        e('div', { className: 'studio-sec' }, 'Time of Day'),
        e('div', { className: 'studio-grid' },
          [
            { label: '🌅 Morning', t: 0.125, name: 'Morning' },
            { label: '☀️ Noon', t: 0.25, name: 'Noon' },
            { label: '🌇 Sunset', t: 0.48, name: 'Sunset' },
            { label: '🌙 Night', t: 0.75, name: 'Midnight' }
          ].map((tod, ti) =>
            e('button', {
              key: ti,
              className: 'studio-chip',
              onClick: () => {
                state.timeOfDay = tod.t;
                const tv = document.getElementById('val-time'); if (tv) tv.textContent = tod.name;
                setTick(x => x + 1);
              }
            }, tod.label)
          )
        )
      );
    }

    return e('div', { className: 'react-studio-card' },
      e('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 } },
        e('div', { style: { display: 'flex', alignItems: 'center', gap: 7 } },
          e('span', { style: { fontWeight: 800, color: '#38bdf8', fontSize: 13 } }, '⚛️ REALCRAFT STUDIO [B]'),
          e('span', { className: 'studio-dim-pill ' + state.dimension }, state.dimension.toUpperCase())
        ),
        e('button', {
          className: 'studio-chip',
          style: { padding: '2px 8px' },
          onClick: () => { toggleStudioDock(); requestPointerLockSafe(); }
        }, '✕')
      ),
      e('div', { style: { fontSize: 11, color: '#94a3b8', fontFamily: "'JetBrains Mono', monospace" } },
        `XYZ: ${Math.floor(player.x)}, ${Math.floor(player.y)}, ${Math.floor(player.z)} · ${state.world ? state.world.getBiomeAt(Math.floor(player.x), Math.floor(player.z)) : ''}`
      ),
      e('div', { className: 'studio-tabs' },
        [
          { id: 'world', label: 'World' },
          { id: 'builder', label: 'Builder' },
          { id: 'spawn', label: 'Spawn' },
          { id: 'fx', label: 'FX & Audio' }
        ].map(t =>
          e('button', {
            key: t.id,
            className: 'studio-tab-btn' + (tab === t.id ? ' active' : ''),
            onClick: () => setTab(t.id)
          }, t.label)
        )
      ),
      tabBody
    );
  }

  const rootEl = document.getElementById('react-studio-root');
  if (rootEl && ReactDOM.createRoot) {
    ReactDOM.createRoot(rootEl).render(e(VoxelStudioApp));
  } else if (rootEl && ReactDOM.render) {
    ReactDOM.render(e(VoxelStudioApp), rootEl);
  }
} else {
  window.__studioUnavailable = true;
}

const startMainLoop = () => { lastTime = performance.now(); requestAnimationFrame(animate); };
if (document.readyState === 'complete') startMainLoop();
else window.addEventListener('load', startMainLoop, { once: true });
