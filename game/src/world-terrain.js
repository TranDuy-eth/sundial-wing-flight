import * as THREE from '../vendor/three.module.min.js';

export const RUNWAYS = [
  {
    id: 'halcyon',
    name: 'Port Halcyon Runway 09',
    code: 'RWY 09',
    x: -600,
    y: 18,
    z: 400,
    headingRad: Math.PI * 0.5,
    length: 520,
    width: 46,
  },
  {
    id: 'cragwatch',
    name: 'Cragwatch Mesa Strip 14',
    code: 'RWY 14',
    x: 1450,
    y: 135,
    z: -950,
    headingRad: 2.443,
    length: 480,
    width: 44,
  },
  {
    id: 'solstice',
    name: 'Solstice Atoll Causeway 36',
    code: 'RWY 36',
    x: -120,
    y: 16,
    z: -2100,
    headingRad: 0,
    length: 540,
    width: 46,
  },
];

export const THERMALS = [
  { x: 180, z: 120, radius: 150, strength: 11, topY: 620 },
  { x: 740, z: -320, radius: 150, strength: 11, topY: 620 },
  { x: 1120, z: -640, radius: 150, strength: 11, topY: 620 },
  { x: 650, z: -1450, radius: 150, strength: 11, topY: 620 },
  { x: -420, z: -1180, radius: 150, strength: 11, topY: 620 },
  { x: -980, z: -420, radius: 150, strength: 11, topY: 620 },
];

function hash2D(ix, iz) {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2D(ix, iz);
  const b = hash2D(ix + 1, iz);
  const c = hash2D(ix, iz + 1);
  const d = hash2D(ix + 1, iz + 1);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x, z, octaves = 5) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * (valueNoise2D(x * freq, z * freq) * 2 - 1);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

