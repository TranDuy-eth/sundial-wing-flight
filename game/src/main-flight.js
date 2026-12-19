import * as THREE from '../vendor/three.module.min.js';
import { RUNWAYS, THERMALS, getTerrainHeight, createWorldScene } from './world-terrain.js';
import { createAircraftRig } from './aircraft-model.js';
import { createInitialFlightState, stepFlightPhysics } from './flight-physics.js';
import { SORTIES, createMissionRuntime, updateMissionRuntime, getShowcasePreset } from './missions.js';
import { createFlightAudio } from './flight-audio.js';
import { createInputControls } from './input-controls.js';
import { createCockpitHud } from './cockpit-hud.js';

const ART_FILES = {
  skyPanorama: './assets/art/sky-panorama.jpg',
  terrainAlbedo: './assets/art/terrain-albedo.jpg',
  waterCaustics: './assets/art/water-caustics.jpg',
  wingLivery: './assets/art/wing-livery.jpg',
  pilotPortrait: './assets/art/pilot-portrait.jpg',
  corpsCrest: './assets/art/corps-crest.jpg',
};

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function preloadArtAssets() {
  const entries = await Promise.all(
    Object.entries(ART_FILES).map(async ([key, src]) => [key, await loadImage(src)]),
  );
  return Object.fromEntries(entries);
}

function makeTex(img, repeat = false, isSky = false) {
  if (!img) return null;
  const t = new THREE.Texture(img);
  t.colorSpace = THREE.SRGBColorSpace;
  if (isSky) {
    t.wrapS = THREE.MirroredRepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.repeat.set(2, 1);
  } else if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  t.needsUpdate = true;
  return t;
}

function projectToScreen(worldPos, camera, width, height) {
  if (!worldPos) return null;
  const v = worldPos.clone();
  v.project(camera);
  const inFront = v.z < 1;
  const x = (v.x * 0.5 + 0.5) * width;
  const y = (-v.y * 0.5 + 0.5) * height;
  const visible = inFront && x >= 36 && x <= width - 36 && y >= 54 && y <= height - 134;
  return { x, y, visible };
}

function mapControls(controls) {
  return {
    pitchInput: controls?.pitch ?? 0,
    rollInput: controls?.roll ?? 0,
    yawInput: controls?.yaw ?? 0,
    throttleDelta: controls?.throttleDelta ?? 0,
    wep: Boolean(controls?.wep),
    brakes: Boolean(controls?.brakes),
  };
}

