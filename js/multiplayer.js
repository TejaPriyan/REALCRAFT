'use strict';

/* =========================================================================
   14b. REAL-TIME CO-OP MULTIPLAYER CLIENT (LAN / WEBSOCKET ROOMS)
   ========================================================================= */
const mpState = {
  ws: null,
  connected: false,
  myId: '',
  room: '',
  name: 'Player',
  peers: new Map(),
  sendTimer: 0,
  applyingRemote: false
};

const PEER_COLORS = [0x38bdf8, 0x22c55e, 0xf59e0b, 0xe879f9, 0xf97316, 0x14b8a6];

function makeNameTagSprite(name) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(12, 13, 18, 0.78)';
  g.fillRect(16, 12, 224, 40);
  g.strokeStyle = 'rgba(245, 158, 11, 0.7)';
  g.lineWidth = 3;
  g.strokeRect(16, 12, 224, 40);
  g.fillStyle = '#fef3c7';
  g.font = 'bold 24px Inter, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(name || 'Player').slice(0, 14), 128, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.scale.set(1.6, 0.4, 1);
  sp.position.y = 2.35;
  return sp;
}

function spawnRemotePeer(id, name, x = 8.5, y = 32, z = 8.5, yaw = 0, dim = 'overworld') {
  if (mpState.peers.has(id)) return mpState.peers.get(id);
  const hash = id.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const tunicHex = PEER_COLORS[hash % PEER_COLORS.length];
  const g = new THREE.Group();
  const mk = (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.6 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.72, 0.28), mk(tunicHex));
  body.position.y = 1.06; body.castShadow = true; attachCelOutline(body, 1.04); g.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), mk(0xe2b38c));
  head.position.y = 1.65; head.castShadow = true; g.add(head);
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.48), mk(0x1e293b));
  hair.position.y = 1.84; g.add(hair);
  const limbs = [];
  [[-0.14,0.70,0,0.22,0.70,0.22,0x1e3a8a],[0.14,0.70,0,0.22,0.70,0.22,0x1e3a8a],
   [-0.37,1.38,0,0.20,0.66,0.20,0xe2b38c],[0.37,1.38,0,0.20,0.66,0.20,0xe2b38c]].forEach(([lx,ly,lz,w,h,d,col]) => {
    const pv = new THREE.Group(); pv.position.set(lx, ly, lz);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mk(col)); m.position.y = -h / 2;
    pv.add(m); g.add(pv); limbs.push(pv);
  });
  g.add(makeNameTagSprite(name));
  g.position.set(x, y, z);
  g.visible = (dim === state.dimension);
  scene.add(g);
  const peer = { id, name, mesh: g, limbs, x, y, z, tx: x, ty: y, tz: z, yaw, tyaw: yaw, dim, phase: 0 };
  mpState.peers.set(id, peer);
  return peer;
}

function removeRemotePeer(id) {
  const p = mpState.peers.get(id);
  if (!p) return;
  cleanupEntityMesh(p.mesh);
  mpState.peers.delete(id);
}

function updateMpUiStatus(text) {
  const st = document.getElementById('mp-status');
  if (st) st.textContent = text;
  const pill = document.getElementById('mp-pill');
  if (pill) {
    if (mpState.connected) {
      pill.style.display = 'inline-flex';
      pill.textContent = `CO-OP ${mpState.room} (${mpState.peers.size + 1})`;
    } else {
      pill.style.display = 'none';
    }
  }
}

function leaveMultiplayerRoom(silent = false) {
  if (mpState.ws) {
    try { mpState.ws.close(); } catch (_) {}
    mpState.ws = null;
  }
  mpState.connected = false;
  mpState.room = '';
  for (const id of Array.from(mpState.peers.keys())) removeRemotePeer(id);
  updateMpUiStatus('Offline · Single Player');
  if (!silent) showToast('Disconnected from Co-op Room');
}

