import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { loadVisual } from './assets.js';
import { box, line, mesh, palette, disposeObject } from './procedural.js';
import { memoryReveal, memorySettings } from '../core/memory-reveal.js';
import { createPerformer, handTargets, DECK_LAYOUT } from './performer.js';
import { createBackstage } from './backstage.js';
import { createAudience } from './audience.js';
import { houseLights } from './show-art.js';
import { createClassroomMemory } from './classroom-memory.js';
import { recordingDisplay } from './recording-display.js';
import { createStoryCast, loadPerformers } from './story-cast.js';
import { ease } from '../core/entrance.js';
import { PAD_CODES, PAD_LABELS } from '../core/input.js';
import {
  createClubEnvironment,
  createStageFloorTextures,
  createVolumetricBeamMaterial,
  createConcertHaze,
  createDeckSparks,
  createDeckOled,
  getPadCapTexture,
} from './dj-materials.js';

const ACTION_SHORT = { advance: 'STEP', stand: 'STAND', crouch: 'DUCK', headphonesOff: 'OFF', headphonesOn: 'ON', jump: 'JUMP', promptPad: 'PLAY' };
const PAD_IDS = Object.keys(PAD_CODES);

const MemoryCompositeShader = {
  uniforms: {
    tDiffuse: { value: null },
    tMemory: { value: null },
    uOpacity: { value: 0 },
    uSplit: { value: 0.73 },
    uTime: { value: 0 },
    uSeamPulse: { value: 0 },
    uClassroom: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D tMemory;
    uniform float uOpacity;
    uniform float uSplit;
    uniform float uTime;
    uniform float uSeamPulse;
    uniform float uClassroom;
    varying vec2 vUv;
    void main() {
      vec4 stage = texture2D(tDiffuse, vUv);
      if (uOpacity <= 0.001) {
        gl_FragColor = stage;
        return;
      }
      float wave = sin(vUv.y * 7.5 + uTime * 1.15) * 0.0045 + cos(vUv.y * 15.0 - uTime * 0.8) * 0.002;
      float split = uSplit + wave;
      vec2 memUv = vec2(clamp(vUv.x / uSplit, 0.0, 1.0), vUv.y);
      vec4 mem = texture2D(tMemory, memUv);
      // Soft feather from memory into the live stage reality on the right.
      float feather = 1.0 - smoothstep(split - 0.062, split + 0.012, vUv.x);
      float mixFactor = clamp(feather * uOpacity, 0.0, 1.0);
      vec3 col = mix(stage.rgb, mem.rgb, mixFactor);

      // Delicate luminous Edith-Finch dream seam reacting softly to right-hand rhythm hits.
      float seamDist = abs(vUv.x - (split - 0.012));
      float seam = exp(-seamDist * 72.0) * uOpacity;
      vec3 seamColor = mix(vec3(0.42, 0.90, 0.82), vec3(1.0, 0.82, 0.52), 0.35 + uSeamPulse * 0.65);
      col += seamColor * seam * (0.09 + uSeamPulse * 0.22) * (1.0 - uClassroom * 0.65);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

const CinemaGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uHitPulse: { value: 0 },
    uMissPulse: { value: 0 },
    uClassroom: { value: 0 },
    uGentle: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uHitPulse;
    uniform float uMissPulse;
    uniform float uClassroom;
    uniform float uGentle;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      // Tiny chromatic edge lift only on crisp beat hits when motion is allowed.
      float ca = (1.0 - uGentle) * (1.0 - uClassroom * 0.85) * uHitPulse * 0.0022 * dist;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + centered * ca).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - centered * ca).b;

      // Subtle atmospheric vignette keeping focus on deck, hands, and center stage.
      float vigStrength = mix(0.46, 0.16, uClassroom);
      float vig = 1.0 - smoothstep(0.42, 0.98, dist * 1.15) * vigStrength;
      col *= vig;

      // Soft warm/cyan edge glow on hit, gentle rose edge cue on miss.
      float edgeMask = smoothstep(0.38, 0.85, dist);
      col += vec3(0.08, 0.24, 0.22) * edgeMask * uHitPulse * 0.35 * (1.0 - uClassroom);
      col += vec3(0.32, 0.06, 0.10) * edgeMask * uMissPulse * 0.45;

      // Ultra-fine film grain to eliminate digital banding in dark concert fog.
      float grain = (hash(vUv * 512.0 + fract(uTime * 11.7)) - 0.5) * 0.016;
      col = max(vec3(0.0), col + grain);
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export async function createWorld(canvas, manifest, content) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const clubEnv = createClubEnvironment(renderer);
  let reducedMotion = false, postureBlend = 1;
  const handles = Object.fromEntries(await Promise.all(Object.keys(manifest.assets).map(async id => [id, await loadVisual(id, manifest)])));

  // ---------- Main Concert Venue ----------
  const venue = new THREE.Scene();
  venue.background = new THREE.Color(palette.night);
  venue.fog = new THREE.FogExp2(palette.night, 0.019);
  venue.environment = clubEnv.texture;
  venue.environmentIntensity = 0.72;

  venue.add(new THREE.HemisphereLight(0x88d8e8, 0x1a162b, 0.72));
  const key = new THREE.DirectionalLight(0xffcb9e, 1.65);
  key.position.set(-5, 11, -4);
  venue.add(key);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -14, right: 14, top: 18, bottom: -12, far: 60 });
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;

  // Glossy dark club floor with specular pooling variation
  const floorTex = createStageFloorTextures();
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(48, 0.2, 56),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: floorTex.map,
      roughnessMap: floorTex.roughnessMap,
      roughness: 0.58,
      metalness: 0.24,
    })
  );
  floor.position.set(0, -0.18, 18);
  floor.receiveShadow = true;
  venue.add(floor);

  // Stage platform with glowing cyan/gold riser edge strips
  const platform = new THREE.Mesh(
    new RoundedBoxGeometry(18.4, 1.12, 7.2, 3, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x1b2033, roughness: 0.5, metalness: 0.35 })
  );
  platform.position.set(0, 0.39, -1.2);
  platform.receiveShadow = true;
  venue.add(platform);

  const stageEdgeLed = new THREE.Mesh(
    new THREE.BoxGeometry(18.2, 0.04, 0.045),
    new THREE.MeshStandardMaterial({ color: palette.cyan, emissive: palette.cyan, emissiveIntensity: 0.95, roughness: 0.25 })
  );
  stageEdgeLed.position.set(0, 0.93, 2.41);
  venue.add(stageEdgeLed);

  const navigation = content.sections.find(s => s.scene.payload.navigation)?.scene.payload.navigation;
  const stageGround = navigation?.groundY ?? 0.95;

  // Hero DJ Deck + Live OLED + VU Meters + Pad Control Maps
  const deck = handles['stage.deck'].root;
  deck.position.set(0, stageGround, 0);
  deck.rotation.y = Math.PI;
  venue.add(deck);

  const deckOled = createDeckOled();
  const deckPads = new Map();
  const vuBars = { L: [], R: [] };
  let platterRingRight = null, platterRingLeft = null, boothFrontLed = null, crossfader = null;
  deck.traverse(o => {
    if (o.name === 'deck-oled' && o.material) {
      o.material.map = deckOled.texture;
      o.material.emissiveMap = deckOled.texture;
      o.material.needsUpdate = true;
    }
    if (o.name.startsWith('pad-') && !o.name.startsWith('pad-collar-')) {
      deckPads.set(o.name.slice(4), o);
    }
    if (o.name.startsWith('vu-')) {
      const [, ch, idx] = o.name.split('-');
      vuBars[ch][Number(idx)] = o;
    }
    if (o.name === 'platter-ring-right') platterRingRight = o;
    if (o.name === 'platter-ring-left') platterRingLeft = o;
    if (o.name === 'booth-front-led') boothFrontLed = o;
    if (o.name === 'crossfader') crossfader = o;
  });

  // Flanking stage wedge monitors beside the DJ booth
  const wedgeMat = new THREE.MeshStandardMaterial({ color: 0x161b28, roughness: 0.65, metalness: 0.35 });
  const grilleMat = new THREE.MeshStandardMaterial({ color: 0x2a3346, roughness: 0.42, metalness: 0.72 });
  for (const side of [-1, 1]) {
    const wedge = new THREE.Group();
    const cab = new THREE.Mesh(new RoundedBoxGeometry(0.75, 0.44, 0.56, 2, 0.03), wedgeMat);
    cab.castShadow = true; cab.receiveShadow = true; wedge.add(cab);
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.34, 0.04), grilleMat);
    face.position.set(0, 0.02, -0.27); wedge.add(face);
    wedge.position.set(side * 2.1, stageGround + 0.22, -0.35);
    wedge.rotation.set(-0.32, side * 0.48, 0);
    venue.add(wedge);
  }

  const templates = await loadPerformers(), story = createStoryCast(templates);
  const performer = createPerformer(templates[1]);
  venue.add(performer.root);

  // Warm intimate tungsten deck keylight + crisp cyan/magenta rim accent on hands & controller
  const deckLight = new THREE.SpotLight(0xffe0ba, 20, 7.5, 0.72, 0.82, 1.5);
  deckLight.position.set(0, 4.7, -2.1);
  deckLight.target.position.set(0, stageGround + 1.05, 0);
  venue.add(deckLight, deckLight.target);

  // Volumetric shader concert beams + moving-head truss fixtures
  const beams = [];
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x263046, roughness: 0.42, metalness: 0.78 });
  const fixtureMat = new THREE.MeshStandardMaterial({ color: 0x111722, roughness: 0.35, metalness: 0.85 });

  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const colMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 8.4, 0.18), trussMat);
      colMesh.position.set(side * (8.2 + i * 1.9), 4.0, 4 + i * 6);
      venue.add(colMesh);
      const stripeColor = side < 0 ? palette.cyan : palette.pink;
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.042, 7.2, 0.042),
        new THREE.MeshStandardMaterial({ color: stripeColor, emissive: stripeColor, emissiveIntensity: 1.05 })
      );
      stripe.position.copy(colMesh.position);
      stripe.position.z -= 0.11;
      venue.add(stripe);
    }

    // 3 volumetric concert beams per side at layered depths
    for (let b = 0; b < 3; b++) {
      const beamColor = b === 1 ? palette.yellow : side < 0 ? palette.cyan : palette.pink;
      const mat = createVolumetricBeamMaterial(beamColor, b === 1 ? 0.085 : 0.115);
      const geo = new THREE.ConeGeometry(b === 1 ? 2.8 : 3.6, 20, 32, 1, true);
      geo.translate(0, -10, 0);
      const beam = new THREE.Mesh(geo, mat);
      const originX = side * (4.4 + b * 2.4);
      const originZ = 4.5 + b * 7.5;
      beam.position.set(originX, 7.85, originZ);
      beam.rotation.z = -side * (0.24 + b * 0.08);
      beam.rotation.x = 0.22;
      venue.add(beam);

      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.38, 16), fixtureMat);
      pod.position.set(originX, 7.85, originZ);
      venue.add(pod);
      const lens = new THREE.Mesh(
        new THREE.CircleGeometry(0.17, 16),
        new THREE.MeshStandardMaterial({ color: beamColor, emissive: beamColor, emissiveIntensity: 2.2, side: THREE.DoubleSide })
      );
      lens.rotation.x = Math.PI / 2;
      lens.position.set(originX, 7.64, originZ);
      venue.add(lens);

      beams.push({ mesh: beam, mat, side, index: b, baseZ: -side * (0.24 + b * 0.08) });
    }
  }

  for (let i = 0; i < 5; i++) {
    const truss = new THREE.Mesh(new THREE.BoxGeometry(24, 0.16, 0.22), trussMat);
    truss.position.set(0, 8.0, 5 + i * 5);
    venue.add(truss);
  }

  const backdrop = new THREE.Mesh(
    new THREE.BoxGeometry(22, 9.2, 0.45),
    new THREE.MeshStandardMaterial({ color: 0x0b1020, roughness: 0.82, metalness: 0.2 })
  );
  backdrop.position.set(0, 4.4, 29.0);
  venue.add(backdrop);

  const animateWall = houseLights(venue);
  const stageLights = [];
  const subCones = [];
  for (const side of [-1, 1]) {
    // Detailed PA speaker stacks with recessed subwoofer cones & LED accent rings
    const speaker = new THREE.Mesh(new RoundedBoxGeometry(1.65, 4.3, 1.55, 3, 0.05), wedgeMat);
    speaker.position.set(side * 6.2, 2.75, 0.35);
    speaker.castShadow = true;
    speaker.receiveShadow = true;
    venue.add(speaker);

    const grill = new THREE.Mesh(new THREE.BoxGeometry(1.42, 3.85, 0.06), grilleMat);
    grill.position.set(side * 6.2, 2.75, -0.43);
    venue.add(grill);

    for (const y of [1.75, 3.15]) {
      const cone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.26, 0.12, 24),
        new THREE.MeshStandardMaterial({ color: 0x10141f, roughness: 0.6, metalness: 0.4 })
      );
      cone.rotation.x = Math.PI / 2;
      cone.position.set(side * 6.2, y, -0.46);
      venue.add(cone);

      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.48, 0.022, 8, 32),
        new THREE.MeshStandardMaterial({
          color: side < 0 ? palette.cyan : palette.pink,
          emissive: side < 0 ? palette.cyan : palette.pink,
          emissiveIntensity: 1.35,
        })
      );
      halo.position.set(side * 6.2, y, -0.47);
      venue.add(halo);
      subCones.push({ cone, halo });
    }

    const light = new THREE.SpotLight(side < 0 ? palette.cyan : palette.pink, 210, 38, Math.PI / 5, 0.68, 1.45);
    light.position.set(side * 7, 7.4, -2);
    light.target.position.set(-side * 3, 0, 15);
    venue.add(light, light.target);
    stageLights.push({ light, side });
  }

  // Dedicated Crowd-Chapter Aisle Corridor Lighting (makes adult DJ on stage unmistakably clear!)
  const crowdBeaconGroup = new THREE.Group();
  crowdBeaconGroup.visible = false;
  venue.add(crowdBeaconGroup);

  const djStageSpot = new THREE.SpotLight(0xffe1aa, 260, 26, 0.42, 0.65, 1.3);
  djStageSpot.position.set(0, 7.6, 5.2);
  djStageSpot.target.position.set(0, stageGround + 1.15, -1.1);
  crowdBeaconGroup.add(djStageSpot, djStageSpot.target);

  const djRimBack = new THREE.PointLight(0x69f5dc, 42, 9.5, 1.5);
  djRimBack.position.set(0, stageGround + 2.3, -2.6);
  crowdBeaconGroup.add(djRimBack);

  const aisleBeamMat = createVolumetricBeamMaterial(0xffdca0, 0.14);
  const aisleConeGeo = new THREE.ConeGeometry(2.6, 12.5, 32, 1, true);
  aisleConeGeo.translate(0, -6.25, 0);
  const aisleBeam = new THREE.Mesh(aisleConeGeo, aisleBeamMat);
  aisleBeam.position.set(0, 8.2, -0.8);
  aisleBeam.rotation.x = -0.14;
  crowdBeaconGroup.add(aisleBeam);

  // Soft radially-feathered floor light pools guiding the eye through the crowd to the stage
  const poolCanvas = document.createElement('canvas');
  poolCanvas.width = 128; poolCanvas.height = 128;
  const pg = poolCanvas.getContext('2d');
  const pGrad = pg.createRadialGradient(64, 64, 4, 64, 64, 60);
  pGrad.addColorStop(0, 'rgba(255,255,255,0.65)');
  pGrad.addColorStop(0.5, 'rgba(255,255,255,0.18)');
  pGrad.addColorStop(1, 'rgba(255,255,255,0)');
  pg.fillStyle = pGrad; pg.fillRect(0, 0, 128, 128);
  const poolTex = new THREE.CanvasTexture(poolCanvas);
  const aislePools = [];
  for (let i = 0; i < 6; i++) {
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 2.8),
      new THREE.MeshBasicMaterial({
        map: poolTex,
        color: i < 2 ? palette.yellow : palette.cyan,
        transparent: true,
        opacity: 0.12,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.015, 3.2 + i * 3.8);
    crowdBeaconGroup.add(pool);
    aislePools.push(pool);
  }

  const haze = createConcertHaze(260);
  venue.add(haze.points);
  const deckSparks = createDeckSparks(venue);

  const liveAudience = manifest.crowdCast === 'modern' && manifest.assets['crowd.person'].source === 'procedural'
    ? await createAudience(venue) : null;
  const actor = manifest.assets.companion.source === 'procedural' ? story.young.root : handles.companion.root;
  actor.position.set(1.65, stageGround, 0.1);
  actor.visible = false;
  venue.add(actor);

  const presentDJ = story.adult.root;
  presentDJ.position.set(0, stageGround, -1.22);
  presentDJ.scale.setScalar(1.04);
  presentDJ.visible = false;
  venue.add(presentDJ);

  const prototype = handles['crowd.person'].root;
  prototype.updateMatrixWorld(true);
  const placements = [];
  for (let row = 0; row < 9; row++) for (let col = 0; col < 8; col++) {
    let x = (col - 3.5) * 1.65 + Math.sin(row * 7 + col) * 0.25;
    if (Math.abs(x) < 1.05) x += Math.sign(x) * 0.6;
    placements.push({ x, z: 5 + row * 2.25 + Math.cos(col * 4 + row) * 0.3, scale: 0.79 + ((row * 11 + col * 7) % 9) * 0.05 });
  }
  const crowdParts = [], matrix = new THREE.Matrix4(), crowdLocal = new THREE.Matrix4(), dummy = new THREE.Object3D(), color = new THREE.Color();
  if (!liveAudience) prototype.traverse(part => {
    if (!part.isMesh) return;
    const instances = new THREE.InstancedMesh(part.geometry, part.material, placements.length);
    instances.frustumCulled = false; venue.add(instances);
    crowdParts.push({ instances, local: part.matrixWorld.clone(), name: part.name });
    if (['face', 'hair'].includes(part.name)) {
      instances.material = part.material.clone(); instances.material.color.setHex(0xffffff);
      const tones = part.name === 'face' ? [0xb98a71, 0xcfaa8e, 0x946e5e, 0xdfb89c] : [0x2d2730, 0x493b38, 0x352e2e, 0x292b36];
      placements.forEach((_, i) => instances.setColorAt(i, color.setHex(tones[(i * 7) % tones.length])));
    }
    const clothing = part.name === 'body' || part.name.startsWith('arm');
    if (clothing) { instances.material = part.material.clone(); instances.material.color.setHex(0xffffff); }
    placements.forEach((p, i) => {
      dummy.position.set(p.x, 0, p.z); dummy.scale.setScalar(p.scale); dummy.rotation.set(0, Math.PI, 0); dummy.updateMatrix();
      matrix.multiplyMatrices(dummy.matrix, part.matrixWorld); instances.setMatrixAt(i, matrix);
      if (clothing) { color.setHex([0x344c65, 0x70536b, 0x426b70, 0x9a7760, 0x555880, 0x547564][i % 6]); instances.setColorAt(i, color); }
    });
  });

  const backstage = navigation ? createBackstage(venue, navigation) : null;
  const deckCamera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  const crowdCamera = new THREE.PerspectiveCamera(58, 1, 0.1, 100);

  // ---------- Classroom Memory Scene ----------
  const classroom = new THREE.Scene();
  classroom.background = new THREE.Color(palette.paper);
  classroom.add(new THREE.HemisphereLight(0xffffff, 0xffffff, 2));
  const classCamera = new THREE.OrthographicCamera(-6, 6, 4.4, -4.4, 0.1, 100);
  classCamera.position.z = 12;
  const deskLine = handles['classroom.desk'].root, phone = handles['classroom.phone'].root, wires = handles['classroom.headphones'].root, teacher = handles.teacher.root;
  teacher.position.set(0, 1, -2); phone.position.set(0, -2, 2); wires.position.set(0, -1, 3);
  classroom.add(deskLine, phone, wires, teacher);
  for (let i = 0; i < 7; i++) classroom.add(line([[-6, 3.4 - i * 0.12, -3], [6, 3.4 - i * 0.12 + Math.sin(i) * 0.03, -3]], 0xd1c6af));
  const board = box(7, 2.8, 0.04, 0xe6ddc9, true); board.position.set(0, 1.6, -3); classroom.add(board);
  const deskFace = box(13, 3, 0.12, palette.paper, true); deskFace.position.set(0, -1.5, 0.2); deskLine.add(deskFace);
  const scribble = line([[-2.6, 2.2, -2.8], [-1.8, 2.4, -2.8], [-0.9, 2.1, -2.8], [0.2, 2.4, -2.8], [1.5, 2.1, -2.8], [2.6, 2.4, -2.8]], palette.ink); classroom.add(scribble);
  for (const side of [-1, 1]) {
    const win = box(1.5, 2.5, 0.04, 0xd5d9ca, true); win.position.set(side * 5, 1.5, -3); classroom.add(win);
    classroom.add(line([[side * 5, 0.25, -2.9], [side * 5, 2.75, -2.9]]));
    const hand = box(0.55, 0.75, 0.06, 0xc69d7a, true); hand.position.set(side * 0.72, -0.35, 0.1); hand.rotation.z = side * 0.4; phone.add(hand);
  }
  const classroomArt = content.sections.some(s => s.scene.kind === 'classroom' && s.scene.payload.illustratedMemory)
    ? await createClassroomMemory(classroom, teacher) : null;

  // ---------- Composer Memory Scene ----------
  const composer = new THREE.Scene();
  composer.background = new THREE.Color(0x090f24);
  composer.environment = clubEnv.texture;
  composer.add(new THREE.HemisphereLight(0x8bc2e8, 0x261a42, 1.05));
  const compDir = new THREE.DirectionalLight(0xffdcb8, 1.15);
  compDir.position.set(-4, 6, 8);
  composer.add(compDir);
  const composeCamera = new THREE.OrthographicCamera(-7, 7, 4.3, -4.3, 0.1, 100);
  composeCamera.position.set(0, 0, 12);

  // Subtle synth horizon runway line & ambient particles
  const compRunway = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 0.06),
    new THREE.MeshBasicMaterial({ color: palette.cyan, transparent: true, opacity: 0.6 })
  );
  compRunway.position.set(0, -1.28, -0.2);
  composer.add(compRunway);
  for (let i = 0; i < 15; i++) {
    composer.add(line([[-8, -3.3 + i * 0.45, -1.2], [8, -3.3 + i * 0.45, -1.2]], i % 3 === 0 ? 0x203152 : 0x131d36));
  }

  const runnerBaseY = -1.25;
  const nativeRunner = manifest.assets.player.source === 'procedural';
  const runner = nativeRunner ? story.runner.root : handles.player.root;
  runner.position.set(-3, runnerBaseY, 0);
  composer.add(runner);
  const composerSparks = createDeckSparks(composer);

  const workstation = new THREE.Group();
  composer.add(workstation);
  const table = new THREE.Mesh(new RoundedBoxGeometry(7.2, 0.28, 1.3, 2, 0.04), new THREE.MeshStandardMaterial({ color: 0x232d45, roughness: 0.48, metalness: 0.45 }));
  table.position.y = -2; workstation.add(table);
  const monitor = new THREE.Mesh(new RoundedBoxGeometry(5.1, 2.9, 0.32, 3, 0.06), new THREE.MeshStandardMaterial({ color: 0x141a2d, roughness: 0.38, metalness: 0.6 }));
  monitor.position.set(0, 0.2, 1); workstation.add(monitor);
  const monitorFace = box(4.6, 2.4, 0.04, 0x0e2330); monitorFace.position.set(0, 0.2, 1.18); workstation.add(monitorFace);
  for (let i = 0; i < 12; i++) {
    const keyMesh = new THREE.Mesh(
      new RoundedBoxGeometry(0.35, 0.18, 0.6, 2, 0.02),
      new THREE.MeshStandardMaterial({ color: i % 3 ? palette.paper : palette.pink, emissive: i % 3 ? 0x000000 : 0x5c182c, roughness: 0.45 })
    );
    keyMesh.position.set(-2.3 + i * 0.42, -1.65, 1);
    workstation.add(keyMesh);
  }
  const recording = content.sections.find(s => s.scene.payload.envelope);
  const display = recording && recordingDisplay(recording.scene.payload.envelope, recording.scene.payload.envelopeStep, recording.durationSec);
  if (display) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(4.55, 2.38), display.material);
    face.position.set(0, 0.2, 1.25);
    workstation.add(face);
  }

  const waves = [];
  for (const [id, y] of [['wave.lower', runnerBaseY - 0.2], ['wave.upper', 2.1]]) for (let i = 0; i < 46; i++) {
    const m = handles[id].root.clone(true);
    m.position.set(-7 + i * 0.31, y, -0.5);
    m.scale.x = 0.24;
    m.scale.y = 1;
    composer.add(m);
    waves.push({ m, index: i, upper: y > 0 });
  }

  let obstacleMeshes = [], obstacleSection = '';
  function setObstacles(s) {
    if (obstacleSection === s.id) return;
    for (const m of obstacleMeshes) { composer.remove(m); disposeObject(m); }
    obstacleSection = s.id;
    obstacleMeshes = s.obstacles.map(o => {
      const col = o.minY > 0 ? palette.pink : palette.cyan;
      const g = new THREE.Group();
      const core = new THREE.Mesh(
        new RoundedBoxGeometry(o.width, o.maxY - o.minY, 0.52, 2, 0.06),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.72,
          roughness: 0.22,
          metalness: 0.25,
          transparent: true,
          opacity: 0.88,
        })
      );
      g.add(core);
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(o.width + 0.04, 0.05, 0.56),
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: col, emissiveIntensity: 1.85 })
      );
      trim.position.y = o.minY > 0 ? -(o.maxY - o.minY) / 2 : (o.maxY - o.minY) / 2;
      g.add(trim);
      composer.add(g);
      return g;
    });
  }

  // ---------- Unified HDR Post-Processing Composer ----------
  const memoryTarget = new THREE.WebGLRenderTarget(128, 128, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    type: THREE.HalfFloatType,
  });

  const composerPipeline = new EffectComposer(renderer);
  const venuePass = new RenderPass(venue, deckCamera);
  composerPipeline.addPass(venuePass);

  const memoryPass = new ShaderPass(MemoryCompositeShader);
  memoryPass.uniforms.tMemory.value = memoryTarget.texture;
  composerPipeline.addPass(memoryPass);

  const bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.28, 0.46, 1.08);
  composerPipeline.addPass(bloomPass);

  const gradePass = new ShaderPass(CinemaGradeShader);
  composerPipeline.addPass(gradePass);
  composerPipeline.addPass(new OutputPass());

  let width = 1, height = 1, lastRun = 0, lastGen = 0, lastSection = '', memoryEnteredRun = 0, lastOpeningPose = null, arrival = null, arrivalRun = 0, arrivalDuration = 1.2;
  let lastHitRun = -9, lastMissRun = -9, lastPadRun = -9, lastClearedCount = 0, lastPadLayoutKey = '';
  let hitPulse = 0, missPulse = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    renderer.setSize(width, height, false);
    composerPipeline.setSize(width, height);
    bloomPass.setSize(width, height);
  }
  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(canvas);
  resize();

  actor.visible = true;
  for (const [scene, camera] of [[venue, deckCamera], [venue, crowdCamera], [classroom, classCamera], [composer, composeCamera]]) {
    renderer.compile(scene, camera);
  }
  actor.visible = false;

  function perspective(camera, w) { camera.aspect = w / height; camera.updateProjectionMatrix(); }
  function stagePose(pose, aspectWidth) {
    const p = manifest.cameras[pose] ?? manifest.cameras.deck;
    deckCamera.position.fromArray(p.position);
    deckCamera.fov = p.fov;
    const yaw = THREE.MathUtils.degToRad(p.yaw);
    deckCamera.lookAt(deckCamera.position.x + Math.sin(yaw) * 10, deckCamera.position.y - (p.lookDown ?? 1.8), deckCamera.position.z + Math.cos(yaw) * 10);
    perspective(deckCamera, aspectWidth);
  }

  const armPivot = new THREE.Matrix4().makeTranslation(0, 0.34, 0), armBack = new THREE.Matrix4().makeTranslation(0, -0.34, 0), armRotation = new THREE.Matrix4();
  const tmpWorld = new THREE.Vector3();

  function wantedPadId(s) {
    const q = s.activePrompt;
    if (q?.status === 'active') return q.targetPads[q.progress] ?? null;
    const kind = s.section.scene.kind;
    if (kind === 'classroom') {
      const c = s.sceneState;
      if (c.teacherPhase === 'called') return c.config.answerPads[c.answerIndex] ?? null;
      if (c.teacherPhase === 'return') return c.config.returnPads[c.returnIndex] ?? null;
    }
    if (kind === 'composer') {
      const t = s.position.sectionSec;
      const next = s.section.obstacles.find(o => o.crossSec + 0.2 > t);
      if (next && next.crossSec - t < 1.8) {
        const action = next.minY > 0 ? 'crouch' : 'jump';
        return Object.keys(s.section.bindings).find(p => s.section.bindings[p].action === action) ?? null;
      }
    }
    return null;
  }

  function render(s, opening) {
    const kind = s.section.scene.kind, t = s.position.sectionSec, run = s.position.runSec;
    const restarted = run < lastRun, dt = s.generation === lastGen ? Math.max(0, Math.min(0.1, run - lastRun)) : 0;
    lastRun = run; lastGen = s.generation;
    Object.values(handles).forEach(h => h.update(dt));
    if (s.section.id !== lastSection) {
      lastSection = s.section.id;
      memoryEnteredRun = run;
      lastClearedCount = 0;
      if (lastOpeningPose && !s.section.scene.payload.navigation) {
        arrival = lastOpeningPose; arrivalRun = run; lastOpeningPose = null;
      }
    }
    if (opening?.skipArrival) { arrival = null; lastOpeningPose = null; }
    if (restarted) {
      arrival = null; lastOpeningPose = null; memoryEnteredRun = run;
      lastHitRun = -9; lastMissRun = -9; lastPadRun = -9; hitPulse = 0; missPulse = 0;
    }

    // Track fresh hit/miss/pad events for tactile sparks & seam pulses
    if (s.lastHit?.type === 'noteHit' && s.lastHit.runSec > lastHitRun + 0.001) {
      lastHitRun = s.lastHit.runSec;
      hitPulse = Math.min(1.0, 0.72 + Math.min(0.28, (s.combo ?? 0) * 0.03));
      if (!opening?.enabled) {
        tmpWorld.set(...DECK_LAYOUT.platters.right);
        deck.localToWorld(tmpWorld);
        deckSparks.emit(tmpWorld.x, tmpWorld.y + 0.04, tmpWorld.z, s.combo >= 8 ? '#ffe096' : '#69f5dc', 14 + Math.min(14, s.combo ?? 0), 0.7);
      }
    } else if (s.lastHit?.type === 'noteMiss' && s.lastHit.runSec > lastMissRun + 0.001) {
      lastMissRun = s.lastHit.runSec;
      missPulse = 0.75;
    }
    if (s.lastPadInput && s.lastPadInput.runSec > lastPadRun + 0.001) {
      lastPadRun = s.lastPadInput.runSec;
      const pPos = DECK_LAYOUT.pads[s.lastPadInput.pad];
      if (pPos && !opening?.enabled) {
        tmpWorld.set(...pPos);
        deck.localToWorld(tmpWorld);
        deckSparks.emit(tmpWorld.x, tmpWorld.y + 0.03, tmpWorld.z, '#ff89aa', 12, 0.55);
      }
    }

    hitPulse = Math.max(0, hitPulse - dt * 3.1);
    missPulse = Math.max(0, missPulse - dt * 2.8);

    const bpm = s.section.bpm ?? 124;
    const beatPulse = Math.pow((1 + Math.cos(run * bpm / 60 * Math.PI * 2)) * 0.5, 4);
    const comboHeat = Math.min(1, (s.combo ?? 0) / 14);

    const reveal = memoryReveal(run - memoryEnteredRun, memorySettings(s.section)), memory = reveal.opacity > 0;
    animateWall(s, run, reducedMotion);
    deckOled.update(s, run, reducedMotion);
    haze.update(run, beatPulse, reducedMotion);
    deckSparks.update(dt);

    const handPose = handTargets(s);
    const stageWelcome = kind === 'stage' && s.section.scene.payload.freePads && t < 3 ? Math.sin(t / 3 * Math.PI) : 0;
    const wanted = wantedPadId(s);
    const usb = !!opening?.usb;

    // Apply clean blank backlit pad cap texture once (no letters on 3D deck pads)
    if (lastPadLayoutKey !== 'blank') {
      lastPadLayoutKey = 'blank';
      const tex = getPadCapTexture();
      for (const [, padMesh] of deckPads) {
        padMesh.userData.topMat.map = tex;
        padMesh.userData.topMat.emissiveMap = tex;
        padMesh.userData.topMat.needsUpdate = true;
      }
    }

    // Animate deck platters, 3D backlit pads, VU meters, and slip rings
    deck.traverse(o => {
      if (o.name === 'platter-left') o.rotation.y = run * 0.42;
      if (o.name === 'platter-right') o.rotation.y = run * 0.42 + (s.platterAngle ?? 0) + handPose.turn * 5;
    });
    for (const [id, padMesh] of deckPads) {
      const held = s.held.includes(PAD_CODES[id]);
      const press = Math.max(held ? 0.9 : 0, handPose.activePad === id ? handPose.padPress : 0);
      const isWanted = wanted === id;
      const bound = !!s.section.bindings[id] || !!s.section.scene.payload.freePads;
      padMesh.position.y = DECK_LAYOUT.pads[id][1] - press * 0.013;
      const topMat = padMesh.userData.topMat, collarMat = padMesh.userData.collarMat;
      if (press > 0.08) {
        topMat.emissive.setHex(palette.cyan);
        topMat.emissiveIntensity = 1.65;
        collarMat.emissive.setHex(palette.cyan);
        collarMat.emissiveIntensity = 2.4;
      } else if (isWanted) {
        const blink = 1.15 + 0.75 * (0.5 + 0.5 * Math.sin(run * 9));
        topMat.emissive.setHex(palette.yellow);
        topMat.emissiveIntensity = blink;
        collarMat.emissive.setHex(palette.yellow);
        collarMat.emissiveIntensity = blink * 1.35;
      } else if (bound) {
        topMat.emissive.setHex(0xff89aa);
        topMat.emissiveIntensity = 0.48 + beatPulse * 0.16;
        collarMat.emissive.setHex(0xff6491);
        collarMat.emissiveIntensity = 0.58 + beatPulse * 0.25;
      } else {
        topMat.emissive.setHex(0x3a4258);
        topMat.emissiveIntensity = 0.16;
        collarMat.emissive.setHex(0x28324a);
        collarMat.emissiveIntensity = 0.14;
      }
    }

    if (platterRingRight) {
      platterRingRight.material.emissive.setHex(hitPulse > 0.15 ? 0x9cfce8 : palette.cyan);
      platterRingRight.material.emissiveIntensity = 0.92 + beatPulse * 0.25 + hitPulse * 0.45;
    }
    if (platterRingLeft) {
      platterRingLeft.material.emissiveIntensity = 0.65 + beatPulse * 0.28;
    }
    if (boothFrontLed) {
      boothFrontLed.material.emissiveIntensity = 1.05 + beatPulse * 0.55 + hitPulse * 0.6;
    }
    if (crossfader) {
      crossfader.position.x = Math.sin(run * 0.65) * 0.05;
    }

    // Live stereo VU meter dance
    const levelL = Math.min(8, Math.floor(2.2 + beatPulse * 3.8 + hitPulse * 2.5 + Math.abs(Math.sin(run * 11)) * 1.6));
    const levelR = Math.min(8, Math.floor(2.0 + beatPulse * 3.6 + hitPulse * 2.6 + Math.abs(Math.cos(run * 9.5)) * 1.7));
    vuBars.L.forEach((led, idx) => { if (led) led.material.emissiveIntensity = idx < levelL ? 1.7 : 0.08; });
    vuBars.R.forEach((led, idx) => { if (led) led.material.emissiveIntensity = idx < levelR ? 1.7 : 0.08; });

    // Volumetric beams, stage lights, and speaker subwoofers pulse with BPM & hits
    beams.forEach(b => {
      b.mesh.rotation.z = b.baseZ + (reducedMotion ? 0 : Math.sin(run * (0.34 + b.index * 0.11) + b.side * 1.4) * 0.14);
      b.mesh.rotation.x = 0.18 + (reducedMotion ? 0 : Math.cos(run * 0.25 + b.index) * 0.06);
      b.mat.uniforms.uTime.value = reducedMotion ? 0 : run;
      b.mat.uniforms.uPulse.value = reducedMotion ? 0.1 : beatPulse * 0.55 + hitPulse * 0.65 + comboHeat * 0.25;
    });
    for (const { light, side } of stageLights) {
      light.target.position.x = -side * 3 + Math.sin(run * 0.27 + side) * 2.2;
      light.intensity = 195 + beatPulse * 48 + hitPulse * 55 + comboHeat * 25;
    }
    subCones.forEach(({ cone, halo }) => {
      const thump = reducedMotion ? 0 : beatPulse * 0.032 + hitPulse * 0.025;
      cone.position.z = -0.46 - thump;
      halo.material.emissiveIntensity = 1.15 + beatPulse * 0.55 + hitPulse * 0.65;
    });

    // Crowd actor path + smooth stage-lip ascent (fixes abrupt climb & dark aisle from 11-18 review)
    actor.visible = kind === 'crowd' || s.companionVisible;
    if (kind === 'crowd') {
      const p = s.sceneState.progress;
      const climbT = THREE.MathUtils.smoothstep(p, 0.78, 0.97);
      const lateralT = THREE.MathUtils.smoothstep(p, 0.70, 0.98);
      const weave = Math.sin(p * 11) * 0.22 * (1 - lateralT);
      actor.position.set(weave + lateralT * 1.65, climbT * stageGround, 25.5 * (1 - p) + 0.15 * p);
      actor.rotation.y = Math.PI * (1 - lateralT * 0.55);
      for (const a of actor.children.filter(o => o.name.startsWith('arm'))) a.rotation.x = Math.sin(run * 8) * 0.25;
    } else {
      actor.position.set(1.65, stageGround, 0.1);
      actor.rotation.y = 0;
      for (const a of actor.children.filter(o => o.name.startsWith('arm'))) a.rotation.x = -0.6 + Math.sin(run * 5) * 0.15;
    }

    const clapCue = s.section.events.find(e => e.kind === 'applauseCue');
    const applauseActive = s.applause && clapCue && t < clapCue.atSec + clapCue.payload.durationSec;
    const welcome = Math.max(stageWelcome, opening?.entrance?.welcome ?? 0);
    story.update(s, dt);
    liveAudience?.update(s, opening, applauseActive, welcome, reducedMotion);

    for (const part of crowdParts) {
      placements.forEach((p, i) => {
        const sway = reducedMotion ? 0 : Math.sin(run * Math.PI * 2 + i * 0.7) * 0.045;
        dummy.position.set(p.x + sway, Math.abs(sway) * 0.65, p.z);
        dummy.scale.setScalar(p.scale);
        dummy.rotation.set(0, Math.PI + Math.sin(i * 4.7) * 0.27, sway * 0.3);
        dummy.updateMatrix();
        crowdLocal.copy(part.local);
        if (part.name.startsWith('arm')) {
          const wave = reducedMotion ? 0 : applauseActive ? Math.sin(run * 16 + i) * 0.6 : Math.sin(run * 3 + i) * 0.12;
          const raisedSide = i % 3 === 0 ? 'armL' : 'armR', lift = applauseActive ? 1 : 0.25 + welcome * (part.name === raisedSide ? 2.1 : 0.25);
          crowdLocal.multiply(armPivot).multiply(armRotation.makeRotationZ(wave + (part.name === 'armL' ? -1 : 1) * lift)).multiply(armBack);
        }
        matrix.multiplyMatrices(dummy.matrix, crowdLocal);
        part.instances.setMatrixAt(i, matrix);
      });
      part.instances.instanceMatrix.needsUpdate = true;
    }

    backstage?.update(opening);
    crowdBeaconGroup.visible = false;

    // Backstage first-person entrance rendering
    if (opening?.enabled) {
      const entrance = opening.entrance, eye = entrance?.eyeHeight ?? opening.config.eyeHeight;
      deckCamera.position.set(opening.x, opening.config.groundY + eye + (reducedMotion ? 0 : opening.bob), opening.z + (entrance?.leanForward ?? 0));
      deckCamera.rotation.set(opening.pitch + (entrance?.pitchOffset ?? 0), Math.PI - opening.yaw, 0, 'YXZ');
      deckCamera.fov = 62;
      perspective(deckCamera, width);
      if (opening.interacting) {
        const from = deckCamera.position.clone(), rotation = deckCamera.quaternion.clone();
        const p = entrance?.take ?? Math.min(1, opening.interactionAgeSec / opening.config.transitionSec), move = ease(p / 0.5);
        stagePose('deck', width);
        const destination = deckCamera.position.clone(), targetRotation = deckCamera.quaternion.clone();
        deckCamera.position.copy(from).lerp(destination, move);
        deckCamera.quaternion.copy(rotation).slerp(targetRotation, move);
        if (entrance && p < 1) deckCamera.rotateX(-Math.sin(p * Math.PI) * 0.07);
      }
      lastOpeningPose = { position: deckCamera.position.clone(), quaternion: deckCamera.quaternion.clone(), fov: deckCamera.fov };
      arrivalDuration = opening.config.transitionSec;
      performer.update({ camera: deckCamera, deck, snapshot: s, opening, reducedMotion });
      venue.fog.density = 0.017;

      memoryPass.uniforms.uOpacity.value = 0;
      gradePass.uniforms.uTime.value = run;
      gradePass.uniforms.uHitPulse.value = 0;
      gradePass.uniforms.uMissPulse.value = 0;
      gradePass.uniforms.uClassroom.value = 0;
      gradePass.uniforms.uGentle.value = reducedMotion ? 1 : 0;
      composerPipeline.render();
      return;
    }

    // Main stage camera pose + subtle musical groove breathing
    venue.fog.density = s.section.scene.payload.fogDensity ?? 0.012;
    const initialPose = s.section.scene.payload.camera ?? 'deck';
    stagePose(initialPose, width);
    const cameraEvents = s.section.events.filter(e => e.kind === 'cameraCue' && e.payload.pose !== 'fade' && e.atSec <= t), cue = cameraEvents.at(-1);
    if (cue) {
      const a = manifest.cameras[cameraEvents.at(-2)?.payload.pose ?? initialPose] ?? manifest.cameras.deck, b = manifest.cameras[cue.payload.pose] ?? a;
      const k = Math.min(1, Math.max(0, (t - cue.atSec) / Math.max(0.001, cue.payload.durationSec))), sm = k * k * (3 - 2 * k), yaw = THREE.MathUtils.degToRad(a.yaw + (b.yaw - a.yaw) * sm);
      deckCamera.position.fromArray(a.position).lerp(new THREE.Vector3().fromArray(b.position), sm);
      deckCamera.fov = a.fov + (b.fov - a.fov) * sm;
      deckCamera.updateProjectionMatrix();
      deckCamera.lookAt(deckCamera.position.x + Math.sin(yaw) * 10, deckCamera.position.y - (a.lookDown ?? 1.8) + ((a.lookDown ?? 1.8) - (b.lookDown ?? 1.8)) * sm, deckCamera.position.z + Math.cos(yaw) * 10);
    }
    if (arrival) {
      const p = Math.min(1, (run - arrivalRun) / arrivalDuration), sm = p * p * (3 - 2 * p), destination = deckCamera.position.clone(), rotation = deckCamera.quaternion.clone();
      deckCamera.position.copy(arrival.position).lerp(destination, sm);
      deckCamera.quaternion.copy(arrival.quaternion).slerp(rotation, sm);
      deckCamera.fov = arrival.fov + (deckCamera.fov - arrival.fov) * sm;
      deckCamera.updateProjectionMatrix();
      if (p === 1) arrival = null;
    }
    if (!reducedMotion) {
      deckCamera.position.y += Math.sin(run * 0.7) * 0.016 - hitPulse * 0.01;
      deckCamera.rotation.z += Math.sin(run * 0.33) * 0.0022;
    }

    // Pre-render active memory viewport into linear HDR memoryTarget
    if (memory) {
      const mw = Math.max(1, Math.round(width * 0.73 * Math.min(devicePixelRatio, 1.5)));
      const mh = Math.max(1, Math.round(height * Math.min(devicePixelRatio, 1.5)));
      const aspect = (width * 0.73) / height;
      if (memoryTarget.width !== mw || memoryTarget.height !== mh) memoryTarget.setSize(mw, mh);
      const prevRT = renderer.getRenderTarget();
      const prevTone = renderer.toneMapping;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.setRenderTarget(memoryTarget);
      renderer.clear();

      if (kind === 'classroom') {
        const down = s.sceneState.posture === 'crouched';
        postureBlend = THREE.MathUtils.lerp(postureBlend, down ? 1 : 0, reducedMotion ? 1 : 1 - Math.exp(-dt * 9));
        if (classroomArt && s.section.scene.payload.illustratedMemory) {
          classroomArt(s.sceneState, aspect, postureBlend, dt, reducedMotion);
        } else {
          deskLine.position.y = -1.2 + postureBlend * 2.6;
          phone.position.y = -4.8 + postureBlend * 4.05;
          teacher.visible = true;
          teacher.position.x = ['called', 'answered'].includes(s.sceneState.teacherPhase) ? Math.sin(run * 1.3) * 0.08 : 3.7;
          teacher.position.y = 1 - postureBlend * 1.6;
          phone.visible = postureBlend > 0.05;
          wires.visible = s.sceneState.headphonesOn;
        }
        classCamera.left = -4.4 * aspect; classCamera.right = 4.4 * aspect; classCamera.updateProjectionMatrix();
        renderer.render(classroom, classCamera);
      } else if (kind === 'composer') {
        display?.update(t);
        setObstacles(s.section);
        runner.position.y = runnerBaseY + s.sceneState.y;
        runner.rotation.y = 1.18;
        if (nativeRunner) {
          const { y, vy, crouched, config } = s.sceneState;
          runner.scale.setScalar(config.standingHeight / 1.46);
          const airborne = y > 0.002;
          const phase = airborne ? 0.30 + 0.50 * THREE.MathUtils.clamp((1 - vy / config.jumpSpeed) * 0.5, 0, 1) : undefined;
          story.runner.update(crouched ? 'Crouch idle' : airborne ? 'Jump' : reducedMotion ? 'Walk' : 'Run', dt, phase);
        }
        const clearedNow = s.sceneState.clearedIds?.length ?? 0;
        if (clearedNow > lastClearedCount) {
          lastClearedCount = clearedNow;
          composerSparks.emit(runner.position.x + 0.3, runner.position.y + 0.8, 0.2, '#79f2d2', 18, 1.4);
        }
        composerSparks.update(dt);
        workstation.visible = t < (s.section.scene.payload.workstationDurationSec ?? 0);
        runner.visible = !workstation.visible;
        waves.forEach(({ m }) => (m.visible = !workstation.visible));
        obstacleMeshes.forEach(m => (m.visible = !workstation.visible));
        compRunway.visible = !workstation.visible;
        if (t < s.sceneState.flashUntilSec) runner.rotation.z = 0.06 * Math.sin(t * 42); else runner.rotation.z = 0;
        s.section.obstacles.forEach((o, i) => {
          obstacleMeshes[i].position.set(-3 + (o.crossSec - t) * s.sceneState.config.scrollSpeed, runnerBaseY + (o.minY + o.maxY) / 2, 0);
        });
        waves.forEach(({ m, index, upper }) => {
          const data = s.section.scene.payload.envelope;
          if (data) {
            const band = data[Math.floor((t + (index - 14) * 0.15) / s.section.scene.payload.envelopeStep)];
            const energy = (band?.[upper ? 2 : 0] ?? 0) / 255;
            m.scale.y = 1 + energy * (upper ? 6.4 : 4.4);
            m.position.y = (upper ? 2.15 : runnerBaseY - 0.22) + (upper ? -1 : 1) * m.scale.y * 0.03;
            return;
          }
          const phase = index * 0.43 - t * 2;
          const pulse = s.section.rhythm.notes.reduce((v, n) => v + Math.max(0, 1 - Math.abs(n.hitSec - t - (index - 12) * 0.07) * 5), 0);
          m.scale.y = 1 + Math.abs(Math.sin(phase)) * 3 + pulse * 2;
          m.position.y = (upper ? 2.15 : runnerBaseY - 0.22) + (upper ? -1 : 1) * m.scale.y * 0.03;
        });
        composeCamera.left = -4.3 * aspect; composeCamera.right = 4.3 * aspect; composeCamera.updateProjectionMatrix();
        renderer.render(composer, composeCamera);
      } else {
        // Crowd aisle memory: clear dramatic corridor & brightly lit adult DJ on stage
        const clarity = s.sceneState.clarity;
        const p = s.sceneState.progress;
        const riseLift = THREE.MathUtils.smoothstep(p, 0.72, 1.0);
        crowdCamera.position.set(
          actor.position.x * 0.35,
          2.65 + actor.position.y * 0.85 + riseLift * 0.45,
          actor.position.z + 5.2 - riseLift * 1.1
        );
        // Aim gaze forward toward the illuminated DJ booth so the performer on stage is ALWAYS legible
        const lookZ = THREE.MathUtils.lerp(Math.min(actor.position.z - 6.5, 4.0), -1.2, 0.45 + p * 0.55);
        const lookY = THREE.MathUtils.lerp(1.75, stageGround + 1.35, 0.35 + p * 0.65);
        crowdCamera.lookAt(actor.position.x * 0.3, lookY, lookZ);
        crowdCamera.aspect = aspect;
        crowdCamera.updateProjectionMatrix();

        // Keep fog atmospheric without blinding the middle of the crowd
        const prevFog = venue.fog.density;
        venue.fog.density = 0.011 + (1 - clarity) * 0.028;
        crowdBeaconGroup.visible = true;
        aisleBeamMat.uniforms.uTime.value = run;
        aisleBeamMat.uniforms.uPulse.value = beatPulse * 0.5 + hitPulse * 0.6;
        aislePools.forEach((pl, idx) => {
          pl.material.opacity = 0.1 + 0.08 * Math.sin(run * 2.4 - idx * 0.8) + hitPulse * 0.06;
        });
        performer.root.visible = false;
        presentDJ.visible = true;
        renderer.render(venue, crowdCamera);
        presentDJ.visible = false;
        performer.root.visible = true;
        crowdBeaconGroup.visible = false;
        venue.fog.density = prevFog;
      }

      renderer.toneMapping = prevTone;
      renderer.setRenderTarget(prevRT);
    }

    // Final unified HDR render (Venue + Feathered Memory Composite + Selective Bloom + Film Grade + ACES Output)
    performer.update({ camera: deckCamera, deck, snapshot: s, opening, visible: kind !== 'ending' || t < 1.3, reducedMotion });
    memoryPass.uniforms.uOpacity.value = memory ? reveal.opacity : 0;
    memoryPass.uniforms.uTime.value = run;
    memoryPass.uniforms.uSeamPulse.value = hitPulse;
    memoryPass.uniforms.uClassroom.value = kind === 'classroom' && memory ? 1 : 0;

    gradePass.uniforms.uTime.value = run;
    gradePass.uniforms.uHitPulse.value = hitPulse;
    gradePass.uniforms.uMissPulse.value = missPulse;
    gradePass.uniforms.uClassroom.value = kind === 'classroom' && memory ? 1 : 0;
    gradePass.uniforms.uGentle.value = reducedMotion ? 1 : 0;

    composerPipeline.render();
  }

  return {
    render,
    resize,
    setReducedMotion(value) { reducedMotion = !!value; },
    dispose() {
      liveAudience?.dispose();
      sizeObserver.disconnect();
      memoryTarget.dispose();
      clubEnv.dispose();
      composerPipeline.dispose();
      disposeObject(venue);
      classroomArt?.dispose();
      disposeObject(classroom);
      disposeObject(composer);
      Object.values(handles).forEach(h => h.dispose());
      renderer.dispose();
    },
  };
}
