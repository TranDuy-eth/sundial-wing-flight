import * as THREE from '../vendor/three.module.min.js';

const SUN_DIR = new THREE.Vector3(0.55, 0.24, -0.80).normalize();
const FOG_COLOR = '#d9b592';
const FOG_DENSITY = 0.000055;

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
    y: 158,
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

function hash2D(ix, iz) { const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123; return n - Math.floor(n); }
function valueNoise2D(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2D(ix, iz), b = hash2D(ix + 1, iz), c = hash2D(ix, iz + 1), d = hash2D(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
function fbm(x, z, octaves = 5) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) { sum += amp * (valueNoise2D(x * freq, z * freq) * 2 - 1); norm += amp; amp *= 0.5; freq *= 2.03; }
  return sum / norm;
}
function ridgedFbm(x, z, octaves = 4) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) { const n = 1 - Math.abs(valueNoise2D(x * freq, z * freq) * 2 - 1); sum += amp * n * n; norm += amp; amp *= 0.5; freq *= 2.07; }
  return sum / norm;
}
function smoothstep(e0, e1, x) { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }
function cosineBlend(t) { return 0.5 * (1 + Math.cos(Math.PI * Math.max(0, Math.min(1, t)))); }

export function getTerrainHeight(x, z) {
  const macro = fbm(x * 0.00038 + 4.1, z * 0.00038 - 2.3, 4);
  const detail = fbm(x * 0.0018 - 1.7, z * 0.0018 + 3.4, 4);
  const ridges = ridgedFbm(x * 0.00072 + 9.2, z * 0.00072 + 1.1, 4);
  const eastMassif = smoothstep(200, 2100, x) * 260;
  const northPeaks = smoothstep(-400, -2600, z) * 140;
  const westRange = smoothstep(-700, -2600, x) * smoothstep(-100, -1800, z) * 210;
  let h = 42 + macro * 105 + detail * 24 + Math.pow(ridges, 1.75) * 240 + (eastMassif + northPeaks + westRange) * (0.45 + 0.55 * ridges);

  const fjordCenterX = -420 + Math.sin(z * 0.0016) * 320 + Math.cos(z * 0.0007) * 180;
  h -= (1 - smoothstep(140, 620, Math.abs(x - fjordCenterX))) * 145;
  h -= (1 - smoothstep(320, 1150, Math.hypot(x + 120, z + 2100))) * 130;
  h -= smoothstep(950, 2200, z) * 110;

  if (x > 250 && x < 1200 && z < 350 && z > -950) {
    const distAxis = Math.abs(x - (725 + Math.sin(z * 0.0075) * 65));
    const zInGorge = smoothstep(320, 80, z) * smoothstep(-920, -680, z);
    const wallProfile = 1 - smoothstep(46, 210, distAxis);
    const rimBoost = (1 - smoothstep(150, 340, distAxis)) * smoothstep(70, 180, distAxis) * 95 * zInGorge;
    h = h + rimBoost - wallProfile * zInGorge * Math.max(0, h - 16);
  }

  for (let i = 0; i < RUNWAYS.length; i++) {
    const rwy = RUNWAYS[i], sinH = Math.sin(rwy.headingRad), cosH = Math.cos(rwy.headingRad);
    const dx = x - rwy.x, dz = z - rwy.z;
    const along = Math.abs(dx * sinH - dz * cosH), across = Math.abs(dx * cosH + dz * sinH);
    const flatHalfLen = rwy.length * 0.5 + 90, flatHalfWid = rwy.width * 0.5 + 22, blendMargin = 135;
    const distOutside = Math.hypot(Math.max(0, along - flatHalfLen), Math.max(0, across - flatHalfWid));
    if (distOutside < blendMargin) {
      const weight = cosineBlend(distOutside / blendMargin);
      h = h * (1 - weight) + rwy.y * weight;
    }
    const corridorLen = 1650;
    if (along >= flatHalfLen && along < flatHalfLen + corridorLen) {
      const tAlong = (along - flatHalfLen) / corridorLen;
      const halfWid = 55 + (380 - 55) * tAlong;
      if (across < halfWid) {
        const wAcross = across <= 55 ? 1 : cosineBlend((across - 55) / (halfWid - 55));
        const wAlong = tAlong <= 0.72 ? 1 : cosineBlend((tAlong - 0.72) / 0.28);
        const w = wAcross * wAlong * Math.min(1, (along - flatHalfLen) / 55);
        const ceiling = rwy.y - 10 - (along - flatHalfLen) * 0.055;
        if (h > ceiling) h = h * (1 - w) + ceiling * w;
      }
    }
  }
  return Math.max(-48, Math.min(540, h));
}

function createTerrainMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: SUN_DIR },
      uFogColor: { value: new THREE.Color(FOG_COLOR) },
      uFogDensity: { value: FOG_DENSITY },
    },
    vertexShader: `varying vec3 vWorldPos,vWorldNormal;varying float vViewDist;void main(){vec4 wp=modelMatrix*vec4(position,1.0);vWorldPos=wp.xyz;vWorldNormal=normalize(mat3(modelMatrix)*normal);vViewDist=length(cameraPosition-wp.xyz);gl_Position=projectionMatrix*viewMatrix*wp;}`,
    fragmentShader: `uniform vec3 uSunDir,uFogColor;uniform float uFogDensity;varying vec3 vWorldPos,vWorldNormal;varying float vViewDist;
float hash3(vec3 p){p=fract(p*0.3183099+0.1)*17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm3(vec3 p){float v=0.0,a=0.5;for(int i=0;i<3;i++){v+=a*noise3(p);p*=2.07;a*=0.5;}return v;}
float triplanarStrata(vec3 p,vec3 n){vec3 w=abs(n);w/=w.x+w.y+w.z+0.0001;return fbm3(vec3(p.z*0.028,p.y*0.095,p.x*0.01))*w.x+fbm3(vec3(p.x*0.022,p.z*0.022,1.3))*w.y+fbm3(vec3(p.x*0.028,p.y*0.095,p.z*0.01))*w.z;}
void main(){
vec3 N=normalize(vWorldNormal);float y=vWorldPos.y,slope=1.0-max(0.0,N.y);
float macro=fbm3(vWorldPos*0.0035),micro=fbm3(vWorldPos*0.035),strata=triplanarStrata(vWorldPos,N);
vec3 wetSand=vec3(0.22,0.19,0.15),drySand=vec3(0.79,0.70,0.52);
vec3 grass=mix(vec3(0.22,0.38,0.16),vec3(0.42,0.56,0.26),clamp(macro*0.65+micro*0.55,0.0,1.0));
vec3 spruce=mix(vec3(0.11,0.22,0.11),vec3(0.26,0.40,0.20),clamp(micro*1.35-0.15,0.0,1.0));
float strataBand=clamp(strata*1.65-0.30+sin(vWorldPos.y*0.26+strata*5.0)*0.12,0.0,1.0);
vec3 granite=mix(vec3(0.23,0.22,0.21),vec3(0.57,0.54,0.49),strataBand);
vec3 snow=vec3(0.95,0.97,1.0);
vec3 albedo=mix(wetSand,drySand,smoothstep(1.6,3.2,y));
albedo=mix(albedo,grass,smoothstep(6.0,12.5,y));
albedo=mix(albedo,spruce,smoothstep(42.0,130.0,y)*(0.55+0.45*macro));
albedo=mix(albedo,granite,smoothstep(0.22,0.35,slope));
float snowMask=smoothstep(235.0,325.0,y+(macro-0.5)*18.0)*(1.0-smoothstep(0.31,0.43,slope));
albedo=mix(albedo,snow,snowMask);
float ndotl=max(dot(N,uSunDir),0.0);
vec3 skyAmb=mix(vec3(0.24,0.22,0.20),vec3(0.38,0.54,0.74),N.y*0.5+0.5);
skyAmb=mix(skyAmb,vec3(0.46,0.62,0.86),snowMask*0.45);
vec3 lit=albedo*(vec3(1.18,1.02,0.82)*ndotl+skyAmb*0.88)*(0.88+0.24*micro);
float f=uFogDensity*vViewDist*0.55;
lit=mix(lit,uFogColor,clamp(1.0-exp(-f*f),0.0,1.0));
gl_FragColor=vec4(lit,1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
}

function buildTerrainMesh() {
  const group = new THREE.Group(), terrainMat = createTerrainMaterial();
  const geom = new THREE.PlaneGeometry(7200, 7200, 240, 240);
  geom.rotateX(-Math.PI / 2);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, getTerrainHeight(pos.getX(i), pos.getZ(i)));
  geom.computeVertexNormals();
  const mainMesh = new THREE.Mesh(geom, terrainMat);
  mainMesh.receiveShadow = true; mainMesh.castShadow = true;
  group.add(mainMesh);

  const skirtGeom = new THREE.PlaneGeometry(24000, 24000, 128, 128);
  skirtGeom.rotateX(-Math.PI / 2);
  const sPos = skirtGeom.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const x = sPos.getX(i), z = sPos.getZ(i), maxAbs = Math.max(Math.abs(x), Math.abs(z));
    if (maxAbs < 3520) sPos.setY(i, -26);
    else {
      const edgeT = smoothstep(3520, 4400, maxAbs), ridge = ridgedFbm(x * 0.00035 + 3.7, z * 0.00035 - 1.9, 3);
      const ne = smoothstep(-2000, 5000, x) * smoothstep(2000, -5000, z), nw = smoothstep(-1500, -6500, x) * smoothstep(1000, -5500, z);
      sPos.setY(i, -26 * (1 - edgeT) + (-22 + (ne * 290 + nw * 240 + 70) * Math.pow(ridge, 1.4)) * edgeT);
    }
  }
  skirtGeom.computeVertexNormals();
  group.add(new THREE.Mesh(skirtGeom, terrainMat));
  return group;
}

function buildInstancedConifers() {
  const maxTrees = 950;
  const trunkGeo = new THREE.CylinderGeometry(0.45, 0.72, 4.2, 6); trunkGeo.translate(0, 2.1, 0);
  const foliageGeo = new THREE.ConeGeometry(3.4, 11.5, 7); foliageGeo.translate(0, 8.6, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: '#4d3726', roughness: 0.92 }), maxTrees);
  const crowns = new THREE.InstancedMesh(foliageGeo, new THREE.MeshStandardMaterial({ color: '#3b8747', emissive: '#0e2413', emissiveIntensity: 0.45, roughness: 0.82 }), maxTrees);
  trunks.castShadow = true; crowns.castShadow = true; crowns.receiveShadow = true;
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  let placed = 0;
  for (let i = 0; i < 6500 && placed < maxTrees; i++) {
    const x = (hash2D(i * 1.37, 19.3) - 0.5) * 5400, z = (hash2D(i * 2.91, 73.1) - 0.5) * 5400;
    if (RUNWAYS.some((rw) => Math.hypot(x - rw.x, z - rw.z) < 420)) continue;
    const y = getTerrainHeight(x, z);
    if (y < 14 || y > 130) continue;
    if (Math.hypot(getTerrainHeight(x + 4, z) - y, getTerrainHeight(x, z + 4) - y) / 4 > 0.22) continue;
    const s = 0.8 + hash2D(i, 5.7) * 0.85;
    dummy.position.set(x, y - 0.4, z);
    dummy.rotation.set(0, hash2D(i, 11.1) * Math.PI * 2, 0);
    dummy.scale.set(s, s * (0.9 + hash2D(i, 3.1) * 0.35), s);
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);
    crowns.setMatrixAt(placed, dummy.matrix);
    col.setHSL(0.34 + (hash2D(i, 9.2) - 0.5) * 0.05, 0.48, 0.34 + hash2D(i, 4.4) * 0.14);
    crowns.setColorAt(placed, col);
    placed++;
  }
  trunks.count = placed; crowns.count = placed;
  trunks.instanceMatrix.needsUpdate = true; crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  const group = new THREE.Group(); group.add(trunks, crowns);
  return group;
}

function buildLighthouse() {
  let bestX = -360, bestZ = -260, bestY = getTerrainHeight(bestX, bestZ);
  if (bestY < 6 || bestY > 48) {
    for (let r = 40; r <= 520; r += 40) {
      for (let a = 0; a < 16; a++) {
        const tx = -220 + Math.cos((a / 16) * Math.PI * 2) * r, tz = 180 + Math.sin((a / 16) * Math.PI * 2) * r, ty = getTerrainHeight(tx, tz);
        if (ty >= 8 && ty <= 36) { bestX = tx; bestZ = tz; bestY = ty; r = 999; break; }
      }
    }
  }
  const g = new THREE.Group(); g.position.set(bestX, bestY - 1.5, bestZ);
  const stoneBase = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 8.2, 6, 12), new THREE.MeshStandardMaterial({ color: '#5c6066', roughness: 0.9 }));
  stoneBase.position.y = 3; g.add(stoneBase);
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f3f1ea', roughness: 0.65 }), redMat = new THREE.MeshStandardMaterial({ color: '#c9382b', roughness: 0.65 });
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(4.6 - i * 0.45, 5.05 - i * 0.45, 6.5, 14), i % 2 === 0 ? whiteMat : redMat);
    seg.position.y = 9.25 + i * 6.5; seg.castShadow = true; g.add(seg);
  }
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.0, 3.6, 12), new THREE.MeshBasicMaterial({ color: '#fff3b8' }));
  lantern.position.y = 33.8;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(3.6, 2.8, 12), redMat);
  cap.position.y = 37.0;
  g.add(lantern, cap);
  return g;
}

function makeRwyNumTex(txt) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'); x.fillStyle = '#f3f5f8'; x.font = 'bold 78px sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 64, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function buildRunwayComplex(rwy) {
  const group = new THREE.Group();
  group.position.set(rwy.x, rwy.y, rwy.z);
  group.rotation.y = -rwy.headingRad;
  const beacons = [], windsocks = [], papiBoxes = [];
  const M = THREE.Mesh, SM = THREE.MeshStandardMaterial, BM = THREE.MeshBasicMaterial, BG = THREE.BoxGeometry, CG = THREE.CylinderGeometry, PG = THREE.PlaneGeometry;

  const pad = new M(new BG(rwy.width + 18, 8, rwy.length + 120), new SM({ color: '#4c5258', roughness: 0.92 }));
  pad.position.set(0, -4.05, 0);
  pad.receiveShadow = true;
  group.add(pad);

  const deck = new M(new BG(rwy.width, 0.35, rwy.length), new SM({ color: '#24282e', roughness: 0.85 }));
  deck.position.set(0, 0.05, 0);
  deck.receiveShadow = true;
  group.add(deck);

  const whiteMat = new BM({ color: '#f3f5f8' });
  const stripeGeo = new PG(1.5, 18);
  for (let z = -rwy.length * 0.42; z <= rwy.length * 0.42; z += 34) {
    const dash = new M(stripeGeo, whiteMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(0, 0.24, z);
    group.add(dash);
  }
  const keyGeo = new PG(1.9, 16);
  for (const endSign of [-1, 1]) {
    const zPos = endSign * (rwy.length * 0.5 - 16);
    for (let x = -rwy.width * 0.38; x <= rwy.width * 0.38; x += 4.2) {
      const key = new M(keyGeo, whiteMat);
      key.rotation.x = -Math.PI / 2;
      key.position.set(x, 0.24, zPos);
      group.add(key);
    }
  }
  const edgeGeo = new THREE.SphereGeometry(0.45, 8, 8);
  const edgeMat = new BM({ color: '#ffe599' }), greenMat = new BM({ color: '#45ff88' }), redMat = new BM({ color: '#ff4b4b' });
  for (let z = -rwy.length * 0.48; z <= rwy.length * 0.48; z += 36) {
    for (const side of [-1, 1]) {
      const l = new M(edgeGeo, edgeMat);
      l.position.set(side * (rwy.width * 0.5 + 1.2), 0.45, z);
      group.add(l);
    }
  }
  for (let x = -rwy.width * 0.44; x <= rwy.width * 0.44; x += 6) {
    const aL = new M(edgeGeo, greenMat), fL = new M(edgeGeo, redMat);
    aL.position.set(x, 0.45, rwy.length * 0.5 + 1.2);
    fL.position.set(x, 0.45, -rwy.length * 0.5 - 1.2);
    group.add(aL, fL);
  }
  const rNum = (rwy.code || '09').replace(/\D/g, '').padStart(2, '0'), oppNum = String(((parseInt(rNum, 10) + 17) % 36) + 1).padStart(2, '0');
  const nGeo = new PG(14, 14), nA = new M(nGeo, new BM({ map: makeRwyNumTex(rNum), transparent: true, depthWrite: false })), nB = new M(nGeo, new BM({ map: makeRwyNumTex(oppNum), transparent: true, depthWrite: false }));
  nA.rotation.x = -Math.PI / 2; nA.position.set(0, 0.25, rwy.length * 0.5 - 38);
  nB.rotation.set(-Math.PI / 2, 0, Math.PI); nB.position.set(0, 0.25, -(rwy.length * 0.5 - 38));
  group.add(nA, nB);
  const alsSteel = new SM({ color: '#2b3036', roughness: 0.75 }), alsWhite = new BM({ color: '#fff3c2' }), alsPileGeo = new BG(0.85, 28, 0.85), alsBarGeo = new BG(10, 0.45, 0.55), alsWideGeo = new BG(18, 0.45, 0.55), alsLampGeo = new THREE.SphereGeometry(0.65, 8, 8);
  for (let k = 0; k < 7; k++) {
    const az = rwy.length * 0.5 + 36 + k * 42, pile = new M(alsPileGeo, alsSteel), bar = new M(k === 4 ? alsWideGeo : alsBarGeo, alsSteel);
    pile.position.set(0, -13.5, az); bar.position.set(0, 0.5, az); group.add(pile, bar);
    for (const bx of (k === 4 ? [-7.5, -4, 0, 4, 7.5] : [-3.5, 0, 3.5])) {
      const lamp = new M(alsLampGeo, (k < 2 && bx !== 0) ? redMat : alsWhite); lamp.position.set(bx, 1.0, az); group.add(lamp);
    }
  }
  const papiMat = new SM({ color: '#1b1f24', roughness: 0.7 });
  for (let i = 0; i < 4; i++) {
    const box = new M(new BG(1.6, 1.0, 1.2), papiMat);
    box.position.set(-rwy.width * 0.5 - 7 - i * 2.5, 0.65, rwy.length * 0.34);
    const lamp = new M(new PG(1.1, 0.65), new BM({ color: i < 2 ? '#ff3b30' : '#ffffff' }));
    lamp.position.set(0, 0, 0.62);
    box.add(lamp);
    group.add(box);
    papiBoxes.push({ mesh: lamp, index: i });
  }
  const tower = new THREE.Group();
  tower.position.set(rwy.width * 0.5 + 26, 0, -25);
  const shaft = new M(new CG(3.2, 4.4, 22, 10), new SM({ color: '#d8d5cc', roughness: 0.75 }));
  shaft.position.y = 11; shaft.castShadow = true;
  const cab = new M(new CG(5.6, 4.2, 4.5, 10), new SM({ color: '#294866', roughness: 0.2, metalness: 0.6 }));
  cab.position.y = 23.5;
  const roof = new M(new THREE.ConeGeometry(6.0, 2.2, 10), new SM({ color: '#c44b2c', roughness: 0.6 }));
  roof.position.y = 26.8;
  const beaconHead = new THREE.Group();
  beaconHead.position.y = 28.6;
  beaconHead.add(new M(new THREE.SphereGeometry(0.9, 10, 10), new BM({ color: '#7dffb3' })));
  const beamGeo = new THREE.ConeGeometry(2.8, 16, 12, 1, true);
  beamGeo.rotateX(Math.PI / 2);
  const beam = new M(beamGeo, new BM({ color: '#9cffc4', transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.z = 8;
  beaconHead.add(beam);
  tower.add(shaft, cab, roof, beaconHead);
  beacons.push(beaconHead);
  group.add(tower);

  const hMat = new SM({ color: '#7b8792', roughness: 0.65, metalness: 0.25 }), hRoof = new SM({ color: '#b8472e', roughness: 0.7 });
  for (let h = 0; h < 2; h++) {
    const hg = new THREE.Group();
    hg.position.set(rwy.width * 0.5 + 32, 0, 55 + h * 46);
    const body = new M(new BG(24, 10, 30), hMat);
    body.position.y = 5; body.castShadow = true;
    const arch = new M(new CG(12, 12, 30, 12, 1, false, 0, Math.PI), hRoof);
    arch.rotation.set(0, Math.PI / 2, Math.PI / 2);
    arch.position.y = 10;
    hg.add(body, arch);
    group.add(hg);
  }
  const poleG = new THREE.Group();
  poleG.position.set(-rwy.width * 0.5 - 12, 0, rwy.length * 0.2);
  const pole = new M(new CG(0.18, 0.24, 8.5, 8), new SM({ color: '#e0e4e8', metalness: 0.4 }));
  pole.position.y = 4.25;
  const sockPivot = new THREE.Group();
  sockPivot.position.y = 8.2;
  const sock = new M(new THREE.ConeGeometry(0.65, 3.6, 10, 1, true), new SM({ color: '#ff6619', side: THREE.DoubleSide, roughness: 0.8 }));
  sock.rotation.z = -Math.PI / 2; sock.position.x = 1.8;
  sockPivot.add(sock);
  poleG.add(pole, sockPivot);
  windsocks.push(sockPivot);
  group.add(poleG);
  return { group, beacons, windsocks, papiBoxes };
}

function buildCanyonBridges() {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#8a7f70', roughness: 0.9 });
  const roadMat = new THREE.MeshStandardMaterial({ color: '#534f49', roughness: 0.92 });
  for (const cfg of [{ x: 725, y: 82, z: -120, span: 155, rotY: 0.08 }, { x: 710, y: 92, z: -470, span: 165, rotY: -0.1 }]) {
    const b = new THREE.Group();
    b.position.set(cfg.x, cfg.y, cfg.z);
    b.rotation.y = cfg.rotY;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(cfg.span, 5, 16), roadMat);
    deck.position.y = 14; deck.castShadow = true; deck.receiveShadow = true;
    b.add(deck);
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(cfg.span, 2.2, 1.2), stoneMat);
      wall.position.set(0, 17.5, side * 7.4);
      const pier = new THREE.Mesh(new THREE.BoxGeometry(16, 86, 18), stoneMat);
      pier.position.set(side * (cfg.span * 0.43), -29, 0);
      pier.castShadow = true;
      b.add(wall, pier);
    }
    const arch = new THREE.Mesh(new THREE.TorusGeometry(cfg.span * 0.36, 4.5, 8, 20, Math.PI), stoneMat);
    arch.position.y = -42;
    b.add(arch);
    group.add(b);
  }
  return group;
}

function createSkyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uSunDir: { value: SUN_DIR } },
    vertexShader: `varying vec3 vDir;void main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader: `uniform vec3 uSunDir;varying vec3 vDir;
void main(){
vec3 d=normalize(vDir);float y=clamp(d.y,-0.25,1.0);
vec3 zenith=vec3(0.043,0.149,0.329),midSky=vec3(0.149,0.408,0.678),horizon=vec3(0.941,0.592,0.282),nadir=vec3(0.48,0.42,0.36);
vec3 col=mix(horizon,midSky,smoothstep(0.0,0.26,y));col=mix(col,zenith,smoothstep(0.22,0.86,y));
if(y<0.0)col=mix(horizon,nadir,smoothstep(0.0,-0.25,y));
float mu=max(dot(d,uSunDir),0.0),sunDisc=smoothstep(0.99945,0.99982,mu),limb=mix(0.75,1.0,smoothstep(0.9995,0.99988,mu));
col+=vec3(1.0,0.824,0.522)*(pow(mu,6.0)*0.44)+vec3(1.0,0.88,0.68)*(pow(mu,48.0)*0.68);
col=mix(col,vec3(1.0,0.97,0.90)*2.4*limb,sunDisc);
gl_FragColor=vec4(col,1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
}

function buildSkyEnvScene() {
  const e = new THREE.Scene();
  e.add(new THREE.Mesh(new THREE.SphereGeometry(2000, 24, 16), createSkyMaterial()));
  e.add(new THREE.Mesh(new THREE.SphereGeometry(1900, 16, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), new THREE.MeshBasicMaterial({ color: '#6b6558', side: THREE.BackSide })));
  return e;
}

function buildCumulusClouds() {
  const group = new THREE.Group();
  const clouds = [];

  const cloudMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: SUN_DIR },
      uFogColor: { value: new THREE.Color(FOG_COLOR) },
      uFogDensity: { value: FOG_DENSITY },
    },
    vertexShader: `attribute float aSeed;varying vec2 vUv;varying float vSeed,vViewDist;varying vec3 vWorldPos;
