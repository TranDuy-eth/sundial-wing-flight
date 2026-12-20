/**
 * Sundial Wing — Missions, Ring Circuits, Supply Drops & Showcase Presets
 */
import { RUNWAYS, THERMALS } from './world-terrain.js';
import { createInitialFlightState, headingDegToYaw, normalizeHeadingDeg } from './flight-physics.js';

export function updateMissionRuntime(rt, fs, actions = {}, dt = 1 / 60) {
  if (!rt || !fs) return rt;
  rt.events = { ringCleared: false, supplyDropped: false, completedNow: false };
  if (rt.completed || fs.crashed) return rt;
  rt.elapsedSec += Math.max(0, dt || 0);

  if (rt.activeRingIndex < rt.rings.length) {
    const r = rt.rings[rt.activeRingIndex];
    if (Math.hypot(fs.x - r.x, fs.y - r.y, fs.z - r.z) <= r.radius + 14) {
      r.cleared = true;
      rt.activeRingIndex += 1;
      rt.score += 250;
      rt.events.ringCleared = true;
      if (rt.activeRingIndex < rt.rings.length) {
        pushRadio(rt, 'NAV TELEMETRY', `Ring ${rt.activeRingIndex}/${rt.rings.length} cleared! Next: ${rt.rings[rt.activeRingIndex].label}.`);
      } else {
        pushRadio(rt, 'TOWER APPROACH', `All rings cleared! Cleared to land ${rt.sortie.targetRunwayId.toUpperCase()} — gear down, flaps set.`);
      }
    }
  }

  if (actions.dropPressed && rt.dropsRemaining > 0 && rt.dropZones.length > 0) {
    rt.dropsRemaining -= 1;
    rt.events.supplyDropped = true;
    let best = null, bestD = Infinity;
    for (const dz of rt.dropZones) {
      if (dz.dropped) continue;
      const d = Math.hypot(fs.x - dz.x, fs.z - dz.z);
      if (d < bestD) { bestD = d; best = dz; }
    }
    if (best && bestD <= best.radius + 75) {
      best.dropped = true;
      best.accuracyM = Math.round(bestD);
      const pts = bestD <= 40 ? 450 : bestD <= 90 ? 320 : 180;
      rt.score += pts;
      pushRadio(rt, 'GROUND TEAM', `Crate away! Landed ${Math.round(bestD)}m from ${best.name} (+${pts} pts).`);
    } else {
      pushRadio(rt, 'GROUND TEAM', 'Supply crate drifted off-target! Line up over an emerald drop beacon.');
    }
  }

  if (
    rt.activeRingIndex >= rt.rings.length && rt.dropsRemaining === 0 &&
    fs.onGround && fs.landedRunwayId === rt.sortie.targetRunwayId && fs.speedKt < 24
  ) {
    rt.completed = true;
    rt.events.completedNow = true;
    const smooth = Math.max(0, Math.round((650 + fs.touchdownFpm) * 0.6));
    rt.score += 500 + smooth + Math.round(fs.fuelPct * 8);
    pushRadio(rt, 'TOWER CONTROL', `Touchdown confirmed (${fs.touchdownFpm} fpm). Sortie complete! Score: ${rt.score}.`);
  }
  return rt;
}

