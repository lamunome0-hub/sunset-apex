// The cars: three player cars that play differently, plus the AI field.
// Physics is an arcade model: speed along the heading, steering that bites
// with grip, a slide that builds when you throw the car into a corner,
// and the track edge as a wall that scrapes speed off.

export const CAR_LENGTH = 34;
export const CAR_WIDTH = 18;

// Player cars. topSpeed/accel in world units per second; grip scales how
// hard the car turns and how fast a slide settles; brake is the stopping
// force. Each also carries its look, so the field is told apart by
// silhouette as well as colour.
export const CARS = [
  {
    id: 'comet',
    name: 'Comet S',
    driver: 'You',
    color: '#e63946',
    dark: '#8f1d27',
    accent: '#ffd166',
    shape: 'wedge',
    topSpeed: 520,
    accel: 430,
    brake: 760,
    grip: 1.0,
    blurb: 'Balanced and quick',
  },
  {
    id: 'falcon',
    name: 'Falcon X',
    driver: 'You',
    color: '#f4a300',
    dark: '#9a6600',
    accent: '#1d3557',
    shape: 'longnose',
    topSpeed: 565,
    accel: 400,
    brake: 700,
    grip: 0.86,
    blurb: 'Fastest, but loose in corners',
  },
  {
    id: 'turtle',
    name: 'Turtle GT',
    driver: 'You',
    color: '#2a9d8f',
    dark: '#16685e',
    accent: '#e9f5ec',
    shape: 'boxy',
    topSpeed: 478,
    accel: 470,
    brake: 820,
    grip: 1.18,
    blurb: 'Grips hard, brakes late',
  },
];

// The AI field: same physics, different paint and a touch less top speed.
export const RIVALS = [
  { id: 'nova', name: 'Nova', color: '#4361ee', dark: '#22348f', accent: '#ffffff', shape: 'wedge', topSpeed: 505, accel: 425, brake: 740, grip: 0.98 },
  { id: 'pip', name: 'Pip', color: '#7b2cbf', dark: '#4a1878', accent: '#ffd166', shape: 'boxy', topSpeed: 492, accel: 440, brake: 760, grip: 1.05 },
  { id: 'rook', name: 'Rook', color: '#ef476f', dark: '#8f2440', accent: '#ffffff', shape: 'longnose', topSpeed: 512, accel: 415, brake: 720, grip: 0.94 },
];

/** A fresh car state, placed on the grid behind the start line. */
export function createCar(def, track, slot) {
  // Grid slots: two rows behind the line, alternating sides of the road.
  const back = 46 + Math.floor(slot / 2) * 52;
  const side = slot % 2 === 0 ? -24 : 24;
  const idx = (track.count - Math.round(back / (track.length / track.count))) % track.count;
  const s = track.samples[idx];
  return {
    def,
    x: s.x + s.nx * side,
    y: s.y + s.ny * side,
    angle: Math.atan2(s.ty, s.tx),
    speed: 0,
    slip: 0,
    steerVis: 0,
    sample: idx,
    distAlong: s.dist,
    // Unwrapped distance from the start line; the grid sits behind it.
    travel: s.dist - track.length,
    lap: 0,
    progress: s.dist - track.length,
    checkpoints: [false, false, false],
    offTrack: false,
    scraping: false,
    drifting: false,
    finished: false,
    finishTime: 0,
    lapStart: 0,
    lapTimes: [],
    bestLap: 0,
    wrongWay: 0,
    lastDelta: 0,
  };
}

/**
 * One physics step. `input` is { throttle 0..1, brake 0..1, steer -1..1 }.
 * Returns an object of what happened this step (for effects and sound).
 */
