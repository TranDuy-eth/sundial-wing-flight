/**
 * Sundial Wing — Missions, Ring Circuits, Supply Drops & Showcase Presets
 */
import { RUNWAYS, THERMALS } from './world-terrain.js';
import {
  createInitialFlightState,
  headingDegToYaw,
  normalizeHeadingDeg,
  yawToHeadingDeg,
  M_TO_FT
} from './flight-physics.js';

const FALLBACK_RUNWAYS = [
  { id: 'halcyon', name: 'Port Halcyon RWY 09', x: -1650, z: 1150, elevationM: 4, headingDeg: 90, lengthM: 540, widthM: 34 },
  { id: 'cragwatch', name: 'Cragwatch RWY 14', x: 1180, z: 420, elevationM: 38, headingDeg: 140, lengthM: 500, widthM: 32 },
  { id: 'solstice', name: 'Solstice Ridge RWY 36', x: 180, z: -1580, elevationM: 64, headingDeg: 0, lengthM: 520, widthM: 32 }
];

function getRunwayList() {
  if (Array.isArray(RUNWAYS) && RUNWAYS.length > 0) return RUNWAYS;
  if (RUNWAYS && typeof RUNWAYS === 'object') return Object.values(RUNWAYS);
  return FALLBACK_RUNWAYS;
}