function ridgedFbm(x, z, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(valueNoise2D(x * freq, z * freq) * 2 - 1);
    sum += amp * n * n;
    norm += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / norm;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function cosineBlend(t) {
  const clamped = Math.max(0, Math.min(1, t));
  return 0.5 * (1 + Math.cos(Math.PI * clamped));
}

export function getTerrainHeight(x, z) {
  // Base continental elevation + alpine ridges
  const macro = fbm(x * 0.00038 + 4.1, z * 0.00038 - 2.3, 4);
  const detail = fbm(x * 0.0018 - 1.7, z * 0.0018 + 3.4, 4);
  const ridges = ridgedFbm(x * 0.00072 + 9.2, z * 0.00072 + 1.1, 4);

  // Alpine mountain belt in the east, north-east, and far north-west
  const eastMassif = smoothstep(200, 2100, x) * 260;
  const northPeaks = smoothstep(-400, -2600, z) * 140;
  const westRange = smoothstep(-700, -2600, x) * smoothstep(-100, -1800, z) * 210;

  let h = 42 + macro * 105 + detail * 24 + Math.pow(ridges, 1.75) * 240;
  h += (eastMassif + northPeaks + westRange) * (0.45 + 0.55 * ridges);

  // Deep fjord channel winding from SW (-1400, 1400) through central bay (-300, -500) to Solstice Atoll (-120, -2100)
  const fjordCenterX = -420 + Math.sin(z * 0.0016) * 320 + Math.cos(z * 0.0007) * 180;
  const distToFjord = Math.abs(x - fjordCenterX);
  const fjordMask = 1 - smoothstep(140, 620, distToFjord);
  h -= fjordMask * 145;

  // Archipelago bay around Solstice Atoll (-120, -2100)
  const distSolsticeBay = Math.hypot(x + 120, z + 2100);
  const atollLagoon = (1 - smoothstep(320, 1150, distSolsticeBay)) * 130;
  h -= atollLagoon;

  // Southern open bay
  const southBay = smoothstep(950, 2200, z) * 110;
  h -= southBay;

  // Sculpted canyon gorge corridor around x = 500..950, z = 100..-700
  if (x > 250 && x < 1200 && z < 350 && z > -950) {
    const canyonAxisX = 725 + Math.sin(z * 0.0075) * 65;
    const distAxis = Math.abs(x - canyonAxisX);
    const zInGorge = smoothstep(320, 80, z) * smoothstep(-920, -680, z);
    const wallProfile = 1 - smoothstep(46, 210, distAxis);
    // Raise canyon rim walls, carve deep floor at y ~ 12..24m
    const rimBoost = (1 - smoothstep(150, 340, distAxis)) * smoothstep(70, 180, distAxis) * 95 * zInGorge;
    h = h + rimBoost - wallProfile * zInGorge * Math.max(0, h - 16);
  }

  // Smooth cosine apron flattening around each runway in RUNWAYS
  for (let i = 0; i < RUNWAYS.length; i++) {
    const rwy = RUNWAYS[i];
    const sinH = Math.sin(rwy.headingRad);
    const cosH = Math.cos(rwy.headingRad);
    const dx = x - rwy.x;
    const dz = z - rwy.z;
    // along forward axis (sinH, -cosH) and across right axis (cosH, sinH)
    const along = Math.abs(dx * sinH - dz * cosH);
    const across = Math.abs(dx * cosH + dz * sinH);

    const flatHalfLen = rwy.length * 0.5 + 90;
    const flatHalfWid = rwy.width * 0.5 + 22;
    const blendMargin = 135;

    const overAlong = Math.max(0, along - flatHalfLen);
    const overAcross = Math.max(0, across - flatHalfWid);
    const distOutside = Math.hypot(overAlong, overAcross);

    if (distOutside < blendMargin) {
      const weight = cosineBlend(distOutside / blendMargin);
      h = h * (1 - weight) + rwy.y * weight;
    }
  }

  return Math.max(-48, Math.min(540, h));
}

function createSkyTextureFallback() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#163868');
  grad.addColorStop(0.36, '#3b7bb8');
  grad.addColorStop(0.62, '#8ac0e3');
  grad.addColorStop(0.84, '#f5d29a');
  grad.addColorStop(1.0, '#e89d65');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildTerrainMesh(textures) {
  const size = 6400;
  const segments = 220;
  const geom = new THREE.PlaneGeometry(size, size, segments, segments);
  geom.rotateX(-Math.PI / 2);

  const pos = geom.attributes.position;
  const count = pos.count;
  const colors = new Float32Array(count * 3);

  const cDeep = new THREE.Color('#203340');
  const cSand = new THREE.Color('#c7b287');
  const cGrass = new THREE.Color('#4f7340');
  const cForest = new THREE.Color('#355430');
  const cRock = new THREE.Color('#6a6d70');
  const cSnow = new THREE.Color('#f4f7fb');
  const tmp = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getTerrainHeight(x, z);
    pos.setY(i, y);

    const n = hash2D(Math.round(x * 0.1), Math.round(z * 0.1)) * 0.08;
    if (y < -2) {
      tmp.copy(cDeep);
    } else if (y < 6) {
      tmp.copy(cSand).lerp(cGrass, smoothstep(1.5, 6, y));
    } else if (y < 88) {
      tmp.copy(cGrass).lerp(cForest, smoothstep(20, 80, y));
    } else if (y < 215) {
      tmp.copy(cForest).lerp(cRock, smoothstep(88, 185, y));
    } else {
      tmp.copy(cRock).lerp(cSnow, smoothstep(215, 295, y));
    }
    tmp.offsetHSL(0, 0, n - 0.04);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.computeVertexNormals();

  const matOpts = {
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.04,
  };
  if (textures?.terrain) {
    textures.terrain.wrapS = THREE.RepeatWrapping;
    textures.terrain.wrapT = THREE.RepeatWrapping;
    textures.terrain.repeat.set(36, 36);
    matOpts.map = textures.terrain;
  }

  const mesh = new THREE.Mesh(geom, new THREE.MeshStandardMaterial(matOpts));
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

function buildRunwayComplex(rwy) {
  const group = new THREE.Group();
  group.position.set(rwy.x, rwy.y, rwy.z);
  group.rotation.y = -rwy.headingRad;

  const beacons = [];
  const windsocks = [];
  const papiBoxes = [];

  // Raised foundation pad so coastal/mesa edges look engineered
  const padMat = new THREE.MeshStandardMaterial({ color: '#4c5258', roughness: 0.92 });
  const pad = new THREE.Mesh(new THREE.BoxGeometry(rwy.width + 18, 8, rwy.length + 120), padMat);
  pad.position.set(0, -4.05, 0);
  pad.receiveShadow = true;
  group.add(pad);

  // Asphalt deck
  const asphaltMat = new THREE.MeshStandardMaterial({ color: '#24282e', roughness: 0.85 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(rwy.width, 0.35, rwy.length), asphaltMat);
  deck.position.set(0, 0.05, 0);
  deck.receiveShadow = true;
  group.add(deck);

  // White markings
  const whiteMat = new THREE.MeshBasicMaterial({ color: '#f3f5f8' });
  const stripeGeo = new THREE.PlaneGeometry(1.5, 18);
  for (let z = -rwy.length * 0.42; z <= rwy.length * 0.42; z += 34) {
    const dash = new THREE.Mesh(stripeGeo, whiteMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(0, 0.24, z);
    group.add(dash);
  }

  // Piano-key threshold bars at both ends
  const keyGeo = new THREE.PlaneGeometry(1.9, 16);
  for (const endSign of [-1, 1]) {
    const zPos = endSign * (rwy.length * 0.5 - 16);
    for (let x = -rwy.width * 0.38; x <= rwy.width * 0.38; x += 4.2) {
      const key = new THREE.Mesh(keyGeo, whiteMat);
      key.rotation.x = -Math.PI / 2;
      key.position.set(x, 0.24, zPos);
      group.add(key);
    }
  }

  // Edge lights
  const edgeGeo = new THREE.SphereGeometry(0.45, 8, 8);
  const edgeMat = new THREE.MeshBasicMaterial({ color: '#ffe599' });
  const threshGreenMat = new THREE.MeshBasicMaterial({ color: '#45ff88' });
  const threshRedMat = new THREE.MeshBasicMaterial({ color: '#ff4b4b' });
  for (let z = -rwy.length * 0.48; z <= rwy.length * 0.48; z += 36) {
    for (const side of [-1, 1]) {
      const light = new THREE.Mesh(edgeGeo, edgeMat);
      light.position.set(side * (rwy.width * 0.5 + 1.2), 0.45, z);
      group.add(light);
    }
  }
  // Threshold end lights
  for (let x = -rwy.width * 0.44; x <= rwy.width * 0.44; x += 6) {
    const approachL = new THREE.Mesh(edgeGeo, threshGreenMat);
    approachL.position.set(x, 0.45, rwy.length * 0.5 + 1.2);
    group.add(approachL);
    const farL = new THREE.Mesh(edgeGeo, threshRedMat);
    farL.position.set(x, 0.45, -rwy.length * 0.5 - 1.2);
    group.add(farL);
  }

  // 4-box PAPI lights on left side near approach end
  const papiHousingMat = new THREE.MeshStandardMaterial({ color: '#1b1f24', roughness: 0.7 });
  for (let i = 0; i < 4; i++) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 1.2), papiHousingMat);
    box.position.set(-rwy.width * 0.5 - 7 - i * 2.5, 0.65, rwy.length * 0.34);
    group.add(box);

    const lampMat = new THREE.MeshBasicMaterial({ color: i < 2 ? '#ff3b30' : '#ffffff' });
    const lamp = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.65), lampMat);
    lamp.position.set(0, 0, 0.62);
    box.add(lamp);
    papiBoxes.push({ mesh: lamp, index: i });
  }

  // Control tower with rotating beacon
  const towerGroup = new THREE.Group();
  towerGroup.position.set(rwy.width * 0.5 + 26, 0, -25);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 4.4, 22, 10),
    new THREE.MeshStandardMaterial({ color: '#d8d5cc', roughness: 0.75 })
  );
  shaft.position.y = 11;
  shaft.castShadow = true;
  towerGroup.add(shaft);

  const cab = new THREE.Mesh(
    new THREE.CylinderGeometry(5.6, 4.2, 4.5, 10),
    new THREE.MeshStandardMaterial({ color: '#294866', roughness: 0.2, metalness: 0.6 })
  );
  cab.position.y = 23.5;
  towerGroup.add(cab);

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(6.0, 2.2, 10),
    new THREE.MeshStandardMaterial({ color: '#c44b2c', roughness: 0.6 })
  );
  roof.position.y = 26.8;
  towerGroup.add(roof);

  const beaconHead = new THREE.Group();
  beaconHead.position.y = 28.6;
  const beaconMat = new THREE.MeshBasicMaterial({ color: '#7dffb3' });
  const beaconBulb = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 10), beaconMat);
  beaconHead.add(beaconBulb);
  const beamGeo = new THREE.ConeGeometry(2.8, 16, 12, 1, true);
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#9cffc4',
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.z = 8;
  beaconHead.add(beam);
  towerGroup.add(beaconHead);
  beacons.push(beaconHead);
  group.add(towerGroup);

  // Hangars
  const hangarMat = new THREE.MeshStandardMaterial({ color: '#7b8792', roughness: 0.65, metalness: 0.25 });
  const hangarRoofMat = new THREE.MeshStandardMaterial({ color: '#b8472e', roughness: 0.7 });
  for (let h = 0; h < 2; h++) {
    const hangar = new THREE.Group();
    hangar.position.set(rwy.width * 0.5 + 32, 0, 55 + h * 46);
    const body = new THREE.Mesh(new THREE.BoxGeometry(24, 10, 30), hangarMat);
    body.position.y = 5;
    body.castShadow = true;
    hangar.add(body);
    const arch = new THREE.Mesh(new THREE.CylinderGeometry(12, 12, 30, 12, 1, false, 0, Math.PI), hangarRoofMat);
    arch.rotation.z = Math.PI / 2;
    arch.rotation.y = Math.PI / 2;
    arch.position.y = 10;
    hangar.add(arch);
    group.add(hangar);
  }

  // Orange windsock
  const poleGroup = new THREE.Group();
  poleGroup.position.set(-rwy.width * 0.5 - 12, 0, rwy.length * 0.2);
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.24, 8.5, 8),
    new THREE.MeshStandardMaterial({ color: '#e0e4e8', metalness: 0.4 })
  );
  pole.position.y = 4.25;
  poleGroup.add(pole);
  const sockPivot = new THREE.Group();
  sockPivot.position.y = 8.2;
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(0.65, 3.6, 10, 1, true),
    new THREE.MeshStandardMaterial({ color: '#ff6619', side: THREE.DoubleSide, roughness: 0.8 })
  );
  sock.rotation.z = -Math.PI / 2;
  sock.position.x = 1.8;
  sockPivot.add(sock);
  poleGroup.add(sockPivot);
  windsocks.push(sockPivot);
  group.add(poleGroup);

  return { group, beacons, windsocks, papiBoxes };
}

