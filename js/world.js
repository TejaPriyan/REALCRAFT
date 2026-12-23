'use strict';

/* =========================================================================
   6. WORLD DATA, SHARED PADDED MESHER, BLOCK-LIGHT & CHUNK STREAMING
   ========================================================================= */
const MAX_BLOCK_ID = 64;
const SOLID_LUT = new Uint8Array(MAX_BLOCK_ID);
const OCCLUDING_LUT = new Uint8Array(MAX_BLOCK_ID);
const TRANS_LUT = new Uint8Array(MAX_BLOCK_ID);
const CROSS_LUT = new Uint8Array(MAX_BLOCK_ID);
const EMISSIVE_LUT = new Uint8Array(MAX_BLOCK_ID);
const FACE_TILE_LUT = new Uint8Array(MAX_BLOCK_ID * 3);
for (let id = 1; id < MAX_BLOCK_ID; id++) {
  const def = ITEM_DEF[id];
  if (!def) continue;
  SOLID_LUT[id] = def.solid ? 1 : 0;
  TRANS_LUT[id] = def.transparent ? 1 : 0;
  OCCLUDING_LUT[id] = !def.transparent ? 1 : 0;
  CROSS_LUT[id] = def.cross ? 1 : 0;
  EMISSIVE_LUT[id] = def.emissive ? 1 : 0;
  FACE_TILE_LUT[id * 3 + 0] = getBlockFaceTile(id, 0);
  FACE_TILE_LUT[id * 3 + 1] = getBlockFaceTile(id, 1);
  FACE_TILE_LUT[id * 3 + 2] = getBlockFaceTile(id, 2);
}
const MESH_LUTS = {
  occ: OCCLUDING_LUT,
  trans: TRANS_LUT,
  cross: CROSS_LUT,
  emissive: EMISSIVE_LUT,
  tiles: FACE_TILE_LUT
};
const MESH_CFG = {
  CHUNK_SIZE, WORLD_HEIGHT, ATLAS_COLS, ATLAS_ROWS,
  WATER: BLOCK.WATER, TORCH: BLOCK.TORCH, BED: BLOCK.BED,
  GLASS: BLOCK.GLASS, LAVA: BLOCK.LAVA, PORTAL: BLOCK.NETHER_PORTAL,
  SANCTUM_PORTAL: BLOCK.SANCTUM_PORTAL,
  DOOR_C: BLOCK.DOOR_CLOSED, DOOR_O: BLOCK.DOOR_OPEN,
  LEVER: BLOCK.LEVER, SLIME: BLOCK.SLIME_BLOCK
};

function meshPaddedChunk(cx, cz, padded, lightSeeds, luts, cfg) {
  const CS = cfg.CHUNK_SIZE;
  const WH = cfg.WORLD_HEIGHT;
  const PS = CS + 2;
  const occLut = luts.occ;
  const transLut = luts.trans;
  const crossLut = luts.cross;
  const emissiveLut = luts.emissive;
  const tileLut = luts.tiles;
  const uStep = 1 / cfg.ATLAS_COLS, vStep = 1 / cfg.ATLAS_ROWS, eps = 0.002;
  const pIdx = (px, py, pz) => (py * PS + pz) * PS + px;

  const opaque = { pos: [], norm: [], uv: [], col: [], idx: [] };
  const trans  = { pos: [], norm: [], uv: [], col: [], idx: [] };
  const water  = { pos: [], norm: [], uv: [], col: [], idx: [] };

  const sliceNonAir = new Uint8Array(WH);
  const sliceAllOcc = new Uint8Array(WH);
  for (let y = 0; y < WH; y++) {
    let hasBlock = 0, allOcc = 1;
    for (let pz = 0; pz < PS; pz++) {
      const rowOff = (y * PS + pz) * PS;
      for (let px = 0; px < PS; px++) {
        const b = padded[rowOff + px];
        if (px >= 1 && px <= CS && pz >= 1 && pz <= CS && b !== 0) hasBlock = 1;
        if (b === 0 || !occLut[b] || b === cfg.BED) allOcc = 0;
      }
    }
    sliceNonAir[y] = hasBlock;
    sliceAllOcc[y] = allOcc;
  }

  const FACES = [
    { d: [0, 1, 0],  c: [[0,1,1],[1,1,1],[1,1,0],[0,1,0]], n: [0,1,0],  ft: 0, s: 1.00 },
    { d: [0, -1, 0], c: [[0,0,0],[1,0,0],[1,0,1],[0,0,1]], n: [0,-1,0], ft: 1, s: 0.58 },
    { d: [1, 0, 0],  c: [[1,0,1],[1,0,0],[1,1,0],[1,1,1]], n: [1,0,0],  ft: 2, s: 0.86 },
    { d: [-1, 0, 0], c: [[0,0,0],[0,0,1],[0,1,1],[0,1,0]], n: [-1,0,0], ft: 2, s: 0.84 },
    { d: [0, 0, 1],  c: [[0,0,1],[1,0,1],[1,1,1],[0,1,1]], n: [0,0,1],  ft: 2, s: 0.93 },
    { d: [0, 0, -1], c: [[1,0,0],[0,0,0],[0,1,0],[1,1,0]], n: [0,0,-1], ft: 2, s: 0.78 }
  ];

  const seedLen = lightSeeds ? lightSeeds.length : 0;
  const sampleLight = (vx, vy, vz, baseShade, targetCol) => {
    if (seedLen === 0) {
      targetCol.push(baseShade, baseShade, baseShade);
      return;
    }
    let lr = 0, lg = 0, lb = 0;
    for (let li = 0; li < seedLen; li += 7) {
      const dx = vx - lightSeeds[li], dy = vy - lightSeeds[li + 1], dz = vz - lightSeeds[li + 2];
      const rad = lightSeeds[li + 6];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < rad * rad) {
        const att = 1 - Math.sqrt(d2) / rad;
        const w = att * att * 0.88;
        lr += lightSeeds[li + 3] * w;
        lg += lightSeeds[li + 4] * w;
        lb += lightSeeds[li + 5] * w;
      }
    }
    targetCol.push(
      Math.min(1.48, baseShade + lr),
      Math.min(1.48, baseShade + lg),
      Math.min(1.48, baseShade + lb)
    );
  };

  const addCrossPlant = (target, wx, wy, wz, tileIdx) => {
    const tx = tileIdx % cfg.ATLAS_COLS, ty = Math.floor(tileIdx / cfg.ATLAS_COLS);
    const u0 = tx * uStep + eps, u1 = (tx + 1) * uStep - eps;
    const v1 = 1 - ty * vStep - eps, v0 = 1 - (ty + 1) * vStep + eps;
    const quads = [
      [[0.12,0,0.12],[0.88,0,0.88],[0.88,0.88,0.88],[0.12,0.88,0.12]],
      [[0.88,0,0.12],[0.12,0,0.88],[0.12,0.88,0.88],[0.88,0.88,0.12]]
    ];
    for (let q = 0; q < 2; q++) {
      const base = target.pos.length / 3, pts = quads[q];
      const uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
      for (let i = 0; i < 4; i++) {
        const vx = wx + pts[i][0], vy = wy + pts[i][1], vz = wz + pts[i][2];
        target.pos.push(vx, vy, vz);
        target.norm.push(0, 1, 0); target.uv.push(uvs[i][0], uvs[i][1]);
        sampleLight(vx, vy, vz, 0.95, target.col);
      }
      target.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  };

  const addQuad = (target, wx, wy, wz, px, pz, face, tileIdx, bId) => {
    const isTorch = bId === cfg.TORCH, isWater = bId === cfg.WATER, isBed = bId === cfg.BED;
    const isDoorClosed = bId === cfg.DOOR_C, isDoorOpen = bId === cfg.DOOR_O;
    const base = target.pos.length / 3;
    let uvs;
    if (isWater) {
      uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
    } else {
      const tx = tileIdx % cfg.ATLAS_COLS, ty = Math.floor(tileIdx / cfg.ATLAS_COLS);
      const u0 = tx * uStep + eps, u1 = (tx + 1) * uStep - eps;
      const v1 = 1 - ty * vStep - eps, v0 = 1 - (ty + 1) * vStep + eps;
      uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    }

    const aoVals = [];
    const isSpecial = isTorch || isWater || isBed || isDoorClosed || isDoorOpen;
    const isEmissive = emissiveLut[bId] === 1;
    for (let i = 0; i < 4; i++) {
      let cx0 = face.c[i][0], cy0 = face.c[i][1], cz0 = face.c[i][2];
      if (isTorch) { cx0 = 0.38 + cx0 * 0.24; cz0 = 0.38 + cz0 * 0.24; cy0 = cy0 * 0.68; }
      else if (isBed && cy0 === 1) { cy0 = 0.56; }
      else if (isWater && cy0 === 1) { cy0 = 0.88; }
      else if (isDoorClosed) { cz0 = 0.42 + cz0 * 0.16; }
      else if (isDoorOpen) { cx0 = 0.02 + cx0 * 0.16; }

      const vx = wx + cx0, vy = wy + cy0, vz = wz + cz0;
      target.pos.push(vx, vy, vz);
      target.norm.push(face.n[0], face.n[1], face.n[2]);
      target.uv.push(uvs[i][0], uvs[i][1]);

      let ao = 1.0;
      if (!isSpecial) {
        const ox = px + face.d[0], oy = wy + face.d[1], oz = pz + face.d[2];
        if (oy >= 0 && oy < WH) {
          const sx = face.c[i][0] ? 1 : -1, sy = face.c[i][1] ? 1 : -1, sz = face.c[i][2] ? 1 : -1;
          let occ = 0;
          if (face.d[1] !== 0) {
            if (occLut[padded[pIdx(ox + sx, oy, oz)]]) occ++;
            if (occLut[padded[pIdx(ox, oy, oz + sz)]]) occ++;
            if (occLut[padded[pIdx(ox + sx, oy, oz + sz)]]) occ++;
          } else if (face.d[0] !== 0) {
            if (oy + sy >= 0 && oy + sy < WH && occLut[padded[pIdx(ox, oy + sy, oz)]]) occ++;
            if (occLut[padded[pIdx(ox, oy, oz + sz)]]) occ++;
            if (oy + sy >= 0 && oy + sy < WH && occLut[padded[pIdx(ox, oy + sy, oz + sz)]]) occ++;
          } else {
            if (occLut[padded[pIdx(ox + sx, oy, oz)]]) occ++;
            if (oy + sy >= 0 && oy + sy < WH && occLut[padded[pIdx(ox, oy + sy, oz)]]) occ++;
            if (oy + sy >= 0 && oy + sy < WH && occLut[padded[pIdx(ox + sx, oy + sy, oz)]]) occ++;
          }
          ao = 1.0 - occ * 0.14;
        }
      }
      aoVals.push(ao);
      const shade = isEmissive ? 1.24 : (face.s * ao);
      if (isEmissive) target.col.push(shade, shade, shade);
      else sampleLight(vx, vy, vz, shade, target.col);
    }

    if (aoVals[0] + aoVals[2] > aoVals[1] + aoVals[3]) target.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    else target.idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
  };

  const baseX = cx * CS, baseZ = cz * CS;
  for (let y = 0; y < WH; y++) {
    if (!sliceNonAir[y]) continue;
    if (sliceAllOcc[y] && y > 0 && sliceAllOcc[y - 1] && y < WH - 1 && sliceAllOcc[y + 1]) continue;
    for (let lz = 0; lz < CS; lz++) {
      const pz = lz + 1;
      for (let lx = 0; lx < CS; lx++) {
        const px = lx + 1;
        const b = padded[pIdx(px, y, pz)];
        if (b === 0) continue;
        const wx = baseX + lx, wz = baseZ + lz;
        if (crossLut[b]) { addCrossPlant(trans, wx, y, wz, tileLut[b * 3]); continue; }
        const isWater = b === cfg.WATER;
        const isTrans = !isWater && transLut[b] === 1;
        const target = isWater ? water : (isTrans ? trans : opaque);
        const isSpecialBlock = (b === cfg.TORCH || b === cfg.BED || b === cfg.DOOR_C || b === cfg.DOOR_O);

        for (let f = 0; f < 6; f++) {
          const face = FACES[f];
          if (!isSpecialBlock) {
            const ny = y + face.d[1];
            if (ny >= 0 && ny < WH) {
              const nb = padded[pIdx(px + face.d[0], ny, pz + face.d[2])];
              if (nb === b && (isWater || b === cfg.GLASS || b === cfg.LAVA || b === cfg.PORTAL || b === cfg.SANCTUM_PORTAL || b === cfg.SLIME)) continue;
              if (nb !== 0 && occLut[nb] && nb !== cfg.BED) continue;
            }
          }
          addQuad(target, wx, y, wz, px, pz, face, tileLut[b * 3 + face.ft], b);
        }
      }
    }
  }

  const pack = (d) => d.pos.length === 0 ? null : {
    pos: new Float32Array(d.pos),
    norm: new Float32Array(d.norm),
    uv: new Float32Array(d.uv),
    col: new Float32Array(d.col),
    idx: new Uint32Array(d.idx)
  };
  return { opaque: pack(opaque), trans: pack(trans), water: pack(water) };
}

