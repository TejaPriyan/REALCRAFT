'use strict';

/* =========================================================================
   13. WORLD MANAGEMENT, TIME-BUDGETED CHUNK STREAMING & SAVE/LOAD
   ========================================================================= */
function clearDimensionTransientMeshes() {
  if (state.world) {
    for (const m of state.world.chunkMeshes.values()) {
      if (m.opaque) { scene.remove(m.opaque); m.opaque.geometry.dispose(); }
      if (m.trans) { scene.remove(m.trans); m.trans.geometry.dispose(); }
      if (m.water) { scene.remove(m.water); m.water.geometry.dispose(); }
    }
    state.world.chunkMeshes.clear();
  }
  for (const t of primedTNTs) { scene.remove(t.mesh); t.mat.dispose(); } primedTNTs.length = 0;
  for (const a of arrows) scene.remove(a.mesh); arrows.length = 0;
  for (const t of tridents) scene.remove(t.mesh); tridents.length = 0;
  for (const rk of rockets) scene.remove(rk.mesh); rockets.length = 0;
  for (const d of droppedItems) scene.remove(d.mesh); droppedItems.length = 0;
  player.grapple.active = false; grappleLine.visible = false; placePreviewBox.visible = false;
  player.fishing.active = false;
  if (typeof fishingBobberMesh !== 'undefined') fishingBobberMesh.visible = false;
  if (typeof fishingLine !== 'undefined') fishingLine.visible = false;
  if (typeof decalPool !== 'undefined') decalPool.forEach(d => { if (d && d.mesh) d.mesh.visible = false; });
  state.drivingCar = null;
  state.pilotingChopper = null;
  state.drivingBoat = null;
  state.drivingHoverbike = null;
  state.drivingMinisub = null;
  document.getElementById('vehicle-hud').style.display = 'none';
  document.getElementById('cockpit-overlay').style.display = 'none';
  lastChunkPcx = 99999; lastChunkPcz = 99999; lastChunkRad = -1; lastChunkDim = '';
  lastNeededChunks = new Set();
  chunksComplete = false;
}

function clearWorldMeshes() {
  clearDimensionTransientMeshes();
  for (const mb of mobs) cleanupEntityMesh(mb.mesh); mobs.length = 0;
  for (const c of cars) cleanupEntityMesh(c.mesh); cars.length = 0;
  for (const ch of choppers) cleanupEntityMesh(ch.mesh); choppers.length = 0;
  for (const b of boats) cleanupEntityMesh(b.mesh); boats.length = 0;
  if (typeof hoverbikes !== 'undefined') { for (const hb of hoverbikes) cleanupEntityMesh(hb.mesh); hoverbikes.length = 0; }
  if (typeof minisubs !== 'undefined') { for (const sb of minisubs) cleanupEntityMesh(sb.mesh); minisubs.length = 0; }
  ['overworld', 'nether', 'sanctum'].forEach(dim => {
    const st = state.dimEntities && state.dimEntities[dim];
    if (st) {
      ['mobs', 'cars', 'choppers', 'boats', 'hoverbikes', 'minisubs'].forEach(k => (st[k] || []).forEach(e => cleanupEntityMesh(e.mesh)));
      state.dimEntities[dim] = null;
    }
  });
  if (typeof builderUndoStack !== 'undefined') builderUndoStack.length = 0;
}

const chunkWorkers = [];
let workerRR = 0;
let lastNeededChunks = new Set();

function buildBufferGeo(d) {
  if (!d) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(d.norm, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(d.col, 3));
  g.setIndex(new THREE.BufferAttribute(d.idx, 1));
  g.computeBoundingSphere();
  return g;
}

function applyChunkBuffers(world, key, buffers) {
  const old = world.chunkMeshes.get(key);
  if (old) {
    if (old.opaque) { scene.remove(old.opaque); old.opaque.geometry.dispose(); }
    if (old.trans) { scene.remove(old.trans); old.trans.geometry.dispose(); }
    if (old.water) { scene.remove(old.water); old.water.geometry.dispose(); }
  }
  if (!buffers) return;
  const entry = { opaque: null, trans: null, water: null };
  const opaqueGeo = buildBufferGeo(buffers.opaque);
  const transGeo = buildBufferGeo(buffers.trans);
  const waterGeo = buildBufferGeo(buffers.water);
  if (opaqueGeo) {
    entry.opaque = new THREE.Mesh(opaqueGeo, opaqueMat);
    entry.opaque.castShadow = state.shadows; entry.opaque.receiveShadow = state.shadows;
    scene.add(entry.opaque);
  }
  if (transGeo) { entry.trans = new THREE.Mesh(transGeo, transMat); entry.trans.receiveShadow = state.shadows; scene.add(entry.trans); }
  if (waterGeo) { entry.water = new THREE.Mesh(waterGeo, waterMat); entry.water.receiveShadow = state.shadows; scene.add(entry.water); }
  world.chunkMeshes.set(key, entry);
}

