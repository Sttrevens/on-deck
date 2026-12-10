import * as THREE from 'three';

const padLabelCache = new Map();

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d')];
}

// Procedural club / studio IBL so anodized aluminum, vinyl grooves, chrome knobs,
// and the dark club floor pick up crisp realistic highlights without external HDR files.
export function createClubEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x070a16);

  const panel = (color, intensity, w, h, pos, look = [0, 0, 0]) => {
    const c = new THREE.Color(color).multiplyScalar(intensity);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })
    );
    m.position.set(...pos);
    m.lookAt(...look);
    envScene.add(m);
  };

  // Warm tungsten overhead deck wash + cyan/magenta concert rig bounce
  panel('#ffe0b5', 3.4, 8, 4, [0, 9, -2]);
  panel('#59f2da', 2.6, 10, 5, [-11, 5, 6]);
  panel('#ff6596', 2.4, 10, 5, [11, 5, 6]);
  panel('#a5d4ff', 1.8, 12, 3.5, [0, 4.5, 13]);
  panel('#263252', 0.9, 18, 18, [0, -7, 0]);
  panel('#ffd294', 1.4, 5, 3, [-5, 3, -9]);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  envScene.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });
  return rt;
}

// Brushed dark anodized aluminum (color + roughness/bump) for the DJ controller faceplate.
export function createBrushedMetalTextures() {
  const [c, g] = makeCanvas(512, 512);
  const [rc, rg] = makeCanvas(512, 512);
  const rnd = seeded(104729);
  g.fillStyle = '#18202e';
  g.fillRect(0, 0, 512, 512);
  rg.fillStyle = '#6c6c6c';
  rg.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y++) {
    const shade = 20 + Math.floor(rnd() * 14);
    g.fillStyle = `rgb(${shade},${shade + 7},${shade + 18})`;
    g.fillRect(0, y, 512, 1);
    const r = 82 + Math.floor(rnd() * 54);
    rg.fillStyle = `rgb(${r},${r},${r})`;
    rg.fillRect(0, y, 512, 1);
  }
  for (let i = 0; i < 420; i++) {
    const x = rnd() * 512, y = rnd() * 512, len = 24 + rnd() * 140;
    const alpha = 0.03 + rnd() * 0.05;
    g.fillStyle = rnd() > 0.5 ? `rgba(180,210,240,${alpha})` : `rgba(4,7,14,${alpha})`;
    g.fillRect(x, y, len, 1);
    rg.fillStyle = rnd() > 0.5 ? `rgba(210,210,210,${alpha * 2})` : `rgba(40,40,40,${alpha * 2})`;
    rg.fillRect(x, y, len, 1);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 8;

  return { map, roughnessMap, bumpMap: roughnessMap };
}

// Radial machined vinyl/aluminum texture for DJ jog platters.
export function createPlatterTextures() {
  const [c, g] = makeCanvas(512, 512);
  const [bc, bg] = makeCanvas(512, 512);
  const cx = 256, cy = 256;

  g.fillStyle = '#111722';
  g.fillRect(0, 0, 512, 512);
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, 512, 512);

  // Anisotropic brushed radial sweep illusion
  for (let a = 0; a < 360; a += 1.5) {
    const rad = (a * Math.PI) / 180;
    const gleam = 0.5 + 0.5 * Math.cos(rad * 2 - 0.6);
    g.strokeStyle = `rgba(120,165,205,${0.015 + gleam * 0.055})`;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(rad) * 252, cy + Math.sin(rad) * 252);
    g.stroke();
  }

  // Concentric vinyl micro-grooves
  for (let r = 82; r <= 238; r += 3) {
    const bright = r % 9 === 0 ? 0.16 : 0.07;
    g.strokeStyle = `rgba(170,215,240,${bright})`;
    g.lineWidth = 1.1;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.stroke();

    bg.strokeStyle = r % 6 === 0 ? '#b8b8b8' : '#4a4a4a';
    bg.lineWidth = 1.2;
    bg.beginPath();
    bg.arc(cx, cy, r, 0, Math.PI * 2);
    bg.stroke();
  }

  // Center brushed puck & subtle strobe dots on outer perimeter
  const centerGrad = g.createRadialGradient(cx, cy, 8, cx, cy, 78);
  centerGrad.addColorStop(0, '#1c2434');
  centerGrad.addColorStop(0.82, '#0c111b');
  centerGrad.addColorStop(1, '#2d4057');
  g.fillStyle = centerGrad;
  g.beginPath();
  g.arc(cx, cy, 78, 0, Math.PI * 2);
  g.fill();

  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    g.fillStyle = i === 0 ? '#79f2d2' : 'rgba(180,210,230,0.28)';
    g.beginPath();
    g.arc(cx + Math.cos(a) * 244, cy + Math.sin(a) * 244, i === 0 ? 4.5 : 2.2, 0, Math.PI * 2);
    g.fill();
  }

  // Crisp 12-o'clock cue indicator line
  g.fillStyle = '#fff3d6';
  g.fillRect(cx - 4, cy - 232, 8, 56);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.anisotropy = 8;
  return { map, bumpMap };
}

