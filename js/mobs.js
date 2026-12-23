'use strict';

/* =========================================================================
   8. MOBS & OBSIDIAN GOLEM BOSS
   ========================================================================= */
const mobs = [];
function createMobMesh(type) {
  const g = new THREE.Group(), mats = [], legs = [], extra = {};
  const mat = (hex) => { const m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.75, emissive: 0x000000 }); mats.push(m); return m; };
  if (type === 'golem') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.45, 0.78), mat(0x1e1b4b)); body.position.y = 1.55; body.castShadow = true; attachCelOutline(body, 1.04); g.add(body);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.64, 0.64), mat(0x312e81)); head.position.set(0, 2.52, 0.14); head.castShadow = true; g.add(head);
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.82), new THREE.MeshBasicMaterial({ color: 0xf97316 })); core.position.set(0, 1.58, 0); g.add(core);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 0.68), new THREE.MeshBasicMaterial({ color: 0xfef08a })); visor.position.set(0, 2.54, 0.16); g.add(visor);
    const legMat = mat(0x312e81);
    [[-0.36,0.9,0,0.42,0.9,0.44],[0.36,0.9,0,0.42,0.9,0.44],[-0.88,2.1,0.15,0.36,1.25,0.36],[0.88,2.1,0.15,0.36,1.25,0.36]].forEach(([lx,ly,lz,w,h,d]) => {
      const pivot = new THREE.Group(); pivot.position.set(lx, ly, lz);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), legMat); leg.position.y = -h / 2; pivot.add(leg); g.add(pivot); legs.push(pivot);
    });
  } else if (type === 'villager') {
    const robe = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.92, 0.42), mat(0x059669)); robe.position.y = 0.96; robe.castShadow = true; attachCelOutline(robe, 1.04); g.add(robe);
    const sash = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.46), mat(0x7e22ce)); sash.position.y = 0.92; g.add(sash);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.56, 0.50), mat(0xe2b38c)); head.position.y = 1.72; head.castShadow = true; g.add(head);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.54), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.2 })); crown.position.y = 2.02; g.add(crown);
    const arms = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.24, 0.26), mat(0x047857)); arms.position.set(0, 1.18, 0.24); g.add(arms);
    const legGeo = new THREE.BoxGeometry(0.24, 0.50, 0.24), legMat = mat(0x451a03);
    [[-0.16,0.50,0],[0.16,0.50,0]].forEach(([lx,ly,lz]) => {
      const pv = new THREE.Group(); pv.position.set(lx, ly, lz);
      const leg = new THREE.Mesh(legGeo, legMat); leg.position.y = -0.25; pv.add(leg); g.add(pv); legs.push(pv);
    });
  } else if (type === 'wolf') {
    const fur = mat(0xd1d5db), dark = mat(0x64748b);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.46, 0.92), fur); body.position.y = 0.58; body.castShadow = true; attachCelOutline(body, 1.04); g.add(body);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.46), fur); head.position.set(0, 0.78, 0.62); head.castShadow = true; g.add(head);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.24), dark); snout.position.set(0, 0.70, 0.92); g.add(snout);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.12, 0.16), new THREE.MeshBasicMaterial({ color: 0xef4444 })); collar.position.set(0, 0.68, 0.42); collar.visible = false; g.add(collar);
    extra.collar = collar;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.48), fur); tail.position.set(0, 0.68, -0.62); tail.rotation.x = 0.45; g.add(tail);
    const legGeo = new THREE.BoxGeometry(0.16, 0.36, 0.16);
    [[-0.16,0.36,0.30],[0.16,0.36,0.30],[-0.16,0.36,-0.30],[0.16,0.36,-0.30]].forEach(([lx,ly,lz]) => {
      const pv = new THREE.Group(); pv.position.set(lx, ly, lz);
      const leg = new THREE.Mesh(legGeo, fur); leg.position.y = -0.18; pv.add(leg); g.add(pv); legs.push(pv);
    });
  } else if (type === 'skeleton') {
    const bone = mat(0xe2e8f0);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.74, 0.26), bone); body.position.y = 1.06; body.castShadow = true; attachCelOutline(body, 1.04); g.add(body);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), bone); head.position.y = 1.68; head.castShadow = true; g.add(head);
    const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.04), mat(0x0f172a)); eyes.position.set(0, 1.70, 0.25); g.add(eyes);
    const armGeo = new THREE.BoxGeometry(0.14, 0.14, 0.65);
    const aL = new THREE.Mesh(armGeo, bone); aL.position.set(-0.34, 1.25, 0.28); g.add(aL);
    const aR = new THREE.Mesh(armGeo, bone); aR.position.set(0.34, 1.25, 0.28); g.add(aR);
    const legGeo = new THREE.BoxGeometry(0.16, 0.68, 0.16);
    [[-0.14,0.68,0],[0.14,0.68,0]].forEach(([lx,ly,lz]) => {
      const pv = new THREE.Group(); pv.position.set(lx, ly, lz);
      const leg = new THREE.Mesh(legGeo, bone); leg.position.y = -0.34; pv.add(leg); g.add(pv); legs.push(pv);
    });
  } else if (type === 'blaze') {
    const blazeHeadMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf97316, emissiveIntensity: 0.7 });
    mats.push(blazeHeadMat);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.56), blazeHeadMat);
    head.position.y = 1.5; attachCelOutline(head, 1.04); g.add(head);
    const rods = new THREE.Group(); rods.position.y = 1.25;
    const rMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    for (let r = 0; r < 4; r++) {
      const a = (r / 4) * Math.PI * 2;
      const rod = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.85, 0.16), rMat);
      rod.position.set(Math.cos(a) * 0.62, (r % 2 === 0 ? 0.12 : -0.12), Math.sin(a) * 0.62);
      rods.add(rod);
    }
    g.add(rods);
    extra.rods = rods;
  } else if (type === 'pig' || type === 'sheep' || type === 'cow') {
    const bodyCol = type === 'pig' ? 0xf9a8d4 : (type === 'sheep' ? 0xf8fafc : 0x5c3a21);
    const headCol = type === 'pig' ? 0xf472b6 : (type === 'sheep' ? 0xe2e8f0 : 0x452815);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 1.05), mat(bodyCol)); body.position.y = 0.65; body.castShadow = true; attachCelOutline(body, 1.04); g.add(body);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), mat(headCol)); head.position.set(0, 0.85, 0.65); head.castShadow = true; g.add(head);
    const legGeo = new THREE.BoxGeometry(0.2, 0.42, 0.2), legMat = mat(headCol);
    [[-0.22,0.42,0.34],[0.22,0.42,0.34],[-0.22,0.42,-0.34],[0.22,0.42,-0.34]].forEach(([lx,ly,lz]) => {
      const pivot = new THREE.Group(); pivot.position.set(lx, ly, lz);
      const leg = new THREE.Mesh(legGeo, legMat); leg.position.y = -0.21; pivot.add(leg); g.add(pivot); legs.push(pivot);
    });
  } else if (type === 'zombie') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.75, 0.35), mat(0x0284c7)); body.position.y = 1.05; body.castShadow = true; attachCelOutline(body, 1.04); g.add(body);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), mat(0x4d7c0f)); head.position.y = 1.68; head.castShadow = true; g.add(head);
    const armGeo = new THREE.BoxGeometry(0.22, 0.22, 0.7), armMat = mat(0x4d7c0f);
    const aL = new THREE.Mesh(armGeo, armMat); aL.position.set(-0.42, 1.25, 0.35); g.add(aL);
    const aR = new THREE.Mesh(armGeo, armMat); aR.position.set(0.42, 1.25, 0.35); g.add(aR);
    const legGeo = new THREE.BoxGeometry(0.24, 0.68, 0.24), legMat = mat(0x312e81);
    [[-0.16,0.68,0],[0.16,0.68,0]].forEach(([lx,ly,lz]) => {
      const pivot = new THREE.Group(); pivot.position.set(lx, ly, lz);
      const leg = new THREE.Mesh(legGeo, legMat); leg.position.y = -0.34; pivot.add(leg); g.add(pivot); legs.push(pivot);
    });
  } else if (type === 'creeper') {
    const green = mat(0x22c55e);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.9, 0.38), green); body.position.y = 0.85; body.castShadow = true; attachCelOutline(body, 1.04); g.add(body);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 0.52), green); head.position.y = 1.56; head.castShadow = true; g.add(head);
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.04), mat(0x0f172a)); face.position.set(0, 1.56, 0.26); g.add(face);
    const legGeo = new THREE.BoxGeometry(0.22, 0.42, 0.22);
    [[-0.16,0.42,0.18],[0.16,0.42,0.18],[-0.16,0.42,-0.18],[0.16,0.42,-0.18]].forEach(([lx,ly,lz]) => {
      const pivot = new THREE.Group(); pivot.position.set(lx, ly, lz);
      const leg = new THREE.Mesh(legGeo, green); leg.position.y = -0.21; pivot.add(leg); g.add(pivot); legs.push(pivot);
    });
  } else if (type === 'wraith') {
    const iceM = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 0.55, transparent: true, opacity: 0.88 });
    mats.push(iceM);
    const cloak = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.15, 0.44), iceM); cloak.position.y = 1.15; attachCelOutline(cloak, 1.04); g.add(cloak);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.50, 0.50), mat(0xe0f2fe)); head.position.y = 1.92; g.add(head);
    const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.10, 0.05), new THREE.MeshBasicMaterial({ color: 0x22d3ee })); eyes.position.set(0, 1.94, 0.26); g.add(eyes);
  } else if (type === 'magma') {
    const magM = new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xea580c, emissiveIntensity: 0.45 });
    mats.push(magM);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.82, 0.82), magM); body.position.y = 0.65; body.castShadow = true; attachCelOutline(body, 1.04); g.add(body);
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.45, 0.86), new THREE.MeshBasicMaterial({ color: 0xfacc15 })); core.position.y = 0.68; g.add(core);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.46, 0.58), magM); head.position.y = 1.28; g.add(head);
  } else if (type === 'titan') {
    const obsM = mat(0x0f0724), trimM = mat(0x4c1d95);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.62, 1.75, 0.96), obsM); body.position.y = 1.85; body.castShadow = true; attachCelOutline(body, 1.04); g.add(body);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.76, 0.76), trimM); head.position.set(0, 3.05, 0.12); g.add(head);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.84), new THREE.MeshBasicMaterial({ color: 0xfacc15 })); crown.position.set(0, 3.52, 0.12); g.add(crown);
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.74, 1.02), new THREE.MeshBasicMaterial({ color: 0x22d3ee })); core.position.set(0, 1.92, 0); g.add(core);
    const shieldRing = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.85, 2.8, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.26, side: THREE.DoubleSide }));
    shieldRing.position.y = 1.8; shieldRing.visible = false; g.add(shieldRing);
    extra.shieldRing = shieldRing;
    [[-0.44,1.0,0,0.48,1.0,0.48],[0.44,1.0,0,0.48,1.0,0.48],[-1.05,2.45,0.16,0.42,1.45,0.42],[1.05,2.45,0.16,0.42,1.45,0.42]].forEach(([lx,ly,lz,w,h,d]) => {
      const pv = new THREE.Group(); pv.position.set(lx, ly, lz);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), trimM); leg.position.y = -h / 2; pv.add(leg); g.add(pv); legs.push(pv);
    });
  }
  return { mesh: g, mats, legs, extra };
}