function buildCanyonBridges() {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#8a7f70', roughness: 0.9 });
  const roadMat = new THREE.MeshStandardMaterial({ color: '#534f49', roughness: 0.92 });

  const bridgeConfigs = [
    { x: 725, y: 82, z: -120, span: 155, rotY: 0.08 },
    { x: 710, y: 92, z: -470, span: 165, rotY: -0.1 },
  ];

  for (const cfg of bridgeConfigs) {
    const b = new THREE.Group();
    b.position.set(cfg.x, cfg.y, cfg.z);
    b.rotation.y = cfg.rotY;

    const deck = new THREE.Mesh(new THREE.BoxGeometry(cfg.span, 5, 16), roadMat);
    deck.position.y = 14;
    deck.castShadow = true;
    deck.receiveShadow = true;
    b.add(deck);

    // Side parapets
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(cfg.span, 2.2, 1.2), stoneMat);
      wall.position.set(0, 17.5, side * 7.4);
      b.add(wall);
    }

    // Main stone arch ring & piers
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.span * 0.36, 4.5, 8, 20, Math.PI),
      stoneMat
    );
    arch.position.y = -42;
    b.add(arch);

    for (const side of [-1, 1]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(16, 86, 18), stoneMat);
      pier.position.set(side * (cfg.span * 0.43), -29, 0);
      pier.castShadow = true;
      b.add(pier);
    }

    group.add(b);
  }
  return group;
}

