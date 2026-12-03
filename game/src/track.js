// The circuits: closed loops of control points, sampled into a dense
// centreline with tangents, normals, cumulative distance and curvature.
// Everything that drives on a track (cars, the lap logic, the minimap,
// the screenshot staging) reads from the sampled centreline.

import { makeRng } from './random.js';

export const TRACK_HALF_WIDTH = 52;
export const SAMPLES_PER_SEGMENT = 40;

/**
 * Catmull-Rom sampling of a closed loop of control points. Returns the
 * sampled points in order, one entry per sample.
 */
export function sampleSpline(points, perSegment) {
  const n = points.length;
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let j = 0; j < perSegment; j += 1) {
      const t = j / perSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  return out;
}

/**
 * Build the sampled centreline for a control-point loop: tangents, normals,
 * cumulative distance along the loop, curvature at each sample, and the
 * bounding box. `length` is the loop length in world units.
 */
export function buildTrack(def) {
  const raw = sampleSpline(def.points, SAMPLES_PER_SEGMENT);
  const n = raw.length;
  const samples = new Array(n);
  let length = 0;
  for (let i = 0; i < n; i += 1) {
    const p = raw[i];
    const prev = raw[(i - 1 + n) % n];
    const next = raw[(i + 1) % n];
    const seg = Math.hypot(next.x - prev.x, next.y - prev.y);
    const tx = (next.x - prev.x) / seg;
    const ty = (next.y - prev.y) / seg;
    samples[i] = {
      x: p.x,
      y: p.y,
      tx,
      ty,
      nx: -ty,
      ny: tx,
      dist: 0,
      curve: 0,
    };
  }
  // Cumulative distance from sample 0 (the start line) along the loop.
  for (let i = 1; i < n; i += 1) {
    length += Math.hypot(samples[i].x - samples[i - 1].x, samples[i].y - samples[i - 1].y);
    samples[i].dist = length;
  }
  length += Math.hypot(samples[0].x - samples[n - 1].x, samples[0].y - samples[n - 1].y);
  // Curvature: heading change per unit of distance, smoothed over neighbours.
  for (let i = 0; i < n; i += 1) {
    const a = Math.atan2(samples[(i + 2) % n].ty, samples[(i + 2) % n].tx);
    const b = Math.atan2(samples[(i - 2 + n) % n].ty, samples[(i - 2 + n) % n].tx);
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    let span = samples[(i + 2) % n].dist - samples[(i - 2 + n) % n].dist;
    if (span < 0) span += length;
    samples[i].curve = Math.abs(d) / Math.max(1, span);
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of samples) {
    if (s.x < minX) minX = s.x;
    if (s.y < minY) minY = s.y;
    if (s.x > maxX) maxX = s.x;
    if (s.y > maxY) maxY = s.y;
  }
  return {
    def,
    samples,
    count: n,
    length,
    halfWidth: TRACK_HALF_WIDTH,
    bounds: { minX, minY, maxX, maxY },
    decor: makeDecor(def, samples, length),
  };
}

/**
 * Fixed scenery for a track, placed once with a seeded generator: trees and
 * bushes kept clear of the road, tyre stacks guarding the sharpest corners,
 * and a grandstand beside the start straight. Deterministic per track.
 */
function makeDecor(def, samples, length) {
  const rng = makeRng(def.seed);
  const trees = [];
  const bushes = [];
  const tyres = [];
  const n = samples.length;
  // Trees and bushes: random spots, kept at least 110 units from the centreline.
  let tries = 0;
  while (trees.length < def.trees && tries < 4000) {
    tries += 1;
    const x = def.bounds[0] + rng.next() * (def.bounds[2] - def.bounds[0]);
    const y = def.bounds[1] + rng.next() * (def.bounds[3] - def.bounds[1]);
    const near = nearestSample(samples, x, y, 0);
    const d = Math.hypot(samples[near].x - x, samples[near].y - y);
    if (d < 118) continue;
    const r = rng.range(16, 30);
    trees.push({ x, y, r, shade: rng.range(0.85, 1.15) });
  }
  tries = 0;
  while (bushes.length < def.bushes && tries < 4000) {
    tries += 1;
    const x = def.bounds[0] + rng.next() * (def.bounds[2] - def.bounds[0]);
    const y = def.bounds[1] + rng.next() * (def.bounds[3] - def.bounds[1]);
    const near = nearestSample(samples, x, y, 0);
    const d = Math.hypot(samples[near].x - x, samples[near].y - y);
    if (d < 96) continue;
    bushes.push({ x, y, r: rng.range(7, 13) });
  }
  // Tyre stacks on the outside of the five sharpest corners.
  const byCurve = samples.map((s, i) => ({ i, curve: s.curve })).sort((a, b) => b.curve - a.curve);
  const taken = [];
  for (const c of byCurve) {
    if (taken.some((t) => Math.abs(t - c.i) < 24 || Math.abs(t - c.i) > n - 24)) continue;
    taken.push(c.i);
    const s = samples[c.i];
    const side = s.curve > 0 ? 1 : -1;
    for (let k = -1; k <= 1; k += 1) {
      const q = samples[(c.i + k * 6 + n) % n];
      tyres.push({ x: q.x + q.nx * side * (TRACK_HALF_WIDTH + 26), y: q.y + q.ny * side * (TRACK_HALF_WIDTH + 26) });
    }
    if (taken.length >= 5) break;
  }
  // Grandstand: beside the start straight, on the outside of the loop.
  const s0 = samples[0];
  const grandstand = {
    x: s0.x + s0.nx * (TRACK_HALF_WIDTH + 95),
    y: s0.y + s0.ny * (TRACK_HALF_WIDTH + 95),
    angle: Math.atan2(s0.ty, s0.tx),
  };
  return { trees, bushes, tyres, grandstand };
}

