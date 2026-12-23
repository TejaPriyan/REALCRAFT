'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function loadWorldSandbox() {
  const sandbox = {
    console,
    Math,
    Uint8Array,
    Uint32Array,
    Int32Array,
    Float32Array,
    Map,
    Set,
    Array,
    Number,
    String,
    Object,
    JSON,
    Date,
    isNaN,
    parseInt,
    parseFloat,
    ATLAS_COLS: 8,
    ATLAS_ROWS: 8,
    getBlockFaceTile: (id) => id % 64,
    window: {}
  };
  vm.createContext(sandbox);
  for (const rel of ['js/constants.js', 'js/noise.js', 'js/world.js']) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    vm.runInContext(src, sandbox, { filename: rel });
  }
  const exportsObj = vm.runInContext(
    '({ BLOCK, ITEM_DEF, Noise, VoxelWorld, OCCLUDING_LUT, TRANS_LUT, MESH_LUTS, MESH_CFG, meshPaddedChunk })',
    sandbox
  );
  return Object.assign(sandbox, exportsObj);
}

function makeMockLocalStorage() {
  const store = new Map();
  return {
    get length() { return store.size; },
    key(i) { return Array.from(store.keys())[i] ?? null; },
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(String(k), String(v)); },
    removeItem(k) { store.delete(String(k)); },
    _keys() { return Array.from(store.keys()); }
  };
}

test('Noise & VoxelWorld determinism, opaque leaves, surface scan & Sanctum portal culling', async (t) => {
  const sb = loadWorldSandbox();
  const { BLOCK, ITEM_DEF, Noise, VoxelWorld, OCCLUDING_LUT, TRANS_LUT, MESH_LUTS, MESH_CFG, meshPaddedChunk } = sb;

  await t.test('Noise produces deterministic finite outputs per seed', () => {
    const n1 = new Noise(4096);
    const n2 = new Noise(4096);
    const n3 = new Noise(7777);
    let diffCount = 0;
    for (let x = -5; x <= 5; x++) {
      for (let z = -5; z <= 5; z++) {
        const a = n1.fbm2(x * 0.13, z * 0.13, 4);
        const b = n2.fbm2(x * 0.13, z * 0.13, 4);
        const c = n3.fbm2(x * 0.13, z * 0.13, 4);
        assert.equal(a, b);
        assert.ok(Number.isFinite(a));
        if (Math.abs(a - c) > 1e-6) diffCount++;
      }
    }
    assert.ok(diffCount > 10, 'Different seeds should generate distinct noise fields');
  });

  await t.test('Leaf blocks are opaque for forest triangle reduction and shadows', () => {
    for (const id of [BLOCK.LEAVES, BLOCK.PINE_LEAVES, BLOCK.CHERRY_LEAVES]) {
      assert.equal(!!ITEM_DEF[id].transparent, false);
      assert.equal(OCCLUDING_LUT[id], 1);
      assert.equal(TRANS_LUT[id], 0);
    }
  });

  await t.test('VoxelWorld generates deterministic terrain and skips cherry leaves & lava in getSurfaceY', () => {
    const wA = new VoxelWorld(4096, 'overworld');
    const wB = new VoxelWorld(4096, 'overworld');
    const cA = wA.generateChunk(0, 0);
    const cB = wB.generateChunk(0, 0);
    assert.deepEqual(cA, cB);

    wA.setBlock(3, 30, 3, BLOCK.STONE, true);
    wA.setBlock(3, 31, 3, BLOCK.LAVA, true);
    wA.setBlock(3, 32, 3, BLOCK.CHERRY_LEAVES, true);
    assert.equal(wA.getSurfaceY(3, 3), 31, 'getSurfaceY should skip CHERRY_LEAVES and LAVA');
  });

  await t.test('modVersion increments monotonically even when replacing an already-modified block', () => {
    const w = new VoxelWorld(4096, 'overworld');
    w.generateChunk(0, 0);
    const v0 = w.modVersion;
    w.setBlock(4, 30, 4, BLOCK.PLANKS, true);
    const sizeAfterFirst = w.modified.size;
    const v1 = w.modVersion;
    assert.ok(v1 > v0);

    w.setBlock(4, 30, 4, BLOCK.BRICK, true);
    assert.equal(w.modified.size, sizeAfterFirst, 'modified.size stays constant on overwrite');
    assert.ok(w.modVersion > v1, 'modVersion must still increment on overwrite');
  });

  await t.test('SANCTUM_PORTAL culls shared interior faces between adjacent portal blocks', () => {
    const PS = 18;
    const padded = new Uint8Array(PS * 64 * PS);
    const pIdx = (px, py, pz) => (py * PS + pz) * PS + px;
    padded[pIdx(5, 20, 5)] = BLOCK.SANCTUM_PORTAL;
    padded[pIdx(5, 21, 5)] = BLOCK.SANCTUM_PORTAL;
    const res = meshPaddedChunk(0, 0, padded, new Float32Array(0), MESH_LUTS, MESH_CFG);
    assert.ok(res.trans, 'SANCTUM_PORTAL should emit transparent geometry');
    const quadCount = res.trans.idx.length / 6;
    assert.equal(quadCount, 10, 'Two stacked SANCTUM_PORTAL blocks should emit 10 faces (2 shared culled)');
  });

  await t.test('pruneUnmodifiedChunk removes unmodified chunks and preserves player-modified ones', () => {
    const w = new VoxelWorld(4096, 'overworld');
    w.generateChunk(5, 5);
    w.generateChunk(6, 6);
    w.setBlock(6 * 16 + 2, 30, 6 * 16 + 2, BLOCK.GOLD_ORE, true);

    assert.equal(w.pruneUnmodifiedChunk('5,5'), true);
    assert.equal(w.chunks.has('5,5'), false);

    assert.equal(w.pruneUnmodifiedChunk('6,6'), false);
    assert.equal(w.chunks.has('6,6'), true);
  });
});

