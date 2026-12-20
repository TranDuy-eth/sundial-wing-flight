import * as THREE from '../vendor/three.module.min.js';
import { RUNWAYS, THERMALS, getTerrainHeight, createWorldScene } from './world-terrain.js';
import { createAircraftRig } from './aircraft-model.js';
import { createInitialFlightState, stepFlightPhysics } from './flight-physics.js';
import { SORTIES, createMissionRuntime, updateMissionRuntime, getShowcasePreset } from './missions.js';
import { createFlightAudio } from './flight-audio.js';
import { createInputControls } from './input-controls.js';
import { createCockpitHud } from './cockpit-hud.js';

export async function launchSundialWingFlightSim() {
  const V3 = THREE.Vector3;
  const $ = (id) => document.getElementById(id);
  const glCanvas = $('glCanvas'), hudCanvas = $('hudCanvas');
  const briefingModal = $('briefingModal'), debriefModal = $('debriefModal'), sortieListEl = $('sortieList');
  const statusEl = $('status'), debriefStats = $('debriefStats');
  const shotParam = new URLSearchParams(window.location.search).get('shot');

  const images = await preloadArtAssets();
  const textures = {
    sky: makeTex(images.skyPanorama, false, true),
    terrain: makeTex(images.terrainAlbedo, true),
    water: makeTex(images.waterCaustics, true),
    livery: makeTex(images.wingLivery, false),
  };

  const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.10;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const camera = new THREE.PerspectiveCamera(60, Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight), 0.5, 18000);
  const world = createWorldScene(textures);
  const scene = world.scene || world;

  const hemiLight = scene.children.find((o) => o.isHemisphereLight);
  if (hemiLight) {
    hemiLight.color.set('#9ec5f8');
    hemiLight.groundColor.set('#5c4938');
    hemiLight.intensity = 0.95;
  } else {
    scene.add(new THREE.HemisphereLight('#9ec5f8', '#5c4938', 0.95));
  }
  const sunLight = scene.children.find((o) => o.isDirectionalLight);
  if (sunLight) {
    sunLight.color.set('#ffd398');
    sunLight.intensity = 2.55;
  } else {
    const dl = new THREE.DirectionalLight('#ffd398', 2.55);
    dl.position.set(1400, 720, -1950);
    scene.add(dl);
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  if (world.skyEnvScene) scene.environment = pmrem.fromScene(world.skyEnvScene, 0.035).texture;
  pmrem.dispose();

  const aircraft = createAircraftRig(textures);
  const aircraftGroup = aircraft.group || aircraft.root || aircraft;
  scene.add(aircraftGroup);

  const inputs = createInputControls(glCanvas);
  const hud = createCockpitHud(hudCanvas);
  const audio = createFlightAudio();

  let currentSortieIndex = 0, cameraMode = 'chase', briefingOpen = false, debriefOpen = false;
  let flightState = null, missionRuntime = null, camInitialized = false;
  const camPosSmooth = new V3(), camLookSmooth = new V3();

  function renderSortieButtons() {
    if (!sortieListEl) return;
    sortieListEl.innerHTML = '';
    (Array.isArray(SORTIES) ? SORTIES : []).forEach((s, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `sortie-item${idx === currentSortieIndex ? ' active' : ''}`;
      const badge = s.badge || (idx === 1 ? '4 RINGS + 2 DROPS' : `${idx === 2 ? 5 : 6} RINGS`);
      btn.innerHTML = `<div><div class="sortie-name">${s.title || `Sortie ${idx + 1}`}</div><div class="sortie-desc">${s.subtitle || 'Archipelago courier sortie'}</div></div><span class="sortie-badge">${badge}</span>`;
      btn.addEventListener('click', () => { startSortie(idx); setBriefingOpen(false); });
      sortieListEl.appendChild(btn);
    });
  }

  function setBriefingOpen(open) {
    briefingOpen = open;
    briefingModal?.classList.toggle('hidden', !open);
    if (open) renderSortieButtons();
  }

  function setDebriefOpen(open, outcome) {
    debriefOpen = open;
    if (!debriefModal) return;
    debriefModal.classList.toggle('hidden', !open);
    if (open && outcome) {
      const won = outcome.status === 'completed' || outcome.won;
      $('debriefEyebrow').textContent = won ? 'SORTIE COMPLETE' : 'AIRFRAME INCIDENT';
      $('debriefTitle').textContent = won ? (outcome.grade ? `Grade ${outcome.grade} · Logged` : 'Sortie Complete') : 'Sortie Aborted';
      $('debriefSummary').textContent = outcome.summary || (won ? 'Courier payload delivered across the archipelago.' : 'Airframe sustained heavy impact. Reset on the runway and try another approach.');
      const elapsed = Math.round(outcome.elapsedSec ?? flightState?.elapsedSec ?? 0);
      const score = Math.round(outcome.score ?? missionRuntime?.score ?? 0);
      const cleared = missionRuntime?.rings?.filter((r) => r.cleared).length ?? 0;
      const total = missionRuntime?.rings?.length ?? 0;
      debriefStats.innerHTML =
        `<div class="debrief-stat"><div class="debrief-stat-label">Time</div><div class="debrief-stat-val">${elapsed}s</div></div>` +
        `<div class="debrief-stat"><div class="debrief-stat-label">Objective</div><div class="debrief-stat-val">${outcome.progressLabel ?? `${cleared}/${total}`}</div></div>` +
        `<div class="debrief-stat"><div class="debrief-stat-label">Score</div><div class="debrief-stat-val">${score}</div></div>`;
    }
  }

  function startSortie(index, preset = null) {
    currentSortieIndex = Math.max(0, Math.min((SORTIES?.length || 1) - 1, index));
    const sortie = SORTIES?.[currentSortieIndex];
    missionRuntime = createMissionRuntime(sortie.id, getTerrainHeight);
    flightState = preset?.flightState ? { ...preset.flightState } : createInitialFlightState(missionRuntime.spawn);
    if (preset?.runtimePatch) Object.assign(missionRuntime, preset.runtimePatch);
    world.setMissionProps?.(missionRuntime.rings, missionRuntime.dropZones);
    inputs.syncAircraftState({ gear: Boolean(flightState.gearDown), flaps: (flightState.flapsLevel ?? 0) > 0 });
    camInitialized = false;
    setDebriefOpen(false);
    if (statusEl) statusEl.textContent = `Started ${sortie?.title || `Sortie ${currentSortieIndex + 1}`}`;
  }

  let initialPreset = null;
  if (shotParam && typeof getShowcasePreset === 'function') {
    initialPreset = getShowcasePreset(shotParam, getTerrainHeight);
    if (initialPreset?.sortieId) {
      const idx = SORTIES.findIndex((s) => s.id === initialPreset.sortieId);
      currentSortieIndex = Math.max(0, idx);
    }
    if (initialPreset?.cameraMode) cameraMode = initialPreset.cameraMode;
  }
  if (shotParam === 'cockpit') cameraMode = 'cockpit';
  else if (shotParam === 'chase' || shotParam === 'canyon' || shotParam === 'atoll') cameraMode = 'chase';

  startSortie(currentSortieIndex, initialPreset);
  if (initialPreset?.showBriefing || shotParam === 'briefing') setBriefingOpen(true);

  function updateAircraftTransform(dt, mappedControls) {
    aircraftGroup.position.set(flightState.x, flightState.y, flightState.z);
    aircraftGroup.rotation.order = 'YXZ';
    aircraftGroup.rotation.set(flightState.pitch || 0, -(flightState.yaw || 0), -(flightState.roll || 0));
    aircraft.updateAircraftVisuals?.(flightState, mappedControls, dt);
    aircraft.updateSupplyDrops?.(scene, dt);
  }

  function updateCamera(immediate = false) {
    const pos = aircraftGroup.position, quat = aircraftGroup.quaternion;
    if (cameraMode === 'cockpit') {
      aircraftGroup.visible = true;
      aircraft.setCockpitView?.(true);
      const eyeWorld = (aircraft.cockpitEyeOffset || new V3(0, 1.24, -0.44)).clone().applyQuaternion(quat).add(pos);
      const fwd = new V3(0, -0.012, -1).normalize().applyQuaternion(quat);
      camera.position.copy(eyeWorld);
      camera.up.copy(new V3(0, 1, 0).applyQuaternion(quat));
      camera.lookAt(eyeWorld.clone().add(fwd.multiplyScalar(120)));
      return;
    }

    aircraftGroup.visible = true;
    aircraft.setCockpitView?.(false);
    const isHeroChase = shotParam === 'chase';
    const isAtollFlare = shotParam === 'atoll';
    const chaseOffset = isHeroChase
      ? new V3(-3.4, 3.65, 13.6)
      : isAtollFlare
        ? new V3(-4.2, 2.8, 12.2)
        : new V3(-1.25, 3.45, 13.6);
    const desiredPos = chaseOffset.applyQuaternion(quat).add(pos);
    const fwd = new V3(0, 0, -1).applyQuaternion(quat), up = new V3(0, 1, 0).applyQuaternion(quat), right = new V3(1, 0, 0).applyQuaternion(quat);
    const desiredLook = pos.clone()
      .add(fwd.multiplyScalar(isAtollFlare ? 38 : 44))
      .add(up.multiplyScalar(isHeroChase ? 2.4 : isAtollFlare ? 1.4 : 1.55));
    if (isHeroChase) desiredLook.add(right.multiplyScalar(18.5));
    else if (isAtollFlare) desiredLook.add(right.multiplyScalar(4.5));

    if (!camInitialized || immediate) {
      camPosSmooth.copy(desiredPos);
      camLookSmooth.copy(desiredLook);
      camInitialized = true;
    } else {
      camPosSmooth.lerp(desiredPos, 0.14);
      camLookSmooth.lerp(desiredLook, 0.18);
    }
    camera.position.copy(camPosSmooth);
    camera.up.set(0, 1, 0);
    camera.lookAt(camLookSmooth);
  }

  function getProjectedObjective() {
    const target = missionRuntime?.rings?.[missionRuntime?.activeRingIndex || 0] || missionRuntime?.dropZones?.find((d) => !d.dropped);
    if (!target) return null;
    const tp = target.position ? new V3(target.position.x, target.position.y, target.position.z) : new V3(target.x || 0, target.y || 0, target.z || 0);
    const proj = projectToScreen(tp, camera, window.innerWidth, window.innerHeight);
    if (!proj) return null;
    return { x: proj.x, y: proj.y, visible: proj.visible, distanceM: tp.distanceTo(aircraftGroup.position), label: target.label || '' };
  }

  function renderFrame(timeSec) {
    world.updateWorld?.(timeSec, flightState, missionRuntime?.activeRingIndex ?? 0);
    renderer.render(scene, camera);
    hud.render({
      state: flightState, controls: inputs.getControlState(), mission: missionRuntime,
      cameraMode, projectedTarget: getProjectedObjective(), pilotImg: images.pilotPortrait,
      runways: RUNWAYS, getTerrainHeight,
    });
    const cleared = missionRuntime?.rings?.filter((r) => r.cleared).length ?? 0;
    const total = missionRuntime?.rings?.length ?? 0;
    window.__FLIGHT_CLEARANCE_M__ = Math.round((camera.position.y - getTerrainHeight(camera.position.x, camera.position.z)) * 10) / 10;
    window.__FLIGHT_STATE__ = {
      sortieIndex: currentSortieIndex, cameraMode, briefingOpen, debriefOpen,
      airspeedKt: Math.round(flightState?.speedKt ?? 0), altitudeFt: Math.round(flightState?.altitudeFt ?? 0),
      headingDeg: Math.round(flightState?.headingDeg ?? 0), progressLabel: `${cleared}/${total}`,
    };
  }

  if (shotParam === 'canyon') {
    updateAircraftTransform(0.016, mapControls(inputs.getControlState()));
    const q = aircraftGroup.quaternion, f = new V3(0, 0, -1).applyQuaternion(q), r = new V3(1, 0, 0).applyQuaternion(q);
    aircraft.spawnSupplyDrop?.(scene, aircraftGroup.position.clone().add(f.multiplyScalar(92)).add(r.multiplyScalar(-26)).add(new V3(0, 14, 0)));
  }

  for (let i = 0; i < 3; i++) {
    updateAircraftTransform(0.016, mapControls(inputs.getControlState()));
    updateCamera(true);
    renderFrame(performance.now() * 0.001);
  }
  window.__FLIGHT_READY__ = true;

  $('resumeBtn')?.addEventListener('click', () => { audio?.unlock?.(); setBriefingOpen(false); });
  $('restartBtn')?.addEventListener('click', () => { audio?.unlock?.(); startSortie(currentSortieIndex); setBriefingOpen(false); });
  $('debriefRetryBtn')?.addEventListener('click', () => startSortie(currentSortieIndex));
  $('debriefNextBtn')?.addEventListener('click', () => startSortie((currentSortieIndex + 1) % Math.max(1, SORTIES?.length || 1)));
  $('debriefBriefingBtn')?.addEventListener('click', () => { setDebriefOpen(false); setBriefingOpen(true); });

  window.addEventListener('resize', () => {
    const w = Math.max(320, window.innerWidth), h = Math.max(240, window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    hud.resize();
  });
  window.addEventListener('pointerdown', () => audio?.unlock?.(), { once: true });

  let lastTime = performance.now();
  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    const events = inputs.consumeEvents();
    if (events.briefingToggle) setBriefingOpen(!briefingOpen);
    if (events.cameraToggle) { cameraMode = cameraMode === 'chase' ? 'cockpit' : 'chase'; camInitialized = false; }
    if (events.restart) startSortie(currentSortieIndex);

    const controls = inputs.getControlState(), mapped = mapControls(controls);
    if (!briefingOpen && !debriefOpen) {
      flightState.flapsLevel = controls.flaps ? 2 : 0;
      flightState.gearDown = Boolean(controls.gear);
      stepFlightPhysics(flightState, mapped, {
        getTerrainHeight, runways: RUNWAYS, thermals: THERMALS,
        windKt: missionRuntime.sortie?.windKt ?? 8, windDirDeg: missionRuntime.sortie?.windDirDeg ?? 240,
      }, dt);
      if (events.drop) {
        aircraft.spawnSupplyDrop?.(scene, new V3(flightState.x, flightState.y - 1.2, flightState.z));
        audio?.playSupplyDrop?.();
      }
      const prevRingIdx = missionRuntime?.activeRingIndex ?? 0;
      const outcome = updateMissionRuntime(missionRuntime, flightState, { dropPressed: events.drop }, dt);
      if ((missionRuntime?.activeRingIndex ?? 0) > prevRingIdx) audio?.playRingClear?.();
      if (outcome && (outcome.completed || outcome.crashed || outcome.status === 'completed' || outcome.status === 'crashed')) {
        setDebriefOpen(true, outcome);
      }
      audio?.update?.(flightState, dt);
    }
    updateAircraftTransform(dt, mapped);
    updateCamera(false);
    renderFrame(now * 0.001);
  }
  requestAnimationFrame(tick);
}

