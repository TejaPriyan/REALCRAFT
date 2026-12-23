'use strict';

/* =========================================================================
   9. GAME STATE, PLAYER, INVENTORY, XP LEVELS, ACHIEVEMENTS & ENCHANTS
   ========================================================================= */
const ACHIEVEMENT_DEFS = [
  { id: 'first_mine', icon: '⛏️', title: 'First Strike', desc: 'Mine your first block in REALCRAFT', xp: 25 },
  { id: 'master_craft', icon: '🛠️', title: 'Artisan Builder', desc: 'Craft 5 items at the workbench', xp: 40 },
  { id: 'speed_demon', icon: '🏎️', title: 'Velocity Legend', desc: 'Reach 115+ KM/H in the GT-Super', xp: 50 },
  { id: 'sky_ace', icon: '🚁', title: 'Sky Ace', desc: 'Soar above altitude Y=48 by Chopper, Glider or Jetpack', xp: 55 },
  { id: 'nether_walker', icon: '🌀', title: 'Realm Walker', desc: 'Step through a portal into The Nether', xp: 65 },
  { id: 'pack_leader', icon: '🐺', title: 'Pack Leader', desc: 'Tame a wild Wolf companion', xp: 45 },
  { id: 'royal_trader', icon: '💎', title: 'Royal Merchant', desc: 'Complete a trade with a Crowned Villager', xp: 45 },
  { id: 'architect', icon: '🏛️', title: 'Grand Architect', desc: 'Construct a 3D structure in World Studio', xp: 40 },
  { id: 'golem_slayer', icon: '👹', title: 'Titan Breaker', desc: 'Defeat the Obsidian Golem Boss', xp: 100 },
  { id: 'blaze_hunter', icon: '🔥', title: 'Nether Conqueror', desc: 'Defeat a Nether Blaze in The Nether', xp: 120 }
];

const ENCHANT_DEFS = [
  { id: 'efficiency', icon: '⚡', name: 'Efficiency', maxLv: 3, baseLvCost: 1, baseEmCost: 2, desc: '+30% mining speed per tier' },
  { id: 'sharpness', icon: '🔥', name: 'Flame Blade', maxLv: 3, baseLvCost: 1, baseEmCost: 3, desc: '+4 melee damage & fiery sparks per tier' },
  { id: 'swiftness', icon: '👟', name: 'Swift Strider', maxLv: 2, baseLvCost: 1, baseEmCost: 3, desc: '+14% walk & sprint speed per tier' },
  { id: 'jetpackMk2', icon: '🚀', name: 'Jetpack Mk.II', maxLv: 2, baseLvCost: 2, baseEmCost: 4, desc: 'Slower fuel drain & faster recharge' },
  { id: 'aqua', icon: '🫧', name: 'Aqua Affinity', maxLv: 2, baseLvCost: 1, baseEmCost: 2, desc: '2x underwater oxygen & faster swim' }
];

const MYSTERY_CHRONICLES = [
  {
    id: 'palace_crypt', tag: 'CHRONICLE I · HIDDEN CRYPT', icon: '🗝️', xp: 75,
    title: 'The Secret Beneath the Throne',
    clue: 'Look closely behind the gilded Royal Palace throne — an opening descends into dark obsidian...',
    line: '“We sealed the Rift below the Royal Palace before dawn. If you found these stairs, the Echo is already calling you.”'
  },
  {
    id: 'stonehenge', tag: 'CHRONICLE II · ANCIENT RING', icon: '🗿', xp: 80,
    title: 'Whispering Stonehenge',
    clue: 'Follow the standing obsidian monoliths northwest of the Royal Palace (X -24, Z -8).',
    line: '“Eight stones built to listen to the stars. Every midnight, the ring hums with a voice from another realm.”'
  },
  {
    id: 'bunker_09', tag: 'CHRONICLE III · CLASSIFIED LOG', icon: '🏚️', xp: 85,
    title: 'Abandoned Bunker Echo-09',
    clue: 'Search southeast of spawn (X 40, Z 24) for redstone lamps glowing behind stone walls.',
    line: '“LOG 09: The containment door failed. We left the emergency Rocket Launcher inside. Do NOT tune frequency [K] after dark...”'
  },
  {
    id: 'abyss_shrine', tag: 'CHRONICLE IV · DEEP OCEAN', icon: '🌊', xp: 90,
    title: 'The Sunken Abyss Shrine',
    clue: 'Dive beneath the waves southwest (X -24, Z 40) toward a glowing underwater crystal dome.',
    line: '“Even the ocean could not drown the signal. Inside the dry glass dome, the ancient air still remembers our voices.”'
  },
  {
    id: 'sky_monolith', tag: 'CHRONICLE V · ABOVE THE CLOUDS', icon: '🏝️', xp: 95,
    title: 'The Floating Sky Monolith',
    clue: 'Fly or grapple up to Y=50 above the floating island northwest of the courtyard (X -8, Z 24).',
    line: '“When the Rift tore open, an entire meadow rose into the clouds. Its beacon points straight toward the Echo Sanctum.”'
  },
  {
    id: 'echo_sanctum', tag: 'MINI PORTAL WORLD · BREACH', icon: '🌌', xp: 110,
    title: 'The Echo Sanctum',
    clue: 'Step through a glowing cyan Echo Rift Portal inside the Secret Crypt or Stonehenge.',
    line: '“Welcome to the space between worlds. Cross the suspended glass sky-bridge — the Heart of Echo awaits.”'
  },
  {
    id: 'wishing_well', tag: 'EASTER EGG · SECRET BLESSING', icon: '⛲', xp: 60,
    title: 'The Mystic Wishing Well',
    clue: 'Explore north-east of the Royal Palace (X 24, Z -24) for a golden canopy over glowing water.',
    line: '“You awakened the Old Wishing Well! The realm rewards curious travelers with hidden royal treasure.”'
  },
  {
    id: 'creator_room', tag: 'FINALE EASTER EGG · CHRONICLE COMPLETE', icon: '👑', xp: 200,
    title: 'The Creator’s Golden Room',
    clue: 'Behind the rear gold wall of the Heart of Echo Temple inside the Echo Sanctum lies a hidden glass doorway...',
    line: '“TRANSMISSION COMPLETE: You uncovered the deepest secret of REALCRAFT. The Rift is yours to command, Architect.”'
  },
  {
    id: 'signal_overdrive', tag: 'EASTER EGG · FREQUENCY [K]', icon: '📡', xp: 75,
    title: 'Frequency Echo-09 Overdrive',
    clue: 'Press [K] to tune the hidden radio signal mentioned in Bunker Echo-09.',
    line: '“SIGNAL LOCKED! Cosmic Aurora Overdrive engaged — look to the sky and check your GT-Super paintwork!”'
  },
  {
    id: 'ice_citadel', tag: 'CHRONICLE X · SUB-ZERO SEAL', icon: '❄️', xp: 115,
    title: 'The Sub-Zero Ice Citadel',
    clue: 'Explore far northwest (X -24, Z -24) for glacial blue spires and a runic Redstone Lever lock.',
    line: '“Beneath glacial brick we locked the Cryo Core. Only those who bridge frost and abyss may challenge the Void Titan.”'
  }
];