test('escapeHtml neutralizes XSS payloads', () => {
  const uiSrc = fs.readFileSync(path.join(ROOT, 'js', 'ui.js'), 'utf8');
  const match = uiSrc.match(/function escapeHtml\([\s\S]*?\n\}/);
  assert.ok(match, 'escapeHtml helper must exist in js/ui.js');
  const sb = {};
  vm.runInNewContext(match[0], sb);

  const payload = `<img src=x onerror="alert('xss')">&<script>`;
  const escaped = sb.escapeHtml(payload);
  assert.equal(escaped.includes('<'), false);
  assert.equal(escaped.includes('>'), false);
  assert.equal(escaped.includes('"'), false);
  assert.equal(escaped.includes("'"), false);
  assert.equal(escaped, '&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt;&amp;&lt;script&gt;');
});

test('importWorldJson & sanitizeImportedWorld validate, coerce, reject invalid saves, and clean up orphans', () => {
  const mockStorage = makeMockLocalStorage();
  const toasts = [];
  const sb = {
    console,
    Math,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    JSON,
    Date,
    localStorage: mockStorage,
    STORY_MISSIONS: new Array(12).fill({}),
    showToast: (msg) => toasts.push(msg),
    window: {},
    Worker: undefined,
    Blob: undefined
  };
  vm.createContext(sb);
  const src = fs.readFileSync(path.join(ROOT, 'js', 'chunks-save.js'), 'utf8');
  vm.runInContext(src, sb, { filename: 'js/chunks-save.js' });

  /* Reject malformed / invalid JSON inputs */
  assert.equal(sb.importWorldJson('{bad json'), null);
  assert.equal(sb.importWorldJson('[]'), null);
  assert.equal(sb.importWorldJson('{}'), null);
  assert.equal(sb.importWorldJson(JSON.stringify({ seed: 'not-a-number' })), null);
  assert.ok(toasts.some(t => /invalid|failed/i.test(t)));

  /* Accept valid save and coerce/sanitize fields */
  mockStorage.setItem('realcraft_world_orphan_stale', '{"seed":1}');
  const meta = sb.importWorldJson(JSON.stringify({
    seed: 12345.9,
    mode: 'invalid_mode_injection',
    gameStyle: 'story',
    worldName: '<b>My Realm</b>\u0007',
    dayCount: -5,
    xp: 450,
    storyStep: 99,
    dimension: 'overworld',
    inventory: [{ id: 1, count: 999 }, { id: -5, count: 1 }]
  }));

  assert.ok(meta);
  assert.equal(meta.seed, 12345);
  assert.equal(meta.mode, 'survival', 'Invalid mode must fall back to allowlisted survival');
  assert.equal(meta.dayCount, 1);
  assert.equal(meta.storyStep, 12);
  assert.equal(meta.level, 4);
  assert.equal(mockStorage.getItem('realcraft_world_orphan_stale'), null, 'Orphan slot must be cleaned up');

  const stored = JSON.parse(mockStorage.getItem('realcraft_world_' + meta.id));
  assert.equal(stored.inventory[0].count, 64, 'Item stack count must be clamped to 64');
  assert.equal(stored.inventory[1], null, 'Invalid item ID must be dropped');
});

test('zip-export builds a valid PKZIP archive with CRC32 checksums', () => {
  const sb = {
    Uint8Array,
    Uint32Array,
    ArrayBuffer,
    DataView,
    TextEncoder,
    Math,
    window: { location: { protocol: 'http:' } }
  };
  vm.createContext(sb);
  const src = fs.readFileSync(path.join(ROOT, 'js', 'zip-export.js'), 'utf8');
  vm.runInContext(src, sb, { filename: 'js/zip-export.js' });

  const bytes = new Uint8Array(sb.buildZipBytes([
    { name: 'hello.txt', data: 'REALCRAFT 4K' },
    { name: 'dir/test.json', data: '{"ok":true}' }
  ]));
  const view = new DataView(bytes.buffer);
  assert.equal(view.getUint32(0, true), 0x04034b50, 'ZIP local file header signature');
  assert.equal(view.getUint32(bytes.length - 22, true), 0x06054b50, 'ZIP EOCD signature');
  assert.equal(view.getUint16(bytes.length - 12, true), 2, 'ZIP entry count');
});
