import * as THREE from '../vendor/three.module.min.js';
import { getTerrainHeight } from './world-terrain.js';

export function createAircraftRig(textures = {}) {
  const group = new THREE.Group();

  const ivoryMat = new THREE.MeshStandardMaterial({
    color: '#f3ede0',
    roughness: 0.42,
    metalness: 0.12,
    map: textures?.livery || null,
  });
  const vermilionMat = new THREE.MeshStandardMaterial({
    color: '#c93c28',
    roughness: 0.38,
    metalness: 0.18,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#d4a34a',
    roughness: 0.28,
    metalness: 0.78,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: '#282d35',
    roughness: 0.45,
    metalness: 0.65,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#181a1f',
    roughness: 0.9,
    metalness: 0.05,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: '#73b9d7',
    roughness: 0.12,
    metalness: 0.25,
    transparent: true,
    opacity: 0.56,
  });

  // Sculpted fuselage pod (nose along -Z, aft along +Z)
  const fuselageGroup = new THREE.Group();
  const mainBody = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.56, 4.1, 14), ivoryMat);
  mainBody.rotation.x = Math.PI / 2;
  mainBody.position.set(0, 0.15, 0.2);
  mainBody.castShadow = true;
  fuselageGroup.add(mainBody);

  // Nose cowling
  const noseCowl = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.68, 1.35, 14), vermilionMat);
  noseCowl.rotation.x = Math.PI / 2;
  noseCowl.position.set(0, 0.15, -2.5);
  noseCowl.castShadow = true;
  fuselageGroup.add(noseCowl);

  // Aft tapered fairing
  const aftCone = new THREE.Mesh(new THREE.ConeGeometry(0.56, 1.45, 14), ivoryMat);
  aftCone.rotation.x = Math.PI / 2;
  aftCone.position.set(0, 0.15, 2.95);
  fuselageGroup.add(aftCone);

  // Dorsal spine & brass trim stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.14, 3.8), vermilionMat);
  stripe.position.set(0, 0.16, 0.15);
  fuselageGroup.add(stripe);
  group.add(fuselageGroup);

  // Tinted glass cockpit canopy + pilot silhouette
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.64, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), canopyMat);
  canopy.scale.set(0.92, 0.88, 2.15);
  canopy.position.set(0, 0.72, -0.45);
  group.add(canopy);

  const pilotGroup = new THREE.Group();
  const pilotTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.52, 10), darkMetalMat);
  pilotTorso.position.set(0, 0.72, -0.35);
  const pilotHead = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), brassMat);
  pilotHead.position.set(0, 1.08, -0.38);
  pilotGroup.add(pilotTorso, pilotHead);
  group.add(pilotGroup);

  // High gull-wings (~14m wingspan: -7m to +7m)
  const wingGroup = new THREE.Group();
  const aileronPivots = [];
  const flapPivots = [];

  for (const side of [-1, 1]) {
    // Inner gull section (angles upward from fuselage shoulder)
    const innerWing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.15, 1.85), ivoryMat);
    innerWing.position.set(side * 1.45, 0.95, -0.15);
    innerWing.rotation.z = side * 0.14;
    innerWing.castShadow = true;
    wingGroup.add(innerWing);

    // Outer main wing panel
    const outerWing = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.13, 1.65), ivoryMat);
    outerWing.position.set(side * 4.5, 1.12, -0.08);
    outerWing.rotation.z = side * -0.03;
    outerWing.castShadow = true;
    wingGroup.add(outerWing);

    // Vermilion wingtip
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 1.42), vermilionMat);
    tip.position.set(side * 6.72, 1.08, -0.02);
    tip.rotation.z = side * -0.03;
    wingGroup.add(tip);

    // Brass V-struts supporting high wing
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.35, 8), brassMat);
    strut.position.set(side * 1.75, 0.42, -0.2);
    strut.rotation.z = side * -1.08;
    wingGroup.add(strut);

    // Articulated Flap (inboard trailing edge)
    const flapPivot = new THREE.Group();
    flapPivot.position.set(side * 2.1, 0.95, 0.78);
    const flapMesh = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.07, 0.44), vermilionMat);
    flapMesh.position.set(0, 0, 0.22);
    flapPivot.add(flapMesh);
    wingGroup.add(flapPivot);
    flapPivots.push({ pivot: flapPivot, side });

    // Articulated Aileron (outboard trailing edge)
    const aileronPivot = new THREE.Group();
    aileronPivot.position.set(side * 5.0, 1.1, 0.74);
    const aileronMesh = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.06, 0.38), vermilionMat);
    aileronMesh.position.set(0, 0, 0.19);
    aileronPivot.add(aileronMesh);
    wingGroup.add(aileronPivot);
    aileronPivots.push({ pivot: aileronPivot, side });
  }
  group.add(wingGroup);

  // Twin tail booms + H-tail
  const rudderPivots = [];
  for (const side of [-1, 1]) {
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 4.9, 10), ivoryMat);
    boom.rotation.x = Math.PI / 2;
    boom.position.set(side * 1.85, 0.98, 2.65);
    boom.castShadow = true;
    group.add(boom);

    // Vertical stabilizer
    const vStab = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.45, 1.05), vermilionMat);
    vStab.position.set(side * 1.85, 1.65, 4.85);
    group.add(vStab);

    // Articulated rudder
    const rPivot = new THREE.Group();
    rPivot.position.set(side * 1.85, 1.65, 5.38);
    const rMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.32, 0.42), ivoryMat);
    rMesh.position.set(0, 0, 0.21);
    rPivot.add(rMesh);
    group.add(rPivot);
    rudderPivots.push(rPivot);
  }

  // H-tail horizontal stabilizer + elevator
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.1, 0.92), ivoryMat);
  hStab.position.set(0, 1.98, 4.85);
  group.add(hStab);

  const elevatorPivot = new THREE.Group();
  elevatorPivot.position.set(0, 1.98, 5.32);
  const elevatorMesh = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.08, 0.36), vermilionMat);
  elevatorMesh.position.set(0, 0, 0.18);
  elevatorPivot.add(elevatorMesh);
  group.add(elevatorPivot);

  // Retractable tricycle landing gear
  const gearPivots = [];
  const noseGearPivot = new THREE.Group();
  noseGearPivot.position.set(0, -0.45, -2.0);
  const noseStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.85, 8), darkMetalMat);
  noseStrut.position.set(0, -0.4, 0);
  const noseWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 12), tireMat);
  noseWheel.rotation.z = Math.PI / 2;
  noseWheel.position.set(0, -0.82, 0);
  noseGearPivot.add(noseStrut, noseWheel);
  group.add(noseGearPivot);
  gearPivots.push({ pivot: noseGearPivot, axis: 'x', retractAngle: -1.45 });

  for (const side of [-1, 1]) {
    const mainGearPivot = new THREE.Group();
    mainGearPivot.position.set(side * 0.78, -0.35, 0.35);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.98, 8), darkMetalMat);
    strut.position.set(side * 0.16, -0.46, 0);
    strut.rotation.z = side * 0.22;
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 12), tireMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 0.28, -0.92, 0);
    mainGearPivot.add(strut, wheel);
    group.add(mainGearPivot);
    gearPivots.push({ pivot: mainGearPivot, axis: 'z', retractAngle: side * 1.38 });
  }

  // Brass spinner + 3-blade propeller + motion-blur disc
  const nosePropGroup = new THREE.Group();
  nosePropGroup.position.set(0, 0.15, -3.22);

  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.56, 14), brassMat);
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.z = -0.18;
  nosePropGroup.add(spinner);

  const bladesGroup = new THREE.Group();
  for (let b = 0; b < 3; b++) {
    const bladePivot = new THREE.Group();
    bladePivot.rotation.z = (b * Math.PI * 2) / 3;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.03), darkMetalMat);
    blade.position.y = 0.62;
    blade.rotation.y = 0.28;
    bladePivot.add(blade);
    bladesGroup.add(bladePivot);
  }
  nosePropGroup.add(bladesGroup);

  const blurDiscMat = new THREE.MeshBasicMaterial({
    color: '#d8dee8',
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const blurDisc = new THREE.Mesh(new THREE.CircleGeometry(1.18, 24), blurDiscMat);
  blurDisc.position.z = -0.02;
  nosePropGroup.add(blurDisc);
  group.add(nosePropGroup);

  // Warm exhaust glow cone
  const exhaustMat = new THREE.MeshBasicMaterial({
    color: '#ff9642',
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const exhaustCone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.85, 10, 1, true), exhaustMat);
  exhaustCone.rotation.x = -Math.PI / 2;
  exhaustCone.position.set(0, -0.35, -1.65);
  group.add(exhaustCone);

  // Red/Green nav strobes + tail strobe
  const leftNavMat = new THREE.MeshBasicMaterial({ color: '#ff2b2b' });
  const rightNavMat = new THREE.MeshBasicMaterial({ color: '#2dff6a' });
  const tailStrobeMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const strobeGeo = new THREE.SphereGeometry(0.12, 8, 8);

  const leftNav = new THREE.Mesh(strobeGeo, leftNavMat);
  leftNav.position.set(-7.08, 1.08, -0.02);
  const rightNav = new THREE.Mesh(strobeGeo, rightNavMat);
  rightNav.position.set(7.08, 1.08, -0.02);
  const tailStrobe = new THREE.Mesh(strobeGeo, tailStrobeMat);
  tailStrobe.position.set(0, 2.06, 5.42);
  group.add(leftNav, rightNav, tailStrobe);

  // Dual wingtip condensation trails (local ribbon/line trail)
  const TRAIL_LEN = 36;
  const trails = [];
  for (const side of [-1, 1]) {
    const pts = new Float32Array(TRAIL_LEN * 3);
    for (let i = 0; i < TRAIL_LEN; i++) {
      pts[i * 3] = side * 6.95;
      pts[i * 3 + 1] = 1.08;
      pts[i * 3 + 2] = 0.2 + i * 0.45;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    const mat = new THREE.LineBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    group.add(line);
    trails.push({ line, geo, mat, side });
  }

  let gearDeploy = 1;
  let strobeClock = 0;
  const activeDrops = [];

  function updateAircraftVisuals(flightState = {}, controls = {}, dt = 0.016) {
    const safeDt = Math.min(0.1, Math.max(0.001, dt));
    const throttle = typeof flightState.throttle === 'number' ? flightState.throttle : 0.65;
    const speed = typeof flightState.airspeed === 'number' ? flightState.airspeed : 45;
    const roll = typeof controls.roll === 'number' ? controls.roll : 0;
    const pitch = typeof controls.pitch === 'number' ? controls.pitch : 0;
    const yaw = typeof controls.yaw === 'number' ? controls.yaw : 0;
    const flaps = typeof controls.flaps === 'number' ? controls.flaps : 0;
    const targetGear = flightState.gearDown === false || controls.gear === false ? 0 : 1;

    // Spin propeller & adjust blur disc
    const propRpm = 14 + throttle * 46;
    bladesGroup.rotation.z += propRpm * safeDt;
    blurDiscMat.opacity = 0.1 + throttle * 0.34;

    // Exhaust glow intensity
    exhaustMat.opacity = 0.08 + throttle * 0.42;
    const exhaustScale = 0.65 + throttle * 0.7;
    exhaustCone.scale.set(1, exhaustScale, 1);

    // Articulated control surfaces
    for (let i = 0; i < aileronPivots.length; i++) {
      const a = aileronPivots[i];
      a.pivot.rotation.x = THREE.MathUtils.lerp(a.pivot.rotation.x, roll * a.side * 0.48, 0.25);
    }
    for (let i = 0; i < flapPivots.length; i++) {
      const f = flapPivots[i];
      f.pivot.rotation.x = THREE.MathUtils.lerp(f.pivot.rotation.x, flaps * 0.55, 0.18);
    }
    elevatorPivot.rotation.x = THREE.MathUtils.lerp(elevatorPivot.rotation.x, -pitch * 0.42, 0.25);
    for (let i = 0; i < rudderPivots.length; i++) {
      rudderPivots[i].rotation.y = THREE.MathUtils.lerp(rudderPivots[i].rotation.y, -yaw * 0.42, 0.25);
    }

    // Smooth landing gear retraction
    gearDeploy = THREE.MathUtils.lerp(gearDeploy, targetGear, Math.min(1, safeDt * 4.5));
    const retractAmt = 1 - gearDeploy;
    for (let i = 0; i < gearPivots.length; i++) {
      const gp = gearPivots[i];
      gp.pivot.rotation[gp.axis] = gp.retractAngle * retractAmt;
      gp.pivot.visible = gearDeploy > 0.04;
    }

    // Nav strobes pulse
    strobeClock += safeDt;
    const pulse = (strobeClock % 1.2) < 0.12;
    tailStrobe.visible = pulse;

    // Wingtip condensation trails intensity & subtle flutter
    const trailAlpha = THREE.MathUtils.clamp((speed - 28) / 55, 0, 0.55);
    for (let i = 0; i < trails.length; i++) {
      const tr = trails[i];
      tr.mat.opacity = trailAlpha;
      const arr = tr.geo.attributes.position.array;
      for (let k = 0; k < TRAIL_LEN; k++) {
        const idx = k * 3;
        arr[idx] = tr.side * 6.95 + Math.sin(strobeClock * 9 + k * 0.4) * (k * 0.012);
        arr[idx + 1] = 1.08 + Math.cos(strobeClock * 7 + k * 0.35) * (k * 0.01);
        arr[idx + 2] = 0.2 + k * (0.38 + speed * 0.008);
      }
      tr.geo.attributes.position.needsUpdate = true;
    }
  }

  function spawnSupplyDrop(scene, pos) {
    if (!scene || !pos) return null;
    const drop = new THREE.Group();
    drop.position.set(pos.x, pos.y - 1.5, pos.z);

    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 1.3, 1.6),
      new THREE.MeshStandardMaterial({ color: '#d89b3c', roughness: 0.7 })
    );
    drop.add(crate);

    const chute = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshStandardMaterial({ color: '#f7f4ec', side: THREE.DoubleSide, roughness: 0.85 })
    );
    chute.position.y = 3.8;
    drop.add(chute);

    const flare = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#2dff9a' })
    );
    flare.position.y = 0.9;
    drop.add(flare);

    scene.add(drop);
    const entry = {
      group: drop,
      chute,
      vy: -2.5,
      landed: false,
      age: 0,
    };
    activeDrops.push(entry);
    return entry;
  }

  function updateSupplyDrops(scene, dt = 0.016) {
    const safeDt = Math.min(0.1, Math.max(0.001, dt));
    for (let i = activeDrops.length - 1; i >= 0; i--) {
      const d = activeDrops[i];
      d.age += safeDt;
      if (!d.landed) {
        d.vy = Math.max(-13.5, d.vy - 9.8 * safeDt);
        d.group.position.y += d.vy * safeDt;
        d.group.rotation.z = Math.sin(d.age * 2.8) * 0.12;
        const groundY = Math.max(0, getTerrainHeight(d.group.position.x, d.group.position.z));
        if (d.group.position.y <= groundY + 0.65) {
          d.group.position.y = groundY + 0.65;
          d.group.rotation.z = 0;
          d.landed = true;
          d.chute.scale.set(1.2, 0.25, 1.2);
          d.chute.position.y = 1.1;
        }
      }
      if (d.age > 35 && scene) {
        scene.remove(d.group);
        activeDrops.splice(i, 1);
      }
    }
  }

  return {
    group,
    cockpitEyeOffset: new THREE.Vector3(0, 1.05, -0.8),
    nosePropGroup,
    updateAircraftVisuals,
    spawnSupplyDrop,
    updateSupplyDrops,
  };
}