export function createMissionRuntime(sortieId, getTerrainHeight) {
  const sortie = SORTIES.find((s) => s.id === sortieId) || SORTIES[0];
  const depRwy = resolveRunway(sortie.departureRunwayId);
  const tgtRwy = resolveRunway(sortie.targetRunwayId);
  let rings = [], dropZones = [], spawn = {};

  if (sortie.id === 'halcyon-mail') {
    const pts = [
      { x: -170, z: 381, agl: 86, yaw: 0.28 },
      { x: -120, z: 120, agl: 92, yaw: -0.15 },
      { x: -250, z: -290, agl: 96, yaw: 0.42 },
      { x: 180, z: -580, agl: 92, yaw: 1.35 }
    ];
    rings = pts.map((p, i) => buildRing(i, 6, p.x, p.z, p.agl, p.yaw, 38, getTerrainHeight));
    rings.push(...buildGlideslopeRings(4, 6, tgtRwy, getTerrainHeight));
    const sx = depRwy.x + Math.sin(depRwy.yaw) * 180, sz = depRwy.z - Math.cos(depRwy.yaw) * 180;
    const sg = safeH(getTerrainHeight, sx, sz);
    spawn = {
      x: sx, y: Math.max(sg + 88, depRwy.elevationM + 88), z: sz,
      yaw: Math.atan2(rings[0].x - sx, -(rings[0].z - sz)), pitch: 0.02, roll: 0,
      speedKt: 118, throttle: 0.74, fuelPct: sortie.startFuelPct, windKt: sortie.windKt, windDirDeg: sortie.windDirDeg, onGround: false
    };
  } else if (sortie.id === 'cragwatch-drop') {
    const pts = [{ x: 860, z: -120, agl: 88, yaw: -0.45 }, { x: 460, z: -560, agl: 78, yaw: -0.58 }];
    rings = pts.map((p, i) => buildRing(i, 4, p.x, p.z, p.agl, p.yaw, 36, getTerrainHeight));
    rings.push(...buildGlideslopeRings(2, 4, tgtRwy, getTerrainHeight));
    const g1 = safeH(getTerrainHeight, 620, -340), g2 = safeH(getTerrainHeight, 240, -780);
    dropZones = [
      { id: 'dz-alpha', name: 'Gorge Camp Alpha', x: 620, y: g1 + 2, z: -340, radius: 90, dropped: false, accuracyM: null },
      { id: 'dz-bravo', name: 'North Ridge Outpost', x: 240, y: g2 + 2, z: -780, radius: 90, dropped: false, accuracyM: null }
    ];
    const sx = depRwy.x - 140, sz = depRwy.z - 220, sg = safeH(getTerrainHeight, sx, sz);
    spawn = {
      x: sx, y: Math.max(sg + 95, depRwy.elevationM + 85), z: sz,
      yaw: Math.atan2(rings[0].x - sx, -(rings[0].z - sz)), pitch: 0.01, roll: 0,
      speedKt: 126, throttle: 0.78, fuelPct: sortie.startFuelPct, windKt: sortie.windKt, windDirDeg: sortie.windDirDeg, onGround: false
    };
  } else {
    const th = Array.isArray(THERMALS) ? THERMALS : [];
    const th0 = th[0] || { x: -320, z: -980 }, th1 = th[1] || { x: -940, z: -180 };
    const pts = [
      { x: th0.x, z: th0.z, agl: 112, yaw: -2.2 },
      { x: th1.x, z: th1.z, agl: 108, yaw: -2.45 },
      { x: -1350, z: 420, agl: 96, yaw: -2.75 }
    ];
    rings = pts.map((p, i) => buildRing(i, 5, p.x, p.z, p.agl, p.yaw, 40, getTerrainHeight));
    rings.push(...buildGlideslopeRings(3, 5, tgtRwy, getTerrainHeight));
    const sx = depRwy.x - 120, sz = depRwy.z + 240, sg = safeH(getTerrainHeight, sx, sz);
    spawn = {
      x: sx, y: Math.max(sg + 115, depRwy.elevationM + 95), z: sz,
      yaw: Math.atan2(rings[0].x - sx, -(rings[0].z - sz)), pitch: -0.01, roll: 0,
      speedKt: 108, throttle: 0.45, fuelPct: sortie.startFuelPct, windKt: sortie.windKt, windDirDeg: sortie.windDirDeg, onGround: false
    };
  }

  const runtime = {
    sortie, rings, activeRingIndex: 0, dropZones, dropsRemaining: dropZones.length,
    completed: false, score: 0, elapsedSec: 0, radioLog: [],
    radioSpeaker: sortie.briefingSpeaker, radioMessage: sortie.briefingMessage, spawn,
    events: { ringCleared: false, supplyDropped: false, completedNow: false }
  };
  pushRadio(runtime, sortie.briefingSpeaker, sortie.briefingMessage);
  return runtime;
}