const STORY_MISSIONS = [
  {
    id: 'visit_crypt', step: 1, tag: 'ACT I · MISSION 1 / 12', event: 'visit_crypt', xp: 60,
    title: 'Investigate the Royal Crypt',
    instruction: 'Enter the Royal Palace ahead and descend the hidden stairs behind the golden throne.',
    target: { x: 8.5, y: 24, z: -10.5, dim: 'overworld' },
    completeTag: 'ACT I · CLUE DISCOVERED', completeTitle: '🗝️ The Seal Is Broken',
    completeLine: '“Fresh claw tracks lead outside the Palace courtyard. A Crypt Stalker is hunting nearby — defeat it!”'
  },
  {
    id: 'kill_hostile', step: 2, tag: 'ACT I · MISSION 2 / 12', event: 'kill_hostile', xp: 80,
    title: 'Eliminate the Crypt Stalker',
    instruction: 'Equip Iron Sword [2] or Bow [4] and defeat the Crypt Stalker outside the Palace.',
    target: { x: 18.5, y: 27, z: -8.5, dim: 'overworld', trackMob: 'story_hostile' },
    completeTag: 'ACT II · THREAT NEUTRALIZED', completeTitle: '📡 Radio Log Decrypted',
    completeLine: '“Recovered from the Stalker: ANCIENT RIFT KEY LOCKED INSIDE BUNKER ECHO-09 — SOUTHEAST (40, 24).”'
  },
  {
    id: 'collect_key', step: 3, tag: 'ACT I · MISSION 3 / 12', event: 'collect_key', xp: 90,
    title: 'Collect the Ancient Rift Key',
    instruction: 'Follow the Gold Map Arrow SE to Bunker Echo-09 (40, 24). Open the door & claim the Rift Key.',
    target: { x: 40.5, y: 27, z: 22.5, dim: 'overworld' },
    completeTag: 'ACT I · KEY ACQUIRED', completeTitle: '🗝️ Ancient Rift Key Secured',
    completeLine: '“The Ancient Rift Key hums toward Whispering Stonehenge in the northwest. Unlock the Echo Rift Portal!”'
  },
  {
    id: 'activate_portal', step: 4, tag: 'ACT I · MISSION 4 / 12', event: 'activate_portal', xp: 100,
    title: 'Activate the Echo Rift Portal',
    instruction: 'Travel NW to Whispering Stonehenge (-24, -12) and Right-Click the sealed portal with your Rift Key.',
    target: { x: -23.5, y: 28, z: -11.5, dim: 'overworld' },
    completeTag: 'ACT I · RIFT IGNITED', completeTitle: '🌌 Echo Rift Portal Activated',
    completeLine: '“Lightning breaks the ancient seal! Right-Click the glowing cyan portal to cross into The Echo Sanctum.”'
  },
  {
    id: 'enter_sanctum', step: 5, tag: 'ACT I · MISSION 5 / 12', event: 'enter_sanctum', xp: 110,
    title: 'Breach The Echo Sanctum',
    instruction: 'Right-Click the activated Echo Rift Portal to enter the hidden Mini Portal World.',
    target: { x: -23.5, y: 28, z: -11.5, dim: 'overworld' },
    completeTag: 'ACT I · BEYOND THE RIFT', completeTitle: '🌌 Arrived in Echo Sanctum',
    completeLine: '“Cross the floating crystal sky-bridge south. The Obsidian Echo Guardian blocks the Heart of Echo Temple!”'
  },
  {
    id: 'kill_guardian', step: 6, tag: 'ACT I · MISSION 6 / 12', event: 'kill_guardian', xp: 180,
    title: 'Defeat the Echo Guardian Boss',
    instruction: 'Cross the crystal sky-bridge to the Temple and defeat the Obsidian Echo Guardian Boss.',
    target: { x: 8.5, y: 29, z: 35.5, dim: 'sanctum', trackMob: 'sanctum_boss' },
    completeTag: 'ACT I · GUARDIAN FALLEN', completeTitle: '⚡ The Inner Vault Unseals',
    completeLine: '“Behind the rear golden temple wall, a 2-block oak doorway leads into The Creator’s Golden Room!”'
  },
  {
    id: 'creator_room', step: 7, tag: 'ACT I FINALE · MISSION 7 / 12', event: 'creator_room', xp: 200,
    title: 'Inspect The Creator’s Room',
    instruction: 'Open the rear temple door into The Creator’s Golden Room and inspect the Monolith.',
    target: { x: 8.5, y: 29, z: 44.5, dim: 'sanctum' },
    completeTag: 'ACT II BEGINS · THE FROZEN CORE', completeTitle: '❄️ Act II: Sub-Zero Signal',
    completeLine: '“A second deeper Rift signal just awakened in the Overworld! Return via portal to the Sub-Zero Ice Citadel (-24, -24).”'
  },
  {
    id: 'solve_citadel_puzzle', step: 8, tag: 'ACT II · MISSION 8 / 12', event: 'solve_citadel_puzzle', xp: 140,
    title: 'Solve the Ice Citadel Lock',
    instruction: 'Return to Overworld (-24, -24) and flip the Ice Citadel Power Lever to unseal the Glacial Cryo Core.',
    target: { x: -23.5, y: 28, z: -24.5, dim: 'overworld' },
    completeTag: 'ACT II · SEAL POWERED', completeTitle: '❄️ Glacial Cryo Core Unsealed',
    completeLine: '“The runic lamps flare! Beware — a spectral Frost Wraith has materialized to guard the Cryo Core!”'
  },
  {
    id: 'slay_frost_wraith', step: 9, tag: 'ACT II · MISSION 9 / 12', event: 'slay_frost_wraith', xp: 160,
    title: 'Banish the Frost Wraith',
    instruction: 'Defeat the Frost Wraith at the Ice Citadel (Tip: Right-Click Royal Aegis Shield to parry bolts!).',
    target: { x: -23.5, y: 29, z: -22.5, dim: 'overworld', trackMob: 'story_wraith' },
    completeTag: 'ACT II · WRAITH BANISHED', completeTitle: '🛡️ Frost Wraith Defeated',
    completeLine: '“Now head south-west to the coastal Sunken Abyss Lagoon (-24, 40) and dive for the Abyssal Resonance Pearl!”'
  },
  {
    id: 'dive_abyss_vault', step: 10, tag: 'ACT II · MISSION 10 / 12', event: 'dive_abyss_vault', xp: 175,
    title: 'Recover the Abyssal Pearl',
    instruction: 'Pilot the Deep-Sea Mini-Sub or dive into the Sunken Abyss Shrine (-24, 40) to claim the Abyssal Pearl.',
    target: { x: -23.5, y: 14, z: 40.5, dim: 'overworld' },
    completeTag: 'ACT II · PEARL RECOVERED', completeTitle: '🔱 Abyssal Resonance Pearl Claimed',
    completeLine: '“Both relics resonate! Return through the Echo Rift Portal to the Echo Sanctum Altar to confront the Void Titan!”'
  },
  {
    id: 'ignite_sanctum_core', step: 11, tag: 'FINALE · MISSION 11 / 12', event: 'ignite_sanctum_core', xp: 190,
    title: 'Awaken the Heart of Echo',
    instruction: 'Re-enter The Echo Sanctum and Right-Click the Final Monolith (8, 44) to summon the Void Titan.',
    target: { x: 8.5, y: 29, z: 44.5, dim: 'sanctum' },
    completeTag: 'FINAL BOSS AWAKENED', completeTitle: '⚡ 2-Phase Void Titan Summoned!',
    completeLine: '“The Void Titan descends onto the Temple Arena! Watch its shockwave slams and parry or strike to break its Phase 2 shield!”'
  },
  {
    id: 'defeat_void_titan', step: 12, tag: 'GRAND FINALE · MISSION 12 / 12', event: 'defeat_void_titan', xp: 350,
    title: 'Defeat the 2-Phase Void Titan',
    instruction: 'Vanquish the 2-Phase Void Titan Boss in the Heart of Echo Temple to become Sovereign of REALCRAFT!',
    target: { x: 8.5, y: 29, z: 35.5, dim: 'sanctum', trackMob: 'sanctum_titan' },
    completeTag: 'CAMPAIGN COMPLETE · SOVEREIGN OF REALCRAFT', completeTitle: '👑 All 12 Story Missions Conquered!',
    completeLine: '“LEGENDARY VICTORY! Both Acts of REALCRAFT are complete — enjoy unlimited Free Roam, World Atlas Fast-Travel & Co-op!”'
  }
];

