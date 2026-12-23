'use strict';

/* =========================================================================
   7. THREE.JS SCENE, LIGHTING, SKY, VEHICLES, BOSS & AVATAR
   ========================================================================= */
const IS_MOBILE_HW = (typeof navigator !== 'undefined' && (
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') ||
  ((navigator.maxTouchPoints || 0) > 1 && Math.min(window.innerWidth || 1280, window.innerHeight || 720) < 920)
));
const MAX_PARTICLES = IS_MOBILE_HW ? 40 : 95;

const canvas = document.getElementById('gl-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !IS_MOBILE_HW, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, IS_MOBILE_HW ? 1.15 : 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = !IS_MOBILE_HW;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x63c0ff);
scene.fog = new THREE.FogExp2(0x8fd2ff, 0.0095);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 420);
camera.rotation.order = 'YXZ';
scene.add(camera);

const _skyDay = new THREE.Color(0x63c0ff);
const _skyDayTop = new THREE.Color(0x1d4ed8);
const _skyAnime = new THREE.Color(0x38bdf8);
const _skyAnimeTop = new THREE.Color(0x0284c7);
const _skyNight = new THREE.Color(0x0b132b);
const _skyNightTop = new THREE.Color(0x030712);
const _skySunset = new THREE.Color(0xfb923c);
const _skySunsetTop = new THREE.Color(0x4c1d95);
const _skyRain = new THREE.Color(0x64748b);
const _skyRainTop = new THREE.Color(0x334155);
const _skyNether = new THREE.Color(0x450a0a);
const _skyNetherTop = new THREE.Color(0x1c0505);
const _skySanctum = new THREE.Color(0x160a33);
const _skySanctumTop = new THREE.Color(0x04020d);
const _skyWork = new THREE.Color();
const _skyTopWork = new THREE.Color();
const _cloudDay = new THREE.Color(0xffffff);
const _cloudSunset = new THREE.Color(0xfed7aa);
const _cloudStorm = new THREE.Color(0x94a3b8);
const _cloudNight = new THREE.Color(0x334155);
const _cloudWork = new THREE.Color();
const _rayDir = new THREE.Vector3();
const _toMob = new THREE.Vector3();

/* Procedural Atmospheric Rayleigh/Mie Sky Dome */
const skyUniforms = {
  uTopColor: { value: new THREE.Color(0x1d4ed8) },
  uHorizonColor: { value: new THREE.Color(0x8fd2ff) },
  uSunDir: { value: new THREE.Vector3(0.4, 0.7, -0.2).normalize() },
  uSunColor: { value: new THREE.Color(0xfff3c4) },
  uSunGlow: { value: 0.75 },
  uHorizonGlow: { value: 0.1 }
};
const skyDomeMat = new THREE.ShaderMaterial({
  uniforms: skyUniforms,
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
  fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunGlow;
      uniform float uHorizonGlow;
      varying vec3 vWorldDir;
      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -0.15, 1.0);
        float grad = pow(clamp((h + 0.05) * 1.05, 0.0, 1.0), 0.56);
        vec3 col = mix(uHorizonColor, uTopColor, grad);
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float halo = pow(sunDot, 10.0) * 0.40 + pow(sunDot, 72.0) * 0.65;
        col += uSunColor * halo * uSunGlow;
        float sunsetBand = exp(-abs(h) * 6.0) * pow(sunDot, 2.2);
        col = mix(col, vec3(1.0, 0.54, 0.24), clamp(sunsetBand * uHorizonGlow, 0.0, 0.85));
        gl_FragColor = vec4(col, 1.0);
      }
    `
});
const skyDomeMesh = new THREE.Mesh(new THREE.SphereGeometry(340, 28, 18), skyDomeMat);
skyDomeMesh.renderOrder = -100;
skyDomeMesh.frustumCulled = false;
scene.add(skyDomeMesh);

const starGeo = new THREE.BufferGeometry();
const starCount = 420;
const starPos = new Float32Array(starCount * 3);
for (let i = 0; i < starCount; i++) {
  const theta = Math.random() * Math.PI * 2, phi = Math.random() * Math.PI * 0.45, r = 310;
  starPos[i*3] = Math.cos(theta) * Math.cos(phi) * r;
  starPos[i*3+1] = Math.sin(phi) * r + 15;
  starPos[i*3+2] = Math.sin(theta) * Math.cos(phi) * r;
}
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
const starMat = new THREE.PointsMaterial({ color: 0xf8fafc, size: 2.2, transparent: true, opacity: 0, depthWrite: false, fog: false });
const starField = new THREE.Points(starGeo, starMat);
starField.renderOrder = -95;
scene.add(starField);

const { colCanvas, bumpCanvas, waterCanvas } = buildProceduralAtlas();
const atlasTex = new THREE.CanvasTexture(colCanvas);
atlasTex.encoding = THREE.sRGBEncoding;
atlasTex.magFilter = THREE.NearestFilter;
atlasTex.minFilter = THREE.LinearMipmapLinearFilter;
atlasTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
atlasTex.userData = { shared: true };

const bumpTex = new THREE.CanvasTexture(bumpCanvas);
bumpTex.magFilter = THREE.NearestFilter;
bumpTex.minFilter = THREE.LinearMipmapLinearFilter;
bumpTex.userData = { shared: true };

const waterTex = new THREE.CanvasTexture(waterCanvas);
waterTex.encoding = THREE.sRGBEncoding;
waterTex.wrapS = THREE.RepeatWrapping; waterTex.wrapT = THREE.RepeatWrapping;
waterTex.userData = { shared: true };

const causticUniforms = { uTime: { value: 0 }, uEnabled: { value: 0.0 } };
const opaqueMat = new THREE.MeshStandardMaterial({
  map: atlasTex, bumpMap: bumpTex, bumpScale: 0.035, roughness: 0.78, metalness: 0.04, vertexColors: true
});
opaqueMat.userData.shared = true;
opaqueMat.onBeforeCompile = (shader) => {
  shader.uniforms.uCausticTime = causticUniforms.uTime;
  shader.uniforms.uCausticEnabled = causticUniforms.uEnabled;
  shader.vertexShader = 'varying vec3 vWorldPosC;\nvarying vec3 vWorldNormC;\n' + shader.vertexShader.replace(
    '#include <begin_vertex>',
    '#include <begin_vertex>\nvWorldPosC = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWorldNormC = normalize(mat3(modelMatrix) * objectNormal);'
  );
  shader.fragmentShader = 'uniform float uCausticTime;\nuniform float uCausticEnabled;\nvarying vec3 vWorldPosC;\nvarying vec3 vWorldNormC;\n' + shader.fragmentShader.replace(
    '#include <dithering_fragment>',
    `if (uCausticEnabled > 0.5 && vWorldPosC.y < 22.05) {
        float upMask = smoothstep(-0.15, 0.35, vWorldNormC.y);
        float c1 = sin(vWorldPosC.x * 2.4 + uCausticTime * 2.2) * cos(vWorldPosC.z * 2.6 - uCausticTime * 1.9);
        float c2 = sin((vWorldPosC.x + vWorldPosC.z) * 3.1 - uCausticTime * 2.7);
        float caust = smoothstep(0.38, 1.0, (c1 + c2) * 0.5 + 0.5);
        float depthFade = clamp(1.0 - (22.0 - vWorldPosC.y) * 0.08, 0.15, 1.0);
        gl_FragColor.rgb += vec3(0.08, 0.22, 0.30) * caust * depthFade * upMask;
      }
      #include <dithering_fragment>`
  );
};
const transMat = new THREE.MeshStandardMaterial({
  map: atlasTex, roughness: 0.28, metalness: 0.06, transparent: true, opacity: 0.94, alphaTest: 0.14, side: THREE.DoubleSide, vertexColors: true
});
transMat.userData.shared = true;
const waterUniforms = { uTime: { value: 0 } };
const waterMat = new THREE.MeshStandardMaterial({
  map: waterTex, color: 0x38bdf8, roughness: 0.11, metalness: 0.22, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false
});
waterMat.userData.shared = true;
waterMat.onBeforeCompile = (shader) => {
  shader.uniforms.uTime = waterUniforms.uTime;
  shader.vertexShader = 'uniform float uTime;\nvarying vec3 vWaterWorld;\n' + shader.vertexShader.replace(
    '#include <begin_vertex>',
    `#include <begin_vertex>
    float wave = sin(position.x * 1.35 + uTime * 2.6) * 0.045 + cos(position.z * 1.55 + uTime * 2.1) * 0.045 + sin((position.x - position.z) * 2.4 + uTime * 3.1) * 0.016;
    transformed.y += wave;
    vWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`
  );
  shader.fragmentShader = 'uniform float uTime;\nvarying vec3 vWaterWorld;\n' + shader.fragmentShader.replace(
    '#include <dithering_fragment>',
    `vec3 vDirW = normalize(cameraPosition - vWaterWorld);
    float fresnelW = pow(1.0 - clamp(abs(vDirW.y), 0.0, 1.0), 2.4);
    float crestW = smoothstep(0.62, 1.0, sin(vWaterWorld.x * 2.1 + uTime * 2.5) * cos(vWaterWorld.z * 2.3 - uTime * 2.0) * 0.5 + 0.5);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.76, 0.94, 1.0), fresnelW * 0.36);
    gl_FragColor.rgb += vec3(0.18, 0.30, 0.38) * crestW * (0.28 + fresnelW * 0.72);
    #include <dithering_fragment>`
  );
};