function resolveCoopWsUrl() {
  try {
    const sp = new URLSearchParams(window.location.search);
    const customWs = sp.get('ws');
    if (customWs) {
      const u = new URL(customWs);
      if (u.protocol === 'ws:' || u.protocol === 'wss:') return u.toString();
    }
  } catch (_) {}
  if (window.location.protocol === 'file:') return null;
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

function joinMultiplayerRoom(roomCode, playerName) {
  const wsUrl = resolveCoopWsUrl();
  if (!wsUrl) {
    updateMpUiStatus('Start "node server.js" or pass ?ws=wss://... for Co-op');
    showToast('Run "node server.js" or pass ?ws=wss://relay-host/ws for Live Co-op!');
    return;
  }
  leaveMultiplayerRoom(true);
  const cleanRoom = String(roomCode || 'REAL').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'REAL';
  const cleanName = String(playerName || 'Explorer').trim().slice(0, 16) || 'Explorer';
  mpState.name = cleanName;
  updateMpUiStatus(`Connecting to room ${cleanRoom}...`);

  try {
    const ws = new WebSocket(wsUrl);
    mpState.ws = ws;
    ws.onopen = () => {
      if (mpState.ws !== ws) return;
      ws.send(JSON.stringify({ type: 'join', room: cleanRoom, name: cleanName, seed: state.seed }));
    };
    ws.onmessage = (ev) => {
      if (mpState.ws !== ws) return;
      let msg;
      try { msg = JSON.parse(ev.data); } catch (_) { return; }
      if (msg.type === 'welcome') {
        mpState.connected = true;
        mpState.myId = msg.id;
        mpState.room = msg.room;
        const hostSeed = Number(msg.seed);
        let seedSynced = false;
        if (Number.isFinite(hostSeed) && (msg.peers && msg.peers.length > 0) && Math.trunc(hostSeed) !== state.seed && typeof startNewWorld === 'function') {
          startNewWorld(Math.trunc(hostSeed), false);
          seedSynced = true;
        }
        (msg.peers || []).forEach(p => spawnRemotePeer(p.id, p.name, p.x, p.y, p.z, p.yaw, p.dim));
        updateMpUiStatus(`Connected · Room ${msg.room} (${mpState.peers.size + 1} online)`);
        sfx.craft();
        showToast(seedSynced
          ? `Joined Room ${msg.room} & synced host Seed ${Math.trunc(hostSeed)}!`
          : `Joined Co-op Room ${msg.room}! Share code with friends`);
      } else if (msg.type === 'error') {
        updateMpUiStatus(`Co-op Error: ${msg.reason || 'Unable to join'}`);
        showToast(`Co-op: ${msg.reason || 'Unable to join room'}`);
      } else if (msg.type === 'peer_join') {
        spawnRemotePeer(msg.id, msg.name);
        updateMpUiStatus(`Connected · Room ${mpState.room} (${mpState.peers.size + 1} online)`);
        sfx.pickup();
        showToast(`${msg.name} joined room ${mpState.room}!`);
      } else if (msg.type === 'peer_leave') {
        removeRemotePeer(msg.id);
        updateMpUiStatus(`Connected · Room ${mpState.room} (${mpState.peers.size + 1} online)`);
        showToast(`${msg.name || 'A player'} left the room`);
      } else if (msg.type === 'pos') {
        const p = spawnRemotePeer(msg.id, msg.name, msg.x, msg.y, msg.z, msg.yaw, msg.dim);
        p.tx = msg.x; p.ty = msg.y; p.tz = msg.z; p.tyaw = msg.yaw; p.dim = msg.dim;
      } else if (msg.type === 'block') {
        const targetWorld = msg.dim === 'nether' ? state.netherWorld : (msg.dim === 'sanctum' ? state.sanctumWorld : state.overworldWorld);
        if (targetWorld) {
          mpState.applyingRemote = true;
          try { targetWorld.setBlock(msg.x, msg.y, msg.z, msg.blockId, true); }
          finally { mpState.applyingRemote = false; }
        }
      } else if (msg.type === 'chat') {
        showToast(`💬 [${msg.name}] ${msg.text}`);
      } else if (msg.type === 'ping') {
        state.coopPing = {
          x: Number(msg.x) || 0,
          y: Number(msg.y) || 0,
          z: Number(msg.z) || 0,
          dim: msg.dim || 'overworld',
          name: msg.name || 'Ally',
          life: 14
        };
        if (typeof sfx !== 'undefined' && typeof sfx.ping === 'function') sfx.ping();
        showToast(`📍 ${msg.name || 'Ally'} pinged (${Math.round(state.coopPing.x)}, ${Math.round(state.coopPing.y)}, ${Math.round(state.coopPing.z)})!`);
        if (state.showMinimap && typeof renderMinimap === 'function') renderMinimap();
      } else if (msg.type === 'story') {
        if (msg.portalActivated) state.portalActivated = true;
        if (msg.evName && typeof triggerStoryEvent === 'function') {
          triggerStoryEvent(msg.evName, true);
        }
      }
    };
    ws.onerror = () => {
      if (mpState.ws !== ws) return;
      updateMpUiStatus('Co-op Relay unavailable on this host');
    };
    ws.onclose = () => {
      if (mpState.ws !== ws) return;
      if (mpState.connected) {
        mpState.connected = false;
        for (const id of Array.from(mpState.peers.keys())) removeRemotePeer(id);
        updateMpUiStatus('Disconnected · Single Player');
      }
    };
  } catch (_) {
    updateMpUiStatus('WebSocket unavailable in this browser');
  }
}

window.onLocalBlockChanged = (wx, wy, wz, blockId, dim) => {
  if (!mpState.connected || mpState.applyingRemote || !mpState.ws || mpState.ws.readyState !== 1) return;
  try {
    mpState.ws.send(JSON.stringify({ type: 'block', x: wx, y: wy, z: wz, blockId, dim }));
  } catch (_) {}
};

window.onLocalStorySync = (evName, step, portalActivated) => {
  if (!mpState.connected || !mpState.ws || mpState.ws.readyState !== 1) return;
  try {
    mpState.ws.send(JSON.stringify({ type: 'story', evName, step, portalActivated: !!portalActivated }));
  } catch (_) {}
};

function sendCoopPing() {
  if (!state.started || state.dead) return;
  const hit = (typeof raycastVoxel === 'function') ? raycastVoxel(48.0) : null;
  const px = hit ? hit.x + 0.5 : player.x;
  const py = hit ? hit.y + 1.0 : player.y;
  const pz = hit ? hit.z + 0.5 : player.z;
  state.coopPing = { x: px, y: py, z: pz, dim: state.dimension, name: mpState.name || 'You', life: 14 };
  if (typeof sfx !== 'undefined' && typeof sfx.ping === 'function') sfx.ping();
  if (typeof spawnParticles === 'function') spawnParticles(px - 0.5, py + 0.4, pz - 0.5, 0x4ade80, 12);
  if (mpState.connected && mpState.ws && mpState.ws.readyState === 1) {
    try {
      mpState.ws.send(JSON.stringify({ type: 'ping', x: +px.toFixed(1), y: +py.toFixed(1), z: +pz.toFixed(1), dim: state.dimension }));
    } catch (_) {}
  }
  if (state.showMinimap && typeof renderMinimap === 'function') renderMinimap();
  showToast(`📍 Waypoint Ping set at (${Math.round(px)}, ${Math.round(py)}, ${Math.round(pz)})!`);
}

function openCoopChatBar(prefill = '') {
  if (!state.started || state.dead) return;
  const bar = document.getElementById('coop-chat-bar');
  const inp = document.getElementById('coop-chat-input');
  if (!bar || !inp) return;
  state.chatOpen = true;
  if (typeof exitPointerLockSafe === 'function') exitPointerLockSafe();
  if (typeof updatePointerHint === 'function') updatePointerHint();
  bar.classList.add('open');
  inp.value = prefill || '';
  setTimeout(() => inp.focus(), 10);
}

function closeCoopChatBar(relock = false) {
  state.chatOpen = false;
  const bar = document.getElementById('coop-chat-bar');
  const inp = document.getElementById('coop-chat-input');
  if (bar) bar.classList.remove('open');
  if (inp) inp.blur();
  if (typeof updatePointerHint === 'function') updatePointerHint();
  if (relock && state.started && !state.paused && !state.invOpen && !state.chestOpen && !state.tradeOpen && !state.atlasOpen) {
    if (typeof requestPointerLockSafe === 'function') requestPointerLockSafe();
  }
}

function sendCoopChat(rawText) {
  const inp = document.getElementById('coop-chat-input');
  const text = String(rawText !== undefined ? rawText : (inp ? inp.value : '')).trim().slice(0, 110);
  if (!text) { closeCoopChatBar(true); return; }
  if (inp) inp.value = '';
  if (text.startsWith('/tp ')) {
    const parts = text.slice(4).trim().split(/\s+/).map(Number);
    if (parts.length >= 2 && parts.every(n => Number.isFinite(n))) {
      if (typeof exitVehicle === 'function') exitVehicle();
      const tx = Math.max(-100000, Math.min(100000, parts[0]));
      const tz = Math.max(-100000, Math.min(100000, parts.length >= 3 ? parts[2] : parts[1]));
      state.world.generateChunk(Math.floor(tx / CHUNK_SIZE), Math.floor(tz / CHUNK_SIZE));
      const ty = parts.length >= 3
        ? Math.max(2, Math.min(WORLD_HEIGHT + 20, parts[1]))
        : state.world.getSurfaceY(Math.floor(tx), Math.floor(tz)) + 1.2;
      player.x = tx; player.y = ty; player.z = tz; player.vx = player.vy = player.vz = 0; player.fallStartY = ty;
      showToast(`⚡ Teleported to (${Math.round(tx)}, ${Math.round(ty)}, ${Math.round(tz)})`);
      closeCoopChatBar(true);
      return;
    } else {
      showToast('Usage: /tp <x> <z> or /tp <x> <y> <z> (finite numbers)');
      closeCoopChatBar(true);
      return;
    }
  }
  if (mpState.connected && mpState.ws && mpState.ws.readyState === 1) {
    try { mpState.ws.send(JSON.stringify({ type: 'chat', text })); } catch (_) {}
  } else {
    const nm = (document.getElementById('mp-name') || {}).value || mpState.name || 'Explorer';
    showToast(`💬 [${nm}] ${text}`);
  }
  closeCoopChatBar(true);
}

function updateMultiplayer(dt) {
  if (!mpState.connected) return;
  mpState.sendTimer += dt;
  if (mpState.sendTimer >= 0.07 && mpState.ws && mpState.ws.readyState === 1) {
    mpState.sendTimer = 0;
    try {
      mpState.ws.send(JSON.stringify({
        type: 'pos',
        x: +player.x.toFixed(2), y: +player.y.toFixed(2), z: +player.z.toFixed(2),
        yaw: +player.yaw.toFixed(2), dim: state.dimension
      }));
    } catch (_) {}
  }

  for (const p of mpState.peers.values()) {
    p.mesh.visible = (p.dim === state.dimension);
    const dx = p.tx - p.x, dz = p.tz - p.z;
    const moved = Math.hypot(dx, dz);
    const lerp = Math.min(1, dt * 12);
    p.x += dx * lerp; p.y += (p.ty - p.y) * lerp; p.z += dz * lerp;
    let dyaw = p.tyaw - p.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    p.yaw += dyaw * lerp;
    p.mesh.position.set(p.x, p.y, p.z);
    p.mesh.rotation.y = p.yaw + Math.PI;
    if (moved > 0.04) {
      p.phase += dt * 9;
      const sw = Math.sin(p.phase) * 0.6;
      p.limbs[0].rotation.x = sw; p.limbs[1].rotation.x = -sw;
      p.limbs[2].rotation.x = -sw * 0.8; p.limbs[3].rotation.x = sw * 0.8;
    } else {
      for (let i = 0; i < 4; i++) p.limbs[i].rotation.x *= 0.85;
    }
  }
}