function spawnMob(type, x, y, z) {
  const { mesh, mats, legs, extra } = createMobMesh(type);
  mesh.position.set(x, y, z); scene.add(mesh);
  const isBoss = type === 'golem' || type === 'titan';
  const flyingMob = type === 'blaze' || type === 'wraith';
  const hostile = type === 'zombie' || type === 'creeper' || type === 'skeleton' || type === 'blaze' || type === 'wraith' || type === 'magma' || isBoss;
  const maxHp = type === 'titan' ? 220 : (type === 'golem' ? 120 : (type === 'magma' ? 28 : (hostile ? 20 : (type === 'wolf' ? 16 : 10))));
  mobs.push({
    type, isBoss, flyingMob, hostile, mesh, mats, legs, extra, x, y, z, vx: 0, vy: 0, vz: 0,
    homeX: x, homeZ: z, tamed: false, sitting: false, fireCd: 1.5 + Math.random() * 1.5, slamCd: 5.5, phase2: false,
    yaw: Math.random() * Math.PI * 2, hp: maxHp, maxHp,
    aiTimer: 1 + Math.random() * 3, hurtTimer: 0, walkPhase: Math.random() * 6, fuseTimer: 0, attackCd: 0
  });
  return mobs[mobs.length - 1];
}

function findAimedMob(type, maxDist = 4.5, minDot = 0.78) {
  _rayDir.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  let best = null, bestScore = -1;
  for (let i = 0; i < mobs.length; i++) {
    const m = mobs[i];
    if (type && m.type !== type) continue;
    const dx = m.x - player.x, dy = (m.y + 0.9) - (player.y + 1.55), dz = m.z - player.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > maxDist || dist < 0.001) continue;
    const dot = (dx * _rayDir.x + dy * _rayDir.y + dz * _rayDir.z) / dist;
    if (dot >= minDot && dot > bestScore) { bestScore = dot; best = m; }
  }
  return best;
}

const boltBoxGeo = new THREE.BoxGeometry(0.38, 0.38, 0.38);
const boltMatCache = {};
function shootHostileBolt(mob, speed, dyBoost, colorHex, dmg, blastR = 0, isVoid = false) {
  const dx = player.x - mob.x, dy = (player.y + 1.2) - (mob.y + 1.4), dz = player.z - mob.z;
  const len = Math.hypot(dx, dy, dz) || 1;
  const geo = blastR > 0 ? boltBoxGeo : arrowGeo;
  if (!boltMatCache[colorHex]) boltMatCache[colorHex] = new THREE.MeshBasicMaterial({ color: colorHex });
  const mat = boltMatCache[colorHex];
  const m = new THREE.Mesh(geo, mat);
  const sx = mob.x + (dx / len) * 1.2, sy = mob.y + 1.4, sz = mob.z + (dz / len) * 1.2;
  m.position.set(sx, sy, sz);
  scene.add(m);
  arrows.push({
    mesh: m, x: sx, y: sy, z: sz,
    vx: (dx / len) * speed, vy: (dy / len) * speed + dyBoost, vz: (dz / len) * speed,
    stuck: false, life: 5.5, fromMob: true, dmg, blastR, isVoid
  });
}
