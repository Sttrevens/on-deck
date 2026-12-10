import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { box, mesh, line, palette } from './procedural.js';
import { createVelvetTexture, createVolumetricBeamMaterial } from './dj-materials.js';

function label(text, width, height, color = '#f5dfac', glow = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 256;
  const c = canvas.getContext('2d');
  c.fillStyle = '#11141e';
  c.fillRect(0, 0, 768, 256);
  c.strokeStyle = color;
  c.lineWidth = 6;
  c.strokeRect(14, 14, 740, 228);
  c.fillStyle = color;
  c.font = '800 96px "Avenir Next", system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, 384, 134);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map,
      emissive: 0xffffff,
      emissiveMap: map,
      emissiveIntensity: glow ? 1.15 : 0.72,
      roughness: 0.35,
    })
  );
}

export function createBackstage(scene, config) {
  const root = new THREE.Group();
  scene.add(root);
  const b = config.bounds, ground = config.groundY, entrance = config.entrance, doorZ = entrance?.curtain.z ?? config.stageEdgeZ;
  const center = config.hall?.centerX ?? 0, width = config.hall?.width ?? (b.maxX - b.minX), depth = config.stageEdgeZ - b.minZ;

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x1a1a28, roughness: 0.88, metalness: 0.08 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x1b1d2b, roughness: 0.52, metalness: 0.22 });
  const metalTrim = new THREE.MeshStandardMaterial({ color: 0x8e98a8, roughness: 0.42, metalness: 0.72 });
  const caseMat = new THREE.MeshStandardMaterial({ color: 0x222a38, roughness: 0.56, metalness: 0.35 });

  const floor = new THREE.Mesh(new THREE.BoxGeometry(width, .18, depth), floorMat);
  floor.position.set(center, ground - .09, (b.minZ + config.stageEdgeZ) / 2);
  floor.receiveShadow = true;
  root.add(floor);

  for (const x of [center - width / 2 - .15, center + width / 2 + .15]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(.3, 3.5, depth), wallMat);
    wall.position.set(x, ground + 1.75, (b.minZ + config.stageEdgeZ) / 2);
    wall.receiveShadow = true;
    root.add(wall);
  }
  const rear = new THREE.Mesh(new THREE.BoxGeometry(width, 3.5, .2), wallMat);
  rear.position.set(center, ground + 1.75, b.minZ - .1);
  root.add(rear);
  const ceiling = box(width, .2, doorZ - b.minZ, 0x11131e);
  ceiling.position.set(center, ground + 3.55, (b.minZ + doorZ) / 2);
  root.add(ceiling);

  // Backstage chair with softer upholstery
  const chair = new THREE.Group();
  chair.position.set(config.spawn.x, ground, config.spawn.z - .05);
  root.add(chair);
  const velvetChair = new THREE.MeshStandardMaterial({ color: 0x613946, roughness: 0.9 });
  const seat = new THREE.Mesh(new RoundedBoxGeometry(.66, .12, .62, 3, .025), velvetChair);
  seat.position.set(0, .52, 0); seat.castShadow = true; seat.receiveShadow = true; chair.add(seat);
  const back = new THREE.Mesh(new RoundedBoxGeometry(.65, .62, .1, 3, .025), velvetChair);
  back.position.set(0, .96, -.29); back.rotation.x = -.08; back.castShadow = true; chair.add(back);
  for (const x of [-.27, .27]) for (const z of [-.24, .24]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(.02, .024, .5, 10), metalTrim);
    leg.position.set(x, .25, z); chair.add(leg);
  }
  for (const x of [-.27, .27]) {
    const support = new THREE.Mesh(new THREE.BoxGeometry(.032, .88, .032), metalTrim);
    support.position.set(x, .67, -.31); chair.add(support);
  }

  // Warm tungsten dressing-room practical lamp + subtle volumetric glow cone
  const lamp = new THREE.PointLight(0xffb97a, 16, 8.5, 1.8);
  lamp.position.set(center - width * .34, ground + 2.48, config.spawn.z + .6);
  root.add(lamp);
  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(.24, .38, .24, 24, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xe6cfa6, emissive: 0xffa756, emissiveIntensity: 0.65, roughness: 0.85, side: THREE.DoubleSide })
  );
  shade.position.copy(lamp.position); shade.position.y += .14; root.add(shade);
  const lampBeam = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.3, 24, 1, true), createVolumetricBeamMaterial(0xffc082, 0.13));
  lampBeam.position.set(lamp.position.x, ground + 1.25, lamp.position.z);
  root.add(lampBeam);
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(.018, .022, 2.65, 10), metalTrim);
  stand.position.set(lamp.position.x, ground + 1.32, lamp.position.z); root.add(stand);

  // Flight cases with brushed aluminum edges & latches
  for (const side of [-1, 1]) for (let i = 0; i < 2; i++) {
    const flight = new THREE.Mesh(new RoundedBoxGeometry(.94, .7, 1.1, 3, .02), caseMat);
    flight.position.set(center + side * (width / 2 - .49), ground + .35 + i * .7, config.spawn.z + 1 + i * .1);
    flight.castShadow = true; flight.receiveShadow = true; root.add(flight);
    for (const y of [-.29, .29]) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(.97, .032, 1.13), metalTrim);
      trim.position.copy(flight.position); trim.position.y += y; root.add(trim);
    }
    const latch = new THREE.Mesh(new THREE.BoxGeometry(.16, .14, .035), metalTrim);
    latch.position.copy(flight.position); latch.position.z -= .57; root.add(latch);
  }

  // Velvet backstage curtains with realistic cloth texture
  const velvetTex = createVelvetTexture();
  const curtains = [];
  for (const side of [-1, 1]) {
    const geo = new THREE.PlaneGeometry(width / 2, 3.5, 64, 9), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = (p.getX(i) + width / 4);
      p.setXYZ(i, side * x, p.getY(i) + 1.75, .072 * Math.cos(x * 11) + .02 * Math.cos(p.getY(i) * 2));
    }
    geo.computeVertexNormals();
    const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: side < 0 ? 0x6b2842 : 0x772f49,
      map: velvetTex,
      roughness: 0.92,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }));
    cloth.castShadow = true; cloth.receiveShadow = true;
    const group = new THREE.Group();
    group.position.set(center + side * .015, ground, doorZ);
    group.add(cloth);
    root.add(group);
    curtains.push({ group, side });
  }

  const valance = box(width, .32, .38, 0x2a1220);
  valance.position.set(center, ground + 3.45, doorZ);
  root.add(valance);
  const sign = label('ON STAGE', 1.5, .48, '#ffdca0', true);
  sign.position.set(center, ground + 2.96, doorZ - .19);
  sign.rotation.y = Math.PI;
  root.add(sign);

  // Stage light spilling dramatically through the curtain slit
  const spill = new THREE.SpotLight(0x81edda, 55, 13, .48, .75, 1.4);
  spill.position.set(center, ground + 3.15, doorZ + 1);
  spill.target.position.set(center, ground, doorZ - 3.5);
  root.add(spill, spill.target);

  const stripMat = new THREE.MeshStandardMaterial({ color: palette.cyan, emissive: palette.cyan, emissiveIntensity: 2.2, side: THREE.DoubleSide });
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(.055, 3.15), stripMat);
  strip.position.set(center, ground + 1.55, doorZ - .1);
  root.add(strip);

  // Soft radial-feathered cyan slit light spill leaking seamlessly across the backstage floor
  const spillCanvas = document.createElement('canvas');
  spillCanvas.width = 256; spillCanvas.height = 256;
  const sg = spillCanvas.getContext('2d');
  const sGrad = sg.createRadialGradient(128, 240, 8, 128, 190, 210);
  sGrad.addColorStop(0, 'rgba(110,244,216,0.55)');
  sGrad.addColorStop(0.45, 'rgba(110,244,216,0.16)');
  sGrad.addColorStop(1, 'rgba(110,244,216,0)');
  sg.fillStyle = sGrad; sg.fillRect(0, 0, 256, 256);
  const spillTex = new THREE.CanvasTexture(spillCanvas);
  spillTex.colorSpace = THREE.SRGBColorSpace;
  const slitGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 4.2), new THREE.MeshBasicMaterial({
    map: spillTex, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  }));
  slitGlow.rotation.x = -Math.PI / 2;
  slitGlow.position.set(center, ground + 0.015, doorZ - 1.9);
  root.add(slitGlow);

  for (let z = config.spawn.z + .6; z < config.stageEdgeZ; z += 1.5) {
    for (const side of [-1, 1]) {
      const marker = line([[center + side * .55, ground + .014, z - .22], [center + side * .32, ground + .014, z], [center + side * .55, ground + .014, z + .22]], 0xd8c38a);
      root.add(marker);
    }
  }

  if (config.hall) {
    const tape = new THREE.MeshStandardMaterial({ color: 0xf4c874, emissive: 0xdba042, emissiveIntensity: 0.55, roughness: 0.5 });
    const path = [[center, doorZ + .2], [center, config.interaction.z], [config.interaction.x, config.interaction.z]];
    for (let j = 1; j < path.length; j++) {
      const [x, z] = path[j - 1], [ex, ez] = path[j], steps = Math.ceil(Math.hypot(ex - x, ez - z) / .55);
      for (let i = 0; i < steps; i++) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(.08, .32), tape);
        dash.position.set(x + (ex - x) * i / steps, ground + .016, z + (ez - z) * i / steps);
        dash.rotation.set(-Math.PI / 2, 0, Math.atan2(ex - x, ez - z));
        root.add(dash);
      }
    }
    for (const side of [-1, 1]) for (let z = config.spawn.z + 2; z < doorZ; z += 2.5) {
      const shell = new THREE.Mesh(new THREE.BoxGeometry(.1, .22, .62), metalTrim);
      shell.position.set(center + side * (width / 2 - .08), ground + .46, z);
      root.add(shell);
      const sconce = new THREE.Mesh(
        new THREE.BoxGeometry(.11, .055, .45),
        new THREE.MeshStandardMaterial({ color: 0xffd7a0, emissive: 0xffb360, emissiveIntensity: 1.55 })
      );
      sconce.position.copy(shell.position);
      root.add(sconce);
    }
    const signX = center + width * .29;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.026, .03, 1.14, 12), metalTrim);
    post.position.set(signX, ground + .57, .33); root.add(post);
    const foot = box(.44, .055, .35, 0x354050);
    foot.position.set(signX, ground + .03, .33); root.add(foot);
    const board = label('DECKS  →', .92, .32, '#ffd38a', true);
    board.rotation.y = Math.PI;
    board.position.set(signX, ground + 1.22, .29);
    root.add(board);
  }

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(config.interaction.radius - .03, config.interaction.radius, 64),
    new THREE.MeshBasicMaterial({ color: palette.cyan, side: THREE.DoubleSide, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(config.interaction.x, ground + .015, config.interaction.z);
  root.add(ring);

  return {
    root,
    ring,
    update(opening) {
      const open = opening?.enabled ? (opening.entrance?.curtainOpen ?? 1) : 1;
      curtains.forEach(({ group, side }) => {
        group.position.x = center + side * (.015 + width * .43 * open);
        group.scale.x = 1 - .86 * open;
      });
      strip.visible = open < .02;
      slitGlow.material.opacity = 0.14 + open * 0.24;
      spill.intensity = 18 + 85 * open;
      ring.visible = !!opening?.enabled && opening?.entrance?.phase !== 'seated';
      ring.material.opacity = opening?.near ? .65 : .18;
    },
  };
}