const ART_FILES = {
  skyPanorama: './assets/art/sky-panorama.jpg',
  terrainAlbedo: './assets/art/terrain-albedo.jpg',
  waterCaustics: './assets/art/water-caustics.jpg',
  wingLivery: './assets/art/wing-livery.jpg',
  pilotPortrait: './assets/art/pilot-portrait.jpg',
  corpsCrest: './assets/art/corps-crest.jpg',
};

const loadImage = (src) => new Promise((resolve) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = src;
});

async function preloadArtAssets() {
  const entries = await Promise.all(Object.entries(ART_FILES).map(async ([k, s]) => [k, await loadImage(s)]));
  return Object.fromEntries(entries);
}

function makeTex(img, repeat = false, isSky = false) {
  if (!img) return null;
  const t = new THREE.Texture(img);
  t.colorSpace = THREE.SRGBColorSpace;
  if (isSky) { t.wrapS = THREE.MirroredRepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.repeat.set(2, 1); }
  else if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
  t.needsUpdate = true;
  return t;
}

function projectToScreen(worldPos, camera, width, height) {
  if (!worldPos) return null;
  const v = worldPos.clone().project(camera);
  const x = (v.x * 0.5 + 0.5) * width;
  const y = (-v.y * 0.5 + 0.5) * height;
  return { x, y, visible: v.z < 1 && x >= 36 && x <= width - 36 && y >= 54 && y <= height - 104 };
}

const mapControls = (c) => ({
  pitchInput: c?.pitch ?? 0, rollInput: c?.roll ?? 0, yawInput: c?.yaw ?? 0,
  throttleDelta: c?.throttleDelta ?? 0, wep: Boolean(c?.wep), brakes: Boolean(c?.brakes),
});

launchSundialWingFlightSim().catch((err) => console.error('Sundial Wing boot error:', err));