class VoxelWorld {
  constructor(seed, dimension = 'overworld') {
    this.seed = seed;
    this.dimension = dimension;
    this.noise = new Noise(seed + (dimension === 'nether' ? 9999 : 0));
    this.biomeNoise = new Noise(seed + 777);
    this.caveNoise = new Noise(seed + 1337);
    this.chunks = new Map();
    this.chunkMeshes = new Map();
    this.modified = new Map();
    this.modifiedChunks = new Set();
    this.modVersion = 0;
    this.chests = new Map();
    this.pistons = new Map();
    this.dirtyChunks = new Set();
    this.playerEditedDirty = new Set();
    this.chunkVersion = new Map();
    this.pendingWorkerKeys = new Set();
    this.lightBlocks = new Map();
    this.turrets = new Set();
    this.waterFlowQueue = [];
    this.waterFlowQueued = new Set();
    this.palaceRoofY = 34;
  }

  addLightSeed(wx, wy, wz, blockId) {
    const bKey = `${wx},${wy},${wz}`;
    if (blockId === BLOCK.SENTINEL_TURRET) this.turrets.add(bKey);
    else this.turrets.delete(bKey);
    if (blockId === BLOCK.TORCH || blockId === BLOCK.GLOWSTONE || blockId === BLOCK.REDSTONE_LAMP_ON) {
      this.lightBlocks.set(bKey, { x: wx + 0.5, y: wy + 0.65, z: wz + 0.5, isGlow: blockId !== BLOCK.TORCH, r: 1.0, g: 0.76, b: 0.36, rad: 9 });
    } else if (blockId === BLOCK.LAVA) {
      this.lightBlocks.set(bKey, { x: wx + 0.5, y: wy + 0.55, z: wz + 0.5, isGlow: true, r: 1.0, g: 0.42, b: 0.12, rad: 8 });
    } else if (blockId === BLOCK.NETHER_PORTAL) {
      this.lightBlocks.set(bKey, { x: wx + 0.5, y: wy + 0.55, z: wz + 0.5, isGlow: true, r: 0.78, g: 0.36, b: 1.0, rad: 8 });
    } else if (blockId === BLOCK.SANCTUM_PORTAL || blockId === BLOCK.SENTINEL_TURRET) {
      this.lightBlocks.set(bKey, { x: wx + 0.5, y: wy + 0.55, z: wz + 0.5, isGlow: true, r: 0.22, g: 0.88, b: 1.0, rad: 11 });
    } else if (blockId === BLOCK.ANCIENT_RELIC) {
      this.lightBlocks.set(bKey, { x: wx + 0.5, y: wy + 0.65, z: wz + 0.5, isGlow: true, r: 0.96, g: 0.80, b: 0.34, rad: 9 });
    } else {
      this.lightBlocks.delete(bKey);
    }
  }

  chunkKey(cx, cz) { return `${cx},${cz}`; }

  getBiomeAt(wx, wz) {
    if (this.dimension === 'nether') return 'Nether Wastes';
    if (this.dimension === 'sanctum') return 'Echo Sanctum';
    const temp = this.biomeNoise.fbm2(wx * 0.008, wz * 0.008, 2);
    const elev = this.noise.fbm2(wx * 0.012 + 50, wz * 0.012 - 50, 3);
    const outsideCore = Math.abs(wx) > 28 || Math.abs(wz) > 28;
    if (outsideCore && elev > 0.27 && temp > 0.13) return 'Volcanic Badlands';
    if (elev > 0.24) return 'Snowy Peaks';
    if (temp > 0.16) return 'Desert';
    if (outsideCore && temp < -0.17) return 'Cherry Grove';
    if (temp < -0.10) return 'Forest';
    return 'Plains';
  }

  getPalaceFloorY() {
    const wx = 8, wz = -4;
    const biome = this.getBiomeAt(wx, wz);
    const baseH = this.noise.fbm2(wx * 0.015, wz * 0.015, 4);
    let h = Math.floor(SEA_LEVEL + 4 + baseH * 18);
    if (biome === 'Snowy Peaks') h += Math.floor(Math.max(0, this.noise.fbm2(wx * 0.025, wz * 0.025, 3)) * 18);
    if (biome === 'Desert') h = Math.floor(SEA_LEVEL + 3 + baseH * 9);
    h = Math.max(4, Math.min(WORLD_HEIGHT - 12, h));
    return Math.min(WORLD_HEIGHT - 13, Math.max(SEA_LEVEL + 3, h));
  }

