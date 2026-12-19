/**
 * Sundial Wing — Bush-Plane Flight Physics & Aerodynamics
 * Coordinate convention: Y is up (meters).
 *   yaw = 0 -> North (-Z, 000 deg)
 *   yaw = +PI/2 -> East (+X, 090 deg)
 *   forward horizontal = (sin(yaw), 0, -cos(yaw))
 */

export const M_TO_FT = 3.28084;
export const MS_TO_KT = 1.94384;
export const MS_TO_FPM = 196.8504;
export const KT_TO_MS = 1 / MS_TO_KT;
export const GRAVITY = 9.80665;

const AERO = {
  cleanStallKt: 48,
  flaps1StallKt: 43,
  fullFlapsStallKt: 39,
  cruiseKt: 155,
  wepKt: 195,
  overspeedKt: 202,
  maxPitchRad: 0.72,
  minPitchRad: -0.78,
  maxRollRad: 1.28,
  pitchRate: 1.45,
  rollRate: 2.35,
  yawRate: 0.82,
  fuelBurnIdle: 0.04,
  fuelBurnCruise: 0.22,
  fuelBurnWep: 0.58
};

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}

export function normalizeHeadingDeg(deg) {
  return ((deg % 360) + 360) % 360;
}

export function yawToHeadingDeg(yaw) {
  return normalizeHeadingDeg((yaw * 180) / Math.PI);
}

export function headingDegToYaw(deg) {
  return (normalizeHeadingDeg(deg) * Math.PI) / 180;
}

export function getStallSpeedKt(flapsLevel) {
  if (flapsLevel >= 2) return AERO.fullFlapsStallKt;
  if (flapsLevel === 1) return AERO.flaps1StallKt;
  return AERO.cleanStallKt;
}

/**
 * Resolves a runway's center, heading, length, width, and elevation
 * regardless of whether the terrain module uses center+heading or start/end endpoints.
 */
function resolveRunwayGeometry(runway) {
  if (!runway) return null;
  let cx = runway.x ?? 0;
  let cz = runway.z ?? 0;
  let headingDeg = typeof runway.headingDeg === 'number'
    ? runway.headingDeg
    : typeof runway.headingRad === 'number'
      ? normalizeHeadingDeg((runway.headingRad * 180) / Math.PI)
      : 0;
  let lengthM = runway.lengthM ?? runway.length ?? 520;
  let widthM = runway.widthM ?? runway.width ?? 34;
  let elevationM = runway.elevationM ?? runway.y ?? 4;

  if (runway.start && runway.end) {
    cx = (runway.start.x + runway.end.x) * 0.5;
    cz = (runway.start.z + runway.end.z) * 0.5;
    const dx = runway.end.x - runway.start.x;
    const dz = runway.end.z - runway.start.z;
    lengthM = Math.hypot(dx, dz);
    headingDeg = normalizeHeadingDeg((Math.atan2(dx, -dz) * 180) / Math.PI);
    elevationM = runway.elevationM ?? runway.start.y ?? runway.y ?? 4;
  }

  return {
    id: runway.id || 'unknown',
    cx,
    cz,
    headingDeg,
    yaw: headingDegToYaw(headingDeg),
    lengthM,
    widthM,
    elevationM
  };
}

function findRunwayUnderAircraft(x, z, runways) {
  if (!Array.isArray(runways)) return null;
  for (let i = 0; i < runways.length; i++) {
    const geom = resolveRunwayGeometry(runways[i]);
    if (!geom) continue;
    const dx = x - geom.cx;
    const dz = z - geom.cz;
    const fx = Math.sin(geom.yaw);
    const fz = -Math.cos(geom.yaw);
    const rx = Math.cos(geom.yaw);
    const rz = Math.sin(geom.yaw);
    const along = dx * fx + dz * fz;
    const lateral = dx * rx + dz * rz;
    if (
      Math.abs(along) <= geom.lengthM * 0.5 + 14 &&
      Math.abs(lateral) <= geom.widthM * 0.5 + 6
    ) {
      return geom;
    }
  }
  return null;
}

