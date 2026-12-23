'use strict';

/* =========================================================================
   4. PROCEDURAL 4K TEXTURE ATLAS (128x128 PER TILE) + BUMP + WATER
   ========================================================================= */
const TILE_RES = 128;
const ATLAS_COLS = 8;
const ATLAS_ROWS = 8;

const T = {
  GRASS_TOP: 0, GRASS_SIDE: 1, DIRT: 2, STONE: 3, COBBLESTONE: 4,
  WOOD_SIDE: 5, WOOD_TOP: 6, PLANKS: 7, LEAVES: 8, SAND: 9,
  WATER: 10, GLASS: 11, BRICK: 12, COAL_ORE: 13, IRON_ORE: 14,
  GOLD_ORE: 15, DIAMOND_ORE: 16, BEDROCK: 17, CRAFT_TOP: 18, CRAFT_SIDE: 19,
  FURNACE_FRONT: 20, FURNACE_SIDE: 21, TNT_SIDE: 22, TNT_TOP: 23, SNOW: 24,
  GLOWSTONE: 25, CACTUS_SIDE: 26, CACTUS_TOP: 27, TORCH: 28, OBSIDIAN: 29,
  BIRCH_SIDE: 30, PINE_LEAVES: 31, LAVA: 32, BED_TOP: 33, BED_SIDE: 34,
  FLOWER_RED: 35, FLOWER_GOLD: 36, TALL_GRASS: 37,
  CHEST_FRONT: 38, CHEST_SIDE: 39, DOOR: 40, NETHERRACK: 41, PORTAL: 42, EMERALD_ORE: 43,
  SLIME: 44, LAMP_OFF: 45, LAMP_ON: 46, PISTON_SIDE: 47, PISTON_TOP: 48, LEVER: 49,
  SANCTUM_PORTAL: 50, ANCIENT_RELIC: 51,
  CHERRY_LEAVES: 52, CROP_WHEAT: 53, SENTINEL_SIDE: 54, SENTINEL_TOP: 55, ICE_BRICK: 56
};

function getBlockFaceTile(blockId, face) {
  switch (blockId) {
    case BLOCK.GRASS: return face === 0 ? T.GRASS_TOP : (face === 1 ? T.DIRT : T.GRASS_SIDE);
    case BLOCK.DIRT: return T.DIRT;
    case BLOCK.STONE: return T.STONE;
    case BLOCK.COBBLESTONE: return T.COBBLESTONE;
    case BLOCK.WOOD: return (face === 0 || face === 1) ? T.WOOD_TOP : T.WOOD_SIDE;
    case BLOCK.BIRCH_WOOD: return (face === 0 || face === 1) ? T.WOOD_TOP : T.BIRCH_SIDE;
    case BLOCK.PLANKS: return T.PLANKS;
    case BLOCK.LEAVES: return T.LEAVES;
    case BLOCK.PINE_LEAVES: return T.PINE_LEAVES;
    case BLOCK.SAND: return T.SAND;
    case BLOCK.WATER: return T.WATER;
    case BLOCK.LAVA: return T.LAVA;
    case BLOCK.GLASS: return T.GLASS;
    case BLOCK.BRICK: return T.BRICK;
    case BLOCK.COAL_ORE: return T.COAL_ORE;
    case BLOCK.IRON_ORE: return T.IRON_ORE;
    case BLOCK.GOLD_ORE: return T.GOLD_ORE;
    case BLOCK.DIAMOND_ORE: return T.DIAMOND_ORE;
    case BLOCK.BEDROCK: return T.BEDROCK;
    case BLOCK.CRAFTING_TABLE: return face === 0 ? T.CRAFT_TOP : (face === 1 ? T.PLANKS : T.CRAFT_SIDE);
    case BLOCK.FURNACE: return face === 2 ? T.FURNACE_FRONT : T.FURNACE_SIDE;
    case BLOCK.TNT: return (face === 0 || face === 1) ? T.TNT_TOP : T.TNT_SIDE;
    case BLOCK.SNOW: return T.SNOW;
    case BLOCK.GLOWSTONE: return T.GLOWSTONE;
    case BLOCK.CACTUS: return (face === 0 || face === 1) ? T.CACTUS_TOP : T.CACTUS_SIDE;
    case BLOCK.TORCH: return T.TORCH;
    case BLOCK.OBSIDIAN: return T.OBSIDIAN;
    case BLOCK.BED: return face === 0 ? T.BED_TOP : (face === 1 ? T.PLANKS : T.BED_SIDE);
    case BLOCK.FLOWER_RED: return T.FLOWER_RED;
    case BLOCK.FLOWER_GOLD: return T.FLOWER_GOLD;
    case BLOCK.TALL_GRASS: return T.TALL_GRASS;
    case BLOCK.CHEST: return face === 2 ? T.CHEST_FRONT : T.CHEST_SIDE;
    case BLOCK.DOOR_CLOSED:
    case BLOCK.DOOR_OPEN: return T.DOOR;
    case BLOCK.NETHERRACK: return T.NETHERRACK;
    case BLOCK.NETHER_PORTAL: return T.PORTAL;
    case BLOCK.EMERALD_ORE: return T.EMERALD_ORE;
    case BLOCK.SLIME_BLOCK: return T.SLIME;
    case BLOCK.REDSTONE_LAMP_OFF: return T.LAMP_OFF;
    case BLOCK.REDSTONE_LAMP_ON: return T.LAMP_ON;
    case BLOCK.PISTON_BASE: return face === 0 ? T.PISTON_TOP : T.PISTON_SIDE;
    case BLOCK.PISTON_HEAD: return T.PISTON_TOP;
    case BLOCK.LEVER: return T.LEVER;
    case BLOCK.SANCTUM_PORTAL: return T.SANCTUM_PORTAL;
    case BLOCK.ANCIENT_RELIC: return T.ANCIENT_RELIC;
    case BLOCK.CHERRY_LEAVES: return T.CHERRY_LEAVES;
    case BLOCK.CROP_WHEAT: return T.CROP_WHEAT;
    case BLOCK.SENTINEL_TURRET: return face === 0 ? T.SENTINEL_TOP : T.SENTINEL_SIDE;
    case BLOCK.ICE_BRICK: return T.ICE_BRICK;
    default: return T.STONE;
  }
}

