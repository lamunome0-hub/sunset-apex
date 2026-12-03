// The race itself: menu, countdown, racing, finished. One race is three
// laps against three rivals, the player starting last on the grid.

import { buildTrack, TRACKS } from './track.js';
import { CARS, RIVALS, createCar, stepCar, updateLap } from './car.js';
import { driveAi, raceOrder } from './ai.js';
import { makeRng } from './random.js';

export const TOTAL_LAPS = 3;
export const STEP = 1 / 60;

/** A fresh race: track, cars on the grid, countdown about to run. */
export function createRace(trackIndex, carIndex, seed) {
  const trackDef = TRACKS[trackIndex];
  const track = buildTrack(trackDef);
  const rng = makeRng(seed);
  const playerDef = CARS[carIndex];
  // Player starts last; the rivals take the front slots.
  const cars = [];
  for (let i = 0; i < RIVALS.length; i += 1) {
    cars.push(createCar(RIVALS[i], track, i));
  }
  const player = createCar(playerDef, track, 3);
  cars.push(player);
  const race = {
    track,
    trackDef,
    cars,
    player,
    rng,
    state: 'countdown',
    countdown: 3.2,
    time: 0,
    goFlash: 0,
    message: '',
    messageTime: 0,
    results: null,
    resultsAt: 0,
    paused: false,
    // Per-rival wobble phase (a slow weave) and skill, fixed per race.
    rivals: cars.slice(0, 3).map((car, i) => ({
      car,
      skill: 0.55 + i * 0.14 + rng.range(-0.04, 0.04),
      wobblePhase: rng.range(0, Math.PI * 2),
      wobbleSpeed: rng.range(0.25, 0.5),
    })),
    // Effects the renderer drains each frame.
    skidMarks: [],
    smoke: [],
    sparks: [],
    dust: [],
  };
  return race;
}

/** The input the player's car gets this step (zeroed before the green light). */
function playerInput(race, input) {
  if (race.state !== 'racing') return { throttle: 0, brake: 0, steer: 0 };
  return {
    throttle: input.up ? 1 : 0,
    brake: input.down ? 1 : 0,
    steer: (input.left ? -1 : 0) + (input.right ? 1 : 0),
  };
}

/**
 * Advance the race one fixed step. `input` is the shared keyboard/mouse
 * state; `autoInput`, when given, drives the player's car instead (the
 * screenshot autopilot). Effects (skid marks, smoke, sparks, dust) are
 * appended to the race and aged here.
 */
export function stepRace(race, input, autoInput) {
  if (race.paused) return;
  if (race.state === 'countdown') {
    race.countdown -= STEP;
    if (race.countdown <= 0) {
      race.state = 'racing';
      race.goFlash = 0.9;
      race.time = 0;
      for (const car of race.cars) {
        car.lapStart = 0;
        car.lastSample = car.sample;
      }
    }
    return;
  }
  if (race.state !== 'racing' && race.state !== 'finished') return;
  race.time += STEP;
  if (race.goFlash > 0) race.goFlash -= STEP;
  if (race.messageTime > 0) {
    race.messageTime -= STEP;
    if (race.messageTime <= 0) race.message = '';
  }

  // The player.
  const pin = autoInput || playerInput(race, input);
  const pres = stepCar(race.player, race.track, pin, STEP);
  const pevent = updateLap(race.player, race.track, race.time, TOTAL_LAPS);
  if (pevent === 'lap') {
    const lap = race.player.lap;
    race.message = lap === TOTAL_LAPS - 1 ? 'FINAL LAP' : `LAP ${lap + 1}`;
    race.messageTime = 1.6;
  }
  if (pevent === 'finish') {
    race.state = 'finished';
    race.resultsAt = race.time;
    race.message = 'FINISH!';
    race.messageTime = 2.2;
  }
  if (race.player.wrongWay > 1.2) {
    race.message = 'WRONG WAY';
    race.messageTime = 0.5;
  }
  addEffects(race, race.player, pres, pin);

  // The rivals.
  const order = raceOrder(race.cars);
  for (const rival of race.rivals) {
    const car = rival.car;
    if (car.finished) continue;
    const gap = race.player.progress - car.progress;
    const wobble = Math.sin(race.time * rival.wobbleSpeed + rival.wobblePhase);
    const ai = driveAi(car, race.track, rival.skill, gap, wobble, false);
    const res = stepCar(car, race.track, ai, STEP);
    const ev = updateLap(car, race.track, race.time, TOTAL_LAPS);
    if (ev === 'finish') {
      car.finished = true;
    }
    addEffects(race, car, res, ai);
  }

  // When everyone is home, lock in the results table.
  if (race.state === 'finished' && !race.results) {
    const done = race.cars.every((c) => c.finished);
    const waited = race.time - race.resultsAt > 6;
    if (done || waited) {
      race.results = raceOrder(race.cars).map((car, i) => ({
        position: i + 1,
        name: car.def.name,
        driver: car.def.driver || car.def.name,
        color: car.def.color,
        totalTime: car.finished ? car.finishTime : race.time,
        bestLap: car.bestLap,
        laps: car.lapTimes,
      }));
    }
  }
  ageEffects(race);
}