try {
  if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined') {
    const workerCode = `
        const MESH_CFG = ${JSON.stringify(MESH_CFG)};
        let L = null;
        ${meshPaddedChunk.toString()}
        self.onmessage = function(ev) {
          const d = ev.data;
          if (d.type === 'init') {
            L = { occ: d.occ, trans: d.trans, cross: d.cross, emissive: d.emissive, tiles: d.tiles };
            self.postMessage({ type: 'ready' });
            return;
          }
          const res = meshPaddedChunk(d.cx, d.cz, d.padded, d.lightSeeds, L, MESH_CFG);
          const xfer = [];
          ['opaque', 'trans', 'water'].forEach(k => {
            if (res[k]) {
              xfer.push(res[k].pos.buffer, res[k].norm.buffer, res[k].uv.buffer, res[k].col.buffer, res[k].idx.buffer);
            }
          });
          self.postMessage({ type: 'mesh', key: d.key, dim: d.dim, seed: d.seed, version: d.version, res }, xfer);
        };
      `;
    const workerUrl = URL.createObjectURL(new Blob([workerCode], { type: 'application/javascript' }));
    let workerUrlRevoked = false;
    let readyWorkers = 0;
    const revokeWorkerUrlOnce = () => {
      if (workerUrlRevoked) return;
      workerUrlRevoked = true;
      try { URL.revokeObjectURL(workerUrl); } catch (_) {}
    };
    const fallbackRevokeTimer = setTimeout(revokeWorkerUrlOnce, 8000);
    for (let wi = 0; wi < 2; wi++) {
      const w = new Worker(workerUrl);
      w.postMessage({
        type: 'init',
        occ: OCCLUDING_LUT, trans: TRANS_LUT, cross: CROSS_LUT,
        emissive: EMISSIVE_LUT, tiles: FACE_TILE_LUT
      });
      w.onmessage = (ev) => {
        const msg = ev.data;
        if (!msg) return;
        if (msg.type === 'ready') {
          readyWorkers++;
          if (readyWorkers >= 2) {
            clearTimeout(fallbackRevokeTimer);
            revokeWorkerUrlOnce();
          }
          return;
        }
        const { key, dim, seed, version, res } = msg;
        const world = state.world;
        if (!world) return;
        world.pendingWorkerKeys.delete(key);
        if (world.dimension !== dim || world.seed !== seed) return;
        if ((world.chunkVersion.get(key) || 0) !== version) return;
        if (!lastNeededChunks.has(key)) return;
        applyChunkBuffers(world, key, res);
      };
      w.onerror = () => {
        const idxW = chunkWorkers.indexOf(w);
        if (idxW !== -1) chunkWorkers.splice(idxW, 1);
        try { w.terminate(); } catch (_) {}
        revokeWorkerUrlOnce();
        if (state.world && state.world.pendingWorkerKeys.size > 0) {
          for (const pk of Array.from(state.world.pendingWorkerKeys)) {
            state.world.pendingWorkerKeys.delete(pk);
            if (lastNeededChunks.has(pk)) state.world.dirtyChunks.add(pk);
          }
        }
      };
      chunkWorkers.push(w);
    }
  }
} catch (_) {}

let lastChunkPcx = 99999, lastChunkPcz = 99999, lastChunkRad = -1, lastChunkDim = '', chunksComplete = false;

