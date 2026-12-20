export function createCockpitHud(el) {
const canvas = el;
const c = canvas.getContext('2d');
let W = 1280, H = 800, dpr = 2, mapCvs = null;
function resize() {
W = Math.max(320, window.innerWidth || 1280); H = Math.max(240, window.innerHeight || 800);
dpr = Math.max(2, window.devicePixelRatio || 2);
canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
}
resize();
function drawCanopyFrame(deckTop, hdg = 0) {
c.save(); const pW = 14, aH = 16;
c.fillStyle = P.olive; c.strokeStyle = P.oliveHi; c.lineWidth = 1.4;
for (const [x0, x1, x2] of [[0, pW * 1.4, pW], [W, W - pW * 1.4, W - pW]]) {
c.beginPath(); c.moveTo(x0, 0); c.lineTo(x1, 0); c.lineTo(x2, deckTop); c.lineTo(x0, deckTop); c.closePath(); c.fill(); c.stroke();
}
c.fillStyle = '#18201b'; c.fillRect(0, 0, W, aH); c.strokeStyle = P.oliveHi; ln(c, 0, aH, W, aH);
panel(c, W * 0.5 - 48, 1.5, 96, 13, 4, '#121915', P.brassDim, 1.1);
const mag = Math.round(((hdg % 360) + 360) % 360);
txt(c, `WET ${['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(mag / 45) % 8]} ${String(mag).padStart(3, '0')}°`, W * 0.5, 8.5, `700 9px ${FM}`, P.brass, 'center');
for (const rx of [pW * 0.55, W - pW * 0.55]) circ(c, rx, 8, 2, '#4c5b50');
c.restore();
}
function drawCompassTape(hdg) {
const tW = Math.min(340, W * 0.32), cx = W * 0.5, y = 32;
c.save();
panel(c, cx - tW * 0.5, y - 15, tW, 28, 5, 'rgba(16,25,35,0.76)', P.brassDim, 1);
c.beginPath(); c.rect(cx - tW * 0.5 + 4, y - 14, tW - 8, 26); c.clip();
const card = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
for (let d = Math.floor(hdg - 55); d <= Math.ceil(hdg + 55); d++) {
if (d % 5 !== 0) continue;
const n = ((d % 360) + 360) % 360, x = cx + (d - hdg) * 3.2, maj = n % 15 === 0;
c.strokeStyle = maj ? P.emerald : 'rgba(78,242,180,0.45)'; c.lineWidth = maj ? 1.5 : 1;
ln(c, x, y - 12, x, y - (maj ? 4 : 8));
if (card[n]) txt(c, card[n], x, y - 2, `700 11px ${FM}`, P.brass, 'center', 'top');
else if (n % 30 === 0) txt(c, String(n).padStart(3, '0'), x, y - 2, `700 11px ${FM}`, P.emerald, 'center', 'top');
}
c.restore();
panel(c, cx - 46, y + 15, 92, 20, 4, 'rgba(16,25,35,0.90)', P.emerald, 1.3);
txt(c, `HDG ${String(Math.round(((hdg % 360) + 360) % 360)).padStart(3, '0')}°`, cx, y + 25, `700 12px ${FM}`, P.emerald, 'center');
}
function bakeMap(getH) {
if (typeof document === 'undefined' || typeof getH !== 'function') return null;
const sz = 84, off = document.createElement('canvas'); off.width = off.height = sz;
const oc = off.getContext('2d'), img = oc.createImageData(sz, sz), d = img.data;
for (let py = 0; py < sz; py++) {
const wz = -2800 + ((py + 0.5) / sz) * 5600;
for (let px = 0; px < sz; px++) {
const h = getH(-2800 + ((px + 0.5) / sz) * 5600, wz);
const rgb = h < -14 ? [12, 37, 61] : h < 0 ? [28, 94, 122] : h < 10 ? [200, 176, 130] : h < 135 ? [46, 106, 58] : h < 230 ? [138, 146, 154] : [232, 240, 250];
const i = (py * sz + px) * 4; d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = 255;
}
}
oc.putImageData(img, 0, 0); return off;
}
function drawTopBadges(mission, isCockpit) {
const label = getTopObjectiveLabel(mission), sub = '[C] VIEW · [P] BRIEFING';
c.save(); c.font = `700 12px ${FM}`; const w1 = c.measureText(label).width;
c.font = `600 9px ${FM}`; const pw = Math.max(200, Math.max(w1, c.measureText(sub).width) + 26);
panel(c, 24, 24, pw, 42, 6, 'rgba(16,25,35,0.86)', P.brass, 1.3);
txt(c, label, 36, 38, `700 12px ${FM}`, P.brass);
txt(c, sub, 36, 54, `600 9px ${FM}`, 'rgba(245,239,226,0.70)');
if (isCockpit) {
const spk = (mission?.radioSpeaker || 'TOWER').toUpperCase();
const msg = String(mission?.radioMessage || 'Cleared for approach.');
const clrText = `${spk} · ${msg}`;
c.font = `600 9.5px ${FM}`;
const maxClrW = Math.min(340, Math.max(pw, W * 0.28));
let clipped = clrText;
while (c.measureText(clipped).width > maxClrW - 20 && clipped.length > 18) {
clipped = clipped.slice(0, -4) + '...';
}
panel(c, 24, 72, Math.max(pw, Math.min(maxClrW, c.measureText(clipped).width + 22)), 22, 5, 'rgba(12,19,27,0.84)', 'rgba(78,242,180,0.45)', 1);
txt(c, clipped, 34, 83, `600 9.5px ${FM}`, P.emerald);
}
c.restore();
}
function drawCockpitEyebrow(state, controls) {
const fuelPct = Math.round(state?.fuelPct ?? (state?.fuel ?? 1) * 100);
const flapsOn = Boolean(state?.flaps ?? ((state?.flapsLevel ?? 0) > 0 || controls?.flaps));
const gearOn = Boolean(state?.gear ?? state?.gearDown ?? controls?.gear);
const text = `FUEL ${fuelPct}% · FLAPS ${flapsOn ? 'FULL' : 'UP'} · GEAR ${gearOn ? 'DN' : 'UP'}`;
c.save();
c.font = `700 10px ${FM}`;
const pw = Math.max(220, c.measureText(text).width + 24);
const cx = W * 0.5, y = 74;
panel(c, cx - pw * 0.5, y, pw, 20, 5, 'rgba(12,19,27,0.82)', P.brassDim, 1.1);
txt(c, text, cx, y + 10, `700 10px ${FM}`, fuelPct <= 35 ? P.vermilion : gearOn ? P.emerald : P.brass, 'center');
c.restore();
}
function drawMinimap(state, mission, runways, getH) {
const cW = 140, cH = 156, cX = W - 160, cY = 18, fH = 22, fY = cY + cH - fH;
c.save(); panel(c, cX, cY, cW, cH, 7, 'rgba(12,19,27,0.90)', P.brass, 1.5);
const mS = 124, mX = cX + 8, mY = cY + 6, mCx = mX + 62, mCy = mY + 62;
const toR = (wx, wz) => ({ x: mX + ((wx + 2800) / 5600) * mS, y: mY + ((wz + 2800) / 5600) * mS });
if (!mapCvs && typeof getH === 'function') mapCvs = bakeMap(getH);
c.save(); rr(c, mX, mY, mS, mS, 4); c.clip();
if (mapCvs) c.drawImage(mapCvs, mX, mY, mS, mS); else { c.fillStyle = '#0c253d'; c.fillRect(mX, mY, mS, mS); }
circ(c, mCx, mCy, mS * 0.36, null, 'rgba(216,166,72,0.32)', 1);
txt(c, 'N', mCx, mY + 3, `700 8px ${FM}`, P.brass, 'center', 'top');
if (Array.isArray(runways)) {
for (const rwy of runways) {
const pt = toR(rwy.x ?? 0, rwy.z ?? 0), len = Math.max(9, ((rwy.length ?? rwy.lengthM ?? 500) / 5600) * mS);
c.save(); c.translate(pt.x, pt.y); c.rotate(rwy.headingRad ?? rwy.yaw ?? 0);
c.fillStyle = P.parchment; c.strokeStyle = P.brass; c.lineWidth = 1;
c.fillRect(-1.5, -len * 0.5, 3, len); c.strokeRect(-1.5, -len * 0.5, 3, len); c.restore();
const code = String(rwy.code || rwy.name || '').replace(/\D+/g, '').slice(-2);
if (code) txt(c, code, pt.x + 4, pt.y - 4, `700 8px ${FM}`, 'rgba(245,239,226,0.88)');
}
}
const rings = Array.isArray(mission?.rings) ? mission.rings : [], aIdx = mission?.activeRingIndex ?? 0;
if (rings.length > 1) {
c.save(); c.strokeStyle = 'rgba(92,225,230,0.48)'; c.lineWidth = 1; c.setLineDash([3, 3]); c.beginPath();
rings.forEach((r, i) => { const p = toR(r.x ?? 0, r.z ?? 0); i === 0 ? c.moveTo(p.x, p.y) : c.lineTo(p.x, p.y); });
c.stroke(); c.restore();
}
const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.006);
rings.forEach((r, i) => {
const p = toR(r.x ?? 0, r.z ?? 0), cl = Boolean(r.cleared) || i < aIdx;
if (i === aIdx && !cl) { circ(c, p.x, p.y, 4.2 + pulse * 2.2, null, P.brass, 1.6); circ(c, p.x, p.y, 2.2, P.brass); }
else if (cl) circ(c, p.x, p.y, 1.8, 'rgba(245,239,226,0.32)');
else circ(c, p.x, p.y, 2.5, null, '#5ce1e6', 1.2);
});
for (const dz of (Array.isArray(mission?.dropZones) ? mission.dropZones : [])) {
const p = toR(dz.x ?? 0, dz.z ?? 0);
c.fillStyle = dz.dropped ? 'rgba(78,242,180,0.35)' : P.emerald;
c.beginPath(); c.moveTo(p.x, p.y - 3.5); c.lineTo(p.x + 3.5, p.y); c.lineTo(p.x, p.y + 3.5); c.lineTo(p.x - 3.5, p.y); c.closePath(); c.fill();
}
const ac = toR(state?.x ?? 0, state?.z ?? 0);
c.save(); c.translate(clamp(ac.x, mX + 5, mX + mS - 5), clamp(ac.y, mY + 5, mY + mS - 5));
c.rotate(((state?.headingDeg ?? 0) * Math.PI) / 180);
c.fillStyle = P.emerald; c.strokeStyle = '#091118'; c.lineWidth = 1.2;
c.beginPath(); c.moveTo(0, -5.5); c.lineTo(4.2, 4.5); c.lineTo(0, 2.2); c.lineTo(-4.2, 4.5); c.closePath(); c.fill(); c.stroke();
c.restore(); c.restore();
c.strokeStyle = P.brassDim; c.lineWidth = 1; ln(c, cX + 4, fY, cX + cW - 4, fY);
const wDir = Math.round(state?.windDirDeg ?? mission?.sortie?.windDirDeg ?? 240);
const wKt = Math.round(state?.windSpeedKt ?? state?.windKt ?? mission?.sortie?.windKt ?? 6);
txt(c, `WIND ${String(wDir).padStart(3, '0')}° · ${wKt} KT`, cX + cW * 0.5, fY + fH * 0.5 + 0.5, `700 10px ${FM}`, P.parchment, 'center');
c.restore();
}
function drawTapes(spd, alt, vsi, dTop) {
const midY = (dTop + 68) * 0.5, tH = Math.min(210, Math.max(120, dTop - 165)), topY = midY - tH * 0.5, sx = 30, ax = W - 96;
const drawTape = (x, val, step, maj, scale, align, tx) => {
c.save(); panel(c, x, topY, 66, tH, 4, 'rgba(16,25,35,0.66)', 'rgba(78,242,180,0.34)', 1);
c.beginPath(); c.rect(x + 1, topY + 2, 64, tH - 4); c.clip();
const span = step * 5;
for (let v = Math.floor((val - span) / step) * step; v <= Math.ceil((val + span) / step) * step; v += step) {
if (v < 0) continue;
const y = midY - (v - val) * scale;
c.strokeStyle = 'rgba(78,242,180,0.52)'; ln(c, align === 'left' ? x + 52 : x + 2, y, align === 'left' ? x + 64 : x + 14, y);
if (v % maj === 0) txt(c, String(v), x + tx, y, `700 11px ${FM}`, 'rgba(245,239,226,0.86)', align);
}
c.restore();
};
drawTape(sx, spd, 10, 20, 2.4, 'left', 8);
panel(c, sx - 4, midY - 14, 92, 28, 4, 'rgba(16,25,35,0.94)', P.emerald, 1.4);
txt(c, `SPD ${Math.round(spd)} KT`, sx + 42, midY, `700 12px ${FM}`, P.emerald, 'center');
drawTape(ax, alt, 100, 200, 0.22, 'right', 58);
panel(c, ax - 24, midY - 14, 98, 28, 4, 'rgba(16,25,35,0.94)', P.emerald, 1.4);
txt(c, `ALT ${Math.round(alt).toLocaleString('en-US')}`, ax + 25, midY, `700 12px ${FM}`, P.emerald, 'center');
panel(c, ax - 24, midY + 18, 98, 21, 4, 'rgba(16,25,35,0.90)', vsi < -600 ? P.vermilion : P.brassDim, 1);
txt(c, `VSI ${vsi >= 0 ? '+' : ''}${Math.round(vsi)}`, ax + 25, midY + 28.5, `700 11px ${FM}`, vsi < -600 ? P.vermilion : P.parchment, 'center');
}
function drawPitchFpv(pitchRad, rollRad, deckTop, isCockpit) {
const cx = W * 0.5, cy = isCockpit ? H * 0.43 : (deckTop + 40) * 0.48, pDeg = (pitchRad * 180) / Math.PI;
c.save(); c.beginPath(); c.rect(cx - 170, cy - 118, 340, 236); c.clip();
c.translate(cx, cy); c.rotate(-rollRad); c.strokeStyle = 'rgba(78,242,180,0.68)'; c.lineWidth = 1.3;
for (let deg = -30; deg <= 30; deg += 10) {
const y = (pDeg - deg) * 4.5; if (Math.abs(y) > 112) continue;
if (deg === 0) { ln(c, -88, y, -28, y); ln(c, 28, y, 88, y); }
else {
c.setLineDash(deg < 0 ? [5, 4] : []); const tk = deg > 0 ? 6 : -6;
c.beginPath(); c.moveTo(-54, y); c.lineTo(-20, y); c.lineTo(-20, y + tk);
c.moveTo(54, y); c.lineTo(20, y); c.lineTo(20, y + tk); c.stroke(); c.setLineDash([]);
txt(c, String(deg), -58, y + 3, `700 11px ${FM}`, 'rgba(78,242,180,0.88)', 'right', 'alphabetic');
txt(c, String(deg), 58, y + 3, `700 11px ${FM}`, 'rgba(78,242,180,0.88)', 'left', 'alphabetic');
}
}
c.restore();
c.save(); circ(c, cx, cy, 8, null, P.emerald, 1.6);
ln(c, cx - 18, cy, cx - 8, cy); ln(c, cx + 8, cy, cx + 18, cy); ln(c, cx, cy - 14, cx, cy - 8);
c.restore();
}
function drawObjMarker(t, deckTop) {
if (!t) return;
const dStr = `◆ ${Math.round(t.distanceM)}m`;
c.save();
if (t.visible && t.y < deckTop - 16) {
c.translate(t.x, t.y); c.strokeStyle = P.brass; c.fillStyle = 'rgba(216,166,72,0.16)'; c.lineWidth = 1.8;
c.beginPath(); c.moveTo(0, -11); c.lineTo(11, 0); c.lineTo(0, 11); c.lineTo(-11, 0); c.closePath(); c.fill(); c.stroke();
txt(c, dStr, 0, 24, `700 11px ${FM}`, P.brass, 'center', 'alphabetic');
if (t.label) txt(c, t.label, 0, -17, `600 10px ${FU}`, P.parchment, 'center', 'alphabetic');
} else {
c.translate(clamp(t.x, 44, W - 44), clamp(t.y, 72, deckTop - 28));
txt(c, dStr, 0, 0, `700 11px ${FM}`, P.vermilion, 'center', 'alphabetic');
}
c.restore();
}
function drawDialBase(cx, cy, r, title) {
circ(c, cx, cy, r, '#0c131b', P.brass, 2.1);
circ(c, cx, cy, r - 3, null, 'rgba(245,239,226,0.14)', 1);
txt(c, title, cx, cy + r * 0.56, `700 7.5px ${FM}`, 'rgba(245,239,226,0.72)', 'center', 'alphabetic');
}
function drawAttDial(cx, cy, r, pitchRad, rollRad) {
drawDialBase(cx, cy, r, 'ATT');
c.save(); c.beginPath(); c.arc(cx, cy, r - 4, 0, TAU); c.clip();
c.translate(cx, cy); c.rotate(-rollRad);
const pPx = clamp(pitchRad * 28, -r * 0.7, r * 0.7);
c.fillStyle = '#244b66'; c.fillRect(-r, -r * 2 + pPx, r * 2, r * 2);
c.fillStyle = '#5a3e28'; c.fillRect(-r, pPx, r * 2, r * 2);
c.strokeStyle = P.parchment; c.lineWidth = 1.3; ln(c, -r, pPx, r, pPx);
c.restore();
c.strokeStyle = P.brass; c.lineWidth = 1.8;
c.beginPath(); c.moveTo(cx - 11, cy); c.lineTo(cx - 3, cy); c.lineTo(cx, cy + 3); c.lineTo(cx + 3, cy); c.lineTo(cx + 11, cy); c.stroke();
}
function drawNeedleDial(cx, cy, r, title, val, norm, acc = P.emerald) {
drawDialBase(cx, cy, r, title);
const sA = Math.PI * 0.75, sw = Math.PI * 1.5;
c.save(); c.strokeStyle = 'rgba(245,239,226,0.25)'; c.lineWidth = 1.3;
for (let i = 0; i <= 8; i++) { const a = sA + (sw * i) / 8; ln(c, cx + Math.cos(a) * (r - 8), cy + Math.sin(a) * (r - 8), cx + Math.cos(a) * (r - 3.5), cy + Math.sin(a) * (r - 3.5)); }
const ang = sA + sw * clamp(norm, 0, 1);
c.strokeStyle = acc; c.lineWidth = 2; ln(c, cx, cy, cx + Math.cos(ang) * (r - 7), cy + Math.sin(ang) * (r - 7));
txt(c, val, cx, cy - 4, `700 10px ${FM}`, P.parchment, 'center', 'alphabetic');
c.restore();
}
function drawHdgDial(cx, cy, r, hdg) {
drawDialBase(cx, cy, r, 'HDG');
c.save(); c.translate(cx, cy); c.rotate((-hdg * Math.PI) / 180);
c.strokeStyle = P.emerald; c.lineWidth = 1.6;
c.beginPath(); c.moveTo(0, -r + 7); c.lineTo(4.5, 3); c.lineTo(-4.5, 3); c.closePath(); c.stroke();
c.restore();
txt(c, `${String(Math.round(((hdg % 360) + 360) % 360)).padStart(3, '0')}°`, cx, cy + 4, `700 10px ${FM}`, P.brass, 'center', 'alphabetic');
}
function drawRadio(rx, ry, rw, rh, mission, pilotImg) {
panel(c, rx, ry, rw, rh, 7, 'rgba(10,16,23,0.88)', P.brassDim, 1);
const sz = Math.min(46, rh - 14), ix = rx + 9, iy = ry + (rh - sz) * 0.5;
if (pilotImg?.complete && pilotImg.naturalWidth > 0) {
c.save(); rr(c, ix, iy, sz, sz, 5); c.clip(); c.drawImage(pilotImg, ix, iy, sz, sz); c.restore();
} else { c.fillStyle = '#1b2836'; c.fillRect(ix, iy, sz, sz); }
panel(c, ix, iy, sz, sz, 5, null, P.brass, 1);
const tx = ix + sz + 10, maxW = rw - sz - 26;
txt(c, (mission?.radioSpeaker || 'CAPT. MIRA · SUNDIAL-1').toUpperCase(), tx, ry + 8, `700 10px ${FM}`, P.brass, 'left', 'top');
c.fillStyle = P.parchment; c.font = `400 11px ${FS}`;
let line = '', row = 0;
for (const w of String(mission?.radioMessage || 'Cleared for archipelago courier run.').split(/\s+/)) {
const t = line ? `${line} ${w}` : w;
if (c.measureText(t).width > maxW && line) { c.fillText(line, tx, ry + 23 + row * 13); if (++row >= 3) return; line = w; }
else line = t;
}
if (line && row < 3) c.fillText(line, tx, ry + 23 + row * 13);
}
function drawTelemetryCallout(state, mission, dTop) {
const fuelPct = Math.round(state?.fuelPct ?? 100);
const spd = state?.airspeedKt ?? state?.speedKt ?? 140;
let label = null, border = P.brass, fg = P.emerald, bg = 'rgba(13,21,30,0.86)';
if (state?.landingCallout || mission?.landingCallout) {
label = state?.landingCallout || mission?.landingCallout;
if (/LOW|FUEL/.test(label) && !/GRADE/.test(label)) { border = P.brass; fg = P.brass; }
else if (/GRADE/.test(label)) { border = P.emerald; fg = P.emerald; }
} else if (state?.onGround && state?.landedRunwayId) {
label = `TOUCHDOWN · ${state.touchdownFpm ?? 0} FPM · ${String(state.landedRunwayId).toUpperCase()}`;
border = P.emerald;
} else if (fuelPct <= 25 && (state?.windKt ?? 0) >= 18 && !state?.onGround) {
label = `FUEL ${fuelPct}% LOW · HULL ${Math.round(state?.integrityPct ?? 82)}% · XWIND ${Math.round(state?.windKt ?? 22)} KT`;
border = P.brass; fg = P.brass;
} else if (!state?.onGround && (state?.aglFt ?? 999) < 85 && state?.gearDown && (state?.flapsLevel ?? 0) > 0) {
label = `STABILIZED FLARE · ${Math.round(state?.vsiFpm ?? -135)} FPM · XWIND ${Math.round(state?.windKt ?? 9)} KT`;
} else if (mission?.events?.supplyDropped || (mission?.sortie?.id === 'cragwatch-drop' && (mission?.dropsRemaining ?? 2) < (mission?.dropZones?.length ?? 2))) {
label = `SUPPLY CRATE AWAY · FUEL ${fuelPct}%`;
fg = P.brass;
} else if (fuelPct <= 40 && !state?.onGround) {
label = `FUEL ${fuelPct}% · MANAGE THROTTLE`;
fg = P.brass;
}
if (state?.stallWarn && !state?.onGround && spd < 50) {
label = 'STALL WARNING'; border = P.vermilion; fg = P.parchment; bg = 'rgba(224,83,60,0.90)';
} else if (state?.overspeedWarn || spd > 215) {
label = 'OVERSPEED'; border = P.brass; fg = P.slate; bg = 'rgba(216,166,72,0.92)';
}
if (!label) return;
c.save();
c.font = `700 11px ${FM}`;
const pw = Math.max(168, c.measureText(label).width + 28);
panel(c, W * 0.5 - pw * 0.5, dTop - 32, pw, 23, 5, bg, border, 1.3);
txt(c, label, W * 0.5, dTop - 20.5, `700 11px ${FM}`, fg, 'center');
c.restore();
}
function drawDeck(state, controls, mission, pilotImg) {
const gearOn = Boolean(state?.gear ?? state?.gearDown ?? controls?.gear);
const flapsOn = Boolean(state?.flaps ?? ((state?.flapsLevel ?? 0) > 0 || controls?.flaps));
const fuelPct = Math.round(state?.fuelPct ?? (state?.fuel ?? 1) * 100);
const integ = clamp(state?.integrity ?? (state?.integrityPct ?? 100) / 100, 0, 1);
const dH = 92, dTop = H - dH, dW = Math.min(1040, W - 32), dX = (W - dW) * 0.5;
c.save(); panel(c, dX, dTop, dW, dH - 8, 9, P.slateDeck, P.brass, 1.5);
const cmp = dW < 840, r = cmp ? 27 : 31, gy = dTop + 42, gx0 = dX + (cmp ? 42 : 50), gap = cmp ? 64 : 76;
const spd = state?.airspeedKt ?? state?.speedKt ?? 140, alt = state?.altitudeFt ?? 1200, thr = state?.throttle ?? 0.72;
drawAttDial(gx0, gy, r, state?.pitch ?? 0, state?.roll ?? 0);
drawNeedleDial(gx0 + gap, gy, r, 'IAS', `${Math.round(spd)}`, spd / 220);
drawNeedleDial(gx0 + gap * 2, gy, r, 'ALT', `${Math.round(alt)}`, (alt % 2000) / 2000);
drawHdgDial(gx0 + gap * 3, gy, r, state?.headingDeg ?? 0);
drawNeedleDial(gx0 + gap * 4, gy, r, 'FUEL/THR', `${fuelPct}%`, thr, fuelPct <= 40 ? P.vermilion : P.brass);
const annX = gx0 + gap * 4 + (cmp ? 40 : 48), annW = cmp ? 66 : 74, annH = 19;
[
{ l: 'GEAR', on: gearOn, c: P.emerald, bg: 'rgba(78,242,180,0.14)' },
{ l: 'FLAPS', on: flapsOn, c: P.brass, bg: 'rgba(216,166,72,0.20)' },
{ l: 'WEP', on: Boolean(state?.wep || controls?.wep), c: P.vermilion, bg: 'rgba(224,83,60,0.24)' },
{ l: 'THERM', on: Boolean(state?.inThermal), c: P.emerald, bg: 'rgba(78,242,180,0.14)' },
].forEach((a, i) => {
const ax = annX + (i % 2) * (annW + 6), ay = dTop + 12 + Math.floor(i / 2) * (annH + 6);
panel(c, ax, ay, annW, annH, 4, a.on ? a.bg : 'rgba(245,239,226,0.04)', a.on ? a.c : 'rgba(245,239,226,0.18)', 1.1);
txt(c, a.l, ax + annW * 0.5, ay + annH * 0.5, `700 9.5px ${FM}`, a.on ? a.c : 'rgba(245,239,226,0.45)', 'center');
});
const bW = annW * 2 + 6, bY = dTop + 62;
c.fillStyle = 'rgba(245,239,226,0.12)'; c.fillRect(annX, bY, bW, 5);
c.fillStyle = integ > 0.35 ? P.emerald : P.vermilion; c.fillRect(annX, bY, bW * integ, 5);
txt(c, `AIRFRAME ${Math.round(integ * 100)}%`, annX, bY + 7, `700 9px ${FM}`, 'rgba(245,239,226,0.78)', 'left', 'top');
const rX = annX + bW + 14, rW = dX + dW - rX - 10;
if (rW >= 165) drawRadio(rX, dTop + 10, rW, dH - 28, mission, pilotImg);
c.restore();
}
function render({ state, controls, mission, cameraMode, projectedTarget, pilotImg, runways, getTerrainHeight }) {
c.save(); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
const isCockpit = cameraMode === 'cockpit';
const dTop = isCockpit ? Math.round(H * 0.68) : H - 92;
const hdg = state?.headingDeg ?? 0, spd = state?.airspeedKt ?? state?.speedKt ?? 140;
if (isCockpit) drawCanopyFrame(H, hdg);
drawCompassTape(hdg);
drawTopBadges(mission, isCockpit);
if (isCockpit) drawCockpitEyebrow(state, controls);
drawMinimap(state, mission, runways, getTerrainHeight);
drawTapes(spd, state?.altitudeFt ?? 1200, state?.vsiFpm ?? 0, dTop);
drawPitchFpv(state?.pitch ?? 0, state?.roll ?? 0, dTop, isCockpit);
if (isCockpit) drawIlsGuidance(state, mission, runways);
drawObjMarker(projectedTarget, dTop);
if (!isCockpit) {
drawTelemetryCallout(state, mission, dTop);
drawDeck(state, controls, mission, pilotImg);
}
c.restore();
}
function drawIlsGuidance(state, mission, runways) {
const rId = mission?.sortie?.targetRunwayId || 'cragwatch';
const rwy = (Array.isArray(runways) ? runways : []).find((r) => r.id === rId);
if (!rwy || !state) return;
const yaw = rwy.headingRad ?? ((rwy.headingDeg ?? 140) * Math.PI) / 180;
const fx = Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = Math.sin(yaw);
const len = rwy.lengthM ?? rwy.length ?? 480;
const tx = rwy.x - fx * len * 0.5, tz = rwy.z - fz * len * 0.5;
const dx = state.x - tx, dz = state.z - tz;
const dist = Math.max(40, -(dx * fx + dz * fz));
const latDeg = Math.atan2(dx * rx + dz * rz, dist) * (180 / Math.PI);
const gsDeg = Math.atan2((state.y ?? rwy.elevationM ?? 158) - (rwy.elevationM ?? rwy.y ?? 158), dist) * (180 / Math.PI);
const locNorm = clamp(latDeg / 2.5, -1, 1);
const gsNorm = clamp((gsDeg - 3.0) / 0.7, -1, 1);
const cx = W * 0.5, cy = H * 0.43, locY = cy + 92, gsX = cx + 118;
c.save();
panel(c, cx - 54, locY - 12, 108, 20, 4, 'rgba(12,19,27,0.72)', P.brassDim, 1);
for (const s of [-2, -1, 1, 2]) circ(c, cx + s * 20, locY - 2, 2, null, 'rgba(245,239,226,0.55)', 1);
const lx = cx + locNorm * 40;
c.strokeStyle = P.emerald; c.lineWidth = 1.6; ln(c, lx, locY - 10, lx, locY + 6);
c.fillStyle = Math.abs(locNorm) < 0.25 ? P.emerald : P.brass;
c.beginPath(); c.moveTo(lx, locY - 7); c.lineTo(lx + 5, locY - 2); c.lineTo(lx, locY + 3); c.lineTo(lx - 5, locY - 2); c.closePath(); c.fill();
panel(c, gsX - 10, cy - 52, 20, 104, 4, 'rgba(12,19,27,0.72)', P.brassDim, 1);
for (const s of [-2, -1, 1, 2]) circ(c, gsX, cy + s * 20, 2, null, 'rgba(245,239,226,0.55)', 1);
const gy = cy + gsNorm * 40;
c.strokeStyle = P.emerald; c.lineWidth = 1.6; ln(c, gsX - 8, gy, gsX + 8, gy);
c.fillStyle = Math.abs(gsNorm) < 0.25 ? P.emerald : P.brass;
c.beginPath(); c.moveTo(gsX, gy - 5); c.lineTo(gsX + 5, gy); c.lineTo(gsX, gy + 5); c.lineTo(gsX - 5, gy); c.closePath(); c.fill();
txt(c, `ILS ${String(rwy.id || '14').toUpperCase()} · 3.0°`, cx, locY + 16, `700 9px ${FM}`, P.emerald, 'center');
c.restore();
}
return { render, resize };
}
const P = {
brass: '#d8a648', brassDim: 'rgba(216,166,72,0.42)', emerald: '#4ef2b4',
vermilion: '#e0533c', parchment: '#f5efe2', slate: '#101923',
slateDeck: 'rgba(13,21,30,0.90)', olive: '#1f2922', oliveHi: '#36453a',
};
const FM = "'Consolas','SFMono-Regular',ui-monospace,monospace";
const FU = "'Segoe UI',system-ui,sans-serif";
const FS = "Georgia,'Palatino Linotype',serif";
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
function rr(c, x, y, w, h, r) {
const k = Math.min(r, w * 0.5, h * 0.5);
c.beginPath(); c.moveTo(x + k, y); c.lineTo(x + w - k, y);
c.quadraticCurveTo(x + w, y, x + w, y + k); c.lineTo(x + w, y + h - k);
c.quadraticCurveTo(x + w, y + h, x + w - k, y + h); c.lineTo(x + k, y + h);
c.quadraticCurveTo(x, y + h, x, y + h - k); c.lineTo(x, y + k);
c.quadraticCurveTo(x, y, x + k, y); c.closePath();
}
function panel(c, x, y, w, h, r, fill, stroke, lw = 1.2) {
rr(c, x, y, w, h, r);
if (fill) { c.fillStyle = fill; c.fill(); }
if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}
function txt(c, s, x, y, font, fill, align = 'left', base = 'middle') {
c.font = font; c.fillStyle = fill; c.textAlign = align; c.textBaseline = base; c.fillText(s, x, y);
}
function ln(c, x1, y1, x2, y2) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
function circ(c, x, y, r, fill, stroke, lw = 1) {
c.beginPath(); c.arc(x, y, r, 0, TAU);
if (fill) { c.fillStyle = fill; c.fill(); }
if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}
function getTopObjectiveLabel(m) {
const s = m?.sortie, rings = m?.rings || [], idx = m?.activeRingIndex ?? 0;
if (!s) return m?.sortieLabel ? `${m.sortieLabel} · ${m.progressLabel || 'RING 1/6'}` : 'SUNDIAL WING';
if (s.id === 'halcyon-mail') return idx >= rings.length ? 'FINAL APPROACH · RWY 14' : `HALCYON MAIL · RING ${idx + 1}/${rings.length || 6}`;
if (s.id === 'cragwatch-drop') {
const dzs = m?.dropZones || [];
if ((m?.dropsRemaining ?? 0) > 0 && dzs.length > 0 && idx > 1) return `GORGE RESCUE · DROP ${Math.min(dzs.length - m.dropsRemaining + 1, dzs.length)}/${dzs.length}`;
return idx >= rings.length ? 'FINAL APPROACH · RWY 36' : `GORGE RESCUE · RING ${idx + 1}/${rings.length || 4}`;
}
if (s.id === 'solstice-thermal') return idx >= rings.length ? 'SOLSTICE ATOLL · RWY 36' : `SOLSTICE ATOLL · RING ${idx + 1}/${rings.length || 5}`;
return `${s.code || 'SORTIE'} · RING ${Math.min(idx + 1, rings.length)}/${rings.length}`;
}