/** Skid marks, smoke, sparks and dust from one car's step. */
function addEffects(race, car, res, input) {
  const speed = Math.abs(car.speed);
  if (res.drifting && speed > 200) {
    const back = 12;
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    const px = -fy;
    const py = fx;
    for (const side of [-1, 1]) {
      race.skidMarks.push({
        x: car.x - fx * back + px * side * 8,
        y: car.y - fy * back + py * side * 8,
        angle: car.angle,
        alpha: 0.55,
      });
    }
    if (race.rng.next() < 0.85) {
      race.smoke.push({
        x: car.x - fx * 14 + (race.rng.next() - 0.5) * 10,
        y: car.y - fy * 14 + (race.rng.next() - 0.5) * 10,
        r: 5 + race.rng.next() * 5,
        alpha: 0.35,
        vx: (race.rng.next() - 0.5) * 20,
        vy: (race.rng.next() - 0.5) * 20,
      });
    }
  }
  if (res.scraping) {
    for (let i = 0; i < 3; i += 1) {
      race.sparks.push({
        x: car.x + (race.rng.next() - 0.5) * 20,
        y: car.y + (race.rng.next() - 0.5) * 20,
        vx: (race.rng.next() - 0.5) * 220,
        vy: (race.rng.next() - 0.5) * 220,
        life: 0.25 + race.rng.next() * 0.2,
      });
    }
  }
  if (res.offTrack && speed > 120 && race.rng.next() < 0.5) {
    race.dust.push({
      x: car.x + (race.rng.next() - 0.5) * 24,
      y: car.y + (race.rng.next() - 0.5) * 24,
      r: 4 + race.rng.next() * 6,
      alpha: 0.3,
    });
  }
  if (race.skidMarks.length > 900) race.skidMarks.splice(0, race.skidMarks.length - 900);
}

/** Fade and drop spent effects. */
function ageEffects(race) {
  for (const m of race.skidMarks) m.alpha -= STEP * 0.03;
  race.skidMarks = race.skidMarks.filter((m) => m.alpha > 0.04);
  for (const s of race.smoke) {
    s.x += s.vx * STEP;
    s.y += s.vy * STEP;
    s.r += 14 * STEP;
    s.alpha -= STEP * 0.5;
  }
  race.smoke = race.smoke.filter((s) => s.alpha > 0.02);
  for (const s of race.sparks) {
    s.x += s.vx * STEP;
    s.y += s.vy * STEP;
    s.life -= STEP;
  }
  race.sparks = race.sparks.filter((s) => s.life > 0);
  for (const d of race.dust) d.alpha -= STEP * 0.6;
  race.dust = race.dust.filter((d) => d.alpha > 0.02);
}

/** The player's current race position (1-based) and lap display. */
export function playerStanding(race) {
  const order = raceOrder(race.cars);
  const position = order.indexOf(race.player) + 1;
  const lap = Math.min(TOTAL_LAPS, race.player.lap + 1);
  return { position, lap, total: race.cars.length };
}

/** Format seconds as M:SS.mmm. */
export function formatTime(t) {
  if (!t || t <= 0) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}
