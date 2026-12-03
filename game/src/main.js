// Boot and the game loop: menu, race, results. Fixed 60 Hz steps, one
// render per animation frame. The ?shot= scenes (for screenshots) and the
// ?selftest=1 check are staged here too, from the same code the player runs.

import { createInput, attachMouse, clearPresses, hitRect } from './input.js';
import { createRace, stepRace, STEP, TOTAL_LAPS, playerStanding } from './race.js';
import { drawRace, drawMenu, MENU_RECTS, RESULTS_RECTS, VIEW_W, VIEW_H } from './render.js';
import { createAudio, ensureAudio, updateAudio, beep, setMuted } from './audio.js';
import { stageShot, runSelfTest } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(window.location.search);

const input = createInput();
attachMouse(input, canvas);
const audio = createAudio();

const menu = { carIndex: 0, trackIndex: 0 };
let screen = 'menu';
let race = null;
let lastLit = -1;
let lastLap = 0;
let lastStatus = '';

function startRace() {
  ensureAudio(audio);
  race = createRace(menu.trackIndex, menu.carIndex, (Date.now() % 2147483647) || 1);
  screen = 'race';
  lastLit = -1;
  lastLap = 0;
}

function restartRace() {
  ensureAudio(audio);
  race = createRace(menu.trackIndex, menu.carIndex, (Date.now() % 2147483647) || 1);
  lastLit = -1;
  lastLap = 0;
}

function updateStatus() {
  if (!race || screen !== 'race') return;
  const standing = playerStanding(race);
  const s = `Lap ${standing.lap} of ${TOTAL_LAPS}, position ${standing.position} of ${standing.total}, ${Math.round(Math.abs(race.player.speed) * 0.32)} kilometres per hour.`;
  if (s !== lastStatus) {
    lastStatus = s;
    statusEl.textContent = s;
  }
}

function handleMenuClicks() {
  if (input.clicked) {
    for (let i = 0; i < 3; i += 1) {
      if (hitRect(input.clicked, MENU_RECTS.cars[i])) menu.carIndex = i;
    }
    for (let i = 0; i < 2; i += 1) {
      if (hitRect(input.clicked, MENU_RECTS.tracks[i])) menu.trackIndex = i;
    }
    if (hitRect(input.clicked, MENU_RECTS.start)) startRace();
  }
  if (input.pressedEnter) startRace();
}

function handleRaceKeys() {
  if (input.pressedM) {
    setMuted(audio, !audio.muted);
  }
  if (input.pressedP || input.pressedEscape) {
    if (race.state === 'racing' || race.paused) race.paused = !race.paused;
  }
  if (input.pressedR && race.state !== 'countdown') restartRace();
  if (race.state === 'finished' && race.results) {
    if (input.clicked && hitRect(input.clicked, RESULTS_RECTS.again)) restartRace();
    if (input.clicked && hitRect(input.clicked, RESULTS_RECTS.setup)) screen = 'menu';
    if (input.pressedEnter) restartRace();
  }
}

function handleRaceAudio() {
  if (!race) return;
  ensureAudio(audio);
  const lit = race.state === 'countdown' ? Math.min(3, Math.floor((3.2 - race.countdown) / 0.8)) : -1;
  if (lit !== lastLit) {
    if (lit >= 0 && lit < 3) beep(audio, 880, 0.12, 0.2);
    if (lit === 3) beep(audio, 1320, 0.3, 0.22);
    lastLit = lit;
  }
  if (race.player.lap > lastLap) {
    lastLap = race.player.lap;
    if (race.state === 'racing') beep(audio, 1046, 0.18, 0.2);
  }
  if (race.state === 'finished' && race.results && !race.chimed) {
    race.chimed = true;
    beep(audio, 1046, 0.15, 0.2);
    window.setTimeout(() => beep(audio, 1318, 0.25, 0.2), 160);
  }
  const throttle = input.up ? 1 : 0;
  updateAudio(audio, race.player.speed, race.player.def.topSpeed, throttle, race.player.drifting, race.player.offTrack);
}

// ---- screenshot scenes and the self-test (driven by the page address) ----

const shotName = params.get('shot');
if (params.get('selftest') === '1') {
  const report = runSelfTest();
  const pre = document.createElement('pre');
  pre.id = 'selftest';
  pre.textContent = JSON.stringify(report);
  document.body.appendChild(pre);
  document.title = report.ok ? 'SELFTEST PASS' : 'SELFTEST FAIL';
} else if (shotName) {
  const staged = stageShot(shotName, 0, 0);
  race = staged.race;
  screen = staged.screen;
  const frozen = () => {
    drawRace(ctx, race, performance.now() / 1000);
    window.requestAnimationFrame(frozen);
  };
  window.requestAnimationFrame(frozen);
} else {
  // ---- the live game ----
  let last = performance.now();
  let acc = 0;
  const frame = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (screen === 'menu') {
      handleMenuClicks();
      drawMenu(ctx, menu, now / 1000);
    } else if (screen === 'race' && race) {
      handleRaceKeys();
      acc += dt;
      while (acc >= STEP) {
        stepRace(race, input);
        acc -= STEP;
      }
      handleRaceAudio();
      drawRace(ctx, race, now / 1000);
      updateStatus();
    }
    clearPresses(input);
    window.requestAnimationFrame(frame);
  };
  window.addEventListener('pointerdown', () => ensureAudio(audio), { once: true });
  window.addEventListener('keydown', () => ensureAudio(audio), { once: true });
  window.requestAnimationFrame(frame);
}