const state = {
  started: false, paused: false, invOpen: false, chestOpen: false, tradeOpen: false, atlasOpen: false, chatOpen: false, dead: false,
  mode: 'survival', gameStyle: 'story', storyStep: 0, portalActivated: false, storyFlags: {},
  quality: 'ultra', renderDist: 5, sensitivity: 1.0, baseFov: 72,
  autoStep: true, celShaded: false, showTelemetry: false, studioOpen: false,
  auroraEnabled: true, bloomEnabled: true, adaptiveFps: true, zooming: false,
  weather: 'clear', rain: false, rainbowTimer: 0, stormTimer: 9,
  shadows: true, thirdPerson: false, showMinimap: false,
  vehCamMode: 0, vehCamYaw: 0, vehLookIdle: 0, vehCamPos: { x: 0, y: 0, z: 0, init: false },
  timeOfDay: 0.125, dayCount: 1, seed: 4096, dimension: 'overworld',
  worldId: 'default_realm', worldName: 'Royal Realm',
  overworldWorld: null, netherWorld: null, sanctumWorld: null, world: null,
  dimEntities: { overworld: null, nether: null, sanctum: null },
  selectedSlot: 0, pickedInvSlot: -1, selectedRecipeIdx: 0, craftCat: 'all',
  activeChestKey: null, drivingCar: null, pilotingChopper: null, drivingBoat: null, drivingHoverbike: null, drivingMinisub: null,
  inventory: new Array(36).fill(null), xp: 28, level: 0, peakLevel: 0,
  achievements: {},
  discoveries: {},
  exploredChunks: {},
  auroraOverdrive: 0,
  speedBuffTimer: 0,
  bloodMoon: false,
  coopPing: null,
  enchants: { efficiency: 0, sharpness: 0, swiftness: 0, jetpackMk2: 0, aqua: 0 },
  stats: { mined: 0, crafted: 0, trades: 0 },
  touchForced: null, touchScale: 1.0, haptics: true, autoSaveTimer: 0,
  joyX: 0, joyY: 0, joySprint: false,
  spawnPoint: { x: 8.5, y: 36, z: 8.5 }
};

