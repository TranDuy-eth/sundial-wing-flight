import * as THREE from '../vendor/three.module.min.js';

export function createWorldScene(textures = {}) {
  const { Scene, Color, FogExp2, HemisphereLight, DirectionalLight, Mesh, Group, TorusGeometry: TG, OctahedronGeometry: OG, RingGeometry: RG, DoubleSide } = THREE;
  const scene = new Scene(); scene.background = new Color('#d9b693'); scene.fog = new FogExp2(FOG_COLOR, FOG_DENSITY);
  scene.add(new HemisphereLight('#ffdcb0', '#4a5263', 0.92));
  const sunLight = new DirectionalLight('#ffd699', 2.35); sunLight.position.copy(SUN_DIR).multiplyScalar(2800);
  sunLight.castShadow = true; sunLight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunLight.shadow.camera, { near: 200, far: 5200, left: -1800, right: 1800, top: 1800, bottom: -1800 });
  scene.add(sunLight, new Mesh(sg(15000, 40, 24), createSkyMaterial()));
  const skyEnvScene = buildSkyEnvScene();
  scene.add(buildTerrainMesh(textures.terrain), buildInstancedConifers(), buildHarborTownsAndFleet(), buildLighthouse());
  const { mesh: oceanMesh, mat: oceanMat } = buildSpectralOcean(textures.water); scene.add(oceanMesh);
  const bcs = [], wss = [], papis = [], runwaysMeshes = [];
  for (const rwy of RUNWAYS) { const b = buildRunwayComplex(rwy); scene.add(b.group); runwaysMeshes.push(b.group); bcs.push(...b.beacons); wss.push(...b.windsocks); papis.push({ rwy, boxes: b.papiBoxes }); }
  scene.add(buildCanyonBridges());
  const { group: rGrp, puffs: rPuffs } = buildRescueCamp(); scene.add(rGrp);
  const { group: cGrp, clouds, cloudMat, cirrusMat } = buildCumulusClouds(), { group: tGrp, thermalMeshes } = buildThermalColumns(), mGrp = new Group();
  scene.add(cGrp, tGrp, mGrp);
  let rItems = [], dzItems = [];
  function setMissionProps(rings = [], dropZones = []) {
    while (mGrp.children.length > 0) mGrp.remove(mGrp.children[0]);
    rItems = []; dzItems = [];
    const oGeo = new TG(28, 0.72, 12, 48), iGeo = new TG(25.6, 0.36, 10, 48), fGeo = bg(1.1, 4.2, 2.2), cGeo = new OG(2.8, 0), pyGeo = cg(0.45, 0.65, 18, 8), bdGeo = cg(0.55, 0.55, 3.2, 8), wPy = sm('#f2f4f7', 0.5), rPy = sm('#d93b2b', 0.5);
    for (const r of rings) {
      const rg = new Group(); rg.position.set(r.x, r.y, r.z); rg.rotation.y = -(typeof r.headingRad === 'number' ? r.headingRad : (r.yaw || 0));
      const oMat = sm('#d4ab57', 0.24, { emissive: '#a8761c', emissiveIntensity: 0.7, metalness: 0.82 }), iMat = sm('#47e8ff', 0.2, { emissive: '#2bd8f5', emissiveIntensity: 1.25, metalness: 0.35 });
      rg.add(new Mesh(oGeo, oMat), new Mesh(iGeo, iMat));
      for (let t = 0; t < 4; t++) { const a = (t / 4) * Math.PI * 2, f = mk(fGeo, oMat, Math.cos(a) * 26.8, Math.sin(a) * 26.8, 0); f.rotation.z = a + Math.PI / 2; rg.add(f); }
      const beacon = mk(sg(1.7, 10, 10), bm('#fff3b0'), 0, 31, 0), chv = mk(cGeo, sm('#4ff0ff', 0.2, { emissive: '#4ff0ff', emissiveIntensity: 1.4 }), 0, 40, 0);
      chv.scale.set(1, 1.4, 1); rg.add(beacon, chv);
      if (r.y - Math.max(0, getTerrainHeight(r.x, r.z)) < 75) for (const s of [-1, 1]) { const py = new Group(); py.position.set(s * 22, -26, 0); py.add(new Mesh(pyGeo, wPy), mk(bdGeo, rPy, 0, -4, 0), mk(bdGeo, rPy, 0, 4, 0)); rg.add(py); }
      mGrp.add(rg); rItems.push({ group: rg, oMat, iMat, beacon, chv });
    }
    const flGeo = cg(18, 22, 1.5, 24, 1, true), smGeo = sg(4.2);
    for (const dz of dropZones) {
      const dzG = new Group(); dzG.position.set(dz.x, (typeof dz.y === 'number' ? dz.y : getTerrainHeight(dz.x, dz.z)) + 0.6, dz.z);
      const disc = mk(new RG(8, 16, 24), bm('#7dffbe', { side: DoubleSide }), 0, 0.2, 0); disc.rotation.x = -Math.PI / 2;
      dzG.add(new Mesh(flGeo, bm('#24f08a', { side: DoubleSide, transparent: true, opacity: 0.72 })), disc);
      const puffs = [];
      for (let p = 0; p < 5; p++) { const pMat = bm('#ffa259', { transparent: true, opacity: 0.52, depthWrite: false }), puff = mk(smGeo, pMat, 0, 5 + p * 11, 0); dzG.add(puff); puffs.push({ mesh: puff, mat: pMat, offset: p / 5 }); }
      mGrp.add(dzG); dzItems.push({ group: dzG, puffs });
    }
  }
  function updateWorld(timeSec, flightState, activeRingIndex = 0) {
    oceanMat.uniforms.uTime.value = cloudMat.uniforms.uTime.value = cirrusMat.uniforms.uTime.value = timeSec;
    for (let i = 0; i < bcs.length; i++) bcs[i].rotation.y = timeSec * 1.9 + i;
    for (let i = 0; i < wss.length; i++) { wss[i].rotation.y = 0.35 + Math.sin(timeSec * 3.1 + i) * 0.14; wss[i].rotation.z = Math.sin(timeSec * 5.2 + i) * 0.06; }
    for (const c of clouds) { const nx = c.baseX + timeSec * c.speed; c.group.position.x = nx > 3200 ? ((nx + 3200) % 6400) - 3200 : nx; }
    for (const rb of thermalMeshes) for (const it of rb) { const cy = (it.phase + timeSec * 0.14) % 1, a = it.angle + timeSec * 0.45; it.mesh.position.set(Math.cos(a) * 22, it.baseY + cy * it.maxLift, Math.sin(a) * 22); it.mesh.rotation.y = -a; it.mesh.material.opacity = Math.sin(cy * Math.PI) * 0.16; }
    if (flightState && typeof flightState.x === 'number' && typeof flightState.z === 'number') for (const sys of papis) {
      const rwy = sys.rwy, dist = Math.hypot(flightState.x - rwy.x, flightState.z - rwy.z);
      if (dist < 1800) { const deg = THREE.MathUtils.radToDeg(Math.atan2(Math.max(0, (flightState.y ?? rwy.y) - rwy.y), Math.max(40, dist))); [2.5, 2.8, 3.2, 3.5].forEach((th, b) => sys.boxes[b].mesh.material.color.set(deg >= th ? '#ffffff' : '#ff3b30')); }
    }
    for (let i = 0; i < rItems.length; i++) {
      const it = rItems[i], act = i === activeRingIndex; it.group.visible = i >= activeRingIndex;
      if (it.group.visible) {
        it.group.scale.setScalar(act ? 1 + Math.sin(timeSec * 4.5) * 0.05 : 0.92);
        it.oMat.color.set(act ? '#eab954' : '#8f7946'); it.oMat.emissive.set(act ? '#c98a1e' : '#523f18'); it.oMat.emissiveIntensity = act ? 1.35 : 0.3;
        it.iMat.color.set(act ? '#4ef5ff' : '#3a7c87'); it.iMat.emissive.set(act ? '#38e8ff' : '#245861'); it.iMat.emissiveIntensity = act ? 1.5 : 0.35;
        it.beacon.visible = it.chv.visible = act; it.chv.position.y = 39 + Math.sin(timeSec * 3.4) * 2.4; it.chv.rotation.y = timeSec * 2.2;
      }
    }
    for (const pf of rPuffs) { const t = (pf.offset + timeSec * 0.22) % 1; pf.mesh.position.set(Math.sin(timeSec * 1.3 + t * 4) * 4.2, 4 + t * 68, Math.cos(timeSec * 1.1 + t * 3) * 2.5); pf.mesh.scale.setScalar(0.8 + t * 2.1); pf.mat.opacity = (1 - t) * 0.62; }
    for (const dz of dzItems) for (const pf of dz.puffs) { const t = (pf.offset + timeSec * 0.25) % 1; pf.mesh.position.set(Math.sin(timeSec * 1.4 + t * 4) * 3.5, 3 + t * 58, 0); pf.mesh.scale.setScalar(0.7 + t * 1.9); pf.mat.opacity = (1 - t) * 0.55; }
  }
  return { scene, skyEnvScene, sunLight, runwaysMeshes, setMissionProps, updateWorld };
}