function updateChunks(forceSync = false) {
  const tStart = performance.now();
  const pcx = Math.floor(player.x / CHUNK_SIZE), pcz = Math.floor(player.z / CHUNK_SIZE);
  const r = state.renderDist;
  const targetCount = (2 * r + 1) * (2 * r + 1);
  const movedChunk = forceSync || pcx !== lastChunkPcx || pcz !== lastChunkPcz || r !== lastChunkRad || state.world.dimension !== lastChunkDim;
  if (!movedChunk && chunksComplete && state.world.playerEditedDirty.size === 0 && state.world.dirtyChunks.size === 0 && state.world.chunkMeshes.size >= targetCount) {
    return;
  }
  const needed = movedChunk ? new Set() : lastNeededChunks;

  let generated = 0;
  let missingInNeeded = 0;
  const isMob = typeof IS_MOBILE_HW !== 'undefined' && IS_MOBILE_HW;
  const maxGen = forceSync ? (isMob ? 6 : 9) : (isMob ? 1 : 3);
  if (movedChunk || !chunksComplete) {
    for (let dist = 0; dist <= r; dist++) {
      for (let dx = -dist; dx <= dist; dx++) {
        for (let dz = -dist; dz <= dist; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== dist) continue;
          const cx = pcx + dx, cz = pcz + dz, key = state.world.chunkKey(cx, cz);
          needed.add(key);
          if (!state.world.chunks.has(key)) {
            if (generated < maxGen) {
              state.world.generateChunk(cx, cz);
              generated++;
              state.world.dirtyChunks.add(state.world.chunkKey(cx - 1, cz));
              state.world.dirtyChunks.add(state.world.chunkKey(cx + 1, cz));
              state.world.dirtyChunks.add(state.world.chunkKey(cx, cz - 1));
              state.world.dirtyChunks.add(state.world.chunkKey(cx, cz + 1));
            } else {
              missingInNeeded++;
            }
          } else if (!state.world.chunkMeshes.has(key) && !state.world.pendingWorkerKeys.has(key)) {
            state.world.dirtyChunks.add(key);
          }
        }
      }
    }
    lastNeededChunks = needed;
    lastChunkPcx = pcx; lastChunkPcz = pcz; lastChunkRad = r; lastChunkDim = state.world.dimension;
    chunksComplete = (missingInNeeded === 0);
  }

  for (const [key, m] of state.world.chunkMeshes.entries()) {
    if (!needed.has(key)) {
      if (m.opaque) { scene.remove(m.opaque); m.opaque.geometry.dispose(); }
      if (m.trans) { scene.remove(m.trans); m.trans.geometry.dispose(); }
      if (m.water) { scene.remove(m.water); m.water.geometry.dispose(); }
      state.world.chunkMeshes.delete(key);
    }
  }

  if (movedChunk && typeof state.world.pruneUnmodifiedChunk === 'function') {
    const pruneRad = r + 3;
    for (const key of Array.from(state.world.chunks.keys())) {
      if (needed.has(key)) continue;
      const [cx, cz] = key.split(',').map(Number);
      if (Math.max(Math.abs(cx - pcx), Math.abs(cz - pcz)) > pruneRad) {
        state.world.pruneUnmodifiedChunk(key);
      }
    }
  }

  for (const key of Array.from(state.world.playerEditedDirty)) {
    state.world.playerEditedDirty.delete(key);
    if (!needed.has(key)) continue;
    state.world.dirtyChunks.delete(key);
    const [cx, cz] = key.split(',').map(Number);
    const buffers = state.world.buildChunkGeometry(cx, cz);
    applyChunkBuffers(state.world, key, buffers);
  }

  for (const key of Array.from(state.world.dirtyChunks)) {
    if (!needed.has(key)) { state.world.dirtyChunks.delete(key); continue; }
    const [cx, cz] = key.split(',').map(Number);
    const distSq = (cx - pcx) * (cx - pcx) + (cz - pcz) * (cz - pcz);
    const useSync = forceSync || chunkWorkers.length === 0 || distSq <= 2;
    if (useSync) {
      const buffers = state.world.buildChunkGeometry(cx, cz);
      applyChunkBuffers(state.world, key, buffers);
      state.world.dirtyChunks.delete(key);
      if (!forceSync && performance.now() - tStart > (isMob ? 2.4 : 4.2)) break;
    } else {
      if (state.world.pendingWorkerKeys.size >= 4) break;
      if (state.world.pendingWorkerKeys.has(key)) continue;
      const payload = state.world.buildPaddedPayload(cx, cz);
      if (!payload) { state.world.dirtyChunks.delete(key); continue; }
      const version = state.world.chunkVersion.get(key) || 0;
      state.world.pendingWorkerKeys.add(key);
      state.world.dirtyChunks.delete(key);
      const w = chunkWorkers[workerRR++ % chunkWorkers.length];
      w.postMessage({
        type: 'mesh',
        key, cx, cz, dim: state.world.dimension, seed: state.world.seed,
        version, padded: payload.padded, lightSeeds: payload.lightSeeds
      }, [payload.padded.buffer, payload.lightSeeds.buffer]);
    }
  }
}

const WORLDS_INDEX_KEY = 'realcraft_worlds_v2';
const WORLD_DATA_PREFIX = 'realcraft_world_';
const VALID_MODES = new Set(['survival', 'creative']);
const VALID_STYLES = new Set(['story', 'free']);
const VALID_DIMS = new Set(['overworld', 'nether', 'sanctum']);
const VALID_WEATHERS = new Set(['clear', 'rain', 'storm', 'snow']);

function cleanupOrphanWorldSlots(validList) {
  try {
    const keep = new Set((validList || []).map(w => WORLD_DATA_PREFIX + w.id));
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith(WORLD_DATA_PREFIX) && !keep.has(k)) {
        localStorage.removeItem(k);
      }
    }
  } catch (_) {}
}