const player = {
  x: 8.5, y: 38, z: 8.5, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: -0.10, roll: 0, vehLookOffset: 0,
  onGround: false, inWater: false, headInWater: false, flying: false, gliding: false,
  jetpackFuel: 100, jetpackActive: false, rocketCd: 0,
  shieldTimer: 0, parryWindow: 0, shieldCd: 0, dashCd: 0, dashTimer: 0, dashVx: 0, dashVz: 0,
  fishing: { active: false, x: 0, y: 0, z: 0, timer: 0, biteWindow: 0 },
  oxygen: 100, maxOxygen: 100, drownTimer: 0,
  grapple: { active: false, tx: 0, ty: 0, tz: 0, timer: 0 },
  coyoteTimer: 0, jumpBufferTimer: 0,
  hp: 20, maxHp: 20, food: 20, maxFood: 20, armor: 0,
  fallStartY: 38, stepDist: 0, bobPhase: 0, swingTime: 0, lastSpaceTime: 0, hungerTimer: 0, regenTimer: 0, lavaCd: 0
};

function triggerHaptic(pattern = 12) {
  if (!state.haptics) return;
  try { if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(pattern); } catch (_) {}
}

let bannerTimer = null;
function showBannerPopup(tag, title, sub = '') {
  const el = document.getElementById('achievement-banner');
  if (!el) return;
  const tagEl = document.getElementById('ach-tag');
  const titleEl = document.getElementById('ach-title');
  const subEl = document.getElementById('ach-sub');
  if (tagEl) tagEl.textContent = tag;
  if (titleEl) titleEl.textContent = title;
  if (subEl) subEl.textContent = sub;
  el.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.remove('show'), 3600);
}

let cinemaTimer = null;
function triggerCinematic(tag, title, line, durationMs = 5200) {
  const ov = document.getElementById('cinema-overlay');
  if (!ov) { showBannerPopup(tag, title, line); return; }
  const tEl = document.getElementById('cinema-tag');
  const hEl = document.getElementById('cinema-title');
  const lEl = document.getElementById('cinema-line');
  if (tEl) tEl.textContent = tag;
  if (hEl) hEl.textContent = title;
  if (lEl) lEl.textContent = line;
  ov.classList.add('active');
  clearTimeout(cinemaTimer);
  cinemaTimer = setTimeout(() => ov.classList.remove('active'), durationMs);
}

function discoverMystery(id, replayCinematic = false) {
  const def = MYSTERY_CHRONICLES.find(c => c.id === id);
  if (!def) return false;
  const already = !!state.discoveries[id];
  if (already && !replayCinematic) return false;
  if (!already) {
    state.discoveries[id] = Date.now();
    grantXP(def.xp, true);
    triggerHaptic([18, 28, 36]);
  }
  if (typeof sfx !== 'undefined') {
    if (id === 'wishing_well' || id === 'creator_room') sfx.wishingChime();
    else sfx.mysterySting();
  }
  triggerCinematic(def.tag, `${def.icon} ${def.title}`, def.line, 5600);
  if (typeof renderMysteryJournal === 'function') renderMysteryJournal();
  return !already;
}