export function getTerrainHeight(x, z) {
  const macro = fbm(x * 0.00038 + 4.1, z * 0.00038 - 2.3, 4), detail = fbm(x * 0.0019 - 1.7, z * 0.0019 + 3.4, 4), ridges = ridgedFbm(x * 0.00074 + 9.2, z * 0.00074 + 1.1, 5);
  const east = smoothstep(200, 2100, x) * 275, north = smoothstep(-400, -2600, z) * 155, west = smoothstep(-700, -2600, x) * smoothstep(-100, -1800, z) * 225;
  let h = 40 + macro * 102 + detail * 22 + Math.pow(ridges, 1.65) * 255 + (east + north + west) * (0.45 + 0.55 * ridges);
  const fjordX = -420 + Math.sin(z * 0.0016) * 320 + Math.cos(z * 0.0007) * 180;
  h -= (1 - smoothstep(145, 580, Math.abs(x - fjordX))) * 148;
  if (h > -18 && h < 28) h += smoothstep(2, 22, h) * (1 - smoothstep(22, 34, h)) * 12 * ridges;
  const sx = x + 120, sz = z + 2100, sDist = Math.hypot(sx, sz), sAng = Math.atan2(sz, sx), cove = fbm(x * 0.0024 + 2.1, z * 0.0024 - 1.4, 3);
  h -= (1 - smoothstep(420, 1220, sDist + cove * 90)) * 135;
  const ringDist = Math.abs(sDist - (245 + Math.sin(sAng * 3.0 + 0.7) * 48 + cove * 55));
  h = Math.max(h, -24 + (1 - smoothstep(35, 130, ringDist)) * (0.45 + 0.55 * smoothstep(-0.35, 0.55, Math.cos(sAng - 0.6))) * 46 + cove * 8);
  h -= smoothstep(950, 2200, z) * 110;
  if (x > 250 && x < 1200 && z < 350 && z > -950) {
    const distAxis = Math.abs(x - (725 + Math.sin(z * 0.0075) * 65)), zInGorge = smoothstep(320, 80, z) * smoothstep(-920, -680, z);
    h = h + (1 - smoothstep(150, 340, distAxis)) * smoothstep(70, 180, distAxis) * 95 * zInGorge - (1 - smoothstep(46, 210, distAxis)) * zInGorge * Math.max(0, h - 16);
  }
  for (let i = 0; i < RUNWAYS.length; i++) {
    const rw = RUNWAYS[i], sH = Math.sin(rw.headingRad), cH = Math.cos(rw.headingRad), dx = x - rw.x, dz = z - rw.z;
    const along = Math.abs(dx * sH - dz * cH), across = Math.abs(dx * cH + dz * sH), isSol = rw.id === 'solstice';
    const fL = rw.length * 0.5 + (isSol ? 28 : 85), fW = rw.width * 0.5 + (isSol ? 14 : 22), dOut = Math.hypot(Math.max(0, along - fL), Math.max(0, across - fW)), blendR = isSol ? 95 : 135;
    if (dOut < blendR) {
      const w = cosineBlend(Math.min(1, (isSol ? Math.max(0, dOut + cove * 22) : dOut) / blendR));
      h = h * (1 - w) + (isSol ? (dOut < 10 ? rw.y : rw.y * (1 - smoothstep(10, blendR, dOut) * 0.88)) : rw.y) * w;
    }
    if (along >= fL && along < fL + 1650) {
      const tA = (along - fL) / 1650, hW = 55 + 325 * tA;
      if (across < hW) {
        const w = (across <= 55 ? 1 : cosineBlend((across - 55) / (hW - 55))) * (tA <= 0.72 ? 1 : cosineBlend((tA - 0.72) / 0.28)) * Math.min(1, (along - fL) / 55), ceil = rw.y - 10 - (along - fL) * 0.055;
        if (h > ceil) h = h * (1 - w) + ceil * w;
      }
    }
  }
  return Math.max(-48, Math.min(540, h));
}

export const RUNWAYS = [
  { id: 'halcyon', name: 'Port Halcyon Runway 09', code: 'RWY 09', x: -600, y: 18, z: 400, headingRad: Math.PI * 0.5, length: 520, width: 46 },
  { id: 'cragwatch', name: 'Cragwatch Mesa Strip 14', code: 'RWY 14', x: 1450, y: 158, z: -950, headingRad: 2.443, length: 480, width: 44 },
  { id: 'solstice', name: 'Solstice Atoll Causeway 36', code: 'RWY 36', x: -120, y: 16, z: -2100, headingRad: 0, length: 540, width: 46 },
];

