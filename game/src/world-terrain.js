import * as THREE from '../vendor/three.module.min.js';

const { Mesh, Group, Scene, Color, Vector3, Object3D, FogExp2, DataTexture, BufferAttribute, CanvasTexture, ShaderMaterial, MeshStandardMaterial: SM, MeshBasicMaterial: BM, InstancedMesh: IM, BoxGeometry: BG, CylinderGeometry: CG, PlaneGeometry: PG, SphereGeometry: SG, ConeGeometry: CoG, TorusGeometry: TG, RingGeometry: RG, OctahedronGeometry: OG, HemisphereLight, DirectionalLight, RepeatWrapping, DoubleSide, BackSide, RGBAFormat, SRGBColorSpace } = THREE;

const SUN_DIR = new Vector3(0.56, 0.28, -0.78).normalize();
const FOG_COLOR = '#9ab8d4';
const FOG_DENSITY = 0.000028;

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

export function getTerrainHeight(x, z) {
  const macro = fbm(x * 0.00038 + 4.1, z * 0.00038 - 2.3, 4);
  const detail = fbm(x * 0.0018 - 1.7, z * 0.0018 + 3.4, 4);
  const ridges = ridgedFbm(x * 0.00072 + 9.2, z * 0.00072 + 1.1, 4);
  const east = smoothstep(200, 2100, x) * 260, north = smoothstep(-400, -2600, z) * 140;
  const west = smoothstep(-700, -2600, x) * smoothstep(-100, -1800, z) * 210;
  let h = 42 + macro * 105 + detail * 24 + Math.pow(ridges, 1.75) * 240 + (east + north + west) * (0.45 + 0.55 * ridges);

  const fjordX = -420 + Math.sin(z * 0.0016) * 320 + Math.cos(z * 0.0007) * 180;
  h -= (1 - smoothstep(140, 620, Math.abs(x - fjordX))) * 145;
  h -= (1 - smoothstep(320, 1150, Math.hypot(x + 120, z + 2100))) * 130;
  h -= smoothstep(950, 2200, z) * 110;

  if (x > 250 && x < 1200 && z < 350 && z > -950) {
    const distAxis = Math.abs(x - (725 + Math.sin(z * 0.0075) * 65));
    const zInGorge = smoothstep(320, 80, z) * smoothstep(-920, -680, z);
    const wall = 1 - smoothstep(46, 210, distAxis);
    const rim = (1 - smoothstep(150, 340, distAxis)) * smoothstep(70, 180, distAxis) * 95 * zInGorge;
    h = h + rim - wall * zInGorge * Math.max(0, h - 16);
  }

  for (let i = 0; i < RUNWAYS.length; i++) {
    const rw = RUNWAYS[i], sH = Math.sin(rw.headingRad), cH = Math.cos(rw.headingRad), dx = x - rw.x, dz = z - rw.z;
    const along = Math.abs(dx * sH - dz * cH), across = Math.abs(dx * cH + dz * sH);
    const fL = rw.length * 0.5 + 90, fW = rw.width * 0.5 + 22, dOut = Math.hypot(Math.max(0, along - fL), Math.max(0, across - fW));
    if (dOut < 135) { const w = cosineBlend(dOut / 135); h = h * (1 - w) + rw.y * w; }
    if (along >= fL && along < fL + 1650) {
      const tA = (along - fL) / 1650, hW = 55 + 325 * tA;
      if (across < hW) {
        const w = (across <= 55 ? 1 : cosineBlend((across - 55) / (hW - 55))) * (tA <= 0.72 ? 1 : cosineBlend((tA - 0.72) / 0.28)) * Math.min(1, (along - fL) / 55);
        const ceil = rw.y - 10 - (along - fL) * 0.055;
        if (h > ceil) h = h * (1 - w) + ceil * w;
      }
    }
  }
  return Math.max(-48, Math.min(540, h));
}

function getSlope(x, z) {
  const y0 = getTerrainHeight(x, z);
  return Math.hypot(getTerrainHeight(x + 4, z) - y0, getTerrainHeight(x, z + 4) - y0) / 4;
}

function ensureRepeatTex(tex, r = 128, g = 128, b = 128) {
  if (tex) { tex.wrapS = tex.wrapT = RepeatWrapping; return tex; }
  const dt = new DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, RGBAFormat);
  dt.wrapS = dt.wrapT = RepeatWrapping; dt.needsUpdate = true;
  return dt;
}

const AERIAL_GLSL = `vec3 applyAerial(vec3 c,vec3 wp,vec3 sd){vec3 vv=wp-cameraPosition;float d=length(vv);vec3 r=vv/max(d,1e-4);float mu=max(dot(r,sd),0.0),mie=pow(mu,5.5)*0.72+pow(mu,24.0)*0.42;vec3 aw=mix(vec3(0.42,0.56,0.78),vec3(0.26,0.38,0.64),smoothstep(0.0,0.32,max(r.y,0.0)));float f=1.0-exp(-d*0.00011*(0.45+0.55*exp(-max(wp.y,0.0)*0.00075)));return mix(c,mix(aw,vec3(0.96,0.70,0.40),clamp(mie,0.0,1.0)),clamp(f,0.0,0.90));}`;