function triggerSignalEasterEgg() {
  state.auroraOverdrive = 35;
  if (typeof cars !== 'undefined' && cars.length > 0) {
    const palette = [0x22d3ee, 0xfacc15, 0xa855f7, 0x22c55e, 0xef4444];
    const nextCol = palette[Math.floor(Math.random() * palette.length)];
    cars.forEach(c => { if (c.bodyMat) c.bodyMat.color.setHex(nextCol); });
  }
  if (typeof spawnParticles === 'function') {
    spawnParticles(player.x - 0.5, player.y + 1.5, player.z - 0.5, 0x38bdf8, 14);
    spawnParticles(player.x - 0.5, player.y + 1.8, player.z - 0.5, 0xfde047, 12);
  }
  discoverMystery('signal_overdrive', true);
}

function inspectRelicAt(wx, wy, wz) {
  if (state.dimension === 'sanctum') {
    if (!state.discoveries['creator_room']) {
      addItemToInventory(BLOCK.DIAMOND, 10, true);
      addItemToInventory(BLOCK.EMERALD, 16, true);
    }
    discoverMystery('creator_room', true);
    triggerStoryEvent('creator_room');
    if (state.storyStep >= 10 || (countItem(BLOCK.CRYO_CORE) > 0 && countItem(BLOCK.ABYSS_PEARL) > 0)) {
      triggerStoryEvent('ignite_sanctum_core');
    }
    return;
  }
  const cx = Math.floor(wx / CHUNK_SIZE), cz = Math.floor(wz / CHUNK_SIZE);
  if (cx === 0 && cz === -1) { discoverMystery('palace_crypt', true); triggerStoryEvent('visit_crypt'); }
  else if (cx === -2 && cz === -1) discoverMystery('stonehenge', true);
  else if (cx === 2 && cz === 1) { discoverMystery('bunker_09', true); triggerStoryEvent('collect_key'); }
  else if (cx === -2 && cz === 2) { discoverMystery('abyss_shrine', true); triggerStoryEvent('dive_abyss_vault'); }
  else if (cx === -2 && cz === -2) { discoverMystery('ice_citadel', true); triggerStoryEvent('solve_citadel_puzzle'); }
  else if (cx === -1 && cz === 1) discoverMystery('sky_monolith', true);
  else {
    if (typeof sfx !== 'undefined') sfx.whisperBell();
    triggerCinematic('ANCIENT WHISPER', '🔮 Uncharted Monolith', '“An echo from another seed resonates through the obsidian...”', 4200);
  }
}

function spawnStoryWraith() {
  if (state.dimension !== 'overworld' || typeof spawnMob !== 'function' || typeof mobs === 'undefined') return null;
  if (mobs.some(m => m.type === 'wraith' && m.isStoryTarget)) return null;
  if (!state.world) return null;
  state.world.generateChunk(-2, -2);
  const sy = state.world.getSurfaceY(-24, -22);
  const wr = spawnMob('wraith', -23.5, sy + 1.2, -21.5);
  if (wr) { wr.isStoryTarget = true; wr.sunImmune = true; wr.hp = 26; wr.maxHp = 26; }
  return wr;
}

function spawnVoidTitanBoss() {
  if (state.dimension !== 'sanctum' || typeof spawnMob !== 'function' || typeof mobs === 'undefined') return null;
  if (mobs.some(m => m.type === 'titan')) return null;
  const ti = spawnMob('titan', 8.5, 29.1, 34.5);
  if (ti && typeof strikeLightning === 'function') strikeLightning(8.5, 29.5, 34.5, false);
  return ti;
}

function getActiveStoryMission() {
  if (state.gameStyle !== 'story') return null;
  if (state.storyStep >= STORY_MISSIONS.length) return null;
  const base = STORY_MISSIONS[state.storyStep];
  if (!base) return null;
  let tx = base.target.x, ty = base.target.y, tz = base.target.z, dim = base.target.dim;
  let inst = base.instruction;

  if (base.target.trackMob === 'story_hostile' && state.dimension === 'overworld' && typeof mobs !== 'undefined') {
    let targetMob = mobs.find(m => m.isStoryTarget);
    if (!targetMob) {
      let bestD = Infinity;
      for (let i = 0; i < mobs.length; i++) {
        if (mobs[i].hostile && !mobs[i].isBoss) {
          const d = Math.hypot(mobs[i].x - player.x, mobs[i].z - player.z);
          if (d < bestD) { bestD = d; targetMob = mobs[i]; }
        }
      }
    }
    if (targetMob) { tx = targetMob.x; ty = targetMob.y + 1.2; tz = targetMob.z; }
  } else if (base.target.trackMob === 'story_wraith' && state.dimension === 'overworld' && typeof mobs !== 'undefined') {
    const wr = mobs.find(m => m.type === 'wraith');
    if (wr) { tx = wr.x; ty = wr.y + 1.4; tz = wr.z; }
  } else if (base.target.trackMob === 'sanctum_boss' && state.dimension === 'sanctum' && typeof mobs !== 'undefined') {
    const boss = mobs.find(m => m.type === 'golem');
    if (boss) { tx = boss.x; ty = boss.y + 1.8; tz = boss.z; }
  } else if (base.target.trackMob === 'sanctum_titan' && state.dimension === 'sanctum' && typeof mobs !== 'undefined') {
    const titan = mobs.find(m => m.type === 'titan');
    if (titan) { tx = titan.x; ty = titan.y + 2.2; tz = titan.z; }
  }

  /* If player is currently in another dimension, guide them toward the return/entry portal */
  let crossDim = false;
  if (dim !== state.dimension) {
    crossDim = true;
    if (state.dimension === 'overworld' && dim === 'sanctum') {
      tx = -23.5; ty = 28; tz = -11.5; dim = 'overworld';
      inst = 'Return to the cyan Echo Rift Portal (-24, -12) to re-enter The Echo Sanctum.';
    } else if (state.dimension === 'sanctum' && dim === 'overworld') {
      tx = 8.5; ty = 30; tz = 4.5; dim = 'sanctum';
      inst = 'Use the Return Echo Rift Portal on the Arrival Plinth to return to Overworld.';
    } else if (state.dimension === 'nether') {
      tx = 8.5; ty = 25; tz = 8.5; dim = 'nether';
      inst = 'Step through your Nether Portal to return to the Overworld for this mission.';
    }
  }
  return { ...base, instruction: inst, crossDim, tx, ty, tz, targetDim: dim };
}