void main(){
vUv=uv;vSeed=aSeed;
vec3 center=(modelMatrix*vec4(0.0,0.0,0.0,1.0)).xyz,toCam=normalize(cameraPosition-center);
vec3 right=normalize(cross(vec3(0.0,1.0,0.0),toCam)),up=cross(toCam,right);
float sx=length(vec3(modelMatrix[0][0],modelMatrix[0][1],modelMatrix[0][2])),sy=length(vec3(modelMatrix[1][0],modelMatrix[1][1],modelMatrix[1][2]));
vec3 wp=center+right*(position.x*sx)+up*(position.y*sy);
vWorldPos=wp;vViewDist=length(cameraPosition-wp);
gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.0);
}`,
    fragmentShader: `uniform float uTime,uFogDensity;uniform vec3 uSunDir,uFogColor;varying vec2 vUv;varying float vSeed,vViewDist;varying vec3 vWorldPos;
float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y);}
float fbm2(vec2 p){float v=0.0,a=0.5;for(int i=0;i<4;i++){v+=a*vnoise(p);p*=2.04;a*=0.5;}return v;}
void main(){
vec2 p=vUv*2.0-1.0,q=vec2(p.x*0.92,(p.y+0.14)*1.15);
float n=fbm2(vUv*3.8+vec2(vSeed*7.3,uTime*0.015+vSeed*3.1));
float density=smoothstep(0.98,0.18,length(q)+(n-0.45)*0.65)*smoothstep(-0.78,-0.32,p.y);
if(density<0.02)discard;
vec3 col=mix(vec3(0.494,0.608,0.741),vec3(1.0,0.98,0.94),smoothstep(-0.5,0.65,p.y+(n-0.5)*0.25));
float sunAlign=pow(max(dot(normalize(vWorldPos-cameraPosition),uSunDir),0.0),4.0);
col=mix(col,vec3(1.0,0.816,0.510),clamp(sunAlign*((1.0-density)*0.75+0.25)*0.88,0.0,0.88));
float f=uFogDensity*vViewDist*0.38;
col=mix(col,uFogColor,clamp(1.0-exp(-f*f),0.0,0.75));
gl_FragColor=vec4(col,clamp(density*0.95,0.0,0.96));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });

  // 52 multi-billboard volumetric cumulus banks (12 hero fjord/gorge banks + 40 outer banks)
  const heroClouds = [
    [-160, 310, -820], [40, 360, -540], [260, 330, -240], [480, 410, -680], [660, 380, -40], [790, 450, -390],
    [430, 410, -980], [640, 460, -760], [880, 430, -520], [1040, 510, -890], [1180, 480, -310], [1260, 535, -60],
  ];
  for (let i = 0; i < 52; i++) {
    const bank = new THREE.Group();
    let x, y, z;
    if (i < heroClouds.length) {
      [x, y, z] = heroClouds[i];
    } else {
      const angle = (i / 52) * Math.PI * 2 * 3.1, radius = 480 + ((i * 223) % 3400);
      x = Math.cos(angle) * radius; z = Math.sin(angle) * radius - 550; y = 360 + ((i * 89) % 360);
    }
    bank.position.set(x, y, z);

    for (let l = 0; l < 3; l++) {
      const geo = new THREE.PlaneGeometry(1, 1);
      geo.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(4).fill((i * 0.37 + l * 0.19) % 10), 1));
      const quad = new THREE.Mesh(geo, cloudMat);
      const w = 190 + ((i * 29 + l * 43) % 140);
      quad.scale.set(w, w * (0.48 + (l % 2) * 0.12), 1);
      quad.position.set((l - 1) * w * 0.34, (l % 2) * 18, (l - 1) * 14);
      bank.add(quad);
    }

    group.add(bank);
    clouds.push({ group: bank, baseX: x, speed: 3.2 + (i % 5) * 0.9 });
  }
  const cirrusMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uFogColor: { value: new THREE.Color(FOG_COLOR) } },
    vertexShader: `varying vec2 vUv;varying float vDist;void main(){vUv=uv;vec4 wp=modelMatrix*vec4(position,1.0);vDist=length(cameraPosition-wp.xyz);gl_Position=projectionMatrix*viewMatrix*wp;}`,
    fragmentShader: `uniform float uTime;uniform vec3 uFogColor;varying vec2 vUv;varying float vDist;
float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y);}
void main(){
vec2 uv=vUv*vec2(7.0,18.0)+vec2(uTime*0.004,uTime*0.002);
float n=vnoise(uv)*0.55+vnoise(uv*2.2)*0.3+vnoise(uv*4.6)*0.15;
gl_FragColor=vec4(mix(vec3(1.0,0.96,0.90),uFogColor,0.25),smoothstep(0.56,0.84,n)*smoothstep(11000.0,3500.0,vDist)*0.28);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
  const cirrus = new THREE.Mesh(new THREE.PlaneGeometry(20000, 20000), cirrusMat);
  cirrus.rotation.x = Math.PI / 2;
  cirrus.position.y = 1350;
  group.add(cirrus);

  return { group, clouds, cloudMat, cirrusMat };
}

function buildSpectralOcean() {
  const geom = new THREE.PlaneGeometry(24000, 24000, 180, 180);
  geom.rotateX(-Math.PI / 2);

  const pos = geom.attributes.position;
  const terrainYAttr = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    terrainYAttr[i] = (Math.abs(x) < 3650 && Math.abs(z) < 3650) ? getTerrainHeight(x, z) : -28;
  }
  geom.setAttribute('aTerrainY', new THREE.BufferAttribute(terrainYAttr, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: SUN_DIR },
      uFogColor: { value: new THREE.Color(FOG_COLOR) },
      uFogDensity: { value: FOG_DENSITY },
    },
    vertexShader: `attribute float aTerrainY;uniform float uTime;varying vec3 vWorldPos;varying float vTerrainY,vViewDist;
