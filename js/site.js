'use strict';

(function initRealcraftPortal() {
  const WORLDS_INDEX_KEY = 'realcraft_worlds_v2';
  const WORLD_DATA_PREFIX = 'realcraft_world_';
  const VALID_MODES = new Set(['survival', 'creative']);
  const VALID_STYLES = new Set(['story', 'free']);
  const VALID_DIMS = new Set(['overworld', 'nether', 'sanctum']);

  function escapeHtml(val) {
    return String(val === undefined || val === null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  let siteNoticeTimer = null;
  function showSiteNotice(msg, isError = false) {
    let el = document.getElementById('site-import-notice');
    if (!el) {
      el = document.createElement('div');
      el.id = 'site-import-notice';
      el.setAttribute('role', 'status');
      el.style.cssText = 'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:9999;padding:10px 18px;border-radius:10px;font:600 13px/1.3 Inter,sans-serif;box-shadow:0 12px 28px rgba(0,0,0,0.45);transition:opacity 0.2s ease;max-width:90vw;';
      document.body.appendChild(el);
    }
    el.style.background = isError ? '#7f1d1d' : '#065f46';
    el.style.color = isError ? '#fee2e2' : '#d1fae5';
    el.style.border = isError ? '1px solid #f87171' : '1px solid #34d399';
    el.textContent = msg;
    el.style.opacity = '1';
    clearTimeout(siteNoticeTimer);
    siteNoticeTimer = setTimeout(() => { el.style.opacity = '0'; }, 3600);
  }

  function sanitizeSiteImportedWorld(parsed) {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { error: 'File must contain a valid JSON object.' };
    }
    const hasSeed = parsed.seed !== undefined && parsed.seed !== null && parsed.seed !== '';
    const hasInv = Array.isArray(parsed.inventory);
    if (!hasSeed && !hasInv) {
      return { error: 'Not a valid REALCRAFT save (missing seed or inventory).' };
    }
    let seed = 4096;
    if (hasSeed) {
      const nSeed = Number(parsed.seed);
      if (!Number.isFinite(nSeed)) return { error: 'Invalid seed value (must be a finite integer).' };
      seed = Math.trunc(Math.max(-2147483647, Math.min(2147483647, nSeed)));
    }
    const mode = (typeof parsed.mode === 'string' && VALID_MODES.has(parsed.mode)) ? parsed.mode : 'survival';
    const gameStyle = (typeof parsed.gameStyle === 'string' && VALID_STYLES.has(parsed.gameStyle))
      ? parsed.gameStyle
      : (mode === 'creative' ? 'free' : 'story');
    const dimension = (typeof parsed.dimension === 'string' && VALID_DIMS.has(parsed.dimension)) ? parsed.dimension : 'overworld';
    const worldName = (typeof parsed.worldName === 'string'
      ? parsed.worldName.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 32)
      : '') || ('Imported ' + seed);
    const rawDay = parsed.dayCount !== undefined ? Number(parsed.dayCount) : 1;
    const dayCount = Number.isFinite(rawDay) ? Math.max(1, Math.min(999999, Math.trunc(rawDay))) : 1;
    const rawXp = parsed.xp !== undefined ? Number(parsed.xp) : 0;
    const xp = Number.isFinite(rawXp) ? Math.max(0, Math.min(10000000, Math.trunc(rawXp))) : 0;
    const rawStep = parsed.storyStep !== undefined ? Number(parsed.storyStep) : 0;
    const storyStep = Number.isFinite(rawStep) ? Math.max(0, Math.min(12, Math.trunc(rawStep))) : 0;

    return {
      data: Object.assign({}, parsed, {
        seed, mode, gameStyle, dimension, worldName, dayCount, xp, storyStep
      })
    };
  }

  /* =========================================================================
     1. NAVBAR SCROLL MORPH & SCROLL-REVEAL CHOREOGRAPHY
     ========================================================================= */
  const navWrap = document.getElementById('nav-wrap');
  window.addEventListener('scroll', () => {
    if (navWrap) navWrap.classList.toggle('scrolled', window.scrollY > 28);
  }, { passive: true });

  const revealEls = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window && revealEls.length > 0) {
    const revObs = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          en.target.classList.add('revealed');
          revObs.unobserve(en.target);
        }
      });
    }, { threshold: 0.12 });
    revealEls.forEach((el) => revObs.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('revealed'));
  }

  /* =========================================================================
     2. SAVED WORLDS MANAGER (MULTI-SLOT + LEGACY MIGRATION + JSON I/O)
     ========================================================================= */
  function readSavedWorlds() {
    try {
      const raw = localStorage.getItem(WORLDS_INDEX_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      }
      const legacy = localStorage.getItem('realcraft_save') || localStorage.getItem('voxelcraft4k_save');
      if (legacy) {
        const s = JSON.parse(legacy);
        const meta = {
          id: 'legacy_realm',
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
        localStorage.setItem(WORLD_DATA_PREFIX + meta.id, legacy);
        localStorage.setItem(WORLDS_INDEX_KEY, JSON.stringify([meta]));
        return [meta];
      }
    } catch (_) {}
    return [];
  }

  function exportWorldFromSite(worldId, fallbackName) {
    try {
      const raw = localStorage.getItem(WORLD_DATA_PREFIX + worldId) || localStorage.getItem('realcraft_save');
      if (!raw) return;
      const safe = String(fallbackName || 'realcraft_world').replace(/[^a-zA-Z0-9_-]/g, '_');
      const blob = new Blob([raw], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = safe + '.realcraft.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (_) {}
  }

  function deleteWorldFromSite(worldId) {
    try {
      const next = readSavedWorlds().filter((w) => w.id !== worldId);
      localStorage.setItem(WORLDS_INDEX_KEY, JSON.stringify(next));
      localStorage.removeItem(WORLD_DATA_PREFIX + worldId);
      if (next.length === 0) localStorage.removeItem('realcraft_save');
      renderSavedWorldsGrid();
    } catch (_) {}
  }

  function renderSavedWorldsGrid() {
    const grid = document.getElementById('site-worlds-grid');
    const resumeBtn = document.getElementById('site-resume-btn');
    const worlds = readSavedWorlds();
    if (resumeBtn) {
      if (worlds.length > 0) {
        resumeBtn.style.display = 'inline-flex';
        resumeBtn.href = 'play.html?autoplay=1&load=1&worldId=' + encodeURIComponent(worlds[0].id);
      } else {
        resumeBtn.style.display = 'none';
      }
    }
    if (!grid) return;
    grid.innerHTML = '';
    if (worlds.length === 0) {
      grid.innerHTML =
        '<div class="world-empty-card">' +
          '<div><strong>No Saved Realms Found in This Browser</strong>' +
          '<p>Launch a world to enable automatic 60-second saves, or import an existing <code>.realcraft.json</code> backup from another device.</p></div>' +
          '<a class="btn-nav-play" href="play.html?autoplay=1">Create First Realm →</a>' +
        '</div>';
      return;
    }
    worlds.forEach((w) => {
      const card = document.createElement('article');
      card.className = 'world-card';
      const dt = w.updatedAt ? new Date(w.updatedAt).toLocaleDateString() : 'Saved';
      const dimLabel = w.dimension === 'nether' ? 'NETHER' : (w.dimension === 'sanctum' ? 'ECHO SANCTUM' : 'OVERWORLD');
      const safeStep = Number.isFinite(Number(w.storyStep)) ? Math.max(0, Math.min(12, Math.trunc(Number(w.storyStep)))) : 0;
      const styleLabel = w.gameStyle === 'free' ? 'FREE' : ('STORY ' + safeStep + '/12');
      const safeName = escapeHtml(w.name || 'Royal Realm');
      const safeSeed = escapeHtml(Number.isFinite(Number(w.seed)) ? Math.trunc(Number(w.seed)) : 4096);
      const safeMode = escapeHtml((w.mode === 'creative' ? 'creative' : 'survival').toUpperCase());
      const safeLevel = escapeHtml(Number.isFinite(Number(w.level)) ? Math.max(0, Math.trunc(Number(w.level))) : 0);
      const safeDay = escapeHtml(Number.isFinite(Number(w.dayCount)) ? Math.max(1, Math.trunc(Number(w.dayCount))) : 1);
      const safeDt = escapeHtml(dt);
      const safeIdParam = encodeURIComponent(String(w.id || ''));
      card.innerHTML =
        '<div class="world-card-top">' +
          '<div><h4>' + safeName + '</h4>' +
          '<span class="world-meta">SEED ' + safeSeed + ' · ' + escapeHtml(styleLabel) + ' · ' + safeMode + ' · ' + escapeHtml(dimLabel) + '</span></div>' +
          '<span class="world-lvl-pill">LVL ' + safeLevel + '</span>' +
        '</div>' +
        '<div class="world-card-stats">Day ' + safeDay + ' · Last played ' + safeDt + '</div>' +
        '<div class="world-card-actions">' +
          '<a class="world-btn-play" href="play.html?autoplay=1&amp;load=1&amp;worldId=' + safeIdParam + '">Continue Realm →</a>' +
          '<button class="world-btn-sub" type="button" data-act="export">Export</button>' +
          '<button class="world-btn-del" type="button" data-act="delete" title="Delete World">✕</button>' +
        '</div>';
      card.querySelector('[data-act="export"]').addEventListener('click', () => exportWorldFromSite(w.id, w.name));
      card.querySelector('[data-act="delete"]').addEventListener('click', () => deleteWorldFromSite(w.id));
      grid.appendChild(card);
    });
  }

  const impBtn = document.getElementById('site-import-btn');
  const impInp = document.getElementById('site-import-input');
  if (impBtn && impInp) {
    impBtn.addEventListener('click', () => impInp.click());
    impInp.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) {
        showSiteNotice('Import failed: World file exceeds 5 MB limit.', true);
        impInp.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || ''));
          const res = sanitizeSiteImportedWorld(parsed);
          if (res.error || !res.data) {
            showSiteNotice('Import failed: ' + (res.error || 'Invalid save file.'), true);
          } else {
            const clean = res.data;
            const id = 'w_' + Date.now().toString(36);
            clean.worldId = id;
            localStorage.setItem(WORLD_DATA_PREFIX + id, JSON.stringify(clean));
            const list = readSavedWorlds();
            list.unshift({
              id, name: clean.worldName, seed: clean.seed, mode: clean.mode,
              gameStyle: clean.gameStyle, storyStep: clean.storyStep,
              dayCount: clean.dayCount, level: Math.floor(clean.xp / 100),
              dimension: clean.dimension, updatedAt: Date.now()
            });
            const kept = list.slice(0, 12);
            list.slice(12).forEach((old) => localStorage.removeItem(WORLD_DATA_PREFIX + old.id));
            localStorage.setItem(WORLDS_INDEX_KEY, JSON.stringify(kept));
            renderSavedWorldsGrid();
            showSiteNotice('Imported realm "' + clean.worldName + '"!', false);
          }
        } catch (_) {
          showSiteNotice('Import failed: File is not valid JSON.', true);
        }
        impInp.value = '';
      };
      reader.onerror = () => {
        showSiteNotice('Import failed: Could not read file.', true);
        impInp.value = '';
      };
      reader.readAsText(file);
    });
  }
  renderSavedWorldsGrid();

  /* =========================================================================
     3. SEED COPY BUTTONS & TACTILE LAUNCHPAD CONFIGURATOR
     ========================================================================= */
  document.querySelectorAll('.seed-copy-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const seed = btn.dataset.seed || '4096';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(seed).catch(() => {});
      }
      const prev = btn.textContent;
      btn.textContent = 'COPIED';
      setTimeout(() => { btn.textContent = prev; }, 1300);
    });
  });

  document.querySelectorAll('.pad-pills').forEach((group) => {
    const targetId = group.dataset.target;
    const hidden = targetId ? document.getElementById(targetId) : null;
    group.querySelectorAll('.pad-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        group.querySelectorAll('.pad-pill').forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        if (hidden) hidden.value = pill.dataset.value || '';
      });
    });
  });

  const randSeedBtn = document.getElementById('pad-rand-seed');
  const launchSeedInp = document.getElementById('launch-seed');
  if (randSeedBtn && launchSeedInp) {
    randSeedBtn.addEventListener('click', () => {
      launchSeedInp.value = String(Math.floor(1000 + Math.random() * 90000));
    });
  }

  /* =========================================================================
     4. INTERACTIVE SHOWCASE CHAPTER THEATRE + LIVE CANVAS BLUEPRINT ART
     ========================================================================= */
  const CHAPTERS = {
    vehicles: {
      tag: '5 VEHICLES, AMPHIBIOUS HOVERBIKE & DEEP-SEA MINI-SUB',
      visualTag: 'GARAGE // GT-SUPER · HOVERBIKE · MINI-SUB · CHOPPER',
      title: 'Drive, Hover, Dive & Rule the Skies',
      desc: 'Drift the GT-Super leaving tire skid-marks, glide seamlessly over land and ocean on the Neon Hoverbike, dive underwater with infinite oxygen in the Deep-Sea Mini-Sub, fly the Royal Chopper, and custom-paint or Stage-III tune your fleet with [U].',
      metrics: [
        { label: 'Stage-III Tuned Top Speed', val: '215 KM/H', pct: 98 },
        { label: 'Deep-Sea Mini-Sub Oxygen', val: 'INFINITE O₂', pct: 100 },
        { label: 'Garage Paint & Camera Views', val: '6 PAINTS · 3 CAMS', pct: 100 }
      ],
      chips: ['Neon Hoverbike', 'Deep-Sea Mini-Sub', 'GT-Super Skid-Marks', 'Royal Chopper', 'Garage Tuning [U]', 'Jetpack Mk.II'],
      ctaText: 'Spawn at the Royal Garage →',
      ctaHref: 'play.html?autoplay=1&seed=4096'
    },
    combat: {
      tag: 'COMBAT 2.0: PERFECT PARRY, TACTICAL DASH & 2-PHASE BOSS',
      visualTag: 'COMBAT // AEGIS PARRY · DASH · TURRET · VOID TITAN',
      title: 'Reflect Bolts, Dash-Dodge & Shatter Boss Shields',
      desc: 'Time a Right-Click with the Royal Aegis Shield to Perfect-Parry melee hits and reflect hostile projectiles right back! Chain Tactical Dashes [Ctrl], deploy auto-targeting Sentinel Laser Turrets, and shatter the 2-Phase Void Titan’s Aegis barrier.',
      metrics: [
        { label: 'Royal Aegis Perfect Parry', val: 'REFLECT + SHOCK', pct: 100 },
        { label: 'Sentinel Crystal Ward Turret', val: 'AUTO-LASER', pct: 94 },
        { label: '2-Phase Void Titan Finale', val: '220 HP · +350 XP', pct: 100 }
      ],
      chips: ['Royal Aegis Shield', 'Perfect Parry Reflect', 'Tactical Dash [Ctrl]', '3D Damage Popups', 'Sentinel Turrets', '2-Phase Void Titan'],
      ctaText: 'Enter Survival Combat →',
      ctaHref: 'play.html?autoplay=1&mode=survival'
    },
    landmarks: {
      tag: '12-MISSION ACT I & II CAMPAIGN + INTERACTIVE WORLD ATLAS',
      visualTag: 'ATLAS // ICE CITADEL · ABYSS VAULT · ECHO SANCTUM',
      title: 'Conquer Acts I & II + Instant World Atlas Fast-Travel',
      desc: 'Open the Full-Screen Interactive World Atlas [J] to pan/zoom across 7 biomes (including Cherry Grove & Volcanic Badlands) and 1-click Fast-Travel to 8 landmarks. Unseal the Sub-Zero Ice Citadel, recover the Abyssal Pearl, and awaken the Heart of Echo!',
      metrics: [
        { label: 'Act I & Act II Story Campaign', val: '12 MISSIONS', pct: 100 },
        { label: 'Full-Screen World Atlas [J]', val: 'PAN · PIN · WARP', pct: 100 },
        { label: 'Biomes & Secret Chronicles', val: '7 BIOMES · 10 LORE', pct: 98 }
      ],
      chips: ['World Atlas [J]', '1-Click Fast-Travel', 'Sub-Zero Ice Citadel', 'Abyssal Pearl Vault', 'Cherry Grove Biome', 'Volcanic Badlands'],
      ctaText: 'Start 12-Mission Campaign →',
      ctaHref: 'play.html?autoplay=1&mode=story'
    },
    rpg: {
      tag: 'FARMING, FISHING, GAMEPAD API & CO-OP MULTIPLAYER 2.0',
      visualTag: 'SURVIVAL // FISHING · ELIXIRS · GAMEPAD · CO-OP 2.0',
      title: 'Harvest, Fish, Brew Elixirs & Team Up in Co-op 2.0',
      desc: 'Cast a 3D Fishing Rod for treasure & salmon, harvest Golden Wheat, brew Swiftness/Night-Vision Elixirs, survive crimson Blood Moon sieges, play with Xbox/PlayStation controllers, and coordinate with Co-op Chat [T], 3D Waypoint Pings [Y] & shared Story sync!',
      metrics: [
        { label: 'Crafting & Smelting Catalog', val: '53 RECIPES', pct: 96 },
        { label: 'Input Ecosystem Support', val: 'PC · TOUCH · GAMEPAD', pct: 100 },
        { label: 'Co-op 2.0 Room Sync', val: 'CHAT · PING · STORY', pct: 100 }
      ],
      chips: ['3D Fishing Rod', 'Wheat Farming', 'Blood Moon Siege', 'Xbox / PS5 Gamepad', '3D Waypoint Ping [Y]', 'Co-op Chat [T]'],
      ctaText: 'Open Creative Studio Mode →',
      ctaHref: 'play.html?autoplay=1&mode=creative'
    }
  };

  let activeChapter = 'vehicles';

  function renderChapterPanel(key) {
    const data = CHAPTERS[key];
    if (!data) return;
    activeChapter = key;
    document.querySelectorAll('.chapter-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.chapter === key);
    });
    const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setTxt('stage-tag', data.tag);
    setTxt('stage-visual-tag', data.visualTag);
    setTxt('stage-title', data.title);
    setTxt('stage-desc', data.desc);
    const cta = document.getElementById('stage-cta');
    if (cta) { cta.textContent = data.ctaText; cta.href = data.ctaHref; }

    const metricsEl = document.getElementById('stage-metrics');
    if (metricsEl) {
      metricsEl.innerHTML = data.metrics.map((m) =>
        '<div class="metric-row">' +
          '<div class="metric-head"><span>' + m.label + '</span><span style="color:#4ade80;">' + m.val + '</span></div>' +
          '<div class="metric-track"><div class="metric-fill" style="width:' + m.pct + '%;"></div></div>' +
        '</div>'
      ).join('');
    }
    const chipsEl = document.getElementById('stage-chips');
    if (chipsEl) {
      chipsEl.innerHTML = data.chips.map((c) => '<span class="stage-chip">' + c + '</span>').join('');
    }
  }

  document.querySelectorAll('.chapter-btn').forEach((btn) => {
    btn.addEventListener('click', () => renderChapterPanel(btn.dataset.chapter));
  });
  renderChapterPanel('vehicles');

  /* Animated Blueprint Visualizer inside Showcase Theatre */
  function initTheatreCanvas() {
    const canvas = document.getElementById('theatre-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let visible = true;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((es) => { visible = es[0].isIntersecting; }, { threshold: 0.05 }).observe(canvas);
    }

    let t = 0, lastDrawAt = performance.now();
    function draw(now) {
      requestAnimationFrame(draw);
      const ts = typeof now === 'number' ? now : performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastDrawAt) / 1000));
      lastDrawAt = ts;
      if (!visible) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || 420;
      const h = canvas.clientHeight || 320;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      t += dt * 1.2;

      /* Deep Tech Backdrop + Grid */
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#09111c');
      bg.addColorStop(1, '#06080e');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < w; gx += 28) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
      }
      for (let gy = 0; gy < h; gy += 28) {
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
      }

      if (activeChapter === 'vehicles') {
        /* Speeding Voxel Road + GT-Super + Hovering Chopper */
        const roadY = h * 0.74;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.fillRect(0, roadY, w, h - roadY);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, roadY); ctx.lineTo(w, roadY); ctx.stroke();

        /* Speed lines */
        ctx.fillStyle = 'rgba(250, 204, 21, 0.55)';
        for (let i = 0; i < 6; i++) {
          const lx = ((i * 88 - t * 210) % (w + 90) + (w + 90)) % (w + 90) - 45;
          ctx.fillRect(lx, roadY + 26, 38, 4);
        }

        /* GT-Super Silhouette + Nitro Flame */
        const cx = w * 0.44, cy = roadY - 24 + Math.sin(t * 7) * 1.4;
        const flameLen = 28 + Math.sin(t * 24) * 10;
        const fg = ctx.createLinearGradient(cx - 58 - flameLen, cy, cx - 52, cy);
        fg.addColorStop(0, 'rgba(56, 189, 248, 0)');
        fg.addColorStop(0.6, '#38bdf8');
        fg.addColorStop(1, '#ffffff');
        ctx.fillStyle = fg;
        ctx.fillRect(cx - 58 - flameLen, cy + 8, flameLen, 9);

        ctx.fillStyle = '#ef4444';
        ctx.fillRect(cx - 56, cy, 114, 20);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(cx - 28, cy - 14, 58, 15);
        ctx.fillStyle = '#7dd3fc';
        ctx.fillRect(cx + 8, cy - 11, 18, 10);
        ctx.fillStyle = '#0f172a';
        ctx.beginPath(); ctx.arc(cx - 32, cy + 20, 11, 0, Math.PI * 2); ctx.arc(cx + 34, cy + 20, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.fillRect(cx + 54, cy + 4, 6, 6);

        /* Hovering Chopper Above */
        const hx = w * 0.64 + Math.sin(t * 1.2) * 18, hy = h * 0.34 + Math.cos(t * 2.1) * 7;
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(hx - 28, hy, 54, 22);
        ctx.fillRect(hx - 64, hy + 6, 38, 8);
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(hx + 4, hy + 4, 18, 12);
        const bladeW = 48 + Math.sin(t * 26) * 38;
        ctx.fillStyle = '#fde047';
        ctx.fillRect(hx - bladeW, hy - 8, bladeW * 2, 3);
      } else if (activeChapter === 'combat') {
        /* Storm Trident + Lightning Arc + Boss Target Lock */
        const cx = w * 0.5, cy = h * 0.52;
        const pulse = 52 + Math.sin(t * 3) * 8;
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(cx, cy, pulse, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, pulse + 28, t, t + Math.PI * 1.3); ctx.stroke();

        /* Lightning Bolt */
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(cx + 70, 26);
        ctx.lineTo(cx + 36, 90 + Math.sin(t * 9) * 6);
        ctx.lineTo(cx + 58, 114);
        ctx.lineTo(cx + 12, cy - 12);
        ctx.stroke();
        ctx.shadowBlur = 0;

        /* 3D Isometric Sword / Trident Emblem */
        ctx.save();
        ctx.translate(cx - 24, cy + 8);
        ctx.rotate(-0.62 + Math.sin(t * 2.2) * 0.08);
        ctx.fillStyle = '#0ea5e9';
        ctx.fillRect(-5, -66, 10, 118);
        ctx.fillStyle = '#7dd3fc';
        ctx.fillRect(-24, -76, 8, 32);
        ctx.fillRect(16, -76, 8, 32);
        ctx.fillRect(-24, -50, 48, 8);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(-10, 26, 20, 8);
        ctx.restore();
      } else if (activeChapter === 'landmarks') {
        /* Multi-altitude World Cross-Section: Sky Island -> Pyramid -> Ocean Shipwreck */
        const seaY = h * 0.66;
        ctx.fillStyle = 'rgba(14, 165, 233, 0.25)';
        ctx.fillRect(0, seaY, w, h - seaY);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 12) {
          const y = seaY + Math.sin(x * 0.04 + t * 2.5) * 3;
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();

        /* Floating Sky Island Top-Left */
        const iy = h * 0.28 + Math.sin(t * 1.8) * 6;
        ctx.fillStyle = '#22c55e'; ctx.fillRect(w * 0.16, iy, 96, 12);
        ctx.fillStyle = '#7c4d2b'; ctx.fillRect(w * 0.16 + 10, iy + 12, 76, 12);
        ctx.fillStyle = '#64748b'; ctx.fillRect(w * 0.16 + 24, iy + 24, 48, 14);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.72)'; ctx.fillRect(w * 0.16 + 76, iy + 12, 10, seaY - iy - 12);

        /* Desert Pyramid Mid-Right */
        const px = w * 0.66, py = seaY;
        ctx.fillStyle = '#eab308';
        for (let step = 0; step < 5; step++) {
          const bw = 112 - step * 20;
          ctx.fillRect(px - bw / 2, py - (step + 1) * 14, bw, 14);
        }

        /* Sunken Shipwreck + Rising Bubbles */
        ctx.fillStyle = '#92400e';
        ctx.fillRect(w * 0.28, h * 0.84, 72, 16);
        ctx.fillRect(w * 0.28 + 32, h * 0.72, 6, 20);
        ctx.strokeStyle = '#bae6fd';
        for (let b = 0; b < 5; b++) {
          const by = h * 0.84 - ((t * 32 + b * 24) % 58);
          ctx.beginPath(); ctx.arc(w * 0.34 + Math.sin(t * 3 + b) * 6, by, 3, 0, Math.PI * 2); ctx.stroke();
        }
      } else {
        /* LAN Co-op Sync Constellation + XP Orbitals */
        const cx = w * 0.5, cy = h * 0.52;
        const nodes = [
          { x: cx, y: cy, col: '#4ade80', label: 'HOST' },
          { x: cx - 108, y: cy - 42, col: '#38bdf8', label: 'P2' },
          { x: cx + 108, y: cy - 28, col: '#f59e0b', label: 'P3' },
          { x: cx - 54, y: cy + 72, col: '#e879f9', label: 'P4' }
        ];
        nodes.slice(1).forEach((n, idx) => {
          ctx.strokeStyle = 'rgba(74, 222, 128, 0.32)';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(n.x, n.y); ctx.stroke();
          const prog = (t * 0.7 + idx * 0.33) % 1;
          const px = cx + (n.x - cx) * prog, py = cy + (n.y - cy) * prog;
          ctx.fillStyle = '#fde047';
          ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fill();
        });
        nodes.forEach((n) => {
          ctx.fillStyle = '#0f172a';
          ctx.strokeStyle = n.col;
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(n.x, n.y, 20, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 10px JetBrains Mono, monospace';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(n.label, n.x, n.y);
        });
      }
    }
    draw();
  }
  initTheatreCanvas();

  /* =========================================================================
     5. DRAGGABLE 4K PBR vs. ANIME CEL SHADER COMPARISON SLIDER
     ========================================================================= */
  function initShaderCompare() {
    const wrap = document.getElementById('shader-compare');
    const canvas = document.getElementById('shader-compare-canvas');
    const divider = document.getElementById('compare-divider');
    const knob = document.getElementById('compare-knob');
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let split = 0.5;
    let dragging = false;

    function drawSide(w, h, anime) {
      /* Sky */
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
      if (anime) {
        sky.addColorStop(0, '#0284c7');
        sky.addColorStop(0.55, '#38bdf8');
        sky.addColorStop(1, '#e0f2fe');
      } else {
        sky.addColorStop(0, '#0f294a');
        sky.addColorStop(0.52, '#3b6ea5');
        sky.addColorStop(0.84, '#d98a4e');
        sky.addColorStop(1, '#fde68a');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      /* Sun + Bloom */
      const sx = w * 0.76, sy = h * 0.24;
      if (!anime) {
        const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 82);
        glow.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
        glow.addColorStop(0.35, 'rgba(245, 158, 11, 0.35)');
        glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(sx, sy, 82, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = anime ? '#fffbeb' : '#fef08a';
      ctx.fillRect(sx - 16, sy - 16, 32, 32);
      if (anime) {
        ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2.5;
        ctx.strokeRect(sx - 16, sy - 16, 32, 32);
      }

      /* Clouds */
      ctx.fillStyle = anime ? '#ffffff' : 'rgba(255, 245, 230, 0.78)';
      [[w * 0.14, 34, 72, 18], [w * 0.44, 52, 58, 16]].forEach(([cx, cy, cw, ch]) => {
        ctx.fillRect(cx, cy, cw, ch);
        if (anime) { ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2; ctx.strokeRect(cx, cy, cw, ch); }
      });

      /* Distant Peaks */
      ctx.fillStyle = anime ? '#60a5fa' : '#334e6e';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.64);
      ctx.lineTo(w * 0.22, h * 0.42);
      ctx.lineTo(w * 0.44, h * 0.6);
      ctx.lineTo(w * 0.68, h * 0.38);
      ctx.lineTo(w, h * 0.62);
      ctx.lineTo(w, h); ctx.lineTo(0, h);
      ctx.closePath(); ctx.fill();

      /* Royal Palace Voxel Silhouette */
      const px = w * 0.5, baseY = h * 0.68;
      const drawBlock = (x, y, bw, bh, fill) => {
        ctx.fillStyle = fill;
        ctx.fillRect(x, y, bw, bh);
        if (anime) {
          ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2.2;
          ctx.strokeRect(x, y, bw, bh);
        } else {
          ctx.fillStyle = 'rgba(0,0,0,0.18)';
          ctx.fillRect(x + bw * 0.65, y, bw * 0.35, bh);
          ctx.fillStyle = 'rgba(255,255,255,0.14)';
          ctx.fillRect(x, y, bw, 3);
        }
      };
      drawBlock(px - 76, baseY - 82, 26, 82, anime ? '#f1f5f9' : '#cbd5e1');
      drawBlock(px + 50, baseY - 82, 26, 82, anime ? '#f1f5f9' : '#cbd5e1');
      drawBlock(px - 50, baseY - 64, 100, 64, anime ? '#ffffff' : '#e2e8f0');
      drawBlock(px - 78, baseY - 90, 30, 9, anime ? '#facc15' : '#d97706');
      drawBlock(px + 48, baseY - 90, 30, 9, anime ? '#facc15' : '#d97706');
      drawBlock(px - 52, baseY - 70, 104, 8, anime ? '#facc15' : '#d97706');
      drawBlock(px - 14, baseY - 30, 28, 30, anime ? '#92400e' : '#5c2d11');
      [-32, 22].forEach((ox) => drawBlock(px + ox, baseY - 46, 12, 16, anime ? '#38bdf8' : '#0ea5e9'));

      /* Grass + Water Foreground */
      drawBlock(0, baseY, w, 16, anime ? '#22c55e' : '#2d7a43');
      const wat = ctx.createLinearGradient(0, baseY + 16, 0, h);
      wat.addColorStop(0, anime ? '#38bdf8' : '#0c4a6e');
      wat.addColorStop(1, anime ? '#0284c7' : '#082f49');
      ctx.fillStyle = wat;
      ctx.fillRect(0, baseY + 16, w, h - baseY - 16);
      if (!anime) {
        ctx.fillStyle = 'rgba(253, 224, 71, 0.28)';
        for (let r = 0; r < 5; r++) ctx.fillRect(sx - 26 + r * 4, baseY + 24 + r * 11, 52 - r * 8, 3);
      } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.fillRect(w * 0.14, baseY + 30, 68, 4);
        ctx.fillRect(w * 0.62, baseY + 46, 86, 4);
      }
    }

    function renderCompare() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || 520;
      const h = canvas.clientHeight || 256;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const splitPx = Math.round(w * split);
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, splitPx, h); ctx.clip();
      drawSide(w, h, false);
      ctx.restore();

      ctx.save();
      ctx.beginPath(); ctx.rect(splitPx, 0, w - splitPx, h); ctx.clip();
      drawSide(w, h, true);
      ctx.restore();

      const pct = (split * 100).toFixed(2) + '%';
      if (divider) divider.style.left = pct;
      if (knob) knob.style.left = pct;
    }

    function updateFromClientX(clientX) {
      const rect = wrap.getBoundingClientRect();
      split = Math.max(0.08, Math.min(0.92, (clientX - rect.left) / Math.max(1, rect.width)));
      renderCompare();
    }

    wrap.addEventListener('pointerdown', (e) => { dragging = true; updateFromClientX(e.clientX); });
    window.addEventListener('pointermove', (e) => { if (dragging) updateFromClientX(e.clientX); });
    window.addEventListener('pointerup', () => { dragging = false; });
    window.addEventListener('pointercancel', () => { dragging = false; });
    window.addEventListener('resize', renderCompare);
    renderCompare();
  }
  initShaderCompare();

  /* =========================================================================
     6. INTERACTIVE PC & MOBILE CONTROL DECK INSPECTOR
     ========================================================================= */
  const CTRL_INFO = {
    wasd: { badge: 'MOVEMENT & STEERING', title: 'WASD Directional Control', desc: 'Walk across biomes, steer the GT-Super car, bank the Royal Chopper, or pilot the Hydro-Jet Speedboat across oceans.' },
    mouse: { badge: 'FPS PRECISION AIM', title: 'Pointer-Lock Mouse Look', desc: 'Click the 3D viewport for zero-latency FPS camera lock. Scroll wheel cycles all 9 chamfered hotbar slots.' },
    clicks: { badge: 'MINE, COMBAT & BUILD', title: 'Left-Click / Right-Click', desc: 'Left-Click mines blocks with 3D crack progress or lands 1.5x jump-crits. Right-Click places blocks, shoots bows, throws the Storm Trident, trades, or opens chests.' },
    space: { badge: 'VERTICAL MOBILITY', title: 'Spacebar Jump · Glide · Drift', desc: 'Jump, swim upward, hold mid-air to deploy Sky-Glider Wings, handbrake-drift in the GT-Super, or ascend in the Chopper.' },
    shift: { badge: 'BOOST & NITRO', title: 'Shift Sprint & Nitro Flames', desc: 'Sprint with FOV kick on foot, or ignite twin cyan nitro flames in the GT-Super car.' },
    r: { badge: 'VEHICLE BOARDING', title: 'R — Board / Exit All 5 Vehicles', desc: 'Instantly enter or dismount nearby GT-Super cars, Royal Choppers, Neon Hoverbikes, Deep-Sea Mini-Subs, or Speedboats.' },
    j: { badge: 'WORLD ATLAS & WARP', title: 'J — Full-Screen World Atlas', desc: 'Open the pannable/zoomable 2D World Atlas showing biomes, mission routes, vehicles, custom pins, and 1-click Landmark Fast-Travel.' },
    u: { badge: 'GARAGE TUNING', title: 'U / Shift+U — Paint & Engine Stage', desc: 'Cycle 6 custom neon paint presets [U] or spend Emeralds [Shift+U] to upgrade your vehicle up to Stage-III Turbo Overdrive.' },
    ctrl: { badge: 'COMBAT MOBILITY', title: 'Left Ctrl — Tactical Dash Dodge', desc: 'Burst 17.5 m/s in any movement direction with brief dodge i-frames—or tap the context Dash pill on Mobile / B on Gamepad.' },
    y: { badge: 'CO-OP TEAMWORK', title: 'Y / T — 3D Waypoint Ping & Chat', desc: 'Press Y to project a 48m 3D sky-beam ping onto any target for your Co-op squad, or press T to open the live room chat bar.' },
    v: { badge: 'CAMERA MODES', title: 'V — 1st / 3rd / Cockpit POV', desc: 'Cycle seamlessly between sculpted 3D first-person hands, third-person adventure cam, and live vehicle cockpit dash.' },
    g: { badge: 'DUAL SHADER ENGINE', title: 'G — 4K PBR / Anime Cel Toggle', desc: 'Switch the entire WebGL lighting & outline pipeline on the fly between photoreal 4K PBR Bloom and crisp Anime Cel Daylight.' },
    e: { badge: 'BACKPACK & ENCHANTS', title: 'E — 53 Recipes, Enchants & Lore', desc: 'Open the 36-slot backpack, 53 crafting/smelting recipes, 5 Arcane Enchantments, 10 Achievements, and the 12-Mission Story Journal.' },
    b: { badge: 'WORLD STUDIO', title: 'B — React 18 World Studio', desc: 'Summon the floating World Studio dock to teleport to Sky Islands, build instant 3D domes/towers with 15-step undo, or spawn vehicles.' },
    p: { badge: 'MENU, WORLDS & CO-OP', title: 'P — Settings, Saves & LAN Co-op', desc: 'Manage multi-slot saved worlds, export/import .realcraft.json backups, tune graphics, or join live LAN Co-op rooms.' },
    m_joy: { badge: '360° ANALOG PAD', title: 'Dynamic Virtual Thumbstick', desc: 'Smooth analog movement on phones and tablets. Push to the outer gold ring to engage Auto-Sprint seamlessly.' },
    m_look: { badge: 'MULTI-TOUCH CAMERA', title: 'Independent Swipe Look', desc: 'Drag anywhere on the open viewport to rotate camera smoothly while moving, mining, or jumping simultaneously.' },
    m_mine: { badge: 'TACTILE HAPTICS', title: 'MINE / Attack Button', desc: 'Ergonomic thumb-arc button with haptic vibration feedback on block break and critical melee hits.' },
    m_use: { badge: 'SMART INTERACT', title: 'USE / Place / Shoot Button', desc: 'Context-aware right-thumb button for placing blocks, opening chests, trading with villagers, or firing ranged gear.' },
    m_jump: { badge: 'FLIGHT & GLIDE', title: 'JUMP / Glide / Fly Button', desc: 'Tap to jump or double-tap in Creative to fly; hold mid-air to deploy Sky-Glider wings. Scale entire touch UI 0.8x–1.3x in Settings.' }
  };

  function setControlInspector(key) {
    const info = CTRL_INFO[key];
    if (!info) return;
    const b = document.getElementById('ctrl-badge');
    const t = document.getElementById('ctrl-title');
    const d = document.getElementById('ctrl-desc');
    if (b) b.textContent = info.badge;
    if (t) t.textContent = info.title;
    if (d) d.textContent = info.desc;
    document.querySelectorAll('[data-ctrl]').forEach((el) => {
      el.classList.toggle('active', el.dataset.ctrl === key);
    });
  }

  document.querySelectorAll('[data-ctrl]').forEach((el) => {
    el.addEventListener('click', () => setControlInspector(el.dataset.ctrl));
    el.addEventListener('mouseenter', () => setControlInspector(el.dataset.ctrl));
  });

  document.querySelectorAll('.platform-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.platform;
      document.querySelectorAll('.platform-tab').forEach((x) => x.classList.toggle('active', x === tab));
      document.querySelectorAll('.deck-pane').forEach((p) => p.classList.toggle('active', p.dataset.pane === target));
      setControlInspector(target === 'mobile' ? 'm_joy' : 'wasd');
    });
  });

  /* =========================================================================
     7. PWA INSTALL PROMPT + SERVICE WORKER REGISTRATION
     ========================================================================= */
  let deferredInstallPrompt = null;
  const installBtn = document.getElementById('btn-install-pwa');
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (installBtn) installBtn.style.display = 'inline-flex';
  });
  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      try { await deferredInstallPrompt.userChoice; } catch (_) {}
      deferredInstallPrompt = null;
      installBtn.style.display = 'none';
    });
  }
  if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  /* =========================================================================
     8. FULL-BLEED INTERACTIVE 3D THREE.JS HERO ARCHIPELAGO
     ========================================================================= */
  function makeVoxelTexture(baseHex, accentHex, mode) {
    const c = document.createElement('canvas');
    c.width = 32; c.height = 32;
    const g = c.getContext('2d');
    g.fillStyle = baseHex;
    g.fillRect(0, 0, 32, 32);
    for (let y = 0; y < 32; y += 4) {
      for (let x = 0; x < 32; x += 4) {
        const h = Math.abs(Math.sin(x * 12.9 + y * 78.2) * 43758.5) % 1;
        if (mode === 'brick' && (y % 8 === 0 || ((x + (y % 16 === 0 ? 0 : 8)) % 16 === 0))) {
          g.fillStyle = accentHex;
          g.fillRect(x, y, 4, 4);
        } else if (h > 0.62) {
          g.fillStyle = accentHex;
          g.fillRect(x, y, 4, 4);
        }
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function initHero3DDiorama() {
    if (typeof THREE === 'undefined') return;
    const canvas = document.getElementById('hero-3d-canvas');
    const heroEl = document.getElementById('top');
    const fallback = document.getElementById('diorama-fallback');
    if (!canvas || !heroEl) return;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (_) { return; }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 160);
    camera.position.set(14.5, 9.6, 15.8);

    const hemi = new THREE.HemisphereLight(0xc7e6ff, 0x26201a, 0.95);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff5d6, 1.5);
    sun.position.set(16, 22, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 52;
    sun.shadow.camera.left = -12;
    sun.shadow.camera.right = 12;
    sun.shadow.camera.top = 12;
    sun.shadow.camera.bottom = -12;
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rim.position.set(-14, 7, -14);
    scene.add(rim);

    const anchor = new THREE.Group();
    scene.add(anchor);
    const root = new THREE.Group();
    anchor.add(root);

    const texGrass = makeVoxelTexture('#2f9e44', '#40c057', 'noise');
    const texDirt = makeVoxelTexture('#7c4d2b', '#5c361d', 'noise');
    const texStone = makeVoxelTexture('#64748b', '#475569', 'brick');
    const texMarble = makeVoxelTexture('#e2e8f0', '#cbd5e1', 'brick');
    const texGold = makeVoxelTexture('#f59e0b', '#fde047', 'noise');
    const texLeaf = makeVoxelTexture('#15803d', '#22c55e', 'noise');

    const mk = (hex, rough = 0.72, metal = 0.08, extra = {}) =>
      new THREE.MeshStandardMaterial(Object.assign({ color: hex, roughness: rough, metalness: metal }, extra));
    const addBox = (parent, bw, bh, bd, x, y, z, mat, shadow = true) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
      m.position.set(x, y, z);
      m.castShadow = shadow;
      m.receiveShadow = shadow;
      parent.add(m);
      return m;
    };

    const mGrass = mk(0xffffff, 0.85, 0.02, { map: texGrass });
    const mDirt = mk(0xffffff, 0.92, 0.0, { map: texDirt });
    const mStone = mk(0xffffff, 0.86, 0.04, { map: texStone });
    const mMarble = mk(0xffffff, 0.42, 0.08, { map: texMarble });
    const mGold = mk(0xffffff, 0.28, 0.65, { map: texGold });
    const mGlass = mk(0x38bdf8, 0.14, 0.25, { emissive: 0x0284c7, emissiveIntensity: 0.45 });
    const mWood = mk(0x6b3e1e, 0.85, 0.02);
    const mWater = mk(0x0ea5e9, 0.1, 0.1, { transparent: true, opacity: 0.78 });
    const mLeaf = mk(0xffffff, 0.8, 0.0, { map: texLeaf });
    const mCar = mk(0xef4444, 0.2, 0.58);

    /* Main Multi-Tiered Floating Voxel Island */
    addBox(root, 10.6, 0.7, 10.6, 0, -0.35, 0, mGrass);
    addBox(root, 10.2, 1.1, 10.2, 0, -1.25, 0, mDirt);
    addBox(root, 9.0, 1.5, 9.0, 0, -2.55, 0, mStone);
    addBox(root, 6.8, 1.1, 6.8, 0, -3.85, 0, mStone);
    addBox(root, 4.2, 0.9, 4.2, 0, -4.85, 0, mStone);

    /* Courtyard Cobble Walk */
    addBox(root, 2.2, 0.08, 4.2, -0.8, 0.04, 2.4, mStone);

    /* Shimmering Pond + Waterfall + Mist */
    const pond = addBox(root, 3.4, 0.24, 3.0, 3.1, -0.02, 3.1, mWater, false);
    const fall = addBox(root, 1.1, 5.2, 0.36, 3.6, -2.6, 5.38, mWater, false);

    /* Royal Palace Citadel */
    addBox(root, 4.6, 2.8, 3.6, -0.8, 1.4, -1.2, mMarble);
    addBox(root, 4.85, 0.26, 3.85, -0.8, 2.9, -1.2, mGold);
    [[-3.2, -2.8], [1.6, -2.8], [-3.2, 0.4], [1.6, 0.4]].forEach(([tx, tz]) => {
      addBox(root, 1.25, 3.8, 1.25, tx, 1.9, tz, mMarble);
      addBox(root, 1.44, 0.28, 1.44, tx, 3.9, tz, mGold);
      addBox(root, 0.45, 0.45, 0.45, tx, 4.3, tz, mk(0xfef08a, 0.2, 0.3, { emissive: 0xf59e0b, emissiveIntensity: 0.75 }), false);
    });
    [-1.8, -0.8, 0.2].forEach((wx) => addBox(root, 0.48, 0.72, 0.14, wx, 1.8, 0.64, mGlass, false));
    addBox(root, 1.05, 1.35, 0.18, -0.8, 0.68, 0.64, mWood);

    /* Rooftop Helipad + Royal Chopper */
    addBox(root, 2.5, 0.14, 2.3, -0.8, 3.08, -1.2, mk(0x1e293b, 0.6));
    addBox(root, 1.3, 0.56, 0.7, -0.8, 3.48, -1.2, mk(0x0284c7, 0.28, 0.45));
    addBox(root, 1.1, 0.18, 0.2, -1.85, 3.58, -1.2, mk(0x0284c7, 0.28, 0.45));
    const rotorPivot = new THREE.Group();
    rotorPivot.position.set(-0.8, 3.9, -1.2);
    addBox(rotorPivot, 2.6, 0.06, 0.13, 0, 0, 0, mk(0xfde047, 0.3, 0.6), false);
    addBox(rotorPivot, 0.13, 0.06, 2.6, 0, 0, 0, mk(0xfde047, 0.3, 0.6), false);
    root.add(rotorPivot);

    /* Crimson GT-Super Car on Plaza */
    const car = new THREE.Group();
    car.position.set(-1.6, 0.24, 3.0);
    car.rotation.y = 0.34;
    addBox(car, 2.0, 0.36, 0.96, 0, 0.14, 0, mCar);
    addBox(car, 1.0, 0.32, 0.8, -0.1, 0.44, 0, mk(0x0f172a, 0.2, 0.5));
    addBox(car, 0.12, 0.12, 0.74, 0.98, 0.18, 0, mk(0xfef08a, 0.1, 0.1, { emissive: 0xfacc15, emissiveIntensity: 0.9 }), false);
    [[-0.6, 0.5], [0.6, 0.5], [-0.6, -0.5], [0.6, -0.5]].forEach(([wx, wz]) => {
      addBox(car, 0.38, 0.38, 0.18, wx, 0.02, wz, mk(0x090d16, 0.9));
    });
    root.add(car);

    /* Oak & Pine Trees */
    addBox(root, 0.48, 1.75, 0.48, 3.5, 0.88, -2.8, mWood);
    addBox(root, 1.85, 1.35, 1.85, 3.5, 2.15, -2.8, mLeaf);
    addBox(root, 0.42, 1.45, 0.42, -3.7, 0.72, 2.8, mWood);
    addBox(root, 1.5, 1.15, 1.5, -3.7, 1.78, 2.8, mLeaf);

    /* Floating Sky Island Above-Right */
    const skyIsland = new THREE.Group();
    skyIsland.position.set(4.1, 4.9, -0.9);
    addBox(skyIsland, 2.8, 0.44, 2.8, 0, 0, 0, mGrass);
    addBox(skyIsland, 2.1, 0.7, 2.1, 0, -0.55, 0, mStone);
    addBox(skyIsland, 1.2, 0.62, 1.2, 0, -1.18, 0, mStone);
    addBox(skyIsland, 0.34, 1.25, 0.34, -0.5, 0.78, -0.3, mk(0xe2e8f0, 0.8));
    addBox(skyIsland, 1.3, 0.96, 1.3, -0.5, 1.62, -0.3, mLeaf);
    const crystal = addBox(skyIsland, 0.45, 0.82, 0.45, 0.62, 0.72, 0.4, mk(0xfde047, 0.15, 0.5, { emissive: 0xf59e0b, emissiveIntensity: 0.85 }), false);
    root.add(skyIsland);

    /* Voxel Clouds */
    const clouds = new THREE.Group();
    const mCloud = mk(0xffffff, 0.95, 0.0, { transparent: true, opacity: 0.78 });
    [[-6.5, 6.8, -5.5, 3.6, 0.65, 2.0], [5.8, 7.6, 3.4, 3.1, 0.6, 1.8], [-1.2, 8.2, -7.8, 4.2, 0.62, 1.9]].forEach(([x, y, z, cw, ch, cd]) => {
      addBox(clouds, cw, ch, cd, x, y, z, mCloud, false);
    });
    anchor.add(clouds);

    /* Floating Luminous Particles (Pollen / Fireflies / Lava Embers) */
    const pCount = 110;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 20;
      pPos[i * 3 + 1] = -2 + Math.random() * 12;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 20;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({ color: 0xfde047, size: 0.16, transparent: true, opacity: 0.78 });
    const particles = new THREE.Points(pGeo, pMat);
    anchor.add(particles);

    /* Scene Theme Presets (Day / Sunset / Nether / Echo Sanctum) */
    const THEMES = {
      day:     { sunCol: 0xfff6db, sunInt: 1.5, hemiSky: 0xc7e6ff, hemiGnd: 0x26201a, rimCol: 0x38bdf8, pCol: 0xbbf7d0, waterCol: 0x0ea5e9, cloudOp: 0.78 },
      sunset:  { sunCol: 0xff8a3d, sunInt: 1.65, hemiSky: 0xfca5a5, hemiGnd: 0x2d161b, rimCol: 0xf59e0b, pCol: 0xfde047, waterCol: 0x0284c7, cloudOp: 0.55 },
      nether:  { sunCol: 0xff3b2f, sunInt: 1.35, hemiSky: 0x7f1d1d, hemiGnd: 0x1a0505, rimCol: 0xf97316, pCol: 0xfb923c, waterCol: 0xf97316, cloudOp: 0.16 },
      sanctum: { sunCol: 0x38bdf8, sunInt: 1.4, hemiSky: 0x8b5cf6, hemiGnd: 0x0f0724, rimCol: 0x22d3ee, pCol: 0x22d3ee, waterCol: 0x6366f1, cloudOp: 0.22 }
    };
    let activeTheme = 'day';
    function applySceneTheme(mode) {
      const th = THEMES[mode];
      if (!th) return;
      activeTheme = mode;
      heroEl.dataset.sceneMode = mode;
      sun.color.setHex(th.sunCol);
      sun.intensity = th.sunInt;
      hemi.color.setHex(th.hemiSky);
      hemi.groundColor.setHex(th.hemiGnd);
      rim.color.setHex(th.rimCol);
      pMat.color.setHex(th.pCol);
      mWater.color.setHex(th.waterCol);
      mWater.emissive.setHex(mode === 'nether' ? 0xea580c : (mode === 'sanctum' ? 0x22d3ee : 0x000000));
      mWater.emissiveIntensity = (mode === 'nether' || mode === 'sanctum') ? 0.62 : 0;
      mCloud.opacity = th.cloudOp;
      document.querySelectorAll('.scene-mode-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.mode === mode);
      });
    }
    document.querySelectorAll('.scene-mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => applySceneTheme(btn.dataset.mode));
    });

    /* Responsive Layout Positioning (Offset Right on Desktop so Left Copy stays clean) */
    function resizeHero() {
      const nw = Math.max(320, heroEl.clientWidth || window.innerWidth);
      const nh = Math.max(420, heroEl.clientHeight || 720);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh, false);
      if (nw >= 1060) {
        anchor.position.set(3.8, -0.35, 0);
        camera.position.set(14.5, 9.6, 16.4);
        camera.lookAt(1.8, 1.35, 0);
      } else {
        anchor.position.set(0, -0.8, 0);
        camera.position.set(14.5, 10.2, 18.2);
        camera.lookAt(0, 1.1, 0);
      }
    }
    resizeHero();
    window.addEventListener('resize', resizeHero);

    /* Drag-to-Orbit + Pointer Parallax */
    let rotY = -0.45, targetRotY = -0.45, rotX = 0.06, targetRotX = 0.06;
    let dragging = false, lastX = 0, lastY = 0;
    canvas.addEventListener('pointerdown', (e) => {
      dragging = true; lastX = e.clientX; lastY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      targetRotY += (e.clientX - lastX) * 0.008;
      targetRotX = Math.max(-0.24, Math.min(0.32, targetRotX + (e.clientY - lastY) * 0.005));
      lastX = e.clientX; lastY = e.clientY;
    });
    window.addEventListener('pointerup', () => { dragging = false; });
    window.addEventListener('pointercancel', () => { dragging = false; });

    let heroVisible = true;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((es) => { heroVisible = es[0].isIntersecting; }, { threshold: 0.02 }).observe(heroEl);
    }

    canvas.classList.add('ready');
    if (fallback) fallback.classList.add('hidden');

    let t = 0, frames = 0, lastFpsAt = performance.now(), lastTickAt = performance.now();
    const fpsEl = document.getElementById('hero-fps-val');

    function tick(now) {
      requestAnimationFrame(tick);
      const ts = typeof now === 'number' ? now : performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTickAt) / 1000));
      lastTickAt = ts;
      if (!heroVisible) return;
      t += dt;
      if (!dragging) targetRotY += dt * 0.2;
      const smooth = 1 - Math.exp(-4.5 * dt);
      rotY += (targetRotY - rotY) * smooth;
      rotX += (targetRotX - rotX) * smooth;
      root.rotation.y = rotY;
      root.rotation.x = rotX;
      rotorPivot.rotation.y += dt * 18;
      skyIsland.position.y = 4.9 + Math.sin(t * 1.8) * 0.28;
      crystal.rotation.y = t * 1.5;
      pond.position.y = -0.02 + Math.sin(t * 2.5) * 0.025;
      fall.material.opacity = 0.7 + Math.sin(t * 5.0) * 0.09;
      clouds.rotation.y = t * 0.04;

      const posArr = pGeo.attributes.position.array;
      const speedY = (activeTheme === 'nether' ? 2.0 : 0.62) * dt;
      for (let i = 0; i < pCount; i++) {
        posArr[i * 3 + 1] += speedY;
        if (posArr[i * 3 + 1] > 10) posArr[i * 3 + 1] = -2;
      }
      pGeo.attributes.position.needsUpdate = true;

      renderer.render(scene, camera);

      frames++;
      if (ts - lastFpsAt >= 650) {
        if (fpsEl) fpsEl.textContent = Math.round((frames * 1000) / (ts - lastFpsAt)) + ' FPS';
        frames = 0;
        lastFpsAt = ts;
      }
    }
    requestAnimationFrame(tick);
  }

  initHero3DDiorama();
})();