function getStoryRelativeArrow(tx, tz) {
  const dx = tx - player.x, dz = tz - player.z;
  const dist = Math.hypot(dx, dz);
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
  const fwd = dx * fx + dz * fz;
  const right = dx * rx + dz * rz;
  const relAng = Math.atan2(right, fwd);
  const deg = ((relAng * 180 / Math.PI) + 360) % 360;
  const arrows8 = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
  const idx = Math.round(deg / 45) % 8;
  return { dist, relAng, deg, arrow: arrows8[idx] };
}

function spawnStoryStalker() {
  if (state.dimension !== 'overworld' || typeof spawnMob !== 'function' || typeof mobs === 'undefined') return null;
  if (mobs.some(m => m.isStoryTarget)) return null;
  if (!state.world) return null;
  state.world.generateChunk(1, -1);
  const sx = 18.5, sz = -8.5;
  const sy = state.world.getSurfaceY(18, -8);
  const stalker = spawnMob('zombie', sx, sy, sz);
  if (stalker) {
    stalker.isStoryTarget = true;
    stalker.sunImmune = true;
    stalker.hp = 16;
    stalker.maxHp = 16;
    if (stalker.mats && stalker.mats.length > 0) {
      stalker.mats[0].color.setHex(0x6d28d9);
    }
  }
  return stalker;
}

function triggerStoryEvent(evName, fromRemote = false) {
  if (!evName) return false;
  if (evName === 'kill_hostile' && state.gameStyle === 'story' && state.storyStep < 1) return false;
  if (!state.storyFlags) state.storyFlags = {};
  state.storyFlags[evName] = true;

  /* Auto-grant key Story relics on milestone triggers so players can never soft-lock */
  if (evName === 'collect_key' && countItem(BLOCK.RIFT_KEY) === 0 && !state.portalActivated) {
    addItemToInventory(BLOCK.RIFT_KEY, 1, false);
    showToast('Collected Ancient Rift Key! Follow the Gold Arrow to Stonehenge Portal!');
  }
  if (evName === 'solve_citadel_puzzle' && countItem(BLOCK.CRYO_CORE) === 0) {
    addItemToInventory(BLOCK.CRYO_CORE, 1, false);
  }
  if (evName === 'dive_abyss_vault' && countItem(BLOCK.ABYSS_PEARL) === 0) {
    addItemToInventory(BLOCK.ABYSS_PEARL, 1, false);
  }

  if (state.gameStyle !== 'story') {
    if (typeof renderMysteryJournal === 'function') renderMysteryJournal();
    return false;
  }

  let advanced = false;
  let lastCompleted = null;
  while (state.storyStep < STORY_MISSIONS.length) {
    const cur = STORY_MISSIONS[state.storyStep];
    const satisfied =
      !!state.storyFlags[cur.event] ||
      (cur.event === 'collect_key' && (countItem(BLOCK.RIFT_KEY) > 0 || state.portalActivated)) ||
      (cur.event === 'activate_portal' && state.portalActivated) ||
      (cur.event === 'enter_sanctum' && state.dimension === 'sanctum') ||
      (cur.event === 'solve_citadel_puzzle' && countItem(BLOCK.CRYO_CORE) > 0) ||
      (cur.event === 'dive_abyss_vault' && countItem(BLOCK.ABYSS_PEARL) > 0);
    if (!satisfied) break;
    lastCompleted = cur;
    state.storyStep++;
    advanced = true;
    grantXP(cur.xp, true);
  }

  if (advanced && lastCompleted) {
    triggerHaptic([16, 28, 34]);
    if (typeof sfx !== 'undefined') {
      if (state.storyStep >= STORY_MISSIONS.length) sfx.wishingChime();
      else sfx.achievement();
    }
    triggerCinematic(lastCompleted.completeTag, lastCompleted.completeTitle, lastCompleted.completeLine, 5600);
    if (state.storyStep === 1) {
      spawnStoryStalker();
      showToast('Crypt Stalker spotted outside the Palace! Follow the Gold Map Arrow!');
    } else if (state.storyStep === 8) {
      spawnStoryWraith();
      showToast('Frost Wraith awakened at the Ice Citadel!');
    } else if (state.storyStep === 11) {
      spawnVoidTitanBoss();
      showToast('THE 2-PHASE VOID TITAN HAS DESCENDED!');
    } else if (state.storyStep >= STORY_MISSIONS.length) {
      addItemToInventory(BLOCK.HOVERBIKE_SPAWNER, 1, false);
      addItemToInventory(BLOCK.MINISUB_SPAWNER, 1, false);
    }
    if (!fromRemote && typeof window !== 'undefined' && window.onLocalStorySync) {
      window.onLocalStorySync(evName, state.storyStep, state.portalActivated);
    }
    if (typeof updateMissionHud === 'function') updateMissionHud();
    if (typeof renderMysteryJournal === 'function') renderMysteryJournal();
    if (typeof renderMinimap === 'function' && state.showMinimap) renderMinimap();
  }
  return advanced;
}

