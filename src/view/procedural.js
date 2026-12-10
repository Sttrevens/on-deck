import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { illustratedTeacher } from './show-art.js';
import { DECK_LAYOUT } from './performer.js';
import { createBrushedMetalTextures, createPlatterTextures, getPadCapTexture } from './dj-materials.js';
import { PAD_LABELS } from '../core/input.js';

export const palette = { ink: 0x111927, paper: 0xf1e9d8, cyan: 0x69f5dc, pink: 0xff6f94, yellow: 0xffdc6d, night: 0x0b0e1e };

export function mesh(geometry, color, outline = false) {
  const m = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.08 }));
  m.castShadow = true;
  m.receiveShadow = true;
  if (outline) {
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color: palette.ink, transparent: true, opacity: 0.45 }));
    m.add(edge);
  }
  return m;
}

export function box(w, h, d, color, outline = false) {
  return mesh(new THREE.BoxGeometry(w, h, d), color, outline);
}

export function line(points, color = palette.ink) {
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(points.map(p => new THREE.Vector3(...p))), new THREE.LineBasicMaterial({ color }));
}

export function makePerson({ color = palette.pink, signature = true, style = '' } = {}) {
  const g = new THREE.Group();
  const body = mesh(new THREE.CapsuleGeometry(.26, .31, 4, 12), color); body.scale.set(1.27, 1, .79); body.position.y = .97; body.name = 'body'; g.add(body);
  const head = mesh(new THREE.SphereGeometry(.22, 14, 10), 0xdba889); head.name = 'face'; head.scale.set(.91, 1.1, .92); head.position.y = 1.54; g.add(head);
  const hood = mesh(new THREE.SphereGeometry(.255, 6, 4, 0, Math.PI * 2, 0, Math.PI * .56), palette.ink); hood.name = 'hair'; hood.scale.set(.86, .88, .85); hood.position.y = 1.57; g.add(hood);
  for (const side of [-1, 1]) {
    const leg = box(.19, .56, .24, 0x25324b); leg.position.set(side * .17, .3, 0); leg.name = side < 0 ? 'legL' : 'legR'; g.add(leg);
    const shoe = box(.23, .12, .38, palette.paper); shoe.position.set(side * .17, .06, .05); g.add(shoe);
    const arm = mesh(new THREE.CapsuleGeometry(.088, .42, 3, 8), color); arm.position.set(side * .39, 1.02, 0); arm.rotation.z = side * .13; arm.name = side < 0 ? 'armL' : 'armR'; g.add(arm);
  }
  const faceLine = box(.27, .032, .024, 0x302c39); faceLine.position.set(0, 1.57, .183); g.add(faceLine);
  const collar = mesh(new THREE.CylinderGeometry(.15, .19, .07, 12), 0x32404c); collar.position.y = 1.32; g.add(collar);
  if (style === 'student') {
    const bag = box(.39, .48, .21, 0xbb754e, true); bag.position.set(0, .99, -.28); g.add(bag);
    for (const side of [-1, 1]) { const strap = box(.047, .54, .04, 0xe5b27c); strap.position.set(side * .18, 1.02, .258); g.add(strap); }
  }
  if (signature) {
    const headphones = mesh(new THREE.TorusGeometry(.26, .045, 4, 12, Math.PI), palette.cyan); headphones.position.set(0, 1.58, 0); g.add(headphones);
    const stripe = box(.12, .5, .025, palette.cyan); stripe.position.set(-.1, 1, .29); g.add(stripe);
    for (const side of [-1, 1]) { const ear = box(.1, .2, .17, palette.cyan); ear.position.set(side * .26, 1.55, 0); g.add(ear); }
  }
  return g;
}

