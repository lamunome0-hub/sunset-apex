// Everything you see: the circuit, the cars, the smoke and sparks, the
// HUD, the menus and the results table. All drawing is plain canvas 2D,
// no images, so the game renders the same on any machine.

import { TRACKS, buildTrack, TRACK_HALF_WIDTH } from './track.js';
import { CARS } from './car.js';
import { CAR_LENGTH, CAR_WIDTH } from './car.js';
import { TOTAL_LAPS, formatTime, playerStanding } from './race.js';
import { makeRng } from './random.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

const FONT = 'Arial, sans-serif';

// ---- layout shared with main.js for click handling ----
export const MENU_RECTS = {
  start: { x: 490, y: 606, w: 300, h: 56 },
  cars: [0, 1, 2].map((i) => ({ x: 130 + i * 350, y: 218, w: 320, h: 168 })),
  tracks: [0, 1].map((i) => ({ x: 130 + i * 525, y: 418, w: 495, h: 150 })),
};
export const RESULTS_RECTS = {
  again: { x: 390, y: 586, w: 220, h: 52 },
  setup: { x: 670, y: 586, w: 220, h: 52 },
};

let grassPattern = null;
function getGrassPattern(ctx) {
  if (grassPattern) return grassPattern;
  const tile = document.createElement('canvas');
  tile.width = 256;
  tile.height = 256;
  const t = tile.getContext('2d');
  t.fillStyle = '#4f7a37';
  t.fillRect(0, 0, 256, 256);
  const rng = makeRng(99);
  for (let i = 0; i < 260; i += 1) {
    const g = rng.range(0.9, 1.12);
    t.fillStyle = `rgb(${Math.round(79 * g)}, ${Math.round(122 * g)}, ${Math.round(55 * g)})`;
    t.beginPath();
    t.arc(rng.range(0, 256), rng.range(0, 256), rng.range(3, 14), 0, Math.PI * 2);
    t.fill();
  }
  grassPattern = ctx.createPattern(tile, 'repeat');
  return grassPattern;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

function text(ctx, str, x, y, size, color, weight, align) {
  ctx.font = `${weight || 700} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

// ---- the circuit ----

function drawTrack(ctx, track) {
  const s = track.samples;
  const n = track.count;
  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(s[0].x, s[0].y);
    for (let i = 1; i < n; i += 1) ctx.lineTo(s[i].x, s[i].y);
    ctx.closePath();
  };
  // Shoulder, then asphalt.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  trace();
  ctx.strokeStyle = '#2f333d';
  ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 10;
  ctx.stroke();
  trace();
  ctx.strokeStyle = '#3d414d';
  ctx.lineWidth = TRACK_HALF_WIDTH * 2;
  ctx.stroke();
  // Kerbs: alternating red and white quads along both edges.
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < n; i += 3) {
      const a = s[i];
      const b = s[(i + 3) % n];
      const w = TRACK_HALF_WIDTH;
      ctx.fillStyle = (Math.floor(i / 3) % 2 === 0) ? '#d64545' : '#f2f2f2';
      ctx.beginPath();
      ctx.moveTo(a.x + a.nx * side * w, a.y + a.ny * side * w);
      ctx.lineTo(b.x + b.nx * side * w, b.y + b.ny * side * w);
      ctx.lineTo(b.x + b.nx * side * (w + 9), b.y + b.ny * side * (w + 9));
      ctx.lineTo(a.x + a.nx * side * (w + 9), a.y + a.ny * side * (w + 9));
      ctx.closePath();
      ctx.fill();
    }
  }
  // Centre dashes.
  trace();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 38]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Start / finish line: a chequered band across the road at sample 0.
  const s0 = s[0];
  const cols = 8;
  const rows = 2;
  const cellW = (TRACK_HALF_WIDTH * 2) / cols;
  const cellL = 9;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const along = (r - 1) * cellL;
      const across = -TRACK_HALF_WIDTH + c * cellW;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f5f5';
      ctx.beginPath();
      const cx = s0.x + s0.tx * along + s0.nx * across;
      const cy = s0.y + s0.ty * along + s0.ny * across;
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + s0.tx * cellL, cy + s0.ty * cellL);
      ctx.lineTo(cx + s0.tx * cellL + s0.nx * cellW, cy + s0.ty * cellL + s0.ny * cellW);
      ctx.lineTo(cx + s0.nx * cellW, cy + s0.ny * cellW);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawDecor(ctx, track) {
  const d = track.decor;
  // Grandstand beside the start straight.
  ctx.save();
  ctx.translate(d.grandstand.x, d.grandstand.y);
  ctx.rotate(d.grandstand.angle);
  ctx.fillStyle = '#5b6b8c';
  rr(ctx, -90, -26, 180, 52, 6);
  ctx.fill();
  ctx.fillStyle = '#e8e4d8';
  for (let i = 0; i < 6; i += 1) ctx.fillRect(-82 + i * 30, -18, 20, 36);
  ctx.fillStyle = '#37415c';
  ctx.fillRect(-90, -32, 180, 10);
  ctx.restore();
  // Tyre stacks guarding the sharp corners.
  for (const t of d.tyres) {
    ctx.fillStyle = '#1c1e24';
    ctx.beginPath();
    ctx.arc(t.x, t.y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6b7280';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Bushes, then trees (trunk dot, dark canopy, lit top).
  for (const b of d.bushes) {
    ctx.fillStyle = '#3f6b2e';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const t of d.trees) {
    ctx.fillStyle = '#2c5223';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(96, 150, 66, ${0.55 * t.shade})`;
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.2, t.y - t.r * 0.25, t.r * 0.62, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---- cars ----

function drawCarShape(ctx, def, number) {
  const L = CAR_LENGTH;
  const W = CAR_WIDTH;
  ctx.fillStyle = def.dark;
  // Rear wing.
  ctx.fillRect(-L / 2 - 4, -W / 2 - 2, 5, W + 4);
  ctx.fillStyle = def.color;
  ctx.beginPath();
  if (def.shape === 'wedge') {
    ctx.moveTo(L / 2 + 2, 0);
    ctx.lineTo(L / 2 - 8, -W / 2 + 1);
    ctx.lineTo(-L / 2 + 8, -W / 2);
    ctx.lineTo(-L / 2, -W / 2 + 3);
    ctx.lineTo(-L / 2, W / 2 - 3);
    ctx.lineTo(-L / 2 + 8, W / 2);
    ctx.lineTo(L / 2 - 8, W / 2 - 1);
  } else if (def.shape === 'longnose') {
    ctx.moveTo(L / 2 + 4, 0);
    ctx.lineTo(L / 2 - 4, -W / 2 + 2);
    ctx.lineTo(-L / 2 + 10, -W / 2);
    ctx.lineTo(-L / 2, -W / 2 + 4);
    ctx.lineTo(-L / 2, W / 2 - 4);
    ctx.lineTo(-L / 2 + 10, W / 2);
    ctx.lineTo(L / 2 - 4, W / 2 - 2);
  } else {
    // Boxy: a rounded slab with a visible roof.
    ctx.moveTo(L / 2 - 2, -W / 2 + 2);
    ctx.lineTo(L / 2 - 2, W / 2 - 2);
    ctx.lineTo(-L / 2 + 2, W / 2 - 2);
    ctx.lineTo(-L / 2 + 2, -W / 2 + 2);
  }
  ctx.closePath();
  ctx.fill();
  // Cabin and windshield.
  ctx.fillStyle = '#20242e';
  if (def.shape === 'boxy') {
    rr(ctx, -8, -W / 2 + 3, 16, W - 6, 3);
    ctx.fill();
    ctx.fillStyle = def.accent;
    ctx.fillRect(-8, -2, 16, 4);
  } else {
    ctx.beginPath();
    ctx.moveTo(2, -W / 2 + 4);
    ctx.lineTo(8, 0);
    ctx.lineTo(2, W / 2 - 4);
    ctx.lineTo(-8, W / 2 - 4);
    ctx.lineTo(-8, -W / 2 + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = def.accent;
    ctx.fillRect(-8, -2, 10, 4);
  }
  // Headlights and number roundel.
  ctx.fillStyle = '#fff8d6';
  ctx.fillRect(L / 2 - 3, -W / 2 + 3, 3, 3);
  ctx.fillRect(L / 2 - 3, W / 2 - 6, 3, 3);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-1, 0, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111111';
  ctx.font = `700 8px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(number), -1, 0.5);
}

function drawCar(ctx, car, number, isPlayer, braking, time) {
  // Shadow.
  ctx.save();
  ctx.translate(car.x, car.y + 3);
  ctx.rotate(car.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(0, 0, CAR_LENGTH / 2 + 2, CAR_WIDTH / 2 + 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Wheels: the fronts turn with the steering.
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  ctx.fillStyle = '#14161c';
  for (const [wx, wy, front] of [[11, -9, true], [11, 9, true], [-11, -9, false], [-11, 9, false]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(car.steerVis * 0.38);
    ctx.fillRect(-4, -2.5, 8, 5);
    ctx.restore();
  }
  drawCarShape(ctx, car.def, number);
  if (braking) {
    ctx.fillStyle = '#ff2e2e';
    ctx.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 + 2, 3, 4);
    ctx.fillRect(-CAR_LENGTH / 2 - 2, CAR_WIDTH / 2 - 6, 3, 4);
  }
  ctx.restore();
  // The player's marker: a small amber chevron floating over the car.
  if (isPlayer) {
    const bob = Math.sin(time * 4) * 2;
    ctx.fillStyle = '#ffb703';
    ctx.beginPath();
    ctx.moveTo(car.x, car.y - 34 + bob);
    ctx.lineTo(car.x - 7, car.y - 44 + bob);
    ctx.lineTo(car.x + 7, car.y - 44 + bob);
    ctx.closePath();
    ctx.fill();
  }
}

// ---- HUD ----

function drawHud(ctx, race) {
  const standing = playerStanding(race);
  const speedKmh = Math.round(Math.abs(race.player.speed) * 0.32);
  // Top bar.
  ctx.fillStyle = 'rgba(12, 16, 26, 0.78)';
  rr(ctx, 16, 12, VIEW_W - 32, 56, 12);
  ctx.fill();
  text(ctx, `LAP ${standing.lap}/${TOTAL_LAPS}`, 36, 41, 26, '#ffffff', 800);
  const posColor = standing.position === 1 ? '#ffd166' : '#ffffff';
  text(ctx, `POS ${standing.position}/${standing.total}`, 190, 41, 26, posColor, 800);
  text(ctx, formatTime(race.time), 640, 41, 26, '#ffffff', 700, 'center');
  text(ctx, `BEST ${formatTime(race.player.bestLap)}`, 1244, 41, 20, '#c8d0e0', 600, 'right');
  // Speed, bottom right.
  ctx.fillStyle = 'rgba(12, 16, 26, 0.78)';
  rr(ctx, VIEW_W - 218, VIEW_H - 92, 202, 76, 12);
  ctx.fill();
  text(ctx, String(speedKmh), VIEW_W - 92, VIEW_H - 62, 40, '#ffffff', 800, 'right');
  text(ctx, 'km/h', VIEW_W - 34, VIEW_H - 48, 16, '#c8d0e0', 600, 'right');
  const ratio = Math.min(1, Math.abs(race.player.speed) / race.player.def.topSpeed);
  ctx.fillStyle = '#2a3040';
  rr(ctx, VIEW_W - 202, VIEW_H - 28, 170, 8, 4);
  ctx.fill();
  ctx.fillStyle = ratio > 0.85 ? '#ff5d5d' : '#ffb703';
  rr(ctx, VIEW_W - 202, VIEW_H - 28, 170 * ratio, 8, 4);
  ctx.fill();
  // Minimap, bottom left.
  drawMinimap(ctx, race);
  // Centre message.
  if (race.message) {
    ctx.font = `800 44px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.strokeText(race.message, VIEW_W / 2, 150);
    ctx.fillStyle = race.message === 'WRONG WAY' ? '#ff5d5d' : '#ffffff';
    ctx.fillText(race.message, VIEW_W / 2, 150);
  }
  if (race.goFlash > 0) {
    ctx.font = `800 64px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.strokeText('GO!', VIEW_W / 2, 150);
    ctx.fillStyle = '#7CFC00';
    ctx.fillText('GO!', VIEW_W / 2, 150);
  }
  if (race.player.offTrack && race.state === 'racing') {
    text(ctx, 'OFF TRACK', VIEW_W / 2, VIEW_H - 120, 20, '#ffb703', 800, 'center');
  }
}

function drawMinimap(ctx, race) {
  const track = race.track;
  const b = track.bounds;
  const x0 = 16;
  const y0 = VIEW_H - 146;
  const w = 200;
  const h = 130;
  ctx.fillStyle = 'rgba(12, 16, 26, 0.78)';
  rr(ctx, x0, y0, w, h, 12);
  ctx.fill();
  const sx = (w - 24) / (b.maxX - b.minX);
  const sy = (h - 24) / (b.maxY - b.minY);
  const scale = Math.min(sx, sy);
  const ox = x0 + 12 + ((w - 24) - (b.maxX - b.minX) * scale) / 2 - b.minX * scale;
  const oy = y0 + 12 + ((h - 24) - (b.maxY - b.minY) * scale) / 2 - b.minY * scale;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  track.samples.forEach((s, i) => {
    const px = ox + s.x * scale;
    const py = oy + s.y * scale;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of race.cars) {
    const isPlayer = car === race.player;
    ctx.fillStyle = isPlayer ? '#ffffff' : car.def.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, isPlayer ? 4.5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (isPlayer) {
      ctx.strokeStyle = '#ffb703';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ox + car.x * scale, oy + car.y * scale, 7, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawCountdown(ctx, race) {
  const elapsed = 3.2 - race.countdown;
  const lit = Math.min(3, Math.floor(elapsed / 0.8));
  text(ctx, 'GET READY', VIEW_W / 2, 120, 30, '#ffffff', 800, 'center');
  for (let i = 0; i < 3; i += 1) {
    const cx = VIEW_W / 2 - 70 + i * 70;
    ctx.fillStyle = 'rgba(12, 16, 26, 0.8)';
    ctx.beginPath();
    ctx.arc(cx, 200, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = i < lit ? '#ff2e2e' : '#3a3f4a';
    ctx.beginPath();
    ctx.arc(cx, 200, 22, 0, Math.PI * 2);
    ctx.fill();
    if (i < lit) {
      ctx.fillStyle = 'rgba(255, 80, 80, 0.35)';
      ctx.beginPath();
      ctx.arc(cx, 200, 28, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// ---- the race frame ----

export function drawRace(ctx, race, time) {
  const player = race.player;
  const zoom = 0.85;
  const shake = player.scraping ? 2.5 : 0;
  const shx = shake ? (Math.sin(time * 61) * shake) : 0;
  const shy = shake ? (Math.cos(time * 53) * shake) : 0;
  ctx.fillStyle = '#4f7a37';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.translate(VIEW_W / 2 + shx, VIEW_H / 2 + shy);
  ctx.scale(zoom, zoom);
  ctx.translate(-player.x, -player.y);
  // Grass texture over the visible world.
  const pat = getGrassPattern(ctx);
  ctx.fillStyle = pat;
  ctx.fillRect(player.x - 800, player.y - 500, 1600, 1000);
  drawDecor(ctx, race.track);
  drawTrack(ctx, race.track);
  // Skid marks.
  for (const m of race.skidMarks) {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.angle);
    ctx.fillStyle = `rgba(15, 15, 18, ${m.alpha})`;
    ctx.fillRect(-7, -2.5, 14, 5);
    ctx.restore();
  }
  // Dust, smoke, sparks.
  for (const d of race.dust) {
    ctx.fillStyle = `rgba(190, 175, 140, ${d.alpha})`;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of race.smoke) {
    ctx.fillStyle = `rgba(220, 220, 220, ${s.alpha})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of race.sparks) {
    ctx.strokeStyle = `rgba(255, 200, 60, ${Math.max(0, s.life * 3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x - s.vx * 0.03, s.y - s.vy * 0.03);
    ctx.stroke();
  }
  // Cars, rivals first so the player draws on top.
  const order = [...race.cars].sort((a, b) => (a === race.player ? 1 : 0) - (b === race.player ? 1 : 0));
  for (const car of order) {
    const number = race.cars.indexOf(car) + 1;
    drawCar(ctx, car, number, car === race.player, !!car.braking, time);
  }
  ctx.restore();
  // Speed streaks at very high speed.
  if (Math.abs(player.speed) > 430 && race.state === 'racing') {
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + time * 0.7;
      const r1 = 300 + ((time * 900 + i * 137) % 220);
      const x1 = VIEW_W / 2 + Math.cos(a) * r1;
      const y1 = VIEW_H / 2 + Math.sin(a) * r1;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 + Math.cos(a) * 46, y1 + Math.sin(a) * 46);
      ctx.stroke();
    }
  }
  drawHud(ctx, race);
  if (race.state === 'countdown') drawCountdown(ctx, race);
  if (race.paused) {
    ctx.fillStyle = 'rgba(10, 12, 20, 0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text(ctx, 'PAUSED', VIEW_W / 2, VIEW_H / 2 - 20, 52, '#ffffff', 800, 'center');
    text(ctx, 'Press P to resume', VIEW_W / 2, VIEW_H / 2 + 40, 20, '#c8d0e0', 600, 'center');
  }
  if (race.state === 'finished' && race.results) drawResults(ctx, race);
}

function drawResults(ctx, race) {
  ctx.fillStyle = 'rgba(8, 10, 18, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#141a2a';
  rr(ctx, 330, 56, 620, 500, 16);
  ctx.fill();
  ctx.strokeStyle = '#ffb703';
  ctx.lineWidth = 2;
  rr(ctx, 330, 56, 620, 500, 16);
  ctx.stroke();
  text(ctx, 'RACE COMPLETE', 640, 104, 34, '#ffffff', 800, 'center');
  text(ctx, `${race.trackDef.name}  ·  ${TOTAL_LAPS} laps`, 640, 142, 18, '#c8d0e0', 600, 'center');
  const rows = race.results;
  rows.forEach((r, i) => {
    const y = 196 + i * 62;
    const isPlayer = r.name === race.player.def.name;
    if (isPlayer) {
      ctx.fillStyle = 'rgba(255, 183, 3, 0.16)';
      rr(ctx, 356, y - 26, 568, 52, 10);
      ctx.fill();
    }
    text(ctx, `P${r.position}`, 384, y, 24, r.position === 1 ? '#ffd166' : '#ffffff', 800);
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(448, y, 11, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, r.name, 472, y, 22, '#ffffff', 700);
    text(ctx, formatTime(r.totalTime), 760, y, 20, '#ffffff', 600, 'right');
    text(ctx, `BEST ${formatTime(r.bestLap)}`, 924, y, 18, '#c8d0e0', 600, 'right');
  });
  // Buttons.
  for (const [key, label] of [['again', 'RACE AGAIN'], ['setup', 'CHANGE SETUP']]) {
    const r = RESULTS_RECTS[key];
    ctx.fillStyle = key === 'again' ? '#ffb703' : '#2a3040';
    rr(ctx, r.x, r.y, r.w, r.h, 10);
    ctx.fill();
    text(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + 1, 18, key === 'again' ? '#141414' : '#ffffff', 800, 'center');
  }
}

// ---- the menu ----

function drawStatBar(ctx, x, y, w, label, value, max) {
  text(ctx, label, x, y, 13, '#c8d0e0', 600);
  ctx.fillStyle = '#2a3040';
  rr(ctx, x + 92, y - 6, w - 92, 10, 5);
  ctx.fill();
  ctx.fillStyle = '#ffb703';
  rr(ctx, x + 92, y - 6, (w - 92) * Math.min(1, value / max), 10, 5);
  ctx.fill();
}

const previewCache = new Map();
function builtTrack(def) {
  if (!previewCache.has(def.id)) previewCache.set(def.id, buildTrack(def));
  return previewCache.get(def.id);
}

function drawTrackPreview(ctx, trackDef, rect) {
  const track = builtTrack(trackDef);
  const b = track.bounds;
  const scale = Math.min((rect.w - 20) / (b.maxX - b.minX), (rect.h - 20) / (b.maxY - b.minY));
  const ox = rect.x + (rect.w - (b.maxX - b.minX) * scale) / 2 - b.minX * scale;
  const oy = rect.y + (rect.h - (b.maxY - b.minY) * scale) / 2 - b.minY * scale;
  ctx.strokeStyle = '#3d414d';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  track.samples.forEach((s, i) => {
    const px = ox + s.x * scale;
    const py = oy + s.y * scale;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  // A dot marks the start line on the preview.
  ctx.fillStyle = '#f5f5f5';
  ctx.beginPath();
  ctx.arc(ox + track.samples[0].x * scale, oy + track.samples[0].y * scale, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

export function drawMenu(ctx, menu, time) {
  // Sunset sky.
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#1c1445');
  g.addColorStop(0.55, '#7c3f6d');
  g.addColorStop(0.8, '#e2603f');
  g.addColorStop(1, '#f7a35c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Sun.
  ctx.fillStyle = '#ffd9a0';
  ctx.beginPath();
  ctx.arc(1060, 150, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 217, 160, 0.25)';
  ctx.beginPath();
  ctx.arc(1060, 150, 84, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'SUNSET APEX', VIEW_W / 2, 78, 64, '#ffffff', 800, 'center');
  text(ctx, 'A golden-hour arcade racer  ·  3 laps  ·  4 cars  ·  beat the field', VIEW_W / 2, 132, 19, '#ffe8c2', 600, 'center');
  // Car cards.
  text(ctx, 'CHOOSE YOUR CAR', 130, 196, 18, '#ffffff', 800);
  CARS.forEach((car, i) => {
    const r = MENU_RECTS.cars[i];
    const selected = menu.carIndex === i;
    ctx.fillStyle = selected ? 'rgba(20, 26, 42, 0.92)' : 'rgba(20, 26, 42, 0.72)';
    rr(ctx, r.x, r.y, r.w, r.h, 14);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffb703' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = selected ? 3 : 1.5;
    rr(ctx, r.x, r.y, r.w, r.h, 14);
    ctx.stroke();
    // Mini car, drawn large.
    ctx.save();
    ctx.translate(r.x + 70, r.y + 52);
    ctx.scale(2.1, 2.1);
    drawCarShape(ctx, car, i + 1);
    ctx.restore();
    text(ctx, car.name, r.x + 150, r.y + 34, 24, '#ffffff', 800);
    text(ctx, car.blurb, r.x + 150, r.y + 62, 13, '#c8d0e0', 600);
    drawStatBar(ctx, r.x + 24, r.y + 106, r.w - 48, 'TOP SPEED', car.topSpeed, 580);
    drawStatBar(ctx, r.x + 24, r.y + 130, r.w - 48, 'ACCEL', car.accel, 480);
    drawStatBar(ctx, r.x + 24, r.y + 154, r.w - 48, 'GRIP', car.grip, 1.25);
  });
  // Track cards.
  text(ctx, 'CHOOSE YOUR CIRCUIT', 130, 400, 18, '#ffffff', 800);
  TRACKS.forEach((t, i) => {
    const r = MENU_RECTS.tracks[i];
    const selected = menu.trackIndex === i;
    ctx.fillStyle = selected ? 'rgba(20, 26, 42, 0.92)' : 'rgba(20, 26, 42, 0.72)';
    rr(ctx, r.x, r.y, r.w, r.h, 14);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffb703' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = selected ? 3 : 1.5;
    rr(ctx, r.x, r.y, r.w, r.h, 14);
    ctx.stroke();
    drawTrackPreview(ctx, t, { x: r.x + 16, y: r.y + 16, w: 150, h: 118 });
    text(ctx, t.name, r.x + 186, r.y + 40, 24, '#ffffff', 800);
    text(ctx, t.tagline, r.x + 186, r.y + 68, 14, '#c8d0e0', 600);
    text(ctx, `${t.lengthKm}  ·  ${t.difficulty}`, r.x + 186, r.y + 96, 14, '#ffd166', 700);
  });
  // Start button.
  const b = MENU_RECTS.start;
  const pulse = 1 + Math.sin(time * 3) * 0.02;
  ctx.save();
  ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ffb703';
  rr(ctx, -b.w / 2, -b.h / 2, b.w, b.h, 12);
  ctx.fill();
  text(ctx, 'START RACE', 0, 2, 26, '#141414', 800, 'center');
  ctx.restore();
  text(ctx, 'Arrows / WASD to drive  ·  Enter to start  ·  R to restart  ·  P to pause  ·  M to mute', VIEW_W / 2, 688, 15, '#ffe8c2', 600, 'center');
}