function sanitizeImportedWorld(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { error: 'World file must be a valid JSON object.' };
  }
  const hasSeed = raw.seed !== undefined && raw.seed !== null && raw.seed !== '';
  const hasInv = Array.isArray(raw.inventory);
  if (!hasSeed && !hasInv) {
    return { error: 'Missing required REALCRAFT save fields (seed or inventory).' };
  }
  let seed = 4096;
  if (hasSeed) {
    const nSeed = Number(raw.seed);
    if (!Number.isFinite(nSeed)) {
      return { error: 'Invalid world seed (must be a finite integer).' };
    }
    seed = Math.trunc(Math.max(-2147483647, Math.min(2147483647, nSeed)));
  }

  const mode = (typeof raw.mode === 'string' && VALID_MODES.has(raw.mode)) ? raw.mode : 'survival';
  const gameStyle = (typeof raw.gameStyle === 'string' && VALID_STYLES.has(raw.gameStyle))
    ? raw.gameStyle
    : (mode === 'creative' ? 'free' : 'story');
  const dimension = (typeof raw.dimension === 'string' && VALID_DIMS.has(raw.dimension)) ? raw.dimension : 'overworld';
  const weather = (typeof raw.weather === 'string' && VALID_WEATHERS.has(raw.weather)) ? raw.weather : 'clear';

  const rawName = typeof raw.worldName === 'string'
    ? raw.worldName.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 32)
    : '';
  const worldName = rawName || `Imported (${seed})`;

  const rawDay = raw.dayCount !== undefined ? Number(raw.dayCount) : 1;
  const dayCount = Number.isFinite(rawDay) ? Math.max(1, Math.min(999999, Math.trunc(rawDay))) : 1;

  const rawXp = raw.xp !== undefined ? Number(raw.xp) : 0;
  const xp = Number.isFinite(rawXp) ? Math.max(0, Math.min(10000000, Math.trunc(rawXp))) : 0;

  const maxMs = (typeof STORY_MISSIONS !== 'undefined') ? STORY_MISSIONS.length : 12;
  const rawStep = raw.storyStep !== undefined ? Number(raw.storyStep) : 0;
  const storyStep = Number.isFinite(rawStep) ? Math.max(0, Math.min(maxMs, Math.trunc(rawStep))) : 0;

  const rawTod = raw.timeOfDay !== undefined ? Number(raw.timeOfDay) : 0.125;
  const timeOfDay = Number.isFinite(rawTod) ? ((rawTod % 1) + 1) % 1 : 0.125;

  const cleanMod = (arr) => {
    if (!Array.isArray(arr)) return [];
    const out = [];
    for (let i = 0; i < arr.length && out.length < 50000; i++) {
      const entry = arr[i];
      if (!Array.isArray(entry) || entry.length < 2 || typeof entry[0] !== 'string') continue;
      const bId = Number(entry[1]);
      if (!Number.isFinite(bId)) continue;
      const ib = Math.trunc(bId);
      if (ib >= 0 && ib < 64) out.push([entry[0].slice(0, 36), ib]);
    }
    return out;
  };

  let inventory;
  if (Array.isArray(raw.inventory)) {
    inventory = new Array(36).fill(null);
    for (let i = 0; i < Math.min(36, raw.inventory.length); i++) {
      const sl = raw.inventory[i];
      if (sl && typeof sl === 'object') {
        const id = Number(sl.id), cnt = Number(sl.count);
        if (Number.isFinite(id) && Number.isFinite(cnt) && id > 0 && cnt > 0) {
          inventory[i] = { id: Math.trunc(id), count: Math.max(1, Math.min(64, Math.trunc(cnt))) };
        }
      }
    }
  }

  let playerData;
  if (raw.player && typeof raw.player === 'object') {
    const px = Number(raw.player.x), py = Number(raw.player.y), pz = Number(raw.player.z);
    if (Number.isFinite(px) && Number.isFinite(py) && Number.isFinite(pz)) {
      playerData = {
        x: Math.max(-100000, Math.min(100000, px)),
        y: Math.max(1, Math.min(128, py)),
        z: Math.max(-100000, Math.min(100000, pz)),
        yaw: Number.isFinite(Number(raw.player.yaw)) ? Number(raw.player.yaw) : 0,
        pitch: Number.isFinite(Number(raw.player.pitch)) ? Math.max(-1.55, Math.min(1.55, Number(raw.player.pitch))) : -0.10,
        hp: Number.isFinite(Number(raw.player.hp)) ? Math.max(1, Math.min(30, Number(raw.player.hp))) : 20,
        food: Number.isFinite(Number(raw.player.food)) ? Math.max(0, Math.min(20, Number(raw.player.food))) : 20,
        jetpackFuel: Number.isFinite(Number(raw.player.jetpackFuel)) ? Math.max(0, Math.min(100, Number(raw.player.jetpackFuel))) : 100,
        oxygen: Number.isFinite(Number(raw.player.oxygen)) ? Math.max(0, Math.min(100, Number(raw.player.oxygen))) : 100
      };
    }
  }

  const sanitized = {
    seed, mode, gameStyle, storyStep, portalActivated: !!raw.portalActivated,
    storyFlags: (raw.storyFlags && typeof raw.storyFlags === 'object' && !Array.isArray(raw.storyFlags)) ? raw.storyFlags : {},
    timeOfDay, dayCount, xp,
    peakLevel: Number.isFinite(Number(raw.peakLevel)) ? Math.max(0, Math.trunc(Number(raw.peakLevel))) : Math.floor(xp / 100),
    achievements: (raw.achievements && typeof raw.achievements === 'object' && !Array.isArray(raw.achievements)) ? raw.achievements : {},
    discoveries: (raw.discoveries && typeof raw.discoveries === 'object' && !Array.isArray(raw.discoveries)) ? raw.discoveries : {},
    exploredChunks: (raw.exploredChunks && typeof raw.exploredChunks === 'object' && !Array.isArray(raw.exploredChunks)) ? raw.exploredChunks : {},
    enchants: (raw.enchants && typeof raw.enchants === 'object' && !Array.isArray(raw.enchants)) ? raw.enchants : {},
    stats: (raw.stats && typeof raw.stats === 'object' && !Array.isArray(raw.stats)) ? raw.stats : {},
    weather, dimension, worldName,
    spawnPoint: (raw.spawnPoint && Number.isFinite(Number(raw.spawnPoint.x)) && Number.isFinite(Number(raw.spawnPoint.y)) && Number.isFinite(Number(raw.spawnPoint.z)))
      ? { x: Number(raw.spawnPoint.x), y: Number(raw.spawnPoint.y), z: Number(raw.spawnPoint.z) }
      : undefined,
    inventory,
    player: playerData,
    modified: cleanMod(raw.modified),
    chests: Array.isArray(raw.chests) ? raw.chests : [],
    pistons: Array.isArray(raw.pistons) ? raw.pistons : [],
    netherModified: cleanMod(raw.netherModified),
    netherChests: Array.isArray(raw.netherChests) ? raw.netherChests : [],
    netherPistons: Array.isArray(raw.netherPistons) ? raw.netherPistons : [],
    sanctumModified: cleanMod(raw.sanctumModified),
    sanctumChests: Array.isArray(raw.sanctumChests) ? raw.sanctumChests : [],
    sanctumPistons: Array.isArray(raw.sanctumPistons) ? raw.sanctumPistons : [],
    tamedWolves: Array.isArray(raw.tamedWolves) ? raw.tamedWolves : []
  };
  return { data: sanitized };
}

