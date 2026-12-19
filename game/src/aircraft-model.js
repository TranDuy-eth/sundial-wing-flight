import * as THREE from '../vendor/three.module.min.js';
import { getTerrainHeight } from './world-terrain.js';

const {
  Group: G, Mesh: M, Vector2: V2, Vector3: V3, CylinderGeometry: Cyl, SphereGeometry: Sph,
  TorusGeometry: Tor, CatmullRomCurve3: Curve3, TubeGeometry: Tube, BoxGeometry: Box,
  PlaneGeometry: Pln, CircleGeometry: Cir, ConeGeometry: Con, BufferGeometry: Buf,
  BufferAttribute: Attr, Float32BufferAttribute: FAttr, LineSegments: LSeg,
  LineBasicMaterial: LMat, MeshStandardMaterial: Std, MeshBasicMaterial: Bas,
  MeshPhysicalMaterial: Phy, ExtrudeGeometry: Ext, LatheGeometry: Lathe,
  CanvasTexture: CTex, Color: Col, Shape, DoubleSide: DS, AdditiveBlending: AB,
  RepeatWrapping: RW, SRGBColorSpace: SRGB, MathUtils: MU,
} = THREE;
const { lerp, clamp } = MU, HPI = Math.PI / 2, PI2 = Math.PI * 2;
const cyl = (...a) => new Cyl(...a), sph = (...a) => new Sph(...a), tor = (...a) => new Tor(...a), box = (...a) => new Box(...a);
const std = (o) => new Std(o), bas = (o) => new Bas(o);
const tube = (pts, ts, r, rs) => new Tube(new Curve3(pts.map(([x, y, z]) => new V3(x, y, z))), ts, r, rs, false);

const mkTex = (w, h, draw, srgb = false) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const t = new CTex(c); if (srgb) t.colorSpace = SRGB; t.needsUpdate = true; return t;
};
const ln = (x, a, b, c, d) => { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); };
const arc = (x, cx, cy, r, f = false) => { x.beginPath(); x.arc(cx, cy, r, 0, PI2); f ? x.fill() : x.stroke(); };

function makeRivetTex() {
  const t = mkTex(256, 256, (x) => {
    x.fillStyle = '#808080'; x.fillRect(0, 0, 256, 256); x.strokeStyle = '#626262'; x.lineWidth = 1.5;
    for (let i = 0; i <= 256; i += 64) { ln(x, i, 0, i, 256); ln(x, 0, i, 256, i); }
    x.fillStyle = '#b0b0b0';
    for (let p = 0; p < 256; p += 64) for (let k = 8; k < 256; k += 16) { x.fillRect(p + 3, k, 2, 2); x.fillRect(k, p + 3, 2, 2); }
  });
  t.wrapS = t.wrapT = RW; t.repeat.set(3, 2); return t;
}