void main(){
vec3 p=position;
p.y+=sin(p.x*0.018+uTime*0.9)*cos(p.z*0.014+uTime*0.7)*0.42+sin(p.x*0.036-p.z*0.029+uTime*1.3)*0.22;
vec4 wp=modelMatrix*vec4(p,1.0);
vWorldPos=wp.xyz;vTerrainY=aTerrainY;vViewDist=length(cameraPosition-wp.xyz);
gl_Position=projectionMatrix*viewMatrix*wp;
}`,
    fragmentShader: `uniform float uTime,uFogDensity;uniform vec3 uSunDir,uFogColor;varying vec3 vWorldPos;varying float vTerrainY,vViewDist;
vec3 waveNormal(vec2 p,float t){
float dx=cos(p.x*0.055+p.y*0.021+t*1.2)*0.048+cos(p.x*0.13-p.y*0.09+t*1.8)*0.032+sin(p.x*0.31+p.y*0.24+t*2.5)*0.022+cos(p.x*0.68-p.y*0.55-t*3.1)*0.014+sin(p.x*1.45+p.y*1.15+t*3.8)*0.009;
float dz=sin(p.y*0.052-p.x*0.018+t*1.0)*0.045+cos(p.y*0.14+p.x*0.07-t*1.6)*0.032+cos(p.y*0.33-p.x*0.22+t*2.3)*0.022+sin(p.y*0.71+p.x*0.49+t*2.9)*0.014+cos(p.y*1.50-p.x*1.10-t*3.5)*0.009;
float a=1.0/(1.0+vViewDist*0.00045);
return normalize(vec3(-dx*a,1.0,-dz*a));
}
void main(){
vec3 N=waveNormal(vWorldPos.xz,uTime),V=normalize(cameraPosition-vWorldPos);
float fresnel=0.02+0.98*pow(1.0-clamp(dot(N,V),0.0,1.0),5.0);
vec3 waterBody=mix(vec3(0.035,0.145,0.245),vec3(0.095,0.445,0.485),smoothstep(-24.0,-1.5,vTerrainY));
vec3 R=reflect(-V,N);
vec3 skyRefl=mix(vec3(0.88,0.79,0.66),vec3(0.24,0.50,0.76),smoothstep(0.0,0.55,clamp(R.y,0.0,1.0)));
vec3 col=mix(waterBody,skyRefl,fresnel*0.78);
vec3 H=normalize(uSunDir+V);
float ndh=max(dot(N,H),0.0);
col+=vec3(1.0,0.86,0.60)*(pow(ndh,260.0)*2.6+pow(ndh,36.0)*0.24);
float shoreBand=1.0-smoothstep(0.0,4.5,abs(vTerrainY));
float surfWave=sin(vTerrainY*2.6-uTime*2.8+sin(vWorldPos.x*0.05)*2.0)*0.5+0.5;
col=mix(col,vec3(0.95,0.97,0.99),shoreBand*smoothstep(0.45,0.85,surfWave)*0.75);
float f=uFogDensity*vViewDist*0.55;
col=mix(col,uFogColor,clamp(1.0-exp(-f*f),0.0,1.0));
gl_FragColor=vec4(col,1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });

  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.y = 0;
  return { mesh, mat };
}