function createTerrainMaterial(terrainTex) {
  return new ShaderMaterial({
    uniforms: { uSunDir: { value: SUN_DIR }, uTerrainTex: { value: ensureRepeatTex(terrainTex, 140, 140, 140) } },
    vertexShader: `varying vec3 vWorldPos,vWorldNormal;void main(){vec4 wp=modelMatrix*vec4(position,1.0);vWorldPos=wp.xyz;vWorldNormal=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*wp;}`,
    fragmentShader: `uniform vec3 uSunDir;uniform sampler2D uTerrainTex;varying vec3 vWorldPos,vWorldNormal;
float hash3(vec3 p){p=fract(p*0.3183099+0.1)*17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm3(vec3 p){float v=0.0,a=0.5;for(int i=0;i<3;i++){v+=a*noise3(p);p*=2.07;a*=0.5;}return v;}
float triStrata(vec3 p,vec3 n){vec3 w=abs(n);w/=w.x+w.y+w.z+0.0001;return fbm3(vec3(p.z*0.028,p.y*0.095,p.x*0.01))*w.x+fbm3(vec3(p.x*0.022,p.z*0.022,1.3))*w.y+fbm3(vec3(p.x*0.028,p.y*0.095,p.z*0.01))*w.z;}
${AERIAL_GLSL}
void main(){
vec3 N=normalize(vWorldNormal);float y=vWorldPos.y,slope=1.0-max(0.0,N.y);
float macro=fbm3(vWorldPos*0.0035),micro=fbm3(vWorldPos*0.035),strata=triStrata(vWorldPos,N);
vec3 tw=pow(abs(N),vec3(3.0));tw/=tw.x+tw.y+tw.z+0.0001;
vec3 tA=texture2D(uTerrainTex,vWorldPos.zy*0.012).rgb*tw.x+texture2D(uTerrainTex,vWorldPos.xz*0.012).rgb*tw.y+texture2D(uTerrainTex,vWorldPos.xy*0.012).rgb*tw.z;
vec3 tB=texture2D(uTerrainTex,vWorldPos.zy*0.048).rgb*tw.x+texture2D(uTerrainTex,vWorldPos.xz*0.048).rgb*tw.y+texture2D(uTerrainTex,vWorldPos.xy*0.048).rgb*tw.z;
float texV=dot(tA*0.62+tB*0.38,vec3(0.3333)),hBump=(strata*0.65+texV*0.35)*(0.45+1.55*smoothstep(0.16,0.44,slope));
vec3 dpdx=dFdx(vWorldPos),dpdy=dFdy(vWorldPos),r1=cross(dpdy,N),r2=cross(N,dpdx);float det=dot(dpdx,r1);
vec3 pN=normalize(abs(det)>1e-8?N*abs(det)-sign(det)*(dFdx(hBump)*r1+dFdy(hBump)*r2)*0.38:N);
vec3 albedo=mix(vec3(0.24,0.20,0.16),vec3(0.80,0.72,0.54),smoothstep(1.6,3.2,y));
albedo=mix(albedo,mix(vec3(0.20,0.38,0.15),vec3(0.42,0.56,0.25),clamp(macro*0.6+texV*0.6,0.0,1.0)),smoothstep(6.0,12.5,y));
albedo=mix(albedo,mix(vec3(0.10,0.22,0.12),vec3(0.25,0.40,0.21),clamp(micro*1.2+texV*0.35-0.15,0.0,1.0)),smoothstep(40.0,130.0,y)*(0.55+0.45*macro));
albedo=mix(albedo,mix(vec3(0.21,0.21,0.23),vec3(0.56,0.53,0.49),clamp(strata*1.55+texV*0.35-0.42+sin(vWorldPos.y*0.26+strata*5.0)*0.11,0.0,1.0)),smoothstep(0.22,0.35,slope));
float snowM=smoothstep(225.0,315.0,y+(macro-0.5)*18.0)*(1.0-smoothstep(0.27,0.36,slope));
albedo=mix(albedo,vec3(0.95,0.97,1.0),snowM);
vec3 skyAmb=mix(mix(vec3(0.20,0.24,0.32),vec3(0.36,0.54,0.80),pN.y*0.5+0.5),vec3(0.48,0.66,0.90),snowM*0.45);
vec3 lit=albedo*(vec3(1.22,1.00,0.78)*max(dot(pN,uSunDir),0.0)+skyAmb*0.88)*(0.82+0.34*texV);
gl_FragColor=vec4(applyAerial(lit,vWorldPos,uSunDir),1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
}

function buildTerrainMesh(terrainTex) {
  const group = new Group(), mat = createTerrainMaterial(terrainTex), geom = new PG(7200, 7200, 300, 300);
  geom.rotateX(-Math.PI / 2); const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, getTerrainHeight(pos.getX(i), pos.getZ(i)));
  geom.computeVertexNormals(); const main = new Mesh(geom, mat); main.receiveShadow = main.castShadow = true; group.add(main);
  const skirt = new PG(24000, 24000, 128, 128); skirt.rotateX(-Math.PI / 2); const sp = skirt.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i), z = sp.getZ(i), m = Math.max(Math.abs(x), Math.abs(z));
    if (m < 3520) sp.setY(i, -26);
    else {
      const e = smoothstep(3520, 4400, m), r = ridgedFbm(x * 0.00035 + 3.7, z * 0.00035 - 1.9, 3);
      const ne = smoothstep(-2000, 5000, x) * smoothstep(2000, -5000, z), nw = smoothstep(-1500, -6500, x) * smoothstep(1000, -5500, z);
      sp.setY(i, -26 * (1 - e) + (-22 + (ne * 290 + nw * 240 + 70) * Math.pow(r, 1.4)) * e);
    }
  }
  skirt.computeVertexNormals(); group.add(new Mesh(skirt, mat)); return group;
}

function buildInstancedConifers() {
  const max = 2800;
  const tG = new CG(0.42, 0.72, 4.6, 6); tG.translate(0, 2.3, 0);
  const lG = new CoG(4.1, 9.6, 7); lG.translate(0, 8.2, 0);
  const uG = new CoG(2.9, 8.4, 7); uG.translate(0, 13.4, 0);
  const trunks = new IM(tG, new SM({ color: '#4a3525', roughness: 0.92 }), max);
  const lows = new IM(lG, new SM({ color: '#2f6f3b', emissive: '#0c1f11', emissiveIntensity: 0.4, roughness: 0.84 }), max);
  const tops = new IM(uG, new SM({ color: '#398045', emissive: '#0e2413', emissiveIntensity: 0.42, roughness: 0.82 }), max);
  trunks.castShadow = lows.castShadow = tops.castShadow = lows.receiveShadow = tops.receiveShadow = true;
  const d = new Object3D(), c = new Color();
  let p = 0;
  for (let i = 0; i < 16000 && p < max; i++) {
    const x = (hash2D(i * 1.37, 19.3) - 0.5) * 5800, z = (hash2D(i * 2.91, 73.1) - 0.5) * 5800;
    if (RUNWAYS.some((rw) => Math.hypot(x - rw.x, z - rw.z) < 395)) continue;
    if (valueNoise2D(x * 0.0028 + 3.1, z * 0.0028 - 1.7) < 0.34 && hash2D(i, 41.2) > 0.35) continue;
    const y = getTerrainHeight(x, z);
    if (y < 10 || y > 175 || getSlope(x, z) > 0.36) continue;
    const s = 0.82 + hash2D(i, 5.7) * 0.62, sy = s * (0.94 + hash2D(i, 3.1) * 0.25);
    setXform(d, x, y - 0.4, z, 0, hash2D(i, 11.1) * Math.PI * 2, 0, s, sy, s);
    trunks.setMatrixAt(p, d.matrix); lows.setMatrixAt(p, d.matrix); tops.setMatrixAt(p, d.matrix);
    const h = 0.33 + (hash2D(i, 9.2) - 0.5) * 0.07, sat = 0.4 + hash2D(i, 6.1) * 0.22, lit = 0.26 + hash2D(i, 4.4) * 0.16;
    lows.setColorAt(p, c.setHSL(h, sat, lit)); tops.setColorAt(p, c.setHSL(h + 0.01, sat, lit + 0.05));
    p++;
  }
  finIM(trunks, p); finIM(lows, p); finIM(tops, p);
  const g = new Group(); g.add(trunks, lows, tops); return g;
}

function buildGraniteCrags() {
  const count = 140, geo = new CG(0.56, 1.0, 1.0, 7, 3), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    const j = 0.84 + 0.32 * hash2D(Math.round(px * 10 + py * 7), Math.round(pz * 10 + py * 13));
    pos.setXYZ(i, px * j, py > 0.3 ? py * 0.92 : py, pz * j);
  }
  geo.computeVertexNormals();
  const mesh = new IM(geo, new SM({ color: '#b5afa6', emissive: '#22262e', emissiveIntensity: 0.34, roughness: 0.9, metalness: 0.04, flatShading: true }), count);
  mesh.castShadow = true; mesh.receiveShadow = false;
  const d = new Object3D(), c = new Color();
  let p = 0;
  for (let i = 0; i < 4500 && p < count; i++) {
    const inG = i % 3 === 0, x = inG ? 280 + hash2D(i, 1.9) * 890 : (hash2D(i, 2.3) - 0.5) * 4400, z = inG ? -920 + hash2D(i, 4.7) * 1240 : (hash2D(i, 6.1) - 0.5) * 4800;
    if (RUNWAYS.some((rw) => Math.hypot(x - rw.x, z - rw.z) < 350)) continue;
    const y = getTerrainHeight(x, z), sl = getSlope(x, z);
    if (!((y > -7 && y < 14 && sl > 0.10) || (inG && y > 12 && y < 185 && sl > 0.24))) continue;
    const w = 8 + hash2D(i, 8.3) * 14, h = 14 + hash2D(i, 9.7) * 32;
    setXform(d, x, y + h * 0.28 - 2.5, z, (hash2D(i, 3.3) - 0.5) * 0.2, hash2D(i, 5.5) * Math.PI * 2, (hash2D(i, 7.7) - 0.5) * 0.2, w, h, w * (0.75 + hash2D(i, 1.4) * 0.5));
    mesh.setMatrixAt(p, d.matrix);
    mesh.setColorAt(p, c.setHSL(0.08, 0.08 + hash2D(i, 2.9) * 0.06, 0.56 + hash2D(i, 4.1) * 0.16));
    p++;
  }
  finIM(mesh, p); return mesh;
}

function buildHarborTownsAndFleet() {
  const group = new Group(), hCap = 65, bCap = 22;
  const wallGeo = new BG(9.5, 6.2, 12.5); wallGeo.translate(0, 3.1, 0);
  const roofGeo = new CG(6.2, 6.2, 13.4, 3);
  roofGeo.rotateZ(Math.PI / 2); roofGeo.rotateY(Math.PI / 2); roofGeo.scale(1, 0.65, 1); roofGeo.translate(0, 7.9, 0);
  const walls = new IM(wallGeo, new SM({ color: '#ffffff', emissive: '#2e2a25', emissiveIntensity: 0.36, roughness: 0.85 }), hCap);
  const roofs = new IM(roofGeo, new SM({ color: '#ffffff', emissive: '#281814', emissiveIntensity: 0.32, roughness: 0.78 }), hCap);
  walls.castShadow = roofs.castShadow = true; walls.receiveShadow = roofs.receiveShadow = false;
  const wPal = ['#efe6d2', '#e0b36a', '#c9884b', '#d9ceb8', '#b8623d'], rPal = ['#b44932', '#993a28', '#3c4652', '#49535e'];
  const clus = [{ cx: -320, cz: 320, r: 290 }, { cx: -260, cz: -140, r: 260 }, { cx: -120, cz: -1820, r: 340 }];
  const d = new Object3D(), c = new Color();
  let hp = 0;
  for (let i = 0; i < 2400 && hp < hCap; i++) {
    const cl = clus[i % clus.length], ang = hash2D(i, 12.1) * Math.PI * 2, rad = 30 + hash2D(i, 15.7) * cl.r;
    const x = cl.cx + Math.cos(ang) * rad, z = cl.cz + Math.sin(ang) * rad;
    if (RUNWAYS.some((rw) => Math.hypot(x - rw.x, z - rw.z) < 380)) continue;
    const y = getTerrainHeight(x, z);
    if (y < 2.2 || y > 34 || getSlope(x, z) > 0.24) continue;
    const sc = 0.8 + hash2D(i, 18.4) * 0.55;
    setXform(d, x, y - 0.5, z, 0, hash2D(i, 21.3) * Math.PI * 2, 0, sc, sc * (0.85 + hash2D(i, 24.2) * 0.4), sc);
    walls.setMatrixAt(hp, d.matrix); roofs.setMatrixAt(hp, d.matrix);
    walls.setColorAt(hp, c.set(wPal[hp % wPal.length])); roofs.setColorAt(hp, c.set(rPal[hp % rPal.length]));
    hp++;
  }
  finIM(walls, hp); finIM(roofs, hp); group.add(walls, roofs);

  const hG = new BG(3.2, 1.5, 11); hG.translate(0, 0.55, 0);
  const sG = new CoG(3.4, 11.5, 3); sG.scale(0.18, 1, 1); sG.translate(0, 7.2, -0.5);
  const wG = new PG(7, 22); wG.rotateX(-Math.PI / 2); wG.translate(0, 0.18, 12.5);
  const hulls = new IM(hG, new SM({ color: '#d8dadf', roughness: 0.65 }), bCap);
  const sails = new IM(sG, new SM({ color: '#f7f4ec', roughness: 0.72 }), bCap);
  const wakes = new IM(wG, new BM({ color: '#dff4ff', transparent: true, opacity: 0.34, depthWrite: false }), bCap);
  hulls.castShadow = sails.castShadow = true;

  const bZones = [{ cx: -420, cz: 50, r: 480 }, { cx: -120, cz: -2060, r: 580 }];
  let bp = 0;
  for (let i = 0; i < 1200 && bp < bCap; i++) {
    const bz = bZones[i % bZones.length], ang = hash2D(i, 31.1) * Math.PI * 2, rad = 40 + hash2D(i, 35.9) * bz.r, x = bz.cx + Math.cos(ang) * rad, z = bz.cz + Math.sin(ang) * rad;
    if (getTerrainHeight(x, z) > -3.5) continue;
    const sc = 0.85 + hash2D(i, 38.2) * 0.5;
    setXform(d, x, 0, z, 0, hash2D(i, 40.7) * Math.PI * 2, 0, sc, sc, sc);
    hulls.setMatrixAt(bp, d.matrix); sails.setMatrixAt(bp, d.matrix); wakes.setMatrixAt(bp, d.matrix);
    hulls.setColorAt(bp, c.set(bp % 3 === 0 ? '#2b4560' : '#ece9e1')); sails.setColorAt(bp, c.set(bp % 4 === 0 ? '#f0b65a' : '#fbf9f3'));
    bp++;
  }
  finIM(hulls, bp); finIM(sails, bp); wakes.count = bp; wakes.instanceMatrix.needsUpdate = true;
  group.add(hulls, sails, wakes); return group;
}

function mk(g, m, x = 0, y = 0, z = 0) { const o = new Mesh(g, m); o.position.set(x, y, z); return o; }
function setXform(d, x, y, z, rx, ry, rz, sx, sy, sz) { d.position.set(x, y, z); d.rotation.set(rx, ry, rz); d.scale.set(sx, sy, sz); d.updateMatrix(); }
function finIM(im, n) { im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }

function buildLighthouse() {
  let bx = -360, bz = -260, by = getTerrainHeight(bx, bz);
  if (by < 6 || by > 48) {
    for (let r = 40; r <= 520; r += 40) for (let a = 0; a < 16; a++) {
      const tx = -220 + Math.cos((a / 16) * Math.PI * 2) * r, tz = 180 + Math.sin((a / 16) * Math.PI * 2) * r, ty = getTerrainHeight(tx, tz);
      if (ty >= 8 && ty <= 36) { bx = tx; bz = tz; by = ty; r = 999; break; }
    }
  }
  const g = new Group(); g.position.set(bx, by - 1.5, bz);
  g.add(mk(new CG(6.5, 8.2, 6, 12), new SM({ color: '#5c6066', roughness: 0.9 }), 0, 3, 0));
  const wMat = new SM({ color: '#f3f1ea', roughness: 0.65 }), rMat = new SM({ color: '#c9382b', roughness: 0.65 });
  for (let i = 0; i < 4; i++) {
    const seg = mk(new CG(4.6 - i * 0.45, 5.05 - i * 0.45, 6.5, 14), i % 2 === 0 ? wMat : rMat, 0, 9.25 + i * 6.5, 0);
    seg.castShadow = true; g.add(seg);
  }
  g.add(mk(new CG(3, 3, 3.6, 12), new BM({ color: '#fff3b8' }), 0, 33.8, 0), mk(new CoG(3.6, 2.8, 12), rMat, 0, 37, 0));
  return g;
}

function makeRwyNumTex(txt) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'); x.fillStyle = '#f3f5f8'; x.font = 'bold 78px sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 64, 68);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}

function buildRunwayComplex(rwy) {
  const group = new Group(); group.position.set(rwy.x, rwy.y, rwy.z); group.rotation.y = -rwy.headingRad;
  const beacons = [], windsocks = [], papiBoxes = [];
  const pad = mk(new BG(rwy.width + 18, 8, rwy.length + 120), new SM({ color: '#4c5258', roughness: 0.92 }), 0, -4.05, 0); pad.receiveShadow = true;
  const deck = mk(new BG(rwy.width, 0.35, rwy.length), new SM({ color: '#24282e', roughness: 0.85 }), 0, 0.05, 0); deck.receiveShadow = true;
  group.add(pad, deck);

  const wMat = new BM({ color: '#f3f5f8' }), sGeo = new PG(1.5, 18), kGeo = new PG(1.9, 16);
  for (let z = -rwy.length * 0.42; z <= rwy.length * 0.42; z += 34) {
    const d = mk(sGeo, wMat, 0, 0.24, z); d.rotation.x = -Math.PI / 2; group.add(d);
  }
  for (const s of [-1, 1]) {
    const zP = s * (rwy.length * 0.5 - 16);
    for (let x = -rwy.width * 0.38; x <= rwy.width * 0.38; x += 4.2) {
      const k = mk(kGeo, wMat, x, 0.24, zP); k.rotation.x = -Math.PI / 2; group.add(k);
    }
  }
  const eGeo = new SG(0.45, 8, 8), eMat = new BM({ color: '#ffe599' }), gMat = new BM({ color: '#45ff88' }), rMat = new BM({ color: '#ff4b4b' });
  for (let z = -rwy.length * 0.48; z <= rwy.length * 0.48; z += 36) for (const side of [-1, 1]) group.add(mk(eGeo, eMat, side * (rwy.width * 0.5 + 1.2), 0.45, z));
  for (let x = -rwy.width * 0.44; x <= rwy.width * 0.44; x += 6) group.add(mk(eGeo, gMat, x, 0.45, rwy.length * 0.5 + 1.2), mk(eGeo, rMat, x, 0.45, -rwy.length * 0.5 - 1.2));

  const rNum = (rwy.code || '09').replace(/\D/g, '').padStart(2, '0'), opp = String(((parseInt(rNum, 10) + 17) % 36) + 1).padStart(2, '0');
  const nGeo = new PG(14, 14), nA = mk(nGeo, new BM({ map: makeRwyNumTex(rNum), transparent: true, depthWrite: false }), 0, 0.25, rwy.length * 0.5 - 38), nB = mk(nGeo, new BM({ map: makeRwyNumTex(opp), transparent: true, depthWrite: false }), 0, 0.25, -(rwy.length * 0.5 - 38));
  nA.rotation.x = -Math.PI / 2; nB.rotation.set(-Math.PI / 2, 0, Math.PI); group.add(nA, nB);
  const aSt = new SM({ color: '#2b3036', roughness: 0.75 }), aWh = new BM({ color: '#fff3c2' }), aPi = new BG(0.85, 28, 0.85), aBr = new BG(10, 0.45, 0.55), aWd = new BG(18, 0.45, 0.55), aLm = new SG(0.65, 8, 8);
  for (let k = 0; k < 7; k++) {
    const az = rwy.length * 0.5 + 36 + k * 42;
    group.add(mk(aPi, aSt, 0, -13.5, az), mk(k === 4 ? aWd : aBr, aSt, 0, 0.5, az));
    for (const bx of (k === 4 ? [-7.5, -4, 0, 4, 7.5] : [-3.5, 0, 3.5])) group.add(mk(aLm, (k < 2 && bx !== 0) ? rMat : aWh, bx, 1, az));
  }
  const pMat = new SM({ color: '#1b1f24', roughness: 0.7 });
  for (let i = 0; i < 4; i++) {
    const box = mk(new BG(1.6, 1.0, 1.2), pMat, -rwy.width * 0.5 - 7 - i * 2.5, 0.65, rwy.length * 0.34);
    const lamp = mk(new PG(1.1, 0.65), new BM({ color: i < 2 ? '#ff3b30' : '#ffffff' }), 0, 0, 0.62);
    box.add(lamp); group.add(box); papiBoxes.push({ mesh: lamp, index: i });
  }
  const tower = new Group(); tower.position.set(rwy.width * 0.5 + 26, 0, -25);
  const shaft = mk(new CG(3.2, 4.4, 22, 10), new SM({ color: '#d8d5cc', roughness: 0.75 }), 0, 11, 0); shaft.castShadow = true;
  const cab = mk(new CG(5.6, 4.2, 4.5, 10), new SM({ color: '#294866', roughness: 0.2, metalness: 0.6 }), 0, 23.5, 0);
  const roof = mk(new CoG(6, 2.2, 10), new SM({ color: '#c44b2c', roughness: 0.6 }), 0, 26.8, 0);
  const bHead = new Group(); bHead.position.y = 28.6;
  bHead.add(mk(new SG(0.9, 10, 10), new BM({ color: '#7dffb3' })));
  const bmGeo = new CoG(2.8, 16, 12, 1, true); bmGeo.rotateX(Math.PI / 2);
  bHead.add(mk(bmGeo, new BM({ color: '#9cffc4', transparent: true, opacity: 0.24, side: DoubleSide, depthWrite: false }), 0, 0, 8));
  tower.add(shaft, cab, roof, bHead); beacons.push(bHead); group.add(tower);

  const hMat = new SM({ color: '#7b8792', roughness: 0.65, metalness: 0.25 }), hRf = new SM({ color: '#b8472e', roughness: 0.7 });
  for (let h = 0; h < 2; h++) {
    const hg = new Group(); hg.position.set(rwy.width * 0.5 + 32, 0, 55 + h * 46);
    const body = mk(new BG(24, 10, 30), hMat, 0, 5, 0); body.castShadow = true;
    const arch = mk(new CG(12, 12, 30, 12, 1, false, 0, Math.PI), hRf, 0, 10, 0); arch.rotation.set(0, Math.PI / 2, Math.PI / 2);
    hg.add(body, arch); group.add(hg);
  }
  const poleG = new Group(); poleG.position.set(-rwy.width * 0.5 - 12, 0, rwy.length * 0.2);
  const sPiv = new Group(); sPiv.position.y = 8.2;
  const sock = mk(new CoG(0.65, 3.6, 10, 1, true), new SM({ color: '#ff6619', side: DoubleSide, roughness: 0.8 }), 1.8, 0, 0);
  sock.rotation.z = -Math.PI / 2; sPiv.add(sock);
  poleG.add(mk(new CG(0.18, 0.24, 8.5, 8), new SM({ color: '#e0e4e8', metalness: 0.4 }), 0, 4.25, 0), sPiv);
  windsocks.push(sPiv); group.add(poleG);
  return { group, beacons, windsocks, papiBoxes };
}

function buildCanyonBridges() {
  const group = new Group(), st = new SM({ color: '#8a7f70', roughness: 0.9 }), rd = new SM({ color: '#534f49', roughness: 0.92 });
  for (const cfg of [{ x: 725, y: 82, z: -120, span: 155, rotY: 0.08 }, { x: 710, y: 92, z: -470, span: 165, rotY: -0.1 }]) {
    const b = new Group(); b.position.set(cfg.x, cfg.y, cfg.z); b.rotation.y = cfg.rotY;
    const deck = mk(new BG(cfg.span, 5, 16), rd, 0, 14, 0); deck.castShadow = deck.receiveShadow = true; b.add(deck);
    for (const s of [-1, 1]) { const pier = mk(new BG(16, 86, 18), st, s * cfg.span * 0.43, -29, 0); pier.castShadow = true; b.add(mk(new BG(cfg.span, 2.2, 1.2), st, 0, 17.5, s * 7.4), pier); }
    b.add(mk(new TG(cfg.span * 0.36, 4.5, 8, 20, Math.PI), st, 0, -42, 0)); group.add(b);
  }
  return group;
}

function createSkyMaterial() {
  return new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false, uniforms: { uSunDir: { value: SUN_DIR } },
    vertexShader: `varying vec3 vDir;void main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader: `uniform vec3 uSunDir;varying vec3 vDir;
void main(){
vec3 d=normalize(vDir);float y=clamp(d.y,-0.25,1.0);
float sunAz=pow(max(dot(normalize(vec3(d.x,0.0,d.z)),normalize(vec3(uSunDir.x,0.0,uSunDir.z))),0.0),3.0);
vec3 horizon=mix(vec3(0.50,0.65,0.84),vec3(0.95,0.64,0.32),sunAz);
vec3 col=mix(horizon,vec3(0.130,0.415,0.725),smoothstep(0.0,0.25,y));
col=mix(col,vec3(0.035,0.145,0.380),smoothstep(0.20,0.86,y));
if(y<0.0)col=mix(horizon,vec3(0.28,0.34,0.46),smoothstep(0.0,-0.25,y));
float mu=max(dot(d,uSunDir),0.0),sunDisc=smoothstep(0.99945,0.99982,mu),limb=mix(0.75,1.0,smoothstep(0.9995,0.99988,mu));
col+=vec3(1.0,0.80,0.48)*(pow(mu,6.0)*0.46)+vec3(1.0,0.88,0.66)*(pow(mu,48.0)*0.72);
col=mix(col,vec3(1.0,0.97,0.90)*2.4*limb,sunDisc);
gl_FragColor=vec4(col,1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
}

function buildSkyEnvScene() {
  const e = new Scene();
  e.add(new Mesh(new SG(2000, 24, 16), createSkyMaterial()), new Mesh(new SG(1900, 16, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), new BM({ color: '#4c5f78', side: BackSide })));
  return e;
}

function buildCumulusClouds() {
  const group = new Group(), clouds = [];
  const cloudMat = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uTime: { value: 0 }, uSunDir: { value: SUN_DIR } },
    vertexShader: `attribute float aSeed;varying vec2 vUv;varying float vSeed;varying vec3 vWorldPos;
void main(){
vUv=uv;vSeed=aSeed;
vec3 center=(modelMatrix*vec4(0.0,0.0,0.0,1.0)).xyz,toCam=normalize(cameraPosition-center);
vec3 right=normalize(cross(vec3(0.0,1.0,0.0),toCam)),up=cross(toCam,right);
float sx=length(vec3(modelMatrix[0][0],modelMatrix[0][1],modelMatrix[0][2])),sy=length(vec3(modelMatrix[1][0],modelMatrix[1][1],modelMatrix[1][2]));
vec3 wp=center+right*(position.x*sx)+up*(position.y*sy);vWorldPos=wp;
gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.0);
}`,
    fragmentShader: `uniform float uTime;uniform vec3 uSunDir;varying vec2 vUv;varying float vSeed;varying vec3 vWorldPos;
vec2 hash22(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash22(i).x,hash22(i+vec2(1,0)).x,f.x),mix(hash22(i+vec2(0,1)).x,hash22(i+vec2(1,1)).x,f.x),f.y);}
float worley(vec2 p){vec2 n=floor(p),f=fract(p);float md=1.0;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(float(i),float(j));md=min(md,length(g+hash22(n+g)-f));}return 1.0-clamp(md,0.0,1.0);}
${AERIAL_GLSL}
void main(){
vec2 p=vUv*2.0-1.0,q=vec2(p.x*0.90,(p.y+0.14)*1.16),uvFlow=vUv*3.8+vec2(vSeed*7.3+uTime*0.012,vSeed*3.1);
float fbmN=vnoise(uvFlow)*0.6+vnoise(uvFlow*2.1)*0.4,wErode=worley(uvFlow*1.85)*0.55+worley(uvFlow*3.7)*0.45;
float density=smoothstep(0.95,0.18,length(q)+(fbmN-0.45)*0.48-(wErode-0.4)*0.34)*smoothstep(-0.78,-0.30,p.y);
if(density<0.02)discard;
vec3 col=mix(vec3(0.24,0.30,0.43),vec3(1.0,0.96,0.89),smoothstep(-0.46,0.58,p.y+(fbmN-0.45)*0.25));
float mu=max(dot(normalize(vWorldPos-cameraPosition),uSunDir),0.0);
col+=vec3(1.0,0.84,0.56)*clamp(pow(mu,5.0)*(1.0-density*0.72)+pow(mu,18.0)*0.35,0.0,0.95);
col=mix(col,applyAerial(col,vWorldPos,uSunDir),0.72);
gl_FragColor=vec4(col,clamp(density*0.94,0.0,0.95));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });

  const hero = [[-160, 310, -820], [40, 360, -540], [260, 330, -240], [480, 410, -680], [660, 380, -40], [790, 450, -390], [430, 410, -980], [640, 460, -760], [880, 430, -520], [1040, 510, -890], [1180, 480, -310], [1260, 535, -60]];
  for (let i = 0; i < 52; i++) {
    const bank = new Group();
    let x, y, z;
    if (i < hero.length) [x, y, z] = hero[i];
    else { const a = (i / 52) * Math.PI * 2 * 3.1, r = 480 + ((i * 223) % 3400); x = Math.cos(a) * r; z = Math.sin(a) * r - 550; y = 360 + ((i * 89) % 360); }
    bank.position.set(x, y, z);
    for (let l = 0; l < 3; l++) {
      const geo = new PG(1, 1); geo.setAttribute('aSeed', new BufferAttribute(new Float32Array(4).fill((i * 0.37 + l * 0.19) % 10), 1));
      const q = mk(geo, cloudMat, (l - 1) * (190 + ((i * 29 + l * 43) % 140)) * 0.34, (l % 2) * 18, (l - 1) * 14), w = 190 + ((i * 29 + l * 43) % 140);
      q.scale.set(w, w * (0.48 + (l % 2) * 0.12), 1); bank.add(q);
    }
    group.add(bank); clouds.push({ group: bank, baseX: x, speed: 3.2 + (i % 5) * 0.9 });
  }

  const cirrusMat = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uTime: { value: 0 }, uSunDir: { value: SUN_DIR } },
    vertexShader: `varying vec2 vUv;varying vec3 vWorldPos;varying float vDist;void main(){vUv=uv;vec4 wp=modelMatrix*vec4(position,1.0);vWorldPos=wp.xyz;vDist=length(cameraPosition-wp.xyz);gl_Position=projectionMatrix*viewMatrix*wp;}`,
    fragmentShader: `uniform float uTime;uniform vec3 uSunDir;varying vec2 vUv;varying vec3 vWorldPos;varying float vDist;
float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y);}
${AERIAL_GLSL}
void main(){
vec2 uv=vUv*vec2(7.0,18.0)+vec2(uTime*0.004,uTime*0.002);
float n=vnoise(uv)*0.55+vnoise(uv*2.2)*0.3+vnoise(uv*4.6)*0.15;
gl_FragColor=vec4(applyAerial(vec3(1.0,0.95,0.88),vWorldPos,uSunDir),smoothstep(0.56,0.84,n)*smoothstep(11000.0,3500.0,vDist)*0.28);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
  const cirrus = new Mesh(new PG(20000, 20000), cirrusMat); cirrus.rotation.x = Math.PI / 2; cirrus.position.y = 1350; group.add(cirrus);
  return { group, clouds, cloudMat, cirrusMat };
}

function buildSpectralOcean(waterTex) {
  const geom = new PG(24000, 24000, 180, 180); geom.rotateX(-Math.PI / 2);
  const pos = geom.attributes.position, tY = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    tY[i] = (Math.abs(x) < 3650 && Math.abs(z) < 3650) ? getTerrainHeight(x, z) : -28;
  }
  geom.setAttribute('aTerrainY', new BufferAttribute(tY, 1));

  const mat = new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSunDir: { value: SUN_DIR }, uWaterTex: { value: ensureRepeatTex(waterTex, 128, 185, 200) } },
    vertexShader: `attribute float aTerrainY;uniform float uTime;varying vec3 vWorldPos;varying float vTerrainY,vViewDist;