function makeBlurTex() {
  return mkTex(256, 256, (x) => {
    const c = 128, g = x.createRadialGradient(c, c, 10, c, c, 124);
    g.addColorStop(0, 'rgba(240,245,252,0)'); g.addColorStop(.2, 'rgba(235,242,250,.48)');
    g.addColorStop(.65, 'rgba(218,226,238,.34)'); g.addColorStop(.86, 'rgba(238,200,115,.46)');
    g.addColorStop(.95, 'rgba(225,175,75,.32)'); g.addColorStop(1, 'rgba(220,228,236,0)');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    for (let a = 0; a < 3; a++) {
      x.save(); x.translate(c, c); x.rotate(a * 2.0944);
      const sg = x.createLinearGradient(0, -18, 0, 24);
      sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(.5, 'rgba(245,250,255,.22)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = sg; x.beginPath(); x.moveTo(16, 0); x.arc(0, 0, 118, -.24, .24); x.closePath(); x.fill(); x.restore();
    }
    x.strokeStyle = 'rgba(255,255,255,.16)'; x.lineWidth = 1.5;
    for (const r of [46, 76, 104]) arc(x, c, c, r);
    x.strokeStyle = 'rgba(242,196,92,.48)'; x.lineWidth = 4; arc(x, c, c, 114);
  });
}

function makePanelTex() {
  return mkTex(512, 160, (x) => {
    x.fillStyle = '#181c19'; x.fillRect(0, 0, 512, 160);
    const cols = ['#5eead4', '#fbbf24', '#93c5fd'];
    [74, 194, 318, 438].forEach((cx, i) => {
      const cy = 80, r = 52; x.fillStyle = '#0b1014'; arc(x, cx, cy, r, true); x.strokeStyle = '#c89b44'; x.lineWidth = 3; arc(x, cx, cy, r);
      if (!i) {
        x.save(); x.beginPath(); x.arc(cx, cy, r - 4, 0, PI2); x.clip();
        x.fillStyle = '#1e78b4'; x.fillRect(cx - r, cy - r, r * 2, r); x.fillStyle = '#7a4b24'; x.fillRect(cx - r, cy, r * 2, r);
        x.strokeStyle = '#f8fafc'; x.lineWidth = 2;
        for (const dy of [-20, -10, 0, 10, 20]) ln(x, cx - (dy ? 14 : r), cy + dy, cx + (dy ? 14 : r), cy + dy);
        x.restore(); x.strokeStyle = '#ffb830'; x.lineWidth = 3;
        x.beginPath(); x.moveTo(cx - 22, cy); x.lineTo(cx - 6, cy); x.lineTo(cx, cy + 5); x.lineTo(cx + 6, cy); x.lineTo(cx + 22, cy); x.stroke();
      } else {
        x.strokeStyle = cols[i - 1]; x.lineWidth = 2;
        for (let t = 0; t < 12; t++) { const a = (t / 12) * PI2 - HPI; ln(x, cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12), cx + Math.cos(a) * (r - 5), cy + Math.sin(a) * (r - 5)); }
        x.fillStyle = '#e2e8f0'; x.font = 'bold 13px monospace'; x.textAlign = 'center';
        if (i < 3) { x.fillText(i === 1 ? 'KT' : 'FT', cx, cy + 28); x.strokeStyle = i === 1 ? '#fff' : '#fbbf24'; x.lineWidth = 2.5; ln(x, cx, cy, cx + (i === 1 ? 28 : -22), cy + (i === 1 ? -20 : -26)); }
        else { x.fillText('N', cx, cy - 26); x.fillText('S', cx, cy + 34); x.fillText('W', cx - 30, cy + 5); x.fillText('E', cx + 30, cy + 5); x.strokeStyle = '#f87171'; x.lineWidth = 2.5; ln(x, cx, cy + 16, cx, cy - 20); }
        x.fillStyle = '#f59e0b'; arc(x, cx, cy, 4, true);
      }
    });
  }, true);
}

const makeChuteTex = () => mkTex(256, 64, (x) => {
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#f4eee0' : '#c93c28'; x.fillRect(i * 32, 0, 32, 64); }
}, true);

function nacaShape(ch, cb = .02, mp = .4, th = .12, n = 13) {
  const up = [], lo = [];
  for (let i = 0; i <= n; i++) {
    const x = .5 * (1 - Math.cos((i / n) * Math.PI));
    const yt = 5 * th * (.2969 * Math.sqrt(x) - .126 * x - .3516 * x * x + .2843 * x * x * x - .1015 * x * x * x * x);
    let yc = 0, dyc = 0;
    if (cb > 0) { const k = x < mp ? mp : 1 - mp, d = cb / (k * k); yc = d * ((x < mp ? 0 : 1 - 2 * mp) + 2 * mp * x - x * x); dyc = 2 * d * (mp - x); }
    const a = Math.atan(dyc);
    up.push([(x - yt * Math.sin(a) - .5) * ch, (yc + yt * Math.cos(a)) * ch]);
    lo.push([(x + yt * Math.sin(a) - .5) * ch, (yc - yt * Math.cos(a)) * ch]);
  }
  const s = new Shape(); s.moveTo(up[n][0], up[n][1]);
  for (let i = n - 1; i >= 0; i--) s.lineTo(up[i][0], up[i][1]);
  for (let i = 1; i <= n; i++) s.lineTo(lo[i][0], lo[i][1]);
  s.closePath(); return s;
}