async function boot() {
  const glCanvas = document.getElementById('glCanvas');
  const hudCanvas = document.getElementById('hudCanvas');
  const briefingModal = document.getElementById('briefingModal');
  const debriefModal = document.getElementById('debriefModal');
  const sortieListEl = document.getElementById('sortieList');
  const resumeBtn = document.getElementById('resumeBtn');
  const restartBtn = document.getElementById('restartBtn');
  const debriefNextBtn = document.getElementById('debriefNextBtn');
  const debriefRetryBtn = document.getElementById('debriefRetryBtn');
  const debriefBriefingBtn = document.getElementById('debriefBriefingBtn');
  const debriefTitle = document.getElementById('debriefTitle');
  const debriefEyebrow = document.getElementById('debriefEyebrow');
  const debriefSummary = document.getElementById('debriefSummary');
  const debriefStats = document.getElementById('debriefStats');
  const statusEl = document.getElementById('status');

  const params = new URLSearchParams(window.location.search);
  const shotParam = params.get('shot');

  const images = await preloadArtAssets();
  const textures = {
    sky: makeTex(images.skyPanorama, false, true),
    terrain: makeTex(images.terrainAlbedo, true),
    water: makeTex(images.waterCaustics, true),
    livery: makeTex(images.wingLivery, false),
  };

  const renderer = new THREE.WebGLRenderer({
    canvas: glCanvas,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const camera = new THREE.PerspectiveCamera(
    60,
    Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
    0.5,
    18000,
  );

  const world = createWorldScene(textures);
  const scene = world.scene || world;
  const pmrem = new THREE.PMREMGenerator(renderer);
  if (world.skyEnvScene) {
    scene.environment = pmrem.fromScene(world.skyEnvScene, 0.035).texture;
  }
  pmrem.dispose();
  const aircraft = createAircraftRig(textures);
  const aircraftGroup = aircraft.group || aircraft.root || aircraft;
  scene.add(aircraftGroup);

  const inputs = createInputControls(glCanvas);
  const hud = createCockpitHud(hudCanvas);
  const audio = createFlightAudio();

  let currentSortieIndex = 0;
  let cameraMode = 'chase';
  let briefingOpen = false;
  let debriefOpen = false;
  let flightState = null;
  let missionRuntime = null;

  const camPosSmooth = new THREE.Vector3();
  const camLookSmooth = new THREE.Vector3();
  let camInitialized = false;

  function renderSortieButtons() {
    if (!sortieListEl) return;
    sortieListEl.innerHTML = '';
    const list = Array.isArray(SORTIES) ? SORTIES : [];
    list.forEach((sortie, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `sortie-item${idx === currentSortieIndex ? ' active' : ''}`;
      const title = sortie.title || sortie.name || `Sortie ${idx + 1}`;
      const desc = sortie.subtitle || sortie.briefing || sortie.description || 'Archipelago courier sortie';
      const badge =
        sortie.badge ||
        (sortie.dropCount > 0 || idx === 1
          ? `${sortie.ringCount ?? 4} RINGS + ${sortie.dropCount ?? 2} DROPS`
          : `${sortie.ringCount ?? sortie.rings?.length ?? 6} RINGS`);
      btn.innerHTML = `
        <div>
          <div class="sortie-name">${title}</div>
          <div class="sortie-desc">${desc}</div>
        </div>
        <span class="sortie-badge">${badge}</span>
      `;
      btn.addEventListener('click', () => {
        startSortie(idx);
        setBriefingOpen(false);
      });
      sortieListEl.appendChild(btn);
    });
  }

  function setBriefingOpen(open) {
    briefingOpen = open;
    if (briefingModal) {
      briefingModal.classList.toggle('hidden', !open);
    }
    if (open) {
      renderSortieButtons();
    }
  }

  function setDebriefOpen(open, outcome) {
    debriefOpen = open;
    if (!debriefModal) return;
    debriefModal.classList.toggle('hidden', !open);
    if (open && outcome) {
      const won = outcome.status === 'completed' || outcome.won;
      debriefEyebrow.textContent = won ? 'SORTIE COMPLETE' : 'AIRFRAME INCIDENT';
      debriefTitle.textContent = won ? (outcome.grade ? `Grade ${outcome.grade} · Logged` : 'Sortie Complete') : 'Sortie Aborted';
      debriefSummary.textContent =
        outcome.summary ||
        (won
          ? 'Courier payload delivered across the archipelago.'
          : 'Airframe sustained heavy impact. Reset on the runway and try another approach.');
      const elapsed = Math.round(outcome.elapsedSec ?? flightState?.elapsedSec ?? 0);
      const score = Math.round(outcome.score ?? missionRuntime?.score ?? 0);
      const cleared = missionRuntime?.rings?.filter((r) => r.cleared).length ?? 0;
      const totalRings = missionRuntime?.rings?.length ?? 0;
      const ringsLabel = outcome.progressLabel ?? `${cleared}/${totalRings}`;
      debriefStats.innerHTML = `
        <div class="debrief-stat"><div class="debrief-stat-label">Time</div><div class="debrief-stat-val">${elapsed}s</div></div>
        <div class="debrief-stat"><div class="debrief-stat-label">Objective</div><div class="debrief-stat-val">${ringsLabel}</div></div>
        <div class="debrief-stat"><div class="debrief-stat-label">Score</div><div class="debrief-stat-val">${score}</div></div>
      `;
    }
  }

  function startSortie(index, preset = null) {
    currentSortieIndex = Math.max(0, Math.min((SORTIES?.length || 1) - 1, index));
    const sortie = SORTIES?.[currentSortieIndex];
    missionRuntime = createMissionRuntime(sortie.id, getTerrainHeight);
    flightState = preset?.flightState
      ? { ...preset.flightState }
      : createInitialFlightState(missionRuntime.spawn);
    if (preset?.runtimePatch) {
      Object.assign(missionRuntime, preset.runtimePatch);
    }
    world.setMissionProps?.(missionRuntime.rings, missionRuntime.dropZones);

    inputs.syncAircraftState({
      gear: Boolean(flightState.gearDown),
      flaps: (flightState.flapsLevel ?? 0) > 0,
    });
    camInitialized = false;
    setDebriefOpen(false);
    if (statusEl) {
      statusEl.textContent = `Started ${sortie?.title || `Sortie ${currentSortieIndex + 1}`}`;
    }
  }

  let initialPreset = null;
  if (shotParam && typeof getShowcasePreset === 'function') {
    initialPreset = getShowcasePreset(shotParam, getTerrainHeight);
    if (initialPreset?.sortieId) {
      const idx = SORTIES.findIndex((s) => s.id === initialPreset.sortieId);
      currentSortieIndex = Math.max(0, idx);
    }
    if (initialPreset?.cameraMode) {
      cameraMode = initialPreset.cameraMode;
    }
  }
  if (shotParam === 'cockpit') cameraMode = 'cockpit';
  else if (shotParam === 'chase' || shotParam === 'canyon') cameraMode = 'chase';

  startSortie(currentSortieIndex, initialPreset);
  if (initialPreset?.showBriefing || shotParam === 'briefing') {
    setBriefingOpen(true);
  }

  function updateAircraftTransform(dt, mappedControls) {
    aircraftGroup.position.set(flightState.x, flightState.y, flightState.z);
    aircraftGroup.rotation.order = 'YXZ';
    aircraftGroup.rotation.set(
      flightState.pitch || 0,
      -(flightState.yaw || 0),
      -(flightState.roll || 0),
    );
    aircraft.updateAircraftVisuals?.(flightState, mappedControls, dt);
    aircraft.updateSupplyDrops?.(scene, dt);
  }

  function updateCamera(immediate = false) {
    const pos = aircraftGroup.position;
    const quat = aircraftGroup.quaternion;

    if (cameraMode === 'cockpit') {
      aircraftGroup.visible = true;
      aircraft.setCockpitView?.(true);
      const eyeLocal = (aircraft.cockpitEyeOffset || new THREE.Vector3(0, 1.26, -0.52)).clone();
      const eyeWorld = eyeLocal.applyQuaternion(quat).add(pos);
      const fwd = new THREE.Vector3(0, -0.008, -1).normalize().applyQuaternion(quat);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
      camera.position.copy(eyeWorld);
      camera.up.copy(up);
      camera.lookAt(eyeWorld.clone().add(fwd.multiplyScalar(120)));
      return;
    }

    aircraftGroup.visible = true;
    aircraft.setCockpitView?.(false);
    const chaseOffset = new THREE.Vector3(-1.25, 3.45, 13.6);
    const desiredPos = chaseOffset.applyQuaternion(quat).add(pos);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(quat);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
    const desiredLook = pos.clone().add(fwd.multiplyScalar(44)).add(up.multiplyScalar(1.55));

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
    const target =
      missionRuntime?.rings?.[missionRuntime?.activeRingIndex || 0] ||
      missionRuntime?.dropZones?.find((d) => !d.dropped);
    if (!target) return null;
    const targetPos = target.position
      ? new THREE.Vector3(target.position.x, target.position.y, target.position.z)
      : new THREE.Vector3(target.x || 0, target.y || 0, target.z || 0);
    const proj = projectToScreen(targetPos, camera, window.innerWidth, window.innerHeight);
    if (!proj) return null;
    const dist = targetPos.distanceTo(aircraftGroup.position);
    return {
      x: proj.x,
      y: proj.y,
      visible: proj.visible,
      distanceM: dist,
      label: target.label || '',
    };
  }

  function renderFrame(timeSec) {
    world.updateWorld?.(timeSec, flightState, missionRuntime?.activeRingIndex ?? 0);
    renderer.render(scene, camera);
    const projectedTarget = getProjectedObjective();
    hud.render({
      state: flightState,
      controls: inputs.getControlState(),
      mission: missionRuntime,
      cameraMode,
      projectedTarget,
      pilotImg: images.pilotPortrait,
      runways: RUNWAYS,
      getTerrainHeight,
    });

    const clearedCount = missionRuntime?.rings?.filter((r) => r.cleared).length ?? 0;
    const totalRings = missionRuntime?.rings?.length ?? 0;
    window.__FLIGHT_CLEARANCE_M__ = Math.round((camera.position.y - getTerrainHeight(camera.position.x, camera.position.z)) * 10) / 10;
    window.__FLIGHT_STATE__ = {
      sortieIndex: currentSortieIndex,
      cameraMode,
      briefingOpen,
      debriefOpen,
      airspeedKt: Math.round(flightState?.speedKt ?? 0),
      altitudeFt: Math.round(flightState?.altitudeFt ?? 0),
      headingDeg: Math.round(flightState?.headingDeg ?? 0),
      progressLabel: `${clearedCount}/${totalRings}`,
    };
  }

  // Render 3 warm-up frames before signalling ready
  for (let i = 0; i < 3; i++) {
    const mapped = mapControls(inputs.getControlState());
    updateAircraftTransform(0.016, mapped);
    updateCamera(true);
    renderFrame(performance.now() * 0.001);
  }
  window.__FLIGHT_READY__ = true;

  // Wire modal buttons
  resumeBtn?.addEventListener('click', () => {
    audio?.unlock?.();
    setBriefingOpen(false);
  });
  restartBtn?.addEventListener('click', () => {
    audio?.unlock?.();
    startSortie(currentSortieIndex);
    setBriefingOpen(false);
  });
  debriefRetryBtn?.addEventListener('click', () => {
    startSortie(currentSortieIndex);
  });
  debriefNextBtn?.addEventListener('click', () => {
    const nextIdx = (currentSortieIndex + 1) % Math.max(1, SORTIES?.length || 1);
    startSortie(nextIdx);
  });
  debriefBriefingBtn?.addEventListener('click', () => {
    setDebriefOpen(false);
    setBriefingOpen(true);
  });

  window.addEventListener('resize', () => {
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(240, window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    hud.resize();
  });

  window.addEventListener(
    'pointerdown',
    () => {
      audio?.unlock?.();
    },
    { once: true },
  );

  let lastTime = performance.now();
  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    const events = inputs.consumeEvents();
    if (events.briefingToggle) {
      setBriefingOpen(!briefingOpen);
    }
    if (events.cameraToggle) {
      cameraMode = cameraMode === 'chase' ? 'cockpit' : 'chase';
      camInitialized = false;
    }
    if (events.restart) {
      startSortie(currentSortieIndex);
    }

    const controls = inputs.getControlState();
    const mappedControls = mapControls(controls);

    if (!briefingOpen && !debriefOpen) {
      flightState.flapsLevel = controls.flaps ? 2 : 0;
      flightState.gearDown = Boolean(controls.gear);

      stepFlightPhysics(
        flightState,
        mappedControls,
        {
          getTerrainHeight,
          runways: RUNWAYS,
          thermals: THERMALS,
          windKt: missionRuntime.sortie?.windKt ?? 8,
          windDirDeg: missionRuntime.sortie?.windDirDeg ?? 240,
        },
        dt,
      );

      if (events.drop) {
        aircraft.spawnSupplyDrop?.(
          scene,
          new THREE.Vector3(flightState.x, flightState.y - 1.2, flightState.z),
        );
        audio?.playSupplyDrop?.();
      }

      const prevRingIdx = missionRuntime?.activeRingIndex ?? 0;
      const missionOutcome = updateMissionRuntime(
        missionRuntime,
        flightState,
        { dropPressed: events.drop },
        dt,
      );
      if ((missionRuntime?.activeRingIndex ?? 0) > prevRingIdx) {
        audio?.playRingClear?.();
      }
      if (
        missionOutcome &&
        (missionOutcome.completed ||
          missionOutcome.crashed ||
          missionOutcome.status === 'completed' ||
          missionOutcome.status === 'crashed')
      ) {
        setDebriefOpen(true, missionOutcome);
      }
      audio?.update?.(flightState, mappedControls, dt);
    }

    updateAircraftTransform(dt, mappedControls);
    updateCamera(false);
    renderFrame(now * 0.001);
  }

  requestAnimationFrame(tick);
}

boot().catch((err) => {
  console.error('Sundial Wing boot error:', err);
});
