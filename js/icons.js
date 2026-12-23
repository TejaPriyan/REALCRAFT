'use strict';

/* =========================================================================
   5. 2D ICON RENDERER FOR HOTBAR / INVENTORY / RECIPES
   ========================================================================= */
const iconCache = {};
function getItemIconCanvas(itemId, atlasCanvas) {
  if (iconCache[itemId]) return iconCache[itemId];
  const c = document.createElement('canvas'); c.width = 48; c.height = 48;
  const ctx = c.getContext('2d');
  const def = ITEM_DEF[itemId];

  if (def && !def.isItem) {
    if (itemId === BLOCK.TORCH || def.cross) {
      const t = getBlockFaceTile(itemId, 0);
      ctx.drawImage(atlasCanvas, (t % ATLAS_COLS) * TILE_RES, Math.floor(t / ATLAS_COLS) * TILE_RES, TILE_RES, TILE_RES, 4, 4, 40, 40);
    } else {
      const topIdx = getBlockFaceTile(itemId, 0), sideIdx = getBlockFaceTile(itemId, 2);
      const drawFace = (idx, pts, shade) => {
        const sx = (idx % ATLAS_COLS) * TILE_RES, sy = Math.floor(idx / ATLAS_COLS) * TILE_RES;
        ctx.save(); ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.closePath(); ctx.clip();
        const minX = Math.min(...pts.map(p => p[0])), maxX = Math.max(...pts.map(p => p[0]));
        const minY = Math.min(...pts.map(p => p[1])), maxY = Math.max(...pts.map(p => p[1]));
        ctx.drawImage(atlasCanvas, sx, sy, TILE_RES, TILE_RES, minX, minY, maxX - minX, maxY - minY);
        if (shade > 0) { ctx.fillStyle = `rgba(0,0,0,${shade})`; ctx.fillRect(minX, minY, maxX - minX, maxY - minY); }
        ctx.restore();
      };
      drawFace(topIdx, [[24,5],[43,15],[24,25],[5,15]], 0);
      drawFace(sideIdx, [[5,15],[24,25],[24,44],[5,34]], 0.16);
      drawFace(sideIdx, [[43,15],[24,25],[24,44],[43,34]], 0.30);
    }
  } else {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const drawPick = (col) => {
      ctx.strokeStyle = '#8b5a2b'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(11, 37); ctx.lineTo(34, 14); ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(18, 9); ctx.quadraticCurveTo(33, 12, 39, 30); ctx.stroke();
    };
    const drawAxe = (col) => {
      ctx.strokeStyle = '#8b5a2b'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(11, 37); ctx.lineTo(35, 13); ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(22, 9); ctx.lineTo(39, 9); ctx.quadraticCurveTo(42, 22, 31, 27); ctx.lineTo(25, 19);
      ctx.closePath(); ctx.fill();
    };
    const drawShovel = (col) => {
      ctx.strokeStyle = '#8b5a2b'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(10, 38); ctx.lineTo(28, 20); ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(26, 22); ctx.lineTo(31, 11); ctx.lineTo(39, 9); ctx.lineTo(37, 17); ctx.lineTo(29, 25);
      ctx.closePath(); ctx.fill();
    };
    const drawSword = (col) => {
      ctx.strokeStyle = '#8b5a2b'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(10, 38); ctx.lineTo(19, 29); ctx.stroke();
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(14, 24); ctx.lineTo(24, 34); ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(19, 29); ctx.lineTo(38, 10); ctx.stroke();
    };
    const drawArmor = (col) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(10, 10); ctx.lineTo(18, 10); ctx.lineTo(24, 15); ctx.lineTo(30, 10); ctx.lineTo(38, 10);
      ctx.lineTo(42, 22); ctx.lineTo(35, 24); ctx.lineTo(35, 39); ctx.lineTo(13, 39); ctx.lineTo(13, 24); ctx.lineTo(6, 22);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2; ctx.stroke();
    };
    switch (itemId) {
      case BLOCK.STICK: ctx.strokeStyle = '#a16207'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(12, 36); ctx.lineTo(36, 12); ctx.stroke(); break;
      case BLOCK.COAL: ctx.fillStyle = '#27272a'; ctx.beginPath(); ctx.arc(24, 24, 13, 0, Math.PI*2); ctx.fill(); ctx.fillStyle = '#52525b'; ctx.beginPath(); ctx.arc(20, 20, 5, 0, Math.PI*2); ctx.fill(); break;
      case BLOCK.IRON_INGOT: ctx.fillStyle = '#e2e8f0'; ctx.fillRect(9, 17, 30, 15); ctx.fillStyle = '#ffffff'; ctx.fillRect(11, 19, 26, 4); break;
      case BLOCK.GOLD_INGOT: ctx.fillStyle = '#eab308'; ctx.fillRect(9, 17, 30, 15); ctx.fillStyle = '#fef08a'; ctx.fillRect(11, 19, 26, 4); break;
      case BLOCK.DIAMOND: ctx.fillStyle = '#22d3ee'; ctx.beginPath(); ctx.moveTo(24, 8); ctx.lineTo(38, 22); ctx.lineTo(24, 40); ctx.lineTo(10, 22); ctx.closePath(); ctx.fill(); break;
      case BLOCK.WOOL: ctx.fillStyle = '#f8fafc'; ctx.fillRect(10, 10, 28, 28); ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2; ctx.strokeRect(10, 10, 28, 28); break;
      case BLOCK.BOW:
        ctx.strokeStyle = '#92400e'; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.arc(22, 24, 14, -Math.PI*0.42, Math.PI*0.42); ctx.stroke();
        ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(25, 10); ctx.lineTo(15, 24); ctx.lineTo(25, 38); ctx.stroke(); break;
      case BLOCK.ARROW:
        ctx.strokeStyle = '#a16207'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(10, 38); ctx.lineTo(36, 12); ctx.stroke();
        ctx.fillStyle = '#cbd5e1'; ctx.beginPath(); ctx.moveTo(39, 9); ctx.lineTo(35, 19); ctx.lineTo(29, 13); ctx.closePath(); ctx.fill(); break;
      case BLOCK.WOOD_PICKAXE: drawPick('#c69959'); break;
      case BLOCK.STONE_PICKAXE: drawPick('#94a3b8'); break;
      case BLOCK.IRON_PICKAXE: drawPick('#e2e8f0'); break;
      case BLOCK.DIAMOND_PICKAXE: drawPick('#22d3ee'); break;
      case BLOCK.IRON_AXE: drawAxe('#e2e8f0'); break;
      case BLOCK.DIAMOND_AXE: drawAxe('#22d3ee'); break;
      case BLOCK.IRON_SHOVEL: drawShovel('#e2e8f0'); break;
      case BLOCK.DIAMOND_SHOVEL: drawShovel('#22d3ee'); break;
      case BLOCK.WOOD_SWORD: drawSword('#c69959'); break;
      case BLOCK.IRON_SWORD: drawSword('#e2e8f0'); break;
      case BLOCK.DIAMOND_SWORD: drawSword('#22d3ee'); break;
      case BLOCK.IRON_ARMOR: drawArmor('#e2e8f0'); break;
      case BLOCK.DIAMOND_ARMOR: drawArmor('#22d3ee'); break;
      case BLOCK.CAR_SPAWNER:
        ctx.fillStyle = '#ef4444'; ctx.fillRect(6, 22, 36, 12);
        ctx.fillStyle = '#bae6fd'; ctx.fillRect(13, 14, 22, 10);
        ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(14, 35, 5, 0, Math.PI*2); ctx.arc(34, 35, 5, 0, Math.PI*2); ctx.fill(); break;
      case BLOCK.CHOPPER_SPAWNER:
        ctx.fillStyle = '#facc15'; ctx.fillRect(8, 11, 32, 3);
        ctx.fillStyle = '#1e293b'; ctx.fillRect(13, 18, 22, 13);
        ctx.fillStyle = '#38bdf8'; ctx.fillRect(25, 20, 8, 8);
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(12, 36); ctx.lineTo(36, 36); ctx.stroke(); break;
      case BLOCK.GLIDER_WINGS:
        ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.moveTo(24, 14); ctx.lineTo(5, 28); ctx.lineTo(19, 34); ctx.lineTo(24, 24); ctx.lineTo(29, 34); ctx.lineTo(43, 28); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2; ctx.stroke(); break;
      case BLOCK.GRAPPLING_HOOK:
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(10, 38); ctx.lineTo(31, 17); ctx.stroke();
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(31, 17, 9, -Math.PI * 0.85, Math.PI * 0.35); ctx.stroke();
        ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(35, 13, 3.5, 0, Math.PI * 2); ctx.fill(); break;
      case BLOCK.EMERALD:
        ctx.fillStyle = '#10b981'; ctx.beginPath(); ctx.moveTo(24, 7); ctx.lineTo(37, 17); ctx.lineTo(37, 31); ctx.lineTo(24, 41); ctx.lineTo(11, 31); ctx.lineTo(11, 17); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#a7f3d0'; ctx.fillRect(19, 14, 10, 20); break;
      case BLOCK.SPEEDBOAT_SPAWNER:
        ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.moveTo(6, 26); ctx.lineTo(42, 26); ctx.lineTo(35, 36); ctx.lineTo(11, 36); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#0ea5e9'; ctx.fillRect(14, 18, 18, 8);
        ctx.fillStyle = '#facc15'; ctx.fillRect(8, 26, 32, 3); break;
      case BLOCK.JETPACK:
        ctx.fillStyle = '#94a3b8'; ctx.fillRect(12, 10, 10, 24); ctx.fillRect(26, 10, 10, 24);
        ctx.fillStyle = '#38bdf8'; ctx.fillRect(10, 16, 28, 6);
        ctx.fillStyle = '#f97316'; ctx.fillRect(14, 34, 6, 8); ctx.fillRect(28, 34, 6, 8); break;
      case BLOCK.ENCHANTED_TRIDENT:
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(10, 38); ctx.lineTo(32, 16); ctx.stroke();
        ctx.strokeStyle = '#a5f3fc'; ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.moveTo(24, 16); ctx.lineTo(34, 6); ctx.moveTo(32, 16); ctx.lineTo(41, 7); ctx.moveTo(32, 24); ctx.lineTo(42, 14); ctx.stroke();
        ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(31, 17, 3.5, 0, Math.PI * 2); ctx.fill(); break;
      case BLOCK.ROCKET_LAUNCHER:
        ctx.fillStyle = '#334155'; ctx.fillRect(8, 17, 30, 12);
        ctx.fillStyle = '#ef4444'; ctx.fillRect(36, 19, 6, 8);
        ctx.fillStyle = '#facc15'; ctx.fillRect(14, 29, 7, 9); break;
      case BLOCK.APPLE: ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(24, 27, 13, 0, Math.PI*2); ctx.fill(); ctx.fillStyle = '#22c55e'; ctx.fillRect(24, 10, 7, 5); break;
      case BLOCK.RAW_BEEF: ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.ellipse(24, 25, 15, 11, -0.3, 0, Math.PI*2); ctx.fill(); break;
      case BLOCK.STEAK: ctx.fillStyle = '#7c2d12'; ctx.beginPath(); ctx.ellipse(24, 25, 15, 11, -0.3, 0, Math.PI*2); ctx.fill(); break;
      case BLOCK.RIFT_KEY:
        ctx.strokeStyle = '#facc15'; ctx.lineWidth = 4.5;
        ctx.beginPath(); ctx.arc(16, 17, 7, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#22d3ee'; ctx.beginPath(); ctx.arc(16, 17, 3.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(21, 22); ctx.lineTo(38, 39); ctx.moveTo(30, 31); ctx.lineTo(36, 25); ctx.moveTo(35, 36); ctx.lineTo(41, 30); ctx.stroke();
        break;
      case BLOCK.AEGIS_SHIELD:
        ctx.fillStyle = '#1e3a8a';
        ctx.beginPath(); ctx.moveTo(24, 6); ctx.lineTo(39, 12); ctx.lineTo(37, 28); ctx.lineTo(24, 42); ctx.lineTo(11, 28); ctx.lineTo(9, 12); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#facc15'; ctx.lineWidth = 3.5; ctx.stroke();
        ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(24, 22, 6, 0, Math.PI * 2); ctx.fill();
        break;
      case BLOCK.FISHING_ROD:
        ctx.strokeStyle = '#92400e'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(10, 39); ctx.lineTo(36, 9); ctx.stroke();
        ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(36, 9); ctx.lineTo(36, 31); ctx.stroke();
        ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(36, 33, 4, 0, Math.PI * 2); ctx.fill();
        break;
      case BLOCK.SPEED_ELIXIR:
        ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(24, 29, 12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e0f2fe'; ctx.fillRect(20, 10, 8, 9);
        ctx.fillStyle = '#f59e0b'; ctx.fillRect(19, 7, 10, 4);
        break;
      case BLOCK.GOLDEN_BREAD:
        ctx.fillStyle = '#d97706'; ctx.beginPath(); ctx.ellipse(24, 26, 16, 10, -0.15, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.ellipse(23, 23, 12, 5, -0.15, 0, Math.PI * 2); ctx.fill();
        break;
      case BLOCK.HOVERBIKE_SPAWNER:
        ctx.fillStyle = '#0ea5e9'; ctx.beginPath(); ctx.moveTo(7, 27); ctx.lineTo(22, 18); ctx.lineTo(41, 24); ctx.lineTo(35, 31); ctx.lineTo(12, 31); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#22d3ee'; ctx.fillRect(9, 33, 12, 3); ctx.fillRect(27, 33, 12, 3);
        ctx.fillStyle = '#facc15'; ctx.fillRect(18, 21, 14, 4);
        break;
      case BLOCK.MINISUB_SPAWNER:
        ctx.fillStyle = '#eab308'; ctx.beginPath(); ctx.ellipse(23, 27, 15, 9, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#7dd3fc'; ctx.beginPath(); ctx.arc(29, 25, 7, -Math.PI * 0.5, Math.PI * 0.5); ctx.fill();
        ctx.fillStyle = '#ca8a04'; ctx.fillRect(18, 13, 9, 6);
        break;
      case BLOCK.CRYO_CORE:
        ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.moveTo(24, 6); ctx.lineTo(38, 24); ctx.lineTo(24, 42); ctx.lineTo(10, 24); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(24, 24, 5, 0, Math.PI * 2); ctx.fill();
        break;
      case BLOCK.ABYSS_PEARL:
        ctx.fillStyle = '#06b6d4'; ctx.beginPath(); ctx.arc(24, 24, 14, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#a5f3fc'; ctx.beginPath(); ctx.arc(19, 19, 5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 3; ctx.stroke();
        break;
    }
  }
  iconCache[itemId] = c;
  return c;
}