function makeWingGeo(ch, sp, cb = .02, th = .12, bv = .015) {
  const g = new Ext(nacaShape(ch, cb, .4, th, 13), { depth: sp, bevelEnabled: bv > 0, bevelThickness: bv, bevelSize: bv, bevelSegments: 2, curveSegments: 12 });
  g.translate(0, 0, -sp * .5); g.rotateY(-HPI); g.computeVertexNormals(); return g;
}

function makeFinGeo(ch, h, th = .11) {
  const g = new Ext(nacaShape(ch, 0, .4, th, 12), { depth: h, bevelEnabled: true, bevelThickness: .015, bevelSize: .015, bevelSegments: 2 });
  g.translate(0, 0, -h * .5); g.rotateX(-HPI); g.rotateY(-HPI); g.computeVertexNormals(); return g;
}

function latheZ(st, segs = 28) {
  const g = new Lathe(st.map(([z, r]) => new V2(Math.max(1e-4, r), -z)), segs);
  g.rotateX(-HPI); g.computeVertexNormals(); return g;
}

function makeBladeGeo() {
  const g = new Ext(nacaShape(.17, .015, .35, .16, 8), { depth: 1.08, steps: 10, bevelEnabled: false });
  g.rotateX(-HPI);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = clamp(y / 1.08, 0, 1);
    const tp = Math.sin(t * Math.PI * .85) * .85 + .35, tw = .52 - t * .36, cx = x * tp, cz = z * tp;
    p.setX(i, cx * Math.cos(tw) - cz * Math.sin(tw)); p.setZ(i, cx * Math.sin(tw) + cz * Math.cos(tw));
  }
  g.computeVertexNormals(); return g;
}

