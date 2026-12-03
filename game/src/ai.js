// The drivers that are not you: steering that chases a point up the road,
// braking for the corner ahead, and a rubber band that keeps the field
// close for a whole race. The screenshot autopilot is the same driver,
// pointed at the player's car.

import { sampleAhead, maxCurveAhead, sampleDistance } from './track.js';

/** Smallest signed angle from `from` to `to`, in (-PI, PI]. */
export function angleDiff(to, from) {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Drive `car` on `track`: returns { throttle, brake, steer }. `skill` is
 * 0..1 (higher is faster and braver); `gapToPlayer` in world units pulls
 * the target speed up when behind and down when ahead, so the field stays
 * close. `wobble` is a slow per-car weave so rivals do not look glued to
 * the centreline. `attack` makes the driver brake later and carry more
 * speed into corners (used for the drift screenshot).
 */
export function driveAi(car, track, skill, gapToPlayer, wobble, attack) {
  const speed = Math.abs(car.speed);
  const look = 90 + speed * 0.55;
  const aheadIdx = sampleAhead(track, car.sample, look);
  const ahead = track.samples[aheadIdx];
  // Aim slightly inside the corner: the racing line.
  const curveAhead = maxCurveAhead(track, car.sample, look + 60);
  const aimX = ahead.x + ahead.nx * wobble * 14;
  const aimY = ahead.y + ahead.ny * wobble * 14;
  const wantAngle = Math.atan2(aimY - car.y, aimX - car.x);
  const diff = angleDiff(wantAngle, car.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Corner speed from the curvature ahead: a corner of curvature c taken
  // at speed v needs a turn rate of v*c, and the car can turn at most
  // about 2.7 rad/s, so the fastest it can hold the corner is roughly
  // 2.7/c. Stay a little under that, braver with skill and attack, and
  // scale by the car's grip: grippy cars carry more speed through corners.
  const cornerK = (1.75 + skill * 0.45 + (attack ? 0.25 : 0)) * car.def.grip;
  const cornerSpeed = cornerK / Math.max(curveAhead, 0.0002);
  let target = Math.min(car.def.topSpeed * (0.9 + skill * 0.08), cornerSpeed);
  // Rubber band: up to 7% faster when behind, 7% slower when ahead.
  const band = Math.max(-0.07, Math.min(0.07, gapToPlayer / 2600));
  target *= 1 + band;
  // Off the road: lift.
  if (car.offTrack) target = Math.min(target, 200);
  const throttle = speed < target ? 1 : 0;
  const brake = speed > target + 26 ? 1 : 0;
  return { throttle, brake, steer };
}

/**
 * Rank the cars by race progress (laps, then distance along the loop).
 * Returns the cars in race order, first first.
 */
export function raceOrder(cars) {
  return [...cars].sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    return b.progress - a.progress;
  });
}

/** Distance along the loop of a car's current sample (helper for gaps). */
export function carDistance(track, car) {
  return sampleDistance(track, car.sample);
}