void main(){
vec3 p=position;p.y+=sin(p.x*0.018+uTime*0.9)*cos(p.z*0.014+uTime*0.7)*0.42+sin(p.x*0.036-p.z*0.029+uTime*1.3)*0.22;
vec4 wp=modelMatrix*vec4(p,1.0);vWorldPos=wp.xyz;vTerrainY=aTerrainY;vViewDist=length(cameraPosition-wp.xyz);
gl_Position=projectionMatrix*viewMatrix*wp;
}`,
    fragmentShader: `uniform float uTime;uniform vec3 uSunDir;uniform sampler2D uWaterTex;varying vec3 vWorldPos;varying float vTerrainY,vViewDist;
vec3 wN(vec2 p,float t){
float dx=cos(p.x*0.055+p.y*0.021+t*1.2)*0.048+cos(p.x*0.13-p.y*0.09+t*1.8)*0.032+sin(p.x*0.31+p.y*0.24+t*2.5)*0.022+cos(p.x*0.68-p.y*0.55-t*3.1)*0.014+sin(p.x*1.45+p.y*1.15+t*3.8)*0.009;
float dz=sin(p.y*0.052-p.x*0.018+t*1.0)*0.045+cos(p.y*0.14+p.x*0.07-t*1.6)*0.032+cos(p.y*0.33-p.x*0.22+t*2.3)*0.022+sin(p.y*0.71+p.x*0.49+t*2.9)*0.014+cos(p.y*1.50-p.x*1.10-t*3.5)*0.009;
float a=1.0/(1.0+vViewDist*0.00045);return normalize(vec3(-dx*a,1.0,-dz*a));
}
${AERIAL_GLSL}
void main(){
vec3 N=wN(vWorldPos.xz,uTime),V=normalize(cameraPosition-vWorldPos);
float fres=0.02+0.98*pow(1.0-clamp(dot(N,V),0.0,1.0),5.0),shal=smoothstep(-16.0,-0.5,vTerrainY);
vec3 cA=texture2D(uWaterTex,vWorldPos.xz*0.024+vec2(uTime*0.025,-uTime*0.018)).rgb,cB=texture2D(uWaterTex,vWorldPos.xz*0.052-vec2(uTime*0.02,uTime*0.03)).rgb;
float caust=pow(clamp(dot(cA*cB*2.2,vec3(0.333)),0.0,1.4),1.6);
vec3 wBody=mix(vec3(0.025,0.135,0.245),vec3(0.08,0.52,0.54)+vec3(0.18,0.42,0.36)*caust,shal),R=reflect(-V,N);
vec3 skyH=mix(vec3(0.46,0.62,0.82),vec3(0.95,0.68,0.38),pow(max(dot(R,uSunDir),0.0),4.0));
vec3 col=mix(wBody,mix(skyH,vec3(0.10,0.32,0.62),smoothstep(0.0,0.55,clamp(R.y,0.0,1.0))),fres*0.82);
float ndh=max(dot(N,normalize(uSunDir+V)),0.0);col+=vec3(1.0,0.86,0.58)*(pow(ndh,300.0)*3.1+pow(ndh,40.0)*0.32);
float shore=1.0-smoothstep(0.0,4.5,abs(vTerrainY)),surf=sin(vTerrainY*2.6-uTime*2.8+sin(vWorldPos.x*0.05)*2.0)*0.5+0.5;
col=mix(col,vec3(0.95,0.98,1.0),shore*smoothstep(0.45,0.85,surf)*0.78);
gl_FragColor=vec4(applyAerial(col,vWorldPos,uSunDir),1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
  const mesh = new Mesh(geom, mat); mesh.position.y = 0;
  return { mesh, mat };
}

function buildThermalColumns() {
  const group = new Group(), thermalMeshes = [], ribGeo = new PG(5.5, 44, 1, 6);
  for (const t of THERMALS) {
    const col = new Group(); col.position.set(t.x, 0, t.z);
    const baseY = Math.max(10, getTerrainHeight(t.x, t.z) + 12), maxLift = Math.min(180, (t.topY - baseY) * 0.35), ribbons = [];
    for (let r = 0; r < 4; r++) {
      const ang = (r / 4) * Math.PI * 2, mesh = mk(ribGeo, new BM({ color: r % 2 === 0 ? '#a8f0ff' : '#ffe3a3', transparent: true, opacity: 0.14, side: DoubleSide, depthWrite: false }), Math.cos(ang) * 22, baseY + 24, Math.sin(ang) * 22);
      mesh.rotation.y = ang; col.add(mesh); ribbons.push({ mesh, phase: r / 4, angle: ang, baseY, maxLift });
    }
    group.add(col); thermalMeshes.push(ribbons);
  }
  return { group, thermalMeshes };
}

export function createWorldScene(textures = {}) {
  const scene = new Scene();
  scene.background = new Color('#8ec2e6');
  scene.fog = new FogExp2(FOG_COLOR, FOG_DENSITY);
  scene.add(new HemisphereLight('#a8d2ff', '#4b5260', 0.90));
  const sunLight = new DirectionalLight('#ffe4b8', 2.1);
  sunLight.position.copy(SUN_DIR).multiplyScalar(2800);
  sunLight.castShadow = true; sunLight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunLight.shadow.camera, { near: 200, far: 5200, left: -1800, right: 1800, top: 1800, bottom: -1800 });
  scene.add(sunLight);

  scene.add(new Mesh(new SG(15000, 40, 24), createSkyMaterial()));
  const skyEnvScene = buildSkyEnvScene();
  scene.add(buildTerrainMesh(textures.terrain), buildInstancedConifers(), buildGraniteCrags(), buildHarborTownsAndFleet(), buildLighthouse());
  const { mesh: oceanMesh, mat: oceanMat } = buildSpectralOcean(textures.water);
  scene.add(oceanMesh);
  const allBeacons = [], allWindsocks = [], allPapiSystems = [];
  for (const rwy of RUNWAYS) {
    const built = buildRunwayComplex(rwy); scene.add(built.group);
    allBeacons.push(...built.beacons); allWindsocks.push(...built.windsocks); allPapiSystems.push({ rwy, boxes: built.papiBoxes });
  }
  scene.add(buildCanyonBridges());
  const { group: cloudGroup, clouds, cloudMat, cirrusMat } = buildCumulusClouds();
  const { group: thermalGroup, thermalMeshes } = buildThermalColumns();
  const missionGroup = new Group();
  scene.add(cloudGroup, thermalGroup, missionGroup);
  let ringItems = [], dropZoneItems = [];

  function setMissionProps(rings = [], dropZones = []) {
    while (missionGroup.children.length > 0) missionGroup.remove(missionGroup.children[0]);
    ringItems = []; dropZoneItems = [];
    const outerGeo = new TG(28, 0.72, 12, 48), innerGeo = new TG(25.6, 0.36, 10, 48), finGeo = new BG(1.1, 4.2, 2.2), chevGeo = new OG(2.8, 0);
    const pylonGeo = new CG(0.45, 0.65, 18, 8), bandGeo = new CG(0.55, 0.55, 3.2, 8), wPy = new SM({ color: '#f2f4f7', roughness: 0.5 }), rPy = new SM({ color: '#d93b2b', roughness: 0.5 });

    for (const r of rings) {
      const rg = new Group(); rg.position.set(r.x, r.y, r.z);
      rg.rotation.y = -(typeof r.headingRad === 'number' ? r.headingRad : (r.yaw || 0));
      const outerMat = new SM({ color: '#d4ab57', emissive: '#a8761c', emissiveIntensity: 0.7, roughness: 0.24, metalness: 0.82 });
      const innerMat = new SM({ color: '#47e8ff', emissive: '#2bd8f5', emissiveIntensity: 1.25, roughness: 0.2, metalness: 0.35 });
      rg.add(new Mesh(outerGeo, outerMat), new Mesh(innerGeo, innerMat));
      for (let t = 0; t < 4; t++) {
        const ang = (t / 4) * Math.PI * 2, fin = mk(finGeo, outerMat, Math.cos(ang) * 26.8, Math.sin(ang) * 26.8, 0);
        fin.rotation.z = ang + Math.PI / 2; rg.add(fin);
      }
  const beacon = mk(new SG(1.7, 10, 10), new BM({ color: '#fff3b0' }), 0, 31, 0), fChv = mk(chevGeo, new SM({ color: '#4ff0ff', emissive: '#4ff0ff', emissiveIntensity: 1.4, roughness: 0.2 }), 0, 40, 0);
  fChv.scale.set(1, 1.4, 1); rg.add(beacon, fChv);
  if (r.y - Math.max(0, getTerrainHeight(r.x, r.z)) < 75) for (const side of [-1, 1]) {
    const py = new Group(); py.position.set(side * 22, -26, 0);
    py.add(new Mesh(pylonGeo, wPy), mk(bandGeo, rPy, 0, -4, 0), mk(bandGeo, rPy, 0, 4, 0)); rg.add(py);
  }
  missionGroup.add(rg); ringItems.push({ group: rg, outerMat, innerMat, beacon, floatingChevron: fChv });
    }

    const flareGeo = new CG(18, 22, 1.5, 24, 1, true), smokeGeo = new SG(4.5, 8, 8);
    for (const dz of dropZones) {
      const dzG = new Group(); dzG.position.set(dz.x, (typeof dz.y === 'number' ? dz.y : getTerrainHeight(dz.x, dz.z)) + 0.6, dz.z);
      const disc = mk(new RG(8, 16, 24), new BM({ color: '#7dffbe', side: DoubleSide }), 0, 0.2, 0); disc.rotation.x = -Math.PI / 2;
      dzG.add(new Mesh(flareGeo, new BM({ color: '#24f08a', side: DoubleSide, transparent: true, opacity: 0.72 })), disc);
      const puffs = [];
      for (let p = 0; p < 5; p++) {
        const pMat = new BM({ color: '#7efcb8', transparent: true, opacity: 0.48, depthWrite: false }), puff = mk(smokeGeo, pMat, 0, 5 + p * 11, 0);
        dzG.add(puff); puffs.push({ mesh: puff, mat: pMat, offset: p / 5 });
      }
      missionGroup.add(dzG); dropZoneItems.push({ group: dzG, puffs });
    }
  }

  function updateWorld(timeSec, flightState, activeRingIndex = 0) {
    oceanMat.uniforms.uTime.value = cloudMat.uniforms.uTime.value = cirrusMat.uniforms.uTime.value = timeSec;
    for (let i = 0; i < allBeacons.length; i++) allBeacons[i].rotation.y = timeSec * 1.9 + i;
    for (let i = 0; i < allWindsocks.length; i++) {
      allWindsocks[i].rotation.y = 0.35 + Math.sin(timeSec * 3.1 + i) * 0.14;
      allWindsocks[i].rotation.z = Math.sin(timeSec * 5.2 + i) * 0.06;
    }
    for (const c of clouds) {
      let nx = c.baseX + timeSec * c.speed;
      c.group.position.x = nx > 3200 ? ((nx + 3200) % 6400) - 3200 : nx;
    }
    for (const ribbons of thermalMeshes) for (const it of ribbons) {
      const cy = (it.phase + timeSec * 0.14) % 1, ang = it.angle + timeSec * 0.45;
      it.mesh.position.set(Math.cos(ang) * 22, it.baseY + cy * it.maxLift, Math.sin(ang) * 22);
      it.mesh.rotation.y = -ang; it.mesh.material.opacity = Math.sin(cy * Math.PI) * 0.16;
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
      const it = ringItems[i], act = i === activeRingIndex;
      it.group.visible = i >= activeRingIndex;
      if (it.group.visible) {
        it.group.scale.setScalar(act ? 1 + Math.sin(timeSec * 4.5) * 0.05 : 0.92);
        it.outerMat.color.set(act ? '#eab954' : '#8f7946'); it.outerMat.emissive.set(act ? '#c98a1e' : '#523f18'); it.outerMat.emissiveIntensity = act ? 1.35 : 0.3;
        it.innerMat.color.set(act ? '#4ef5ff' : '#3a7c87'); it.innerMat.emissive.set(act ? '#38e8ff' : '#245861'); it.innerMat.emissiveIntensity = act ? 1.5 : 0.35;
        it.beacon.visible = it.floatingChevron.visible = act;
        it.floatingChevron.position.y = 39 + Math.sin(timeSec * 3.4) * 2.4; it.floatingChevron.rotation.y = timeSec * 2.2;
      }
    }
    for (const dz of dropZoneItems) for (const pf of dz.puffs) {
      const t = (pf.offset + timeSec * 0.25) % 1;
      pf.mesh.position.set(Math.sin(timeSec * 1.4 + t * 4) * 3.5, 3 + t * 58, 0);
      pf.mesh.scale.setScalar(0.7 + t * 1.9); pf.mat.opacity = (1 - t) * 0.55;
    }
  }

  return { scene, skyEnvScene, setMissionProps, updateWorld };
}