  generateChunk(cx, cz) {
    const key = this.chunkKey(cx, cz);
    if (this.chunks.has(key)) return this.chunks.get(key);
    const data = new Uint8Array(CHUNK_SIZE * WORLD_HEIGHT * CHUNK_SIZE);
    const idx = (x, y, z) => (y * CHUNK_SIZE + z) * CHUNK_SIZE + x;

    if (this.dimension === 'sanctum') {
      /* THE ECHO SANCTUM — Surreal Starlit Floating Mini-Portal World */
      const applyMod = () => {
        for (const [mKey, mVal] of this.modified.entries()) {
          const [mx, my, mz] = mKey.split(',').map(Number);
          if (Math.floor(mx / CHUNK_SIZE) === cx && Math.floor(mz / CHUNK_SIZE) === cz) {
            const mlx = ((mx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
            const mlz = ((mz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
            if (my >= 0 && my < WORLD_HEIGHT) {
              data[idx(mlx, my, mlz)] = mVal;
              this.addLightSeed(mx, my, mz, mVal);
            }
          }
        }
      };

      if (cx === 0 && cz === 0) {
        /* Arrival Citadel Plinth + Return Echo Rift Portal */
        for (let x = 3; x <= 13; x++) {
          for (let z = 2; z <= 14; z++) {
            const d = Math.hypot(x - 8, z - 8);
            if (d <= 5.6) {
              data[idx(x, 28, z)] = (d > 4.6) ? BLOCK.OBSIDIAN : BLOCK.SNOW;
              if (d <= 4.2) data[idx(x, 27, z)] = BLOCK.OBSIDIAN;
              if (d <= 2.4) data[idx(x, 26, z)] = BLOCK.OBSIDIAN;
            }
          }
        }
        /* Return Echo Rift Portal Arch at z = 4 */
        for (let x = 7; x <= 9; x++) { data[idx(x, 29, 4)] = BLOCK.OBSIDIAN; data[idx(x, 33, 4)] = BLOCK.OBSIDIAN; }
        for (let y = 30; y <= 32; y++) {
          data[idx(7, y, 4)] = BLOCK.OBSIDIAN; data[idx(9, y, 4)] = BLOCK.OBSIDIAN;
          data[idx(8, y, 4)] = BLOCK.SANCTUM_PORTAL;
          this.addLightSeed(8, y, 4, BLOCK.SANCTUM_PORTAL);
        }
        /* Corner Beacon Obelisks */
        [[4, 4], [12, 4], [4, 12], [12, 12]].forEach(([px, pz]) => {
          for (let y = 29; y <= 33; y++) data[idx(px, y, pz)] = BLOCK.OBSIDIAN;
          data[idx(px, 34, pz)] = BLOCK.GLOWSTONE;
          this.addLightSeed(px, 34, pz, BLOCK.GLOWSTONE);
        });
        /* Glowing Glass Bridge South toward Gauntlet */
        for (let z = 12; z <= 15; z++) {
          data[idx(7, 28, z)] = BLOCK.GLASS; data[idx(8, 28, z)] = BLOCK.OBSIDIAN; data[idx(9, 28, z)] = BLOCK.GLASS;
        }
      } else if (cx === 0 && cz === 1) {
        /* Chunk (0,1): Floating Crystal Sky-Bridge & Slime Boost Pads */
        for (let z = 0; z <= 15; z++) {
          const bridgeY = 28 + Math.round(Math.sin((z / 15) * Math.PI) * 2);
          data[idx(7, bridgeY, z)] = BLOCK.GLASS;
          data[idx(8, bridgeY, z)] = (z === 5 || z === 10) ? BLOCK.SLIME_BLOCK : BLOCK.OBSIDIAN;
          data[idx(9, bridgeY, z)] = BLOCK.GLASS;
          if (z % 4 === 2) {
            data[idx(5, bridgeY + 2, z)] = BLOCK.OBSIDIAN;
            data[idx(5, bridgeY + 3, z)] = BLOCK.GLOWSTONE;
            this.addLightSeed(5, bridgeY + 3, 16 + z, BLOCK.GLOWSTONE);
            data[idx(11, bridgeY + 2, z)] = BLOCK.OBSIDIAN;
            data[idx(11, bridgeY + 3, z)] = BLOCK.GLOWSTONE;
            this.addLightSeed(11, bridgeY + 3, 16 + z, BLOCK.GLOWSTONE);
          }
        }
      } else if (cx === 0 && cz === 2) {
        /* Chunk (0,2): Heart of Echo Temple + Hidden Creator's Golden Room Easter Egg */
        for (let x = 2; x <= 14; x++) {
          for (let z = 0; z <= 14; z++) {
            data[idx(x, 28, z)] = (x === 2 || x === 14 || z === 0 || z === 14) ? BLOCK.GOLD_ORE : BLOCK.OBSIDIAN;
            if (x >= 4 && x <= 12 && z >= 2 && z <= 12) data[idx(x, 27, z)] = BLOCK.OBSIDIAN;
          }
        }
        /* Temple Pillars & Roof Crown */
        [[3, 2], [13, 2], [3, 11], [13, 11]].forEach(([px, pz]) => {
          for (let y = 29; y <= 37; y++) data[idx(px, y, pz)] = BLOCK.OBSIDIAN;
          data[idx(px, 38, pz)] = BLOCK.GOLD_ORE;
          data[idx(px, 39, pz)] = BLOCK.GLOWSTONE;
          this.addLightSeed(px, 39, 32 + pz, BLOCK.GLOWSTONE);
        });
        /* Central Echo Vault Altar */
        data[idx(8, 29, 6)] = BLOCK.GOLD_ORE;
        data[idx(8, 30, 6)] = BLOCK.CHEST;
        data[idx(6, 29, 6)] = BLOCK.GLOWSTONE; data[idx(10, 29, 6)] = BLOCK.GLOWSTONE;
        this.addLightSeed(6, 29, 38, BLOCK.GLOWSTONE); this.addLightSeed(10, 29, 38, BLOCK.GLOWSTONE);
        const evKey = '8,30,38';
        if (!this.chests.has(evKey)) {
          const evLoot = new Array(18).fill(null);
          evLoot[0] = { id: BLOCK.ENCHANTED_TRIDENT, count: 1 };
          evLoot[1] = { id: BLOCK.JETPACK, count: 1 };
          evLoot[2] = { id: BLOCK.ROCKET_LAUNCHER, count: 1 };
          evLoot[3] = { id: BLOCK.DIAMOND, count: 16 };
          evLoot[4] = { id: BLOCK.EMERALD, count: 24 };
          this.chests.set(evKey, evLoot);
        }
        /* Hidden Creator's Secret Golden Room behind rear Gold Wall (z = 11..14) */
        for (let x = 5; x <= 11; x++) {
          for (let y = 29; y <= 34; y++) {
            if (x === 8 && (y === 29 || y === 30)) data[idx(x, y, 10)] = BLOCK.DOOR_CLOSED;
            else data[idx(x, y, 10)] = (x === 8 && y === 31) ? BLOCK.GLASS : BLOCK.GOLD_ORE;
            data[idx(x, y, 14)] = BLOCK.GOLD_ORE;
          }
          data[idx(x, 34, 11)] = BLOCK.GLASS; data[idx(x, 34, 12)] = BLOCK.GLASS; data[idx(x, 34, 13)] = BLOCK.GLASS;
        }
        for (let z = 10; z <= 14; z++) {
          for (let y = 29; y <= 34; y++) { data[idx(5, y, z)] = BLOCK.GOLD_ORE; data[idx(11, y, z)] = BLOCK.GOLD_ORE; }
        }
        /* Finale Ancient Relic inside Creator's Secret Room */
        data[idx(8, 29, 12)] = BLOCK.ANCIENT_RELIC;
        this.addLightSeed(8, 29, 44, BLOCK.ANCIENT_RELIC);
        data[idx(7, 29, 12)] = BLOCK.DIAMOND_ORE; data[idx(9, 29, 12)] = BLOCK.EMERALD_ORE;
      } else {
        /* Surreal Floating Void Shards around the Sanctum */
        const sHash = Math.abs(Math.sin(cx * 37.7 + cz * 71.3 + this.seed) * 9431.7) % 1;
        if (sHash < 0.42) {
          const sy = 22 + Math.floor(sHash * 40) % 16;
          const rad = 2 + (Math.floor(sHash * 100) % 2);
          for (let dx = -rad; dx <= rad; dx++) {
            for (let dz = -rad; dz <= rad; dz++) {
              const d = Math.hypot(dx, dz);
              if (d <= rad + 0.3) {
                data[idx(8 + dx, sy, 8 + dz)] = BLOCK.OBSIDIAN;
                if (d <= 1.2) data[idx(8 + dx, sy - 1, 8 + dz)] = BLOCK.OBSIDIAN;
              }
            }
          }
          data[idx(8, sy + 1, 8)] = (sHash < 0.15) ? BLOCK.DIAMOND_ORE : BLOCK.GLOWSTONE;
          if (data[idx(8, sy + 1, 8)] === BLOCK.GLOWSTONE) this.addLightSeed(cx * CHUNK_SIZE + 8, sy + 1, cz * CHUNK_SIZE + 8, BLOCK.GLOWSTONE);
        }
      }
      applyMod();
      this.chunks.set(key, data);
      this.dirtyChunks.add(key);
      return data;
    }

    if (this.dimension === 'nether') {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        for (let lz = 0; lz < CHUNK_SIZE; lz++) {
          const wx = cx * CHUNK_SIZE + lx, wz = cz * CHUNK_SIZE + lz;
          const h = Math.floor(22 + this.noise.fbm2(wx * 0.025, wz * 0.025, 3) * 14);
          for (let y = 0; y < WORLD_HEIGHT; y++) {
            let b = BLOCK.AIR;
            if (y === 0 || y === WORLD_HEIGHT - 1) b = BLOCK.BEDROCK;
            else if (y <= h) b = BLOCK.NETHERRACK;
            else if (y <= 18) b = BLOCK.LAVA;
            else if (y >= 46 && this.noise.noise2D(wx * 0.05, wz * 0.05) > 0.08) {
              b = (y === 46 && Math.abs(Math.sin(wx * 13 + wz * 29)) > 0.92) ? BLOCK.GLOWSTONE : BLOCK.NETHERRACK;
            }
            data[idx(lx, y, lz)] = b;
          }
        }
      }
      if (cx === 0 && cz === 0) {
        for (let x = 7; x <= 9; x++) { data[idx(x, 23, 6)] = BLOCK.OBSIDIAN; data[idx(x, 27, 6)] = BLOCK.OBSIDIAN; }
        for (let y = 24; y <= 26; y++) {
          data[idx(7, y, 6)] = BLOCK.OBSIDIAN; data[idx(9, y, 6)] = BLOCK.OBSIDIAN;
          data[idx(8, y, 6)] = BLOCK.NETHER_PORTAL;
          this.addLightSeed(8, y, 6, BLOCK.NETHER_PORTAL);
        }
      }
      /* Nether Fortress Spire (chunk 1,-1 + periodic Nether chunks) */
      const nHash = Math.abs(Math.sin(cx * 53.1 + cz * 97.7 + this.seed) * 7717.3) % 1;
      if ((cx === 1 && cz === -1) || (!(cx === 0 && cz === 0) && nHash < 0.14)) {
        const fy = 26;
        for (let x = 4; x <= 11; x++) {
          for (let z = 4; z <= 11; z++) {
            for (let y = 18; y <= fy; y++) data[idx(x, y, z)] = ((x === 4 || x === 11) && (z === 4 || z === 11)) ? BLOCK.OBSIDIAN : (y === fy ? BLOCK.BRICK : data[idx(x, y, z)]);
            for (let y = fy + 1; y <= fy + 9; y++) data[idx(x, y, z)] = BLOCK.AIR;
            const isRim = x === 4 || x === 11 || z === 4 || z === 11;
            const isPost = (x === 4 || x === 11) && (z === 4 || z === 11);
            if (isPost) {
              for (let y = fy + 1; y <= fy + 5; y++) data[idx(x, y, z)] = BLOCK.OBSIDIAN;
              data[idx(x, fy + 6, z)] = BLOCK.GLOWSTONE;
              this.addLightSeed(cx * CHUNK_SIZE + x, fy + 6, cz * CHUNK_SIZE + z, BLOCK.GLOWSTONE);
            } else if (isRim && ((x + z) & 1) === 0) {
              data[idx(x, fy + 1, z)] = BLOCK.BRICK;
            }
          }
        }
        data[idx(7, fy + 1, 7)] = BLOCK.CHEST;
        const nfKey = `${cx * CHUNK_SIZE + 7},${fy + 1},${cz * CHUNK_SIZE + 7}`;
        if (!this.chests.has(nfKey)) {
          const nfLoot = new Array(18).fill(null);
          nfLoot[0] = { id: BLOCK.DIAMOND, count: 5 };
          nfLoot[1] = { id: BLOCK.EMERALD, count: 6 };
          nfLoot[2] = { id: BLOCK.GOLD_INGOT, count: 10 };
          nfLoot[3] = { id: BLOCK.GLOWSTONE, count: 12 };
          nfLoot[4] = { id: BLOCK.OBSIDIAN, count: 10 };
          this.chests.set(nfKey, nfLoot);
        }
      }
      for (let lx = 0; lx < CHUNK_SIZE; lx += 4) {
        for (let lz = 0; lz < CHUNK_SIZE; lz += 4) {
          if (data[idx(lx, 18, lz)] === BLOCK.LAVA && data[idx(lx, 19, lz)] === BLOCK.AIR) {
            this.addLightSeed(cx * CHUNK_SIZE + lx, 18, cz * CHUNK_SIZE + lz, BLOCK.LAVA);
          }
        }
      }
      for (const [mKey, mVal] of this.modified.entries()) {
        const [mx, my, mz] = mKey.split(',').map(Number);
        if (Math.floor(mx / CHUNK_SIZE) === cx && Math.floor(mz / CHUNK_SIZE) === cz) {
          const mlx = ((mx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
          const mlz = ((mz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
          if (my >= 0 && my < WORLD_HEIGHT) {
            data[idx(mlx, my, mlz)] = mVal;
            this.addLightSeed(mx, my, mz, mVal);
          }
        }
      }
      this.chunks.set(key, data);
      this.dirtyChunks.add(key);
      return data;
    }

    const surfaceHeights = new Int32Array(CHUNK_SIZE * CHUNK_SIZE);
    const biomes = new Array(CHUNK_SIZE * CHUNK_SIZE);

    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        const wx = cx * CHUNK_SIZE + lx, wz = cz * CHUNK_SIZE + lz;
        const biome = this.getBiomeAt(wx, wz);
        biomes[lz * CHUNK_SIZE + lx] = biome;

        const baseH = this.noise.fbm2(wx * 0.015, wz * 0.015, 4);
        let h = Math.floor(SEA_LEVEL + 4 + baseH * 18);
        if (biome === 'Snowy Peaks') h += Math.floor(Math.max(0, this.noise.fbm2(wx * 0.025, wz * 0.025, 3)) * 18);
        if (biome === 'Desert') h = Math.floor(SEA_LEVEL + 3 + baseH * 9);
        h = Math.max(4, Math.min(WORLD_HEIGHT - 12, h));
        surfaceHeights[lz * CHUNK_SIZE + lx] = h;

        for (let y = 0; y < WORLD_HEIGHT; y++) {
          let b = BLOCK.AIR;
          if (y === 0) b = BLOCK.BEDROCK;
          else if (y <= h) {
            if (y === h) {
              if (biome === 'Volcanic Badlands') b = (Math.abs(Math.sin(wx * 19.1 + wz * 31.7)) > 0.96 && h > SEA_LEVEL + 3) ? BLOCK.LAVA : (h > 34 ? BLOCK.OBSIDIAN : BLOCK.STONE);
              else if (biome === 'Desert' || h <= SEA_LEVEL + 1) b = BLOCK.SAND;
              else if (biome === 'Snowy Peaks' && h > 32) b = BLOCK.SNOW;
              else b = BLOCK.GRASS;
            } else if (y >= h - 3) {
              b = biome === 'Volcanic Badlands' ? BLOCK.STONE : ((biome === 'Desert' || h <= SEA_LEVEL + 1) ? BLOCK.SAND : BLOCK.DIRT);
            } else {
              b = BLOCK.STONE;
              const oreHash = Math.abs(Math.sin(wx * 12.9898 + y * 78.233 + wz * 37.719 + this.seed) * 43758.5453) % 1;
              if (y < 12 && oreHash < 0.012) b = BLOCK.DIAMOND_ORE;
              else if ((biome === 'Snowy Peaks' || y < 22) && oreHash >= 0.012 && oreHash < 0.021) b = BLOCK.EMERALD_ORE;
              else if (y < 18 && oreHash < 0.032) b = BLOCK.GOLD_ORE;
              else if (y < 30 && oreHash < 0.055) b = BLOCK.IRON_ORE;
              else if (oreHash < 0.082) b = BLOCK.COAL_ORE;
            }
            if (y > 2 && y < h - 4) {
              const cv = this.caveNoise.noise2D(wx * 0.07 + y * 0.11, wz * 0.07 - y * 0.09);
              if (Math.abs(cv) < 0.032) b = y <= 5 ? BLOCK.LAVA : BLOCK.AIR;
            }
          } else if (y <= SEA_LEVEL) {
            b = BLOCK.WATER;
          }
          data[idx(lx, y, lz)] = b;
        }
      }
    }

    /* Declare hasVillage BEFORE Palace & Village checks */
    let hasVillage = false;

    /* Grand Royal Palace right in front of Spawn (chunk 0, -1) */
    if (cx === 0 && cz === -1) {
      hasVillage = true;
      const py = this.getPalaceFloorY();
      this.palaceRoofY = py + 8;
      for (let x = 1; x <= 14; x++) {
        for (let z = 1; z <= 15; z++) {
          for (let y = py - 4; y <= py; y++) data[idx(x, y, z)] = BLOCK.COBBLESTONE;
          for (let y = py + 1; y <= WORLD_HEIGHT - 2; y++) data[idx(x, y, z)] = BLOCK.AIR;
        }
      }
      for (let x = 6; x <= 9; x++) {
        data[idx(x, py, 15)] = BLOCK.BRICK;
        data[idx(x, py, 14)] = BLOCK.BRICK;
        data[idx(x, py, 13)] = BLOCK.SNOW;
      }
      for (let x = 2; x <= 13; x++) {
        for (let z = 2; z <= 12; z++) {
          data[idx(x, py, z)] = (x >= 6 && x <= 9) ? BLOCK.BRICK : BLOCK.SNOW;
          const edge = x === 2 || x === 13 || z === 2 || z === 12;
          const corner = (x === 2 || x === 13) && (z === 2 || z === 12);
          if (edge) {
            const wallH = corner ? 8 : 6;
            for (let y = py + 1; y <= py + wallH; y++) data[idx(x, y, z)] = corner ? BLOCK.STONE : BLOCK.SNOW;
            if (corner) {
              data[idx(x, py + 9, z)] = BLOCK.GOLD_ORE;
              data[idx(x, py + 10, z)] = BLOCK.GLOWSTONE;
              this.addLightSeed(x, py + 10, -16 + z, BLOCK.GLOWSTONE);
            } else if ((x % 3 === 0 && (z === 2 || z === 12)) || (z % 3 === 0 && (x === 2 || x === 13))) {
              data[idx(x, py + 3, z)] = BLOCK.GLASS;
              data[idx(x, py + 4, z)] = BLOCK.GLASS;
            }
          }
          if (!corner) data[idx(x, py + 7, z)] = (x === 2 || x === 13 || z === 2 || z === 12) ? BLOCK.GOLD_ORE : BLOCK.PLANKS;
        }
      }
      data[idx(7, py + 1, 12)] = BLOCK.DOOR_CLOSED; data[idx(7, py + 2, 12)] = BLOCK.DOOR_CLOSED;
      data[idx(8, py + 1, 12)] = BLOCK.DOOR_CLOSED; data[idx(8, py + 2, 12)] = BLOCK.DOOR_CLOSED;
      data[idx(6, py + 3, 13)] = BLOCK.TORCH; data[idx(9, py + 3, 13)] = BLOCK.TORCH;
      this.addLightSeed(6, py + 3, -16 + 13, BLOCK.TORCH); this.addLightSeed(9, py + 3, -16 + 13, BLOCK.TORCH);
      data[idx(7, py + 1, 3)] = BLOCK.GOLD_ORE; data[idx(8, py + 1, 3)] = BLOCK.GOLD_ORE;
      data[idx(7, py + 2, 3)] = BLOCK.DIAMOND_ORE; data[idx(8, py + 2, 3)] = BLOCK.DIAMOND_ORE;
      data[idx(4, py + 1, 4)] = BLOCK.BED; data[idx(11, py + 1, 4)] = BLOCK.BED;
      data[idx(4, py + 2, 11)] = BLOCK.TORCH; data[idx(11, py + 2, 11)] = BLOCK.TORCH;
      data[idx(4, py + 2, 3)] = BLOCK.TORCH; data[idx(11, py + 2, 3)] = BLOCK.TORCH;
      this.addLightSeed(4, py + 2, -16 + 11, BLOCK.TORCH); this.addLightSeed(11, py + 2, -16 + 11, BLOCK.TORCH);
      this.addLightSeed(4, py + 2, -16 + 3, BLOCK.TORCH); this.addLightSeed(11, py + 2, -16 + 3, BLOCK.TORCH);
      data[idx(11, py + 1, 7)] = BLOCK.CHEST;
      const pChestKey = `${11},${py + 1},${-16 + 7}`;
      if (!this.chests.has(pChestKey)) {
        const royalLoot = new Array(18).fill(null);
        royalLoot[0] = { id: BLOCK.DIAMOND_SWORD, count: 1 };
        royalLoot[1] = { id: BLOCK.DIAMOND_ARMOR, count: 1 };
        royalLoot[2] = { id: BLOCK.GOLD_INGOT, count: 12 };
        royalLoot[3] = { id: BLOCK.STEAK, count: 10 };
        royalLoot[4] = { id: BLOCK.DIAMOND, count: 6 };
        this.chests.set(pChestKey, royalLoot);
      }

      /* HIDDEN SECRET CRYPT BENEATH ROYAL PALACE THRONE (Easter Egg + Chronicle I + Echo Rift Portal!) */
      const cy0 = Math.max(6, py - 6);
      for (let x = 4; x <= 11; x++) {
        for (let z = 3; z <= 10; z++) {
          for (let y = cy0; y <= py - 1; y++) {
            const wall = x === 4 || x === 11 || z === 3 || z === 10 || y === cy0;
            data[idx(x, y, z)] = wall ? BLOCK.OBSIDIAN : BLOCK.AIR;
          }
        }
      }
      /* Secret Stair Opening directly behind the Royal Throne (wide unobstructed 2x3 stairwell!) */
      for (let oz = 4; oz <= 6; oz++) { data[idx(7, py, oz)] = BLOCK.AIR; data[idx(8, py, oz)] = BLOCK.AIR; }
      for (let st = 1; st <= 4; st++) {
        if (py - st > cy0) {
          data[idx(7, py - st, 4 + st)] = BLOCK.COBBLESTONE;
          data[idx(8, py - st, 4 + st)] = BLOCK.COBBLESTONE;
        }
      }
      /* Chronicle I Monolith & Echo Sanctum Rift Portal inside Crypt */
      data[idx(7, cy0 + 1, 9)] = BLOCK.ANCIENT_RELIC;
      this.addLightSeed(7, cy0 + 1, -16 + 9, BLOCK.ANCIENT_RELIC);
      data[idx(5, cy0 + 2, 5)] = BLOCK.GLOWSTONE; data[idx(10, cy0 + 2, 5)] = BLOCK.GLOWSTONE;
      this.addLightSeed(5, cy0 + 2, -16 + 5, BLOCK.GLOWSTONE); this.addLightSeed(10, cy0 + 2, -16 + 5, BLOCK.GLOWSTONE);
      for (let y = cy0 + 1; y <= cy0 + 3; y++) {
        data[idx(9, y, 9)] = BLOCK.SANCTUM_PORTAL;
        this.addLightSeed(9, y, -16 + 9, BLOCK.SANCTUM_PORTAL);
      }
      data[idx(5, cy0 + 1, 9)] = BLOCK.CHEST;
      const cryptKey = `5,${cy0 + 1},${-16 + 9}`;
      if (!this.chests.has(cryptKey)) {
        const cLoot = new Array(18).fill(null);
        cLoot[0] = { id: BLOCK.EMERALD, count: 10 };
        cLoot[1] = { id: BLOCK.DIAMOND, count: 4 };
        cLoot[2] = { id: BLOCK.GRAPPLING_HOOK, count: 1 };
        cLoot[3] = { id: BLOCK.TNT, count: 6 };
        this.chests.set(cryptKey, cLoot);
      }
    }

    /* Royal Courtyard Promenade & Twin Vehicle Driveways (chunk 0, 0 — clear sightline to Palace Doors, Car & Hoverbike!) */
    if (cx === 0 && cz === 0) {
      const py = this.getPalaceFloorY();
      for (let x = 1; x <= 15; x++) {
        for (let z = 0; z <= 10; z++) {
          for (let y = Math.max(1, py - 5); y < py; y++) data[idx(x, y, z)] = BLOCK.DIRT;
          const isWalk = x >= 6 && x <= 9 && z <= 9;
          const isPad = (x >= 11 && x <= 15 && z >= 1 && z <= 6) || (x >= 1 && x <= 5 && z >= 1 && z <= 6);
          data[idx(x, py, z)] = isWalk ? ((x === 7 || x === 8) ? BLOCK.BRICK : BLOCK.COBBLESTONE) : (isPad ? BLOCK.COBBLESTONE : BLOCK.GRASS);
          for (let y = py + 1; y <= WORLD_HEIGHT - 2; y++) data[idx(x, y, z)] = BLOCK.AIR;
          surfaceHeights[z * CHUNK_SIZE + x] = py;
        }
      }
      data[idx(5, py + 1, 1)] = BLOCK.TORCH; data[idx(10, py + 1, 1)] = BLOCK.TORCH;
      this.addLightSeed(5, py + 1, 1, BLOCK.TORCH); this.addLightSeed(10, py + 1, 1, BLOCK.TORCH);
    }

    /* MYSTERY PLACE #2: WHISPERING STONEHENGE & RIFT ALTAR (Chunk -2, -1) */
    if (cx === -2 && cz === -1) {
      hasVillage = true;
      const hy = Math.max(SEA_LEVEL + 2, surfaceHeights[8 * CHUNK_SIZE + 8]);
      for (let x = 2; x <= 14; x++) for (let z = 2; z <= 14; z++) {
        if (Math.hypot(x - 8, z - 8) <= 6.2) {
          for (let y = hy - 3; y <= hy; y++) data[idx(x, y, z)] = y === hy ? BLOCK.COBBLESTONE : BLOCK.STONE;
          for (let y = hy + 1; y <= hy + 9; y++) data[idx(x, y, z)] = BLOCK.AIR;
        }
      }
      for (let p = 0; p < 8; p++) {
        const a = (p / 8) * Math.PI * 2;
        const px = Math.round(8 + Math.cos(a) * 5), pz = Math.round(8 + Math.sin(a) * 5);
        for (let y = hy + 1; y <= hy + 5; y++) data[idx(px, y, pz)] = BLOCK.OBSIDIAN;
        if (p % 2 === 0) {
          data[idx(px, hy + 6, pz)] = BLOCK.GLOWSTONE;
          this.addLightSeed(cx * CHUNK_SIZE + px, hy + 6, cz * CHUNK_SIZE + pz, BLOCK.GLOWSTONE);
        }
      }
      data[idx(8, hy + 1, 8)] = BLOCK.ANCIENT_RELIC;
      this.addLightSeed(cx * CHUNK_SIZE + 8, hy + 1, cz * CHUNK_SIZE + 8, BLOCK.ANCIENT_RELIC);
      for (let x = 7; x <= 9; x++) { data[idx(x, hy + 1, 4)] = BLOCK.OBSIDIAN; data[idx(x, hy + 5, 4)] = BLOCK.OBSIDIAN; }
      for (let y = hy + 2; y <= hy + 4; y++) {
        data[idx(7, y, 4)] = BLOCK.OBSIDIAN; data[idx(9, y, 4)] = BLOCK.OBSIDIAN;
        data[idx(8, y, 4)] = BLOCK.SANCTUM_PORTAL;
        this.addLightSeed(cx * CHUNK_SIZE + 8, y, cz * CHUNK_SIZE + 4, BLOCK.SANCTUM_PORTAL);
      }
      data[idx(8, hy - 1, 8)] = BLOCK.CHEST;
      const shKey = `${cx * CHUNK_SIZE + 8},${hy - 1},${cz * CHUNK_SIZE + 8}`;
      if (!this.chests.has(shKey)) {
        const shLoot = new Array(18).fill(null);
        shLoot[0] = { id: BLOCK.DIAMOND, count: 6 };
        shLoot[1] = { id: BLOCK.EMERALD, count: 8 };
        shLoot[2] = { id: BLOCK.ENCHANTED_TRIDENT, count: 1 };
        this.chests.set(shKey, shLoot);
      }
    }

    /* MYSTERY PLACE #3: ABANDONED RESEARCH BUNKER "ECHO-09" (Chunk 2, 1) */
    if (cx === 2 && cz === 1) {
      hasVillage = true;
      const by0 = Math.max(SEA_LEVEL + 1, surfaceHeights[8 * CHUNK_SIZE + 8]);
      for (let x = 3; x <= 12; x++) {
        for (let z = 3; z <= 12; z++) {
          for (let y = by0 - 3; y <= by0; y++) data[idx(x, y, z)] = BLOCK.STONE;
          for (let y = by0 + 1; y <= by0 + 5; y++) {
            const edge = x === 3 || x === 12 || z === 3 || z === 12;
            if (y === by0 + 5) data[idx(x, y, z)] = (x >= 6 && x <= 9 && z >= 6 && z <= 9) ? BLOCK.GLASS : BLOCK.COBBLESTONE;
            else if (edge) {
              if (z === 3 && x === 7 && (y === by0 + 1 || y === by0 + 2)) data[idx(x, y, z)] = BLOCK.DOOR_CLOSED;
              else data[idx(x, y, z)] = (y === by0 + 3 && (x === 3 || x === 12)) ? BLOCK.GLASS : BLOCK.STONE;
            }
            else data[idx(x, y, z)] = BLOCK.AIR;
          }
        }
      }
      data[idx(5, by0 + 4, 5)] = BLOCK.REDSTONE_LAMP_ON; data[idx(10, by0 + 4, 10)] = BLOCK.REDSTONE_LAMP_ON;
      this.addLightSeed(cx * CHUNK_SIZE + 5, by0 + 4, cz * CHUNK_SIZE + 5, BLOCK.REDSTONE_LAMP_ON);
      this.addLightSeed(cx * CHUNK_SIZE + 10, by0 + 4, cz * CHUNK_SIZE + 10, BLOCK.REDSTONE_LAMP_ON);
      data[idx(4, by0 + 2, 5)] = BLOCK.LEVER;
      data[idx(8, by0 + 1, 10)] = BLOCK.ANCIENT_RELIC;
      this.addLightSeed(cx * CHUNK_SIZE + 8, by0 + 1, cz * CHUNK_SIZE + 10, BLOCK.ANCIENT_RELIC);
      data[idx(10, by0 + 1, 5)] = BLOCK.CHEST;
      const bkKey = `${cx * CHUNK_SIZE + 10},${by0 + 1},${cz * CHUNK_SIZE + 5}`;
      if (!this.chests.has(bkKey)) {
        const bkLoot = new Array(18).fill(null);
        bkLoot[0] = { id: BLOCK.ROCKET_LAUNCHER, count: 1 };
        bkLoot[1] = { id: BLOCK.IRON_ARMOR, count: 1 };
        bkLoot[2] = { id: BLOCK.TNT, count: 8 };
        bkLoot[3] = { id: BLOCK.EMERALD, count: 8 };
        bkLoot[4] = { id: BLOCK.RIFT_KEY, count: 1 };
        this.chests.set(bkKey, bkLoot);
      }
    }

    /* MYSTERY PLACE #4: SUNKEN ABYSS SHRINE (Chunk -2, 2 — Open Underwater Lagoon & Air-Dome!) */
    if (cx === -2 && cz === 2) {
      hasVillage = true;
      const sy0 = 12;
      for (let x = 2; x <= 14; x++) {
        for (let z = 2; z <= 14; z++) {
          const d = Math.hypot(x - 8, z - 8);
          if (d <= 5.6) {
            for (let y = sy0 + 1; y <= SEA_LEVEL; y++) data[idx(x, y, z)] = BLOCK.WATER;
            for (let y = SEA_LEVEL + 1; y < WORLD_HEIGHT - 2; y++) data[idx(x, y, z)] = BLOCK.AIR;
          }
          if (d <= 4.3) {
            for (let y = sy0; y <= sy0 + 5; y++) {
              if (y === sy0) data[idx(x, y, z)] = BLOCK.OBSIDIAN;
              else if (d >= 3.2 || y === sy0 + 5) data[idx(x, y, z)] = (y === sy0 + 5 && d <= 1.5) ? BLOCK.GLOWSTONE : BLOCK.GLASS;
              else data[idx(x, y, z)] = BLOCK.AIR;
            }
          }
        }
      }
      this.addLightSeed(cx * CHUNK_SIZE + 8, sy0 + 5, cz * CHUNK_SIZE + 8, BLOCK.GLOWSTONE);
      data[idx(8, sy0 + 1, 12)] = BLOCK.AIR; data[idx(8, sy0 + 2, 12)] = BLOCK.AIR;
      data[idx(8, sy0 + 1, 8)] = BLOCK.ANCIENT_RELIC;
      this.addLightSeed(cx * CHUNK_SIZE + 8, sy0 + 1, cz * CHUNK_SIZE + 8, BLOCK.ANCIENT_RELIC);
      data[idx(6, sy0 + 1, 8)] = BLOCK.CHEST;
      const abKey = `${cx * CHUNK_SIZE + 6},${sy0 + 1},${cz * CHUNK_SIZE + 8}`;
      if (!this.chests.has(abKey)) {
        const abLoot = new Array(18).fill(null);
        abLoot[0] = { id: BLOCK.DIAMOND, count: 7 };
        abLoot[1] = { id: BLOCK.EMERALD, count: 12 };
        abLoot[2] = { id: BLOCK.GOLD_INGOT, count: 14 };
        abLoot[3] = { id: BLOCK.ABYSS_PEARL, count: 1 };
        this.chests.set(abKey, abLoot);
      }
    }

    /* ACT II PUZZLE DUNGEON #6: SUB-ZERO ICE CITADEL (Chunk -2, -2 at X -24, Z -24) */
    if (cx === -2 && cz === -2) {
      hasVillage = true;
      const iy0 = Math.max(SEA_LEVEL + 2, surfaceHeights[8 * CHUNK_SIZE + 8]);
      for (let x = 2; x <= 14; x++) {
        for (let z = 2; z <= 14; z++) {
          for (let y = iy0 - 3; y <= iy0; y++) data[idx(x, y, z)] = (x === 2 || x === 14 || z === 2 || z === 14) ? BLOCK.OBSIDIAN : BLOCK.ICE_BRICK;
          for (let y = iy0 + 1; y <= iy0 + 9; y++) data[idx(x, y, z)] = BLOCK.AIR;
        }
      }
      [[3, 3], [13, 3], [3, 13], [13, 13]].forEach(([px, pz]) => {
        for (let y = iy0 + 1; y <= iy0 + 6; y++) data[idx(px, y, pz)] = BLOCK.ICE_BRICK;
        data[idx(px, iy0 + 7, pz)] = BLOCK.GLOWSTONE;
        this.addLightSeed(cx * CHUNK_SIZE + px, iy0 + 7, cz * CHUNK_SIZE + pz, BLOCK.GLOWSTONE);
      });
      /* Code-Lock Redstone Puzzle Altar (Flip Lever at 8, iy0+1, 7 to power both Runic Lamps & unseal Cryo Core!) */
      data[idx(7, iy0 + 1, 7)] = BLOCK.REDSTONE_LAMP_OFF;
      data[idx(9, iy0 + 1, 7)] = BLOCK.REDSTONE_LAMP_OFF;
      data[idx(8, iy0 + 1, 6)] = BLOCK.OBSIDIAN;
      data[idx(8, iy0 + 2, 6)] = BLOCK.ANCIENT_RELIC;
      this.addLightSeed(cx * CHUNK_SIZE + 8, iy0 + 2, cz * CHUNK_SIZE + 6, BLOCK.ANCIENT_RELIC);
      data[idx(8, iy0 + 1, 7)] = BLOCK.LEVER;
      data[idx(8, iy0 + 1, 4)] = BLOCK.CHEST;
      const icKey = `${cx * CHUNK_SIZE + 8},${iy0 + 1},${cz * CHUNK_SIZE + 4}`;
      if (!this.chests.has(icKey)) {
        const icLoot = new Array(18).fill(null);
        icLoot[0] = { id: BLOCK.CRYO_CORE, count: 1 };
        icLoot[1] = { id: BLOCK.AEGIS_SHIELD, count: 1 };
        icLoot[2] = { id: BLOCK.SPEED_ELIXIR, count: 2 };
        icLoot[3] = { id: BLOCK.DIAMOND, count: 6 };
        this.chests.set(icKey, icLoot);
      }
    }

    /* EASTER EGG PLACE #5: THE MYSTIC WISHING WELL (Chunk 1, -2) */
    if (cx === 1 && cz === -2) {
      hasVillage = true;
      const wy0 = Math.max(SEA_LEVEL + 2, surfaceHeights[8 * CHUNK_SIZE + 8]);
      for (let x = 5; x <= 11; x++) for (let z = 5; z <= 11; z++) {
        for (let y = wy0 - 2; y <= wy0; y++) data[idx(x, y, z)] = BLOCK.COBBLESTONE;
        for (let y = wy0 + 1; y <= wy0 + 6; y++) data[idx(x, y, z)] = BLOCK.AIR;
      }
      for (let x = 6; x <= 10; x++) for (let z = 6; z <= 10; z++) {
        const rim = x === 6 || x === 10 || z === 6 || z === 10;
        if (rim) data[idx(x, wy0 + 1, z)] = BLOCK.SNOW;
        else { data[idx(x, wy0, z)] = BLOCK.GLOWSTONE; data[idx(x, wy0 + 1, z)] = BLOCK.WATER; }
      }
      this.addLightSeed(cx * CHUNK_SIZE + 8, wy0, cz * CHUNK_SIZE + 8, BLOCK.GLOWSTONE);
      [[6, 6], [10, 6], [6, 10], [10, 10]].forEach(([px, pz]) => {
        data[idx(px, wy0 + 2, pz)] = BLOCK.BIRCH_WOOD; data[idx(px, wy0 + 3, pz)] = BLOCK.BIRCH_WOOD;
      });
      for (let x = 6; x <= 10; x++) for (let z = 6; z <= 10; z++) data[idx(x, wy0 + 4, z)] = BLOCK.GOLD_ORE;
      data[idx(8, wy0 + 5, 8)] = BLOCK.GLOWSTONE;
      this.addLightSeed(cx * CHUNK_SIZE + 8, wy0 + 5, cz * CHUNK_SIZE + 8, BLOCK.GLOWSTONE);
    }

    /* Procedural Plains Village Cottage */
    const vHash = Math.abs(Math.sin(cx * 31.7 + cz * 73.1 + this.seed) * 9991.3) % 1;
    const centerBiome = biomes[8 * CHUNK_SIZE + 8];
    const centerH = surfaceHeights[8 * CHUNK_SIZE + 8];
    if (!hasVillage && ((cx === 1 && cz === 0) || (centerBiome === 'Plains' && centerH > SEA_LEVEL + 2 && vHash < 0.14 && !(cx === 0 && cz === 0)))) {
      hasVillage = true;
      const baseY = centerH;
      for (let x = 5; x <= 11; x++) {
        for (let z = 5; z <= 11; z++) {
          for (let y = baseY - 2; y <= baseY; y++) data[idx(x, y, z)] = BLOCK.COBBLESTONE;
          for (let y = baseY + 1; y <= baseY + 5; y++) data[idx(x, y, z)] = BLOCK.AIR;
          const isEdge = x === 5 || x === 11 || z === 5 || z === 11;
          const isCorner = (x === 5 || x === 11) && (z === 5 || z === 11);
          if (isEdge) {
            for (let y = baseY + 1; y <= baseY + 3; y++) {
              data[idx(x, y, z)] = isCorner ? BLOCK.WOOD : BLOCK.PLANKS;
            }
            if ((x === 8 && (z === 5 || z === 11)) || (z === 8 && (x === 5 || x === 11))) {
              data[idx(x, baseY + 2, z)] = BLOCK.GLASS;
            }
          }
          data[idx(x, baseY + 4, z)] = BLOCK.PLANKS;
        }
      }
      data[idx(8, baseY + 1, 5)] = BLOCK.DOOR_CLOSED;
      data[idx(8, baseY + 2, 5)] = BLOCK.DOOR_CLOSED;
      data[idx(6, baseY + 1, 9)] = BLOCK.BED;
      data[idx(10, baseY + 1, 9)] = BLOCK.CHEST;
      /* Village Golden Wheat Farm Plot */
      for (let fz = 6; fz <= 10; fz++) {
        data[idx(3, baseY, fz)] = BLOCK.DIRT;
        data[idx(3, baseY + 1, fz)] = BLOCK.CROP_WHEAT;
      }
      data[idx(7, baseY + 2, 10)] = BLOCK.TORCH;
      this.addLightSeed(cx * CHUNK_SIZE + 7, baseY + 2, cz * CHUNK_SIZE + 10, BLOCK.TORCH);
      const cKey = `${cx * CHUNK_SIZE + 10},${baseY + 1},${cz * CHUNK_SIZE + 9}`;
      if (!this.chests.has(cKey)) {
        const loot = new Array(18).fill(null);
        loot[0] = { id: BLOCK.IRON_INGOT, count: 4 };
        loot[1] = { id: BLOCK.STEAK, count: 5 };
        loot[2] = { id: BLOCK.ARROW, count: 16 };
        loot[3] = { id: BLOCK.APPLE, count: 6 };
        loot[4] = { id: BLOCK.DIAMOND, count: 1 };
        this.chests.set(cKey, loot);
      }
    }

    /* Desert Pyramid Temple (Desert chunks with vault chest) */
    if (!hasVillage && centerBiome === 'Desert' && centerH > SEA_LEVEL + 1 && vHash > 0.72 && !(cx === 0 && cz === 0)) {
      hasVillage = true;
      const py0 = Math.min(WORLD_HEIGHT - 10, centerH);
      for (let dy = 0; dy <= 5; dy++) {
        const rad = 5 - dy;
        for (let dx = -rad; dx <= rad; dx++) {
          for (let dz = -rad; dz <= rad; dz++) {
            const x = 8 + dx, z = 8 + dz;
            const hollow = dy >= 1 && dy <= 3 && Math.abs(dx) < rad && Math.abs(dz) < rad;
            if (hollow) {
              data[idx(x, py0 + dy, z)] = BLOCK.AIR;
            } else {
              data[idx(x, py0 + dy, z)] = (dy === 5) ? BLOCK.GLOWSTONE : ((Math.abs(dx) === rad && Math.abs(dz) === rad) ? BLOCK.GOLD_ORE : BLOCK.SAND);
            }
          }
        }
      }
      this.addLightSeed(cx * CHUNK_SIZE + 8, py0 + 5, cz * CHUNK_SIZE + 8, BLOCK.GLOWSTONE);
      data[idx(8, py0 + 1, 13)] = BLOCK.AIR; data[idx(8, py0 + 2, 13)] = BLOCK.AIR;
      data[idx(8, py0 + 1, 12)] = BLOCK.AIR; data[idx(8, py0 + 2, 12)] = BLOCK.AIR;
      data[idx(8, py0 + 1, 8)] = BLOCK.CHEST;
      data[idx(6, py0 + 2, 8)] = BLOCK.TORCH; data[idx(10, py0 + 2, 8)] = BLOCK.TORCH;
      this.addLightSeed(cx * CHUNK_SIZE + 6, py0 + 2, cz * CHUNK_SIZE + 8, BLOCK.TORCH);
      this.addLightSeed(cx * CHUNK_SIZE + 10, py0 + 2, cz * CHUNK_SIZE + 8, BLOCK.TORCH);
      const pyrKey = `${cx * CHUNK_SIZE + 8},${py0 + 1},${cz * CHUNK_SIZE + 8}`;
      if (!this.chests.has(pyrKey)) {
        const pLoot = new Array(18).fill(null);
        pLoot[0] = { id: BLOCK.GOLD_INGOT, count: 14 };
        pLoot[1] = { id: BLOCK.DIAMOND, count: 4 };
        pLoot[2] = { id: BLOCK.EMERALD, count: 8 };
        pLoot[3] = { id: BLOCK.STEAK, count: 8 };
        pLoot[4] = { id: BLOCK.TNT, count: 4 };
        this.chests.set(pyrKey, pLoot);
      }
      /* Secret Sub-Vault beneath Desert Pyramid floor */
      const svY = Math.max(5, py0 - 4);
      for (let x = 6; x <= 10; x++) for (let z = 6; z <= 10; z++) {
        for (let y = svY; y <= py0 - 1; y++) {
          const w = x === 6 || x === 10 || z === 6 || z === 10 || y === svY;
          data[idx(x, y, z)] = w ? BLOCK.OBSIDIAN : BLOCK.AIR;
        }
      }
      data[idx(8, svY + 1, 8)] = BLOCK.DIAMOND_ORE;
      data[idx(7, svY + 1, 8)] = BLOCK.GLOWSTONE;
      this.addLightSeed(cx * CHUNK_SIZE + 7, svY + 1, cz * CHUNK_SIZE + 8, BLOCK.GLOWSTONE);
      data[idx(9, svY + 1, 8)] = BLOCK.TNT;
    }

    /* HIDDEN UNDERGROUND CRYSTAL GROTTOES (Deep Cavern Surprise!) */
    const grottoHash = Math.abs(Math.sin(cx * 73.1 + cz * 19.7 + this.seed) * 5189.3) % 1;
    if (grottoHash < 0.16 && !(cx === 0 && cz === -1)) {
      const gy0 = 7;
      for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) for (let dy = 0; dy <= 4; dy++) {
        if (dx * dx + dy * dy + dz * dz <= 11) data[idx(8 + dx, gy0 + dy, 8 + dz)] = BLOCK.AIR;
      }
      data[idx(8, gy0, 8)] = BLOCK.GLOWSTONE;
      this.addLightSeed(cx * CHUNK_SIZE + 8, gy0, cz * CHUNK_SIZE + 8, BLOCK.GLOWSTONE);
      data[idx(7, gy0 + 1, 8)] = BLOCK.DIAMOND_ORE;
      data[idx(9, gy0 + 1, 8)] = BLOCK.EMERALD_ORE;
      data[idx(8, gy0 + 1, 9)] = BLOCK.CHEST;
      const grKey = `${cx * CHUNK_SIZE + 8},${gy0 + 1},${cz * CHUNK_SIZE + 9}`;
      if (!this.chests.has(grKey)) {
        const grLoot = new Array(18).fill(null);
        grLoot[0] = { id: BLOCK.DIAMOND, count: 5 };
        grLoot[1] = { id: BLOCK.EMERALD, count: 6 };
        grLoot[2] = { id: BLOCK.GLOWSTONE, count: 8 };
        this.chests.set(grKey, grLoot);
      }
    }

    /* Ocean Shipwreck (Deep ocean floor treasure) */
    if (!hasVillage && centerH <= SEA_LEVEL - 3 && vHash < 0.25 && !(cx === 0 && cz === 0)) {
      hasVillage = true;
      const sy = Math.max(4, centerH + 1);
      for (let x = 5; x <= 11; x++) {
        for (let z = 6; z <= 10; z++) {
          const rim = x === 5 || x === 11 || z === 6 || z === 10;
          data[idx(x, sy, z)] = BLOCK.PLANKS;
          if (rim) data[idx(x, sy + 1, z)] = BLOCK.WOOD;
        }
      }
      for (let y = sy + 1; y <= Math.min(SEA_LEVEL - 1, sy + 5); y++) data[idx(8, y, 8)] = BLOCK.WOOD;
      data[idx(7, sy + 1, 8)] = BLOCK.GLOWSTONE;
      this.addLightSeed(cx * CHUNK_SIZE + 7, sy + 1, cz * CHUNK_SIZE + 8, BLOCK.GLOWSTONE);
      data[idx(9, sy + 1, 8)] = BLOCK.CHEST;
      const swKey = `${cx * CHUNK_SIZE + 9},${sy + 1},${cz * CHUNK_SIZE + 8}`;
      if (!this.chests.has(swKey)) {
        const sLoot = new Array(18).fill(null);
        sLoot[0] = { id: BLOCK.EMERALD, count: 6 };
        sLoot[1] = { id: BLOCK.DIAMOND, count: 3 };
        sLoot[2] = { id: BLOCK.IRON_INGOT, count: 10 };
        sLoot[3] = { id: BLOCK.GOLD_INGOT, count: 8 };
        this.chests.set(swKey, sLoot);
      }
    }

    /* Floating Sky Island (Chunk -1,1 guaranteed + periodic aerial islands) */
    const skyHash = Math.abs(Math.sin(cx * 41.9 + cz * 83.3 + this.seed) * 12345.6) % 1;
    if ((cx === -1 && cz === 1) || (!(cx === 0 && cz === 0) && !(cx === 0 && cz === -1) && skyHash < 0.08)) {
      const iy = 49;
      for (let dx = -4; dx <= 4; dx++) {
        for (let dz = -4; dz <= 4; dz++) {
          const d = Math.hypot(dx, dz);
          if (d <= 4.2) {
            const x = 8 + dx, z = 8 + dz;
            data[idx(x, iy, z)] = BLOCK.GRASS;
            if (d <= 3.3) data[idx(x, iy - 1, z)] = BLOCK.DIRT;
            if (d <= 2.3) data[idx(x, iy - 2, z)] = BLOCK.STONE;
            if (d <= 1.2) data[idx(x, iy - 3, z)] = BLOCK.STONE;
          }
        }
      }
      data[idx(8, iy - 4, 8)] = BLOCK.GLOWSTONE;
      this.addLightSeed(cx * CHUNK_SIZE + 8, iy - 4, cz * CHUNK_SIZE + 8, BLOCK.GLOWSTONE);
      for (let ty = 1; ty <= 4; ty++) data[idx(6, iy + ty, 6)] = BLOCK.BIRCH_WOOD;
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        data[idx(6 + dx, iy + 4, 6 + dz)] = BLOCK.LEAVES;
        data[idx(6 + dx, iy + 5, 6 + dz)] = BLOCK.LEAVES;
      }
      data[idx(10, iy + 1, 8)] = BLOCK.CHEST;
      data[idx(8, iy + 1, 10)] = BLOCK.ANCIENT_RELIC;
      this.addLightSeed(cx * CHUNK_SIZE + 8, iy + 1, cz * CHUNK_SIZE + 10, BLOCK.ANCIENT_RELIC);
      data[idx(9, iy + 1, 10)] = BLOCK.FLOWER_GOLD;
      data[idx(11, iy, 8)] = BLOCK.WATER;
      const skyKey = `${cx * CHUNK_SIZE + 10},${iy + 1},${cz * CHUNK_SIZE + 8}`;
      if (!this.chests.has(skyKey)) {
        const skyLoot = new Array(18).fill(null);
        skyLoot[0] = { id: BLOCK.GLIDER_WINGS, count: 1 };
        skyLoot[1] = { id: BLOCK.EMERALD, count: 8 };
        skyLoot[2] = { id: BLOCK.DIAMOND, count: 5 };
        skyLoot[3] = { id: BLOCK.JETPACK, count: 1 };
        this.chests.set(skyKey, skyLoot);
      }
    }

    /* Trees, Cacti & Wildflowers */
    if (!hasVillage) {
      for (let lx = 2; lx < CHUNK_SIZE - 2; lx++) {
        for (let lz = 2; lz < CHUNK_SIZE - 2; lz++) {
          const wx = cx * CHUNK_SIZE + lx, wz = cz * CHUNK_SIZE + lz;
          if (wx >= -1 && wx <= 17 && wz >= -16 && wz <= 12) continue;
          if (Math.hypot(wx - 8, wz - 8) < 6) continue;
          const h = surfaceHeights[lz * CHUNK_SIZE + lx];
          const biome = biomes[lz * CHUNK_SIZE + lx];
          if (h <= SEA_LEVEL + 1 || h > WORLD_HEIGHT - 10) continue;

          const r = Math.abs(Math.sin(wx * 91.345 + wz * 47.123 + this.seed) * 19432.1) % 1;
          if (biome === 'Cherry Grove' && r < 0.042) {
            const trunkH = 4 + (Math.floor(r * 100) % 2);
            for (let ty = 1; ty <= trunkH; ty++) data[idx(lx, h + ty, lz)] = BLOCK.BIRCH_WOOD;
            for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = trunkH - 1; dy <= trunkH + 2; dy++) {
              if (Math.abs(dx) + Math.abs(dz) + (dy === trunkH + 2 ? 2 : 0) <= 3 && !(dx === 0 && dz === 0 && dy <= trunkH)) {
                const nlx = lx + dx, nlz = lz + dz, ny = h + dy;
                if (nlx >= 0 && nlx < CHUNK_SIZE && nlz >= 0 && nlz < CHUNK_SIZE && ny < WORLD_HEIGHT && data[idx(nlx, ny, nlz)] === BLOCK.AIR) {
                  data[idx(nlx, ny, nlz)] = BLOCK.CHERRY_LEAVES;
                }
              }
            }
          } else if ((biome === 'Forest' && r < 0.045) || (biome === 'Plains' && r < 0.009)) {
            const isBirch = (Math.floor(r * 10000) % 3 === 0);
            const trunkH = 4 + Math.floor(r * 100) % 3;
            for (let ty = 1; ty <= trunkH; ty++) data[idx(lx, h + ty, lz)] = isBirch ? BLOCK.BIRCH_WOOD : BLOCK.WOOD;
            for (let dx = -2; dx <= 2; dx++) {
              for (let dz = -2; dz <= 2; dz++) {
                for (let dy = trunkH - 1; dy <= trunkH + 2; dy++) {
                  const dist = Math.abs(dx) + Math.abs(dz) + (dy === trunkH + 2 ? 2 : 0);
                  if (dist <= 3 && !(dx === 0 && dz === 0 && dy <= trunkH)) {
                    const nlx = lx + dx, nlz = lz + dz, ny = h + dy;
                    if (nlx >= 0 && nlx < CHUNK_SIZE && nlz >= 0 && nlz < CHUNK_SIZE && ny < WORLD_HEIGHT) {
                      if (data[idx(nlx, ny, nlz)] === BLOCK.AIR) data[idx(nlx, ny, nlz)] = BLOCK.LEAVES;
                    }
                  }
                }
              }
            }
          } else if (biome === 'Snowy Peaks' && r < 0.024 && h < 42) {
            const trunkH = 5 + (Math.floor(r * 1000) % 3);
            for (let ty = 1; ty <= trunkH; ty++) data[idx(lx, h + ty, lz)] = BLOCK.WOOD;
            for (let dy = 2; dy <= trunkH + 2; dy++) {
              const rad = dy > trunkH ? 0 : (dy > trunkH - 2 ? 1 : 2);
              for (let dx = -rad; dx <= rad; dx++) {
                for (let dz = -rad; dz <= rad; dz++) {
                  if (Math.abs(dx) + Math.abs(dz) <= rad + 1 && !(dx === 0 && dz === 0 && dy <= trunkH)) {
                    const nlx = lx + dx, nlz = lz + dz, ny = h + dy;
                    if (nlx >= 0 && nlx < CHUNK_SIZE && nlz >= 0 && nlz < CHUNK_SIZE && ny < WORLD_HEIGHT) {
                      if (data[idx(nlx, ny, nlz)] === BLOCK.AIR) data[idx(nlx, ny, nlz)] = BLOCK.PINE_LEAVES;
                    }
                  }
                }
              }
            }
          } else if (biome === 'Desert' && r < 0.014) {
            const ch = 2 + (Math.floor(r * 1000) % 3);
            for (let cy = 1; cy <= ch; cy++) data[idx(lx, h + cy, lz)] = BLOCK.CACTUS;
          } else if ((biome === 'Plains' || biome === 'Forest' || biome === 'Cherry Grove') && data[idx(lx, h, lz)] === BLOCK.GRASS) {
            if (r > 0.85 && r <= 0.88 && biome === 'Plains') data[idx(lx, h + 1, lz)] = BLOCK.CROP_WHEAT;
            else if (r > 0.88 && r <= 0.94) data[idx(lx, h + 1, lz)] = BLOCK.TALL_GRASS;
            else if (r > 0.94 && r <= 0.97) data[idx(lx, h + 1, lz)] = BLOCK.FLOWER_RED;
            else if (r > 0.97) data[idx(lx, h + 1, lz)] = BLOCK.FLOWER_GOLD;
          }
        }
      }
    }

    for (const [mKey, mVal] of this.modified.entries()) {
      const [mx, my, mz] = mKey.split(',').map(Number);
      if (Math.floor(mx / CHUNK_SIZE) === cx && Math.floor(mz / CHUNK_SIZE) === cz) {
        const mlx = ((mx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
        const mlz = ((mz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
        if (my >= 0 && my < WORLD_HEIGHT) {
          data[idx(mlx, my, mlz)] = mVal;
          this.addLightSeed(mx, my, mz, mVal);
        }
      }
    }

    this.chunks.set(key, data);
    this.dirtyChunks.add(key);
    return data;
  }

  getBlock(wx, wy, wz) {
    wx = Math.floor(wx); wy = Math.floor(wy); wz = Math.floor(wz);
    if (isNaN(wx) || isNaN(wy) || isNaN(wz) || wy < 0 || wy >= WORLD_HEIGHT) return BLOCK.AIR;
    const cx = Math.floor(wx / CHUNK_SIZE), cz = Math.floor(wz / CHUNK_SIZE);
    const data = this.chunks.get(this.chunkKey(cx, cz));
    if (!data) return BLOCK.AIR;
    const lx = ((wx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((wz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    return data[(wy * CHUNK_SIZE + lz) * CHUNK_SIZE + lx];
  }

  setBlock(wx, wy, wz, blockId, recordMod = true) {
    wx = Math.floor(wx); wy = Math.floor(wy); wz = Math.floor(wz);
    if (isNaN(wx) || isNaN(wy) || isNaN(wz) || wy < 1 || wy >= WORLD_HEIGHT) return;
    const cx = Math.floor(wx / CHUNK_SIZE), cz = Math.floor(wz / CHUNK_SIZE);
    const key = this.chunkKey(cx, cz);
    let data = this.chunks.get(key);
    if (!data) data = this.generateChunk(cx, cz);
    const lx = ((wx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((wz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const prevBlock = data[(wy * CHUNK_SIZE + lz) * CHUNK_SIZE + lx];
    data[(wy * CHUNK_SIZE + lz) * CHUNK_SIZE + lx] = blockId;
    if (prevBlock !== blockId) this.modVersion++;
    const bKey = `${wx},${wy},${wz}`;
    if (recordMod) {
      this.modified.set(bKey, blockId);
      this.modifiedChunks.add(key);
      if (typeof window !== 'undefined' && window.onLocalBlockChanged) {
        window.onLocalBlockChanged(wx, wy, wz, blockId, this.dimension);
      }
    }
    const prevLight = this.lightBlocks.has(bKey);
    this.addLightSeed(wx, wy, wz, blockId);
    const hasLightNow = this.lightBlocks.has(bKey);

    if (blockId === BLOCK.AIR && wy <= SEA_LEVEL && this.dimension === 'overworld' && this.waterFlowQueue.length < 256) {
      const dirs = [[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,1,0]];
      for (let i = 0; i < dirs.length; i++) {
        if (this.getBlock(wx + dirs[i][0], wy + dirs[i][1], wz + dirs[i][2]) === BLOCK.WATER) {
          if (!this.waterFlowQueued.has(bKey)) {
            this.waterFlowQueued.add(bKey);
            this.waterFlowQueue.push([wx, wy, wz]);
          }
          break;
        }
      }
    }

    const markDirty = (k) => {
      this.dirtyChunks.add(k);
      this.playerEditedDirty.add(k);
      this.chunkVersion.set(k, (this.chunkVersion.get(k) || 0) + 1);
    };
    const litChanged = prevLight || hasLightNow;
    const negX = lx === 0 || (litChanged && lx <= 8);
    const posX = lx === CHUNK_SIZE - 1 || (litChanged && lx >= 7);
    const negZ = lz === 0 || (litChanged && lz <= 8);
    const posZ = lz === CHUNK_SIZE - 1 || (litChanged && lz >= 7);
    markDirty(key);
    if (negX) markDirty(this.chunkKey(cx - 1, cz));
    if (posX) markDirty(this.chunkKey(cx + 1, cz));
    if (negZ) markDirty(this.chunkKey(cx, cz - 1));
    if (posZ) markDirty(this.chunkKey(cx, cz + 1));
    if (lx === 0 && lz === 0) markDirty(this.chunkKey(cx - 1, cz - 1));
    if (lx === CHUNK_SIZE - 1 && lz === 0) markDirty(this.chunkKey(cx + 1, cz - 1));
    if (lx === 0 && lz === CHUNK_SIZE - 1) markDirty(this.chunkKey(cx - 1, cz + 1));
    if (lx === CHUNK_SIZE - 1 && lz === CHUNK_SIZE - 1) markDirty(this.chunkKey(cx + 1, cz + 1));
  }

  stepWaterFlow() {
    if (this.waterFlowQueue.length === 0) return;
    const batch = this.waterFlowQueue.splice(0, 4);
    for (let i = 0; i < batch.length; i++) {
      const [wx, wy, wz] = batch[i];
      this.waterFlowQueued.delete(`${wx},${wy},${wz}`);
      if (this.getBlock(wx, wy, wz) !== BLOCK.AIR || wy > SEA_LEVEL) continue;
      this.setBlock(wx, wy, wz, BLOCK.WATER, false);
      if (this.waterFlowQueue.length >= 256) continue;
      const dirs = [[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,-1,0]];
      for (let d = 0; d < dirs.length; d++) {
        const nx = wx + dirs[d][0], ny = wy + dirs[d][1], nz = wz + dirs[d][2];
        const nk = `${nx},${ny},${nz}`;
        if (ny >= 1 && ny <= SEA_LEVEL && !this.waterFlowQueued.has(nk) && this.getBlock(nx, ny, nz) === BLOCK.AIR) {
          this.waterFlowQueued.add(nk);
          this.waterFlowQueue.push([nx, ny, nz]);
          if (this.waterFlowQueue.length >= 256) break;
        }
      }
    }
  }

  isSolid(wx, wy, wz) {
    const b = this.getBlock(wx, wy, wz);
    return b !== BLOCK.AIR && ITEM_DEF[b] && ITEM_DEF[b].solid;
  }

  isOccluding(wx, wy, wz) {
    const b = this.getBlock(wx, wy, wz);
    return b !== BLOCK.AIR && ITEM_DEF[b] && !ITEM_DEF[b].transparent;
  }

  getSurfaceY(wx, wz) {
    const top = this.dimension === 'nether' ? 40 : WORLD_HEIGHT - 1;
    for (let y = top; y >= 1; y--) {
      const b = this.getBlock(wx, y, wz);
      if (
        b !== BLOCK.AIR && b !== BLOCK.WATER && b !== BLOCK.LAVA &&
        b !== BLOCK.LEAVES && b !== BLOCK.PINE_LEAVES && b !== BLOCK.CHERRY_LEAVES &&
        !(ITEM_DEF[b] && ITEM_DEF[b].cross)
      ) {
        return y + 1;
      }
    }
    return SEA_LEVEL + 2;
  }

  pruneUnmodifiedChunk(key) {
    if (this.modifiedChunks.has(key) || this.chunkMeshes.has(key) || this.pendingWorkerKeys.has(key)) return false;
    if (!this.chunks.has(key)) return false;
    const [cx, cz] = key.split(',').map(Number);
    const minX = cx * CHUNK_SIZE, maxX = minX + CHUNK_SIZE;
    const minZ = cz * CHUNK_SIZE, maxZ = minZ + CHUNK_SIZE;
    this.chunks.delete(key);
    this.dirtyChunks.delete(key);
    this.chunkVersion.delete(key);
    for (const [bKey, lb] of this.lightBlocks.entries()) {
      if (lb.x >= minX && lb.x < maxX && lb.z >= minZ && lb.z < maxZ) {
        this.lightBlocks.delete(bKey);
      }
    }
    for (const tKey of Array.from(this.turrets)) {
      const [tx, , tz] = tKey.split(',').map(Number);
      if (tx >= minX && tx < maxX && tz >= minZ && tz < maxZ) {
        this.turrets.delete(tKey);
      }
    }
    return true;
  }

  buildPaddedPayload(cx, cz) {
    const center = this.chunks.get(this.chunkKey(cx, cz));
    if (!center) return null;
    const PS = CHUNK_SIZE + 2;
    const padded = new Uint8Array(PS * WORLD_HEIGHT * PS);
    const xm = this.chunks.get(this.chunkKey(cx - 1, cz));
    const xp = this.chunks.get(this.chunkKey(cx + 1, cz));
    const zm = this.chunks.get(this.chunkKey(cx, cz - 1));
    const zp = this.chunks.get(this.chunkKey(cx, cz + 1));
    const xzm = this.chunks.get(this.chunkKey(cx - 1, cz - 1));
    const xpm = this.chunks.get(this.chunkKey(cx + 1, cz - 1));
    const xzp = this.chunks.get(this.chunkKey(cx - 1, cz + 1));
    const xpp = this.chunks.get(this.chunkKey(cx + 1, cz + 1));

    for (let y = 0; y < WORLD_HEIGHT; y++) {
      const yOffC = y * CHUNK_SIZE * CHUNK_SIZE;
      const yOffP = y * PS * PS;
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        const srcRow = yOffC + lz * CHUNK_SIZE;
        const dstRow = yOffP + (lz + 1) * PS + 1;
        padded.set(center.subarray(srcRow, srcRow + CHUNK_SIZE), dstRow);
        if (xm) padded[dstRow - 1] = xm[srcRow + CHUNK_SIZE - 1];
        if (xp) padded[dstRow + CHUNK_SIZE] = xp[srcRow];
      }
      if (zm) {
        const zSrc = yOffC + (CHUNK_SIZE - 1) * CHUNK_SIZE;
        padded.set(zm.subarray(zSrc, zSrc + CHUNK_SIZE), yOffP + 1);
      }
      if (zp) {
        padded.set(zp.subarray(yOffC, yOffC + CHUNK_SIZE), yOffP + (CHUNK_SIZE + 1) * PS + 1);
      }
      if (xzm) padded[yOffP] = xzm[yOffC + CHUNK_SIZE * CHUNK_SIZE - 1];
      if (xpm) padded[yOffP + CHUNK_SIZE + 1] = xpm[yOffC + (CHUNK_SIZE - 1) * CHUNK_SIZE];
      if (xzp) padded[yOffP + (CHUNK_SIZE + 1) * PS] = xzp[yOffC + CHUNK_SIZE - 1];
      if (xpp) padded[yOffP + (CHUNK_SIZE + 1) * PS + CHUNK_SIZE + 1] = xpp[yOffC];
    }

    const minX = cx * CHUNK_SIZE - 10, maxX = (cx + 1) * CHUNK_SIZE + 10;
    const minZ = cz * CHUNK_SIZE - 10, maxZ = (cz + 1) * CHUNK_SIZE + 10;
    const near = [];
    for (const l of this.lightBlocks.values()) {
      if (l.x >= minX && l.x <= maxX && l.z >= minZ && l.z <= maxZ) {
        near.push(l.x, l.y, l.z, l.r, l.g, l.b, l.rad);
      }
    }
    return { padded, lightSeeds: new Float32Array(near) };
  }

  buildChunkGeometry(cx, cz) {
    const payload = this.buildPaddedPayload(cx, cz);
    if (!payload) return null;
    return meshPaddedChunk(cx, cz, payload.padded, payload.lightSeeds, MESH_LUTS, MESH_CFG);
  }
}