// Bespoke hero DJ controller (DDJ-FLX4 inspired + custom left 9-pad performance matrix)
// Preserves exact DECK_LAYOUT pad and platter anchors so first-person hands stay millimeter accurate.
function deck() {
  const g = new THREE.Group();
  g.name = 'dj-controller';
  const brushed = createBrushedMetalTextures();
  const vinyl = createPlatterTextures();

  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x151b26,
    roughness: 0.44,
    metalness: 0.68,
  });
  const faceplateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: brushed.map,
    roughnessMap: brushed.roughnessMap,
    bumpMap: brushed.bumpMap,
    bumpScale: 0.0025,
    roughness: 0.42,
    metalness: 0.72,
  });
  const trimMetal = new THREE.MeshStandardMaterial({ color: 0x8ea0b5, roughness: 0.28, metalness: 0.88 });
  const darkRecess = new THREE.MeshStandardMaterial({ color: 0x060a12, roughness: 0.82, metalness: 0.25 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x1d2330, roughness: 0.86, metalness: 0.08 });
  const silverCap = new THREE.MeshStandardMaterial({ color: 0xe6e9ef, roughness: 0.25, metalness: 0.82 });

  // Chamfered main chassis + brushed aluminum deck surface + metallic side cheeks
  const body = new THREE.Mesh(new RoundedBoxGeometry(2.32, 0.16, 1.24, 4, 0.025), chassisMat);
  body.position.y = 1.04;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const surface = new THREE.Mesh(new RoundedBoxGeometry(2.22, 0.032, 1.15, 3, 0.01), faceplateMat);
  surface.position.y = 1.124;
  surface.receiveShadow = true;
  g.add(surface);

  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(new RoundedBoxGeometry(0.04, 0.135, 1.2, 3, 0.01), trimMetal);
    rail.position.set(s * 1.155, 1.045, 0);
    g.add(rail);
  }

  // Subtle ambient LED accent strips along audience-facing and player-facing lip
  const frontAccent = new THREE.Mesh(
    new THREE.BoxGeometry(2.12, 0.012, 0.012),
    new THREE.MeshStandardMaterial({ color: palette.cyan, emissive: palette.cyan, emissiveIntensity: 1.5, roughness: 0.2 })
  );
  frontAccent.name = 'deck-accent-front';
  frontAccent.position.set(0, 1.09, -0.618);
  g.add(frontAccent);

  const backAccent = new THREE.Mesh(
    new THREE.BoxGeometry(2.08, 0.008, 0.008),
    new THREE.MeshStandardMaterial({ color: palette.yellow, emissive: palette.yellow, emissiveIntensity: 0.75, roughness: 0.3 })
  );
  backAccent.name = 'deck-accent-near';
  backAccent.position.set(0, 1.115, 0.615);
  g.add(backAccent);

  // Dual machined jog platters with concentric vinyl textures & emissive slip rings
  for (const [side, position] of Object.entries(DECK_LAYOUT.platters)) {
    const platterWell = new THREE.Mesh(new THREE.CylinderGeometry(0.326, 0.33, 0.016, 48), darkRecess);
    platterWell.position.set(position[0], 1.136, position[2]);
    g.add(platterWell);

    const slipRingMat = new THREE.MeshStandardMaterial({
      color: side === 'right' ? palette.cyan : 0x7bc2e8,
      emissive: side === 'right' ? palette.cyan : 0x4ca2d4,
      emissiveIntensity: side === 'right' ? 1.55 : 0.75,
      roughness: 0.22,
    });
    const slipRing = new THREE.Mesh(new THREE.TorusGeometry(0.314, 0.009, 10, 64), slipRingMat);
    slipRing.name = `platter-ring-${side}`;
    slipRing.rotation.x = -Math.PI / 2;
    slipRing.position.set(position[0], 1.148, position[2]);
    g.add(slipRing);

    const platter = new THREE.Group();
    platter.name = `platter-${side}`;
    platter.position.fromArray(position);
    g.add(platter);

    const jogSide = new THREE.Mesh(
      new THREE.CylinderGeometry(0.302, 0.308, 0.026, 48),
      new THREE.MeshStandardMaterial({ color: 0x263142, roughness: 0.36, metalness: 0.78 })
    );
    jogSide.castShadow = true;
    jogSide.receiveShadow = true;
    platter.add(jogSide);

    const topDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.296, 0.296, 0.006, 48),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: vinyl.map,
        bumpMap: vinyl.bumpMap,
        bumpScale: 0.003,
        roughness: 0.46,
        metalness: 0.45,
      })
    );
    topDisc.position.y = 0.014;
    topDisc.receiveShadow = true;
    platter.add(topDisc);

    const centerPuck = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.094, 0.012, 32), trimMetal);
    centerPuck.position.y = 0.018;
    platter.add(centerPuck);

    const centerCap = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.006, 32), darkRecess);
    centerCap.position.y = 0.023;
    platter.add(centerCap);

    const cueLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.006, 0.068),
      new THREE.MeshStandardMaterial({ color: 0xfff5dc, emissive: palette.yellow, emissiveIntensity: 1.6, roughness: 0.2 })
    );
    cueLed.position.set(0, 0.022, -0.22);
    platter.add(cueLed);
  }

  // Left-hand 3x3 recessed performance pads with diegetic backlit keycaps & perimeter glow collars
  const padBay = new THREE.Mesh(new RoundedBoxGeometry(0.61, 0.012, 0.48, 3, 0.012), darkRecess);
  padBay.position.set(-0.69, 1.137, 0.32);
  g.add(padBay);

  for (const [id, position] of Object.entries(DECK_LAYOUT.pads)) {
    const keyText = (PAD_LABELS[id] ?? id).toUpperCase();
    const collarMat = new THREE.MeshStandardMaterial({
      color: 0xff89aa,
      emissive: 0xff628d,
      emissiveIntensity: 0.65,
      roughness: 0.3,
    });
    const collar = new THREE.Mesh(new RoundedBoxGeometry(0.156, 0.012, 0.116, 2, 0.008), collarMat);
    collar.name = `pad-collar-${id}`;
    collar.position.set(position[0], position[1] - 0.006, position[2]);
    g.add(collar);

    const sideMat = new THREE.MeshStandardMaterial({
      color: 0x262030,
      emissive: 0x5c2235,
      emissiveIntensity: 0.35,
      roughness: 0.62,
      metalness: 0.15,
    });
    const topTex = getPadCapTexture(keyText);
    const topMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: topTex,
      emissive: 0xff9db7,
      emissiveMap: topTex,
      emissiveIntensity: 0.48,
      roughness: 0.55,
      metalness: 0.08,
    });
    const padMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.142, 0.024, 0.102),
      [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
    );
    padMesh.name = `pad-${id}`;
    padMesh.userData.topMat = topMat;
    padMesh.userData.sideMat = sideMat;
    padMesh.userData.collarMat = collarMat;
    padMesh.position.fromArray(position);
    padMesh.castShadow = true;
    padMesh.receiveShadow = true;
    g.add(padMesh);
  }

  // Mixer section: recessed OLED screen, stereo animated VU meters, knurled EQ knobs, channel faders & crossfader
  const oledFrame = new THREE.Mesh(new RoundedBoxGeometry(0.47, 0.018, 0.22, 3, 0.008), darkRecess);
  oledFrame.position.set(0, 1.14, -0.39);
  g.add(oledFrame);

  const oledScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.43, 0.185),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.05, roughness: 0.18, metalness: 0.1 })
  );
  oledScreen.name = 'deck-oled';
  oledScreen.rotation.x = -Math.PI / 2;
  oledScreen.position.set(0, 1.151, -0.39);
  g.add(oledScreen);

  // Live stereo VU meter columns between the faders
  for (const col of [-1, 1]) {
    for (let seg = 0; seg < 8; seg++) {
      const hex = seg < 5 ? 0x69f5dc : seg < 7 ? 0xffdc6d : 0xff5e87;
      const ledMat = new THREE.MeshStandardMaterial({
        color: 0x16222c,
        emissive: hex,
        emissiveIntensity: 0.2,
        roughness: 0.3,
      });
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.006, 0.014), ledMat);
      led.name = `vu-${col < 0 ? 'L' : 'R'}-${seg}`;
      led.position.set(col * 0.028, 1.144, 0.26 - seg * 0.024);
      g.add(led);
    }
  }

  // 4-channel EQ knobs (2 rows x 4 cols) with knurled bodies & bright pointer ticks
  for (let i = 0; i < 4; i++) {
    const x = -0.21 + i * 0.14;
    for (let r = 0; r < 2; r++) {
      const z = -0.20 + r * 0.125;
      const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.035, 0.008, 16), darkRecess);
      baseRing.position.set(x, 1.143, z);
      g.add(baseRing);

      const knob = new THREE.Group();
      knob.position.set(x, 1.168, z);
      knob.rotation.y = (i - 1.5) * 0.4 + r * 0.5;
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.027, 0.044, 18), rubberMat);
      grip.castShadow = true;
      knob.add(grip);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.023, 0.008, 18), trimMetal);
      cap.position.y = 0.024;
      knob.add(cap);
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.005, 0.016), silverCap);
      tick.position.set(0, 0.027, -0.008);
      knob.add(tick);
      g.add(knob);
    }

    // Channel faders (left two + right two, flanking VU meter)
    const fx = i < 2 ? -0.24 + i * 0.11 : 0.13 + (i - 2) * 0.11;
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.006, 0.25), darkRecess);
    slot.position.set(fx, 1.143, 0.17);
    g.add(slot);
    const fader = new THREE.Mesh(new RoundedBoxGeometry(0.056, 0.028, 0.034, 2, 0.005), silverCap);
    fader.position.set(fx, 1.16, 0.13 + (i % 2) * 0.05);
    fader.castShadow = true;
    g.add(fader);
    const faderLine = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.004, 0.005), darkRecess);
    faderLine.position.set(fx, 1.175, fader.position.z);
    g.add(faderLine);
  }

  // Crossfader at bottom center of mixer
  const xfSlot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.006, 0.016), darkRecess);
  xfSlot.position.set(0, 1.143, 0.43);
  g.add(xfSlot);
  const xfCap = new THREE.Mesh(new RoundedBoxGeometry(0.034, 0.026, 0.056, 2, 0.005), silverCap);
  xfCap.name = 'crossfader';
  xfCap.position.set(0, 1.158, 0.43);
  g.add(xfCap);

  // Right-side cue/play tactile buttons below the right platter (for authentic FLX4 silhouette)
  for (let i = 0; i < 2; i++) {
    const btnColor = i === 0 ? palette.cyan : palette.yellow;
    const btn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.041, 0.018, 24),
      new THREE.MeshStandardMaterial({ color: 0x1b2431, emissive: btnColor, emissiveIntensity: 0.7, roughness: 0.35, metalness: 0.5 })
    );
    btn.position.set(0.45 + i * 0.11, 1.148, 0.39);
    g.add(btn);
  }

  // Heavy road-case DJ booth table beneath the controller (no spindly floating legs)
  const boothTable = new THREE.Mesh(new RoundedBoxGeometry(2.58, 0.94, 1.32, 3, 0.02), new THREE.MeshStandardMaterial({ color: 0x121724, roughness: 0.65, metalness: 0.45 }));
  boothTable.position.set(0, 0.47, 0.02);
  boothTable.castShadow = true;
  boothTable.receiveShadow = true;
  g.add(boothTable);

  for (const sx of [-1.29, 1.29]) {
    const corner = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.94, 0.05), trimMetal);
    corner.position.set(sx, 0.47, -0.63);
    g.add(corner);
  }
  const boothLed = new THREE.Mesh(
    new THREE.BoxGeometry(2.38, 0.025, 0.015),
    new THREE.MeshStandardMaterial({ color: palette.cyan, emissive: palette.cyan, emissiveIntensity: 1.3, roughness: 0.2 })
  );
  boothLed.name = 'booth-front-led';
  boothLed.position.set(0, 0.88, -0.645);
  g.add(boothLed);

  return g;
}