export function createInitialFlightState(spawn = {}) {
  const yaw =
    spawn.yaw !== undefined
      ? spawn.yaw
      : spawn.headingDeg !== undefined
        ? headingDegToYaw(spawn.headingDeg)
        : 0;
  const pitch = spawn.pitch ?? 0.02;
  const roll = spawn.roll ?? 0;
  const onGround = Boolean(spawn.onGround);
  const speedKt = spawn.speedKt ?? (onGround ? 0 : 122);
  const speedMs = speedKt * KT_TO_MS;
  const x = spawn.x ?? 0;
  const y = spawn.y ?? (onGround ? 5.2 : 240);
  const z = spawn.z ?? 0;
  const cosP = Math.cos(pitch);
  const vx = spawn.vx ?? Math.sin(yaw) * cosP * speedMs;
  const vy = spawn.vy ?? Math.sin(pitch) * speedMs;
  const vz = spawn.vz ?? -Math.cos(yaw) * cosP * speedMs;
  const altitudeFt = y * M_TO_FT;
  const aglFt = spawn.aglFt ?? (onGround ? 0 : altitudeFt);

  return {
    x,
    y,
    z,
    vx,
    vy,
    vz,
    speedMs,
    speedKt,
    altitudeFt,
    aglFt,
    headingDeg: yawToHeadingDeg(yaw),
    pitch,
    roll,
    yaw,
    vsiFpm: vy * MS_TO_FPM,
    aoaDeg: onGround ? 0 : 3.2,
    slipDeg: 0,
    gLoad: 1.0,
    throttle: spawn.throttle ?? (onGround ? 0 : 0.72),
    wep: Boolean(spawn.wep),
    flapsLevel: spawn.flapsLevel ?? 0,
    gearDown: spawn.gearDown !== undefined ? Boolean(spawn.gearDown) : onGround,
    brakes: Boolean(spawn.brakes),
    fuelPct: spawn.fuelPct ?? 82,
    integrityPct: spawn.integrityPct ?? 100,
    stalled: false,
    stallWarn: false,
    overspeedWarn: false,
    pullUpWarn: false,
    onGround,
    landedRunwayId: spawn.landedRunwayId ?? (onGround ? spawn.runwayId ?? null : null),
    touchdownFpm: spawn.touchdownFpm ?? 0,
    crashed: false,
    crashReason: '',
    inThermal: false,
    windKt: spawn.windKt ?? 6,
    windDirDeg: spawn.windDirDeg ?? 240,
    distanceFlownM: spawn.distanceFlownM ?? 0
  };
}