function resolveRunway(id) {
  const list = getRunwayList();
  const found =
    list.find((r) => r && r.id === id) ||
    FALLBACK_RUNWAYS.find((r) => r.id === id) ||
    FALLBACK_RUNWAYS[0];

  let cx = found.x ?? 0;
  let cz = found.z ?? 0;
  let headingDeg = typeof found.headingDeg === 'number'
    ? found.headingDeg
    : typeof found.headingRad === 'number'
      ? normalizeHeadingDeg((found.headingRad * 180) / Math.PI)
      : 0;
  let lengthM = found.lengthM ?? found.length ?? 520;
  let widthM = found.widthM ?? found.width ?? 32;
  let elevationM = found.elevationM ?? found.y ?? 8;

  if (found.start && found.end) {
    cx = (found.start.x + found.end.x) * 0.5;
    cz = (found.start.z + found.end.z) * 0.5;
    const dx = found.end.x - found.start.x;
    const dz = found.end.z - found.start.z;
    lengthM = Math.hypot(dx, dz);
    headingDeg = normalizeHeadingDeg((Math.atan2(dx, -dz) * 180) / Math.PI);
    elevationM = found.elevationM ?? found.start.y ?? found.y ?? 8;
  }

  return {
    id: found.id || id,
    name: found.name || id,
    x: cx,
    z: cz,
    headingDeg,
    yaw: headingDegToYaw(headingDeg),
    lengthM,
    widthM,
    elevationM
  };
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function safeTerrainHeight(getTerrainHeight, x, z) {
  if (typeof getTerrainHeight !== 'function') return 12;
  const h = getTerrainHeight(x, z);
  return Number.isFinite(h) ? h : 12;
}

function buildRing(index, total, x, z, aglOffsetM, yaw, radius, getTerrainHeight, label) {
  const groundH = safeTerrainHeight(getTerrainHeight, x, z);
  const safeAgl = clamp(aglOffsetM, 24, 140);
  return {
    index,
    total,
    x,
    y: groundH + safeAgl,
    z,
    yaw,
    radius: radius ?? 36,
    cleared: false,
    label: label || `Ring ${index + 1}/${total}`
  };
}

function buildGlideslopeRings(startIndex, total, targetRunway, getTerrainHeight) {
  const rwyYaw = targetRunway.yaw;
  const fx = Math.sin(rwyYaw);
  const fz = -Math.cos(rwyYaw);
  const thresholdDist = targetRunway.lengthM * 0.5;
  const tx = targetRunway.x - fx * thresholdDist;
  const tz = targetRunway.z - fz * thresholdDist;

  // Outer approach ring (~780m before threshold) & inner final ring (155m before threshold)
  const outerX = tx - fx * 780;
  const outerZ = tz - fz * 780;
  const innerX = tx - fx * 155;
  const innerZ = tz - fz * 155;

  const outerGround = safeTerrainHeight(getTerrainHeight, outerX, outerZ);
  const innerGround = safeTerrainHeight(getTerrainHeight, innerX, innerZ);

  const outerDesiredY = Math.max(targetRunway.elevationM + 88, outerGround + 64);
  const innerDesiredY = Math.max(targetRunway.elevationM + 19, innerGround + 24);

  const outerAgl = clamp(outerDesiredY - outerGround, 24, 140);
  const innerAgl = clamp(innerDesiredY - innerGround, 24, 140);

  return [
    buildRing(startIndex, total, outerX, outerZ, outerAgl, rwyYaw, 38, getTerrainHeight, 'Outer Glideslope'),
    buildRing(startIndex + 1, total, innerX, innerZ, innerAgl, rwyYaw, 34, getTerrainHeight, 'Final Approach')
  ];
}

export const SORTIES = [
  {
    id: 'halcyon-mail',
    title: 'Sortie I: Halcyon Fjord Mail Circuit',
    subtitle: '6 Coastal Rings -> Land Cragwatch RWY 14',
    departureRunwayId: 'halcyon',
    targetRunwayId: 'cragwatch',
    startFuelPct: 82,
    windKt: 6,
    windDirDeg: 240,
    briefingSpeaker: 'HALCYON DISPATCH',
    briefingMessage:
      'Morning mail run is green. Thread the 6 coastal fjord rings and touch down on Cragwatch RWY 14.'
  },
  {
    id: 'cragwatch-drop',
    title: 'Sortie II: Gorge Gale Rescue Drop',
    subtitle: '4 Canyon Rings + 2 Supply Drops -> Solstice RWY 36',
    departureRunwayId: 'cragwatch',
    targetRunwayId: 'solstice',
    startFuelPct: 74,
    windKt: 16,
    windDirDeg: 290,
    briefingSpeaker: 'CRAGWATCH TOWER',
    briefingMessage:
      'Crosswind 16 kt in the gorge. Fly the 4 canyon rings, release 2 supply crates over the emerald beacons, then land Solstice RWY 36.'
  },
  {
    id: 'solstice-thermal',
    title: 'Sortie III: Solstice Ridge Thermal Trial',
    subtitle: '30% Fuel Ration · Ride Thermals -> Halcyon RWY 09',
    departureRunwayId: 'solstice',
    targetRunwayId: 'halcyon',
    startFuelPct: 30,
    windKt: 10,
    windDirDeg: 190,
    briefingSpeaker: 'SOLSTICE OPS',
    briefingMessage:
      'Fuel rationed to 30%. Throttle back, ride ridge thermals to conserve Avgas, and bring her home to Port Halcyon RWY 09.'
  }
];

function pushRadio(runtime, speaker, message) {
  runtime.radioSpeaker = speaker;
  runtime.radioMessage = message;
  runtime.radioLog.push({
    t: Math.round(runtime.elapsedSec),
    speaker,
    message
  });
  if (runtime.radioLog.length > 16) {
    runtime.radioLog.shift();
  }
}

export function createMissionRuntime(sortieId, getTerrainHeight) {
  const sortie = SORTIES.find((s) => s.id === sortieId) || SORTIES[0];
  const depRwy = resolveRunway(sortie.departureRunwayId);
  const tgtRwy = resolveRunway(sortie.targetRunwayId);

  let rings = [];
  let dropZones = [];
  let spawn = {};

  if (sortie.id === 'halcyon-mail') {
    const pts = [
      { x: -210, z: 540, agl: 86, yaw: 0.21 },
      { x: -120, z: 120, agl: 92, yaw: -0.15 },
      { x: -250, z: -290, agl: 96, yaw: 0.42 },
      { x: 180, z: -580, agl: 92, yaw: 1.35 }
    ];
    const total = 6;
    rings = pts.map((p, i) =>
      buildRing(i, total, p.x, p.z, p.agl, p.yaw, 38, getTerrainHeight)
    );
    rings.push(...buildGlideslopeRings(4, total, tgtRwy, getTerrainHeight));

    const first = rings[0];
    const spawnX = depRwy.x + Math.sin(depRwy.yaw) * 180;
    const spawnZ = depRwy.z - Math.cos(depRwy.yaw) * 180;
    const spawnGround = safeTerrainHeight(getTerrainHeight, spawnX, spawnZ);
    const spawnYaw = Math.atan2(first.x - spawnX, -(first.z - spawnZ));
    spawn = {
      x: spawnX,
      y: Math.max(spawnGround + 88, depRwy.elevationM + 88),
      z: spawnZ,
      yaw: spawnYaw,
      pitch: 0.02,
      roll: 0,
      speedKt: 118,
      throttle: 0.74,
      fuelPct: sortie.startFuelPct,
      windKt: sortie.windKt,
      windDirDeg: sortie.windDirDeg,
      onGround: false
    };
  } else if (sortie.id === 'cragwatch-drop') {
    const pts = [
      { x: 860, z: -120, agl: 88, yaw: -0.45 },
      { x: 460, z: -560, agl: 78, yaw: -0.58 }
    ];
    const total = 4;
    rings = pts.map((p, i) =>
      buildRing(i, total, p.x, p.z, p.agl, p.yaw, 36, getTerrainHeight)
    );
    rings.push(...buildGlideslopeRings(2, total, tgtRwy, getTerrainHeight));

    const dz1Ground = safeTerrainHeight(getTerrainHeight, 620, -340);
    const dz2Ground = safeTerrainHeight(getTerrainHeight, 240, -780);
    dropZones = [
      { id: 'dz-alpha', name: 'Gorge Camp Alpha', x: 620, y: dz1Ground + 2, z: -340, radius: 90, dropped: false, accuracyM: null },
      { id: 'dz-bravo', name: 'North Ridge Outpost', x: 240, y: dz2Ground + 2, z: -780, radius: 90, dropped: false, accuracyM: null }
    ];

    const first = rings[0];
    const spawnX = depRwy.x - 140;
    const spawnZ = depRwy.z - 220;
    const spawnGround = safeTerrainHeight(getTerrainHeight, spawnX, spawnZ);
    const spawnYaw = Math.atan2(first.x - spawnX, -(first.z - spawnZ));
    spawn = {
      x: spawnX,
      y: Math.max(spawnGround + 95, depRwy.elevationM + 85),
      z: spawnZ,
      yaw: spawnYaw,
      pitch: 0.01,
      roll: 0,
      speedKt: 126,
      throttle: 0.78,
      fuelPct: sortie.startFuelPct,
      windKt: sortie.windKt,
      windDirDeg: sortie.windDirDeg,
      onGround: false
    };
  } else {
    // Sortie III: Solstice Ridge Thermal Trial
    const thermalList = Array.isArray(THERMALS) ? THERMALS : [];
    const th0 = thermalList[0] || { x: -320, z: -980 };
    const th1 = thermalList[1] || { x: -940, z: -180 };

    const pts = [
      { x: th0.x, z: th0.z, agl: 112, yaw: -2.2 },
      { x: th1.x, z: th1.z, agl: 108, yaw: -2.45 },
      { x: -1350, z: 420, agl: 96, yaw: -2.75 }
    ];
    const total = 5;
    rings = pts.map((p, i) =>
      buildRing(i, total, p.x, p.z, p.agl, p.yaw, 40, getTerrainHeight)
    );
    rings.push(...buildGlideslopeRings(3, total, tgtRwy, getTerrainHeight));

    const first = rings[0];
    const spawnX = depRwy.x - 120;
    const spawnZ = depRwy.z + 240;
    const spawnGround = safeTerrainHeight(getTerrainHeight, spawnX, spawnZ);
    const spawnYaw = Math.atan2(first.x - spawnX, -(first.z - spawnZ));
    spawn = {
      x: spawnX,
      y: Math.max(spawnGround + 115, depRwy.elevationM + 95),
      z: spawnZ,
      yaw: spawnYaw,
      pitch: -0.01,
      roll: 0,
      speedKt: 108,
      throttle: 0.45,
      fuelPct: sortie.startFuelPct,
      windKt: sortie.windKt,
      windDirDeg: sortie.windDirDeg,
      onGround: false
    };
  }

  const runtime = {
    sortie,
    rings,
    activeRingIndex: 0,
    dropZones,
    dropsRemaining: dropZones.length,
    completed: false,
    score: 0,
    elapsedSec: 0,
    radioLog: [],
    radioSpeaker: sortie.briefingSpeaker,
    radioMessage: sortie.briefingMessage,
    spawn,
    events: {
      ringCleared: false,
      supplyDropped: false,
      completedNow: false
    }
  };

  pushRadio(runtime, sortie.briefingSpeaker, sortie.briefingMessage);
  return runtime;
}

export function updateMissionRuntime(runtime, flightState, actions = {}, dt = 1 / 60) {
  if (!runtime || !flightState) return runtime;

  runtime.events = {
    ringCleared: false,
    supplyDropped: false,
    completedNow: false
  };

  if (runtime.completed || flightState.crashed) {
    return runtime;
  }

  runtime.elapsedSec += Math.max(0, dt || 0);

  // 1. Ring capture check
  if (runtime.activeRingIndex < runtime.rings.length) {
    const ring = runtime.rings[runtime.activeRingIndex];
    const dist3d = Math.hypot(
      flightState.x - ring.x,
      flightState.y - ring.y,
      flightState.z - ring.z
    );
    if (dist3d <= ring.radius + 14) {
      ring.cleared = true;
      runtime.activeRingIndex += 1;
      runtime.score += 250;
      runtime.events.ringCleared = true;

      if (runtime.activeRingIndex < runtime.rings.length) {
        const nextRing = runtime.rings[runtime.activeRingIndex];
        pushRadio(
          runtime,
          'NAV TELEMETRY',
          `Ring ${runtime.activeRingIndex}/${runtime.rings.length} cleared! Next waypoint: ${nextRing.label}.`
        );
      } else {
        pushRadio(
          runtime,
          'TOWER APPROACH',
          `All rings cleared! Cleared to land ${runtime.sortie.targetRunwayId.toUpperCase()} — gear down, flaps set.`
        );
      }
    }
  }

  // 2. Supply drop check
  if (actions.dropPressed && runtime.dropsRemaining > 0 && runtime.dropZones.length > 0) {
    runtime.dropsRemaining -= 1;
    runtime.events.supplyDropped = true;

    let bestDz = null;
    let bestDist = Infinity;
    for (let i = 0; i < runtime.dropZones.length; i++) {
      const dz = runtime.dropZones[i];
      if (dz.dropped) continue;
      const d = Math.hypot(flightState.x - dz.x, flightState.z - dz.z);
      if (d < bestDist) {
        bestDist = d;
        bestDz = dz;
      }
    }

    if (bestDz && bestDist <= bestDz.radius + 75) {
      bestDz.dropped = true;
      bestDz.accuracyM = Math.round(bestDist);
      const pts = bestDist <= 40 ? 450 : bestDist <= 90 ? 320 : 180;
      runtime.score += pts;
      pushRadio(
        runtime,
        'GROUND TEAM',
        `Crate away! Landed ${Math.round(bestDist)}m from ${bestDz.name} beacon (+${pts} pts).`
      );
    } else {
      pushRadio(
        runtime,
        'GROUND TEAM',
        'Supply crate drifted off-target! Line up directly over an emerald drop beacon.'
      );
    }
  }

  // 3. Runway landing completion check
  const allRingsDone = runtime.activeRingIndex >= runtime.rings.length;
  const allDropsDone = runtime.dropsRemaining === 0;
  if (
    allRingsDone &&
    allDropsDone &&
    flightState.onGround &&
    flightState.landedRunwayId === runtime.sortie.targetRunwayId &&
    flightState.speedKt < 24
  ) {
    runtime.completed = true;
    runtime.events.completedNow = true;
    const smoothnessBonus = Math.max(0, Math.round((650 + flightState.touchdownFpm) * 0.6));
    const fuelBonus = Math.round(flightState.fuelPct * 8);
    runtime.score += 500 + smoothnessBonus + fuelBonus;
    pushRadio(
      runtime,
      'TOWER CONTROL',
      `Touchdown confirmed (${flightState.touchdownFpm} fpm). Sortie complete! Total score: ${runtime.score}.`
    );
  }

  return runtime;
}

export function getShowcasePreset(shotName, getTerrainHeight) {
  if (shotName === 'cockpit') {
    const runtime = createMissionRuntime('halcyon-mail', getTerrainHeight);
    const tgtRwy = resolveRunway('cragwatch');
    const fx = Math.sin(tgtRwy.yaw);
    const fz = -Math.cos(tgtRwy.yaw);
    const thresholdDist = tgtRwy.lengthM * 0.5;
    const tx = tgtRwy.x - fx * thresholdDist;
    const tz = tgtRwy.z - fz * thresholdDist;

    // 315m from Cragwatch RWY 14 threshold so Ring 6/6 (155m before threshold) sits 160m ahead
    const ax = tx - fx * 315;
    const az = tz - fz * 315;
    const groundAtCam = safeTerrainHeight(getTerrainHeight, ax, az);
    const approachY = Math.max(tgtRwy.elevationM + 35, groundAtCam + 55);
    const flightState = createInitialFlightState({
      x: ax,
      y: approachY,
      z: az,
      yaw: tgtRwy.yaw,
      headingDeg: tgtRwy.headingDeg,
      pitch: -0.065,
      roll: 0.0,
      speedKt: 76,
      throttle: 0.42,
      flapsLevel: 2,
      gearDown: true,
      fuelPct: 76,
      integrityPct: 98,
      windKt: 6,
      windDirDeg: 240,
      onGround: false
    });
    flightState.vsiFpm = -260;
    flightState.vy = -260 / 196.8504;

    return {
      sortieId: 'halcyon-mail',
      cameraMode: 'cockpit',
      showBriefing: false,
      flightState,
      runtimePatch: {
        activeRingIndex: 5,
        rings: runtime.rings.map((r, i) => ({ ...r, cleared: i < 5 })),
        radioSpeaker: 'CRAGWATCH TOWER',
        radioMessage: 'Cleared to land RWY 14. Stabilized final, gear down, flaps full.'
      }
    };
  }

  if (shotName === 'canyon') {
    const runtime = createMissionRuntime('cragwatch-drop', getTerrainHeight);
    const ring2 = runtime.rings[1];
    const dz1 = runtime.dropZones[0];
    const dzX = dz1 ? dz1.x : ring2.x - 120;
    const dzZ = dz1 ? dz1.z : ring2.z - 180;
    const dirX = ring2.x - dzX;
    const dirZ = ring2.z - dzZ;
    const dirLen = Math.max(1, Math.hypot(dirX, dirZ));
    // 195m behind ring2, offset 12m right & 5m below sightline so aircraft sits right and ring/bridge/flare sit left
    const fdx = -dirX / dirLen;
    const fdz = -dirZ / dirLen;
    const rx = -fdz;
    const rz = fdx;
    const ax = ring2.x - fdx * 195 + rx * 12;
    const az = ring2.z - fdz * 195 + rz * 12;
    const groundAtAx = safeTerrainHeight(getTerrainHeight, ax, az);
    const ay = Math.max(ring2.y - 5, groundAtAx + 52);
    const yawToRing = Math.atan2(ring2.x - ax, -(ring2.z - az));
    const flightState = createInitialFlightState({
      x: ax,
      y: ay,
      z: az,
      yaw: yawToRing + 0.055,
      pitch: -0.015,
      roll: -0.32,
      speedKt: 174,
      throttle: 1.0,
      wep: true,
      flapsLevel: 0,
      gearDown: false,
      fuelPct: 68,
      integrityPct: 94,
      windKt: 16,
      windDirDeg: 290,
      onGround: false
    });

    return {
      sortieId: 'cragwatch-drop',
      cameraMode: 'chase',
      showBriefing: false,
      flightState,
      runtimePatch: {
        activeRingIndex: 1,
        rings: runtime.rings.map((r, i) => ({ ...r, cleared: i < 1 })),
        dropsRemaining: 2,
        radioSpeaker: 'RESCUE OPS',
        radioMessage: `WEP engaged in 16 kt gorge crosswind — drop zone ${dz1 ? dz1.name : 'Alpha'} dead ahead.`
      }
    };
  }

  if (shotName === 'briefing') {
    const depRwy = resolveRunway('halcyon');
    const fx = Math.sin(depRwy.yaw);
    const fz = -Math.cos(depRwy.yaw);
    const ax = depRwy.x - fx * 380;
    const az = depRwy.z - fz * 380 + 110;
    const flightState = createInitialFlightState({
      x: ax,
      y: 220,
      z: az,
      headingDeg: depRwy.headingDeg - 18,
      pitch: -0.06,
      roll: 0.14,
      speedKt: 128,
      throttle: 0.7,
      fuelPct: 82,
      integrityPct: 100,
      windKt: 6,
      windDirDeg: 240,
      onGround: false
    });

    return {
      sortieId: 'halcyon-mail',
      cameraMode: 'chase',
      showBriefing: true,
      flightState,
      runtimePatch: {
        activeRingIndex: 0
      }
    };
  }

  // Default: 'chase' — 3-layer depth vista: 165m behind Ring 1/6, offset 10m left & 4.5m below axis
  const runtime = createMissionRuntime('halcyon-mail', getTerrainHeight);
  const ring1 = runtime.rings[0];
  const fx = Math.sin(ring1.yaw);
  const fz = -Math.cos(ring1.yaw);
  const rx = Math.cos(ring1.yaw);
  const rz = Math.sin(ring1.yaw);
  const ax = ring1.x - fx * 165 - rx * 10;
  const az = ring1.z - fz * 165 - rz * 10;
  const yawToRing = Math.atan2(ring1.x - ax, -(ring1.z - az));

  const flightState = createInitialFlightState({
    x: ax,
    y: ring1.y - 4.5,
    z: az,
    yaw: yawToRing - 0.06,
    pitch: -0.02,
    roll: 0.22,
    speedKt: 146,
    throttle: 0.78,
    flapsLevel: 0,
    gearDown: false,
    fuelPct: 78,
    integrityPct: 96,
    windKt: 6,
    windDirDeg: 240,
    onGround: false
  });

  return {
    sortieId: 'halcyon-mail',
    cameraMode: 'chase',
    showBriefing: false,
    flightState,
    runtimePatch: {
      activeRingIndex: 0,
      rings: runtime.rings,
      radioSpeaker: 'HALCYON DISPATCH',
      radioMessage: 'Coastal leg nominal — Ring 1/6 ahead, fjord circuit curving past the lighthouse.'
    }
  };
}