export const THERMALS = [
  { x: 180, z: 120, radius: 150, strength: 11, topY: 620 }, { x: 740, z: -320, radius: 150, strength: 11, topY: 620 },
  { x: 1120, z: -640, radius: 150, strength: 11, topY: 620 }, { x: 650, z: -1450, radius: 150, strength: 11, topY: 620 },
  { x: -420, z: -1180, radius: 150, strength: 11, topY: 620 }, { x: -980, z: -420, radius: 150, strength: 11, topY: 620 },
];
const SUN_DIR = new THREE.Vector3(0.32, 0.20, -0.926).normalize(), FOG_COLOR = '#cbb79e', FOG_DENSITY = 0.000018;
const AERIAL_GLSL = `vec3 applyAerial(vec3 c,vec3 wp,vec3 sd){vec3 vv=wp-cameraPosition;float d=length(vv);vec3 r=vv/max(d,1e-4);float mu=max(dot(r,sd),0.0),mie=pow(mu,4.5)*0.78+pow(mu,20.0)*0.45;vec3 aw=mix(vec3(0.56,0.63,0.74),vec3(0.24,0.40,0.66),smoothstep(0.0,0.34,max(r.y,0.0)));float f=1.0-exp(-d*0.000072*(0.45+0.55*exp(-max(wp.y,0.0)*0.0008)));return mix(c,mix(aw,vec3(0.96,0.66,0.38),clamp(mie,0.0,1.0)),clamp(f,0.0,0.86));}`;