function updateMissionHud() {
  const card = document.getElementById('mission-hud');
  if (!card) return;
  if (!state.started || state.gameStyle !== 'story') {
    if (card.style.display !== 'none') card.style.display = 'none';
    return;
  }
  if (card.style.display !== 'flex') card.style.display = 'flex';
  const badge = document.getElementById('mission-step-badge');
  const titleEl = document.getElementById('mission-title');
  const instEl = document.getElementById('mission-inst');
  const arrowEl = document.getElementById('mission-nav-arrow');
  const distEl = document.getElementById('mission-dist');
  const setTxt = (el, val) => { if (el && el.textContent !== val) el.textContent = val; };
  const m = getActiveStoryMission();
  if (!m) {
    setTxt(badge, 'CAMPAIGN COMPLETE · FREE ROAM');
    setTxt(titleEl, `👑 All ${STORY_MISSIONS.length} Story Missions Solved!`);
    setTxt(instEl, 'Open World Atlas [J] to Fast-Travel or explore all 10 Chronicles.');
    if (arrowEl) {
      if (arrowEl.textContent !== '★') arrowEl.textContent = '★';
      if (arrowEl.style.transform !== 'rotate(0deg)') arrowEl.style.transform = 'rotate(0deg)';
    }
    setTxt(distEl, 'DONE');
    return;
  }
  const nav = getStoryRelativeArrow(m.tx, m.tz);
  setTxt(badge, m.tag);
  setTxt(titleEl, m.title);
  setTxt(instEl, m.instruction);
  if (arrowEl) {
    if (arrowEl.textContent !== '▲') arrowEl.textContent = '▲';
    const rot = `rotate(${Math.round(nav.deg)}deg)`;
    if (arrowEl.style.transform !== rot) arrowEl.style.transform = rot;
  }
  setTxt(distEl, `${Math.round(nav.dist)}m`);
}

function syncLevelStats() {
  state.xp = Math.max(0, Math.floor(state.xp || 0));
  state.level = Math.floor(state.xp / 100);
  state.peakLevel = Math.max(state.peakLevel || 0, state.level);
  player.maxHp = 20 + Math.min(10, Math.floor(state.peakLevel / 3) * 2);
  if (player.hp > player.maxHp) player.hp = player.maxHp;
}

function grantXP(amount, silent = false) {
  if (!amount || amount <= 0) return;
  const prevLv = Math.floor(state.xp / 100);
  state.xp += Math.round(amount);
  syncLevelStats();
  if (state.level > prevLv) {
    player.hp = Math.min(player.maxHp, player.hp + 4);
    sfx.levelUp();
    triggerHaptic([18, 30, 28]);
    if (!silent) {
      showBannerPopup('LEVEL UP!', `Level ${state.level} Reached`, `Mining +${Math.min(80, state.peakLevel * 8)}% · Max HP ${player.maxHp}`);
    }
  }
  if (typeof renderVitals === 'function') renderVitals();
}

function unlockAchievement(id) {
  if (!id || state.achievements[id]) return false;
  const def = ACHIEVEMENT_DEFS.find(a => a.id === id);
  if (!def) return false;
  state.achievements[id] = Date.now();
  sfx.achievement();
  triggerHaptic([15, 25, 25]);
  showBannerPopup('ACHIEVEMENT UNLOCKED', `${def.icon} ${def.title}`, `${def.desc} (+${def.xp} XP)`);
  grantXP(def.xp, true);
  return true;
}

function computePlayerArmor() {
  let best = 0;
  for (let i = 0; i < 36; i++) {
    const it = state.inventory[i];
    if (it && ITEM_DEF[it.id] && ITEM_DEF[it.id].armorVal) {
      best = Math.max(best, ITEM_DEF[it.id].armorVal);
    }
  }
  player.armor = best;
  const lbl = document.getElementById('armor-stat-label');
  if (lbl) lbl.textContent = `Armor: ${best} / 20`;
}

