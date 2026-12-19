import * as THREE from '../vendor/three.module.min.js';
import { getTerrainHeight } from './world-terrain.js';

const { Group: G, Mesh: M, Vector2: V2, Vector3: V3, CylinderGeometry: Cyl, SphereGeometry: Sph, TorusGeometry: Tor, CatmullRomCurve3: Curve3, TubeGeometry: Tube, MeshStandardMaterial: Std, MeshBasicMaterial: Bas } = THREE;

function createRivetBumpTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#808080';
  x.fillRect(0, 0, 256, 256);
  x.strokeStyle = '#626262';
  x.lineWidth = 1.5;
  for (let i = 0; i <= 256; i += 64) {
    x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.stroke();
    x.beginPath(); x.moveTo(0, i); x.lineTo(256, i); x.stroke();
  }
  x.fillStyle = '#a8a8a8';
  for (let p = 0; p < 256; p += 64) {
    for (let k = 8; k < 256; k += 16) {
      x.fillRect(p + 3, k, 2, 2);
      x.fillRect(k, p + 3, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.needsUpdate = true;
  return tex;
}

function createPropBlurTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(220,228,236,0)');
  g.addColorStop(0.22, 'rgba(215,222,232,0.42)');
  g.addColorStop(0.76, 'rgba(198,208,220,0.28)');
  g.addColorStop(0.92, 'rgba(235,190,95,0.34)');
  g.addColorStop(1.0, 'rgba(220,228,236,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  x.strokeStyle = 'rgba(255,255,255,0.22)';
  x.lineWidth = 2;
  for (let a = 0; a < 3; a++) {
    x.beginPath();
    x.arc(64, 64, 42, a * 2.09, a * 2.09 + 0.85);
    x.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createNacaShape(ch, cb = .02, mp = .4, th = .12, n = 13) {
  const up = [], lo = [];
  for (let i = 0; i <= n; i++) {
    const x = .5 * (1 - Math.cos((i / n) * Math.PI));
    const yt = 5 * th * (.2969 * Math.sqrt(x) - .126 * x - .3516 * x * x + .2843 * x * x * x - .1015 * x * x * x * x);
    let yc = 0, dyc = 0;
    if (cb > 0) {
      const k = x < mp ? mp : 1 - mp, d = cb / (k * k);
      yc = d * ((x < mp ? 0 : 1 - 2 * mp) + 2 * mp * x - x * x);
      dyc = 2 * d * (mp - x);
    }
    const a = Math.atan(dyc);
    up.push([(x - yt * Math.sin(a) - .5) * ch, (yc + yt * Math.cos(a)) * ch]);
    lo.push([(x + yt * Math.sin(a) - .5) * ch, (yc - yt * Math.cos(a)) * ch]);
  }
  const s = new THREE.Shape(); s.moveTo(up[n][0], up[n][1]);
  for (let i = n - 1; i >= 0; i--) s.lineTo(up[i][0], up[i][1]);
  for (let i = 1; i <= n; i++) s.lineTo(lo[i][0], lo[i][1]);
  s.closePath(); return s;
}

function makeAirfoilGeo(chord, span, camber = 0.02, thickness = 0.12, bevel = 0.015) {
  const geo = new THREE.ExtrudeGeometry(createNacaShape(chord, camber, 0.4, thickness, 13), {
    depth: span, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 12,
  });
  geo.translate(0, 0, -span * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function makeVerticalFinGeo(chord, height, thickness = 0.11) {
  const geo = new THREE.ExtrudeGeometry(createNacaShape(chord, 0, 0.4, thickness, 12), {
    depth: height, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2,
  });
  geo.translate(0, 0, -height * 0.5);
  geo.rotateX(-Math.PI / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function makeLatheZ(stations, segs = 28) {
  const geo = new THREE.LatheGeometry(stations.map(([z, r]) => new V2(Math.max(0.0001, r), -z)), segs);
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function makePropBladeGeo() {
  const geo = new THREE.ExtrudeGeometry(createNacaShape(.17, .015, .35, .16, 8), { depth: 1.08, steps: 10, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), t = THREE.MathUtils.clamp(y / 1.08, 0, 1);
    const tp = Math.sin(t * Math.PI * .85) * .85 + .35, tw = .52 - t * .36, cx = x * tp, cz = z * tp;
    pos.setX(i, cx * Math.cos(tw) - cz * Math.sin(tw)); pos.setZ(i, cx * Math.sin(tw) + cz * Math.cos(tw));
  }
  geo.computeVertexNormals(); return geo;
}

export function createAircraftRig(textures = {}) {
  const group = new G();
  const rivetBump = createRivetBumpTexture();
  const propBlurTex = createPropBlurTexture();

  const iMat = new Std({ color: '#f4eee0', roughness: 0.34, metalness: 0.14, envMapIntensity: 1.25, bumpMap: rivetBump, bumpScale: 0.011 });
  const vMat = new Std({ color: '#c93c28', roughness: 0.32, metalness: 0.18, envMapIntensity: 1.2, bumpMap: rivetBump, bumpScale: 0.009 });
  const bMat = new Std({ color: '#d8a648', roughness: 0.24, metalness: 0.84, envMapIntensity: 1.5 });
  const dMat = new Std({ color: '#252a33', roughness: 0.42, metalness: 0.72, envMapIntensity: 1.2 });
  const tMat = new Std({ color: '#17191e', roughness: 0.88, metalness: 0.06 });
  const cMat = new THREE.MeshPhysicalMaterial({
    color: '#8ad0ea', roughness: 0.06, metalness: 0.08, clearcoat: 1.0, clearcoatRoughness: 0.06, envMapIntensity: 1.8, transparent: true, opacity: 0.58,
  });

  // 1. Lofted Flying-Boat Fuselage (26 stations x 28 radial segments)
  const hullGeo = makeLatheZ([
    [-2.58,.42],[-2.52,.55],[-2.4,.62],[-2.22,.67],[-1.98,.7],[-1.7,.72],[-1.4,.73],[-1.1,.73],[-.8,.72],
    [-.5,.71],[-.2,.69],[.1,.67],[.35,.64],[.6,.6],[.9,.56],[1.2,.51],[1.5,.45],[1.8,.39],[2.1,.33],
    [2.4,.27],[2.7,.21],[2.98,.16],[3.22,.11],[3.42,.07],[3.58,.035],[3.68,.005],
  ], 28);
  const hp = hullGeo.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i);
    if (y < -0.18) hp.setY(i, y * 0.85 + (z < 0.35 ? -0.12 * (1 - Math.abs(x) * 0.9) : 0.04));
  }
  hullGeo.computeVertexNormals();

  const fuselageGroup = new G();
  const hullMesh = new M(hullGeo, iMat);
  hullMesh.scale.set(0.96, 1.15, 1.0);
  hullMesh.position.y = 0.08;
  hullMesh.castShadow = hullMesh.receiveShadow = true;
  fuselageGroup.add(hullMesh);

  for (const s of [-1, 1]) {
    fuselageGroup.add(new M(new Tube(new Curve3([
      new V3(s * .56, .22, -2.1), new V3(s * .68, .22, -.6), new V3(s * .58, .2, .9), new V3(s * .32, .16, 2.3), new V3(s * .08, .12, 3.35),
    ]), 20, 0.045, 6, false), vMat));
  }
  fuselageGroup.add(new M(new Tube(new Curve3([new V3(0, .82, .45), new V3(0, .66, 1.6), new V3(0, .32, 3.1)]), 14, 0.055, 8, false), vMat));
  group.add(fuselageGroup);

  const cowlMesh = new M(makeLatheZ([
    [-3.12,.36],[-3.14,.44],[-3.1,.54],[-3,.62],[-2.86,.66],[-2.7,.67],[-2.54,.66],
    [-2.42,.62],[-2.38,.56],[-2.4,.48],[-2.62,.44],[-2.9,.42],[-3.08,.38],[-3.12,.36],
  ], 28), vMat);
  cowlMesh.position.y = 0.14; cowlMesh.castShadow = true; group.add(cowlMesh);

  const engineGroup = new G(); engineGroup.position.set(0, 0.14, -2.72);
  const crankcase = new M(new Cyl(0.24, 0.26, 0.38, 16), dMat); crankcase.rotation.x = Math.PI / 2;
  const collectorRing = new M(new Tor(0.38, 0.045, 8, 24), bMat); collectorRing.position.z = 0.08;
  engineGroup.add(crankcase, collectorRing);

  const cylGeo = new Cyl(0.085, 0.075, 0.28, 10), headGeo = new Cyl(0.095, 0.095, 0.08, 10);
  for (let c = 0; c < 9; c++) {
    const cp = new G(); cp.rotation.z = (c * Math.PI * 2) / 9;
    const cyl = new M(cylGeo, dMat); cyl.position.y = 0.36;
    const head = new M(headGeo, bMat); head.position.y = 0.49;
    cp.add(cyl, head); engineGroup.add(cp);
  }
  group.add(engineGroup);

  const nosePropGroup = new G(); nosePropGroup.position.set(0, 0.14, -3.18);
  nosePropGroup.add(new M(makeLatheZ([[-.46,.005],[-.42,.06],[-.34,.14],[-.22,.22],[-.1,.27],[.02,.29],[.05,.01]], 20), bMat));

  const bladesGroup = new G(), bladeGeo = makePropBladeGeo();
  for (let b = 0; b < 3; b++) {
    const bp = new G(); bp.rotation.z = (b * Math.PI * 2) / 3;
    const blade = new M(bladeGeo, dMat); blade.position.y = 0.12;
    bp.add(blade); bladesGroup.add(bp);
  }
  nosePropGroup.add(bladesGroup);

  const blurDiscMat = new Bas({ map: propBlurTex, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
  const blurDisc = new M(new THREE.CircleGeometry(1.22, 28), blurDiscMat); blurDisc.position.z = -0.02;
  nosePropGroup.add(blurDisc); group.add(nosePropGroup);

  const canopyGroup = new G(); canopyGroup.position.set(0, 0.66, -0.45);
  const canopyGlass = new M(new Sph(0.6, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.54), cMat);
  canopyGlass.scale.set(0.88, 0.84, 2.05); canopyGroup.add(canopyGlass);
  for (const zOff of [-0.52, -0.05, 0.45]) {
    const hoop = new M(new Tor(0.51, 0.02, 6, 18, Math.PI), bMat);
    hoop.position.set(0, 0.02, zOff); hoop.scale.set(0.9, 0.9, 1); canopyGroup.add(hoop);
  }
  canopyGroup.add(new M(new Tube(new Curve3([
    new V3(0, .14, -1.16), new V3(0, .49, -.35), new V3(0, .46, .55), new V3(0, .18, 1.12),
  ]), 14, 0.018, 6, false), bMat));
  group.add(canopyGroup);

  const pilotGroup = new G();
  const pTorso = new M(new Cyl(0.22, 0.26, 0.46, 10), dMat); pTorso.position.set(0, 0.68, -0.35);
  const pCollar = new M(new Tor(0.18, 0.045, 6, 12), iMat); pCollar.rotation.x = Math.PI / 2; pCollar.position.set(0, 0.9, -0.35);
  const pHead = new M(new Sph(0.16, 12, 10), bMat); pHead.position.set(0, 1.03, -0.38);
  pilotGroup.add(pTorso, pCollar, pHead); group.add(pilotGroup);

  const cockpitFrameGroup = new G(); cockpitFrameGroup.visible = false;
  const coamMat = new Std({ color: '#262e29', roughness: 0.56, metalness: 0.35 });
  const coamHood = new M(new Cyl(0.42, 0.44, 0.34, 16, 1, false, Math.PI * 0.55, Math.PI * 0.9), coamMat);
  coamHood.rotation.x = Math.PI / 2; coamHood.scale.set(1.1, 1, 0.36); coamHood.position.set(0, 0.72, -1.25);
  const coamRail = new M(new Tor(0.42, 0.014, 6, 16, Math.PI * 0.9), bMat);
  coamRail.rotation.z = Math.PI * 0.05; coamRail.scale.set(1.1, 0.36, 1); coamRail.position.set(0, 0.72, -1.08);
  const archBar = new M(new Tor(0.95, 0.018, 6, 18, Math.PI * 0.78), dMat);
  archBar.rotation.z = Math.PI * 0.11; archBar.scale.set(1, 0.55, 1); archBar.position.set(0, 1.0, -0.82);
  cockpitFrameGroup.add(coamHood, coamRail, archBar);
  for (const s of [-1, 1]) {
    cockpitFrameGroup.add(new M(new Tube(new Curve3([new V3(s * .76, .84, -1.12), new V3(s * .95, 1.52, -.82)]), 6, 0.017, 6, false), bMat));
  }
  group.add(cockpitFrameGroup);

  // 4. True NACA 2412 High Gull-Wings, Edo Floats, Flaps, Ailerons & Gear
  const wingGroup = new G(), aileronPivots = [], flapPivots = [];
  const innerWingGeo = makeAirfoilGeo(1.85, 2.5, 0.02, 0.125, 0.015);
  const outerWingGeo = makeAirfoilGeo(1.62, 3.85, 0.02, 0.115, 0.015);
  const tipGeo = makeAirfoilGeo(1.26, 0.72, 0.015, 0.1, 0.02);
  const flapGeo = makeAirfoilGeo(0.42, 1.72, 0, 0.09, 0.008);
  const aileronGeo = makeAirfoilGeo(0.36, 2.05, 0, 0.09, 0.008);
  const pontoonGeo = makeLatheZ([[-1.45,.005],[-1.35,.08],[-1.1,.18],[-.75,.24],[-.35,.26],[.1,.25],[.55,.22],[.95,.16],[1.25,.09],[1.45,.015]], 18);

  for (const s of [-1, 1]) {
    const iw = new M(innerWingGeo, iMat); iw.position.set(s * 1.42, .94, -.15); iw.rotation.z = s * .16; iw.castShadow = iw.receiveShadow = true;
    const ow = new M(outerWingGeo, iMat); ow.position.set(s * 4.5, 1.11, -.08); ow.rotation.z = s * -.025; ow.castShadow = ow.receiveShadow = true;
    const tip = new M(tipGeo, vMat); tip.position.set(s * 6.72, 1.07, -.02); tip.rotation.z = s * -.025; tip.castShadow = true;
    wingGroup.add(iw, ow, tip);

    for (const zOff of [-.55, .22]) {
      const st = new M(new Cyl(.036, .036, 2.32, 8), bMat); st.position.set(s * 1.72, .42, zOff); st.rotation.z = s * -1.06; wingGroup.add(st);
    }
    const pon = new M(pontoonGeo, iMat); pon.scale.set(.92, .98, 1); pon.position.set(s * 3.85, -.34, -.12); pon.castShadow = true;
    const pBand = new M(new Cyl(.24, .24, .16, 14), vMat); pBand.rotation.x = Math.PI / 2; pBand.position.set(s * 3.85, -.34, -.58);
    wingGroup.add(pon, pBand);
    for (const zOff of [-.46, .22]) {
      const fs = new M(new Cyl(.032, .032, 1.48, 8), bMat); fs.position.set(s * 3.85, .38, zOff); wingGroup.add(fs);
    }

    const fp = new G(); fp.position.set(s * 2.05, 1.04, .78); fp.rotation.z = s * .16;
    const fm = new M(flapGeo, vMat); fm.position.z = .2; fp.add(fm); wingGroup.add(fp); flapPivots.push({ pivot: fp, side: s });

    const ap = new G(); ap.position.set(s * 5.02, 1.09, .74); ap.rotation.z = s * -.025;
    const am = new M(aileronGeo, vMat); am.position.z = .18; ap.add(am); wingGroup.add(ap); aileronPivots.push({ pivot: ap, side: s });
  }
  group.add(wingGroup);

  const boomGeo = makeLatheZ([[-.25,.17],[.5,.16],[1.5,.14],[2.6,.125],[3.6,.11],[4.5,.095],[5.15,.08],[5.38,.02]], 16);
  const vStabGeo = makeVerticalFinGeo(1.02, 1.44, .1), rudderGeo = makeVerticalFinGeo(.4, 1.28, .09);
  const hStabGeo = makeAirfoilGeo(.92, 3.85, 0, .1, .012), elevatorGeo = makeAirfoilGeo(.36, 3.62, 0, .09, .008);

  const rudderPivots = [];
  for (const s of [-1, 1]) {
    const boom = new M(boomGeo, iMat); boom.position.set(s * 1.85, .96, 0); boom.castShadow = true;
    const vStab = new M(vStabGeo, vMat); vStab.position.set(s * 1.85, 1.62, 4.82); vStab.castShadow = true;
    const rp = new G(); rp.position.set(s * 1.85, 1.62, 5.34);
    const rm = new M(rudderGeo, iMat); rm.position.z = .19; rp.add(rm);
    group.add(boom, vStab, rp); rudderPivots.push(rp);
  }

  const hStab = new M(hStabGeo, iMat); hStab.position.set(0, 1.98, 4.84); hStab.castShadow = true;
  const elevatorPivot = new G(); elevatorPivot.position.set(0, 1.98, 5.32);
  const em = new M(elevatorGeo, vMat); em.position.z = .18; elevatorPivot.add(em); group.add(hStab, elevatorPivot);

  const gearPivots = [];
  const ngp = new G(); ngp.position.set(0, -.45, -1.95);
  const ns = new M(new Cyl(.045, .04, .82, 8), dMat); ns.position.y = -.38;
  const nw = new M(new Cyl(.21, .21, .15, 14), tMat); nw.rotation.z = Math.PI / 2; nw.position.y = -.8;
  ngp.add(ns, nw); group.add(ngp); gearPivots.push({ pivot: ngp, axis: 'x', retractAngle: -1.45 });

  for (const s of [-1, 1]) {
    const mgp = new G(); mgp.position.set(s * .78, -.35, .35);
    const st = new M(new Cyl(.055, .045, .96, 8), dMat); st.position.set(s * .16, -.45, 0); st.rotation.z = s * .22;
    const wh = new M(new Cyl(.27, .27, .19, 14), tMat); wh.rotation.z = Math.PI / 2; wh.position.set(s * .28, -.9, 0);
    mgp.add(st, wh); group.add(mgp); gearPivots.push({ pivot: mgp, axis: 'z', retractAngle: s * 1.38 });
  }

  // WEP amber-blue exhaust cone
  const exhaustMat = new Bas({ color: '#ff9642', transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
  const exhaustCone = new M(new THREE.ConeGeometry(0.2, 0.92, 12, 1, true), exhaustMat);
  exhaustCone.rotation.x = Math.PI / 2; exhaustCone.position.set(0, -0.34, -2.05);
  group.add(exhaustCone);

  const makeNavStrobe = (color, x, y, z) => {
    const h = new G(); h.position.set(x, y, z);
    h.add(new M(new Sph(0.08, 8, 8), new Bas({ color })), new M(new Sph(0.22, 10, 10), new Bas({
      color, transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending, depthWrite: false,
    })));
    group.add(h);
    return h;
  };
  makeNavStrobe('#ff2b2b', -7.08, 1.07, -0.02);
  makeNavStrobe('#2dff6a', 7.08, 1.07, -0.02);
  const tailStrobe = makeNavStrobe('#ffffff', 0, 2.04, 5.44);

  const TRAIL_LEN = 38, trails = [];
  for (const side of [-1, 1]) {
    const pts = new Float32Array(TRAIL_LEN * 3), cols = new Float32Array(TRAIL_LEN * 3);
    for (let i = 0; i < TRAIL_LEN; i++) {
      const f = Math.pow(1 - i / (TRAIL_LEN - 1), 1.6);
      pts[i * 3] = side * 7.04; pts[i * 3 + 1] = 1.07; pts[i * 3 + 2] = 0.2 + i * 0.42;
      cols[i * 3] = cols[i * 3 + 1] = cols[i * 3 + 2] = f;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false });
    group.add(new THREE.Line(geo, mat));
    trails.push({ geo, mat, side });
  }

  let gearDeploy = 1, strobeClock = 0;
  const activeDrops = [], amberCol = new THREE.Color('#ff9642'), wepBlueCol = new THREE.Color('#5ec8ff');

  function updateAircraftVisuals(fs = {}, ct = {}, dt = 0.016) {
    const sdt = Math.min(0.1, Math.max(0.001, dt));
    const thr = typeof fs.throttle === 'number' ? fs.throttle : 0.65;
    const spd = typeof fs.airspeed === 'number' ? fs.airspeed : 45;
    const roll = typeof ct.roll === 'number' ? ct.roll : 0;
    const pitch = typeof ct.pitch === 'number' ? ct.pitch : 0;
    const yaw = typeof ct.yaw === 'number' ? ct.yaw : 0;
    const flaps = typeof ct.flaps === 'number' ? ct.flaps : 0;
    const wep = Boolean(ct.wep || fs.wep);
    const tGear = fs.gearDown === false || ct.gear === false ? 0 : 1;

    bladesGroup.rotation.z += (14 + thr * 46 + (wep ? 16 : 0)) * sdt;
    blurDiscMat.opacity = 0.14 + thr * 0.36;

    exhaustMat.color.lerpColors(amberCol, wepBlueCol, wep ? 0.72 : 0.0);
    exhaustMat.opacity = 0.1 + thr * 0.44 + (wep ? 0.22 : 0);
    exhaustCone.scale.set(1, 0.68 + thr * 0.72 + (wep ? 0.45 : 0), 1);

    for (const a of aileronPivots) a.pivot.rotation.x = THREE.MathUtils.lerp(a.pivot.rotation.x, roll * a.side * 0.48, 0.25);
    for (const f of flapPivots) f.pivot.rotation.x = THREE.MathUtils.lerp(f.pivot.rotation.x, flaps * 0.55, 0.18);
    elevatorPivot.rotation.x = THREE.MathUtils.lerp(elevatorPivot.rotation.x, -pitch * 0.42, 0.25);
    for (const r of rudderPivots) r.rotation.y = THREE.MathUtils.lerp(r.rotation.y, -yaw * 0.42, 0.25);

    gearDeploy = THREE.MathUtils.lerp(gearDeploy, tGear, Math.min(1, sdt * 4.5));
    const ret = 1 - gearDeploy;
    for (const gp of gearPivots) { gp.pivot.rotation[gp.axis] = gp.retractAngle * ret; gp.pivot.visible = gearDeploy > 0.04; }

    strobeClock += sdt;
    tailStrobe.visible = (strobeClock % 1.2) < 0.14;

    const ta = THREE.MathUtils.clamp((spd - 28) / 55, 0, 0.58);
    for (const tr of trails) {
      tr.mat.opacity = ta;
      const arr = tr.geo.attributes.position.array;
      for (let k = 0; k < TRAIL_LEN; k++) {
        const idx = k * 3;
        arr[idx] = tr.side * 7.04 + Math.sin(strobeClock * 9 + k * 0.4) * (k * 0.011);
        arr[idx + 1] = 1.07 + Math.cos(strobeClock * 7 + k * 0.35) * (k * 0.009);
        arr[idx + 2] = 0.2 + k * (0.38 + spd * 0.008);
      }
      tr.geo.attributes.position.needsUpdate = true;
    }
  }

  function spawnSupplyDrop(scene, pos) {
    if (!scene || !pos) return null;
    const drop = new G(); drop.position.set(pos.x, pos.y - 1.5, pos.z);
    drop.add(new M(new THREE.BoxGeometry(1.6, 1.3, 1.6), new Std({ color: '#d89b3c', roughness: 0.7 })));
    const chute = new M(new Sph(2.6, 12, 8, 0, Math.PI * 2, 0, Math.PI * .5), new Std({ color: '#f7f4ec', side: THREE.DoubleSide, roughness: 0.85 }));
    chute.position.y = 3.8;
    const flare = new M(new Sph(.42, 8, 8), new Bas({ color: '#2dff9a' })); flare.position.y = .9;
    drop.add(chute, flare); scene.add(drop);
    const e = { group: drop, chute, vy: -2.5, landed: false, age: 0 }; activeDrops.push(e); return e;
  }

  function updateSupplyDrops(scene, dt = 0.016) {
    const sdt = Math.min(0.1, Math.max(0.001, dt));
    for (let i = activeDrops.length - 1; i >= 0; i--) {
      const d = activeDrops[i]; d.age += sdt;
      if (!d.landed) {
        d.vy = Math.max(-13.5, d.vy - 9.8 * sdt); d.group.position.y += d.vy * sdt;
        d.group.rotation.z = Math.sin(d.age * 2.8) * 0.12;
        const gy = Math.max(0, getTerrainHeight(d.group.position.x, d.group.position.z));
        if (d.group.position.y <= gy + 0.65) {
          d.group.position.y = gy + 0.65; d.group.rotation.z = 0; d.landed = true;
          d.chute.scale.set(1.2, 0.25, 1.2); d.chute.position.y = 1.1;
        }
      }
      if (d.age > 35 && scene) { scene.remove(d.group); activeDrops.splice(i, 1); }
    }
  }

  function setCockpitView(isCockpit) {
    const on = Boolean(isCockpit);
    pilotGroup.visible = !on;
    canopyGroup.visible = !on;
    cockpitFrameGroup.visible = on;
  }

  return { group, cockpitEyeOffset: new V3(0, 1.26, -0.52), nosePropGroup, setCockpitView, updateAircraftVisuals, spawnSupplyDrop, updateSupplyDrops };
}