function hash2D(ix, iz) { const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123; return n - Math.floor(n); }
function valueNoise2D(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2D(ix, iz), b = hash2D(ix + 1, iz), c = hash2D(ix, iz + 1), d = hash2D(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
function fbm(x, z, oct = 5) {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { s += a * (valueNoise2D(x * f, z * f) * 2 - 1); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}
function ridgedFbm(x, z, oct = 4) {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { const v = 1 - Math.abs(valueNoise2D(x * f, z * f) * 2 - 1); s += a * v * v; n += a; a *= 0.5; f *= 2.07; }
  return s / n;
}
function smoothstep(e0, e1, x) { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }
function cosineBlend(t) { return 0.5 * (1 + Math.cos(Math.PI * Math.max(0, Math.min(1, t)))); }

function getSlope(x, z) {
  const y0 = getTerrainHeight(x, z);
  return Math.hypot(getTerrainHeight(x + 4, z) - y0, getTerrainHeight(x, z + 4) - y0) / 4;
}

function isClearOfRunways(x, z, minLat = 115, minEnd = 380) {
  for (let i = 0; i < RUNWAYS.length; i++) {
    const rw = RUNWAYS[i], sH = Math.sin(rw.headingRad), cH = Math.cos(rw.headingRad);
    const dx = x - rw.x, dz = z - rw.z;
    const along = Math.abs(dx * sH - dz * cH), across = Math.abs(dx * cH + dz * sH);
    if (along < rw.length * 0.5 + minEnd && across < rw.width * 0.5 + minLat) return false;
  }
  return true;
}

function mk(g, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; }
function sm(color, roughness = 0.85, extra = {}) { return new THREE.MeshStandardMaterial({ color, roughness, ...extra }); }
function bm(color, extra = {}) { return new THREE.MeshBasicMaterial({ color, ...extra }); }
function bg(x, y, z) { return new THREE.BoxGeometry(x, y, z); }
function cg(a, b, h, s, h2 = 1, o = false, ts = 0, tl = Math.PI * 2) { return new THREE.CylinderGeometry(a, b, h, s, h2, o, ts, tl); }
function sg(r, w = 8, h = 8) { return new THREE.SphereGeometry(r, w, h); }
function pg(w, h, ws = 1, hs = 1) { return new THREE.PlaneGeometry(w, h, ws, hs); }
function cog(r, h, s = 8, hs = 1, o = false) { return new THREE.ConeGeometry(r, h, s, hs, o); }
function setXform(d, x, y, z, rx, ry, rz, sx, sy, sz) { d.position.set(x, y, z); d.rotation.set(rx, ry, rz); d.scale.set(sx, sy, sz); d.updateMatrix(); }
function finIM(im, n) { im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }

function ensureRepeatTex(tex, r = 128, g = 128, b = 128) {
  const t = tex || new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; if (!tex) t.needsUpdate = true; return t;
}

function createTerrainMaterial(terrainTex) {
  return new THREE.ShaderMaterial({
    uniforms: { uSunDir: { value: SUN_DIR }, uTex: { value: ensureRepeatTex(terrainTex, 140, 140, 140) } },
    vertexShader: `varying vec3 vP,vN;void main(){vec4 wp=modelMatrix*vec4(position,1.0);vP=wp.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*wp;}`,
    fragmentShader: `uniform vec3 uSunDir;uniform sampler2D uTex;varying vec3 vP,vN;float h3(vec3 p){p=fract(p*0.3183099+0.1)*17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}float f3(vec3 p){float v=0.0,a=0.5;for(int i=0;i<3;i++){v+=a*n3(p);p*=2.07;a*=0.5;}return v;}float tS(vec3 p,vec3 n){vec3 w=abs(n);w/=w.x+w.y+w.z+0.0001;return f3(vec3(p.z*0.028,p.y*0.098,p.x*0.01))*w.x+f3(vec3(p.x*0.022,p.z*0.022,1.3))*w.y+f3(vec3(p.x*0.028,p.y*0.098,p.z*0.01))*w.z;}${AERIAL_GLSL}void main(){vec3 N=normalize(vN);float y=vP.y,sl=1.0-max(0.0,N.y),ma=f3(vP*0.0035),mi=f3(vP*0.036),st=tS(vP,N);vec3 tw=pow(abs(N),vec3(3.0));tw/=tw.x+tw.y+tw.z+0.0001;vec3 tA=texture2D(uTex,vP.zy*0.012).rgb*tw.x+texture2D(uTex,vP.xz*0.012).rgb*tw.y+texture2D(uTex,vP.xy*0.012).rgb*tw.z,tB=texture2D(uTex,vP.zy*0.048).rgb*tw.x+texture2D(uTex,vP.xz*0.048).rgb*tw.y+texture2D(uTex,vP.xy*0.048).rgb*tw.z;float tv=dot(tA*0.62+tB*0.38,vec3(0.3333)),hb=(st*0.65+tv*0.35)*(0.45+1.65*smoothstep(0.18,0.46,sl));vec3 dx=dFdx(vP),dy=dFdy(vP),r1=cross(dy,N),r2=cross(N,dx);float dt=dot(dx,r1);vec3 pN=normalize(abs(dt)>1e-8?N*abs(dt)-sign(dt)*(dFdx(hb)*r1+dFdy(hb)*r2)*0.40:N),sd=mix(mix(vec3(0.36,0.31,0.24),vec3(0.84,0.75,0.56),smoothstep(1.2,3.4,y)),vec3(0.76,0.66,0.48),mi*0.45),md=mix(vec3(0.24,0.42,0.17),vec3(0.46,0.57,0.24),clamp(ma*0.65+tv*0.55,0.0,1.0)),fr=mix(vec3(0.12,0.26,0.14),vec3(0.26,0.42,0.20),clamp(mi*1.1+tv*0.35-0.12,0.0,1.0)),al=mix(sd,md,smoothstep(7.5,14.5,y));al=mix(al,fr,smoothstep(42.0,138.0,y)*(0.52+0.48*ma));al=mix(al,mix(vec3(0.28,0.27,0.28),vec3(0.60,0.55,0.50),clamp(st*1.55+tv*0.32-0.38+sin(vP.y*0.28+st*5.5)*0.12,0.0,1.0)),smoothstep(0.24,0.36,sl));float sn=smoothstep(218.0,295.0,y+(ma-0.5)*20.0)*(1.0-smoothstep(0.30,0.42,sl));al=mix(al,vec3(0.98,0.96,0.92),sn);vec3 amb=mix(mix(vec3(0.24,0.26,0.34),vec3(0.44,0.58,0.82),pN.y*0.5+0.5),vec3(0.56,0.68,0.88),sn*0.45),lit=al*(vec3(1.32,1.02,0.72)*max(dot(pN,uSunDir),0.0)+amb*0.86)*(0.82+0.34*tv);gl_FragColor=vec4(applyAerial(lit,vP,uSunDir),1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
  });
}

function buildTerrainMesh(terrainTex) {
  const group = new THREE.Group(), mat = createTerrainMaterial(terrainTex), geom = pg(7200, 7200, 300, 300);
  geom.rotateX(-Math.PI / 2); const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, getTerrainHeight(pos.getX(i), pos.getZ(i)));
  geom.computeVertexNormals(); const main = mk(geom, mat); main.receiveShadow = main.castShadow = true; group.add(main);
  const skirt = pg(24000, 24000, 128, 128); skirt.rotateX(-Math.PI / 2); const sp = skirt.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i), z = sp.getZ(i), m = Math.max(Math.abs(x), Math.abs(z));
    if (m < 3520) sp.setY(i, -26);
    else {
      const e = smoothstep(3520, 4400, m), r = ridgedFbm(x * 0.00035 + 3.7, z * 0.00035 - 1.9, 3), ne = smoothstep(-2000, 5000, x) * smoothstep(2000, -5000, z), nw = smoothstep(-1500, -6500, x) * smoothstep(1000, -5500, z);
      sp.setY(i, -26 * (1 - e) + (-22 + (ne * 310 + nw * 260 + 75) * Math.pow(r, 1.4)) * e);
    }
  }
  skirt.computeVertexNormals(); group.add(mk(skirt, mat)); return group;
}
function buildInstancedConifers() {
  const { InstancedMesh: IM, Object3D, Color, Group } = THREE, max = 1120;
  const tG = cg(0.42, 0.72, 4.6, 6); tG.translate(0, 2.3, 0); const lG = cog(4.1, 9.6, 7); lG.translate(0, 8.2, 0); const uG = cog(2.9, 8.4, 7); uG.translate(0, 13.4, 0);
  const trunks = new IM(tG, sm('#4a3525', 0.92), max), lows = new IM(lG, sm('#2f6f3b', 0.84, { emissive: '#0c1f11', emissiveIntensity: 0.4 }), max), tops = new IM(uG, sm('#398045', 0.82, { emissive: '#0e2413', emissiveIntensity: 0.42 }), max);
  trunks.castShadow = lows.castShadow = tops.castShadow = lows.receiveShadow = tops.receiveShadow = true;
  const d = new Object3D(), c = new Color(); let p = 0;
  for (let i = 0; i < 16000 && p < max; i++) {
    const x = (hash2D(i * 1.37, 19.3) - 0.5) * 5800, z = (hash2D(i * 2.91, 73.1) - 0.5) * 5800;
    if (!isClearOfRunways(x, z, 120, 395) || (valueNoise2D(x * 0.0028 + 3.1, z * 0.0028 - 1.7) < 0.34 && hash2D(i, 41.2) > 0.35)) continue;
    const y = getTerrainHeight(x, z); if (y < 11 || y > 172 || getSlope(x, z) > 0.34) continue;
    const s = 0.82 + hash2D(i, 5.7) * 0.62, sy = s * (0.94 + hash2D(i, 3.1) * 0.25);
    setXform(d, x, y - 0.4, z, 0, hash2D(i, 11.1) * Math.PI * 2, 0, s, sy, s);
    trunks.setMatrixAt(p, d.matrix); lows.setMatrixAt(p, d.matrix); tops.setMatrixAt(p, d.matrix);
    const h = 0.32 + (hash2D(i, 9.2) - 0.5) * 0.07, sat = 0.4 + hash2D(i, 6.1) * 0.22, lit = 0.26 + hash2D(i, 4.4) * 0.16;
    lows.setColorAt(p, c.setHSL(h, sat, lit)); tops.setColorAt(p, c.setHSL(h + 0.01, sat, lit + 0.05)); p++;
  }
  finIM(trunks, p); finIM(lows, p); finIM(tops, p); const g = new Group(); g.add(trunks, lows, tops); return g;
}
function buildHarborTownsAndFleet() {
  const { Group, InstancedMesh: IM, Object3D, Color } = THREE;
  const group = new Group(), hCap = 48, bCap = 22, wallGeo = bg(9.2, 6.0, 12.0); wallGeo.translate(0, 3.0, 0);
  const roofGeo = cg(6.0, 6.0, 13.0, 3); roofGeo.rotateZ(Math.PI / 2); roofGeo.rotateY(Math.PI / 2); roofGeo.scale(1, 0.62, 1); roofGeo.translate(0, 7.7, 0);
  const winGeo = bg(9.45, 1.5, 8.2); winGeo.translate(0, 3.4, 0);
  const walls = new IM(wallGeo, sm('#ffffff', 0.85, { emissive: '#2e2a25', emissiveIntensity: 0.32 }), hCap);
  const roofs = new IM(roofGeo, sm('#ffffff', 0.78, { emissive: '#281814', emissiveIntensity: 0.28 }), hCap);
  const wins = new IM(winGeo, bm('#ffd98a'), hCap); walls.castShadow = roofs.castShadow = true;
  const pierMat = sm('#78573a', 0.88), pileMat = sm('#473425', 0.92);
  for (const pr of [{ x: -290, z: 120, rotY: 0.35, len: 120, w: 12 }, { x: -275, z: -1950, rotY: -0.42, len: 110, w: 11 }]) {
    const pg = new Group(); pg.position.set(pr.x, 1.5, pr.z); pg.rotation.y = pr.rotY; pg.add(mk(bg(pr.w, 1.0, pr.len), pierMat, 0, 0, 0));
    for (let pz = -pr.len * 0.44; pz <= pr.len * 0.44; pz += 18) for (const side of [-1, 1]) pg.add(mk(cg(0.42, 0.5, 8, 6), pileMat, side * (pr.w * 0.42), -3.2, pz));
    group.add(pg);
  }
  const wPal = ['#f2ead7', '#e8d7bc', '#e0b36a', '#d8cbb5', '#c87d55'], rPal = ['#b84932', '#9c3b28', '#3c4652', '#49535e'], clus = [{ cx: -320, cz: 190, r: 280 }, { cx: -280, cz: -140, r: 260 }, { cx: -310, cz: -1920, r: 270 }], d = new Object3D(), c = new Color(), placed = [];
  let hp = 0;
  for (let i = 0; i < 3200 && hp < hCap; i++) {
    const cl = clus[i % clus.length], ang = hash2D(i, 12.1) * Math.PI * 2, rad = 28 + hash2D(i, 15.7) * cl.r, x = cl.cx + Math.cos(ang) * rad, z = cl.cz + Math.sin(ang) * rad;
    if (!isClearOfRunways(x, z, 115, 380) || placed.some((p) => Math.hypot(x - p.x, z - p.z) < 34)) continue;
    const y = getTerrainHeight(x, z); if (y < 2.6 || y > 32 || getSlope(x, z) > 0.22) continue;
    const sc = 0.85 + hash2D(i, 18.4) * 0.42; setXform(d, x, y - 0.5, z, 0, hash2D(i, 21.3) * Math.PI * 2, 0, sc, sc * (0.9 + hash2D(i, 24.2) * 0.28), sc);
    walls.setMatrixAt(hp, d.matrix); roofs.setMatrixAt(hp, d.matrix); wins.setMatrixAt(hp, d.matrix);
    walls.setColorAt(hp, c.set(wPal[hp % wPal.length])); roofs.setColorAt(hp, c.set(rPal[hp % rPal.length])); placed.push({ x, z }); hp++;
  }
  finIM(walls, hp); finIM(roofs, hp); finIM(wins, hp); group.add(walls, roofs, wins);
  const hG = bg(3.2, 1.5, 11); hG.translate(0, 0.55, 0); const sG = cog(3.4, 11.5, 3); sG.scale(0.18, 1, 1); sG.translate(0, 7.2, -0.5); const wG = pg(7, 22); wG.rotateX(-Math.PI / 2); wG.translate(0, 0.18, 12.5);
  const hulls = new IM(hG, sm('#d8dadf', 0.65), bCap), sails = new IM(sG, sm('#f7f4ec', 0.72), bCap), wakes = new IM(wG, bm('#dff4ff', { transparent: true, opacity: 0.34, depthWrite: false }), bCap);
  hulls.castShadow = sails.castShadow = true;
  const bZones = [{ cx: -420, cz: 50, r: 480 }, { cx: -280, cz: -2060, r: 540 }], bPlaced = []; let bp = 0;
  for (let i = 0; i < 1400 && bp < bCap; i++) {
    const bz = bZones[i % bZones.length], ang = hash2D(i, 31.1) * Math.PI * 2, rad = 45 + hash2D(i, 35.9) * bz.r, x = bz.cx + Math.cos(ang) * rad, z = bz.cz + Math.sin(ang) * rad;
    if (getTerrainHeight(x, z) > -3.5 || bPlaced.some((p) => Math.hypot(x - p.x, z - p.z) < 32)) continue;
    const sc = 0.85 + hash2D(i, 38.2) * 0.5; setXform(d, x, 0, z, 0, hash2D(i, 40.7) * Math.PI * 2, 0, sc, sc, sc);
    hulls.setMatrixAt(bp, d.matrix); sails.setMatrixAt(bp, d.matrix); wakes.setMatrixAt(bp, d.matrix);
    hulls.setColorAt(bp, c.set(bp % 3 === 0 ? '#2b4560' : '#ece9e1')); sails.setColorAt(bp, c.set(bp % 4 === 0 ? '#f0b65a' : '#fbf9f3')); bPlaced.push({ x, z }); bp++;
  }
  finIM(hulls, bp); finIM(sails, bp); wakes.count = bp; wakes.instanceMatrix.needsUpdate = true; group.add(hulls, sails, wakes); return group;
}
function buildLighthouse() {
  let bx = -360, bz = -260, by = getTerrainHeight(bx, bz);
  if (by < 6 || by > 48) for (let r = 40; r <= 520; r += 40) for (let a = 0; a < 16; a++) {
    const tx = -220 + Math.cos((a / 16) * Math.PI * 2) * r, tz = 180 + Math.sin((a / 16) * Math.PI * 2) * r, ty = getTerrainHeight(tx, tz);
    if (ty >= 8 && ty <= 36) { bx = tx; bz = tz; by = ty; r = 999; break; }
  }
  const g = new THREE.Group(); g.position.set(bx, by - 1.5, bz); g.add(mk(cg(6.5, 8.2, 6, 12), sm('#5c6066', 0.9), 0, 3, 0));
  const wMat = sm('#f3f1ea', 0.65), rMat = sm('#c9382b', 0.65);
  for (let i = 0; i < 4; i++) { const s = mk(cg(4.6 - i * 0.45, 5.05 - i * 0.45, 6.5, 14), i % 2 === 0 ? wMat : rMat, 0, 9.25 + i * 6.5, 0); s.castShadow = true; g.add(s); }
  g.add(mk(cg(3, 3, 3.6, 12), bm('#fff3b8'), 0, 33.8, 0), mk(cog(3.6, 2.8, 12), rMat, 0, 37, 0)); return g;
}
function makeRwyNumTex(txt) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#f3f5f8'; x.font = 'bold 78px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 64, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildRunwayComplex(rwy) {
  const { Group, DoubleSide } = THREE, group = new Group(); group.position.set(rwy.x, rwy.y, rwy.z); group.rotation.y = -rwy.headingRad;
  const beacons = [], windsocks = [], papiBoxes = [];
  const pad = mk(bg(rwy.width + 14, 8, rwy.length + 72), sm('#585b5e', 0.92), 0, -4.05, 0); pad.receiveShadow = true;
  const deck = mk(bg(rwy.width, 0.35, rwy.length), sm('#24282e', 0.85), 0, 0.05, 0); deck.receiveShadow = true; group.add(pad, deck);
  const wMat = bm('#f3f5f8'), sGeo = pg(1.5, 18), kGeo = pg(1.9, 16);
  for (let z = -rwy.length * 0.42; z <= rwy.length * 0.42; z += 34) { const d = mk(sGeo, wMat, 0, 0.24, z); d.rotation.x = -Math.PI / 2; group.add(d); }
  for (const s of [-1, 1]) { const zP = s * (rwy.length * 0.5 - 16); for (let x = -rwy.width * 0.38; x <= rwy.width * 0.38; x += 4.2) { const k = mk(kGeo, wMat, x, 0.24, zP); k.rotation.x = -Math.PI / 2; group.add(k); } }
  const eGeo = sg(0.42), eMat = bm('#ffe599'), gMat = bm('#45ff88'), rMat = bm('#ff4b4b');
  for (let z = -rwy.length * 0.48; z <= rwy.length * 0.48; z += 36) for (const side of [-1, 1]) group.add(mk(eGeo, eMat, side * (rwy.width * 0.5 + 1.2), 0.45, z));
  for (let x = -rwy.width * 0.44; x <= rwy.width * 0.44; x += 6) group.add(mk(eGeo, gMat, x, 0.45, rwy.length * 0.5 + 1.2), mk(eGeo, rMat, x, 0.45, -rwy.length * 0.5 - 1.2));
  const rNum = (rwy.code || '09').replace(/\D/g, '').padStart(2, '0'), opp = String(((parseInt(rNum, 10) + 17) % 36) + 1).padStart(2, '0');
  const nGeo = pg(14, 14), nA = mk(nGeo, bm('#ffffff', { map: makeRwyNumTex(rNum), transparent: true, depthWrite: false }), 0, 0.25, rwy.length * 0.5 - 38), nB = mk(nGeo, bm('#ffffff', { map: makeRwyNumTex(opp), transparent: true, depthWrite: false }), 0, 0.25, -(rwy.length * 0.5 - 38));
  nA.rotation.x = -Math.PI / 2; nB.rotation.set(-Math.PI / 2, 0, Math.PI); group.add(nA, nB);
  const aSt = sm('#5b6168', 0.78), aWh = bm('#fff3c2'), aPed = bg(0.45, 0.65, 0.45), aLm = sg(0.48);
  for (let k = 0; k < 4; k++) { const az = rwy.length * 0.5 + 12 + k * 14; for (const bx of [-4.2, 0, 4.2]) group.add(mk(aPed, aSt, bx, 0.35, az), mk(aLm, k === 0 ? gMat : aWh, bx, 0.85, az)); }
  const pMat = sm('#1b1f24', 0.7);
  for (let i = 0; i < 4; i++) { const box = mk(bg(1.6, 0.9, 1.2), pMat, -rwy.width * 0.5 - 7 - i * 2.5, 0.55, rwy.length * 0.34), lamp = mk(pg(1.1, 0.65), bm(i < 2 ? '#ff3b30' : '#ffffff'), 0, 0, 0.62); box.add(lamp); group.add(box); papiBoxes.push({ mesh: lamp, index: i }); }
  const tower = new Group(); tower.position.set(rwy.width * 0.5 + 26, 0, -25);
  const shaft = mk(cg(3.2, 4.4, 22, 10), sm('#d8d5cc', 0.75), 0, 11, 0); shaft.castShadow = true;
  const cab = mk(cg(5.6, 4.2, 4.5, 10), sm('#294866', 0.2, { metalness: 0.6 }), 0, 23.5, 0), roof = mk(cog(6, 2.2, 10), sm('#c44b2c', 0.6), 0, 26.8, 0), bHead = new Group(); bHead.position.y = 28.6;
  bHead.add(mk(sg(0.9, 10, 10), bm('#7dffb3'))); const bmGeo = cog(2.8, 16, 12, 1, true); bmGeo.rotateX(Math.PI / 2);
  bHead.add(mk(bmGeo, bm('#9cffc4', { transparent: true, opacity: 0.24, side: DoubleSide, depthWrite: false }), 0, 0, 8));
  tower.add(shaft, cab, roof, bHead); beacons.push(bHead); group.add(tower);
  const hMat = sm('#7b8792', 0.65, { metalness: 0.25 }), hRf = sm('#b8472e', 0.7);
  for (let h = 0; h < 2; h++) {
    const hg = new Group(); hg.position.set(rwy.width * 0.5 + 32, 0, 55 + h * 46); const body = mk(bg(24, 10, 30), hMat, 0, 5, 0), arch = mk(cg(12, 12, 30, 12, 1, false, 0, Math.PI), hRf, 0, 10, 0);
    body.castShadow = true; arch.rotation.set(0, Math.PI / 2, Math.PI / 2); hg.add(body, arch); group.add(hg);
  }
  const poleG = new Group(); poleG.position.set(-rwy.width * 0.5 - 12, 0, rwy.length * 0.2); const sPiv = new Group(); sPiv.position.y = 8.2;
  const sock = mk(cog(0.65, 3.6, 10, 1, true), sm('#ff6619', 0.8, { side: DoubleSide }), 1.8, 0, 0); sock.rotation.z = -Math.PI / 2; sPiv.add(sock);
  poleG.add(mk(cg(0.18, 0.24, 8.5, 8), sm('#e0e4e8', 0.5, { metalness: 0.4 }), 0, 4.25, 0), sPiv); windsocks.push(sPiv); group.add(poleG);
  return { group, beacons, windsocks, papiBoxes };
}
function buildCanyonBridges() {
  const group = new THREE.Group(), steel = sm('#c44b2c', 0.55, { metalness: 0.45 }), rd = sm('#4c4f54', 0.9), cab = sm('#dfe3e8', 0.4, { metalness: 0.6 }), sb = new THREE.Group();
  sb.position.set(725, 84, -180); sb.rotation.y = 0.08; const deck = mk(bg(196, 3.6, 15), rd, 0, 12, 0); deck.castShadow = deck.receiveShadow = true; sb.add(deck);
  for (const sx of [-52, 52]) {
    for (const sz of [-7.2, 7.2]) { const tw = mk(bg(4.2, 92, 4.2), steel, sx, 22, sz); tw.castShadow = true; sb.add(tw); }
    sb.add(mk(bg(4.2, 3.8, 18.6), steel, sx, 64, 0), mk(bg(4.2, 3.2, 18.6), steel, sx, 38, 0));
  }
  for (const sz of [-7.2, 7.2]) for (let x = -88; x <= 88; x += 12) { const h = Math.max(4, Math.min(64, 16 + 0.0095 * x * x) - 12); sb.add(mk(cg(0.22, 0.22, h, 5), cab, x, 12 + h * 0.5, sz)); }
  group.add(sb);
  const st = sm('#8a7f70', 0.9), ab = new THREE.Group(); ab.position.set(710, 92, -510); ab.rotation.y = -0.1;
  const aDeck = mk(bg(165, 5, 15), rd, 0, 14, 0); aDeck.castShadow = aDeck.receiveShadow = true; ab.add(aDeck);
  for (const s of [-1, 1]) { const pier = mk(bg(16, 86, 17), st, s * 71, -29, 0); pier.castShadow = true; ab.add(mk(bg(165, 2.2, 1.2), st, 0, 17.5, s * 7.2), pier); }
  ab.add(mk(new THREE.TorusGeometry(59, 4.5, 8, 20, Math.PI), st, 0, -42, 0)); group.add(ab); return group;
}
function buildRescueCamp() {
  const group = new THREE.Group(), cx = 620, cz = -340, tMat = sm('#f05a1a', 0.72), cMat = sm('#d4a359', 0.85);
  group.position.set(cx, getTerrainHeight(cx, cz), cz);
  for (const [tx, tz, ry] of [[-7, -4, 0.3], [7, 5, -0.4]]) { const tent = mk(cog(4.5, 4.2, 4), tMat, tx, 2.0, tz); tent.rotation.y = ry; tent.castShadow = true; group.add(tent); }
  group.add(mk(bg(3.2, 1.8, 2.2), cMat, 4, 0.9, -5), mk(cg(1.1, 1.4, 0.8, 10), bm('#ff7324'), 0, 0.4, 0));
  const smokeGeo = sg(4.6), puffs = [];
  for (let p = 0; p < 6; p++) { const pMat = bm(p % 2 === 0 ? '#ff7c2e' : '#ffab66', { transparent: true, opacity: 0.56, depthWrite: false }), puff = mk(smokeGeo, pMat, 0, 4 + p * 10, 0); group.add(puff); puffs.push({ mesh: puff, mat: pMat, offset: p / 6 }); }
  return { group, puffs };
}

function createSkyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uSunDir: { value: SUN_DIR } },
    vertexShader: `varying vec3 vDir;void main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader: `uniform vec3 uSunDir;varying vec3 vDir;void main(){vec3 d=normalize(vDir);float y=clamp(d.y,-0.25,1.0),sunAz=pow(max(dot(normalize(vec3(d.x,0.0,d.z)),normalize(vec3(uSunDir.x,0.0,uSunDir.z))),0.0),2.6);vec3 horizon=mix(mix(vec3(0.68,0.64,0.72),vec3(1.0,0.73,0.42),sunAz),vec3(0.90,0.52,0.33),sunAz*0.42),col=mix(horizon,vec3(0.141,0.337,0.580),smoothstep(0.0,0.28,y));col=mix(col,vec3(0.045,0.165,0.365),smoothstep(0.22,0.88,y));if(y<0.0)col=mix(horizon,vec3(0.32,0.36,0.46),smoothstep(0.0,-0.25,y));float mu=max(dot(d,uSunDir),0.0),sunDisc=smoothstep(0.99945,0.99982,mu),limb=mix(0.75,1.0,smoothstep(0.9995,0.99988,mu));col+=vec3(1.0,0.72,0.38)*(pow(mu,5.5)*0.55)+vec3(1.0,0.86,0.62)*(pow(mu,48.0)*0.82);col=mix(col,vec3(1.0,0.96,0.86)*2.5*limb,sunDisc);gl_FragColor=vec4(col,1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
  });
}

function buildSkyEnvScene() {
  const e = new THREE.Scene();
  e.add(mk(sg(2000, 24, 16), createSkyMaterial()), mk(new THREE.SphereGeometry(1900, 16, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), bm('#5c5856', { side: THREE.BackSide })));
  return e;
}

function buildCumulusClouds() {
  const { Group, ShaderMaterial, DoubleSide, BufferAttribute } = THREE, group = new Group(), clouds = [];
  const cloudMat = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uTime: { value: 0 }, uSunDir: { value: SUN_DIR } },
    vertexShader: `attribute float aSeed;varying vec2 vUv;varying float vSeed;varying vec3 vP;void main(){vUv=uv;vSeed=aSeed;vec3 c=(modelMatrix*vec4(0.0,0.0,0.0,1.0)).xyz,tc=normalize(cameraPosition-c),r=normalize(cross(vec3(0.0,1.0,0.0),tc)),u=cross(tc,r);float sx=length(vec3(modelMatrix[0][0],modelMatrix[0][1],modelMatrix[0][2])),sy=length(vec3(modelMatrix[1][0],modelMatrix[1][1],modelMatrix[1][2]));vP=c+r*(position.x*sx)+u*(position.y*sy);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0);}`,
    fragmentShader: `uniform float uTime;uniform vec3 uSunDir;varying vec2 vUv;varying float vSeed;varying vec3 vP;vec2 h22(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h22(i).x,h22(i+vec2(1,0)).x,f.x),mix(h22(i+vec2(0,1)).x,h22(i+vec2(1,1)).x,f.x),f.y);}float wo(vec2 p){vec2 n=floor(p),f=fract(p);float m=1.0;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(float(i),float(j));m=min(m,length(g+h22(n+g)-f));}return 1.0-clamp(m,0.0,1.0);}${AERIAL_GLSL}void main(){vec2 p=vUv*2.0-1.0,q=vec2(p.x*0.9,(p.y+0.14)*1.16),uv=vUv*3.8+vec2(vSeed*7.3+uTime*0.012,vSeed*3.1);float fn=vn(uv)*0.6+vn(uv*2.1)*0.4,we=wo(uv*1.85)*0.55+wo(uv*3.7)*0.45,dn=smoothstep(0.95,0.18,length(q)+(fn-0.45)*0.48-(we-0.4)*0.34)*smoothstep(-0.78,-0.30,p.y);if(dn<0.02)discard;vec3 col=mix(vec3(0.30,0.32,0.42),vec3(1.0,0.95,0.86),smoothstep(-0.46,0.58,p.y+(fn-0.45)*0.25));float mu=max(dot(normalize(vP-cameraPosition),uSunDir),0.0);col+=vec3(1.0,0.74,0.38)*clamp(pow(mu,4.2)*(1.0-dn*0.68)+pow(mu,16.0)*0.42,0.0,1.05);col=mix(col,applyAerial(col,vP,uSunDir),0.65);gl_FragColor=vec4(col,clamp(dn*0.94,0.0,0.95));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
  });
  const hero = [[-160, 310, -820], [40, 360, -540], [260, 330, -240], [480, 410, -680], [660, 380, -40], [790, 450, -390], [430, 410, -980], [640, 460, -760], [880, 430, -520], [1040, 510, -890], [1180, 480, -310], [1260, 535, -60]];
  for (let i = 0; i < 52; i++) {
    const bank = new Group(); let x, y, z;
    if (i < hero.length) [x, y, z] = hero[i];
    else { const a = (i / 52) * Math.PI * 2 * 3.1, r = 480 + ((i * 223) % 3400); x = Math.cos(a) * r; z = Math.sin(a) * r - 550; y = 360 + ((i * 89) % 360); }
    bank.position.set(x, y, z);
    for (let l = 0; l < 3; l++) { const geo = pg(1, 1); geo.setAttribute('aSeed', new BufferAttribute(new Float32Array(4).fill((i * 0.37 + l * 0.19) % 10), 1)); const w = 190 + ((i * 29 + l * 43) % 140), q = mk(geo, cloudMat, (l - 1) * w * 0.34, (l % 2) * 18, (l - 1) * 14); q.scale.set(w, w * (0.48 + (l % 2) * 0.12), 1); bank.add(q); }
    group.add(bank); clouds.push({ group: bank, baseX: x, speed: 3.2 + (i % 5) * 0.9 });
  }
  const cirrusMat = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uTime: { value: 0 }, uSunDir: { value: SUN_DIR } },
    vertexShader: `varying vec2 vUv;varying vec3 vP;varying float vD;void main(){vUv=uv;vec4 wp=modelMatrix*vec4(position,1.0);vP=wp.xyz;vD=length(cameraPosition-wp.xyz);gl_Position=projectionMatrix*viewMatrix*wp;}`,
    fragmentShader: `uniform float uTime;uniform vec3 uSunDir;varying vec2 vUv;varying vec3 vP;varying float vD;float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}${AERIAL_GLSL}void main(){vec2 uv=vUv*vec2(7.0,18.0)+vec2(uTime*0.004,uTime*0.002);float n=vn(uv)*0.55+vn(uv*2.2)*0.3+vn(uv*4.6)*0.15;gl_FragColor=vec4(applyAerial(vec3(1.0,0.88,0.74),vP,uSunDir),smoothstep(0.56,0.84,n)*smoothstep(11000.0,3500.0,vD)*0.30);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
  });
  const cirrus = mk(pg(20000, 20000), cirrusMat, 0, 1350, 0); cirrus.rotation.x = Math.PI / 2; group.add(cirrus);
  return { group, clouds, cloudMat, cirrusMat };
}
function buildSpectralOcean(waterTex) {
  const { BufferAttribute, ShaderMaterial } = THREE, geom = pg(24000, 24000, 180, 180); geom.rotateX(-Math.PI / 2);
  const pos = geom.attributes.position, tY = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i); tY[i] = (Math.abs(x) < 3650 && Math.abs(z) < 3650) ? getTerrainHeight(x, z) : -28; }
  geom.setAttribute('aTerrainY', new BufferAttribute(tY, 1));
  const mat = new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSunDir: { value: SUN_DIR }, uWT: { value: ensureRepeatTex(waterTex, 128, 185, 200) } },
    vertexShader: `attribute float aTerrainY;uniform float uTime;varying vec3 vP;varying float vTY,vD;void main(){vec3 p=position;p.y+=sin(p.x*0.018+uTime*0.9)*cos(p.z*0.014+uTime*0.7)*0.42+sin(p.x*0.036-p.z*0.029+uTime*1.3)*0.22;vec4 wp=modelMatrix*vec4(p,1.0);vP=wp.xyz;vTY=aTerrainY;vD=length(cameraPosition-wp.xyz);gl_Position=projectionMatrix*viewMatrix*wp;}`,
    fragmentShader: `uniform float uTime;uniform vec3 uSunDir;uniform sampler2D uWT;varying vec3 vP;varying float vTY,vD;vec3 wN(vec2 p,float t){float dx=cos(p.x*0.055+p.y*0.021+t*1.2)*0.048+cos(p.x*0.13-p.y*0.09+t*1.8)*0.032+sin(p.x*0.31+p.y*0.24+t*2.5)*0.022+cos(p.x*0.68-p.y*0.55-t*3.1)*0.014+sin(p.x*1.45+p.y*1.15+t*3.8)*0.009,dz=sin(p.y*0.052-p.x*0.018+t*1.0)*0.045+cos(p.y*0.14+p.x*0.07-t*1.6)*0.032+cos(p.y*0.33-p.x*0.22+t*2.3)*0.022+sin(p.y*0.71+p.x*0.49+t*2.9)*0.014+cos(p.y*1.50-p.x*1.10-t*3.5)*0.009,a=1.0/(1.0+vD*0.00045);return normalize(vec3(-dx*a,1.0,-dz*a));}${AERIAL_GLSL}void main(){vec3 N=wN(vP.xz,uTime),V=normalize(cameraPosition-vP);float fres=0.02+0.98*pow(1.0-clamp(dot(N,V),0.0,1.0),5.0),shal=smoothstep(-16.0,-0.5,vTY);vec3 cA=texture2D(uWT,vP.xz*0.024+vec2(uTime*0.025,-uTime*0.018)).rgb,cB=texture2D(uWT,vP.xz*0.052-vec2(uTime*0.02,uTime*0.03)).rgb;float caust=pow(clamp(dot(cA*cB*2.2,vec3(0.333)),0.0,1.4),1.6);vec3 wBody=mix(vec3(0.024,0.145,0.260),vec3(0.09,0.58,0.58)+vec3(0.18,0.42,0.36)*caust,shal),R=reflect(-V,N),skyH=mix(vec3(0.56,0.62,0.74),vec3(0.98,0.68,0.38),pow(max(dot(R,uSunDir),0.0),3.5)),col=mix(wBody,mix(skyH,vec3(0.14,0.34,0.58),smoothstep(0.0,0.55,clamp(R.y,0.0,1.0))),fres*0.84);float ndh=max(dot(N,normalize(uSunDir+V)),0.0);col+=vec3(1.0,0.84,0.52)*(pow(ndh,320.0)*3.5+pow(ndh,42.0)*0.44);float shore=1.0-smoothstep(0.0,4.8,abs(vTY)),surf=sin(vTY*2.6-uTime*2.8+sin(vP.x*0.05)*2.0)*0.5+0.5;col=mix(col,vec3(0.96,0.97,0.99),shore*smoothstep(0.45,0.85,surf)*0.82);gl_FragColor=vec4(applyAerial(col,vP,uSunDir),1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
  });
  const mesh = mk(geom, mat); return { mesh, mat };
}

function buildThermalColumns() {
  const group = new THREE.Group(), thermalMeshes = [], ribGeo = pg(5.5, 44, 1, 6);
  for (const t of THERMALS) {
    const col = new THREE.Group(); col.position.set(t.x, 0, t.z);
    const baseY = Math.max(10, getTerrainHeight(t.x, t.z) + 12), maxLift = Math.min(180, (t.topY - baseY) * 0.35), ribbons = [];
    for (let r = 0; r < 4; r++) { const ang = (r / 4) * Math.PI * 2, mesh = mk(ribGeo, bm(r % 2 === 0 ? '#a8f0ff' : '#ffe3a3', { transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }), Math.cos(ang) * 22, baseY + 24, Math.sin(ang) * 22); mesh.rotation.y = ang; col.add(mesh); ribbons.push({ mesh, phase: r / 4, angle: ang, baseY, maxLift }); }
    group.add(col); thermalMeshes.push(ribbons);
  }
  return { group, thermalMeshes };
}
