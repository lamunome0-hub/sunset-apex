// The screenshot scenes: each one plays the real game forward from a fresh
// race for a fixed number of steps, steered by the same driver that steers
// the rivals, so the frame is what a short race really looks like — and the
// same seed always gives the same frame. Also a self-test that proves a
// whole race can be driven to the finish with no errors.

import { createRace, stepRace, TOTAL_LAPS, STEP } from './race.js';
import { driveAi } from './ai.js';
import { maxCurveAhead } from './track.js';

const SHOT_SEED = 7;

/** Drive the player's car with the AI driver (skill 0..1, attack or not). */
function autopilotInput(race, skill, attack) {
  return driveAi(race.player, race.track, skill, 0, 0, attack);
}

/** Step the race once with the autopilot on the player's car. */
function stepAuto(race, skill, attack) {
  stepRace(race, { up: false, down: false, left: false, right: false }, autopilotInput(race, skill, attack));
}

/**
 * Stage the named scene on a fresh race and return { race, screen }.
 * 'start': the grid under the lights. 'cover': lap 2 on the main straight,
 * the finish line just behind the player. 'drift': mid-corner, sliding.
 * 'finish': the results table after three laps.
 */
export function stageShot(name, trackIndex, carIndex) {
  const race = createRace(trackIndex, carIndex, SHOT_SEED);
  if (name === 'start') {
    race.countdown = 1.7;
    return { race, screen: 'race' };
  }
  if (name === 'cover') {
    for (let i = 0; i < 60 * 240; i += 1) {
      stepAuto(race, 0.85, false);
      if (race.player.lap >= 1 && race.player.distAlong < 420 && race.state === 'racing') break;
    }
    return { race, screen: 'race' };
  }
  if (name === 'drift') {
    // Catch the car at full speed on a straight, then yank the wheel: the
    // slide builds in a few tenths of a second, and the frame freezes with
    // the skid marks down and the smoke up.
    const dummy = { up: false, down: false, left: false, right: false };
    for (let i = 0; i < 60 * 240; i += 1) {
      stepAuto(race, 0.9, true);
      if (race.state === 'finished') break;
      if (race.state !== 'racing') continue;
      const p = race.player;
      // A straight at full speed, car near the middle of the road: yank the
      // wheel and hold the slide. Not in the opening seconds, so the frame
      // reads as a mid-race drift, not a start-line spin.
      const s = race.track.samples[p.sample];
      const lateral = Math.abs((p.x - s.x) * s.nx + (p.y - s.y) * s.ny);
      const straight = maxCurveAhead(race.track, p.sample, 420) < 0.0016;
      if (race.time > 15 && Math.abs(p.speed) > 400 && straight && lateral < 22) {
        for (let j = 0; j < 20; j += 1) {
          stepRace(race, dummy, { throttle: 1, brake: 0, steer: 0.75 });
          if (race.player.drifting && race.skidMarks.length >= 14) {
            return { race, screen: 'race' };
          }
          if (race.state !== 'racing' || race.player.offTrack) break;
        }
        break;
      }
    }
    return { race, screen: 'race' };
  }
  // 'finish' (and anything else): drive the whole race.
  for (let i = 0; i < 60 * 300; i += 1) {
    stepAuto(race, 0.9, false);
    if (race.state === 'finished' && race.results) break;
  }
  return { race, screen: 'race' };
}

/**
 * Prove the game works end to end: drive a full race on each circuit with
 * the autopilot and check the laps, the positions and the results. Returns
 * a small report object (also written to the page for headless checks).
 */
export function runSelfTest() {
  const report = { ok: true, notes: [], races: [] };
  const check = (cond, note) => {
    if (!cond) {
      report.ok = false;
      report.notes.push(note);
    }
  };
  for (let trackIndex = 0; trackIndex < 2; trackIndex += 1) {
    const race = createRace(trackIndex, 0, SHOT_SEED);
    let steps = 0;
    let maxProgress = -Infinity;
    let nanSeen = false;
    while (steps < 60 * 300) {
      stepAuto(race, 0.9, false);
      steps += 1;
      for (const car of race.cars) {
        if (!Number.isFinite(car.x) || !Number.isFinite(car.y) || !Number.isFinite(car.progress)) nanSeen = true;
        if (car.progress > maxProgress) maxProgress = car.progress;
      }
      if (race.state === 'finished' && race.results) break;
    }
    const r = {
      track: trackIndex,
      steps,
      state: race.state,
      playerLap: race.player.lap,
      playerLapTimes: race.player.lapTimes.map((t) => +t.toFixed(2)),
      results: race.results ? race.results.map((x) => x.name) : null,
      maxProgress: Math.round(maxProgress),
      nanSeen,
    };
    report.races.push(r);
    check(!nanSeen, `track ${trackIndex}: NaN in car state`);
    check(race.player.lap >= TOTAL_LAPS, `track ${trackIndex}: player finished only ${race.player.lap} laps in ${steps} steps`);
    check(race.state === 'finished', `track ${trackIndex}: race never reached finished (state ${race.state})`);
    check(!!race.results && race.results.length === 4, `track ${trackIndex}: results table incomplete`);
    check(race.player.lapTimes.length === TOTAL_LAPS, `track ${trackIndex}: ${race.player.lapTimes.length} lap times, want ${TOTAL_LAPS}`);
    check(maxCurveAhead(race.track, 0, 1000) > 0.001, `track ${trackIndex}: no corner found`);
  }
  return report;
}