export function stepCar(car, track, input, dt) {
  const def = car.def;
  const prevSample = car.sample;
  car.sample = nearestIndex(track, car, prevSample);
  car.braking = input.brake > 0;
  const s = track.samples[car.sample];
  const dx = car.x - s.x;
  const dy = car.y - s.y;
  const lateral = Math.abs(dx * s.nx + dy * s.ny);
  const wasOff = car.offTrack;
  car.offTrack = lateral > track.halfWidth;
  car.scraping = false;

  // Longitudinal forces.
  const top = def.topSpeed * (car.offTrack ? 0.48 : 1);
  if (input.throttle > 0 && car.speed < top) {
    const falloff = 1 - Math.max(0, car.speed) / (top * 1.15);
    car.speed += def.accel * input.throttle * Math.max(0.25, falloff) * dt;
  }
  if (input.brake > 0) {
    car.speed -= def.brake * input.brake * dt;
  }
  // Drag, rolling resistance and engine braking.
  car.speed -= car.speed * 0.22 * dt;
  if (input.throttle <= 0 && input.brake <= 0) car.speed -= car.speed * 0.35 * dt;
  if (car.offTrack) car.speed -= car.speed * 0.9 * dt;
  if (car.speed > top) car.speed = Math.max(top, car.speed - 500 * dt);
  if (car.speed < -150) car.speed = -150;

  // Steering: bites with speed and grip, fades at a standstill and at the
  // very top end. A hard steer at speed builds a slide (drift).
  const spd = Math.abs(car.speed);
  const speedFactor = Math.min(1, spd / 240) * (1 - (spd / (def.topSpeed * 1.25)) * 0.32);
  const steerTarget = input.steer * 2.7 * speedFactor * def.grip;
  car.angle += steerTarget * dt * (car.speed >= 0 ? 1 : -1);
  car.steerVis += (input.steer - car.steerVis) * Math.min(1, dt * 10);
  const wantSlide = Math.abs(input.steer) > 0.65 && spd > 280 && car.speed > 0;
  if (wantSlide) {
    car.slip += input.steer * 480 * dt;
  }
  car.slip *= Math.exp(-dt * (2.4 * def.grip));
  if (car.slip > 130) car.slip = 130;
  if (car.slip < -130) car.slip = -130;
  car.drifting = wantSlide && Math.abs(car.slip) > 45;

  // Move: forward along the heading plus the sideways slide.
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  car.x += (fx * car.speed - fy * car.slip) * dt;
  car.y += (fy * car.speed + fx * car.slip) * dt;

  // The track edge is a wall: clamp the car back onto the road, scrape off
  // speed and throw sparks.
  const s2 = track.samples[car.sample];
  const lx = car.x - s2.x;
  const ly = car.y - s2.y;
  const lat2 = lx * s2.nx + ly * s2.ny;
  const maxLat = track.halfWidth + 12;
  if (Math.abs(lat2) > maxLat) {
    const push = Math.abs(lat2) - maxLat;
    const sign = lat2 > 0 ? 1 : -1;
    car.x -= s2.nx * sign * push;
    car.y -= s2.ny * sign * push;
    car.speed *= 0.62;
    car.slip *= 0.4;
    car.scraping = true;
  }
  return { offTrack: car.offTrack, becameOff: car.offTrack && !wasOff, scraping: car.scraping, drifting: car.drifting };
}

function nearestIndex(track, car, hint) {
  const n = track.count;
  const window = 40;
  let best = hint;
  let bestD = Infinity;
  for (let k = -window; k <= window; k += 1) {
    const i = ((hint + k) % n + n) % n;
    const dx = track.samples[i].x - car.x;
    const dy = track.samples[i].y - car.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  if (bestD > 130 * 130) {
    bestD = Infinity;
    for (let i = 0; i < n; i += 1) {
      const dx = track.samples[i].x - car.x;
      const dy = track.samples[i].y - car.y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  return best;
}

/**
 * Lap and checkpoint bookkeeping after a step. `now` is race time in
 * seconds. Returns 'lap' when a lap completes, 'finish' when the race
 * distance is done, else null. `travel` is the car's unwrapped distance
 * along the loop from the start line (the grid sits just behind it, so
 * travel starts negative); progress for ranking is travel itself.
 */
export function updateLap(car, track, now, totalLaps) {
  const idx = car.sample;
  const prev = car.lastSample === undefined ? idx : car.lastSample;
  let delta = idx - prev;
  if (delta > track.count / 2) delta -= track.count;
  if (delta < -track.count / 2) delta += track.count;
  car.lastSample = idx;
  car.lastDelta = delta;
  // Movement this step along the track, from the sample-distance change.
  let d = track.samples[idx].dist - track.samples[prev].dist;
  if (d > track.length / 2) d -= track.length;
  if (d < -track.length / 2) d += track.length;
  const prevTravel = car.travel;
  car.travel += d;
  const moved = car.travel - prevTravel;
  if (moved < -2 && Math.abs(car.speed) > 60) {
    car.wrongWay += 1 / 60;
  } else {
    car.wrongWay = Math.max(0, car.wrongWay - 2 / 60);
  }
  const distAlong = ((car.travel % track.length) + track.length) % track.length;
  car.distAlong = distAlong;
  car.progress = car.travel;
  // Checkpoints at 25/50/75% of the lap, in order.
  const frac = distAlong / track.length;
  if (frac > 0.25 && frac < 0.5) car.checkpoints[0] = true;
  if (frac > 0.5 && frac < 0.75) car.checkpoints[1] = true;
  if (frac > 0.75) car.checkpoints[2] = true;
  // A lap completes when travel crosses a whole multiple of the loop.
  const lapNow = Math.floor(car.travel / track.length);
  if (car.travel >= 0 && lapNow > car.lap) {
    const ok = car.checkpoints[0] && car.checkpoints[1] && car.checkpoints[2];
    car.lap = lapNow;
    car.checkpoints = [false, false, false];
    if (ok) {
      const lapTime = now - car.lapStart;
      car.lapStart = now;
      car.lapTimes.push(lapTime);
      if (car.bestLap === 0 || lapTime < car.bestLap) car.bestLap = lapTime;
    }
    if (car.lap >= totalLaps) {
      car.finished = true;
      car.finishTime = now;
      return 'finish';
    }
    return 'lap';
  }
  return null;
}
