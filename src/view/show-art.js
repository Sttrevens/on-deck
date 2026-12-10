import * as T from 'three';

function canvasSurface(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  draw(ctx);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  return { ctx, texture };
}

export function houseLights(scene) {
  const { ctx: g, texture } = canvasSurface(1024, 288, () => {});
  const screenMat = new T.MeshStandardMaterial({
    color: 0xffffff,
    map: texture,
    emissive: 0xffffff,
    emissiveMap: texture,
    emissiveIntensity: 1.18,
    roughness: 0.35,
    metalness: 0.1,
  });
  const screen = new T.Mesh(new T.PlaneGeometry(16.4, 4.6), screenMat);
  screen.position.set(0, 4.75, 28.55);
  screen.rotation.y = Math.PI;
  scene.add(screen);

  // Sleek metallic truss bezel around the LED wall
  const frameMat = new T.MeshStandardMaterial({ color: 0x171d2c, roughness: 0.45, metalness: 0.72 });
  const topBar = new T.Mesh(new T.BoxGeometry(16.9, 0.24, 0.32), frameMat);
  topBar.position.set(0, 7.15, 28.62);
  const botBar = topBar.clone();
  botBar.position.set(0, 2.35, 28.62);
  scene.add(topBar, botBar);

  let last = -1;
  return (s, t, gentle) => {
    const frame = Math.floor(t * (gentle ? 4 : 20));
    if (frame === last) return;
    last = frame;
    const bpm = s.section?.bpm ?? 124;
    const pulse = (1 + Math.cos(t * bpm / 60 * 2 * Math.PI)) * 0.5;
    const hitAge = s.lastHit?.type === 'noteHit' ? t - s.lastHit.runSec : 9;
    const lit = Math.max(0, 1 - hitAge / 0.35);
    const comboHeat = Math.min(1, (s.combo ?? 0) / 14);
    const isFinale = s.section?.scene?.kind === 'finale';

    // Deep velvet LED matrix background
    const bg = g.createLinearGradient(0, 0, 1024, 288);
    bg.addColorStop(0, '#0a1020');
    bg.addColorStop(0.5, isFinale ? '#17152e' : '#0f1629');
    bg.addColorStop(1, '#120d22');
    g.fillStyle = bg;
    g.fillRect(0, 0, 1024, 288);

    // Expanding radial acoustic halo behind the wordmark
    const halo = g.createRadialGradient(512, 144, 18, 512, 144, 340 + pulse * 80 + lit * 60);
    halo.addColorStop(0, lit > 0.2 ? 'rgba(130,248,224,0.34)' : 'rgba(92,190,205,0.18)');
    halo.addColorStop(0.55, isFinale || comboHeat > 0.5 ? 'rgba(255,112,152,0.16)' : 'rgba(96,120,196,0.08)');
    halo.addColorStop(1, 'rgba(10,16,32,0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, 1024, 288);

    // Dual mirrored spectrum equalizer rows
    const barGrad = g.createLinearGradient(0, 0, 1024, 0);
    barGrad.addColorStop(0, '#44b3c8');
    barGrad.addColorStop(0.35, lit > 0.1 ? '#8ffce2' : '#58d4c2');
    barGrad.addColorStop(0.65, comboHeat > 0.4 ? '#ffe096' : '#a8a2e6');
    barGrad.addColorStop(1, '#f06a94');
    g.fillStyle = barGrad;
    for (let i = 0; i < 96; i++) {
      const x = 16 + i * 10.4;
      const dist = Math.abs(i - 47.5) / 47.5;
      const env = 0.45 + 0.55 * (1 - dist * 0.55);
      const h = (10 + (40 + lit * 22 + comboHeat * 14) * (0.5 + 0.5 * Math.sin(i * 0.29 + t * 2.2)) * (0.45 + 0.55 * pulse)) * env;
      for (let j = 0; j < h; j += 7) {
        g.fillRect(x, 260 - j, 6.5, 4.5);
        g.fillRect(x, 24 + j, 6.5, 4.5);
      }
    }

    // Subtle horizontal scanlines for authentic concert LED wall grain
    g.fillStyle = 'rgba(6,10,18,0.22)';
    for (let y = 0; y < 288; y += 4) g.fillRect(0, y, 1024, 1.2);

    // Crisp editorial Z I M O wordmark with subtle glow
    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = lit > 0.15 ? '#79f2d2' : '#ff8aa8';
    g.shadowBlur = 18 + lit * 22 + pulse * 8;
    g.fillStyle = lit > 0.15 ? '#fff7e5' : '#edf2fa';
    g.font = 'italic 800 112px "Avenir Next", system-ui, sans-serif';
    g.fillText('Z I M O', 512, 148);
    g.restore();

    screenMat.emissiveIntensity = 1.08 + pulse * 0.16 + lit * 0.28 + comboHeat * 0.14;
    texture.needsUpdate = true;
  };
}

// A cut-paper classroom illustration. The silhouette stays legible across the desk edge.
export function illustratedTeacher() {
  const { texture } = canvasSurface(384, 600, g => {
    const ink = '#333449', shadow = '#67667a', paper = '#f5ebd4';
    const poly = (points, fill, stroke = ink) => {
      g.fillStyle = fill; g.strokeStyle = stroke; g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath();
      points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); g.stroke();
    };
    const oval = (x, y, a, b, fill) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, Math.PI * 2); g.fill(); };
    poly([[139, 356], [211, 354], [201, 551], [167, 560], [155, 443]], shadow);
    poly([[207, 354], [247, 355], [265, 552], [230, 556], [197, 434]], '#52546b');
    poly([[159, 550], [202, 542], [202, 569], [150, 576], [128, 571]], ink);
    poly([[231, 547], [265, 544], [287, 566], [283, 575], [231, 570]], ink);
    poly([[139, 204], [181, 184], [223, 185], [249, 208], [267, 355], [217, 376], [128, 358]], '#c09c76');
    poly([[166, 196], [224, 194], [207, 300]], paper); poly([[180, 188], [193, 211], [204, 218], [217, 192]], '#dab195');
    poly([[142, 207], [119, 218], [82, 290], [108, 308], [166, 250]], '#b19679');
    poly([[241, 206], [262, 216], [291, 276], [271, 300], [228, 248]], '#b19679');
    poly([[91, 283], [106, 303], [174, 278], [169, 258]], '#debb9e');
    poly([[258, 278], [272, 298], [203, 302], [197, 282]], '#debb9e');
    poly([[135, 253], [195, 261], [245, 246], [234, 290], [195, 308], [143, 293]], '#445d68');
    poly([[148, 254], [193, 263], [234, 250], [198, 276]], paper);
    oval(196, 133, 48, 61, '#dbb49b'); oval(149, 142, 8, 14, '#d8ac91'); oval(243, 142, 8, 14, '#d8ac91');
    poly([[149, 135], [140, 115], [146, 88], [168, 70], [208, 63], [237, 81], [247, 103], [242, 137], [227, 112], [230, 99], [208, 109], [180, 95], [162, 113]], ink);
    g.strokeStyle = ink; g.lineWidth = 4;
    for (const x of [174, 215]) { g.beginPath(); g.roundRect(x - 15, 125, 31, 18, 6); g.stroke(); oval(x + 1, 133, 3, 3, ink); }
    g.beginPath(); g.moveTo(189, 132); g.lineTo(200, 132); g.moveTo(195, 143); g.lineTo(191, 155); g.lineTo(198, 156); g.moveTo(180, 168); g.lineTo(202, 166); g.stroke();
    g.strokeStyle = '#795c4b'; g.lineWidth = 2; g.beginPath(); g.moveTo(151, 235); g.lineTo(170, 247); g.moveTo(219, 319); g.lineTo(247, 311); g.stroke();
  });
  const group = new T.Group();
  const mesh = new T.Mesh(new T.PlaneGeometry(2.62, 4.10), new T.MeshBasicMaterial({ map: texture, transparent: true, alphaTest: .12 }));
  mesh.position.y = .25;
  group.add(mesh);
  return group;
}