/* Northern Lights (Aurora Borealis) Custom GLSL Sky Ribbon */
const auroraUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 } };
const auroraMat = new THREE.ShaderMaterial({
  uniforms: auroraUniforms,
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  vertexShader: `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.x += sin(p.z * 0.06 + uTime * 0.7) * 6.0;
        p.y += cos(p.x * 0.05 + uTime * 0.5) * 2.5;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
  fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uOpacity;
      void main() {
        float bands = sin(vUv.x * 26.0 + uTime * 1.4) * 0.5 + 0.5;
        float shimmer = sin(vUv.x * 64.0 - uTime * 2.3) * 0.5 + 0.5;
        float vertFade = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.35, 1.0, vUv.y));
        vec3 colA = vec3(0.13, 0.92, 0.58);
        vec3 colB = vec3(0.38, 0.42, 0.98);
        vec3 col = mix(colA, colB, sin(vUv.x * 6.28 + uTime * 0.4) * 0.5 + 0.5);
        float alpha = vertFade * (0.35 + 0.65 * bands * shimmer) * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `
});
const auroraMesh = new THREE.Mesh(new THREE.CylinderGeometry(115, 115, 36, 64, 1, true), auroraMat);
scene.add(auroraMesh);

/* Spectral Rainbow Arc Shader */
const rainbowUniforms = { uOpacity: { value: 0 } };
const rainbowMat = new THREE.ShaderMaterial({
  uniforms: rainbowUniforms,
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
  vertexShader: `
      varying vec2 vUv;
      varying vec3 vPos;
      void main() {
        vUv = uv;
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
  fragmentShader: `
      varying vec3 vPos;
      uniform float uOpacity;
      void main() {
        float r = length(vPos.xy);
        float t = clamp((r - 86.0) / 10.0, 0.0, 1.0);
        float edge = sin(t * 3.14159265);
        float angFade = smoothstep(0.0, 14.0, vPos.y);
        vec3 col = mix(vec3(0.55, 0.15, 0.95), vec3(0.15, 0.65, 1.0), smoothstep(0.0, 0.33, t));
        col = mix(col, vec3(0.20, 0.95, 0.45), smoothstep(0.30, 0.60, t));
        col = mix(col, vec3(1.0, 0.85, 0.15), smoothstep(0.55, 0.82, t));
        col = mix(col, vec3(1.0, 0.22, 0.22), smoothstep(0.78, 1.0, t));
        gl_FragColor = vec4(col, edge * edge * angFade * 0.42 * uOpacity);
      }
    `
});
const rainbowMesh = new THREE.Mesh(new THREE.RingGeometry(86, 96, 64, 1, 0, Math.PI), rainbowMat);
rainbowMesh.visible = false;
scene.add(rainbowMesh);

/* 1/4-Resolution HDR Bloom + Radial Sun God-Rays + Underwater Caustics Overlay */
const bloomRT = new THREE.WebGLRenderTarget(
  Math.max(112, Math.floor(window.innerWidth / 4)),
  Math.max(64, Math.floor(window.innerHeight / 4)),
  { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat }
);
const postUniforms = {
  tDiffuse: { value: bloomRT.texture },
  uTexel: { value: new THREE.Vector2(1 / 420, 1 / 240) },
  uSunScreenPos: { value: new THREE.Vector2(0.5, 0.65) },
  uSunWeight: { value: 0.0 },
  uBloomStrength: { value: 0.30 },
  uUnderwater: { value: 0.0 },
  uTime: { value: 0.0 }
};
const postScene = new THREE.Scene();
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const postMat = new THREE.ShaderMaterial({
  uniforms: postUniforms,
  transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false,
  vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `,
  fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec2 uTexel;
      uniform vec2 uSunScreenPos;
      uniform float uSunWeight;
      uniform float uBloomStrength;
      uniform float uUnderwater;
      uniform float uTime;
      varying vec2 vUv;
      vec3 bright(vec3 c) {
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        return c * smoothstep(0.84, 1.12, l);
      }
      void main() {
        vec2 t1 = uTexel * 2.0;
        vec2 t2 = uTexel * 4.2;
        vec3 acc = bright(texture2D(tDiffuse, vUv).rgb) * 0.22;
        acc += bright(texture2D(tDiffuse, vUv + vec2(t1.x, 0.0)).rgb) * 0.10;
        acc += bright(texture2D(tDiffuse, vUv - vec2(t1.x, 0.0)).rgb) * 0.10;
        acc += bright(texture2D(tDiffuse, vUv + vec2(0.0, t1.y)).rgb) * 0.10;
        acc += bright(texture2D(tDiffuse, vUv - vec2(0.0, t1.y)).rgb) * 0.10;
        acc += bright(texture2D(tDiffuse, vUv + vec2(t2.x, t2.y)).rgb) * 0.065;
        acc += bright(texture2D(tDiffuse, vUv + vec2(-t2.x, t2.y)).rgb) * 0.065;
        acc += bright(texture2D(tDiffuse, vUv + vec2(t2.x, -t2.y)).rgb) * 0.065;
        acc += bright(texture2D(tDiffuse, vUv - vec2(t2.x, t2.y)).rgb) * 0.065;
        acc += bright(texture2D(tDiffuse, vUv + vec2(t2.x * 1.2, 0.0)).rgb) * 0.03;
        acc += bright(texture2D(tDiffuse, vUv - vec2(t2.x * 1.2, 0.0)).rgb) * 0.03;
        acc += bright(texture2D(tDiffuse, vUv + vec2(0.0, t2.y * 1.2)).rgb) * 0.03;
        acc += bright(texture2D(tDiffuse, vUv - vec2(0.0, t2.y * 1.2)).rgb) * 0.03;
        vec3 outCol = acc * uBloomStrength;

        if (uSunWeight > 0.01) {
          vec2 delta = (vUv - uSunScreenPos) * (0.44 / 8.0);
          vec2 uvR = vUv;
          float rays = 0.0;
          float decay = 1.0;
          for (int i = 0; i < 8; i++) {
            uvR -= delta;
            vec3 s = texture2D(tDiffuse, clamp(uvR, 0.01, 0.99)).rgb;
            float b = smoothstep(0.72, 1.0, dot(s, vec3(0.333)));
            rays += b * decay;
            decay *= 0.85;
          }
          outCol += vec3(1.0, 0.89, 0.62) * (rays * 0.042 * uSunWeight);
        }

        if (uUnderwater > 0.5) {
          float w = sin(vUv.x * 24.0 + uTime * 2.8) * cos(vUv.y * 18.0 - uTime * 2.2);
          outCol += vec3(0.05, 0.18, 0.25) * smoothstep(0.25, 1.0, w * 0.5 + 0.5);
        }
        gl_FragColor = vec4(outCol, 1.0);
      }
    `
});
postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));
const _sunProj = new THREE.Vector3();

function renderFrame() {
  if (!state.bloomEnabled) {
    renderer.render(scene, camera);
    return;
  }
  postUniforms.uTexel.value.set(1 / Math.max(1, bloomRT.width), 1 / Math.max(1, bloomRT.height));
  _sunProj.copy(sunMesh.position).project(camera);
  const inFront = _sunProj.z < 1.0 && _sunProj.z > -1.0;
  postUniforms.uSunScreenPos.value.set(_sunProj.x * 0.5 + 0.5, _sunProj.y * 0.5 + 0.5);
  const sunElev = state.dimension === 'overworld' ? Math.max(0, Math.sin(state.timeOfDay * Math.PI * 2)) : 0;
  postUniforms.uSunWeight.value = (inFront && sunElev > 0.05 && !state.rain) ? Math.min(1, sunElev * 1.5) : 0;
  postUniforms.uUnderwater.value = (typeof player !== 'undefined' && player.headInWater) ? 1.0 : 0.0;

  const prevShadowAuto = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(bloomRT);
  renderer.render(scene, camera);
  renderer.shadowMap.autoUpdate = prevShadowAuto;
  renderer.setRenderTarget(null);
  renderer.render(scene, camera);
  const prevAuto = renderer.autoClear;
  renderer.autoClear = false;
  renderer.render(postScene, postCam);
  renderer.autoClear = prevAuto;
}

const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x6b8e5e, 0.66);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.05);
sunLight.castShadow = true;
const shadowRes = IS_MOBILE_HW ? 1024 : 2048;
sunLight.shadow.mapSize.set(shadowRes, shadowRes);
sunLight.shadow.camera.near = 1; sunLight.shadow.camera.far = 160;
const sc = 48;
sunLight.shadow.camera.left = -sc; sunLight.shadow.camera.right = sc;
sunLight.shadow.camera.top = sc;  sunLight.shadow.camera.bottom = -sc;
sunLight.shadow.bias = -0.0005;
sunLight.shadow.radius = 2.2;
scene.add(sunLight); scene.add(sunLight.target);

function makeHaloTexture(innerCol, midCol) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const rad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  rad.addColorStop(0, innerCol);
  rad.addColorStop(0.38, midCol);
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rad; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const sunMesh = new THREE.Mesh(new THREE.BoxGeometry(9.5, 9.5, 9.5), new THREE.MeshBasicMaterial({ color: 0xfffbe0, fog: false, depthWrite: false }));
const sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({
  map: makeHaloTexture('rgba(255,250,210,0.9)', 'rgba(253,224,71,0.35)'),
  blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false
}));
sunHalo.scale.set(38, 38, 1);
sunMesh.add(sunHalo);
sunMesh.renderOrder = -90;
scene.add(sunMesh);

const moonMesh = new THREE.Mesh(new THREE.BoxGeometry(6.8, 6.8, 6.8), new THREE.MeshBasicMaterial({ color: 0xf1f5f9, fog: false, depthWrite: false }));
const moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({
  map: makeHaloTexture('rgba(226,232,240,0.65)', 'rgba(148,163,184,0.22)'),
  blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false
}));
moonHalo.scale.set(22, 22, 1);
moonMesh.add(moonHalo);
moonMesh.renderOrder = -90;
scene.add(moonMesh);

const cloudGroup = new THREE.Group();
const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.86 });
for (let i = 0; i < 26; i++) {
  const cw = 11 + Math.random() * 15, cd = 8 + Math.random() * 13;
  const puff = new THREE.Group();
  const baseC = new THREE.Mesh(new THREE.BoxGeometry(cw, 2.0, cd), cloudMat);
  const topC = new THREE.Mesh(new THREE.BoxGeometry(cw * 0.62, 1.5, cd * 0.64), cloudMat);
  topC.position.set((Math.random() - 0.5) * cw * 0.16, 1.55, (Math.random() - 0.5) * cd * 0.16);
  puff.add(baseC, topC);
  puff.position.set((Math.random() - 0.5) * 220, 55 + (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 220);
  cloudGroup.add(puff);
}
scene.add(cloudGroup);

const rainCount = IS_MOBILE_HW ? 380 : 820;
const rainGeo = new THREE.BufferGeometry();
const rainPos = new Float32Array(rainCount * 3);
for (let i = 0; i < rainCount; i++) {
  rainPos[i*3] = (Math.random() - 0.5) * 44; rainPos[i*3+1] = Math.random() * 30; rainPos[i*3+2] = (Math.random() - 0.5) * 44;
}
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rainPoints = new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.18, transparent: true, opacity: 0.72 }));
rainPoints.visible = false;
scene.add(rainPoints);

/* Snowfall Particle System */
const snowCount = IS_MOBILE_HW ? 340 : 720;
const snowGeo = new THREE.BufferGeometry();
const snowPos = new Float32Array(snowCount * 3);
for (let i = 0; i < snowCount; i++) {
  snowPos[i*3] = (Math.random() - 0.5) * 48; snowPos[i*3+1] = Math.random() * 32; snowPos[i*3+2] = (Math.random() - 0.5) * 48;
}
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const snowPoints = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xf8fafc, size: 0.24, transparent: true, opacity: 0.85 }));
snowPoints.visible = false;
scene.add(snowPoints);

/* Living Atmosphere Particles: Night Fireflies, Nether Lava Embers, Underwater Bubbles & Echo Sanctum Orbs */
const fireflyCount = IS_MOBILE_HW ? 55 : 105;
const fireflyGeo = new THREE.BufferGeometry();
const fireflyPos = new Float32Array(fireflyCount * 3);
for (let i = 0; i < fireflyCount; i++) {
  fireflyPos[i * 3] = (Math.random() - 0.5) * 34;
  fireflyPos[i * 3 + 1] = Math.random() * 8 - 2;
  fireflyPos[i * 3 + 2] = (Math.random() - 0.5) * 34;
}
fireflyGeo.setAttribute('position', new THREE.BufferAttribute(fireflyPos, 3));
const fireflyMat = new THREE.PointsMaterial({ color: 0xd9f99d, size: 0.26, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
const fireflyPoints = new THREE.Points(fireflyGeo, fireflyMat);
fireflyPoints.visible = false;
scene.add(fireflyPoints);

const emberCount = IS_MOBILE_HW ? 70 : 140;
const emberGeo = new THREE.BufferGeometry();
const emberPos = new Float32Array(emberCount * 3);
for (let i = 0; i < emberCount; i++) {
  emberPos[i * 3] = (Math.random() - 0.5) * 38;
  emberPos[i * 3 + 1] = Math.random() * 20 - 6;
  emberPos[i * 3 + 2] = (Math.random() - 0.5) * 38;
}
emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
const emberMat = new THREE.PointsMaterial({ color: 0xfb923c, size: 0.24, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
const emberPoints = new THREE.Points(emberGeo, emberMat);
emberPoints.visible = false;
scene.add(emberPoints);

const bubbleCount = IS_MOBILE_HW ? 45 : 85;
const bubbleGeo = new THREE.BufferGeometry();
const bubblePos = new Float32Array(bubbleCount * 3);
for (let i = 0; i < bubbleCount; i++) {
  bubblePos[i * 3] = (Math.random() - 0.5) * 16;
  bubblePos[i * 3 + 1] = Math.random() * 10 - 4;
  bubblePos[i * 3 + 2] = (Math.random() - 0.5) * 16;
}
bubbleGeo.setAttribute('position', new THREE.BufferAttribute(bubblePos, 3));
const bubbleMat = new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.22, transparent: true, opacity: 0.72, depthWrite: false });
const bubblePoints = new THREE.Points(bubbleGeo, bubbleMat);
bubblePoints.visible = false;
scene.add(bubblePoints);

const sanctumOrbCount = IS_MOBILE_HW ? 65 : 130;
const sanctumOrbGeo = new THREE.BufferGeometry();
const sanctumOrbPos = new Float32Array(sanctumOrbCount * 3);
for (let i = 0; i < sanctumOrbCount; i++) {
  sanctumOrbPos[i * 3] = (Math.random() - 0.5) * 44;
  sanctumOrbPos[i * 3 + 1] = Math.random() * 22 - 6;
  sanctumOrbPos[i * 3 + 2] = (Math.random() - 0.5) * 44;
}
sanctumOrbGeo.setAttribute('position', new THREE.BufferAttribute(sanctumOrbPos, 3));
const sanctumOrbMat = new THREE.PointsMaterial({ color: 0x38bdf8, size: 0.30, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
const sanctumOrbPoints = new THREE.Points(sanctumOrbGeo, sanctumOrbMat);
sanctumOrbPoints.visible = false;
scene.add(sanctumOrbPoints);
const _underwaterFog = new THREE.Color(0x0b4f78);

/* 3D Lightning Bolts */
const lightningBolts = [];
function strikeLightning(tx, ty, tz, damageHostiles = true) {
  const pts = [];
  let lx = tx, lz = tz;
  for (let s = 10; s >= 0; s--) {
    const py = ty + s * 4.8;
    if (s > 0 && s < 10) {
      lx = tx + (Math.random() - 0.5) * 3.8;
      lz = tz + (Math.random() - 0.5) * 3.8;
    } else { lx = tx; lz = tz; }
    pts.push(new THREE.Vector3(lx, py, lz));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 1.0 });
  const line = new THREE.Line(geo, mat);
  scene.add(line);
  lightningBolts.push({ line, geo, mat, life: 0.34 });

  const flashEl = document.getElementById('lightning-overlay');
  if (flashEl) {
    flashEl.style.opacity = '0.68';
    setTimeout(() => { flashEl.style.opacity = '0'; }, 110);
  }
  sfx.thunder();
  spawnParticles(tx - 0.5, ty, tz - 0.5, 0x38bdf8, 16);
  spawnParticles(tx - 0.5, ty + 0.5, tz - 0.5, 0xfef08a, 10);

  if (damageHostiles) {
    for (let i = mobs.length - 1; i >= 0; i--) {
      const m = mobs[i];
      if (m.hostile && !m.tamed && Math.hypot(m.x - tx, m.z - tz) < 4.8) {
        const dx = m.x - tx || 0.1, dz = m.z - tz || 0.1, len = Math.hypot(dx, dz) || 1;
        hitMob(i, 18, dx / len, dz / len, true);
      }
    }
  }
}

const highlightBox = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.008, 1.008, 1.008)),
  new THREE.LineBasicMaterial({ color: 0x38bdf8, linewidth: 2 })
);
highlightBox.visible = false;
scene.add(highlightBox);

/* 3D Story Mode Mission Sky Beacon (Vertical glowing pillar marking next objective) */
const missionBeaconMat = new THREE.MeshBasicMaterial({
  color: 0xfacc15, transparent: true, opacity: 0.24, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false
});
const missionBeaconMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.85, 62, 12, 1, true), missionBeaconMat);
missionBeaconMesh.visible = false;
scene.add(missionBeaconMesh);

/* Translucent Block Placement Ghost Preview */
const placePreviewBox = new THREE.Mesh(
  new THREE.BoxGeometry(1.004, 1.004, 1.004),
  new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.16, depthWrite: false })
);
placePreviewBox.visible = false;
scene.add(placePreviewBox);

/* 3D Grappling Hook Laser Tether */
const grappleGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
const grappleLine = new THREE.Line(grappleGeo, new THREE.LineBasicMaterial({ color: 0x38bdf8, linewidth: 3 }));
grappleLine.visible = false;
scene.add(grappleLine);

const crackTextures = [0, 1, 2, 3, 4].map(st => buildCrackTexture(st));
const crackMesh = new THREE.Mesh(
  new THREE.BoxGeometry(1.012, 1.012, 1.012),
  new THREE.MeshBasicMaterial({ map: crackTextures[0], transparent: true, opacity: 0.85, depthWrite: false })
);
crackMesh.visible = false;
scene.add(crackMesh);

/* 3rd-Person Player Avatar + Deployable Sky-Glider Wings */
const playerAvatar = new THREE.Group();
const avMat = (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.65 });
const avBody = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.72, 0.28), avMat(0x0ea5e9));
avBody.position.y = 1.06; avBody.castShadow = true; playerAvatar.add(avBody);
const avHead = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), avMat(0xe2b38c));
avHead.position.y = 1.65; avHead.castShadow = true; playerAvatar.add(avHead);
const avHair = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.48), avMat(0x451a03));
avHair.position.y = 1.84; playerAvatar.add(avHair);
const avLimbs = [];
[[-0.14,0.70,0,0.22,0.70,0.22,0x1e3a8a],[0.14,0.70,0,0.22,0.70,0.22,0x1e3a8a],
 [-0.37,1.38,0,0.20,0.66,0.20,0xe2b38c],[0.37,1.38,0,0.20,0.66,0.20,0xe2b38c]].forEach(([x,y,z,w,h,d,col]) => {
  const pv = new THREE.Group(); pv.position.set(x, y, z);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), avMat(col)); m.position.y = -h / 2; m.castShadow = true;
  pv.add(m); playerAvatar.add(pv); avLimbs.push(pv);
});

const gliderWingsGroup = new THREE.Group();
const wingMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.3, roughness: 0.22, metalness: 0.4 });
const leftWing = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.06, 0.68), wingMat);
leftWing.position.set(-0.78, 1.28, -0.22); leftWing.rotation.set(0.12, 0.18, 0.14);
const rightWing = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.06, 0.68), wingMat);
rightWing.position.set(0.78, 1.28, -0.22); rightWing.rotation.set(0.12, -0.18, -0.14);
gliderWingsGroup.add(leftWing, rightWing);
gliderWingsGroup.visible = false;
playerAvatar.add(gliderWingsGroup);

/* Avatar Turbo Jetpack + Flames */
const jetpackGroup = new THREE.Group();
const jpTankMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.25 });
const jpBandMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.4, roughness: 0.35 });
const jpFlameMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9 });
const jetpackFlames = [];
[-0.14, 0.14].forEach(tx => {
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.48, 10), jpTankMat);
  tank.position.set(tx, 1.08, -0.22);
  const fl = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.42, 8), jpFlameMat);
  fl.rotation.x = Math.PI; fl.position.set(tx, 0.66, -0.22); fl.visible = false;
  jetpackGroup.add(tank, fl);
  jetpackFlames.push(fl);
});
const jpBand = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.18), jpBandMat);
jpBand.position.set(0, 1.12, -0.20);
jetpackGroup.add(jpBand);
jetpackGroup.visible = false;
playerAvatar.add(jetpackGroup);

playerAvatar.visible = false;
scene.add(playerAvatar);

/* 1st-Person Held Item / Hand Model */
const handGroup = new THREE.Group();
const handArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 0.18), new THREE.MeshStandardMaterial({ color: 0xe2b38c, roughness: 0.65 }));
handArmMesh.rotation.set(0.35, -0.3, 0.15);
const heldBlockGeo = new THREE.BoxGeometry(0.26, 0.26, 0.26);
const heldBlockMat = new THREE.MeshStandardMaterial({ map: atlasTex, bumpMap: bumpTex, bumpScale: 0.02, roughness: 0.65, transparent: true, alphaTest: 0.12 });
const heldBlockMesh = new THREE.Mesh(heldBlockGeo, heldBlockMat);
heldBlockMesh.rotation.set(0.12, -0.45, 0.05); heldBlockMesh.visible = false;
const heldItemMat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.1, side: THREE.DoubleSide });
const heldItemMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.36), heldItemMat);
heldItemMesh.rotation.set(0.05, -0.55, 0.12); heldItemMesh.visible = false;
const held3DToolRoot = new THREE.Group();
held3DToolRoot.visible = false;
handGroup.add(handArmMesh, heldBlockMesh, heldItemMesh, held3DToolRoot);
handGroup.position.set(0.42, -0.34, -0.56);
camera.add(handGroup);

const held3DToolCache = {};
function get3DHeldToolModel(itemId) {
  if (held3DToolCache[itemId] !== undefined) return held3DToolCache[itemId];
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.75 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.4 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.82, roughness: 0.2 });
  const tierMat = (hex, metal = 0.7, rough = 0.24, em = 0x000000) =>
    new THREE.MeshStandardMaterial({ color: hex, metalness: metal, roughness: rough, emissive: em, emissiveIntensity: em ? 0.35 : 0 });

  const pickColor = (id) => {
    if (id === BLOCK.WOOD_PICKAXE || id === BLOCK.WOOD_SWORD) return tierMat(0xb48248, 0.05, 0.78);
    if (id === BLOCK.STONE_PICKAXE) return tierMat(0x94a3b8, 0.12, 0.72);
    if (id === BLOCK.IRON_PICKAXE || id === BLOCK.IRON_SWORD || id === BLOCK.IRON_AXE || id === BLOCK.IRON_SHOVEL) return tierMat(0xe2e8f0, 0.82, 0.22);
    return tierMat(0x22d3ee, 0.78, 0.18, 0x0284c7);
  };

  if (itemId === BLOCK.WOOD_SWORD || itemId === BLOCK.IRON_SWORD || itemId === BLOCK.DIAMOND_SWORD) {
    const bm = pickColor(itemId);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.05), woodMat); grip.position.y = -0.11;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.065), goldMat); guard.position.y = -0.02;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.42, 0.028), bm); blade.position.y = 0.21;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.08, 0.024), bm); tip.position.y = 0.44;
    g.add(grip, guard, blade, tip);
    g.rotation.set(-0.35, -0.45, 0.18);
    g.position.set(0.02, 0.04, -0.06);
  } else if (itemId === BLOCK.WOOD_PICKAXE || itemId === BLOCK.STONE_PICKAXE || itemId === BLOCK.IRON_PICKAXE || itemId === BLOCK.DIAMOND_PICKAXE) {
    const hm = pickColor(itemId);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.46, 0.045), woodMat); shaft.position.y = 0.05;
    const headC = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.075, 0.22), hm); headC.position.set(0, 0.26, 0);
    const tipF = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.065, 0.15), hm); tipF.position.set(0, 0.22, -0.15); tipF.rotation.x = 0.35;
    const tipB = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.065, 0.14), hm); tipB.position.set(0, 0.22, 0.14); tipB.rotation.x = -0.35;
    g.add(shaft, headC, tipF, tipB);
    g.rotation.set(-0.22, -0.32, 0.12);
    g.position.set(0.02, 0.02, -0.05);
  } else if (itemId === BLOCK.IRON_AXE || itemId === BLOCK.DIAMOND_AXE) {
    const hm = pickColor(itemId);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.46, 0.046), woodMat); shaft.position.y = 0.05;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.18), hm); blade.position.set(0, 0.22, -0.09);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.21, 0.07), hm); edge.position.set(0, 0.21, -0.18);
    g.add(shaft, blade, edge);
    g.rotation.set(-0.2, -0.35, 0.12);
    g.position.set(0.02, 0.02, -0.05);
  } else if (itemId === BLOCK.IRON_SHOVEL || itemId === BLOCK.DIAMOND_SHOVEL) {
    const hm = pickColor(itemId);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.44, 0.042), woodMat); shaft.position.y = 0.03;
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.17, 0.03), hm); scoop.position.set(0, 0.29, 0);
    g.add(shaft, scoop);
    g.rotation.set(-0.28, -0.35, 0.15);
    g.position.set(0.02, 0.02, -0.05);
  } else if (itemId === BLOCK.ENCHANTED_TRIDENT) {
    const cyanM = tierMat(0x38bdf8, 0.72, 0.16, 0x0ea5e9);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.56, 0.045), cyanM); shaft.position.y = 0.04;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.055), goldMat); bar.position.y = 0.30;
    const pC = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.20, 0.04), cyanM); pC.position.y = 0.40;
    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.16, 0.036), goldMat); pL.position.set(-0.10, 0.38, 0);
    const pR = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.16, 0.036), goldMat); pR.position.set(0.10, 0.38, 0);
    g.add(shaft, bar, pC, pL, pR);
    g.rotation.set(-0.52, -0.25, 0.14);
    g.position.set(0.02, 0.02, -0.06);
  } else if (itemId === BLOCK.ROCKET_LAUNCHER) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.62, 10), darkMat);
    tube.rotation.x = Math.PI / 2;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.084, 0.08, 10), goldMat);
    band.rotation.x = Math.PI / 2; band.position.z = -0.18;
    const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.16, 10), tierMat(0xef4444, 0.4, 0.3, 0xf97316));
    warhead.rotation.x = -Math.PI / 2; warhead.position.z = -0.36;
    g.add(tube, band, warhead);
    g.position.set(0.02, 0.05, -0.04);
    g.rotation.set(0.04, -0.12, 0);
  } else if (itemId === BLOCK.BOW) {
    const limbT = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.04), woodMat); limbT.position.set(0, 0.14, -0.04); limbT.rotation.x = 0.32;
    const limbB = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.04), woodMat); limbB.position.set(0, -0.10, -0.04); limbB.rotation.x = -0.32;
    const str = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.42, 0.012), new THREE.MeshBasicMaterial({ color: 0xf8fafc })); str.position.set(0, 0.02, 0.04);
    const arr = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 0.34), tierMat(0xe2e8f0, 0.5, 0.4)); arr.position.set(0, 0.02, -0.08);
    g.add(limbT, limbB, str, arr);
    g.rotation.set(0.06, -0.28, 0.08);
  } else if (itemId === BLOCK.GRAPPLING_HOOK) {
    const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.18, 10), darkMat);
    reel.rotation.x = Math.PI / 2;
    const ring = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.04), tierMat(0x38bdf8, 0.6, 0.2, 0x0ea5e9)); ring.position.z = -0.11;
    const claw1 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.03), goldMat); claw1.position.set(0, 0.08, -0.18); claw1.rotation.x = 0.5;
    const claw2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.03), goldMat); claw2.position.set(0, 0, -0.18);
    g.add(reel, ring, claw1, claw2);
    g.position.set(0.02, 0.02, -0.04);
  } else if (itemId === BLOCK.RIFT_KEY) {
    const cyanGem = tierMat(0x22d3ee, 0.4, 0.15, 0x06b6d4);
    const bow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.04), goldMat); bow.position.y = -0.06;
    const gem = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.055), cyanGem); gem.position.y = -0.06;
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.04), goldMat); stem.position.y = 0.16;
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.036, 0.04), goldMat); t1.position.set(0.06, 0.24, 0);
    const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.036, 0.04), goldMat); t2.position.set(0.06, 0.31, 0);
    g.add(bow, gem, stem, t1, t2);
    g.rotation.set(-0.28, -0.35, 0.18);
    g.position.set(0.02, 0.02, -0.05);
  } else if (itemId === BLOCK.AEGIS_SHIELD) {
    const shPlate = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.045), tierMat(0x1e3a8a, 0.65, 0.28));
    const shRim = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.47, 0.032), goldMat); shRim.position.z = -0.008;
    const shBoss = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.065), tierMat(0x38bdf8, 0.5, 0.15, 0x0ea5e9));
    g.add(shRim, shPlate, shBoss);
    g.rotation.set(0.06, -0.38, 0.04);
    g.position.set(-0.04, 0.02, -0.06);
  } else if (itemId === BLOCK.FISHING_ROD) {
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.58, 0.036), woodMat); pole.position.y = 0.12;
    const reel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.07), goldMat); reel.position.set(0, -0.04, 0.03);
    const tipBob = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), tierMat(0xef4444, 0.2, 0.4, 0xdc2626)); tipBob.position.set(0, 0.32, -0.08);
    g.add(pole, reel, tipBob);
    g.rotation.set(-0.48, -0.25, 0.12);
    g.position.set(0.02, 0.02, -0.06);
  } else if (itemId === BLOCK.CRYO_CORE || itemId === BLOCK.ABYSS_PEARL) {
    const cHex = itemId === BLOCK.CRYO_CORE ? 0x38bdf8 : 0x06b6d4;
    const eHex = itemId === BLOCK.CRYO_CORE ? 0xbae6fd : 0xa855f7;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), tierMat(cHex, 0.35, 0.12, eHex));
    gem.position.y = 0.08;
    g.add(gem);
  } else if (itemId === BLOCK.TORCH) {
    const stick = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.34, 0.055), woodMat); stick.position.y = -0.02;
    const flameO = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.095, 0.075), new THREE.MeshBasicMaterial({ color: 0xf97316 })); flameO.position.y = 0.18;
    const flameI = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.065, 0.045), new THREE.MeshBasicMaterial({ color: 0xfef08a })); flameI.position.y = 0.21;
    g.add(stick, flameO, flameI);
    g.rotation.set(0.18, -0.35, 0.12);
    g.position.set(0.01, -0.02, -0.04);
  } else {
    held3DToolCache[itemId] = null;
    return null;
  }

  held3DToolCache[itemId] = g;
  return g;
}

const heldItemTexCache = {};
function setBoxAtlasUVs(geo, blockId) {
  const uvAttr = geo.attributes.uv;
  const faceTiles = [
    getBlockFaceTile(blockId, 2), getBlockFaceTile(blockId, 2), getBlockFaceTile(blockId, 0),
    getBlockFaceTile(blockId, 1), getBlockFaceTile(blockId, 2), getBlockFaceTile(blockId, 2)
  ];
  const uStep = 1 / ATLAS_COLS, vStep = 1 / ATLAS_ROWS, eps = 0.002;
  for (let f = 0; f < 6; f++) {
    const t = faceTiles[f], tx = t % ATLAS_COLS, ty = Math.floor(t / ATLAS_COLS);
    const u0 = tx * uStep + eps, u1 = (tx + 1) * uStep - eps;
    const v1 = 1 - ty * vStep - eps, v0 = 1 - (ty + 1) * vStep + eps;
    const base = f * 4;
    uvAttr.setXY(base + 0, u0, v1); uvAttr.setXY(base + 1, u1, v1);
    uvAttr.setXY(base + 2, u0, v0); uvAttr.setXY(base + 3, u1, v0);
  }
  uvAttr.needsUpdate = true;
}

const torchLight = new THREE.PointLight(0xffae42, 0, 14); scene.add(torchLight);
const placedLightPool = [];
for (let i = 0; i < 6; i++) { const pl = new THREE.PointLight(0xffa94d, 0, 13); scene.add(pl); placedLightPool.push(pl); }

/* Cel-Outline Helper */
const celOutlines = [];
const celOutlineMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.BackSide });
celOutlineMat.userData.shared = true;
function attachCelOutline(mesh, scale = 1.04) {
  const outline = new THREE.Mesh(mesh.geometry, celOutlineMat);
  outline.scale.setScalar(scale);
  outline.visible = typeof state !== 'undefined' && !!state.celShaded;
  outline.userData.isCelOutline = true;
  mesh.add(outline);
  celOutlines.push(outline);
}
function disposeMaterialSafe(mat, seenMats, seenTex) {
  if (!mat || (mat.userData && mat.userData.shared) || seenMats.has(mat)) return;
  seenMats.add(mat);
  ['map', 'bumpMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap'].forEach(prop => {
    const tex = mat[prop];
    if (tex && typeof tex.dispose === 'function' && !(tex.userData && tex.userData.shared) && !seenTex.has(tex)) {
      seenTex.add(tex);
      tex.dispose();
    }
  });
  if (typeof mat.dispose === 'function') mat.dispose();
}
function cleanupEntityMesh(root, disposeGeo = true) {
  if (!root) return;
  scene.remove(root);
  const rmOutlines = new Set();
  const seenGeos = new Set();
  const seenMats = new Set();
  const seenTex = new Set();
  root.traverse(obj => {
    if (obj.userData && obj.userData.isCelOutline) {
      rmOutlines.add(obj);
      return;
    }
    if (disposeGeo && (obj.isMesh || obj.isLine || obj.isPoints) && obj.geometry && !(obj.geometry.userData && obj.geometry.userData.shared) && !seenGeos.has(obj.geometry)) {
      seenGeos.add(obj.geometry);
      obj.geometry.dispose();
    }
    if ((obj.isMesh || obj.isSprite || obj.isLine || obj.isPoints) && obj.material) {
      if (Array.isArray(obj.material)) {
        for (let i = 0; i < obj.material.length; i++) disposeMaterialSafe(obj.material[i], seenMats, seenTex);
      } else {
        disposeMaterialSafe(obj.material, seenMats, seenTex);
      }
    }
  });
  if (rmOutlines.size > 0) {
    for (let i = celOutlines.length - 1; i >= 0; i--) {
      if (rmOutlines.has(celOutlines[i])) celOutlines.splice(i, 1);
    }
  }
}

/* GT-Super Sports Car (Headlights, Brake Lights & Nitro Exhaust Flames) */
const cars = [];
function createCarMesh(paintHex = 0xef4444) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: paintHex, roughness: 0.2, metalness: 0.45 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.65 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.2 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0x991b1b });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.52, 3.25), bodyMat);
  chassis.position.y = 0.52; chassis.castShadow = true; attachCelOutline(chassis, 1.03); g.add(chassis);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.50, 1.55), glassMat);
  cabin.position.set(0, 0.98, -0.15); cabin.castShadow = true; g.add(cabin);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.10, 1.35), bodyMat);
  roof.position.set(0, 1.24, -0.20); g.add(roof);
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.08, 0.28), bodyMat);
  spoiler.position.set(0, 0.92, -1.52); g.add(spoiler);

  const headlights = [], taillights = [];
  [-0.56, 0.56].forEach(lx => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.14, 0.06), glowMat.clone()); hl.position.set(lx, 0.56, 1.63); g.add(hl); headlights.push(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.06), tailMat.clone()); tl.position.set(lx, 0.58, -1.63); g.add(tl); taillights.push(tl);
  });

  const nitroFlames = [];
  const nMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });
  [-0.42, 0.42].forEach(sx => {
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.8, 8), nMat);
    fl.rotation.x = -Math.PI / 2; fl.position.set(sx, 0.36, -2.05); fl.visible = false;
    g.add(fl); nitroFlames.push(fl);
  });

  const headLight = new THREE.PointLight(0xfef08a, 0, 14);
  headLight.position.set(0, 0.9, 2.3); g.add(headLight);

  const wheels = [];
  const wGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 16); wGeo.rotateZ(Math.PI / 2);
  const rGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.26, 12); rGeo.rotateZ(Math.PI / 2);
  [[-0.86, 0.34, 1.02], [0.86, 0.34, 1.02], [-0.86, 0.34, -1.02], [0.86, 0.34, -1.02]].forEach(([wx, wy, wz]) => {
    const wg = new THREE.Group(); wg.position.set(wx, wy, wz);
    wg.add(new THREE.Mesh(wGeo, wheelMat), new THREE.Mesh(rGeo, rimMat));
    g.add(wg); wheels.push(wg);
  });
  return { mesh: g, bodyMat, wheels, headlights, taillights, nitroFlames, headLight };
}

function spawnCar(x, y, z, colorHex = 0xef4444) {
  const obj = createCarMesh(colorHex);
  obj.mesh.position.set(x, y, z); scene.add(obj.mesh);
  cars.push({ ...obj, x, y, z, yaw: 0, speed: 0, driftAngle: 0, nitro: 100, vy: 0 });
  return cars[cars.length - 1];
}

function findNearestCar(maxDist = 4.2) {
  let best = null, bestD = maxDist;
  for (let i = 0; i < cars.length; i++) {
    const d = Math.hypot(cars[i].x - player.x, cars[i].y - player.y, cars[i].z - player.z);
    if (d < bestD) { bestD = d; best = cars[i]; }
  }
  return best;
}

/* Flyable Royal Voxel Chopper */
const choppers = [];
function spawnChopper(x, y, z) {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.48, roughness: 0.24 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8, roughness: 0.22 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.56, roughness: 0.12 });
  const rotorMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.6 });

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.08, 3.1), hullMat);
  cabin.position.set(0, 1.05, 0.15); cabin.castShadow = true; attachCelOutline(cabin, 1.03); g.add(cabin);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.78, 1.15), glassMat);
  nose.position.set(0, 1.12, 1.55); g.add(nose);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.2, 3.15), goldMat);
  stripe.position.set(0, 0.88, 0.15); g.add(stripe);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 2.7), hullMat);
  tail.position.set(0, 1.22, -2.55); tail.castShadow = true; g.add(tail);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 0.55), goldMat);
  fin.position.set(0, 1.55, -3.72); g.add(fin);

  [-0.72, 0.72].forEach(sx => {
    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 3.2), goldMat);
    skid.position.set(sx, 0.12, 0.15); g.add(skid);
  });

  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.82, 0.1);
  mainRotor.add(
    new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.05, 0.28), rotorMat),
    new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 6.4), rotorMat)
  );
  g.add(mainRotor);

  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.18, 1.55, -3.72);
  tailRotor.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.25, 0.16), goldMat));
  g.add(tailRotor);

  g.position.set(x, y, z); scene.add(g);
  choppers.push({ mesh: g, mainRotor, tailRotor, x, y, z, vx: 0, vy: 0, vz: 0, yaw: 0, pitchTilt: 0, rollTilt: 0, rotorSpeed: 0 });
  return choppers[choppers.length - 1];
}

function findNearestChopper(maxDist = 4.5) {
  let best = null, bestD = maxDist;
  for (let i = 0; i < choppers.length; i++) {
    const d = Math.hypot(choppers[i].x - player.x, choppers[i].y - player.y, choppers[i].z - player.z);
    if (d < bestD) { bestD = d; best = choppers[i]; }
  }
  return best;
}

/* Hydro-Jet Speedboats */
const boats = [];
function spawnBoat(x, y, z) {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.22 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.22, metalness: 0.38 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8, roughness: 0.2 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.62, roughness: 0.1 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.44, 3.6), hullMat);
  deck.position.set(0, 0.32, 0); deck.castShadow = true; attachCelOutline(deck, 1.03); g.add(deck);
  const prow = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.36, 1.1), trimMat);
  prow.position.set(0, 0.42, 2.05); g.add(prow);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.12, 3.65), goldMat);
  stripe.position.set(0, 0.50, 0); g.add(stripe);
  const wind = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.42, 0.14), glassMat);
  wind.position.set(0, 0.72, 0.95); wind.rotation.x = -0.35; g.add(wind);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.32, 0.85), trimMat);
  seat.position.set(0, 0.62, -0.35); g.add(seat);
  const motor = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 0.52), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
  motor.position.set(0, 0.45, -1.98); g.add(motor);
  const prop = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.08), goldMat);
  prop.position.set(0, 0.18, -2.26); g.add(prop);

  g.position.set(x, y, z); scene.add(g);
  boats.push({ mesh: g, prop, x, y, z, yaw: 0, speed: 0, vy: 0 });
  return boats[boats.length - 1];
}
function findNearestBoat(maxDist = 4.6) {
  let best = null, bestD = maxDist;
  for (let i = 0; i < boats.length; i++) {
    const d = Math.hypot(boats[i].x - player.x, boats[i].y - player.y, boats[i].z - player.z);
    if (d < bestD) { bestD = d; best = boats[i]; }
  }
  return best;
}

/* All-Terrain Neon Hoverbikes & Deep-Sea Mini-Subs + Garage Paint Presets */
const VEHICLE_PAINTS = [
  { name: 'Crimson Royal', body: 0xef4444, glow: 0x38bdf8 },
  { name: 'Cyber Cyan', body: 0x0ea5e9, glow: 0x22d3ee },
  { name: 'Sovereign Gold', body: 0xeab308, glow: 0xfef08a },
  { name: 'Emerald Viper', body: 0x10b981, glow: 0x4ade80 },
  { name: 'Violet Phantom', body: 0x7c3aed, glow: 0xe879f9 },
  { name: 'Arctic Stealth', body: 0xf1f5f9, glow: 0x38bdf8 }
];

const hoverbikes = [];
function spawnHoverbike(x, y, z, colorHex = 0x0ea5e9) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.18, metalness: 0.55 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.5 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.82, roughness: 0.2 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.38, 2.65), bodyMat);
  hull.position.y = 0.62; hull.castShadow = true; attachCelOutline(hull, 1.04); g.add(hull);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.28, 0.85), bodyMat);
  nose.position.set(0, 0.72, 1.32); nose.rotation.x = 0.22; g.add(nose);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.18, 0.88), darkMat);
  seat.position.set(0, 0.86, -0.18); g.add(seat);
  const bars = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.08), goldMat);
  bars.position.set(0, 1.04, 0.58); g.add(bars);

  const hoverPads = [];
  [-0.92, 0.92].forEach(pz => {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 0.14, 12), darkMat);
    pod.position.set(0, 0.32, pz); g.add(pod);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 12), glowMat);
    ring.position.set(0, 0.24, pz); g.add(ring); hoverPads.push(ring);
  });
  const thruster = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.75, 8), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 }));
  thruster.rotation.x = -Math.PI / 2; thruster.position.set(0, 0.62, -1.68); thruster.visible = false; g.add(thruster);

  g.position.set(x, y, z); scene.add(g);
  hoverbikes.push({ mesh: g, bodyMat, glowMat, thruster, x, y, z, yaw: 0, speed: 0, vy: 0, nitro: 100, paintIdx: 1, engineTier: 1 });
  return hoverbikes[hoverbikes.length - 1];
}
function findNearestHoverbike(maxDist = 4.4) {
  let best = null, bestD = maxDist;
  for (let i = 0; i < hoverbikes.length; i++) {
    const d = Math.hypot(hoverbikes[i].x - player.x, hoverbikes[i].y - player.y, hoverbikes[i].z - player.z);
    if (d < bestD) { bestD = d; best = hoverbikes[i]; }
  }
  return best;
}

const minisubs = [];
function spawnMinisub(x, y, z) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.24, metalness: 0.42 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.52, roughness: 0.08 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.68, 1.12, 2.75), bodyMat);
  hull.position.y = 0.72; hull.castShadow = true; attachCelOutline(hull, 1.03); g.add(hull);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.78, 14, 12), glassMat);
  dome.position.set(0, 0.88, 0.85); g.add(dome);
  const tower = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, 0.78), bodyMat);
  tower.position.set(0, 1.48, -0.15); g.add(tower);
  const prop = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 0.08), trimMat);
  prop.position.set(0, 0.68, -1.48); g.add(prop);
  const subLight = new THREE.PointLight(0xe0f2fe, 0, 18);
  subLight.position.set(0, 0.85, 2.1); g.add(subLight);

  g.position.set(x, y, z); scene.add(g);
  minisubs.push({ mesh: g, bodyMat, prop, subLight, x, y, z, vx: 0, vy: 0, vz: 0, yaw: 0, speed: 0, paintIdx: 2, engineTier: 1 });
  return minisubs[minisubs.length - 1];
}
function findNearestMinisub(maxDist = 4.8) {
  let best = null, bestD = maxDist;
  for (let i = 0; i < minisubs.length; i++) {
    const d = Math.hypot(minisubs[i].x - player.x, minisubs[i].y - player.y, minisubs[i].z - player.z);
    if (d < bestD) { bestD = d; best = minisubs[i]; }
  }
  return best;
}

/* Reusable 3D Fishing Bobber, Co-op Ping Beacon & Pooled Drift/Footprint Decals */
const fishingBobberMesh = new THREE.Group();
const bobTop = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.12, 0.20), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
bobTop.position.y = 0.06;
const bobBot = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.12, 0.20), new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
bobBot.position.y = -0.06;
fishingBobberMesh.add(bobTop, bobBot);
fishingBobberMesh.visible = false;
scene.add(fishingBobberMesh);

const fishingLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
const fishingLine = new THREE.Line(fishingLineGeo, new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.8 }));
fishingLine.visible = false;
scene.add(fishingLine);

const coopPingMat = new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.35, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
const coopPingMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.55, 48, 10, 1, true), coopPingMat);
coopPingMesh.visible = false;
scene.add(coopPingMesh);

const MAX_DECALS = IS_MOBILE_HW ? 12 : 24;
const decalGeo = new THREE.PlaneGeometry(0.46, 0.72);
decalGeo.rotateX(-Math.PI / 2);
const skidDecalMat = new THREE.MeshBasicMaterial({ color: 0x111827, transparent: true, opacity: 0.42, depthWrite: false });
const stepDecalMat = new THREE.MeshBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.25, depthWrite: false });
const decalPool = [];
let decalIdx = 0;
function spawnGroundDecal(x, y, z, yaw, isSkid = false) {
  let d = decalPool[decalIdx];
  if (!d) {
    const m = new THREE.Mesh(decalGeo, isSkid ? skidDecalMat : stepDecalMat);
    scene.add(m);
    d = { mesh: m };
    decalPool[decalIdx] = d;
  }
  d.mesh.material = isSkid ? skidDecalMat : stepDecalMat;
  d.mesh.scale.set(isSkid ? 1.15 : 0.62, 1, isSkid ? 1.25 : 0.65);
  d.mesh.position.set(x, y + 0.018, z);
  d.mesh.rotation.y = yaw;
  d.mesh.visible = true;
  decalIdx = (decalIdx + 1) % MAX_DECALS;
}

/* Enchanted Storm Tridents & Royal Rockets */
const tridents = [];
const tridentShaftGeo = new THREE.BoxGeometry(0.07, 0.07, 1.35);
const tridentProngGeo = new THREE.BoxGeometry(0.36, 0.06, 0.34);
const tridentShaftMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, metalness: 0.6, roughness: 0.2 });
const tridentProngMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0x38bdf8, metalness: 0.8 });
function throwTrident() {
  if (state.mode === 'survival' && tridents.length > 0) {
    showToast('Storm Trident is returning!');
    return;
  }
  sfx.trident();
  player.swingTime = 0.24;
  _rayDir.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(tridentShaftGeo, tridentShaftMat);
  const prong = new THREE.Mesh(tridentProngGeo, tridentProngMat);
  prong.position.z = 0.66;
  g.add(shaft, prong);
  const sx = player.x + _rayDir.x * 0.7, sy = player.y + 1.52 + _rayDir.y * 0.7, sz = player.z + _rayDir.z * 0.7;
  g.position.set(sx, sy, sz); scene.add(g);
  tridents.push({ mesh: g, x: sx, y: sy, z: sz, vx: _rayDir.x * 32, vy: _rayDir.y * 32 + 1.2, vz: _rayDir.z * 32, returning: false, life: 5.0 });
}

const rockets = [];
const rocketGeo = new THREE.BoxGeometry(0.16, 0.16, 0.56);
const rocketMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xf97316, emissiveIntensity: 0.6 });
function fireRocket() {
  if (player.rocketCd > 0) return;
  player.rocketCd = 0.45;
  sfx.rocket();
  player.swingTime = 0.22;
  _rayDir.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  const m = new THREE.Mesh(rocketGeo, rocketMat);
  const sx = player.x + _rayDir.x * 0.75, sy = player.y + 1.5 + _rayDir.y * 0.75, sz = player.z + _rayDir.z * 0.75;
  m.position.set(sx, sy, sz);
  m.lookAt(sx + _rayDir.x, sy + _rayDir.y, sz + _rayDir.z);
  scene.add(m);
  rockets.push({ mesh: m, x: sx, y: sy, z: sz, vx: _rayDir.x * 28, vy: _rayDir.y * 28, vz: _rayDir.z * 28, life: 4.0 });
}

const primedTNTs = [];
const tntGeo = new THREE.BoxGeometry(0.98, 0.98, 0.98);
setBoxAtlasUVs(tntGeo, BLOCK.TNT);
function spawnPrimedTNT(x, y, z) {
  const mat = new THREE.MeshStandardMaterial({ map: atlasTex, emissive: 0x000000 });
  const mesh = new THREE.Mesh(tntGeo, mat);
  mesh.position.set(x + 0.5, y + 0.5, z + 0.5); scene.add(mesh);
  primedTNTs.push({ mesh, mat, x: x + 0.5, y: y + 0.5, z: z + 0.5, vx: (Math.random() - 0.5) * 1.4, vy: 3.4, vz: (Math.random() - 0.5) * 1.4, fuse: 1.45 });
}

const arrows = [];
const arrowGeo = new THREE.BoxGeometry(0.06, 0.06, 0.65);
const arrowMat = new THREE.MeshStandardMaterial({ color: 0xd6b482, roughness: 0.6 });
function shootArrow() {
  if (state.mode === 'survival' && countItem(BLOCK.ARROW) <= 0) { showToast('Out of Arrows! Craft more in [E]'); return; }
  if (state.mode === 'survival') consumeItem(BLOCK.ARROW, 1);
  sfx.bowShoot();
  player.swingTime = 0.22;
  _rayDir.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  const m = new THREE.Mesh(arrowGeo, arrowMat);
  const sx = player.x + _rayDir.x * 0.6, sy = player.y + 1.55 + _rayDir.y * 0.6, sz = player.z + _rayDir.z * 0.6;
  m.position.set(sx, sy, sz); scene.add(m);
  arrows.push({ mesh: m, x: sx, y: sy, z: sz, vx: _rayDir.x * 26, vy: _rayDir.y * 26 + 2.2, vz: _rayDir.z * 26, stuck: false, life: 8 });
}

const particles = [];
const particleGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
const particleMatCache = {};
function spawnParticles(x, y, z, colorHex, count = 12) {
  if (!particleMatCache[colorHex]) particleMatCache[colorHex] = new THREE.MeshLambertMaterial({ color: colorHex });
  const mat = particleMatCache[colorHex];
  const spawnN = IS_MOBILE_HW ? Math.max(1, Math.ceil(count * 0.55)) : count;
  while (particles.length + spawnN > MAX_PARTICLES && particles.length > 0) {
    const old = particles.shift();
    scene.remove(old.mesh);
  }
  for (let i = 0; i < spawnN; i++) {
    const m = new THREE.Mesh(particleGeo, mat);
    m.position.set(x + 0.5 + (Math.random()-0.5)*0.5, y + 0.5 + (Math.random()-0.5)*0.5, z + 0.5 + (Math.random()-0.5)*0.5);
    scene.add(m);
    particles.push({ mesh: m, vx: (Math.random() - 0.5) * 4.5, vy: 1.5 + Math.random() * 3.8, vz: (Math.random() - 0.5) * 4.5, life: 0.55 + Math.random() * 0.35 });
  }
}

/* 3D Rotating Physical Dropped Item Pickups */
const droppedItems = [];
const dropBoxGeoCache = {};
const dropPlaneGeo = new THREE.PlaneGeometry(0.42, 0.42);
const dropItemMatCache = {};
function spawnDroppedItem(x, y, z, itemId, count = 1, delayPickup = 0.25) {
  if (!itemId || !ITEM_DEF[itemId]) return;
  const def = ITEM_DEF[itemId];
  let mesh;
  if (!def.isItem && itemId !== BLOCK.TORCH && !def.cross && itemId !== BLOCK.DOOR_CLOSED) {
    if (!dropBoxGeoCache[itemId]) {
      const g = new THREE.BoxGeometry(0.32, 0.32, 0.32);
      setBoxAtlasUVs(g, itemId);
      dropBoxGeoCache[itemId] = g;
    }
    mesh = new THREE.Mesh(dropBoxGeoCache[itemId], opaqueMat);
  } else {
    if (!heldItemTexCache[itemId]) {
      const tex = new THREE.CanvasTexture(getItemIconCanvas(itemId, colCanvas));
      tex.encoding = THREE.sRGBEncoding; heldItemTexCache[itemId] = tex;
    }
    if (!dropItemMatCache[itemId]) {
      dropItemMatCache[itemId] = new THREE.MeshBasicMaterial({ map: heldItemTexCache[itemId], transparent: true, alphaTest: 0.1, side: THREE.DoubleSide });
    }
    mesh = new THREE.Mesh(dropPlaneGeo, dropItemMatCache[itemId]);
  }
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  scene.add(mesh);
  droppedItems.push({
    mesh, itemId, count, x, y, z,
    vx: (Math.random() - 0.5) * 2.4, vy: 2.8 + Math.random() * 1.4, vz: (Math.random() - 0.5) * 2.4,
    age: 0, delayPickup
  });
}

function updateDroppedItems(dt) {
  for (let i = droppedItems.length - 1; i >= 0; i--) {
    const d = droppedItems[i];
    d.age += dt;
    if (d.age > 45) { scene.remove(d.mesh); droppedItems.splice(i, 1); continue; }
    d.vy -= 16 * dt;
    const nx = d.x + d.vx * dt, ny = d.y + d.vy * dt, nz = d.z + d.vz * dt;
    if (!state.world.isSolid(Math.floor(nx), Math.floor(d.y), Math.floor(nz))) { d.x = nx; d.z = nz; }
    if (!state.world.isSolid(Math.floor(d.x), Math.floor(ny - 0.18), Math.floor(d.z))) { d.y = ny; }
    else { const damp = Math.pow(0.08, dt); d.vy = 0; d.y = Math.floor(ny - 0.18) + 1.18; d.vx *= damp; d.vz *= damp; }

    const dist = Math.hypot(player.x - d.x, (player.y + 0.9) - d.y, player.z - d.z);
    if (d.age >= d.delayPickup && dist < 3.4 && (typeof canFitItem !== 'function' || canFitItem(d.itemId, 1))) {
      d.x += (player.x - d.x) * Math.min(1, dt * 11);
      d.y += ((player.y + 0.9) - d.y) * Math.min(1, dt * 11);
      d.z += (player.z - d.z) * Math.min(1, dt * 11);
      if (dist < 1.15) {
        const added = addItemToInventory(d.itemId, d.count);
        if (added) {
          sfx.pickup();
          scene.remove(d.mesh);
          droppedItems.splice(i, 1);
          continue;
        }
      }
    }
    d.mesh.position.set(d.x, d.y + Math.sin(d.age * 3.5) * 0.08, d.z);
    d.mesh.rotation.y += dt * 2.6;
  }
}