function initStarterInventory() {
  state.inventory.fill(null);
  const starter = [
    { id: BLOCK.STONE_PICKAXE, count: 1 }, { id: BLOCK.IRON_SWORD, count: 1 },
    { id: BLOCK.GRAPPLING_HOOK, count: 1 }, { id: BLOCK.BOW, count: 1 },
    { id: BLOCK.AEGIS_SHIELD, count: 1 }, { id: BLOCK.GRASS, count: 32 },
    { id: BLOCK.PLANKS, count: 32 }, { id: BLOCK.TORCH, count: 16 },
    { id: BLOCK.APPLE, count: 8 }, { id: BLOCK.FISHING_ROD, count: 1 },
    { id: BLOCK.GLIDER_WINGS, count: 1 }, { id: BLOCK.GLASS, count: 16 },
    { id: BLOCK.TNT, count: 6 }, { id: BLOCK.ARROW, count: 24 },
    { id: BLOCK.CHEST, count: 1 }, { id: BLOCK.DOOR_CLOSED, count: 2 },
    { id: BLOCK.BED, count: 1 }, { id: BLOCK.COAL, count: 12 }
  ];
  starter.forEach((it, i) => state.inventory[i] = { ...it });
}

function spawnDamagePopup(wx, wy, wz, text, isCrit = false) {
  const wrap = document.getElementById('dmg-popups');
  if (!wrap || typeof camera === 'undefined' || typeof _sunProj === 'undefined') return;
  _sunProj.set(wx, wy, wz).project(camera);
  if (_sunProj.z > 1 || _sunProj.z < -1) return;
  const sx = (_sunProj.x * 0.5 + 0.5) * window.innerWidth;
  const sy = (-_sunProj.y * 0.5 + 0.5) * window.innerHeight;
  while (wrap.children.length >= 7) wrap.removeChild(wrap.firstChild);
  const el = document.createElement('div');
  el.className = 'dmg-pop' + (isCrit ? ' crit' : '');
  el.textContent = text;
  el.style.left = `${Math.round(sx)}px`;
  el.style.top = `${Math.round(sy)}px`;
  wrap.appendChild(el);
  setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 850);
  const ch = document.getElementById('crosshair');
  if (ch) {
    ch.classList.add('hit');
    setTimeout(() => ch.classList.remove('hit'), 120);
  }
}

function spawnLootChip(text) {
  const wrap = document.getElementById('loot-chips');
  if (!wrap) return;
  const div = document.createElement('div');
  div.className = 'loot-chip';
  div.textContent = text;
  wrap.appendChild(div);
  setTimeout(() => div.remove(), 1600);
}

function canFitItem(id, count = 1) {
  if (!id || count <= 0) return true;
  const isTool = ITEM_DEF[id] && (ITEM_DEF[id].toolType || ITEM_DEF[id].armorVal);
  const maxStack = isTool ? 1 : 64;
  let room = 0;
  for (let i = 0; i < 36; i++) {
    const slot = state.inventory[i];
    if (!slot) room += maxStack;
    else if (!isTool && slot.id === id && slot.count < 64) room += (64 - slot.count);
    if (room >= count) return true;
  }
  return false;
}

function addItemToInventory(id, count = 1, silent = false) {
  if (!id || count <= 0) return false;
  const origCount = count;
  const isTool = ITEM_DEF[id] && (ITEM_DEF[id].toolType || ITEM_DEF[id].armorVal);
  const maxStack = isTool ? 1 : 64;
  if (!isTool) {
    for (let i = 0; i < 36; i++) {
      if (state.inventory[i] && state.inventory[i].id === id && state.inventory[i].count < 64) {
        const add = Math.min(64 - state.inventory[i].count, count);
        state.inventory[i].count += add; count -= add;
        if (count <= 0) {
          if (!silent && ITEM_DEF[id]) spawnLootChip(`+${origCount} ${ITEM_DEF[id].name}`);
          computePlayerArmor(); renderHotbar(); return true;
        }
      }
    }
  }
  for (let i = 0; i < 36; i++) {
    if (!state.inventory[i]) {
      state.inventory[i] = { id, count: Math.min(maxStack, count) };
      count -= state.inventory[i].count;
      if (count <= 0) {
        if (!silent && ITEM_DEF[id]) spawnLootChip(`+${origCount} ${ITEM_DEF[id].name}`);
        computePlayerArmor(); renderHotbar(); return true;
      }
    }
  }
  computePlayerArmor(); renderHotbar();
  const added = origCount - count;
  if (added > 0 && !silent && ITEM_DEF[id]) spawnLootChip(`+${added} ${ITEM_DEF[id].name}`);
  if (count > 0 && state.world && typeof spawnDroppedItem === 'function') {
    spawnDroppedItem(player.x, player.y + 1.1, player.z, id, count, 0.85);
    if (!silent) showToast('Backpack full — dropped overflow items!');
  }
  return added > 0;
}

function countItem(id) {
  let total = 0;
  for (let i = 0; i < 36; i++) if (state.inventory[i] && state.inventory[i].id === id) total += state.inventory[i].count;
  return total;
}

function consumeItem(id, amount) {
  let rem = amount;
  for (let i = 0; i < 36 && rem > 0; i++) {
    const slot = state.inventory[i];
    if (slot && slot.id === id) {
      const take = Math.min(slot.count, rem);
      slot.count -= take; rem -= take;
      if (slot.count <= 0) state.inventory[i] = null;
    }
  }
  computePlayerArmor(); renderHotbar();
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}