export function getShowcasePreset(shotName, getTerrainHeight) {
  if (shotName === 'cockpit') {
    const rt = createMissionRuntime('halcyon-mail', getTerrainHeight);
    const rwy = resolveRunway('cragwatch');
    const fx = Math.sin(rwy.yaw), fz = -Math.cos(rwy.yaw);
    const tx = rwy.x - fx * rwy.lengthM * 0.5, tz = rwy.z - fz * rwy.lengthM * 0.5;
    const ax = tx - fx * 320, az = tz - fz * 320;
    const gnd = safeH(getTerrainHeight, ax, az);
    const ay = Math.max(rwy.elevationM + 320 * Math.tan((3.0 * Math.PI) / 180) + 2.5, gnd + 18);
    const fs = createInitialFlightState({
      x: ax, y: ay, z: az, yaw: rwy.yaw, headingDeg: 140,
      pitch: -0.052, roll: 0, speedKt: 78, throttle: 0.42, flapsLevel: 2,
      gearDown: true, fuelPct: 68, integrityPct: 98, windKt: 6, windDirDeg: 240, onGround: false
    });
    fs.vsiFpm = -410;
    fs.vy = -410 / 196.8504;
    return {
      sortieId: 'halcyon-mail', cameraMode: 'cockpit', showBriefing: false, flightState: fs,
      runtimePatch: {
        activeRingIndex: 6, rings: rt.rings.map((r) => ({ ...r, cleared: true })),
        radioSpeaker: 'CRAGWATCH TOWER',
        radioMessage: 'Cleared RWY 14 · 3.0° GS · Gear down, flaps full.'
      }
    };
  }

  if (shotName === 'canyon') {
    const rt = createMissionRuntime('cragwatch-drop', getTerrainHeight);
    const ring2 = rt.rings[1];
    const ax = 665, az = -275;
    const ay = 210.3; // 690 FT ASL
    const yawToRing = Math.atan2(ring2.x - ax, -(ring2.z - az));
    const fs = createInitialFlightState({
      x: ax, y: ay, z: az, yaw: yawToRing - 0.10, pitch: -0.01, roll: -(24 * Math.PI) / 180,
      speedKt: 164, throttle: 1.0, wep: true, flapsLevel: 0, gearDown: false,
      fuelPct: 38, integrityPct: 94, windKt: 16, windDirDeg: 290, onGround: false
    });
    return {
      sortieId: 'cragwatch-drop', cameraMode: 'chase', showBriefing: false, flightState: fs,
      runtimePatch: {
        activeRingIndex: 1, rings: rt.rings.map((r, i) => ({ ...r, cleared: i < 1 })), dropsRemaining: 1,
        landingCallout: 'SUPPLY CRATE AWAY · FUEL 38%',
        radioSpeaker: 'RESCUE OPS',
        radioMessage: 'WEP active in granite canyon — parachute crate away toward Camp Alpha flare!'
      }
    };
  }

  if (shotName === 'atoll') {
    const rt = createMissionRuntime('solstice-thermal', getTerrainHeight);
    const rwy = resolveRunway('solstice');
    const tx = rwy.x, tz = rwy.z + rwy.lengthM * 0.5;
    const ax = tx, az = tz + 125;
    const ay = rwy.elevationM + 24;
    const gnd = safeH(getTerrainHeight, ax, az);
    const fs = createInitialFlightState({
      x: ax, y: ay, z: az, yaw: 0, headingDeg: 0,
      pitch: (4 * Math.PI) / 180, roll: 0.02, speedKt: 70, throttle: 0.28,
      flapsLevel: 2, gearDown: true, fuelPct: 24, integrityPct: 96,
      windKt: 9, windDirDeg: 270, aglFt: Math.round((ay - Math.max(0, gnd)) * 3.28084), onGround: false
    });
    fs.vsiFpm = -135;
    fs.vy = -135 / 196.8504;
    fs.landingCallout = 'STABILIZED FLARE · -135 FPM · XWIND 9 KT';
    return {
      sortieId: 'solstice-thermal', cameraMode: 'chase', showBriefing: false, flightState: fs,
      runtimePatch: {
        activeRingIndex: 5, rings: rt.rings.map((r) => ({ ...r, cleared: true })),
        landingCallout: 'STABILIZED FLARE · -135 FPM · XWIND 9 KT',
        radioSpeaker: 'SOLSTICE TOWER',
        radioMessage: 'Short final RWY 36 threshold — pier & lagoon clear to starboard.'
      }
    };
  }

  if (shotName === 'briefing') {
    const dep = resolveRunway('halcyon');
    const fx = Math.sin(dep.yaw), fz = -Math.cos(dep.yaw);
    const fs = createInitialFlightState({
      x: dep.x - fx * 380, y: 220, z: dep.z - fz * 380 + 110,
      headingDeg: dep.headingDeg - 18, pitch: -0.06, roll: 0.14, speedKt: 128,
      throttle: 0.7, fuelPct: 82, integrityPct: 100, windKt: 6, windDirDeg: 240, onGround: false
    });
    return { sortieId: 'halcyon-mail', cameraMode: 'chase', showBriefing: true, flightState: fs, runtimePatch: { activeRingIndex: 0 } };
  }

  // Default 'chase': 16 deg right bank over Halcyon Fjord, HDG 016 facing golden sun & Ring 1/6 ~165m ahead, lighthouse on left cape
  const rt = createMissionRuntime('halcyon-mail', getTerrainHeight);
  const yaw = headingDegToYaw(16);
  const fx = Math.sin(yaw), fz = -Math.cos(yaw);
  const ax = -215, az = 540;
  const gnd = safeH(getTerrainHeight, ax, az);
  const ay = Math.max(35.1, gnd + 28);
  const patchedRings = rt.rings.map((r, i) => (
    i === 0 ? { ...r, x: ax + fx * 165, y: 42, z: az + fz * 165, yaw } : r
  ));
  const fs = createInitialFlightState({
    x: ax, y: ay, z: az, yaw, headingDeg: 16, pitch: 0.015, roll: (16 * Math.PI) / 180,
    speedKt: 148, throttle: 0.78, flapsLevel: 0, gearDown: false,
    fuelPct: 78, integrityPct: 96, windKt: 6, windDirDeg: 240, onGround: false
  });
  return {
    sortieId: 'halcyon-mail', cameraMode: 'chase', showBriefing: false, flightState: fs,
    runtimePatch: {
      activeRingIndex: 0, rings: patchedRings,
      radioSpeaker: 'HALCYON DISPATCH',
      radioMessage: 'Coastal leg nominal — Ring 1/6 165m ahead, lighthouse off the port cape.'
    }
  };
}