function buildProceduralAtlas() {
  const size = TILE_RES * ATLAS_COLS;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size; colCanvas.height = size;
  const ctx = colCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size; bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d');
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  let rs = 918273;
  const rand = () => { rs = (Math.imul(1664525, rs) + 1013904223) >>> 0; return rs / 4294967296; };

  const drawTile = (idx, fn) => {
    const tx = (idx % ATLAS_COLS) * TILE_RES;
    const ty = Math.floor(idx / ATLAS_COLS) * TILE_RES;
    ctx.save(); ctx.translate(tx, ty);
    bctx.save(); bctx.translate(tx, ty);
    fn(ctx, bctx, TILE_RES);
    ctx.restore(); bctx.restore();
  };

  const speckle = (c, bc, res, baseColors, count, minS, maxS, bumpAmp = 28) => {
    for (let i = 0; i < count; i++) {
      const x = Math.floor(rand() * res), y = Math.floor(rand() * res);
      const w = Math.floor(minS + rand() * (maxS - minS));
      const h = Math.floor(minS + rand() * (maxS - minS));
      c.fillStyle = baseColors[Math.floor(rand() * baseColors.length)];
      c.fillRect(x, y, w, h);
      const bv = Math.floor(128 + (rand() - 0.5) * bumpAmp * 2);
      bc.fillStyle = `rgb(${bv},${bv},${bv})`;
      bc.fillRect(x, y, w, h);
    }
  };

  drawTile(T.GRASS_TOP, (c, bc, r) => {
    c.fillStyle = '#5ab846'; c.fillRect(0, 0, r, r);
    speckle(c, bc, r, ['#4ea63c', '#69c852', '#7ad85e', '#449235', '#8ae46b'], 900, 2, 7, 36);
    for (let i = 0; i < 120; i++) {
      c.fillStyle = rand() > 0.5 ? '#96ec72' : '#3a842d';
      c.fillRect(rand()*r, rand()*r, 2, 6);
    }
  });
  drawTile(T.DIRT, (c, bc, r) => {
    c.fillStyle = '#8b5e3c'; c.fillRect(0, 0, r, r);
    speckle(c, bc, r, ['#7a4f30', '#9c6c47', '#6d4427', '#a67a54', '#5c3920'], 850, 2, 8, 42);
  });
  drawTile(T.GRASS_SIDE, (c, bc, r) => {
    c.fillStyle = '#8b5e3c'; c.fillRect(0, 0, r, r);
    speckle(c, bc, r, ['#7a4f30', '#9c6c47', '#6d4427', '#a67a54'], 650, 2, 7, 38);
    for (let x = 0; x < r; x += 4) {
      const drop = 20 + Math.floor(Math.sin(x * 0.25) * 8 + rand() * 14);
      c.fillStyle = '#5ab846'; c.fillRect(x, 0, 4, drop);
      c.fillStyle = '#7ad85e'; c.fillRect(x, 0, 4, Math.max(8, drop - 10));
      c.fillStyle = '#3f8c30'; c.fillRect(x, drop - 4, 4, 4);
      bc.fillStyle = '#b4b4b4'; bc.fillRect(x, 0, 4, drop);
    }
  });
  drawTile(T.STONE, (c, bc, r) => {
    c.fillStyle = '#858b94'; c.fillRect(0, 0, r, r);
    speckle(c, bc, r, ['#767c85', '#969ca6', '#696f78', '#a4aab4'], 950, 3, 12, 40);
    c.strokeStyle = 'rgba(50,55,65,0.32)'; c.lineWidth = 1.5;
    for (let i = 0; i < 16; i++) {
      c.beginPath();
      const sx = rand() * r, sy = rand() * r;
      c.moveTo(sx, sy); c.lineTo(sx + (rand()-0.5)*34, sy + (rand()-0.5)*16);
      c.stroke();
    }
  });
  drawTile(T.COBBLESTONE, (c, bc, r) => {
    c.fillStyle = '#4e545c'; c.fillRect(0, 0, r, r);
    bc.fillStyle = '#383838'; bc.fillRect(0, 0, r, r);
    [[2,2,36,28],[42,2,42,30],[88,2,38,26],[2,34,48,30],[54,36,36,28],[94,32,32,32],
     [2,68,32,28],[38,68,46,28],[88,68,38,28],[2,100,44,26],[50,100,38,26],[92,100,34,26]].forEach(([x,y,w,h]) => {
      const shade = 115 + Math.floor(rand() * 48);
      c.fillStyle = `rgb(${shade},${shade+3},${shade+8})`; c.fillRect(x, y, w, h);
      c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(x, y, w, 4); c.fillRect(x, y, 4, h);
      c.fillStyle = 'rgba(0,0,0,0.24)'; c.fillRect(x, y+h-4, w, 4); c.fillRect(x+w-4, y, 4, h);
      bc.fillStyle = '#c8c8c8'; bc.fillRect(x+2, y+2, w-4, h-4);
    });
  });
  drawTile(T.WOOD_SIDE, (c, bc, r) => {
    c.fillStyle = '#6b4c2e'; c.fillRect(0, 0, r, r);
    for (let x = 0; x < r; x += 4) {
      const v = Math.floor((rand() - 0.5) * 28);
      c.fillStyle = `rgb(${102+v},${72+v},${42+v})`; c.fillRect(x, 0, 4, r);
      const bv = 128 + v * 2; bc.fillStyle = `rgb(${bv},${bv},${bv})`; bc.fillRect(x, 0, 4, r);
    }
    speckle(c, bc, r, ['#4f361e', '#7c5a38', '#3e2915'], 320, 2, 10, 45);
  });
  drawTile(T.BIRCH_SIDE, (c, bc, r) => {
    c.fillStyle = '#edece6'; c.fillRect(0, 0, r, r);
    speckle(c, bc, r, ['#e0ded5', '#f6f5f0', '#d4d1c7'], 400, 4, 12, 20);
    for (let i = 0; i < 22; i++) {
      const x = rand() * (r - 22), y = rand() * r;
      c.fillStyle = '#2d3138'; c.fillRect(x, y, 10 + rand() * 20, 3 + rand() * 4);
    }
  });
  drawTile(T.WOOD_TOP, (c, bc, r) => {
    c.fillStyle = '#634528'; c.fillRect(0, 0, r, r);
    c.fillStyle = '#c9a26d'; c.fillRect(10, 10, r-20, r-20);
    for (let rad = 52; rad > 6; rad -= 8) {
      c.strokeStyle = rad % 16 === 0 ? '#a8814d' : '#d6b482'; c.lineWidth = 3;
      c.beginPath(); c.arc(r/2, r/2, rad, 0, Math.PI*2); c.stroke();
    }
  });
  drawTile(T.PLANKS, (c, bc, r) => {
    c.fillStyle = '#c69959'; c.fillRect(0, 0, r, r);
    for (let row = 0; row < 4; row++) {
      const y = row * 32;
      c.fillStyle = row % 2 === 0 ? '#c99c5d' : '#be9051'; c.fillRect(0, y, r, 32);
      for (let i = 0; i < 40; i++) {
        c.fillStyle = rand() > 0.5 ? 'rgba(255,240,210,0.14)' : 'rgba(90,55,20,0.14)';
        c.fillRect(rand()*r, y + rand()*28, 12 + rand()*24, 2);
      }
      c.fillStyle = '#7d5628'; c.fillRect(0, y+30, r, 2);
      bc.fillStyle = '#404040'; bc.fillRect(0, y+30, r, 2);
      const splitX = (row % 2 === 0) ? 64 : 32;
      c.fillRect(splitX, y, 2, 32); bc.fillRect(splitX, y, 2, 32);
    }
  });
  drawTile(T.LEAVES, (c, bc, r) => {
    c.fillStyle = '#33882c'; c.fillRect(0, 0, r, r);
    speckle(c, bc, r, ['#246b1f', '#42a336', '#56be45', '#1d5719', '#6ed457'], 950, 4, 12, 55);
  });
  drawTile(T.PINE_LEAVES, (c, bc, r) => {
    c.fillStyle = '#1f5c3a'; c.fillRect(0, 0, r, r);
    speckle(c, bc, r, ['#16472c', '#297249', '#328757', '#113822'], 950, 4, 11, 55);
  });
  drawTile(T.SAND, (c, bc, r) => {
    c.fillStyle = '#e7d598'; c.fillRect(0, 0, r, r);
    for (let y = 0; y < r; y += 8) { c.fillStyle = 'rgba(255,250,225,0.28)'; c.fillRect(0, y, r, 3); }
    speckle(c, bc, r, ['#dac582', '#f1e3ae', '#cbb36e', '#f8ecc0'], 700, 2, 5, 24);
  });
  drawTile(T.WATER, (c, bc, r) => {
    c.fillStyle = 'rgba(34, 152, 232, 0.72)'; c.fillRect(0, 0, r, r);
    for (let i = 0; i < 45; i++) { c.fillStyle = 'rgba(186, 234, 255, 0.34)'; c.fillRect(rand()*r, rand()*r, 18 + rand()*28, 4); }
  });
  drawTile(T.LAVA, (c, bc, r) => {
    c.fillStyle = '#c2410c'; c.fillRect(0, 0, r, r);
    speckle(c, bc, r, ['#ea580c', '#f97316', '#fde047', '#fef08a', '#9a3412'], 680, 4, 15, 26);
    for (let i = 0; i < 24; i++) {
      c.fillStyle = 'rgba(254, 240, 138, 0.42)';
      c.fillRect(rand() * r, rand() * r, 10 + rand() * 18, 4 + rand() * 6);
    }
  });
  drawTile(T.GLASS, (c, bc, r) => {
    c.clearRect(0, 0, r, r);
    c.fillStyle = 'rgba(186, 230, 253, 0.22)'; c.fillRect(0, 0, r, r);
    c.strokeStyle = 'rgba(224, 242, 254, 0.94)'; c.lineWidth = 6; c.strokeRect(3, 3, r - 6, r - 6);
    c.strokeStyle = 'rgba(125, 211, 252, 0.55)'; c.lineWidth = 2; c.strokeRect(8, 8, r - 16, r - 16);
    c.strokeStyle = 'rgba(255, 255, 255, 0.85)'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(18, 44); c.lineTo(44, 18); c.moveTo(26, 66); c.lineTo(66, 26); c.moveTo(84, 108); c.lineTo(108, 84); c.stroke();
  });
  drawTile(T.BRICK, (c, bc, r) => {
    c.fillStyle = '#d4d0c8'; c.fillRect(0, 0, r, r); bc.fillStyle = '#444'; bc.fillRect(0, 0, r, r);
    for (let row = 0; row < 4; row++) {
      const y = row * 32, off = (row % 2) * 32;
      for (let col = -1; col < 3; col++) {
        const x = col * 64 + off;
        c.fillStyle = rand() > 0.5 ? '#b14a3b' : '#9f3f32'; c.fillRect(x + 3, y + 3, 58, 26);
        c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(x + 3, y + 3, 58, 3);
        bc.fillStyle = '#c8c8c8'; bc.fillRect(x + 3, y + 3, 58, 26);
      }
    }
  });
  const drawOre = (idx, oreColors) => {
    drawTile(idx, (c, bc, r) => {
      c.fillStyle = '#858b94'; c.fillRect(0, 0, r, r);
      speckle(c, bc, r, ['#767c85', '#969ca6', '#696f78'], 650, 3, 10, 36);
      for (let i = 0; i < 16; i++) {
        const x = 10 + rand() * (r - 26), y = 10 + rand() * (r - 26), s = 8 + rand() * 10;
        c.fillStyle = oreColors[0]; c.fillRect(x, y, s, s);
        c.fillStyle = oreColors[1]; c.fillRect(x+2, y+2, s*0.55, s*0.55);
        bc.fillStyle = '#eaeaea'; bc.fillRect(x, y, s, s);
      }
    });
  };
  drawOre(T.COAL_ORE, ['#23262b', '#3b4048']);
  drawOre(T.IRON_ORE, ['#d8b89b', '#f2dac2']);
  drawOre(T.GOLD_ORE, ['#eab308', '#fef08a']);
  drawOre(T.DIAMOND_ORE, ['#06b6d4', '#a5f3fc']);
  drawOre(T.EMERALD_ORE, ['#10b981', '#a7f3d0']);

  drawTile(T.BEDROCK, (c, bc, r) => {
    c.fillStyle = '#2d3138'; c.fillRect(0, 0, r, r);
    speckle(c, bc, r, ['#17191d', '#464b54', '#363b42', '#111216'], 900, 4, 14, 60);
  });
  drawTile(T.CRAFT_TOP, (c, bc, r) => {
    c.fillStyle = '#b98242'; c.fillRect(0, 0, r, r);
    c.strokeStyle = '#6b421a'; c.lineWidth = 5; c.strokeRect(4, 4, r-8, r-8);
    c.lineWidth = 3;
    for (let i = 1; i <= 2; i++) {
      c.beginPath(); c.moveTo(i*(r/3), 8); c.lineTo(i*(r/3), r-8); c.stroke();
      c.beginPath(); c.moveTo(8, i*(r/3)); c.lineTo(r-8, i*(r/3)); c.stroke();
    }
  });
  drawTile(T.CRAFT_SIDE, (c, bc, r) => {
    c.fillStyle = '#ba8b4c'; c.fillRect(0, 0, r, r);
    c.fillStyle = '#734a1f'; c.fillRect(0, 0, r, 14);
    c.fillStyle = '#475569'; c.fillRect(26, 36, 12, 54);
    c.fillStyle = '#cbd5e1'; c.fillRect(18, 28, 28, 12);
    c.fillStyle = '#334155'; c.fillRect(78, 32, 22, 60);
  });
  drawTile(T.FURNACE_FRONT, (c, bc, r) => {
    c.fillStyle = '#7b818a'; c.fillRect(0, 0, r, r);
    speckle(c, bc, r, ['#686e77', '#8e959f'], 400, 3, 10, 35);
    c.fillStyle = '#1e2024'; c.fillRect(24, 22, r-48, 34);
    c.fillStyle = '#1a1c20'; c.fillRect(24, 72, r-48, 38);
    c.fillStyle = '#f97316'; c.fillRect(32, 92, r-64, 14);
    c.fillStyle = '#fde047'; c.fillRect(42, 96, r-84, 8);
  });
  drawTile(T.FURNACE_SIDE, (c, bc, r) => {
    c.fillStyle = '#7c828b'; c.fillRect(0, 0, r, r);
    speckle(c, bc, r, ['#6b717a', '#9197a1', '#5a5f68'], 650, 3, 10, 38);
    c.strokeStyle = '#535861'; c.lineWidth = 4; c.strokeRect(4, 4, r-8, r-8);
  });
  drawTile(T.TNT_SIDE, (c, bc, r) => {
    c.fillStyle = '#dc2626'; c.fillRect(0, 0, r, r);
    for (let x = 0; x < r; x += 16) { c.fillStyle = '#b91c1c'; c.fillRect(x, 0, 3, r); }
    c.fillStyle = '#f8fafc'; c.fillRect(0, 40, r, 48);
    c.fillStyle = '#111827'; c.font = 'bold 34px Inter, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('TNT', r/2, r/2 + 2);
  });
  drawTile(T.TNT_TOP, (c, bc, r) => {
    c.fillStyle = '#b91c1c'; c.fillRect(0, 0, r, r);
    c.fillStyle = '#ef4444'; c.fillRect(8, 8, r-16, r-16);
    c.fillStyle = '#1f2937'; c.fillRect(r/2 - 6, r/2 - 6, 12, 12);
  });
  drawTile(T.SNOW, (c, bc, r) => {
    c.fillStyle = '#eef6fc'; c.fillRect(0, 0, r, r);
    for (let y = 0; y < r; y += 16) { c.fillStyle = 'rgba(219, 234, 254, 0.35)'; c.fillRect(0, y, r, 4); }
    speckle(c, bc, r, ['#e0eef9', '#ffffff', '#dbeafe', '#f8fafc'], 680, 3, 9, 20);
  });
  drawTile(T.GLOWSTONE, (c, bc, r) => {
    c.fillStyle = '#b45309'; c.fillRect(0, 0, r, r);
    bc.fillStyle = '#505050'; bc.fillRect(0, 0, r, r);
    for (let i = 0; i < 16; i++) {
      const gx = (i % 4) * 32 + 3, gy = Math.floor(i / 4) * 32 + 3;
      c.fillStyle = rand() > 0.35 ? '#fbbf24' : '#f59e0b'; c.fillRect(gx, gy, 26, 26);
      c.fillStyle = '#fef08a'; c.fillRect(gx + 5, gy + 5, 16, 16);
      c.fillStyle = '#fffbeb'; c.fillRect(gx + 9, gy + 9, 8, 8);
      bc.fillStyle = '#dcdcdc'; bc.fillRect(gx + 2, gy + 2, 22, 22);
    }
    speckle(c, bc, r, ['#fef08a', '#d97706', '#ffffff'], 220, 2, 6, 24);
  });
  drawTile(T.CACTUS_SIDE, (c, bc, r) => {
    c.fillStyle = '#2d7d32'; c.fillRect(0, 0, r, r);
    for (let x = 0; x < r; x += 16) { c.fillStyle = '#1b5e20'; c.fillRect(x, 0, 4, r); c.fillStyle = '#4caf50'; c.fillRect(x+6, 0, 4, r); }
    speckle(c, bc, r, ['#111827', '#e5e7eb'], 60, 2, 4, 40);
  });
  drawTile(T.CACTUS_TOP, (c, bc, r) => {
    c.fillStyle = '#388e3c'; c.fillRect(0, 0, r, r);
    speckle(c, bc, r, ['#2e7d32', '#66bb6a'], 300, 3, 9, 30);
  });
  drawTile(T.TORCH, (c, bc, r) => {
    c.clearRect(0, 0, r, r);
    c.fillStyle = '#8b5a2b'; c.fillRect(r/2 - 10, 42, 20, r - 42);
    c.fillStyle = '#f97316'; c.fillRect(r/2 - 12, 16, 24, 28);
    c.fillStyle = '#fef08a'; c.fillRect(r/2 - 8, 20, 16, 18);
  });
  drawTile(T.OBSIDIAN, (c, bc, r) => {
    c.fillStyle = '#181126'; c.fillRect(0, 0, r, r);
    speckle(c, bc, r, ['#2e1f4d', '#110c1c', '#5b21b6', '#3b0764', '#090610'], 850, 3, 12, 48);
    c.strokeStyle = 'rgba(139, 92, 246, 0.25)'; c.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      c.beginPath(); const ox = rand() * r, oy = rand() * r;
      c.moveTo(ox, oy); c.lineTo(ox + 18, oy + 12); c.stroke();
    }
  });
  drawTile(T.BED_TOP, (c, bc, r) => {
    c.fillStyle = '#e11d48'; c.fillRect(0, 0, r, r);
    c.fillStyle = '#f8fafc'; c.fillRect(0, 0, r, 38);
    c.fillStyle = '#e2e8f0'; c.fillRect(10, 8, r-20, 22);
    c.fillStyle = '#be123c'; c.fillRect(0, 42, r, 8);
  });
  drawTile(T.BED_SIDE, (c, bc, r) => {
    c.fillStyle = '#92400e'; c.fillRect(0, 64, r, 64);
    c.fillStyle = '#f8fafc'; c.fillRect(0, 24, r, 40);
    c.fillStyle = '#e11d48'; c.fillRect(0, 0, r, 26);
  });
  drawTile(T.FLOWER_RED, (c, bc, r) => {
    c.clearRect(0, 0, r, r);
    c.fillStyle = '#22c55e'; c.fillRect(r/2 - 4, 52, 8, r - 52);
    c.fillStyle = '#16a34a'; c.fillRect(r/2 - 18, 80, 14, 8); c.fillRect(r/2 + 4, 72, 14, 8);
    c.fillStyle = '#ef4444'; c.beginPath(); c.arc(r/2, 42, 20, 0, Math.PI*2); c.fill();
    c.fillStyle = '#1e293b'; c.beginPath(); c.arc(r/2, 42, 7, 0, Math.PI*2); c.fill();
  });
  drawTile(T.FLOWER_GOLD, (c, bc, r) => {
    c.clearRect(0, 0, r, r);
    c.fillStyle = '#22c55e'; c.fillRect(r/2 - 4, 56, 8, r - 56);
    c.fillStyle = '#facc15'; c.beginPath(); c.arc(r/2, 46, 18, 0, Math.PI*2); c.fill();
    c.fillStyle = '#fef08a'; c.beginPath(); c.arc(r/2, 46, 9, 0, Math.PI*2); c.fill();
  });
  drawTile(T.TALL_GRASS, (c, bc, r) => {
    c.clearRect(0, 0, r, r);
    for (let i = 0; i < 14; i++) {
      const bx = 14 + i * 7.2, bh = 38 + (i * 19 % 50);
      c.fillStyle = i % 2 === 0 ? '#4ade80' : '#22c55e'; c.fillRect(bx, r - bh, 5, bh);
    }
  });
  drawTile(T.CHEST_FRONT, (c, bc, r) => {
    c.fillStyle = '#b45309'; c.fillRect(0, 0, r, r);
    c.strokeStyle = '#78350f'; c.lineWidth = 8; c.strokeRect(4, 4, r-8, r-8);
    c.fillStyle = '#451a03'; c.fillRect(4, 44, r-8, 6);
    c.fillStyle = '#fbbf24'; c.fillRect(r/2 - 10, 36, 20, 24);
    c.fillStyle = '#1e293b'; c.fillRect(r/2 - 3, 46, 6, 8);
  });
  drawTile(T.CHEST_SIDE, (c, bc, r) => {
    c.fillStyle = '#b45309'; c.fillRect(0, 0, r, r);
    c.strokeStyle = '#78350f'; c.lineWidth = 8; c.strokeRect(4, 4, r-8, r-8);
    c.fillStyle = '#451a03'; c.fillRect(4, 44, r-8, 6);
  });
  drawTile(T.DOOR, (c, bc, r) => {
    c.fillStyle = '#92400e'; c.fillRect(0, 0, r, r);
    c.strokeStyle = '#451a03'; c.lineWidth = 6; c.strokeRect(4, 4, r-8, r-8);
    c.fillStyle = 'rgba(186,230,253,0.45)'; c.fillRect(22, 18, r-44, 34);
    c.fillStyle = '#fbbf24'; c.fillRect(r-28, r/2 + 8, 10, 10);
  });
  drawTile(T.NETHERRACK, (c, bc, r) => {
    c.fillStyle = '#7f1d1d'; c.fillRect(0, 0, r, r);
    speckle(c, bc, r, ['#991b1b', '#5c1414', '#b91c1c', '#450a0a'], 900, 3, 12, 48);
  });
  drawTile(T.PORTAL, (c, bc, r) => {
    c.fillStyle = 'rgba(147, 51, 234, 0.72)'; c.fillRect(0, 0, r, r);
    for (let i = 0; i < 36; i++) {
      c.fillStyle = rand() > 0.5 ? 'rgba(216, 180, 254, 0.55)' : 'rgba(88, 28, 135, 0.65)';
      c.fillRect(rand()*r, rand()*r, 12 + rand()*24, 12 + rand()*24);
    }
  });
  drawTile(T.SLIME, (c, bc, r) => {
    c.clearRect(0, 0, r, r);
    c.fillStyle = 'rgba(74, 222, 128, 0.78)'; c.fillRect(0, 0, r, r);
    c.fillStyle = 'rgba(22, 163, 74, 0.85)'; c.fillRect(18, 18, r - 36, r - 36);
    c.fillStyle = 'rgba(187, 247, 208, 0.72)'; c.fillRect(26, 26, 28, 18); c.fillRect(72, 68, 22, 22);
    c.strokeStyle = 'rgba(240, 253, 244, 0.85)'; c.lineWidth = 4; c.strokeRect(2, 2, r-4, r-4);
  });
  drawTile(T.LAMP_OFF, (c, bc, r) => {
    c.fillStyle = '#451a03'; c.fillRect(0, 0, r, r);
    c.fillStyle = '#78350f'; c.fillRect(10, 10, r-20, r-20);
    c.strokeStyle = '#92400e'; c.lineWidth = 6;
    c.beginPath(); c.moveTo(10, 10); c.lineTo(r-10, r-10); c.moveTo(r-10, 10); c.lineTo(10, r-10); c.stroke();
    bc.fillStyle = '#b4b4b4'; bc.fillRect(10, 10, r-20, r-20);
  });
  drawTile(T.LAMP_ON, (c, bc, r) => {
    c.fillStyle = '#d97706'; c.fillRect(0, 0, r, r);
    c.fillStyle = '#fef08a'; c.fillRect(10, 10, r-20, r-20);
    c.fillStyle = '#ffffff'; c.fillRect(28, 28, r-56, r-56);
    c.strokeStyle = '#f59e0b'; c.lineWidth = 5; c.strokeRect(10, 10, r-20, r-20);
  });
  drawTile(T.PISTON_SIDE, (c, bc, r) => {
    c.fillStyle = '#6b7280'; c.fillRect(0, 0, r, r);
    speckle(c, bc, r, ['#4b5563', '#9ca3af', '#52525b'], 480, 3, 9, 32);
    c.fillStyle = '#c69959'; c.fillRect(0, 0, r, 26);
    c.fillStyle = '#92400e'; c.fillRect(0, 24, r, 5);
    c.fillStyle = '#ef4444'; c.fillRect(r/2 - 14, 48, 28, 10);
  });
  drawTile(T.PISTON_TOP, (c, bc, r) => {
    c.fillStyle = '#c69959'; c.fillRect(0, 0, r, r);
    c.strokeStyle = '#78350f'; c.lineWidth = 8; c.strokeRect(6, 6, r-12, r-12);
    c.fillStyle = '#4ade80'; c.fillRect(22, 22, r-44, 18);
    bc.fillStyle = '#d4d4d4'; bc.fillRect(12, 12, r-24, r-24);
  });
  drawTile(T.LEVER, (c, bc, r) => {
    c.clearRect(0, 0, r, r);
    c.fillStyle = '#64748b'; c.fillRect(r/2 - 22, r - 28, 44, 28);
    c.strokeStyle = '#78350f'; c.lineWidth = 10;
    c.beginPath(); c.moveTo(r/2, r - 24); c.lineTo(r/2 + 24, 34); c.stroke();
    c.fillStyle = '#ef4444'; c.beginPath(); c.arc(r/2 + 24, 34, 10, 0, Math.PI * 2); c.fill();
  });
  drawTile(T.SANCTUM_PORTAL, (c, bc, r) => {
    const grd = c.createLinearGradient(0, 0, r, r);
    grd.addColorStop(0, '#0ea5e9'); grd.addColorStop(0.5, '#6366f1'); grd.addColorStop(1, '#22d3ee');
    c.fillStyle = grd; c.fillRect(0, 0, r, r);
    for (let i = 0; i < 6; i++) {
      c.strokeStyle = i % 2 === 0 ? 'rgba(224,242,254,0.72)' : 'rgba(192,132,252,0.58)';
      c.lineWidth = 4;
      c.beginPath(); c.arc(r / 2, r / 2, 12 + i * 10, i * 0.6, i * 0.6 + Math.PI * 1.45); c.stroke();
    }
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.beginPath(); c.arc(r / 2, r / 2, 7, 0, Math.PI * 2); c.fill();
  });
  drawTile(T.ANCIENT_RELIC, (c, bc, r) => {
    c.fillStyle = '#130e24'; c.fillRect(0, 0, r, r);
    speckle(c, bc, r, ['#1e1b4b', '#090714', '#312e81'], 360, 3, 9, 26);
    c.strokeStyle = '#f59e0b'; c.lineWidth = 6; c.strokeRect(10, 10, r - 20, r - 20);
    c.strokeStyle = '#38bdf8'; c.lineWidth = 4;
    c.beginPath();
    c.moveTo(r / 2, 22); c.lineTo(r - 24, r / 2); c.lineTo(r / 2, r - 22); c.lineTo(24, r / 2); c.closePath();
    c.stroke();
    c.fillStyle = '#fde047';
    c.beginPath(); c.arc(r / 2, r / 2, 11, 0, Math.PI * 2); c.fill();
    bc.strokeStyle = '#e5e5e5'; bc.lineWidth = 6; bc.strokeRect(10, 10, r - 20, r - 20);
  });
  drawTile(T.CHERRY_LEAVES, (c, bc, r) => {
    c.fillStyle = '#db2777'; c.fillRect(0, 0, r, r);
    speckle(c, bc, r, ['#f472b6', '#fbcfe8', '#ec4899', '#be185d', '#fdf2f8'], 920, 4, 12, 48);
  });
  drawTile(T.CROP_WHEAT, (c, bc, r) => {
    c.clearRect(0, 0, r, r);
    for (let i = 0; i < 11; i++) {
      const x = 14 + i * 9.5, h = 58 + (i * 17 % 38);
      c.fillStyle = i % 2 === 0 ? '#eab308' : '#ca8a04';
      c.fillRect(x, r - h, 5, h);
      c.fillStyle = '#fef08a';
      c.fillRect(x - 1, r - h - 10, 7, 12);
    }
  });
  drawTile(T.SENTINEL_SIDE, (c, bc, r) => {
    c.fillStyle = '#0f172a'; c.fillRect(0, 0, r, r);
    c.strokeStyle = '#f59e0b'; c.lineWidth = 6; c.strokeRect(6, 6, r - 12, r - 12);
    c.fillStyle = '#0284c7'; c.fillRect(26, 26, r - 52, r - 52);
    c.fillStyle = '#38bdf8'; c.beginPath(); c.arc(r / 2, r / 2, 22, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(r / 2, r / 2, 9, 0, Math.PI * 2); c.fill();
  });
  drawTile(T.SENTINEL_TOP, (c, bc, r) => {
    c.fillStyle = '#1e293b'; c.fillRect(0, 0, r, r);
    c.strokeStyle = '#facc15'; c.lineWidth = 7; c.strokeRect(8, 8, r - 16, r - 16);
    c.fillStyle = '#22d3ee'; c.beginPath(); c.arc(r / 2, r / 2, 30, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#e0f2fe'; c.beginPath(); c.arc(r / 2, r / 2, 13, 0, Math.PI * 2); c.fill();
  });
  drawTile(T.ICE_BRICK, (c, bc, r) => {
    c.fillStyle = '#38bdf8'; c.fillRect(0, 0, r, r);
    speckle(c, bc, r, ['#7dd3fc', '#bae6fd', '#0284c7', '#e0f2fe'], 540, 4, 14, 30);
    c.strokeStyle = 'rgba(12, 74, 110, 0.45)'; c.lineWidth = 4;
    c.strokeRect(4, 4, r - 8, 58); c.strokeRect(4, 66, 58, 58); c.strokeRect(66, 66, 58, 58);
  });

  const waterCanvas = document.createElement('canvas');
  waterCanvas.width = 256; waterCanvas.height = 256;
  const wctx = waterCanvas.getContext('2d');
  const grad = wctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#0284c7'); grad.addColorStop(0.5, '#0ea5e9'); grad.addColorStop(1, '#38bdf8');
  wctx.fillStyle = grad; wctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 120; i++) {
    wctx.fillStyle = rand() > 0.35 ? 'rgba(224, 242, 254, 0.32)' : 'rgba(7, 89, 133, 0.26)';
    wctx.beginPath();
    wctx.ellipse(rand() * 256, rand() * 256, 10 + rand() * 22, 3 + rand() * 4, 0.2, 0, Math.PI * 2);
    wctx.fill();
  }

  return { colCanvas, bumpCanvas, waterCanvas };
}

function buildCrackTexture(stage) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)'; ctx.lineWidth = 3 + stage * 0.6; ctx.lineCap = 'round';
  const branches = 3 + stage * 2;
  let s = 54321;
  const r = () => { s = (Math.imul(1664525, s) + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < branches; i++) {
    let x = 64, y = 64;
    const ang = (i / branches) * Math.PI * 2 + r() * 0.4;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let seg = 0; seg < 2 + stage; seg++) {
      x += Math.cos(ang + (r() - 0.5) * 0.9) * 14;
      y += Math.sin(ang + (r() - 0.5) * 0.9) * 14;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  return tex;
}