function migrateLegacySaveIfNeeded() {
  try {
    const idxRaw = localStorage.getItem(WORLDS_INDEX_KEY);
    if (idxRaw) return JSON.parse(idxRaw) || [];
    const legacy = localStorage.getItem('realcraft_save') || localStorage.getItem('voxelcraft4k_save');
    if (legacy) {
      const s = JSON.parse(legacy);
      const id = 'legacy_realm';
      const meta = {
        id,
        name: s.worldName || 'Royal Realm',
        seed: s.seed || 4096,
        mode: s.mode || 'survival',
        gameStyle: s.gameStyle || (s.mode === 'creative' ? 'free' : 'story'),
        storyStep: s.storyStep || 0,
        dayCount: s.dayCount || 1,
        level: Math.floor((s.xp || 0) / 100),
        dimension: s.dimension || 'overworld',
        updatedAt: Date.now()
      };
      localStorage.setItem(WORLD_DATA_PREFIX + id, legacy);
      localStorage.setItem(WORLDS_INDEX_KEY, JSON.stringify([meta]));
      localStorage.removeItem('realcraft_save');
      localStorage.removeItem('voxelcraft4k_save');
      return [meta];
    }
  } catch (_) {}
  return [];
}

function listSavedWorlds() {
  const list = migrateLegacySaveIfNeeded();
  return list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

function loadWorldPayload(worldId) {
  try {
    if (worldId) {
      const raw = localStorage.getItem(WORLD_DATA_PREFIX + worldId);
      if (raw) return JSON.parse(raw);
    }
    const list = listSavedWorlds();
    if (list.length > 0) {
      const raw = localStorage.getItem(WORLD_DATA_PREFIX + list[0].id);
      if (raw) return JSON.parse(raw);
    }
    const fallback = localStorage.getItem('realcraft_save') || localStorage.getItem('voxelcraft4k_save');
    return fallback ? JSON.parse(fallback) : null;
  } catch (_) { return null; }
}

function deleteSavedWorld(worldId) {
  try {
    const next = listSavedWorlds().filter(w => w.id !== worldId);
    localStorage.setItem(WORLDS_INDEX_KEY, JSON.stringify(next));
    localStorage.removeItem(WORLD_DATA_PREFIX + worldId);
    if (next.length === 0) localStorage.removeItem('realcraft_save');
    return next;
  } catch (_) { return []; }
}

function exportWorldJson(worldId = state.worldId) {
  try {
    if (worldId === state.worldId && state.started) saveWorld(true);
    const data = loadWorldPayload(worldId);
    if (!data) { showToast('No saved world data to export yet'); return; }
    const safeName = (data.worldName || 'realcraft_world').replace(/[^a-zA-Z0-9_-]/g, '_');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `${safeName}.realcraft.json`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast(`Exported ${safeName}.realcraft.json!`);
  } catch (_) { showToast('World export failed'); }
}

function importWorldJson(rawText) {
  if (typeof rawText !== 'string' || rawText.length === 0 || rawText.length > 5 * 1024 * 1024) {
    showToast('Invalid world file (empty or exceeds 5 MB limit)');
    return null;
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (_) {
    showToast('Invalid JSON syntax in world file');
    return null;
  }
  const res = sanitizeImportedWorld(parsed);
  if (res.error || !res.data) {
    showToast(`Import failed: ${res.error || 'Invalid REALCRAFT save'}`);
    return null;
  }
  try {
    const clean = res.data;
    const id = 'w_' + Date.now().toString(36);
    clean.worldId = id;
    localStorage.setItem(WORLD_DATA_PREFIX + id, JSON.stringify(clean));
    const list = listSavedWorlds();
    const meta = {
      id, name: clean.worldName, seed: clean.seed, mode: clean.mode,
      gameStyle: clean.gameStyle, storyStep: clean.storyStep,
      dayCount: clean.dayCount, level: Math.floor(clean.xp / 100),
      dimension: clean.dimension, updatedAt: Date.now()
    };
    list.unshift(meta);
    const trimmed = list.slice(0, 12);
    list.slice(12).forEach(old => localStorage.removeItem(WORLD_DATA_PREFIX + old.id));
    localStorage.setItem(WORLDS_INDEX_KEY, JSON.stringify(trimmed));
    cleanupOrphanWorldSlots(trimmed);
    showToast(`Imported world "${clean.worldName}"!`);
    return meta;
  } catch (_) {
    showToast('Import failed: browser storage quota exceeded');
    return null;
  }
}

function startNewWorld(seedVal, loadSaved = false, worldId = null, worldName = null) {
  clearWorldMeshes();
  state.seed = parseInt(seedVal, 10) || 4096;
  state.dimension = 'overworld';
  state.overworldWorld = new VoxelWorld(state.seed, 'overworld');
  state.netherWorld = null;
  state.sanctumWorld = null;
  state.world = state.overworldWorld;
  state.xp = 28; state.level = 0; state.peakLevel = 0;
  state.achievements = {};
  state.discoveries = {};
  state.exploredChunks = {};
  state.storyStep = 0;
  state.portalActivated = false;
  state.storyFlags = {};
  state.auroraOverdrive = 0;
  state.speedBuffTimer = 0;
  state.bloodMoon = false;
  state.coopPing = null;
  state.enchants = { efficiency: 0, sharpness: 0, swiftness: 0, jetpackMk2: 0, aqua: 0 };
  state.stats = { mined: 0, crafted: 0, trades: 0 };
  state.autoSaveTimer = 0;
  initStarterInventory();

  let savedObj = null;
  if (loadSaved) {
    const s = loadWorldPayload(worldId);
    if (s) {
      savedObj = s;
      state.worldId = s.worldId || worldId || (listSavedWorlds()[0]?.id) || ('w_' + Date.now().toString(36));
      state.worldName = s.worldName || worldName || 'Royal Realm';
      state.seed = s.seed || 4096;
      state.overworldWorld = new VoxelWorld(state.seed, 'overworld');
      state.world = state.overworldWorld;
      state.mode = s.mode || 'survival';
      state.gameStyle = (s.gameStyle === 'free' || s.gameStyle === 'story') ? s.gameStyle : (s.mode === 'creative' ? 'free' : 'story');
      state.storyStep = typeof s.storyStep === 'number' ? Math.max(0, Math.min(STORY_MISSIONS.length, s.storyStep)) : 0;
      state.portalActivated = !!s.portalActivated;
      if (s.storyFlags && typeof s.storyFlags === 'object') state.storyFlags = { ...s.storyFlags };
      state.timeOfDay = s.timeOfDay ?? 0.125; state.dayCount = s.dayCount || 1;
      if (typeof s.xp === 'number') state.xp = s.xp;
      state.peakLevel = typeof s.peakLevel === 'number' ? Math.max(s.peakLevel, Math.floor(state.xp / 100)) : Math.floor(state.xp / 100);
      if (s.achievements && typeof s.achievements === 'object') state.achievements = { ...s.achievements };
      if (s.discoveries && typeof s.discoveries === 'object') state.discoveries = { ...s.discoveries };
      if (s.exploredChunks && typeof s.exploredChunks === 'object') state.exploredChunks = { ...s.exploredChunks };
      if (s.enchants && typeof s.enchants === 'object') state.enchants = { ...state.enchants, ...s.enchants };
      if (s.stats && typeof s.stats === 'object') state.stats = { ...state.stats, ...s.stats };
      if (s.spawnPoint) state.spawnPoint = s.spawnPoint;
      if (Array.isArray(s.inventory)) state.inventory = s.inventory;
      const applyModList = (worldObj, entries) => {
        if (!Array.isArray(entries)) return;
        entries.forEach(([k, v]) => {
          worldObj.modified.set(k, v);
          const [mx, , mz] = String(k).split(',').map(Number);
          if (Number.isFinite(mx) && Number.isFinite(mz)) {
            worldObj.modifiedChunks.add(worldObj.chunkKey(Math.floor(mx / CHUNK_SIZE), Math.floor(mz / CHUNK_SIZE)));
          }
        });
      };
      applyModList(state.world, s.modified);
      if (Array.isArray(s.chests)) s.chests.forEach(([k, v]) => state.world.chests.set(k, v));
      if (Array.isArray(s.pistons)) s.pistons.forEach(([k, v]) => state.world.pistons.set(k, v));
      if (s.dimension === 'nether' || (Array.isArray(s.netherModified) && s.netherModified.length > 0)) {
        state.netherWorld = new VoxelWorld(state.seed, 'nether');
        applyModList(state.netherWorld, s.netherModified);
        if (Array.isArray(s.netherChests)) s.netherChests.forEach(([k, v]) => state.netherWorld.chests.set(k, v));
        if (Array.isArray(s.netherPistons)) s.netherPistons.forEach(([k, v]) => state.netherWorld.pistons.set(k, v));
      }
      if (s.dimension === 'sanctum' || (Array.isArray(s.sanctumModified) && s.sanctumModified.length > 0)) {
        state.sanctumWorld = new VoxelWorld(state.seed, 'sanctum');
        applyModList(state.sanctumWorld, s.sanctumModified);
        if (Array.isArray(s.sanctumChests)) s.sanctumChests.forEach(([k, v]) => state.sanctumWorld.chests.set(k, v));
        if (Array.isArray(s.sanctumPistons)) s.sanctumPistons.forEach(([k, v]) => state.sanctumWorld.pistons.set(k, v));
      }
      if (s.player) {
        player.x = s.player.x; player.y = s.player.y; player.z = s.player.z;
        player.yaw = s.player.yaw ?? 0; player.pitch = s.player.pitch ?? -0.10;
        player.hp = s.player.hp ?? 20; player.food = s.player.food ?? 20;
        player.jetpackFuel = s.player.jetpackFuel ?? 100;
        player.oxygen = s.player.oxygen ?? 100;
      }
      if (s.weather) setWeatherMode(s.weather);
    }
  } else {
    state.worldId = worldId || ('realm_' + state.seed);
    state.worldName = worldName || `Realm ${state.seed}`;
    setWeatherMode('clear');
  }

  syncLevelStats();

  if (!savedObj) {
    player.x = 8.5; player.z = 8.5;
    player.yaw = 0; player.pitch = -0.10; player.hp = player.maxHp; player.food = 20; player.jetpackFuel = 100; player.oxygen = 100;
    player.vx = player.vy = player.vz = 0; player.flying = false; player.gliding = false;
  }
  player.shieldTimer = 0; player.parryWindow = 0; player.shieldCd = 0; player.dashTimer = 0; player.dashCd = 0; player.drownTimer = 0;

  const owFocusX = (savedObj && savedObj.dimension !== 'overworld') ? state.spawnPoint.x : player.x;
  const owFocusZ = (savedObj && savedObj.dimension !== 'overworld') ? state.spawnPoint.z : player.z;
  const pcx = Math.floor(owFocusX / CHUNK_SIZE), pcz = Math.floor(owFocusZ / CHUNK_SIZE);
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) state.world.generateChunk(pcx + dx, pcz + dz);

  if (!savedObj) {
    player.y = state.world.getSurfaceY(8, 8) + 0.5;
    state.spawnPoint = { x: player.x, y: player.y, z: player.z };
  }
  player.fallStartY = player.y;
  camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');

  for (let i = 0; i < 4; i++) updateChunks(true);

  const carY = state.world.getPalaceFloorY() + 1;
  spawnCar(13.5, carY, 3.5, 0xef4444);
  if (typeof spawnHoverbike === 'function') spawnHoverbike(3.5, carY, 3.5, 0x0ea5e9);
  spawnChopper(8.5, state.world.palaceRoofY, -9.5);
  state.world.generateChunk(-2, 2);
  if (typeof spawnMinisub === 'function') spawnMinisub(-24.5, SEA_LEVEL + 0.15, 36.5);
  let boatSpot = null;
  for (let rad = 6; rad <= 38 && !boatSpot; rad += 2) {
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      const bx = Math.floor(8 + Math.cos(ang) * rad), bz = Math.floor(8 + Math.sin(ang) * rad);
      if (state.world.getBlock(bx, SEA_LEVEL, bz) === BLOCK.WATER && state.world.getBlock(bx, SEA_LEVEL + 1, bz) === BLOCK.AIR) {
        boatSpot = { x: bx + 0.5, y: SEA_LEVEL + 0.2, z: bz + 0.5 }; break;
      }
    }
  }
  if (boatSpot) spawnBoat(boatSpot.x, boatSpot.y, boatSpot.z);
  else spawnBoat(-12.5, state.world.getSurfaceY(-12, 18), 18.5);

  const passiveTypes = ['pig', 'sheep', 'cow'];
  for (let i = 0; i < 8; i++) {
    const mx = Math.floor(state.spawnPoint.x + (Math.random() - 0.5) * 34), mz = Math.floor(state.spawnPoint.z + (Math.random() - 0.5) * 34);
    const my = state.world.getSurfaceY(mx, mz);
    if (my > SEA_LEVEL + 1) spawnMob(passiveTypes[i % 3], mx + 0.5, my, mz + 0.5);
  }
  state.world.generateChunk(0, -1);
  state.world.generateChunk(1, 0);
  state.world.generateChunk(1, -1);
  state.world.generateChunk(2, -2);
  const bossY = state.world.getSurfaceY(34, -24);
  spawnMob('golem', 34.5, bossY, -24.5);
  spawnMob('villager', 8.5, state.world.getSurfaceY(8, -8), -8.5);
  spawnMob('villager', 22.5, state.world.getSurfaceY(22, 8), 8.5);
  if (savedObj && Array.isArray(savedObj.tamedWolves) && savedObj.tamedWolves.length > 0) {
    savedObj.tamedWolves.forEach(tw => {
      const w = spawnMob('wolf', tw.x, tw.y, tw.z);
      if (w) {
        w.tamed = true; w.sitting = !!tw.sitting;
        w.hp = typeof tw.hp === 'number' ? tw.hp : w.maxHp;
        if (w.extra && w.extra.collar) w.extra.collar.visible = true;
      }
    });
  } else {
    spawnMob('wolf', 4.5, state.world.getSurfaceY(4, 11), 11.5);
    spawnMob('wolf', 11.5, state.world.getSurfaceY(11, 13), 13.5);
  }

  if (savedObj && (savedObj.dimension === 'nether' || savedObj.dimension === 'sanctum')) {
    const savedPos = { x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch };
    switchDimension(savedObj.dimension, true);
    player.x = savedPos.x; player.y = savedPos.y; player.z = savedPos.z;
    player.yaw = savedPos.yaw; player.pitch = savedPos.pitch;
    player.fallStartY = player.y;
    for (let i = 0; i < 4; i++) updateChunks(true);
  }

  if (state.gameStyle === 'story' && state.dimension === 'overworld') {
    if (state.storyStep === 1 && typeof spawnStoryStalker === 'function') spawnStoryStalker();
    else if (state.storyStep === 8 && typeof spawnStoryWraith === 'function') spawnStoryWraith();
  }

  document.getElementById('btn-mode').textContent = state.mode === 'creative' ? 'Creative' : 'Survival';
  renderHotbar(); renderVitals();
  if (typeof updateMissionHud === 'function') updateMissionHud();
}