// Scuffed dark club floor with specular pooling variation.
export function createStageFloorTextures() {
  const [c, g] = makeCanvas(512, 512);
  const [rc, rg] = makeCanvas(512, 512);
  const rnd = seeded(918273);

  g.fillStyle = '#111625';
  g.fillRect(0, 0, 512, 512);
  rg.fillStyle = '#767676';
  rg.fillRect(0, 0, 512, 512);

  // Subtle dark slate panels
  g.strokeStyle = 'rgba(7,10,18,0.65)';
  g.lineWidth = 3;
  for (let p = 0; p <= 512; p += 128) {
    g.beginPath(); g.moveTo(p, 0); g.lineTo(p, 512); g.moveTo(0, p); g.lineTo(512, p); g.stroke();
  }

  // Soft glossy sheen puddles vs matte foot-traffic scuffs
  for (let i = 0; i < 160; i++) {
    const x = rnd() * 512, y = rnd() * 512, r = 14 + rnd() * 58;
    const glossy = rnd() < 0.45;
    const grad = rg.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, glossy ? 'rgba(32,32,32,0.35)' : 'rgba(215,215,215,0.28)');
    grad.addColorStop(1, 'rgba(118,118,118,0)');
    rg.fillStyle = grad;
    rg.beginPath(); rg.arc(x, y, r, 0, Math.PI * 2); rg.fill();

    const cg = g.createRadialGradient(x, y, 2, x, y, r);
    cg.addColorStop(0, glossy ? 'rgba(28,38,62,0.2)' : 'rgba(10,13,22,0.22)');
    cg.addColorStop(1, 'rgba(17,22,37,0)');
    g.fillStyle = cg;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(9, 10);
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(9, 10);
  roughnessMap.anisotropy = 8;

  return { map, roughnessMap };
}