/**
 * Index of the centreline sample nearest (x, y). Searches a window around
 * `hint` first (cars move continuously, so the hint is almost always right)
 * and falls back to a full scan.
 */
export function nearestSample(samples, x, y, hint) {
  const n = samples.length;
  const window = 48;
  let best = -1;
  let bestD = Infinity;
  const scan = (from, to) => {
    for (let k = from; k <= to; k += 1) {
      const i = ((k % n) + n) % n;
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  };
  if (hint >= 0) scan(hint - window, hint + window);
  if (best < 0 || bestD > 120 * 120) {
    bestD = Infinity;
    scan(0, n - 1);
  }
  return best;
}

/** Distance along the loop (0..length) of sample `index`. */
export function sampleDistance(track, index) {
  return track.samples[((index % track.count) + track.count) % track.count].dist;
}

/** The sample `distance` units ahead of sample `index`, wrapping the loop. */
export function sampleAhead(track, index, distance) {
  const target = sampleDistance(track, index) + distance;
  const wrapped = ((target % track.length) + track.length) % track.length;
  let lo = 0;
  let hi = track.count - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.samples[mid].dist < wrapped) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Largest curvature in the next `distance` units of track from `index`. */
export function maxCurveAhead(track, index, distance) {
  let max = 0;
  let d = 0;
  let i = index;
  while (d < distance) {
    const s = track.samples[i];
    if (s.curve > max) max = s.curve;
    const next = track.samples[(i + 1) % track.count];
    d += Math.hypot(next.x - s.x, next.y - s.y);
    i = (i + 1) % track.count;
  }
  return max;
}

// The two circuits. Control points are in world units, y pointing down;
// the loop is driven clockwise (as seen on screen).

export const TRACKS = [
  {
    id: 'crescent',
    name: 'Crescent Bay',
    tagline: 'Fast sweepers along the bay',
    lengthKm: '3.4 km',
    difficulty: 'Flowing',
    seed: 101,
    trees: 46,
    bushes: 60,
    bounds: [120, 120, 3220, 2080],
    points: [
      { x: 620, y: 420 },
      { x: 1350, y: 300 },
      { x: 2150, y: 330 },
      { x: 2750, y: 520 },
      { x: 3020, y: 900 },
      { x: 2880, y: 1280 },
      { x: 2980, y: 1680 },
      { x: 2380, y: 1900 },
      { x: 1680, y: 1740 },
      { x: 1050, y: 1900 },
      { x: 480, y: 1740 },
      { x: 300, y: 1280 },
      { x: 360, y: 780 },
    ],
  },
  {
    id: 'ember',
    name: 'Ember Hairpin',
    tagline: 'Tight hairpins, late braking',
    lengthKm: '2.9 km',
    difficulty: 'Technical',
    seed: 202,
    trees: 52,
    bushes: 54,
    bounds: [120, 120, 3180, 2080],
    points: [
      { x: 520, y: 420 },
      { x: 1250, y: 300 },
      { x: 2050, y: 340 },
      { x: 2620, y: 560 },
      { x: 2780, y: 980 },
      { x: 2960, y: 1320 },
      { x: 2580, y: 1620 },
      { x: 2900, y: 1820 },
      { x: 2100, y: 1900 },
      { x: 1400, y: 1720 },
      { x: 760, y: 1880 },
      { x: 380, y: 1500 },
      { x: 640, y: 1120 },
      { x: 360, y: 760 },
    ],
  },
];