function buildCumulusClouds() {
  const group = new THREE.Group();
  const clouds = [];
  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#fff9f0',
    roughness: 0.95,
    metalness: 0.0,
    transparent: true,
    opacity: 0.92,
  });

  const puffGeo = new THREE.SphereGeometry(1, 10, 8);
  for (let i = 0; i < 45; i++) {
    const c = new THREE.Group();
    const angle = (i / 45) * Math.PI * 2 * 2.7;
    const radius = 380 + ((i * 197) % 2350);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius - 550;
    const y = 340 + ((i * 83) % 360);
    c.position.set(x, y, z);

    const puffCount = 4 + (i % 4);
    for (let p = 0; p < puffCount; p++) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      const scale = 28 + ((i * 17 + p * 23) % 34);
      puff.scale.set(scale * 1.35, scale * 0.72, scale * 1.05);
      puff.position.set((p - puffCount * 0.5) * 26, ((p % 2) * 10) - 4, ((p * 13) % 18) - 9);
      c.add(puff);
    }
    group.add(c);
    clouds.push({ group: c, baseX: x, speed: 3.5 + (i % 5) * 1.1 });
  }
  return { group, clouds };
}

function buildThermalColumns() {
  const group = new THREE.Group();
  const thermalMeshes = [];
  const ringGeo = new THREE.TorusGeometry(32, 1.3, 8, 28);
  ringGeo.rotateX(Math.PI / 2);

  for (let i = 0; i < THERMALS.length; i++) {
    const t = THERMALS[i];
    const col = new THREE.Group();
    col.position.set(t.x, 0, t.z);
    const baseY = Math.max(10, getTerrainHeight(t.x, t.z) + 18);

    const rings = [];
    for (let r = 0; r < 5; r++) {
      const mat = new THREE.MeshBasicMaterial({
        color: r % 2 === 0 ? '#ffd166' : '#56e3ff',
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, mat);
      const phase = r / 5;
      ring.position.y = baseY + phase * (t.topY - baseY);
      col.add(ring);
      rings.push({ mesh: ring, phase, baseY, topY: t.topY });
    }
    group.add(col);
    thermalMeshes.push(rings);
  }
  return { group, thermalMeshes };
}

export function createWorldScene(textures = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#8ec2e6');
  scene.fog = new THREE.FogExp2('#a9cde6', 0.00024);

  // Lighting: warm golden sun + cool sky hemisphere
  const hemi = new THREE.HemisphereLight('#b5dcff', '#5b5244', 0.85);
  scene.add(hemi);

  const sunLight = new THREE.DirectionalLight('#ffe4b8', 1.85);
  sunLight.position.set(1600, 1350, 900);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 200;
  sunLight.shadow.camera.far = 4800;
  sunLight.shadow.camera.left = -1800;
  sunLight.shadow.camera.right = 1800;
  sunLight.shadow.camera.top = 1800;
  sunLight.shadow.camera.bottom = -1800;
  scene.add(sunLight);

  // Sky dome + glowing solar disc (smoothly blended to avoid UV seams)
  const skyGeo = new THREE.SphereGeometry(5200, 32, 20);
  const skyPos = skyGeo.attributes.position;
  const skyColors = new Float32Array(skyPos.count * 3);
  const skyTop = new THREE.Color('#1a4478');
  const skyMid = new THREE.Color('#6eaad8');
  const skyHoriz = new THREE.Color('#f2cf9b');
  const skyTmp = new THREE.Color();
  for (let i = 0; i < skyPos.count; i++) {
    const ny = THREE.MathUtils.clamp(skyPos.getY(i) / 5200, -1, 1);
    if (ny >= 0.25) {
      skyTmp.copy(skyMid).lerp(skyTop, (ny - 0.25) / 0.75);
    } else if (ny >= -0.05) {
      skyTmp.copy(skyHoriz).lerp(skyMid, (ny + 0.05) / 0.3);
    } else {
      skyTmp.copy(skyHoriz);
    }
    skyColors[i * 3] = skyTmp.r;
    skyColors[i * 3 + 1] = skyTmp.g;
    skyColors[i * 3 + 2] = skyTmp.b;
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(skyColors, 3));

  const skyBase = new THREE.Mesh(
    skyGeo,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })
  );
  scene.add(skyBase);

  const skyTex = textures?.sky || createSkyTextureFallback();
  skyTex.wrapS = THREE.MirroredRepeatWrapping;
  skyTex.wrapT = THREE.ClampToEdgeWrapping;
  skyTex.repeat.set(2, 1);
  skyTex.needsUpdate = true;
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(5150, 32, 20),
    new THREE.MeshBasicMaterial({
      map: skyTex,
      color: '#f5f8fc',
      transparent: true,
      opacity: textures?.sky ? 0.78 : 0.92,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    })
  );
  scene.add(skyDome);

  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(210, 32),
    new THREE.MeshBasicMaterial({ color: '#fff3cc', fog: false })
  );
  sunDisc.position.set(2600, 2150, 1450);
  sunDisc.lookAt(0, 0, 0);
  scene.add(sunDisc);

  // Terrain
  const terrainMesh = buildTerrainMesh(textures);
  scene.add(terrainMesh);

  // Animated water plane at y = 0
  const waterOpts = {
    color: '#256c8f',
    roughness: 0.22,
    metalness: 0.35,
    transparent: true,
    opacity: 0.88,
  };
  if (textures?.water) {
    textures.water.wrapS = THREE.RepeatWrapping;
    textures.water.wrapT = THREE.RepeatWrapping;
    textures.water.repeat.set(48, 48);
    waterOpts.map = textures.water;
  }
  const waterMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(7600, 7600, 1, 1),
    new THREE.MeshStandardMaterial(waterOpts)
  );
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = 0;
  waterMesh.receiveShadow = true;
  scene.add(waterMesh);

  // Runways
  const allBeacons = [];
  const allWindsocks = [];
  const allPapiSystems = [];
  for (const rwy of RUNWAYS) {
    const built = buildRunwayComplex(rwy);
    scene.add(built.group);
    allBeacons.push(...built.beacons);
    allWindsocks.push(...built.windsocks);
    allPapiSystems.push({ rwy, boxes: built.papiBoxes });
  }

  // Canyon bridges
  scene.add(buildCanyonBridges());

  // Clouds
  const { group: cloudGroup, clouds } = buildCumulusClouds();
  scene.add(cloudGroup);

  // Thermals
  const { group: thermalGroup, thermalMeshes } = buildThermalColumns();
  scene.add(thermalGroup);

  // Mission props container
  const missionGroup = new THREE.Group();
  scene.add(missionGroup);
  let ringItems = [];
  let dropZoneItems = [];

  function clearMissionGroup() {
    while (missionGroup.children.length > 0) {
      missionGroup.remove(missionGroup.children[0]);
    }
    ringItems = [];
    dropZoneItems = [];
  }

  function setMissionProps(rings = [], dropZones = []) {
    clearMissionGroup();

    const outerGeo = new THREE.TorusGeometry(26, 2.4, 14, 40);
    const innerGeo = new THREE.TorusGeometry(21.2, 1.15, 12, 36);
    const tickGeo = new THREE.BoxGeometry(1.8, 4.6, 1.8);
    const chevronGeo = new THREE.OctahedronGeometry(4.2, 0);

    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      const rg = new THREE.Group();
      rg.position.set(r.x, r.y, r.z);
      const ringHeading = typeof r.headingRad === 'number' ? r.headingRad : (typeof r.yaw === 'number' ? r.yaw : 0);
      rg.rotation.y = -ringHeading;

      const outerMat = new THREE.MeshStandardMaterial({
        color: '#ffbe3d',
        emissive: '#ffb703',
        emissiveIntensity: 1.6,
        roughness: 0.3,
        metalness: 0.35,
      });
      const innerMat = new THREE.MeshStandardMaterial({
        color: '#4ff0ff',
        emissive: '#38e8ff',
        emissiveIntensity: 1.6,
        roughness: 0.25,
        metalness: 0.25,
      });
      const outer = new THREE.Mesh(outerGeo, outerMat);
      const inner = new THREE.Mesh(innerGeo, innerMat);
      rg.add(outer, inner);

      // 4 inner chevron ticks
      for (let t = 0; t < 4; t++) {
        const ang = (t / 4) * Math.PI * 2;
        const tick = new THREE.Mesh(tickGeo, innerMat);
        tick.position.set(Math.cos(ang) * 18.6, Math.sin(ang) * 18.6, 0);
        tick.rotation.z = ang + Math.PI / 2;
        rg.add(tick);
      }

      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(3.0, 12, 12),
        new THREE.MeshBasicMaterial({ color: '#fff3b0' })
      );
      beacon.position.set(0, 30, 0);
      rg.add(beacon);

      const floatingChevron = new THREE.Mesh(
        chevronGeo,
        new THREE.MeshStandardMaterial({
          color: '#4ff0ff',
          emissive: '#4ff0ff',
          emissiveIntensity: 1.6,
          roughness: 0.2,
        })
      );
      floatingChevron.scale.set(1, 1.45, 1);
      floatingChevron.position.set(0, 42, 0);
      rg.add(floatingChevron);

      const guideBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.9, 3.2, 165, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color: '#ffd23f',
          transparent: true,
          opacity: 0.28,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      guideBeam.position.set(0, 112, 0);
      rg.add(guideBeam);

      missionGroup.add(rg);
      ringItems.push({ group: rg, outerMat, innerMat, beacon, floatingChevron, guideBeam });
    }

    const flareGeo = new THREE.CylinderGeometry(18, 22, 1.5, 24, 1, true);
    const smokeGeo = new THREE.SphereGeometry(4.5, 8, 8);
    for (let i = 0; i < dropZones.length; i++) {
      const dz = dropZones[i];
      const dzGroup = new THREE.Group();
      const baseY = typeof dz.y === 'number' ? dz.y : getTerrainHeight(dz.x, dz.z);
      dzGroup.position.set(dz.x, baseY + 0.6, dz.z);

      const ring = new THREE.Mesh(
        flareGeo,
        new THREE.MeshBasicMaterial({ color: '#24f08a', side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
      );
      dzGroup.add(ring);

      const targetDisc = new THREE.Mesh(
        new THREE.RingGeometry(8, 16, 24),
        new THREE.MeshBasicMaterial({ color: '#7dffbe', side: THREE.DoubleSide })
      );
      targetDisc.rotation.x = -Math.PI / 2;
      targetDisc.position.y = 0.2;
      dzGroup.add(targetDisc);

      const puffs = [];
      for (let p = 0; p < 5; p++) {
        const pMat = new THREE.MeshBasicMaterial({
          color: '#7efcb8',
          transparent: true,
          opacity: 0.48,
          depthWrite: false,
        });
        const puff = new THREE.Mesh(smokeGeo, pMat);
        puff.position.set(0, 5 + p * 11, 0);
        dzGroup.add(puff);
        puffs.push({ mesh: puff, mat: pMat, offset: p / 5 });
      }

      missionGroup.add(dzGroup);
      dropZoneItems.push({ group: dzGroup, puffs });
    }
  }

  function updateWorld(timeSec, flightState, activeRingIndex = 0) {
    // Animate water texture scroll
    if (textures?.water) {
      textures.water.offset.x = (timeSec * 0.015) % 1;
      textures.water.offset.y = (timeSec * 0.009) % 1;
    }

    // Rotate control tower beacons & flutter windsocks
    for (let i = 0; i < allBeacons.length; i++) {
      allBeacons[i].rotation.y = timeSec * 1.9 + i;
    }
    for (let i = 0; i < allWindsocks.length; i++) {
      allWindsocks[i].rotation.y = 0.35 + Math.sin(timeSec * 3.1 + i) * 0.14;
      allWindsocks[i].rotation.z = Math.sin(timeSec * 5.2 + i) * 0.06;
    }

    // Drift clouds gently eastward
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      let nx = c.baseX + timeSec * c.speed;
      if (nx > 3200) nx = ((nx + 3200) % 6400) - 3200;
      c.group.position.x = nx;
    }

    // Rise & pulse thermal column rings
    for (let i = 0; i < thermalMeshes.length; i++) {
      const rings = thermalMeshes[i];
      for (let r = 0; r < rings.length; r++) {
        const item = rings[r];
        const cycle = (item.phase + timeSec * 0.11) % 1;
        item.mesh.position.y = item.baseY + cycle * (item.topY - item.baseY);
        const s = 0.85 + Math.sin(cycle * Math.PI) * 0.45;
        item.mesh.scale.set(s, 1, s);
        item.mesh.material.opacity = Math.sin(cycle * Math.PI) * 0.48;
      }
    }

    // Update PAPI 3-degree glide-slope indicators when aircraft state is available
    if (flightState && typeof flightState.x === 'number' && typeof flightState.z === 'number') {
      for (let i = 0; i < allPapiSystems.length; i++) {
        const sys = allPapiSystems[i];
        const rwy = sys.rwy;
        const dist = Math.hypot(flightState.x - rwy.x, flightState.z - rwy.z);
        if (dist < 1800) {
          const altAboveRwy = (flightState.y ?? rwy.y) - rwy.y;
          const glideDeg = THREE.MathUtils.radToDeg(Math.atan2(Math.max(0, altAboveRwy), Math.max(40, dist)));
          // 4 boxes: thresholds at 2.5, 2.8, 3.2, 3.5 degrees
          const thresholds = [2.5, 2.8, 3.2, 3.5];
          for (let b = 0; b < sys.boxes.length; b++) {
            const isAbove = glideDeg >= thresholds[b];
            sys.boxes[b].mesh.material.color.set(isAbove ? '#ffffff' : '#ff3b30');
          }
        }
      }
    }

    // Highlight active target ring vs upcoming/passed rings
    for (let i = 0; i < ringItems.length; i++) {
      const item = ringItems[i];
      const isActive = i === activeRingIndex;
      const isPassed = i < activeRingIndex;
      item.group.visible = !isPassed;
      if (!isPassed) {
        const pulse = isActive ? 1 + Math.sin(timeSec * 4.5) * 0.06 : 0.92;
        item.group.scale.setScalar(pulse);
        item.outerMat.color.set(isActive ? '#ffd23f' : '#9c8347');
        item.outerMat.emissive.set(isActive ? '#ffb703' : '#6b5320');
        item.outerMat.emissiveIntensity = isActive ? 1.6 : 0.35;
        item.innerMat.color.set(isActive ? '#4ef5ff' : '#3a7c87');
        item.innerMat.emissive.set(isActive ? '#38e8ff' : '#245861');
        item.innerMat.emissiveIntensity = isActive ? 1.6 : 0.35;
        item.beacon.visible = isActive;
        item.floatingChevron.visible = isActive;
        item.floatingChevron.position.y = 42 + Math.sin(timeSec * 3.4) * 2.8;
        item.floatingChevron.rotation.y = timeSec * 2.2;
        item.guideBeam.visible = isActive;
      }
    }

    // Animate emerald flare smoke plumes
    for (let i = 0; i < dropZoneItems.length; i++) {
      const dz = dropZoneItems[i];
      for (let p = 0; p < dz.puffs.length; p++) {
        const pf = dz.puffs[p];
        const t = (pf.offset + timeSec * 0.25) % 1;
        pf.mesh.position.y = 3 + t * 58;
        pf.mesh.position.x = Math.sin(timeSec * 1.4 + t * 4) * 3.5;
        const sc = 0.7 + t * 1.9;
        pf.mesh.scale.setScalar(sc);
        pf.mat.opacity = (1 - t) * 0.55;
      }
    }
  }

  return {
    scene,
    setMissionProps,
    updateWorld,
  };
}