function phone() {
  const g = new THREE.Group();
  const body = box(1.12, 1.8, .1, palette.ink); g.add(body);
  const screen = box(.93, 1.43, .02, palette.paper); screen.position.z = .07; g.add(screen);
  const disc = mesh(new THREE.CircleGeometry(.29, 24), palette.pink); disc.position.set(0, .17, .09); g.add(disc);
  g.add(line([[-.25, -.5, .1], [.25, -.5, .1]], palette.ink));
  return g;
}

function wires() {
  const g = new THREE.Group();
  for (const side of [-1, 1]) g.add(line([[side * 2.9, 3, 0], [side * 2.2, 1, 0], [side * .9, -.7, 0], [0, -1.5, 0]], palette.ink));
  return g;
}

export function makeProcedural(factory, params = {}) {
  switch (factory) {
    case 'person': return makePerson(params);
    case 'deck': return deck();
    case 'desk': { const g = new THREE.Group(); g.add(box(13, .25, .2, palette.paper, true)); for (const x of [-4.9, 4.9]) { const leg = box(.16, 6, .15, palette.paper, true); leg.position.set(x, -3, 0); g.add(leg); } return g; }
    case 'phone': return phone();
    case 'wires': return wires();
    case 'teacher': return illustratedTeacher();
    case 'wave': return new THREE.Mesh(
      new THREE.BoxGeometry(1, .14, .28),
      new THREE.MeshStandardMaterial({ color: params.color ?? palette.cyan, emissive: params.color ?? palette.cyan, emissiveIntensity: 0.34, roughness: 0.35 })
    );
    default: throw new Error(`Unknown procedural visual factory: ${factory}`);
  }
}

export function disposeObject(root) {
  const geometries = new Set(), materials = new Set(), textures = new Set();
  root.traverse(o => {
    if (o.geometry) geometries.add(o.geometry);
    for (const m of (Array.isArray(o.material) ? o.material : [o.material])) {
      if (m) {
        materials.add(m);
        for (const v of Object.values(m)) if (v?.isTexture) textures.add(v);
      }
    }
  });
  textures.forEach(t => t.dispose());
  materials.forEach(m => m.dispose());
  geometries.forEach(g => g.dispose());
}
