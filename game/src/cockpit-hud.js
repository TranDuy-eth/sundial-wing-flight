const PALETTE = {
  brass: '#d8a648',
  brassDim: 'rgba(216, 166, 72, 0.42)',
  emerald: '#4ef2b4',
  emeraldDim: 'rgba(78, 242, 180, 0.25)',
  vermilion: '#e0533c',
  parchment: '#f5efe2',
  slate: '#101923',
  slateDeck: 'rgba(13, 21, 30, 0.92)',
  canopyOlive: '#1f2922',
  canopyHighlight: '#36453a',
};

const FONT_MONO = "'Consolas', 'SFMono-Regular', ui-monospace, monospace";
const FONT_UI = "'Segoe UI', system-ui, sans-serif";
const FONT_SERIF = "Georgia, 'Palatino Linotype', serif";

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawRivet(ctx, x, y) {
  ctx.fillStyle = '#4c5b50';
  ctx.beginPath();
  ctx.arc(x, y, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(245, 239, 226, 0.35)';
  ctx.beginPath();
  ctx.arc(x - 0.6, y - 0.6, 0.9, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Creates the 2x HiDPI Canvas 2D cockpit & collimated HUD overlay.
 */
export function createCockpitHud(canvas) {
  const ctx = canvas.getContext('2d');
  let width = 1280;
  let height = 800;
  let dpr = 2;

  function resize() {
    width = Math.max(320, window.innerWidth || 1280);
    height = Math.max(240, window.innerHeight || 800);
    dpr = Math.max(2, window.devicePixelRatio || 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }

  resize();

  function drawCanopyFrame(deckTop) {
    ctx.save();
    const pillarW = Math.max(22, width * 0.022);
    const archH = 26;

    // Left & right angled canopy pillars (kept slender so center windshield is wide open)
    ctx.fillStyle = PALETTE.canopyOlive;
    ctx.strokeStyle = PALETTE.canopyHighlight;
    ctx.lineWidth = 2;

    // Left pillar
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(pillarW * 1.9, 0);
    ctx.lineTo(pillarW * 1.15, deckTop);
    ctx.lineTo(0, deckTop);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Right pillar
    ctx.beginPath();
    ctx.moveTo(width, 0);
    ctx.lineTo(width - pillarW * 1.9, 0);
    ctx.lineTo(width - pillarW * 1.15, deckTop);
    ctx.lineTo(width, deckTop);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Upper canopy arch bar
    ctx.fillStyle = '#18201b';
    ctx.fillRect(0, 0, width, archH);
    ctx.strokeStyle = PALETTE.canopyHighlight;
    ctx.beginPath();
    ctx.moveTo(0, archH);
    ctx.lineTo(width, archH);
    ctx.stroke();

    // Upper wet-compass housing at top center
    const compW = 92;
    const compH = 28;
    const compX = width * 0.5 - compW * 0.5;
    roundRectPath(ctx, compX, archH - 4, compW, compH, 6);
    ctx.fillStyle = '#141c17';
    ctx.fill();
    ctx.strokeStyle = PALETTE.brassDim;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Rivets along pillars
    for (let y = 44; y < deckTop - 20; y += 56) {
      drawRivet(ctx, pillarW * 0.65, y);
      drawRivet(ctx, width - pillarW * 0.65, y);
    }

    // Subtle nose cowling silhouette just above the avionics deck
    ctx.fillStyle = '#17201b';
    ctx.beginPath();
    ctx.moveTo(width * 0.34, deckTop);
    ctx.quadraticCurveTo(width * 0.5, deckTop - 32, width * 0.66, deckTop);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(216, 166, 72, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();
  }

  function drawCompassTape(headingDeg) {
    const tapeW = Math.min(340, width * 0.3);
    const cx = width * 0.5;
    const y = 34;

    ctx.save();
    roundRectPath(ctx, cx - tapeW * 0.5, y - 16, tapeW, 30, 5);
    ctx.fillStyle = 'rgba(16, 25, 35, 0.72)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.brassDim;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.rect(cx - tapeW * 0.5 + 4, y - 15, tapeW - 8, 28);
    ctx.clip();

    const pxPerDeg = 3.2;
    const cardinals = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    ctx.font = `600 10px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    const startDeg = Math.floor(headingDeg - 55);
    const endDeg = Math.ceil(headingDeg + 55);
    for (let d = startDeg; d <= endDeg; d++) {
      if (d % 5 !== 0) continue;
      const norm = ((d % 360) + 360) % 360;
      const x = cx + (d - headingDeg) * pxPerDeg;
      const isMajor = norm % 15 === 0;
      ctx.strokeStyle = isMajor ? PALETTE.emerald : 'rgba(78, 242, 180, 0.45)';
      ctx.lineWidth = isMajor ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(x, y - 13);
      ctx.lineTo(x, y - (isMajor ? 4 : 8));
      ctx.stroke();

      if (cardinals[norm]) {
        ctx.fillStyle = PALETTE.brass;
        ctx.fillText(cardinals[norm], x, y - 2);
      } else if (norm % 30 === 0) {
        ctx.fillStyle = PALETTE.emerald;
        ctx.fillText(String(norm).padStart(3, '0'), x, y - 2);
      }
    }
    ctx.restore();

    // Center heading readout pill
    const hdgText = `HDG ${String(Math.round(((headingDeg % 360) + 360) % 360)).padStart(3, '0')}°`;
    roundRectPath(ctx, cx - 44, y + 16, 88, 20, 4);
    ctx.fillStyle = 'rgba(16, 25, 35, 0.88)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.emerald;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = PALETTE.emerald;
    ctx.font = `700 11px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hdgText, cx, y + 26);
  }

  function drawTopBadges(mission, state) {
    // Left Sortie Objective Pill
    const objectiveLabel = mission?.sortie?.title
      ? `${mission.sortie.code || 'SORTIE'} · RING ${Math.min((mission.activeRingIndex ?? 0) + 1, mission.rings?.length ?? 6)}/${mission.rings?.length ?? 6}`
      : mission?.sortieLabel
        ? `${mission.sortieLabel} · ${mission.progressLabel || 'RING 1/6'}`
        : 'SUNDIAL WING';
    ctx.font = `700 11px ${FONT_MONO}`;
    const textW = ctx.measureText(objectiveLabel).width;
    const pillW = Math.max(185, textW + 28);
    const lx = 26;
    const ly = 28;

    roundRectPath(ctx, lx, ly, pillW, 28, 5);
    ctx.fillStyle = 'rgba(16, 25, 35, 0.82)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = PALETTE.brass;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(objectiveLabel, lx + 12, ly + 14);

    // Right Wind Vector Badge
    const windDir = Math.round(state?.windDirDeg ?? mission?.sortie?.windDirDeg ?? 240);
    const windKt = Math.round(state?.windSpeedKt ?? state?.windKt ?? mission?.sortie?.windKt ?? 8);
    const windText = `WIND ${String(windDir).padStart(3, '0')}° · ${windKt} KT`;
    const rw = 166;
    const rx = width - rw - 26;
    roundRectPath(ctx, rx, ly, rw, 28, 5);
    ctx.fillStyle = 'rgba(16, 25, 35, 0.82)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.emeraldDim;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = PALETTE.parchment;
    ctx.textAlign = 'right';
    ctx.fillText(windText, rx + rw - 12, ly + 14);
  }

  function drawSpeedAndAltTapes(airspeedKt, altitudeFt, vsiFpm, deckTop) {
    const midY = (deckTop + 60) * 0.5;
    const tapeH = Math.min(220, deckTop - 160);
    const topY = midY - tapeH * 0.5;

    // Left Airspeed Tape
    const sx = 34;
    ctx.save();
    roundRectPath(ctx, sx, topY, 68, tapeH, 4);
    ctx.fillStyle = 'rgba(16, 25, 35, 0.62)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(78, 242, 180, 0.32)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.rect(sx + 1, topY + 2, 66, tapeH - 4);
    ctx.clip();

    const pxPerKt = 2.4;
    ctx.font = `600 10px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const minSpd = Math.floor((airspeedKt - 45) / 10) * 10;
    const maxSpd = Math.ceil((airspeedKt + 45) / 10) * 10;
    for (let s = minSpd; s <= maxSpd; s += 10) {
      if (s < 0) continue;
      const y = midY - (s - airspeedKt) * pxPerKt;
      ctx.strokeStyle = 'rgba(78, 242, 180, 0.5)';
      ctx.beginPath();
      ctx.moveTo(sx + 54, y);
      ctx.lineTo(sx + 66, y);
      ctx.stroke();
      if (s % 20 === 0) {
        ctx.fillStyle = 'rgba(245, 239, 226, 0.8)';
        ctx.fillText(String(s), sx + 8, y);
      }
    }
    ctx.restore();

    // Airspeed readout box
    roundRectPath(ctx, sx - 4, midY - 14, 86, 28, 4);
    ctx.fillStyle = 'rgba(16, 25, 35, 0.92)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.emerald;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = PALETTE.emerald;
    ctx.font = `700 12px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`SPD ${Math.round(airspeedKt)} KT`, sx + 39, midY);

    // Right Altitude & VSI Tape
    const ax = width - 102;
    ctx.save();
    roundRectPath(ctx, ax, topY, 68, tapeH, 4);
    ctx.fillStyle = 'rgba(16, 25, 35, 0.62)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(78, 242, 180, 0.32)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.rect(ax + 1, topY + 2, 66, tapeH - 4);
    ctx.clip();

    const pxPerFt = 0.22;
    ctx.font = `600 10px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const minAlt = Math.floor((altitudeFt - 400) / 100) * 100;
    const maxAlt = Math.ceil((altitudeFt + 400) / 100) * 100;
    for (let a = minAlt; a <= maxAlt; a += 100) {
      if (a < 0) continue;
      const y = midY - (a - altitudeFt) * pxPerFt;
      ctx.strokeStyle = 'rgba(78, 242, 180, 0.5)';
      ctx.beginPath();
      ctx.moveTo(ax + 2, y);
      ctx.lineTo(ax + 14, y);
      ctx.stroke();
      if (a % 200 === 0) {
        ctx.fillStyle = 'rgba(245, 239, 226, 0.8)';
        ctx.fillText(String(a), ax + 60, y);
      }
    }
    ctx.restore();

    // Altitude readout box
    roundRectPath(ctx, ax - 16, midY - 14, 92, 28, 4);
    ctx.fillStyle = 'rgba(16, 25, 35, 0.92)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.emerald;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = PALETTE.emerald;
    ctx.font = `700 11px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`ALT ${Math.round(altitudeFt).toLocaleString('en-US')}`, ax + 30, midY);

    // VSI readout pill cleanly below altitude box
    const vsiSign = vsiFpm >= 0 ? '+' : '';
    roundRectPath(ctx, ax - 16, midY + 18, 92, 20, 4);
    ctx.fillStyle = 'rgba(16, 25, 35, 0.88)';
    ctx.fill();
    ctx.strokeStyle = vsiFpm < -600 ? PALETTE.vermilion : PALETTE.brassDim;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = vsiFpm < -600 ? PALETTE.vermilion : PALETTE.parchment;
    ctx.font = `600 10px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`VSI ${vsiSign}${Math.round(vsiFpm)} FPM`, ax + 30, midY + 28);
  }

  function drawPitchLadderAndFpv(pitchRad, rollRad, deckTop) {
    const cx = width * 0.5;
    const cy = (deckTop + 40) * 0.48;
    const pitchDeg = (pitchRad * 180) / Math.PI;
    const pxPerDeg = 4.5;

    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - 170, cy - 135, 340, 270);
    ctx.clip();

    ctx.translate(cx, cy);
    ctx.rotate(-rollRad);

    ctx.strokeStyle = 'rgba(78, 242, 180, 0.65)';
    ctx.fillStyle = 'rgba(78, 242, 180, 0.85)';
    ctx.font = `600 10px ${FONT_MONO}`;
    ctx.lineWidth = 1.3;

    for (let deg = -30; deg <= 30; deg += 10) {
      const y = (pitchDeg - deg) * pxPerDeg;
      if (Math.abs(y) > 130) continue;
      if (deg === 0) {
        ctx.beginPath();
        ctx.moveTo(-88, y);
        ctx.lineTo(-28, y);
        ctx.moveTo(28, y);
        ctx.lineTo(88, y);
        ctx.stroke();
      } else {
        if (deg < 0) ctx.setLineDash([5, 4]);
        else ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(-54, y);
        ctx.lineTo(-20, y);
        ctx.lineTo(-20, y + (deg > 0 ? 6 : -6));
        ctx.moveTo(54, y);
        ctx.lineTo(20, y);
        ctx.lineTo(20, y + (deg > 0 ? 6 : -6));
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.textAlign = 'right';
        ctx.fillText(String(deg), -58, y + 3);
        ctx.textAlign = 'left';
        ctx.fillText(String(deg), 58, y + 3);
      }
    }
    ctx.restore();

    // Flight Path Vector (FPV) / waterline symbol at center
    ctx.save();
    ctx.strokeStyle = PALETTE.emerald;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.moveTo(cx - 18, cy);
    ctx.lineTo(cx - 8, cy);
    ctx.moveTo(cx + 8, cy);
    ctx.lineTo(cx + 18, cy);
    ctx.moveTo(cx, cy - 14);
    ctx.lineTo(cx, cy - 8);
    ctx.stroke();
    ctx.restore();
  }

  function drawObjectiveMarker(projectedTarget, deckTop) {
    if (!projectedTarget) return;
    const { x, y, visible, distanceM, label } = projectedTarget;
    const distText = `${Math.round(distanceM)}m`;

    ctx.save();
    if (visible && y < deckTop - 16) {
      ctx.translate(x, y);
      ctx.strokeStyle = PALETTE.brass;
      ctx.fillStyle = 'rgba(216, 166, 72, 0.16)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(11, 0);
      ctx.lineTo(0, 11);
      ctx.lineTo(-11, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.font = `700 11px ${FONT_MONO}`;
      ctx.fillStyle = PALETTE.brass;
      ctx.textAlign = 'center';
      ctx.fillText(`◆ ${distText}`, 0, 24);
      if (label) {
        ctx.fillStyle = PALETTE.parchment;
        ctx.font = `600 10px ${FONT_UI}`;
        ctx.fillText(label, 0, -17);
      }
    } else {
      // Clamped edge chevron
      const pad = 44;
      const cx = clamp(x, pad, width - pad);
      const cy = clamp(y, 72, deckTop - 28);
      ctx.translate(cx, cy);
      ctx.fillStyle = PALETTE.vermilion;
      ctx.font = `700 11px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(`◆ ${distText}`, 0, 0);
    }
    ctx.restore();
  }

  function drawDialBase(cx, cy, r, title) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#0c131b';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = PALETTE.brass;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(245, 239, 226, 0.14)';
    ctx.stroke();

    ctx.fillStyle = 'rgba(245, 239, 226, 0.65)';
    ctx.font = `600 8px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(title, cx, cy + r * 0.56);
    ctx.restore();
  }

  function drawAttitudeGauge(cx, cy, r, pitchRad, rollRad) {
    drawDialBase(cx, cy, r, 'ATTITUDE');
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r - 4, 0, Math.PI * 2);
    ctx.clip();

    ctx.translate(cx, cy);
    ctx.rotate(-rollRad);
    const pitchPx = clamp(pitchRad * 34, -r * 0.7, r * 0.7);

    // Sky & earth
    ctx.fillStyle = '#244b66';
    ctx.fillRect(-r, -r * 2 + pitchPx, r * 2, r * 2);
    ctx.fillStyle = '#5a3e28';
    ctx.fillRect(-r, pitchPx, r * 2, r * 2);
    ctx.strokeStyle = PALETTE.parchment;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-r, pitchPx);
    ctx.lineTo(r, pitchPx);
    ctx.stroke();
    ctx.restore();

    // Fixed aircraft miniature
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy);
    ctx.lineTo(cx - 4, cy);
    ctx.lineTo(cx, cy + 4);
    ctx.lineTo(cx + 4, cy);
    ctx.lineTo(cx + 14, cy);
    ctx.stroke();
  }

  function drawNeedleGauge(cx, cy, r, title, valueText, normFrac, accent = PALETTE.emerald) {
    drawDialBase(cx, cy, r, title);
    const startA = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;

    ctx.save();
    ctx.strokeStyle = 'rgba(245, 239, 226, 0.25)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= 8; i++) {
      const a = startA + (sweep * i) / 8;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9));
      ctx.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
      ctx.stroke();
    }

    const angle = startA + sweep * clamp(normFrac, 0, 1);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(angle) * (r - 8), cy + Math.sin(angle) * (r - 8));
    ctx.stroke();

    ctx.fillStyle = PALETTE.parchment;
    ctx.font = `700 10px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(valueText, cx, cy - 6);
    ctx.restore();
  }

  function drawHeadingGauge(cx, cy, r, headingDeg) {
    drawDialBase(cx, cy, r, 'COMPASS');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((-headingDeg * Math.PI) / 180);
    ctx.strokeStyle = PALETTE.emerald;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -r + 8);
    ctx.lineTo(5, 4);
    ctx.lineTo(-5, 4);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = PALETTE.brass;
    ctx.font = `700 10px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${String(Math.round(((headingDeg % 360) + 360) % 360)).padStart(3, '0')}°`, cx, cy + 4);
  }

  function drawAvionicsDeck(state, controls, mission, pilotImg) {
    const deckH = 122;
    const deckTop = height - deckH;
    const deckW = Math.min(1160, width - 24);
    const deckX = (width - deckW) * 0.5;

    ctx.save();
    roundRectPath(ctx, deckX, deckTop, deckW, deckH - 8, 10);
    ctx.fillStyle = PALETTE.slateDeck;
    ctx.fill();
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 5 Backlit Analog Gauges on the left/center
    const gaugeR = 38;
    const gaugeY = deckTop + 56;
    const startGX = deckX + 64;
    const gapGX = 94;

    const airspeedKt = state?.airspeedKt ?? state?.speedKt ?? 140;
    const altitudeFt = state?.altitudeFt ?? 1200;
    const headingDeg = state?.headingDeg ?? 0;
    const pitchRad = state?.pitch ?? 0;
    const rollRad = state?.roll ?? 0;
    const throttle = state?.throttle ?? 0.72;
    const fuel = state?.fuel ?? 1.0;
    const gearOn = state?.gear ?? state?.gearDown ?? controls?.gear ?? false;
    const flapsOn = state?.flaps ?? ((state?.flapsLevel ?? 0) > 0 || Boolean(controls?.flaps));

    drawAttitudeGauge(startGX, gaugeY, gaugeR, pitchRad, rollRad);
    drawNeedleGauge(startGX + gapGX, gaugeY, gaugeR, 'AIRSPEED', `${Math.round(airspeedKt)}`, airspeedKt / 220);
    drawNeedleGauge(startGX + gapGX * 2, gaugeY, gaugeR, 'ALTITUDE', `${Math.round(altitudeFt)}`, (altitudeFt % 2000) / 2000);
    drawHeadingGauge(startGX + gapGX * 3, gaugeY, gaugeR, headingDeg);
    drawNeedleGauge(
      startGX + gapGX * 4,
      gaugeY,
      gaugeR,
      'THR / FUEL',
      `${Math.round(throttle * 100)}%`,
      throttle,
      fuel < 0.2 ? PALETTE.vermilion : PALETTE.brass,
    );

    // Annunciators column
    const annX = startGX + gapGX * 4 + 62;
    const annW = 86;
    const annH = 21;
    const annunciators = [
      { label: 'GEAR', active: Boolean(gearOn), color: PALETTE.emerald },
      { label: 'FLAPS', active: Boolean(flapsOn), color: PALETTE.brass },
      { label: 'WEP', active: Boolean(state?.wep || controls?.wep), color: PALETTE.vermilion },
      { label: 'THERMAL', active: Boolean(state?.inThermal), color: PALETTE.emerald },
    ];
    annunciators.forEach((ann, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const ax = annX + col * (annW + 8);
      const ay = deckTop + 26 + row * (annH + 10);
      roundRectPath(ctx, ax, ay, annW, annH, 4);
      ctx.fillStyle = ann.active ? 'rgba(78, 242, 180, 0.14)' : 'rgba(245, 239, 226, 0.04)';
      if (ann.active && ann.label === 'WEP') ctx.fillStyle = 'rgba(224, 83, 60, 0.22)';
      if (ann.active && ann.label === 'FLAPS') ctx.fillStyle = 'rgba(216, 166, 72, 0.2)';
      ctx.fill();
      ctx.strokeStyle = ann.active ? ann.color : 'rgba(245, 239, 226, 0.18)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = ann.active ? ann.color : 'rgba(245, 239, 226, 0.42)';
      ctx.font = `700 10px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ann.label, ax + annW * 0.5, ay + annH * 0.5);
    });

    // Integrity & Fuel bar under annunciators
    const barX = annX;
    const barY = deckTop + 88;
    const barW = annW * 2 + 8;
    ctx.fillStyle = 'rgba(245, 239, 226, 0.1)';
    ctx.fillRect(barX, barY, barW, 6);
    const integrity = clamp(state?.integrity ?? 1, 0, 1);
    ctx.fillStyle = integrity > 0.35 ? PALETTE.emerald : PALETTE.vermilion;
    ctx.fillRect(barX, barY, barW * integrity, 6);
    ctx.fillStyle = 'rgba(245, 239, 226, 0.72)';
    ctx.font = `600 9px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText(`AIRFRAME ${Math.round(integrity * 100)}%`, barX, barY + 14);

    // Compact Captain Mira Radio Card on the right
    const radioX = barX + barW + 18;
    const radioW = Math.max(200, deckX + deckW - radioX - 14);
    if (radioW >= 180) {
      roundRectPath(ctx, radioX, deckTop + 14, radioW, deckH - 36, 7);
      ctx.fillStyle = 'rgba(10, 16, 23, 0.85)';
      ctx.fill();
      ctx.strokeStyle = PALETTE.brassDim;
      ctx.lineWidth = 1;
      ctx.stroke();

      const imgSize = 54;
      const imgX = radioX + 10;
      const imgY = deckTop + 26;
      if (pilotImg && pilotImg.complete && pilotImg.naturalWidth > 0) {
        ctx.save();
        roundRectPath(ctx, imgX, imgY, imgSize, imgSize, 5);
        ctx.clip();
        ctx.drawImage(pilotImg, imgX, imgY, imgSize, imgSize);
        ctx.restore();
      } else {
        ctx.fillStyle = '#1b2836';
        ctx.fillRect(imgX, imgY, imgSize, imgSize);
      }
      ctx.strokeStyle = PALETTE.brass;
      ctx.lineWidth = 1;
      roundRectPath(ctx, imgX, imgY, imgSize, imgSize, 5);
      ctx.stroke();

      const textX = imgX + imgSize + 10;
      const textMaxW = radioW - imgSize - 28;
      ctx.fillStyle = PALETTE.brass;
      ctx.font = `700 10px ${FONT_MONO}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const speaker = (mission?.radioSpeaker || 'CAPT. MIRA · SUNDIAL-1').toUpperCase();
      ctx.fillText(speaker, textX, deckTop + 24);

      const radioLine = mission?.radioMessage || 'Cleared for archipelago courier run. Keep airspeed above stall.';
      ctx.fillStyle = PALETTE.parchment;
      ctx.font = `400 11px ${FONT_SERIF}`;
      wrapText(ctx, radioLine, textX, deckTop + 42, textMaxW, 14, 3);
    }

    ctx.restore();
  }

  function wrapText(context, text, x, y, maxW, lineH, maxLines) {
    const words = String(text).split(/\s+/);
    let line = '';
    let row = 0;
    for (let i = 0; i < words.length; i++) {
      const test = line ? `${line} ${words[i]}` : words[i];
      if (context.measureText(test).width > maxW && line) {
        context.fillText(line, x, y + row * lineH);
        row++;
        line = words[i];
        if (row >= maxLines) return;
      } else {
        line = test;
      }
    }
    if (line && row < maxLines) {
      context.fillText(line, x, y + row * lineH);
    }
  }

  function render({ state, controls, mission, cameraMode, projectedTarget, pilotImg }) {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const deckTop = height - 122;

    if (cameraMode === 'cockpit') {
      drawCanopyFrame(deckTop);
    }

    const headingDeg = state?.headingDeg ?? 0;
    const airspeedKt = state?.airspeedKt ?? state?.speedKt ?? 140;
    const altitudeFt = state?.altitudeFt ?? 1200;
    const vsiFpm = state?.vsiFpm ?? 0;

    drawCompassTape(headingDeg);
    drawTopBadges(mission, state);
    drawSpeedAndAltTapes(airspeedKt, altitudeFt, vsiFpm, deckTop);
    drawPitchLadderAndFpv(state?.pitch ?? 0, state?.roll ?? 0, deckTop);
    drawObjectiveMarker(projectedTarget, deckTop);

    // Stall / Overspeed alert pill just above the avionics deck
    if (airspeedKt < 58 && !(state?.onGround)) {
      const warnW = 148;
      const warnX = width * 0.5 - warnW * 0.5;
      const warnY = deckTop - 34;
      roundRectPath(ctx, warnX, warnY, warnW, 22, 4);
      ctx.fillStyle = 'rgba(224, 83, 60, 0.9)';
      ctx.fill();
      ctx.fillStyle = PALETTE.parchment;
      ctx.font = `700 11px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('STALL WARNING', width * 0.5, warnY + 11);
    } else if (airspeedKt > 215) {
      const warnW = 148;
      const warnX = width * 0.5 - warnW * 0.5;
      const warnY = deckTop - 34;
      roundRectPath(ctx, warnX, warnY, warnW, 22, 4);
      ctx.fillStyle = 'rgba(216, 166, 72, 0.92)';
      ctx.fill();
      ctx.fillStyle = PALETTE.slate;
      ctx.font = `700 11px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('OVERSPEED', width * 0.5, warnY + 11);
    }

    drawAvionicsDeck(state, controls, mission, pilotImg);

    ctx.restore();
  }

  return {
    render,
    resize,
  };
}