function saveWorld(silent = false) {
  try {
    if (!state.overworldWorld) return false;
    const owMobs = state.dimension === 'overworld' ? mobs : (state.dimEntities.overworld ? state.dimEntities.overworld.mobs : []);
    const tamedWolves = owMobs
      .filter(m => m.type === 'wolf' && m.tamed)
      .map(m => ({ x: m.x, y: m.y, z: m.z, hp: m.hp, sitting: !!m.sitting }));
    const id = state.worldId || ('w_' + state.seed);
    const name = state.worldName || `Realm ${state.seed}`;
    state.worldId = id; state.worldName = name;
    const payload = {
      worldId: id, worldName: name,
      seed: state.seed, mode: state.mode, gameStyle: state.gameStyle, storyStep: state.storyStep, portalActivated: state.portalActivated, storyFlags: state.storyFlags, timeOfDay: state.timeOfDay, dayCount: state.dayCount,
      xp: state.xp, peakLevel: state.peakLevel, achievements: state.achievements, discoveries: state.discoveries, exploredChunks: state.exploredChunks, enchants: state.enchants, stats: state.stats,
      weather: state.weather, dimension: state.dimension,
      spawnPoint: state.spawnPoint, inventory: state.inventory,
      player: { x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch, hp: player.hp, food: player.food, jetpackFuel: player.jetpackFuel, oxygen: player.oxygen },
      modified: Array.from(state.overworldWorld.modified.entries()),
      chests: Array.from(state.overworldWorld.chests.entries()),
      pistons: Array.from(state.overworldWorld.pistons.entries()),
      netherModified: state.netherWorld ? Array.from(state.netherWorld.modified.entries()) : [],
      netherChests: state.netherWorld ? Array.from(state.netherWorld.chests.entries()) : [],
      netherPistons: state.netherWorld ? Array.from(state.netherWorld.pistons.entries()) : [],
      sanctumModified: state.sanctumWorld ? Array.from(state.sanctumWorld.modified.entries()) : [],
      sanctumChests: state.sanctumWorld ? Array.from(state.sanctumWorld.chests.entries()) : [],
      sanctumPistons: state.sanctumWorld ? Array.from(state.sanctumWorld.pistons.entries()) : [],
      tamedWolves
    };
    const serialized = JSON.stringify(payload);
    localStorage.setItem(WORLD_DATA_PREFIX + id, serialized);
    localStorage.removeItem('realcraft_save');
    localStorage.removeItem('voxelcraft4k_save');

    const list = listSavedWorlds().filter(w => w.id !== id);
    list.unshift({
      id, name, seed: state.seed, mode: state.mode, gameStyle: state.gameStyle, storyStep: state.storyStep, dayCount: state.dayCount,
      level: state.level, dimension: state.dimension, updatedAt: Date.now()
    });
    const kept = list.slice(0, 12);
    list.slice(12).forEach(old => localStorage.removeItem(WORLD_DATA_PREFIX + old.id));
    localStorage.setItem(WORLDS_INDEX_KEY, JSON.stringify(kept));
    cleanupOrphanWorldSlots(kept);

    const loadBtn = document.getElementById('btn-load-saved');
    if (loadBtn) loadBtn.style.display = 'block';
    if (!silent) showToast(`Saved "${name}"!`);
    else {
      const asEl = document.getElementById('autosave-pill');
      if (asEl) { asEl.classList.add('show'); setTimeout(() => asEl.classList.remove('show'), 2200); }
    }
    return true;
  } catch (_) {
    if (!silent) showToast('Unable to save in this browser session');
    return false;
  }
}