// Velvet curtain texture for backstage.
export function createVelvetTexture() {
  const [c, g] = makeCanvas(256, 256);
  const rnd = seeded(4411);
  g.fillStyle = '#531f33';
  g.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 2) {
    const v = 0.5 + 0.5 * Math.sin(x * 0.25);
    g.fillStyle = `rgba(140,48,80,${0.06 + v * 0.08})`;
    g.fillRect(x, 0, 2, 256);
  }
  for (let i = 0; i < 1800; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,190,210,0.035)' : 'rgba(12,4,10,0.08)';
    g.fillRect(rnd() * 256, rnd() * 256, 2, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

// Woven cloth texture for performer sleeves & backstage chair.
export function createFabricBumpTexture() {
  const [c, g] = makeCanvas(128, 128);
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 3) {
    g.fillStyle = y % 6 === 0 ? '#9c9c9c' : '#656565';
    g.fillRect(0, y, 128, 1.5);
  }
  for (let x = 0; x < 128; x += 4) {
    g.fillStyle = 'rgba(220,220,220,0.16)';
    g.fillRect(x, 0, 1.5, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 12);
  return tex;
}

// Clean blank backlit silicone pad cap texture (no letters/digits on the 3D deck pads).
export function getPadCapTexture() {
  const cacheKey = 'blank';
  if (padLabelCache.has(cacheKey)) return padLabelCache.get(cacheKey);
  const [c, g] = makeCanvas(256, 192);

  // Soft matte backlit silicone cap with clean inner bevel glow frame
  g.fillStyle = '#2a2434';
  g.fillRect(0, 0, 256, 192);
  g.strokeStyle = 'rgba(255,214,226,0.48)';
  g.lineWidth = 8;
  g.strokeRect(10, 10, 236, 172);

  g.strokeStyle = 'rgba(255,255,255,0.16)';
  g.lineWidth = 2;
  g.strokeRect(22, 22, 212, 148);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  padLabelCache.set(cacheKey, tex);
  return tex;
}

// Volumetric Fresnel + drifting haze concert beam shader.
export function createVolumetricBeamMaterial(color, opacity = 0.11) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uPulse: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uOpacity;
      uniform float uPulse;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 n = normalize(vNormalView);
        vec3 v = normalize(vViewPos);
        float edge = pow(abs(dot(n, v)), 2.6);
        float axial = smoothstep(0.0, 0.30, vUv.y) * pow(vUv.y, 1.15) * smoothstep(1.0, 0.92, vUv.y);
        float dust = 0.84 + 0.16 * sin(vUv.y * 12.0 - uTime * 0.95 + vUv.x * 12.566)
                   * cos(vUv.y * 6.0 + uTime * 0.5);
        float a = edge * axial * dust * uOpacity * (1.0 + uPulse * 0.35);
        vec3 col = uColor * (0.95 + uPulse * 0.25);
        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

// Floating light-catching concert & backstage haze motes.
export function createConcertHaze(count = 260) {
  const rnd = seeded(202611);
  const pos = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  const size = new Float32Array(count);
  const color = new Float32Array(count * 3);
  const palette = [new THREE.Color('#79f2d2'), new THREE.Color('#ffdca0'), new THREE.Color('#ff7fa3'), new THREE.Color('#b8d6ff')];

  for (let i = 0; i < count; i++) {
    const inBackstage = i < 45;
    pos[i * 3] = inBackstage ? (rnd() - 0.5) * 4.5 : (rnd() - 0.5) * 20;
    pos[i * 3 + 1] = inBackstage ? 1.1 + rnd() * 2.6 : 0.6 + rnd() * 7.5;
    pos[i * 3 + 2] = inBackstage ? -9.5 + rnd() * 6.5 : -2 + rnd() * 30;
    phase[i] = rnd() * Math.PI * 2;
    size[i] = inBackstage ? 16 + rnd() * 14 : 18 + rnd() * 26;
    const c = palette[Math.floor(rnd() * palette.length)];
    color[i * 3] = c.r; color[i * 3 + 1] = c.g; color[i * 3 + 2] = c.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3));

  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uBeat: { value: 0 }, uPixelRatio: { value: Math.min(devicePixelRatio, 1.5) } },
    vertexShader: `
      attribute float aPhase;
      attribute float aSize;
      varying vec3 vColor;
      varying float vTwinkle;
      uniform float uTime;
      uniform float uBeat;
      uniform float uPixelRatio;
      void main() {
        vColor = color;
        vec3 p = position;
        p.x += sin(uTime * 0.28 + aPhase) * 0.35;
        p.y += cos(uTime * 0.22 + aPhase * 1.3) * 0.24;
        vTwinkle = 0.45 + 0.55 * sin(uTime * 1.2 + aPhase * 2.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uPixelRatio * (1.0 + uBeat * 0.25) / max(1.0, -mv.z);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        float soft = smoothstep(0.5, 0.05, d);
        gl_FragColor = vec4(vColor * 1.15, soft * soft * vTwinkle * 0.42);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return {
    points,
    update(t, beat, gentle) {
      mat.uniforms.uTime.value = gentle ? t * 0.2 : t;
      mat.uniforms.uBeat.value = gentle ? 0 : beat;
    },
  };
}

// Beat-synced hit sparks & deck ripple rings (gives tactile concert feedback on every hit/tap).
export function createDeckSparks(parent) {
  const N = 120;
  const pos = new Float32Array(N * 3);
  const vel = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const life = new Float32Array(N);
  for (let i = 0; i < N; i++) pos[i * 3 + 1] = -999;

  const [sc, sg] = makeCanvas(64, 64);
  const grad = sg.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  sg.fillStyle = grad;
  sg.fillRect(0, 0, 64, 64);
  const sparkTex = new THREE.CanvasTexture(sc);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.068,
    map: sparkTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  parent.add(points);

  let cursor = 0;
  const c = new THREE.Color();
  function emit(x, y, z, hex = '#79f2d2', count = 12, spread = 0.55) {
    c.set(hex);
    for (let i = 0; i < count; i++) {
      const k = cursor++ % N;
      const a = Math.random() * Math.PI * 2;
      const spd = (0.25 + Math.random() * 0.75) * spread;
      pos[k * 3] = x + (Math.random() - 0.5) * 0.06;
      pos[k * 3 + 1] = y + 0.02;
      pos[k * 3 + 2] = z + (Math.random() - 0.5) * 0.06;
      vel[k * 3] = Math.cos(a) * spd;
      vel[k * 3 + 1] = 0.35 + Math.random() * 0.65;
      vel[k * 3 + 2] = Math.sin(a) * spd;
      col[k * 3] = c.r * 0.92;
      col[k * 3 + 1] = c.g * 0.92;
      col[k * 3 + 2] = c.b * 0.92;
      life[k] = 0.36 + Math.random() * 0.28;
    }
    geo.attributes.color.needsUpdate = true;
  }

  function update(dt) {
    let dirty = false;
    for (let i = 0; i < N; i++) {
      if (life[i] <= 0) continue;
      dirty = true;
      life[i] -= dt;
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      vel[i * 3] *= 0.94;
      vel[i * 3 + 1] -= dt * 1.15;
      vel[i * 3 + 2] *= 0.94;
      if (life[i] <= 0) pos[i * 3 + 1] = -999;
    }
    if (dirty) geo.attributes.position.needsUpdate = true;
  }

  return { points, emit, update };
}

// OLED mini display on the DJ controller showing live BPM, chapter, and stereo spectrum.
export function createDeckOled() {
  const [c, g] = makeCanvas(512, 220);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  let lastFrame = -1;

  function update(s, run, gentle) {
    const frame = Math.floor(run * (gentle ? 4 : 18));
    if (frame === lastFrame) return;
    lastFrame = frame;

    g.fillStyle = '#07111a';
    g.fillRect(0, 0, 512, 220);
    g.strokeStyle = 'rgba(121,242,210,0.38)';
    g.lineWidth = 3;
    g.strokeRect(4, 4, 504, 212);

    const bpm = Math.round(s.section?.bpm ?? 124);
    const combo = s.combo ?? 0;
    const hitAge = s.lastHit?.type === 'noteHit' ? run - s.lastHit.runSec : 9;
    const flash = Math.max(0, 1 - hitAge / 0.25);

    g.fillStyle = '#79f2d2';
    g.font = '700 26px "SF Mono", ui-monospace, monospace';
    g.fillText(`${bpm} BPM`, 22, 42);

    g.textAlign = 'right';
    g.fillStyle = combo >= 8 ? '#ffe096' : '#c6d6e4';
    g.fillText(combo > 0 ? `${combo}× SYNC` : 'LIVE SET', 490, 42);
    g.textAlign = 'left';

    // Moving mini-waveform bars
    const beat = (1 + Math.cos((run * bpm / 60) * Math.PI * 2)) * 0.5;
    for (let i = 0; i < 38; i++) {
      const x = 22 + i * 12.4;
      const amp = 14 + (44 + flash * 24) * (0.35 + 0.65 * Math.abs(Math.sin(i * 0.37 + run * 4.5))) * (0.55 + 0.45 * beat);
      g.fillStyle = i < 14 ? '#69f5dc' : i < 27 ? '#ffe096' : '#ff6f94';
      g.fillRect(x, 134 - amp * 0.5, 8, amp);
    }

    // Playhead + progress line
    const prog = Math.min(1, ((s.section?.nominalStartSec ?? 0) + (s.position?.sectionSec ?? 0)) / Math.max(1, s.performanceDurationSec ?? 1));
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.fillRect(22, 194, 468, 6);
    g.fillStyle = '#79f2d2';
    g.fillRect(22, 194, Math.max(8, 468 * prog), 6);

    texture.needsUpdate = true;
  }

  return { texture, update };
}
