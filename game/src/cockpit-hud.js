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

function drawPanel(ctx, x, y, w, h, r, fill, stroke, lw = 1.2) {
  roundRectPath(ctx, x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function drawRivet(ctx, x, y) {
  ctx.fillStyle = '#4c5b50'; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(245, 239, 226, 0.35)'; ctx.beginPath(); ctx.arc(x - 0.6, y - 0.6, 0.9, 0, Math.PI * 2); ctx.fill();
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

  function drawCanopyFrame(deckTop, headingDeg = 0) {
    ctx.save();
    const pW = 16, archH = 18;
    ctx.fillStyle = PALETTE.canopyOlive; ctx.strokeStyle = PALETTE.canopyHighlight; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(pW * 1.4, 0); ctx.lineTo(pW, deckTop); ctx.lineTo(0, deckTop); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(width, 0); ctx.lineTo(width - pW * 1.4, 0); ctx.lineTo(width - pW, deckTop); ctx.lineTo(width, deckTop); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#18201b'; ctx.fillRect(0, 0, width, archH);
    ctx.strokeStyle = PALETTE.canopyHighlight; ctx.beginPath(); ctx.moveTo(0, archH); ctx.lineTo(width, archH); ctx.stroke();

    drawPanel(ctx, width * 0.5 - 48, 1.5, 96, 15, 4, '#121915', PALETTE.brassDim, 1.2);
    const magDeg = Math.round(((headingDeg % 360) + 360) % 360);
    const dirLabel = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(magDeg / 45) % 8];
    ctx.fillStyle = PALETTE.brass; ctx.font = `700 9px ${FONT_MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`WET ${dirLabel} ${String(magDeg).padStart(3, '0')}°`, width * 0.5, 9.5);

    drawRivet(ctx, pW * 0.55, 10); drawRivet(ctx, width - pW * 0.55, 10);
    drawRivet(ctx, pW * 0.5, deckTop - 14); drawRivet(ctx, width - pW * 0.5, deckTop - 14);
    for (let y = 64; y < deckTop - 40; y += 84) { drawRivet(ctx, pW * 0.5, y); drawRivet(ctx, width - pW * 0.5, y); }
    ctx.restore();
  }

  function drawCompassTape(headingDeg) {
    const tapeW = Math.min(340, width * 0.3), cx = width * 0.5, y = 34;
    ctx.save();
    drawPanel(ctx, cx - tapeW * 0.5, y - 16, tapeW, 30, 5, 'rgba(16, 25, 35, 0.72)', PALETTE.brassDim, 1);
    ctx.beginPath(); ctx.rect(cx - tapeW * 0.5 + 4, y - 15, tapeW - 8, 28); ctx.clip();
    const cardinals = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    ctx.font = `600 10px ${FONT_MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (let d = Math.floor(headingDeg - 55); d <= Math.ceil(headingDeg + 55); d++) {
      if (d % 5 !== 0) continue;
      const norm = ((d % 360) + 360) % 360, x = cx + (d - headingDeg) * 3.2, isMajor = norm % 15 === 0;
      ctx.strokeStyle = isMajor ? PALETTE.emerald : 'rgba(78, 242, 180, 0.45)'; ctx.lineWidth = isMajor ? 1.5 : 1;
      ctx.beginPath(); ctx.moveTo(x, y - 13); ctx.lineTo(x, y - (isMajor ? 4 : 8)); ctx.stroke();
      if (cardinals[norm]) { ctx.fillStyle = PALETTE.brass; ctx.fillText(cardinals[norm], x, y - 2); }
      else if (norm % 30 === 0) { ctx.fillStyle = PALETTE.emerald; ctx.fillText(String(norm).padStart(3, '0'), x, y - 2); }
    }
    ctx.restore();
    const hdgText = `HDG ${String(Math.round(((headingDeg % 360) + 360) % 360)).padStart(3, '0')}°`;
    drawPanel(ctx, cx - 44, y + 16, 88, 20, 4, 'rgba(16, 25, 35, 0.88)', PALETTE.emerald, 1.2);
    ctx.fillStyle = PALETTE.emerald; ctx.font = `700 11px ${FONT_MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(hdgText, cx, y + 26);
  }

  let terrainMapCanvas = null;

  function bakeTerrainMinimap(getTerrainHeight) {
    if (typeof document === 'undefined' || typeof getTerrainHeight !== 'function') return null;
    const size = 84;
    const off = document.createElement('canvas');
    off.width = off.height = size;
    const octx = off.getContext('2d');
    const img = octx.createImageData(size, size);
    const d = img.data;
    for (let py = 0; py < size; py++) {
      const wz = -2800 + ((py + 0.5) / size) * 5600;
      for (let px = 0; px < size; px++) {
        const h = getTerrainHeight(-2800 + ((px + 0.5) / size) * 5600, wz);
        const rgb = h < -14 ? [12, 37, 61] : h < 0 ? [28, 94, 122] : h < 10 ? [200, 176, 130] : h < 135 ? [46, 106, 58] : h < 230 ? [138, 146, 154] : [232, 240, 250];
        const i = (py * size + px) * 4;
        d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = 255;
      }
    }
    octx.putImageData(img, 0, 0);
    return off;
  }

  function drawTopBadges(mission) {
    const label = mission?.sortie?.title
      ? `${mission.sortie.code || 'SORTIE'} · RING ${Math.min((mission.activeRingIndex ?? 0) + 1, mission.rings?.length ?? 6)}/${mission.rings?.length ?? 6}`
      : mission?.sortieLabel ? `${mission.sortieLabel} · ${mission.progressLabel || 'RING 1/6'}` : 'SUNDIAL WING';
    ctx.font = `700 11px ${FONT_MONO}`;
    const pillW = Math.max(185, ctx.measureText(label).width + 28);
    roundRectPath(ctx, 26, 28, pillW, 28, 5);
    ctx.fillStyle = 'rgba(16, 25, 35, 0.82)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = PALETTE.brass;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 38, 42);
  }

  function drawTacticalMinimap(state, mission, runways, getTerrainHeight) {
    const cardW = 140, cardH = 158, cardX = width - 162, cardY = 18, footerH = 22, footerY = cardY + cardH - footerH;
    ctx.save();
    roundRectPath(ctx, cardX, cardY, cardW, cardH, 7);
    ctx.fillStyle = 'rgba(12, 19, 27, 0.90)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const mapSize = 124, mapX = cardX + 8, mapY = cardY + 6;
    const mapCx = mapX + 62, mapCy = mapY + 62;
    const toRadar = (wx, wz) => ({ x: mapX + ((wx + 2800) / 5600) * mapSize, y: mapY + ((wz + 2800) / 5600) * mapSize });

    if (!terrainMapCanvas && typeof getTerrainHeight === 'function') terrainMapCanvas = bakeTerrainMinimap(getTerrainHeight);

    ctx.save();
    roundRectPath(ctx, mapX, mapY, mapSize, mapSize, 4);
    ctx.clip();
    if (terrainMapCanvas) ctx.drawImage(terrainMapCanvas, mapX, mapY, mapSize, mapSize);
    else { ctx.fillStyle = '#0c253d'; ctx.fillRect(mapX, mapY, mapSize, mapSize); }

    ctx.strokeStyle = 'rgba(216, 166, 72, 0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(mapCx, mapCy, mapSize * 0.36, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.brass;
    ctx.font = `700 8px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('N', mapCx, mapY + 3);

    if (Array.isArray(runways)) {
      for (const rwy of runways) {
        const pt = toRadar(rwy.x ?? 0, rwy.z ?? 0);
        const barLen = Math.max(9, ((rwy.length ?? rwy.lengthM ?? 500) / 5600) * mapSize);
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(rwy.headingRad ?? rwy.yaw ?? 0);
        ctx.fillStyle = PALETTE.parchment;
        ctx.strokeStyle = PALETTE.brass;
        ctx.lineWidth = 1;
        ctx.fillRect(-1.5, -barLen * 0.5, 3, barLen);
        ctx.strokeRect(-1.5, -barLen * 0.5, 3, barLen);
        ctx.restore();
        const code = String(rwy.code || rwy.name || '').replace(/\D+/g, '').slice(-2);
        if (code) {
          ctx.fillStyle = 'rgba(245, 239, 226, 0.85)';
          ctx.font = `700 7px ${FONT_MONO}`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(code, pt.x + 4, pt.y - 4);
        }
      }
    }

    const rings = Array.isArray(mission?.rings) ? mission.rings : [];
    const activeIdx = mission?.activeRingIndex ?? 0;
    if (rings.length > 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(92, 225, 230, 0.48)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      rings.forEach((r, i) => { const p = toRadar(r.x ?? 0, r.z ?? 0); i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y); });
      ctx.stroke();
      ctx.restore();
    }

    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.006);
    rings.forEach((r, i) => {
      const p = toRadar(r.x ?? 0, r.z ?? 0);
      const cleared = Boolean(r.cleared) || i < activeIdx;
      if (i === activeIdx && !cleared) {
        ctx.strokeStyle = PALETTE.brass; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(p.x, p.y, 4.2 + pulse * 2.2, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = PALETTE.brass; ctx.beginPath(); ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2); ctx.fill();
      } else if (cleared) {
        ctx.fillStyle = 'rgba(245, 239, 226, 0.32)'; ctx.beginPath(); ctx.arc(p.x, p.y, 1.8, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.strokeStyle = '#5ce1e6'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2); ctx.stroke();
      }
    });

    for (const dz of (Array.isArray(mission?.dropZones) ? mission.dropZones : [])) {
      const p = toRadar(dz.x ?? 0, dz.z ?? 0);
      ctx.fillStyle = dz.dropped ? 'rgba(78, 242, 180, 0.35)' : PALETTE.emerald;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 3.5); ctx.lineTo(p.x + 3.5, p.y); ctx.lineTo(p.x, p.y + 3.5); ctx.lineTo(p.x - 3.5, p.y);
      ctx.closePath(); ctx.fill();
    }

    const acPt = toRadar(state?.x ?? 0, state?.z ?? 0);
    ctx.save();
    ctx.translate(clamp(acPt.x, mapX + 5, mapX + mapSize - 5), clamp(acPt.y, mapY + 5, mapY + mapSize - 5));
    ctx.rotate(((state?.headingDeg ?? 0) * Math.PI) / 180);
    ctx.fillStyle = PALETTE.emerald; ctx.strokeStyle = '#091118'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(0, -5.5); ctx.lineTo(4.2, 4.5); ctx.lineTo(0, 2.2); ctx.lineTo(-4.2, 4.5); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.restore();

    ctx.strokeStyle = PALETTE.brassDim;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(cardX + 4, footerY); ctx.lineTo(cardX + cardW - 4, footerY); ctx.stroke();

    const windDir = Math.round(state?.windDirDeg ?? mission?.sortie?.windDirDeg ?? 240);
    const windKt = Math.round(state?.windSpeedKt ?? state?.windKt ?? mission?.sortie?.windKt ?? 6);
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = `700 10px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`WIND ${String(windDir).padStart(3, '0')}° · ${windKt} KT`, cardX + cardW * 0.5, footerY + footerH * 0.5 + 0.5);
    ctx.restore();
  }

  function drawSpeedAndAltTapes(airspeedKt, altitudeFt, vsiFpm, deckTop) {
    const midY = (deckTop + 60) * 0.5;
    const tapeH = Math.min(220, deckTop - 160);
    const topY = midY - tapeH * 0.5;

    const sx = 34;
    ctx.save();
    drawPanel(ctx, sx, topY, 68, tapeH, 4, 'rgba(16, 25, 35, 0.62)', 'rgba(78, 242, 180, 0.32)', 1);
    ctx.beginPath(); ctx.rect(sx + 1, topY + 2, 66, tapeH - 4); ctx.clip();
    ctx.font = `600 10px ${FONT_MONO}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    for (let s = Math.floor((airspeedKt - 45) / 10) * 10; s <= Math.ceil((airspeedKt + 45) / 10) * 10; s += 10) {
      if (s < 0) continue;
      const y = midY - (s - airspeedKt) * 2.4;
      ctx.strokeStyle = 'rgba(78, 242, 180, 0.5)';
      ctx.beginPath(); ctx.moveTo(sx + 54, y); ctx.lineTo(sx + 66, y); ctx.stroke();
      if (s % 20 === 0) { ctx.fillStyle = 'rgba(245, 239, 226, 0.8)'; ctx.fillText(String(s), sx + 8, y); }
    }
    ctx.restore();
    drawPanel(ctx, sx - 4, midY - 14, 86, 28, 4, 'rgba(16, 25, 35, 0.92)', PALETTE.emerald, 1.4);
    ctx.fillStyle = PALETTE.emerald; ctx.font = `700 12px ${FONT_MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`SPD ${Math.round(airspeedKt)} KT`, sx + 39, midY);

    const ax = width - 102;
    ctx.save();
    drawPanel(ctx, ax, topY, 68, tapeH, 4, 'rgba(16, 25, 35, 0.62)', 'rgba(78, 242, 180, 0.32)', 1);
    ctx.beginPath(); ctx.rect(ax + 1, topY + 2, 66, tapeH - 4); ctx.clip();
    ctx.font = `600 10px ${FONT_MONO}`; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (let a = Math.floor((altitudeFt - 400) / 100) * 100; a <= Math.ceil((altitudeFt + 400) / 100) * 100; a += 100) {
      if (a < 0) continue;
      const y = midY - (a - altitudeFt) * 0.22;
      ctx.strokeStyle = 'rgba(78, 242, 180, 0.5)';
      ctx.beginPath(); ctx.moveTo(ax + 2, y); ctx.lineTo(ax + 14, y); ctx.stroke();
      if (a % 200 === 0) { ctx.fillStyle = 'rgba(245, 239, 226, 0.8)'; ctx.fillText(String(a), ax + 60, y); }
    }
    ctx.restore();
    drawPanel(ctx, ax - 16, midY - 14, 92, 28, 4, 'rgba(16, 25, 35, 0.92)', PALETTE.emerald, 1.4);
    ctx.fillStyle = PALETTE.emerald; ctx.font = `700 11px ${FONT_MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`ALT ${Math.round(altitudeFt).toLocaleString('en-US')}`, ax + 30, midY);

    const vsiSign = vsiFpm >= 0 ? '+' : '';
    drawPanel(ctx, ax - 16, midY + 18, 92, 20, 4, 'rgba(16, 25, 35, 0.88)', vsiFpm < -600 ? PALETTE.vermilion : PALETTE.brassDim, 1);
    ctx.fillStyle = vsiFpm < -600 ? PALETTE.vermilion : PALETTE.parchment;
    ctx.font = `600 10px ${FONT_MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`VSI ${vsiSign}${Math.round(vsiFpm)} FPM`, ax + 30, midY + 28);
  }

  function drawPitchLadderAndFpv(pitchRad, rollRad, deckTop) {
    const cx = width * 0.5, cy = (deckTop + 40) * 0.48, pitchDeg = (pitchRad * 180) / Math.PI;
    ctx.save();
    ctx.beginPath(); ctx.rect(cx - 170, cy - 135, 340, 270); ctx.clip();
    ctx.translate(cx, cy); ctx.rotate(-rollRad);
    ctx.strokeStyle = 'rgba(78, 242, 180, 0.65)'; ctx.fillStyle = 'rgba(78, 242, 180, 0.85)';
    ctx.font = `600 10px ${FONT_MONO}`; ctx.lineWidth = 1.3;
    for (let deg = -30; deg <= 30; deg += 10) {
      const y = (pitchDeg - deg) * 4.5;
      if (Math.abs(y) > 130) continue;
      if (deg === 0) {
        ctx.beginPath(); ctx.moveTo(-88, y); ctx.lineTo(-28, y); ctx.moveTo(28, y); ctx.lineTo(88, y); ctx.stroke();
      } else {
        ctx.setLineDash(deg < 0 ? [5, 4] : []);
        const tick = deg > 0 ? 6 : -6;
        ctx.beginPath(); ctx.moveTo(-54, y); ctx.lineTo(-20, y); ctx.lineTo(-20, y + tick);
        ctx.moveTo(54, y); ctx.lineTo(20, y); ctx.lineTo(20, y + tick); ctx.stroke();
        ctx.setLineDash([]);
        ctx.textAlign = 'right'; ctx.fillText(String(deg), -58, y + 3);
        ctx.textAlign = 'left'; ctx.fillText(String(deg), 58, y + 3);
      }
    }
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = PALETTE.emerald; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.moveTo(cx - 18, cy); ctx.lineTo(cx - 8, cy); ctx.moveTo(cx + 8, cy); ctx.lineTo(cx + 18, cy); ctx.moveTo(cx, cy - 14); ctx.lineTo(cx, cy - 8);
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
      ctx.strokeStyle = PALETTE.brass; ctx.fillStyle = 'rgba(216, 166, 72, 0.16)'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(11, 0); ctx.lineTo(0, 11); ctx.lineTo(-11, 0); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.font = `700 11px ${FONT_MONO}`; ctx.fillStyle = PALETTE.brass; ctx.textAlign = 'center';
      ctx.fillText(`◆ ${distText}`, 0, 24);
      if (label) { ctx.fillStyle = PALETTE.parchment; ctx.font = `600 10px ${FONT_UI}`; ctx.fillText(label, 0, -17); }
    } else {
      ctx.translate(clamp(x, 44, width - 44), clamp(y, 72, deckTop - 28));
      ctx.fillStyle = PALETTE.vermilion; ctx.font = `700 11px ${FONT_MONO}`; ctx.textAlign = 'center';
      ctx.fillText(`◆ ${distText}`, 0, 0);
    }
    ctx.restore();
  }

  function drawDialBase(cx, cy, r, title) {
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#0c131b'; ctx.fill();
    ctx.lineWidth = 2.4; ctx.strokeStyle = PALETTE.brass; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(245, 239, 226, 0.14)'; ctx.stroke();
    ctx.fillStyle = 'rgba(245, 239, 226, 0.65)'; ctx.font = `600 8px ${FONT_MONO}`; ctx.textAlign = 'center';
    ctx.fillText(title, cx, cy + r * 0.56);
    ctx.restore();
  }

  function drawAttitudeGauge(cx, cy, r, pitchRad, rollRad) {
    drawDialBase(cx, cy, r, 'ATTITUDE');
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r - 4, 0, Math.PI * 2); ctx.clip();
    ctx.translate(cx, cy); ctx.rotate(-rollRad);
    const pitchPx = clamp(pitchRad * 34, -r * 0.7, r * 0.7);
    ctx.fillStyle = '#244b66'; ctx.fillRect(-r, -r * 2 + pitchPx, r * 2, r * 2);
    ctx.fillStyle = '#5a3e28'; ctx.fillRect(-r, pitchPx, r * 2, r * 2);
    ctx.strokeStyle = PALETTE.parchment; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-r, pitchPx); ctx.lineTo(r, pitchPx); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = PALETTE.brass; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 14, cy); ctx.lineTo(cx - 4, cy); ctx.lineTo(cx, cy + 4); ctx.lineTo(cx + 4, cy); ctx.lineTo(cx + 14, cy); ctx.stroke();
  }

  function drawNeedleGauge(cx, cy, r, title, valueText, normFrac, accent = PALETTE.emerald) {
    drawDialBase(cx, cy, r, title);
    const startA = Math.PI * 0.75, sweep = Math.PI * 1.5;
    ctx.save();
    ctx.strokeStyle = 'rgba(245, 239, 226, 0.25)'; ctx.lineWidth = 1.5;
    for (let i = 0; i <= 8; i++) {
      const a = startA + (sweep * i) / 8;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9)); ctx.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4)); ctx.stroke();
    }
    const angle = startA + sweep * clamp(normFrac, 0, 1);
    ctx.strokeStyle = accent; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(angle) * (r - 8), cy + Math.sin(angle) * (r - 8)); ctx.stroke();
    ctx.fillStyle = PALETTE.parchment; ctx.font = `700 10px ${FONT_MONO}`; ctx.textAlign = 'center';
    ctx.fillText(valueText, cx, cy - 6);
    ctx.restore();
  }

  function drawHeadingGauge(cx, cy, r, headingDeg) {
    drawDialBase(cx, cy, r, 'COMPASS');
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate((-headingDeg * Math.PI) / 180);
    ctx.strokeStyle = PALETTE.emerald; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(0, -r + 8); ctx.lineTo(5, 4); ctx.lineTo(-5, 4); ctx.closePath(); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = PALETTE.brass; ctx.font = `700 10px ${FONT_MONO}`; ctx.textAlign = 'center';
    ctx.fillText(`${String(Math.round(((headingDeg % 360) + 360) % 360)).padStart(3, '0')}°`, cx, cy + 4);
  }

  function drawAvionicsDeck(state, controls, mission, pilotImg) {
    const deckH = 122, deckTop = height - deckH, deckW = Math.min(1160, width - 24), deckX = (width - deckW) * 0.5;
    ctx.save();
    drawPanel(ctx, deckX, deckTop, deckW, deckH - 8, 10, PALETTE.slateDeck, PALETTE.brass, 1.6);

    const gaugeR = 38, gaugeY = deckTop + 56, startGX = deckX + 64, gapGX = 94;
    const airspeedKt = state?.airspeedKt ?? state?.speedKt ?? 140;
    const altitudeFt = state?.altitudeFt ?? 1200;
    const headingDeg = state?.headingDeg ?? 0;
    const throttle = state?.throttle ?? 0.72;
    const fuel = state?.fuel ?? 1.0;
    const gearOn = state?.gear ?? state?.gearDown ?? controls?.gear ?? false;
    const flapsOn = state?.flaps ?? ((state?.flapsLevel ?? 0) > 0 || Boolean(controls?.flaps));

    drawAttitudeGauge(startGX, gaugeY, gaugeR, state?.pitch ?? 0, state?.roll ?? 0);
    drawNeedleGauge(startGX + gapGX, gaugeY, gaugeR, 'AIRSPEED', `${Math.round(airspeedKt)}`, airspeedKt / 220);
    drawNeedleGauge(startGX + gapGX * 2, gaugeY, gaugeR, 'ALTITUDE', `${Math.round(altitudeFt)}`, (altitudeFt % 2000) / 2000);
    drawHeadingGauge(startGX + gapGX * 3, gaugeY, gaugeR, headingDeg);
    drawNeedleGauge(startGX + gapGX * 4, gaugeY, gaugeR, 'THR / FUEL', `${Math.round(throttle * 100)}%`, throttle, fuel < 0.2 ? PALETTE.vermilion : PALETTE.brass);

    const annX = startGX + gapGX * 4 + 62, annW = 86, annH = 21;
    const annunciators = [
      { label: 'GEAR', active: Boolean(gearOn), color: PALETTE.emerald },
      { label: 'FLAPS', active: Boolean(flapsOn), color: PALETTE.brass },
      { label: 'WEP', active: Boolean(state?.wep || controls?.wep), color: PALETTE.vermilion },
      { label: 'THERMAL', active: Boolean(state?.inThermal), color: PALETTE.emerald },
    ];
    annunciators.forEach((ann, i) => {
      const ax = annX + (i % 2) * (annW + 8), ay = deckTop + 26 + Math.floor(i / 2) * (annH + 10);
      const fill = !ann.active ? 'rgba(245, 239, 226, 0.04)' : ann.label === 'WEP' ? 'rgba(224, 83, 60, 0.22)' : ann.label === 'FLAPS' ? 'rgba(216, 166, 72, 0.2)' : 'rgba(78, 242, 180, 0.14)';
      drawPanel(ctx, ax, ay, annW, annH, 4, fill, ann.active ? ann.color : 'rgba(245, 239, 226, 0.18)', 1.2);
      ctx.fillStyle = ann.active ? ann.color : 'rgba(245, 239, 226, 0.42)';
      ctx.font = `700 10px ${FONT_MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(ann.label, ax + annW * 0.5, ay + annH * 0.5);
    });

    const barX = annX, barY = deckTop + 88, barW = annW * 2 + 8, integrity = clamp(state?.integrity ?? 1, 0, 1);
    ctx.fillStyle = 'rgba(245, 239, 226, 0.1)'; ctx.fillRect(barX, barY, barW, 6);
    ctx.fillStyle = integrity > 0.35 ? PALETTE.emerald : PALETTE.vermilion; ctx.fillRect(barX, barY, barW * integrity, 6);
    ctx.fillStyle = 'rgba(245, 239, 226, 0.72)'; ctx.font = `600 9px ${FONT_MONO}`; ctx.textAlign = 'left';
    ctx.fillText(`AIRFRAME ${Math.round(integrity * 100)}%`, barX, barY + 14);

    const radioX = barX + barW + 18, radioW = Math.max(200, deckX + deckW - radioX - 14);
    if (radioW >= 180) {
      drawPanel(ctx, radioX, deckTop + 14, radioW, deckH - 36, 7, 'rgba(10, 16, 23, 0.85)', PALETTE.brassDim, 1);
      const imgSize = 54, imgX = radioX + 10, imgY = deckTop + 26;
      if (pilotImg && pilotImg.complete && pilotImg.naturalWidth > 0) {
        ctx.save(); roundRectPath(ctx, imgX, imgY, imgSize, imgSize, 5); ctx.clip(); ctx.drawImage(pilotImg, imgX, imgY, imgSize, imgSize); ctx.restore();
      } else { ctx.fillStyle = '#1b2836'; ctx.fillRect(imgX, imgY, imgSize, imgSize); }
      drawPanel(ctx, imgX, imgY, imgSize, imgSize, 5, null, PALETTE.brass, 1);

      const textX = imgX + imgSize + 10, textMaxW = radioW - imgSize - 28;
      ctx.fillStyle = PALETTE.brass; ctx.font = `700 10px ${FONT_MONO}`; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText((mission?.radioSpeaker || 'CAPT. MIRA · SUNDIAL-1').toUpperCase(), textX, deckTop + 24);
      ctx.fillStyle = PALETTE.parchment; ctx.font = `400 11px ${FONT_SERIF}`;
      wrapText(ctx, mission?.radioMessage || 'Cleared for archipelago courier run. Keep airspeed above stall.', textX, deckTop + 42, textMaxW, 14, 3);
    }
    ctx.restore();
  }

  function wrapText(context, text, x, y, maxW, lineH, maxLines) {
    const words = String(text).split(/\s+/);
    let line = '', row = 0;
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (context.measureText(test).width > maxW && line) {
        context.fillText(line, x, y + row * lineH);
        if (++row >= maxLines) return;
        line = w;
      } else line = test;
    }
    if (line && row < maxLines) context.fillText(line, x, y + row * lineH);
  }

  function render({ state, controls, mission, cameraMode, projectedTarget, pilotImg, runways, getTerrainHeight }) {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const deckTop = height - 122;
    const headingDeg = state?.headingDeg ?? 0;

    if (cameraMode === 'cockpit') {
      drawCanopyFrame(deckTop, headingDeg);
    }

    const airspeedKt = state?.airspeedKt ?? state?.speedKt ?? 140;
    const altitudeFt = state?.altitudeFt ?? 1200;
    const vsiFpm = state?.vsiFpm ?? 0;

    drawCompassTape(headingDeg);
    drawTopBadges(mission);
    drawTacticalMinimap(state, mission, runways, getTerrainHeight);
    drawSpeedAndAltTapes(airspeedKt, altitudeFt, vsiFpm, deckTop);
    drawPitchLadderAndFpv(state?.pitch ?? 0, state?.roll ?? 0, deckTop);
    drawObjectiveMarker(projectedTarget, deckTop);

    if (airspeedKt < 58 && !(state?.onGround)) {
      drawPanel(ctx, width * 0.5 - 74, deckTop - 34, 148, 22, 4, 'rgba(224, 83, 60, 0.9)', null);
      ctx.fillStyle = PALETTE.parchment; ctx.font = `700 11px ${FONT_MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('STALL WARNING', width * 0.5, deckTop - 23);
    } else if (airspeedKt > 215) {
      drawPanel(ctx, width * 0.5 - 74, deckTop - 34, 148, 22, 4, 'rgba(216, 166, 72, 0.92)', null);
      ctx.fillStyle = PALETTE.slate; ctx.font = `700 11px ${FONT_MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('OVERSPEED', width * 0.5, deckTop - 23);
    }

    drawAvionicsDeck(state, controls, mission, pilotImg);

    ctx.restore();
  }

  return {
    render,
    resize,
  };
}