const FALLBACK_RUNWAYS = [
  { id: 'halcyon', name: 'Port Halcyon RWY 09', x: -600, z: 400, elevationM: 18, headingDeg: 90, lengthM: 520, widthM: 46 },
  { id: 'cragwatch', name: 'Cragwatch RWY 14', x: 1450, z: -950, elevationM: 158, headingDeg: 140, lengthM: 480, widthM: 44 },
  { id: 'solstice', name: 'Solstice Atoll RWY 36', x: -120, z: -2100, elevationM: 16, headingDeg: 0, lengthM: 540, widthM: 46 }
];

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const safeH = (fn, x, z) => {
  if (typeof fn !== 'function') return 12;
  const h = fn(x, z);
  return Number.isFinite(h) ? h : 12;
};

function resolveRunway(id) {
  const list = Array.isArray(RUNWAYS) && RUNWAYS.length ? RUNWAYS : FALLBACK_RUNWAYS;
  const f = list.find((r) => r && r.id === id) || FALLBACK_RUNWAYS.find((r) => r.id === id) || FALLBACK_RUNWAYS[0];
  let cx = f.x ?? 0, cz = f.z ?? 0;
  let headingDeg = typeof f.headingDeg === 'number'
    ? f.headingDeg
    : typeof f.headingRad === 'number'
      ? normalizeHeadingDeg((f.headingRad * 180) / Math.PI)
      : 0;
  let lengthM = f.lengthM ?? f.length ?? 520;
  let elevationM = f.elevationM ?? f.y ?? 16;
  if (f.start && f.end) {
    cx = (f.start.x + f.end.x) * 0.5;
    cz = (f.start.z + f.end.z) * 0.5;
    const dx = f.end.x - f.start.x, dz = f.end.z - f.start.z;
    lengthM = Math.hypot(dx, dz);
    headingDeg = normalizeHeadingDeg((Math.atan2(dx, -dz) * 180) / Math.PI);
    elevationM = f.elevationM ?? f.start.y ?? f.y ?? 16;
  }
  return { id: f.id || id, name: f.name || id, x: cx, z: cz, headingDeg, yaw: headingDegToYaw(headingDeg), lengthM, widthM: f.widthM ?? f.width ?? 34, elevationM };
}