export function createAircraftRig(textures = {}) {
  const group = new G();
  const add = (p, g, m, x = 0, y = 0, z = 0, sh = false) => {
    const o = new M(g, m); o.position.set(x, y, z); if (sh) o.castShadow = true; p.add(o); return o;
  };
  const rivet = makeRivetTex(), blurTex = makeBlurTex(), panelTex = makePanelTex(), chuteTex = makeChuteTex();
  const livery = textures?.livery || null;
  if (livery) { livery.wrapS = livery.wrapT = RW; livery.colorSpace = SRGB; }

  const iMat = std({ color: livery ? '#fcfaf4' : '#f4eee0', map: livery, roughness: .34, metalness: .16, envMapIntensity: 1.25, bumpMap: rivet, bumpScale: .012 });
  const vMat = std({ color: '#c93c28', roughness: .32, metalness: .18, envMapIntensity: 1.2, bumpMap: rivet, bumpScale: .009 });
  const bMat = std({ color: '#d8a648', roughness: .24, metalness: .84, envMapIntensity: 1.5 });
  const dMat = std({ color: '#252a33', roughness: .42, metalness: .72, envMapIntensity: 1.2 });
  const bladeMat = std({ color: '#252a33', roughness: .42, metalness: .72, envMapIntensity: 1.2, transparent: true, opacity: 1 });
  const tMat = std({ color: '#17191e', roughness: .88, metalness: .06 });
  const cMat = new Phy({ color: '#8ad0ea', roughness: .06, metalness: .08, clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: 1.8, transparent: true, opacity: .58 });

  // 1. Stepped Planing Boat Hull & Wing-Root Fairing
  const hullGeo = latheZ([[-2.58,.42],[-2.5,.56],[-2.35,.64],[-2.1,.68],[-1.8,.72],[-1.4,.73],[-.9,.72],[-.4,.71],[0,.68],[.35,.64],[.7,.59],[1.1,.52],[1.5,.45],[1.9,.37],[2.3,.29],[2.7,.21],[3.1,.13],[3.45,.06],[3.68,.005]], 28);
  const hp = hullGeo.attributes.position;
  for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i); if (y < -.16) hp.setY(i, y * .84 + (z < .28 ? -.16 * (1 - Math.abs(x) * .88) : .06)); }
  hullGeo.computeVertexNormals();

  const fuseG = new G();
  const hullM = add(fuseG, hullGeo, iMat, 0, .08, 0, true); hullM.scale.set(.96, 1.15, 1); hullM.receiveShadow = true;
  add(fuseG, makeWingGeo(1.9, .56, 0, .28, .02), vMat, 0, .78, -.18, true).rotation.z = HPI;
  for (const s of [-1, 1]) add(fuseG, tube([[s * .56, .22, -2.1], [s * .68, .22, -.6], [s * .58, .2, .9], [s * .32, .16, 2.3], [s * .08, .12, 3.35]], 20, .045, 6), vMat);
  add(fuseG, tube([[0, .82, .45], [0, .66, 1.6], [0, .32, 3.1]], 14, .055, 8), vMat);
  group.add(fuseG);

  add(group, latheZ([[-3.12,.36],[-3.14,.44],[-3.1,.54],[-3,.62],[-2.86,.66],[-2.7,.67],[-2.54,.66],[-2.42,.62],[-2.38,.56],[-2.4,.48],[-2.62,.44],[-2.9,.42],[-3.08,.38],[-3.12,.36]], 28), vMat, 0, .14, 0, true);
  const engG = new G(); engG.position.set(0, .14, -2.72);
  add(engG, cyl(.24, .26, .38, 16), dMat).rotation.x = HPI; add(engG, tor(.38, .045, 8, 24), bMat, 0, 0, .08);
  const cylG = cyl(.085, .075, .28, 10), headG = cyl(.095, .095, .08, 10);
  for (let c = 0; c < 9; c++) { const cp = new G(); cp.rotation.z = (c * PI2) / 9; add(cp, cylG, dMat, 0, .36, 0); add(cp, headG, bMat, 0, .49, 0); engG.add(cp); }
  group.add(engG);

  const nosePropGroup = new G(); nosePropGroup.position.set(0, .14, -3.18);
  add(nosePropGroup, latheZ([[-.46,.005],[-.42,.06],[-.34,.14],[-.22,.22],[-.1,.27],[.02,.29],[.05,.01]], 20), bMat);
  const bladesG = new G(), bladeGeo = makeBladeGeo();
  for (let b = 0; b < 3; b++) { const bp = new G(); bp.rotation.z = (b * PI2) / 3; add(bp, bladeGeo, bladeMat, 0, .12, 0); bladesG.add(bp); }
  nosePropGroup.add(bladesG);
  const blurMat = bas({ map: blurTex, transparent: true, opacity: .45, side: DS, depthWrite: false });
  add(nosePropGroup, new Cir(1.22, 32), blurMat, 0, 0, -.02); group.add(nosePropGroup);

  const canG = new G(); canG.position.set(0, .66, -.45);
  add(canG, sph(.6, 20, 14, 0, PI2, 0, Math.PI * .54), cMat).scale.set(.88, .84, 2.05);
  for (const zOff of [-.52, -.05, .45]) add(canG, tor(.51, .02, 6, 18, Math.PI), bMat, 0, .02, zOff).scale.set(.9, .9, 1);
  add(canG, tube([[0, .14, -1.16], [0, .49, -.35], [0, .46, .55], [0, .18, 1.12]], 14, .018, 6), bMat); group.add(canG);

  const pilG = new G(); add(pilG, cyl(.22, .26, .46, 10), dMat, 0, .68, -.35);
  add(pilG, tor(.18, .045, 6, 12), iMat, 0, .9, -.35).rotation.x = HPI; add(pilG, sph(.16, 12, 10), bMat, 0, 1.03, -.38); group.add(pilG);

  // 3. Authentic 3D Lit Cockpit
  const cockpitG = new G(); cockpitG.visible = false;
  const coamMat = std({ color: '#2b342b', roughness: .62, metalness: .28, bumpMap: rivet, bumpScale: .008 });
  const coamHood = add(cockpitG, cyl(.46, .48, .28, 18, 1, false, Math.PI * .55, Math.PI * .9), coamMat, 0, 1.02, -1.12);
  coamHood.rotation.x = HPI; coamHood.scale.set(1.08, 1, .34);
  const coamRail = add(cockpitG, tor(.45, .014, 6, 18, Math.PI * .9), bMat, 0, 1.02, -.99);
  coamRail.rotation.z = Math.PI * .05; coamRail.scale.set(1.08, .34, 1);
  add(cockpitG, new Pln(.76, .23), std({ map: panelTex, emissiveMap: panelTex, emissive: '#fff', emissiveIntensity: 1.35, roughness: .35 }), 0, .99, -1.04).rotation.x = -.14;
  for (const bx of [-.275, -.095, .09, .27]) add(cockpitG, tor(.072, .008, 6, 18), bMat, bx, .992, -1.035).rotation.x = -.14;
  add(cockpitG, box(.11, .08, .18), dMat, .32, .72, -.88);
  for (const [qx, qcol] of [[.295, vMat], [.345, bMat]]) { add(cockpitG, cyl(.008, .008, .14, 6), bMat, qx, .8, -.89).rotation.x = -.25; add(cockpitG, sph(.022, 8, 8), qcol, qx, .87, -.91); }
  const archBar = add(cockpitG, tor(.86, .018, 6, 18, Math.PI * .76), dMat, 0, 1.02, -.8); archBar.rotation.z = Math.PI * .12; archBar.scale.set(1, .56, 1);
  add(cockpitG, cyl(.048, .052, .068, 12), coamMat, 0, 1.44, -.82); add(cockpitG, new Cir(.036, 12), bas({ color: '#93c5fd' }), 0, 1.44, -.784);
  for (const s of [-1, 1]) add(cockpitG, tube([[s * .45, 1.02, -1.08], [s * .36, 1.44, -.8]], 6, .016, 6), bMat);
  group.add(cockpitG);

  // 4. Gull-Wings, Floats, Flaps, Ailerons & Gear
  const wingG = new G(), ailPiv = [], flpPiv = [], iwGeo = makeWingGeo(1.85, 2.5, .02, .125, .015), owGeo = makeWingGeo(1.62, 3.85, .02, .115, .015), tipGeo = makeWingGeo(1.26, .72, .015, .1, .02), flpGeo = makeWingGeo(.42, 1.72, 0, .09, .008), ailGeo = makeWingGeo(.36, 2.05, 0, .09, .008), ponGeo = latheZ([[-1.45,.005],[-1.35,.08],[-1.1,.18],[-.75,.24],[-.35,.26],[.1,.25],[.55,.22],[.95,.16],[1.25,.09],[1.45,.015]], 18);

  for (const s of [-1, 1]) {
    const iw = add(wingG, iwGeo, iMat, s * 1.42, .94, -.15, true); iw.rotation.z = s * .16; iw.receiveShadow = true;
    const ow = add(wingG, owGeo, iMat, s * 4.5, 1.11, -.08, true); ow.rotation.z = s * -.025; ow.receiveShadow = true;
    add(wingG, tipGeo, vMat, s * 6.72, 1.07, -.02, true).rotation.z = s * -.025;
    for (const zOff of [-.55, .22]) add(wingG, cyl(.036, .036, 2.32, 8), bMat, s * 1.72, .42, zOff).rotation.z = s * -1.06;
    add(wingG, ponGeo, iMat, s * 3.85, -.34, -.12, true).scale.set(.92, .98, 1);
    add(wingG, cyl(.24, .24, .16, 14), vMat, s * 3.85, -.34, -.58).rotation.x = HPI;
    for (const zOff of [-.46, .22]) add(wingG, cyl(.032, .032, 1.48, 8), bMat, s * 3.85, .38, zOff);
    const fp = new G(); fp.position.set(s * 2.05, 1.04, .78); fp.rotation.z = s * .16;
    add(fp, flpGeo, vMat, 0, 0, .2); wingG.add(fp); flpPiv.push({ pivot: fp, side: s });
    const ap = new G(); ap.position.set(s * 5.02, 1.09, .74); ap.rotation.z = s * -.025;
    add(ap, ailGeo, vMat, 0, 0, .18); wingG.add(ap); ailPiv.push({ pivot: ap, side: s });
  }
  group.add(wingG);

  const boomGeo = latheZ([[-.25,.17],[.5,.16],[1.5,.14],[2.6,.125],[3.6,.11],[4.5,.095],[5.15,.08],[5.38,.02]], 16);
  const vStabGeo = makeFinGeo(1.02, 1.44, .1), rudGeo = makeFinGeo(.4, 1.28, .09), hStabGeo = makeWingGeo(.92, 3.85, 0, .1, .012), elevGeo = makeWingGeo(.36, 3.62, 0, .09, .008), rudPiv = [];
  for (const s of [-1, 1]) {
    add(group, boomGeo, iMat, s * 1.85, .96, 0, true); add(group, vStabGeo, vMat, s * 1.85, 1.62, 4.82, true);
    const rp = new G(); rp.position.set(s * 1.85, 1.62, 5.34); add(rp, rudGeo, iMat, 0, 0, .19); group.add(rp); rudPiv.push(rp);
  }
  add(group, hStabGeo, iMat, 0, 1.98, 4.84, true);
  const elevPiv = new G(); elevPiv.position.set(0, 1.98, 5.32); add(elevPiv, elevGeo, vMat, 0, 0, .18); group.add(elevPiv);

  const gearPiv = [], ngp = new G(); ngp.position.set(0, -.45, -1.95);
  add(ngp, cyl(.045, .04, .82, 8), dMat, 0, -.38, 0); add(ngp, cyl(.21, .21, .15, 14), tMat, 0, -.8, 0).rotation.z = HPI;
  group.add(ngp); gearPiv.push({ pivot: ngp, axis: 'x', retractAngle: -1.45 });
  for (const s of [-1, 1]) {
    const mgp = new G(); mgp.position.set(s * .78, -.35, .35);
    add(mgp, cyl(.055, .045, .96, 8), dMat, s * .16, -.45, 0).rotation.z = s * .22;
    add(mgp, cyl(.27, .27, .19, 14), tMat, s * .28, -.9, 0).rotation.z = HPI; group.add(mgp); gearPiv.push({ pivot: mgp, axis: 'z', retractAngle: s * 1.38 });
  }

  // WEP amber-blue shock cone & strobes
  const exMat = bas({ color: '#ff9642', transparent: true, opacity: .36, blending: AB, side: DS, depthWrite: false });
  const exCone = add(group, new Con(.22, 1.04, 14, 1, true), exMat, 0, -.34, -2.02); exCone.rotation.x = HPI;
  const shockMat = bas({ color: '#8ae2ff', transparent: true, opacity: 0, blending: AB, side: DS, depthWrite: false });
  add(group, new Con(.11, .72, 12, 1, true), shockMat, 0, -.34, -2.14).rotation.x = HPI;
  const mkStrobe = (color, x, y, z) => {
    const h = new G(); h.position.set(x, y, z); add(h, sph(.08, 8, 8), bas({ color }));
    add(h, sph(.22, 10, 10), bas({ color, transparent: true, opacity: .48, blending: AB, depthWrite: false })); group.add(h); return h;
  };
  mkStrobe('#ff2b2b', -7.08, 1.07, -.02); mkStrobe('#2dff6a', 7.08, 1.07, -.02);
  const tailStrobe = mkStrobe('#ffffff', 0, 2.04, 5.44);

  const TRAIL_LEN = 24, trails = [];
  for (const side of [-1, 1]) {
    const pts = new Float32Array(TRAIL_LEN * 6), cols = new Float32Array(TRAIL_LEN * 6), idx = [];
    for (let i = 0; i < TRAIL_LEN; i++) {
      const f = Math.pow(1 - i / (TRAIL_LEN - 1), 1.5);
      for (let v = 0; v < 2; v++) { const c = (i * 2 + v) * 3; cols[c] = .85 * f; cols[c + 1] = .94 * f; cols[c + 2] = f; }
      if (i < TRAIL_LEN - 1) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, b, c, b, d, c); }
    }
    const geo = new Buf(); geo.setAttribute('position', new Attr(pts, 3)); geo.setAttribute('color', new Attr(cols, 3)); geo.setIndex(idx);
    const mat = bas({ vertexColors: true, transparent: true, opacity: .42, blending: AB, side: DS, depthWrite: false });
    group.add(new M(geo, mat)); trails.push({ geo, mat, side });
  }

  let gearDeploy = 1, firstUpd = true, clock = 0, cockpitMode = false;
  const activeDrops = [], amberCol = new Col('#ff9642'), wepBlueCol = new Col('#5ec8ff');

  function updateAircraftVisuals(fs = {}, ct = {}, dt = .016) {
    const sdt = clamp(dt, .001, .1), thr = fs.throttle ?? .65, spd = fs.airspeed ?? 45, roll = ct.roll ?? 0, pitch = ct.pitch ?? 0, yaw = ct.yaw ?? 0, flaps = ct.flaps ?? 0, wep = Boolean(ct.wep || fs.wep), tGear = fs.gearDown === false || ct.gear === false ? 0 : 1;

    bladesG.rotation.z += (14 + thr * 46 + (wep ? 16 : 0)) * sdt;
    const fadeOp = cockpitMode ? .06 : .12;
    bladeMat.opacity = thr > .22 ? fadeOp : lerp(1, fadeOp, thr / .22);
    blurMat.opacity = clamp(.42 + thr * .16, .42, .58);
    exMat.color.lerpColors(amberCol, wepBlueCol, wep ? .78 : 0);
    exMat.opacity = .12 + thr * .42 + (wep ? .26 : 0);
    exCone.scale.set(1, .7 + thr * .7 + (wep ? .5 : 0), 1);
    shockMat.opacity = wep ? .55 : thr * .12;

    for (const a of ailPiv) a.pivot.rotation.x = lerp(a.pivot.rotation.x, roll * a.side * .48, .25);
    for (const f of flpPiv) f.pivot.rotation.x = lerp(f.pivot.rotation.x, flaps * .55, .18);
    elevPiv.rotation.x = lerp(elevPiv.rotation.x, -pitch * .42, .25);
    for (const r of rudPiv) r.rotation.y = lerp(r.rotation.y, -yaw * .42, .25);

    if (firstUpd || (dt >= .05 && fs.gearDown === false)) { gearDeploy = tGear; firstUpd = false; }
    else gearDeploy = lerp(gearDeploy, tGear, Math.min(1, sdt * 4.5));
    const ret = 1 - gearDeploy;
    for (const gp of gearPiv) { gp.pivot.rotation[gp.axis] = gp.retractAngle * ret; gp.pivot.visible = gearDeploy > .08; }

    clock += sdt; tailStrobe.visible = (clock % 1.2) < .14;
    const ta = clamp((spd - 26) / 52, 0, .54);
    for (const tr of trails) {
      tr.mat.opacity = ta; const arr = tr.geo.attributes.position.array;
      for (let k = 0; k < TRAIL_LEN; k++) {
        const w = .095 * (1 - k / (TRAIL_LEN - 1)), cx = tr.side * 7.04 + Math.sin(clock * 9 + k * .4) * k * .012, cy = 1.07 + Math.cos(clock * 7 + k * .35) * k * .01, cz = .18 + k * (.42 + spd * .008), i0 = k * 6;
        arr[i0] = cx - w; arr[i0 + 1] = cy; arr[i0 + 2] = cz; arr[i0 + 3] = cx + w; arr[i0 + 4] = cy; arr[i0 + 5] = cz;
      }
      tr.geo.attributes.position.needsUpdate = true;
    }
  }

  function stepDrop(d, dt) {
    d.age += dt;
    if (!d.landed) {
      d.vy = Math.max(-13.5, d.vy - 9.8 * dt); d.group.position.y += d.vy * dt; d.group.rotation.z = Math.sin(d.age * 2.8) * .12;
      const gy = Math.max(0, getTerrainHeight(d.group.position.x, d.group.position.z));
      if (d.group.position.y <= gy + .65) { d.group.position.y = gy + .65; d.group.rotation.z = 0; d.landed = true; d.chute.scale.set(1.2, .25, 1.2); d.chute.position.y = 1.1; }
    }
    if (d.smoke) { const s = 1 + .18 * Math.sin(d.age * 4.5); d.smoke.scale.set(s, s * 1.2, s); }
  }

  function spawnSupplyDrop(scene, pos, initialAge = 0) {
    if (!scene || !pos) return null;
    const drop = new G(); drop.position.set(pos.x, pos.y - 1.5, pos.z);
    add(drop, box(1.6, 1.3, 1.6), std({ color: '#d89b3c', roughness: .68 }));
    add(drop, box(1.66, 1.36, .18), dMat); add(drop, box(.18, 1.36, 1.66), dMat);
    const chute = add(drop, sph(2.6, 16, 8, 0, PI2, 0, Math.PI * .52), std({ map: chuteTex, side: DS, roughness: .8 }), 0, 3.8, 0);
    const sp = []; for (const [cx, cz] of [[-.68, -.68], [.68, -.68], [.68, .68], [-.68, .68]]) sp.push(cx, .62, cz, cx * 3.1, 3.8, cz * 3.1);
    const sg = new Buf(); sg.setAttribute('position', new FAttr(sp, 3)); drop.add(new LSeg(sg, new LMat({ color: '#e5e0d5' })));
    add(drop, sph(.38, 8, 8), bas({ color: '#2dff9a' }), 0, .85, 0);
    const smoke = add(drop, sph(.95, 10, 8), bas({ color: '#2dff9a', transparent: true, opacity: .42, blending: AB, depthWrite: false }), 0, 1.35, 0);
    scene.add(drop); const e = { group: drop, chute, smoke, vy: -2.5, landed: false, age: 0 };
    if (initialAge > 0) { const n = Math.max(1, Math.ceil(initialAge / .1)); for (let i = 0; i < n; i++) stepDrop(e, initialAge / n); }
    activeDrops.push(e); return e;
  }

  function updateSupplyDrops(scene, dt = .016) {
    const sdt = clamp(dt, .001, .1);
    for (let i = activeDrops.length - 1; i >= 0; i--) { const d = activeDrops[i]; stepDrop(d, sdt); if (d.age > 35 && scene) { scene.remove(d.group); activeDrops.splice(i, 1); } }
  }

  function setCockpitView(isCockpit) {
    cockpitMode = Boolean(isCockpit); pilG.visible = !cockpitMode; canG.visible = !cockpitMode; cockpitG.visible = cockpitMode;
  }

  return { group, cockpitEyeOffset: new V3(0, 1.24, -.44), nosePropGroup, setCockpitView, updateAircraftVisuals, spawnSupplyDrop, updateSupplyDrops };
}