function buildThermalColumns() {
  const group = new THREE.Group();
  const thermalMeshes = [];
  const ringGeo = new THREE.TorusGeometry(32, 1.3, 8, 28); ringGeo.rotateX(Math.PI / 2);
  for (const t of THERMALS) {
    const col = new THREE.Group(); col.position.set(t.x, 0, t.z);
    const baseY = Math.max(10, getTerrainHeight(t.x, t.z) + 18), rings = [];
    for (let r = 0; r < 5; r++) {
      const mat = new THREE.MeshBasicMaterial({ color: r % 2 === 0 ? '#ffd166' : '#56e3ff', transparent: true, opacity: 0.42, depthWrite: false });
      const ring = new THREE.Mesh(ringGeo, mat), phase = r / 5;
      ring.position.y = baseY + phase * (t.topY - baseY);
      col.add(ring); rings.push({ mesh: ring, phase, baseY, topY: t.topY });
    }
    group.add(col); thermalMeshes.push(rings);
  }
  return { group, thermalMeshes };
}

export function createWorldScene(textures = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#8ec2e6');
  scene.fog = new THREE.FogExp2(FOG_COLOR, FOG_DENSITY);
  scene.add(new THREE.HemisphereLight('#b5dcff', '#5b5244', 0.85));
  const sunLight = new THREE.DirectionalLight('#ffe4b8', 2.05);
  sunLight.position.copy(SUN_DIR).multiplyScalar(2800);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunLight.shadow.camera, { near: 200, far: 5200, left: -1800, right: 1800, top: 1800, bottom: -1800 });
  scene.add(sunLight);

  scene.add(new THREE.Mesh(new THREE.SphereGeometry(15000, 40, 24), createSkyMaterial()));
  const skyEnvScene = buildSkyEnvScene();
  scene.add(buildTerrainMesh(), buildInstancedConifers(), buildLighthouse());

  const { mesh: oceanMesh, mat: oceanMat } = buildSpectralOcean();
  scene.add(oceanMesh);

  const allBeacons = [], allWindsocks = [], allPapiSystems = [];
  for (const rwy of RUNWAYS) {
    const built = buildRunwayComplex(rwy);
    scene.add(built.group);
    allBeacons.push(...built.beacons);
    allWindsocks.push(...built.windsocks);
    allPapiSystems.push({ rwy, boxes: built.papiBoxes });
  }
  scene.add(buildCanyonBridges());

  const { group: cloudGroup, clouds, cloudMat, cirrusMat } = buildCumulusClouds();
  const { group: thermalGroup, thermalMeshes } = buildThermalColumns();
  const missionGroup = new THREE.Group();
  scene.add(cloudGroup, thermalGroup, missionGroup);
  let ringItems = [], dropZoneItems = [];

  function setMissionProps(rings = [], dropZones = []) {
    while (missionGroup.children.length > 0) missionGroup.remove(missionGroup.children[0]);
    ringItems = []; dropZoneItems = [];
    const M = THREE.Mesh, SM = THREE.MeshStandardMaterial, BM = THREE.MeshBasicMaterial;
    const outerGeo = new THREE.TorusGeometry(29, 1.35, 14, 48), innerGeo = new THREE.TorusGeometry(25.8, 0.65, 12, 44);
    const auraGeo = new THREE.RingGeometry(24.5, 29.2, 48), tickGeo = new THREE.BoxGeometry(1.1, 3.6, 1.1), chevGeo = new THREE.OctahedronGeometry(3.6, 0);
    for (const r of rings) {
      const rg = new THREE.Group();
      rg.position.set(r.x, r.y, r.z);
      rg.rotation.y = -(typeof r.headingRad === 'number' ? r.headingRad : (r.yaw || 0));
      const outerMat = new SM({ color: '#e5b85c', emissive: '#c98a1e', emissiveIntensity: 0.9, roughness: 0.22, metalness: 0.78 });
      const innerMat = new SM({ color: '#4ff0ff', emissive: '#38e8ff', emissiveIntensity: 1.5, roughness: 0.2, metalness: 0.3 });
      const auraMat = new BM({ color: '#6bf2ff', transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false });
      rg.add(new M(outerGeo, outerMat), new M(innerGeo, innerMat), new M(auraGeo, auraMat));
      for (let t = 0; t < 4; t++) {
        const ang = (t / 4) * Math.PI * 2, tick = new M(tickGeo, outerMat);
        tick.position.set(Math.cos(ang) * 23.6, Math.sin(ang) * 23.6, 0); tick.rotation.z = ang + Math.PI / 2; rg.add(tick);
      }
      const beacon = new M(new THREE.SphereGeometry(2.4, 12, 12), new BM({ color: '#fff3b0' })); beacon.position.set(0, 32, 0);
      const floatingChevron = new M(chevGeo, new SM({ color: '#4ff0ff', emissive: '#4ff0ff', emissiveIntensity: 1.5, roughness: 0.2 }));
      floatingChevron.scale.set(1, 1.45, 1); floatingChevron.position.set(0, 44, 0);
      const guideBeam = new M(new THREE.CylinderGeometry(0.7, 2.4, 155, 12, 1, true), new BM({ color: '#ffd23f', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
      guideBeam.position.set(0, 112, 0);
      rg.add(beacon, floatingChevron, guideBeam); missionGroup.add(rg);
      ringItems.push({ group: rg, outerMat, innerMat, beacon, floatingChevron, guideBeam });
    }
    const flareGeo = new THREE.CylinderGeometry(18, 22, 1.5, 24, 1, true), smokeGeo = new THREE.SphereGeometry(4.5, 8, 8);
    for (const dz of dropZones) {
      const dzGroup = new THREE.Group();
      dzGroup.position.set(dz.x, (typeof dz.y === 'number' ? dz.y : getTerrainHeight(dz.x, dz.z)) + 0.6, dz.z);
      dzGroup.add(new M(flareGeo, new BM({ color: '#24f08a', side: THREE.DoubleSide, transparent: true, opacity: 0.72 })));
      const targetDisc = new M(new THREE.RingGeometry(8, 16, 24), new BM({ color: '#7dffbe', side: THREE.DoubleSide }));
      targetDisc.rotation.x = -Math.PI / 2; targetDisc.position.y = 0.2; dzGroup.add(targetDisc);
      const puffs = [];
      for (let p = 0; p < 5; p++) {
        const pMat = new BM({ color: '#7efcb8', transparent: true, opacity: 0.48, depthWrite: false });
        const puff = new M(smokeGeo, pMat); puff.position.set(0, 5 + p * 11, 0); dzGroup.add(puff);
        puffs.push({ mesh: puff, mat: pMat, offset: p / 5 });
      }
      missionGroup.add(dzGroup); dropZoneItems.push({ group: dzGroup, puffs });
    }
  }

  function updateWorld(timeSec, flightState, activeRingIndex = 0) {
    oceanMat.uniforms.uTime.value = timeSec;
    cloudMat.uniforms.uTime.value = timeSec;
    cirrusMat.uniforms.uTime.value = timeSec;
    for (let i = 0; i < allBeacons.length; i++) allBeacons[i].rotation.y = timeSec * 1.9 + i;
    for (let i = 0; i < allWindsocks.length; i++) {
      allWindsocks[i].rotation.y = 0.35 + Math.sin(timeSec * 3.1 + i) * 0.14;
      allWindsocks[i].rotation.z = Math.sin(timeSec * 5.2 + i) * 0.06;
    }
    for (const c of clouds) {
      let nx = c.baseX + timeSec * c.speed;
      if (nx > 3200) nx = ((nx + 3200) % 6400) - 3200;
      c.group.position.x = nx;
    }
    for (const rings of thermalMeshes) {
      for (const it of rings) {
        const cy = (it.phase + timeSec * 0.11) % 1, sc = 0.85 + Math.sin(cy * Math.PI) * 0.45;
        it.mesh.position.y = it.baseY + cy * (it.topY - it.baseY);
        it.mesh.scale.set(sc, 1, sc); it.mesh.material.opacity = Math.sin(cy * Math.PI) * 0.48;
      }
    }
    if (flightState && typeof flightState.x === 'number' && typeof flightState.z === 'number') {
      for (const sys of allPapiSystems) {
        const rwy = sys.rwy, dist = Math.hypot(flightState.x - rwy.x, flightState.z - rwy.z);
        if (dist < 1800) {
          const deg = THREE.MathUtils.radToDeg(Math.atan2(Math.max(0, (flightState.y ?? rwy.y) - rwy.y), Math.max(40, dist)));
          [2.5, 2.8, 3.2, 3.5].forEach((th, b) => sys.boxes[b].mesh.material.color.set(deg >= th ? '#ffffff' : '#ff3b30'));
        }
      }
    }
    for (let i = 0; i < ringItems.length; i++) {
      const it = ringItems[i], act = i === activeRingIndex, pass = i < activeRingIndex;
      it.group.visible = !pass;
      if (!pass) {
        it.group.scale.setScalar(act ? 1 + Math.sin(timeSec * 4.5) * 0.06 : 0.92);
        it.outerMat.color.set(act ? '#ffd23f' : '#9c8347'); it.outerMat.emissive.set(act ? '#ffb703' : '#6b5320'); it.outerMat.emissiveIntensity = act ? 1.6 : 0.35;
        it.innerMat.color.set(act ? '#4ef5ff' : '#3a7c87'); it.innerMat.emissive.set(act ? '#38e8ff' : '#245861'); it.innerMat.emissiveIntensity = act ? 1.6 : 0.35;
        it.beacon.visible = act; it.floatingChevron.visible = act; it.guideBeam.visible = act;
        it.floatingChevron.position.y = 42 + Math.sin(timeSec * 3.4) * 2.8; it.floatingChevron.rotation.y = timeSec * 2.2;
      }
    }
    for (const dz of dropZoneItems) {
      for (const pf of dz.puffs) {
        const t = (pf.offset + timeSec * 0.25) % 1;
        pf.mesh.position.set(Math.sin(timeSec * 1.4 + t * 4) * 3.5, 3 + t * 58, 0);
        pf.mesh.scale.setScalar(0.7 + t * 1.9); pf.mat.opacity = (1 - t) * 0.55;
      }
    }
  }

  return { scene, skyEnvScene, setMissionProps, updateWorld };
}