function buildRing(index, total, x, z, agl, yaw, radius, getTerrainHeight, label) {
  const groundH = safeH(getTerrainHeight, x, z);
  return {
    index, total, x, y: groundH + clamp(agl, 24, 140), z, yaw,
    radius: radius ?? 36, cleared: false, label: label || `Ring ${index + 1}/${total}`
  };
}

function buildGlideslopeRings(startIndex, total, tgtRwy, getTerrainHeight) {
  const fx = Math.sin(tgtRwy.yaw), fz = -Math.cos(tgtRwy.yaw);
  const tx = tgtRwy.x - fx * tgtRwy.lengthM * 0.5, tz = tgtRwy.z - fz * tgtRwy.lengthM * 0.5;
  const ox = tx - fx * 780, oz = tz - fz * 780;
  const ix = tx - fx * 155, iz = tz - fz * 155;
  const og = safeH(getTerrainHeight, ox, oz), ig = safeH(getTerrainHeight, ix, iz);
  const oAgl = clamp(Math.max(tgtRwy.elevationM + 88, og + 64) - og, 24, 140);
  const iAgl = clamp(Math.max(tgtRwy.elevationM + 19, ig + 24) - ig, 24, 140);
  return [
    buildRing(startIndex, total, ox, oz, oAgl, tgtRwy.yaw, 38, getTerrainHeight, 'Outer Glideslope'),
    buildRing(startIndex + 1, total, ix, iz, iAgl, tgtRwy.yaw, 34, getTerrainHeight, 'Final Approach')
  ];
}

function pushRadio(rt, speaker, message) {
  rt.radioSpeaker = speaker;
  rt.radioMessage = message;
  rt.radioLog.push({ t: Math.round(rt.elapsedSec), speaker, message });
  if (rt.radioLog.length > 16) rt.radioLog.shift();
}

export const SORTIES = [
  {
    id: 'halcyon-mail',
    code: 'HALCYON MAIL',
    title: 'Sortie I: Halcyon Fjord Mail Circuit',
    subtitle: '6 Coastal Rings -> Land Cragwatch RWY 14',
    departureRunwayId: 'halcyon',
    targetRunwayId: 'cragwatch',
    startFuelPct: 82,
    windKt: 6,
    windDirDeg: 240,
    briefingSpeaker: 'HALCYON DISPATCH',
    briefingMessage: 'Morning mail run is green. Thread the 6 coastal fjord rings and touch down on Cragwatch RWY 14.'
  },
  {
    id: 'cragwatch-drop',
    code: 'GORGE RESCUE',
    title: 'Sortie II: Gorge Gale Rescue Drop',
    subtitle: '4 Canyon Rings + 2 Supply Drops -> Solstice RWY 36',
    departureRunwayId: 'cragwatch',
    targetRunwayId: 'solstice',
    startFuelPct: 74,
    windKt: 16,
    windDirDeg: 290,
    briefingSpeaker: 'CRAGWATCH TOWER',
    briefingMessage: 'Crosswind 16 kt in the gorge. Fly the 4 canyon rings, release 2 supply crates over the emerald beacons, then land Solstice RWY 36.'
  },
  {
    id: 'solstice-thermal',
    code: 'SOLSTICE ATOLL',
    title: 'Sortie III: Solstice Ridge Thermal Trial',
    subtitle: '30% Fuel Ration · Ride Thermals -> Halcyon RWY 09',
    departureRunwayId: 'solstice',
    targetRunwayId: 'halcyon',
    startFuelPct: 30,
    windKt: 10,
    windDirDeg: 190,
    briefingSpeaker: 'SOLSTICE OPS',
    briefingMessage: 'Fuel rationed to 30%. Throttle back, ride ridge thermals to conserve Avgas, and bring her home to Port Halcyon RWY 09.'
  }
];
