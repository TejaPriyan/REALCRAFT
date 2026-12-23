'use strict';

/* =========================================================================
   0. PURE-JS .ZIP ARCHIVE GENERATOR (BUNDLES MODULAR PROJECT + README.txt)
   ========================================================================= */
const PROJECT_FILES = [
  "index.html",
  "play.html",
  "manifest.json",
  "sw.js",
  "assets/icon.svg",
  "css/site.css",
  "css/styles.css",
  "js/site.js",
  "js/zip-export.js",
  "js/constants.js",
  "js/audio.js",
  "js/noise.js",
  "js/textures.js",
  "js/icons.js",
  "js/world.js",
  "js/scene.js",
  "js/mobs.js",
  "js/state.js",
  "js/ui.js",
  "js/combat.js",
  "js/input.js",
  "js/chunks-save.js",
  "js/physics.js",
  "js/multiplayer.js",
  "js/modals.js",
  "js/loop.js",
  "js/studio.js",
  "server.js",
  "README.md"
];

const CRC32_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipBytes(entries) {
  const enc = new TextEncoder();
  let totalSize = 22;
  const prepared = entries.map(entry => {
    const nameBytes = enc.encode(entry.name);
    const data = entry.data instanceof Uint8Array ? entry.data : enc.encode(entry.data);
    const hash = crc32(data);
    const localOffset = totalSize - 22;
    totalSize += 30 + nameBytes.length + data.length + 46 + nameBytes.length;
    return { nameBytes, data, hash, localOffset };
  });

  const buf = new ArrayBuffer(totalSize);
  const view = new DataView(buf);
  const out = new Uint8Array(buf);
  let offset = 0;

  for (let i = 0; i < prepared.length; i++) {
    const f = prepared[i];
    f.localOffset = offset;
    view.setUint32(offset, 0x04034b50, true);
    view.setUint16(offset + 4, 20, true);
    view.setUint16(offset + 6, 0x0800, true);
    view.setUint16(offset + 8, 0, true);
    view.setUint16(offset + 10, 0, true);
    view.setUint16(offset + 12, 0x0021, true);
    view.setUint32(offset + 14, f.hash, true);
    view.setUint32(offset + 18, f.data.length, true);
    view.setUint32(offset + 22, f.data.length, true);
    view.setUint16(offset + 26, f.nameBytes.length, true);
    view.setUint16(offset + 28, 0, true);
    out.set(f.nameBytes, offset + 30);
    out.set(f.data, offset + 30 + f.nameBytes.length);
    offset += 30 + f.nameBytes.length + f.data.length;
  }

  const cdStart = offset;
  for (let i = 0; i < prepared.length; i++) {
    const f = prepared[i];
    view.setUint32(offset, 0x02014b50, true);
    view.setUint16(offset + 4, 20, true);
    view.setUint16(offset + 6, 20, true);
    view.setUint16(offset + 8, 0x0800, true);
    view.setUint16(offset + 10, 0, true);
    view.setUint16(offset + 12, 0, true);
    view.setUint16(offset + 14, 0x0021, true);
    view.setUint32(offset + 16, f.hash, true);
    view.setUint32(offset + 20, f.data.length, true);
    view.setUint32(offset + 24, f.data.length, true);
    view.setUint16(offset + 28, f.nameBytes.length, true);
    view.setUint16(offset + 30, 0, true);
    view.setUint16(offset + 32, 0, true);
    view.setUint16(offset + 34, 0, true);
    view.setUint16(offset + 36, 0, true);
    view.setUint32(offset + 38, 0, true);
    view.setUint32(offset + 42, f.localOffset, true);
    out.set(f.nameBytes, offset + 46);
    offset += 46 + f.nameBytes.length;
  }
  const cdSize = offset - cdStart;

  view.setUint32(offset, 0x06054b50, true);
  view.setUint16(offset + 4, 0, true);
  view.setUint16(offset + 6, 0, true);
  view.setUint16(offset + 8, prepared.length, true);
  view.setUint16(offset + 10, prepared.length, true);
  view.setUint32(offset + 12, cdSize, true);
  view.setUint32(offset + 16, cdStart, true);
  view.setUint16(offset + 20, 0, true);

  return buf;
}

async function downloadFullZip() {
  const readmeText = [
    'REALCRAFT - 4K 3D Voxel Adventure & Sandbox (PC & Mobile Web Edition)',
    '=======================================================================',
    '',
    'HOW TO PLAY:',
    '1. Run "node server.js" and open http://localhost:8765/ in your browser,',
    '   or open index.html directly in any modern browser (Chrome, Edge, Firefox, Safari).',
    '2. Click "Enter World" to launch with 4K procedural PBR textures & shadows.',
    '',
    'CONTROLS:',
    '- WASD: Move / Drive / Fly Helicopter',
    '- Space: Jump / Climb / Hold mid-air for Sky-Glider Wings / Handbrake Drift',
    '- Shift: Sprint / Nitro Boost in GT-Super Car',
    '- C: Sneak (with ledge edge-protection) / Descend Helicopter',
    '- X: Fire Turbo Jetpack',
    '- R or Right-Click: Board/Exit GT-Super Car, Royal Chopper, or Hydro-Jet Speedboat',
    '- V: Toggle 1st-Person / 3rd-Person / Vehicle Cockpit Camera',
    '- G: Toggle 4K PBR Realism vs. Cel-Shaded Anime Daylight Shader',
    '- B: Open React World Studio, 3D Blueprint Builder & Custom Waypoints',
    '- Z: Spyglass Zoom | Q: Drop/Throw Held Item | N: Ambient Music | F2: 4K Photo Mode',
    '- E: Open Backpack (Crafting, Furnace, Arcane Enchantments, Achievements & Creative Catalog)',
    '- Left-Click: Mine Block (with 3D crack overlay) or 1.5x Critical Jump-Attack',
    '- Right-Click / F: Place Block, Grapple, Throw Storm Trident, Fire Rocket, Trade with Villagers, Tame Wolf',
    '- Middle-Click: Pick Block under crosshair',
    '- Tab: Toggle Corner Minimap | F3: Toggle FPS & Engine Telemetry HUD | P: Menu, Saved Worlds & LAN Co-op'
  ].join('\r\n');

  try {
    let entries = [];
    if (window.location.protocol !== 'file:') {
      const fetched = await Promise.all(PROJECT_FILES.map(async relPath => {
        const resp = await fetch(relPath, { cache: 'no-store' });
        if (resp.status === 403 || resp.status === 404) return null;
        if (!resp.ok) throw new Error('Failed to fetch ' + relPath);
        const bytes = new Uint8Array(await resp.arrayBuffer());
        return { name: relPath, data: bytes };
      }));
      entries = fetched.filter(Boolean).concat([{ name: 'README.txt', data: readmeText }]);
    } else {
      entries = [
        { name: 'index.html', data: '<!DOCTYPE html>\n' + document.documentElement.outerHTML },
        { name: 'README.txt', data: readmeText }
      ];
    }

    const buf = buildZipBytes(entries);
    const blob = new Blob([buf], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'REALCRAFT_4K.zip';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast(`Downloaded REALCRAFT_4K.zip (${entries.length} files)`);
  } catch (err) {
    showToast('Serve via node server.js to bundle all project files');
  }
}