export function stepFlightPhysics(state, controls = {}, env = {}, dt = 1 / 60) {
  if (!state || state.crashed) return state;

  const stepDt = clamp(dt || 1 / 60, 0.001, 0.05);
  const pitchInput = clamp(controls.pitchInput ?? 0, -1, 1);
  const rollInput = clamp(controls.rollInput ?? 0, -1, 1);
  const yawInput = clamp(controls.yawInput ?? 0, -1, 1);
  const throttleDelta = clamp(controls.throttleDelta ?? 0, -1, 1);

  if (controls.wep !== undefined) state.wep = Boolean(controls.wep);
  if (controls.brakes !== undefined) state.brakes = Boolean(controls.brakes);
  if (controls.flapsLevel !== undefined) state.flapsLevel = clamp(controls.flapsLevel | 0, 0, 2);
  if (controls.gearDown !== undefined) state.gearDown = Boolean(controls.gearDown);

  state.throttle = clamp(state.throttle + throttleDelta * 0.65 * stepDt, 0, 1);
  if (state.wep && state.fuelPct > 0) {
    state.throttle = 1.0;
  }

  // Fuel consumption
  const burnRate =
    state.fuelPct <= 0
      ? 0
      : state.wep
        ? AERO.fuelBurnWep
        : lerp(AERO.fuelBurnIdle, AERO.fuelBurnCruise, state.throttle);
  state.fuelPct = Math.max(0, state.fuelPct - burnRate * stepDt);
  const hasFuel = state.fuelPct > 0;
  if (!hasFuel) {
    state.wep = false;
  }

  // Environment wind & terrain helpers
  const windKt = env.windKt ?? state.windKt ?? 0;
  const windDirDeg = env.windDirDeg ?? state.windDirDeg ?? 0;
  state.windKt = windKt;
  state.windDirDeg = windDirDeg;

  const windFromRad = headingDegToYaw(windDirDeg);
  const windPushMs = windKt * KT_TO_MS;
  // Wind blowing FROM windDirDeg pushes aircraft toward windDirDeg + 180
  const windVx = -Math.sin(windFromRad) * windPushMs;
  const windVz = Math.cos(windFromRad) * windPushMs;

  const getTerrainHeight =
    typeof env.getTerrainHeight === 'function' ? env.getTerrainHeight : () => 0;

  const stallKt = getStallSpeedKt(state.flapsLevel);
  const stallMs = stallKt * KT_TO_MS;

  // Ground vs Airborne physics
  if (state.onGround) {
    const runway = findRunwayUnderAircraft(state.x, state.z, env.runways);
    const terrainH = getTerrainHeight(state.x, state.z);
    const surfaceY = runway ? Math.max(runway.elevationM, terrainH) : terrainH;
    const gearHeight = state.gearDown ? 1.45 : 0.65;

    // Ground steering & roll leveling
    state.roll = lerp(state.roll, 0, stepDt * 6.5);
    const steerAuthority = clamp(state.speedKt / 28, 0.25, 1.0);
    const steerInput = Math.abs(yawInput) > 0.05 ? yawInput : rollInput * 0.65;
    state.yaw += steerInput * 0.95 * steerAuthority * stepDt;

    // Rotation on takeoff roll
    const rotateTargetPitch =
      state.speedKt > stallKt * 0.85 && pitchInput > 0
        ? clamp(pitchInput * 0.24, 0, 0.24)
        : 0.015;
    state.pitch = lerp(state.pitch, rotateTargetPitch, stepDt * 4.0);

    // Ground acceleration / braking
    const maxGroundSpeedMs = (state.wep ? AERO.wepKt : AERO.cruiseKt) * KT_TO_MS;
    const engineThrust = hasFuel
      ? (state.wep ? 1.28 : state.throttle) * 16.5
      : 0;
    const drag = 0.0022 * state.speedMs * state.speedMs;
    const rollingFriction = runway ? 0.85 : 3.2;
    const brakeDecel = state.brakes ? 14.5 : 0;

    state.speedMs = Math.max(
      0,
      state.speedMs + (engineThrust - drag - rollingFriction - brakeDecel) * stepDt
    );
    state.speedMs = Math.min(state.speedMs, maxGroundSpeedMs);
    state.speedKt = state.speedMs * MS_TO_KT;

    const fx = Math.sin(state.yaw);
    const fz = -Math.cos(state.yaw);
    state.vx = fx * state.speedMs;
    state.vz = fz * state.speedMs;
    state.vy = 0;

    state.x += state.vx * stepDt;
    state.z += state.vz * stepDt;
    state.y = surfaceY + gearHeight;
    state.distanceFlownM += state.speedMs * stepDt;

    // Liftoff check
    if (state.speedKt >= stallKt * 1.05 && state.pitch > 0.075 && pitchInput > 0.1) {
      state.onGround = false;
      state.landedRunwayId = null;
      state.vy = Math.sin(state.pitch) * state.speedMs + 2.2;
      state.y += 0.4;
    } else if (!runway && terrainH <= 0.35 && state.speedKt > 4) {
      state.crashed = true;
      state.crashReason = 'Water impact in fjord';
    }
  } else {
    // Airborne flight physics
    const controlAuthority = clamp((state.speedKt - 22) / 55, 0.28, 1.15);

    // Attitude integration
    state.roll = clamp(
      state.roll + rollInput * AERO.rollRate * controlAuthority * stepDt,
      -AERO.maxRollRad,
      AERO.maxRollRad
    );
    if (Math.abs(rollInput) < 0.04) {
      // Gentle dihedral self-leveling stability
      state.roll = lerp(state.roll, 0, stepDt * 0.45);
    }

    let targetPitchRate = pitchInput * AERO.pitchRate * controlAuthority;
    if (state.stalled) {
      // Nose-drop recovery torque when stalled
      targetPitchRate -= 0.72 * clamp((stallKt - state.speedKt) / 15 + 0.35, 0.3, 1.0);
    }
    state.pitch = clamp(
      state.pitch + targetPitchRate * stepDt,
      AERO.minPitchRad,
      AERO.maxPitchRad
    );

    // Coordinated bank turn + rudder
    const airspeedSafeMs = Math.max(state.speedMs, 20);
    const coordinatedTurnRate = (GRAVITY * Math.tan(state.roll)) / airspeedSafeMs;
    const rudderTurnRate = yawInput * AERO.yawRate * 0.55;
    state.yaw += (coordinatedTurnRate * 0.92 + rudderTurnRate) * stepDt;

    // Target airspeed from throttle, WEP, flaps, gear, and pitch energy exchange
    const flapsDragKt = state.flapsLevel * 13;
    const gearDragKt = state.gearDown ? 11 : 0;
    const topKt = (state.wep && hasFuel ? AERO.wepKt : AERO.cruiseKt) - flapsDragKt - gearDragKt;
    const minPowerKt = hasFuel ? 44 - state.flapsLevel * 4 : 32;
    const targetSpeedKt = hasFuel
      ? lerp(minPowerKt, topKt, state.wep ? 1.0 : state.throttle)
      : 42;
    const targetSpeedMs = targetSpeedKt * KT_TO_MS;

    const pitchEnergyAccel = -Math.sin(state.pitch) * GRAVITY * 0.85;
    const thrustAccel = (targetSpeedMs - state.speedMs) * (state.wep ? 0.68 : 0.46);
    state.speedMs = clamp(
      state.speedMs + (thrustAccel + pitchEnergyAccel) * stepDt,
      14,
      122
    );
    state.speedKt = state.speedMs * MS_TO_KT;

    // Stall & AoA calculation
    const bankFactor = 1 / Math.max(0.45, Math.cos(state.roll));
    const effectiveStallKt = stallKt * Math.sqrt(bankFactor);
    state.stallWarn = state.speedKt < effectiveStallKt + 7 || (state.pitch > 0.48 && state.speedKt < 72);
    state.stalled = state.speedKt < effectiveStallKt;
    state.overspeedWarn = state.speedKt > AERO.overspeedKt;

    // Thermal updraft check
    let thermalLiftMs = 0;
    state.inThermal = false;
    if (Array.isArray(env.thermals)) {
      for (let i = 0; i < env.thermals.length; i++) {
        const th = env.thermals[i];
        if (!th) continue;
        const dist = Math.hypot(state.x - th.x, state.z - th.z);
        const radius = th.radius ?? 140;
        if (dist < radius) {
          const falloff = 1 - dist / radius;
          const strength = th.strengthMs ?? th.liftMs ?? 5.5;
          thermalLiftMs = Math.max(thermalLiftMs, strength * (0.45 + 0.55 * falloff));
          state.inThermal = true;
        }
      }
    }

    // Lift vs sink
    const flapsLiftBonus = state.flapsLevel * 0.08;
    const liftRatio = clamp((state.speedMs / Math.max(stallMs, 16)) * (1 + flapsLiftBonus), 0.35, 1.45);
    const stallSinkMs = state.stalled ? -8.5 * clamp(1 - state.speedMs / stallMs + 0.35, 0.3, 1.4) : 0;
    const bankSinkMs = -Math.abs(Math.sin(state.roll)) * 1.9;
    const desiredVy =
      Math.sin(state.pitch) * state.speedMs * clamp(liftRatio, 0.55, 1.15) +
      thermalLiftMs +
      stallSinkMs +
      bankSinkMs -
      (state.gearDown ? 0.65 : 0);

    state.vy = lerp(state.vy, desiredVy, stepDt * 3.8);

    const cosP = Math.cos(state.pitch);
    const airVx = Math.sin(state.yaw) * cosP * state.speedMs;
    const airVz = -Math.cos(state.yaw) * cosP * state.speedMs;

    // Ground-relative velocity includes wind drift
    state.vx = airVx + windVx * 0.45;
    state.vz = airVz + windVz * 0.45;

    state.x += state.vx * stepDt;
    state.y += state.vy * stepDt;
    state.z += state.vz * stepDt;
    state.distanceFlownM += Math.hypot(state.vx, state.vz) * stepDt;

    // AoA, slip, G-load telemetry
    const flightPathAngle = Math.atan2(state.vy, Math.max(12, Math.hypot(airVx, airVz)));
    state.aoaDeg = clamp(((state.pitch - flightPathAngle) * 180) / Math.PI + 2.4, -12, 24);
    state.slipDeg = clamp(yawInput * 11 - state.roll * 2.5, -18, 18);
    state.gLoad = clamp(
      1 / Math.max(0.45, Math.cos(state.roll)) + pitchInput * 0.85,
      0.2,
      4.5
    );

    // Terrain / Runway collision & touchdown check
    const terrainH = getTerrainHeight(state.x, state.z);
    const runway = findRunwayUnderAircraft(state.x, state.z, env.runways);
    const groundY = runway ? Math.max(runway.elevationM, terrainH) : terrainH;
    const aglM = state.y - groundY;
    const vsiFpm = state.vy * MS_TO_FPM;

    state.pullUpWarn = aglM * M_TO_FT < 240 && vsiFpm < -720 && !state.gearDown;

    if (aglM <= 1.45) {
      if (runway) {
        state.touchdownFpm = Math.round(vsiFpm);
        const safeRoll = Math.abs(state.roll) < 0.35;
        const safeSink = vsiFpm > -650;
        const survivableHardSink = vsiFpm > -1080;

        if (!state.gearDown) {
          state.integrityPct = Math.max(0, state.integrityPct - 45);
          state.crashed = true;
          state.crashReason = 'Gear-up belly impact on runway';
        } else if (!safeRoll) {
          state.integrityPct = Math.max(0, state.integrityPct - 55);
          state.crashed = true;
          state.crashReason = 'Excessive bank angle — wingstrike on landing';
        } else if (!survivableHardSink) {
          state.integrityPct = 0;
          state.crashed = true;
          state.crashReason = `Catastrophic sink rate (${Math.round(vsiFpm)} fpm)`;
        } else {
          if (!safeSink) {
            const excess = Math.abs(vsiFpm + 650) / 430;
            const dmg = Math.round(12 + excess * 36);
            state.integrityPct = Math.max(0, state.integrityPct - dmg);
            if (state.integrityPct <= 0) {
              state.crashed = true;
              state.crashReason = 'Airframe failure from hard landing';
            }
          }
          if (!state.crashed) {
            state.onGround = true;
            state.landedRunwayId = runway.id;
            state.y = groundY + 1.45;
            state.vy = 0;
            state.roll = 0;
            state.pitch = 0.015;
          }
        }
      } else if (terrainH <= 0.35) {
        state.integrityPct = 0;
        state.crashed = true;
        state.crashReason = 'Water impact in fjord';
      } else {
        state.integrityPct = 0;
        state.crashed = true;
        state.crashReason = 'Terrain collision';
      }
    }
  }

  // Derived HUD fields
  const terrainNow = getTerrainHeight(state.x, state.z);
  state.headingDeg = yawToHeadingDeg(state.yaw);
  state.altitudeFt = state.y * M_TO_FT;
  state.aglFt = Math.max(0, (state.y - terrainNow) * M_TO_FT);
  state.vsiFpm = state.vy * MS_TO_FPM;

  return state;
}
