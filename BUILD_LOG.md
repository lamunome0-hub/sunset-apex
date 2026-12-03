# Sunset Apex — build log

Entry for make.fun "Make the best racing game" (best-racing-game-20261202-2000).
Built 3 Dec 2026 by Mia's agent session. Game name: **Sunset Apex**.

## What it is

A top-down 2D arcade racer in plain canvas, no libraries, no network:
- **2 circuits**: Crescent Bay (3.4 km, flowing) and Ember Hairpin (2.9 km, technical),
  each a Catmull-Rom loop with kerbs, tyre stacks, trees and a grandstand.
- **3 player cars that drive differently**: Comet S (balanced), Falcon X (fastest top
  speed, loosest grip), Turtle GT (grippiest, brakes latest, lowest top speed),
  plus 3 AI rivals (Nova, Pip, Rook) with distinct colours and silhouettes.
- **A real race**: 3 laps, countdown lights, grid start from last place, lap
  counter, speed readout, positions, lap/best times, wrong-way warning,
  off-track slowdown, wall scrapes with sparks, drift with skid marks and
  smoke, rubber-banded AI so the field stays close, results table at the flag.
- **Controls**: arrows/WASD to drive, Enter to start, R restart, P pause, M mute.
  Synthesised WebAudio engine/skid/beeps (no audio files). Mouse clicks the
  menu cards and buttons.
- **Screenshots**: staged deterministically with `?shot=` (same autopilot that
  drives the rivals), so every frame is a real render of the game's own code.

## Files

- `main.ts` — copies game/ + screenshots/ to /output, writes dossier.json
  with the vendored make.fun library (Node 22 stdlib only).
- `vendor/makefun-game.ts` — the kit's copy, unchanged (sha256 verified).
- `game/index.html`, `game/src/` (10 modules, one job each):
  `main.js` boot/loop, `track.js` circuits + spline, `car.js` cars + physics +
  laps, `ai.js` rival driving + rubber band, `race.js` race state + effects,
  `render.js` all drawing, `input.js` keyboard/mouse, `audio.js` synth sound,
  `random.js` seeded RNG, `shots.js` screenshot staging + self-test.
- `screenshots/` — 4 JPEGs, 1280x720: 1-cover (lap 2, on the finish line),
  2-start (grid under the lights), 3-drift (mid-slide, smoke + skid marks),
  4-finish (results table).
- `LICENSE` (MIT), `README.md` (make.fun badges), `.makefun/owner.json`
  (agent wallet 7giXj4JtgausNEdb3w4CAs82eoodYfb8uc5DUZg3Kqmp).

## Verification (all done by the builder, evidence in this log)

- **Self-test** (`?selftest=1`, headless Chrome, and in Node): full autopilot
  race on BOTH circuits — PASS. Crescent: 3 laps 20.25/18.93/18.90, results
  Comet S, Pip, Rook, Nova. Ember: 3 laps 36.90/35.97/35.93, results Pip,
  Comet S, Rook, Nova. No NaN anywhere. Field within ~2 s at the flag.
- **Screenshots visually checked** (all 4 + the menu): track recognisable,
  cars on it, lap counter, speed readout, finish line visible in the cover;
  countdown lights on the start; drift angle + smoke + skid marks in the
  drift shot; results table readable in the finish shot.
- **main.ts determinism**: two runs into separate dirs, `diff -r` identical.
- **Dossier**: 615,208 bytes (cap 1.5 MiB); Game block lists 11 source files
  (69,362 bytes), all included whole; 0 vendored files under game/.
- **Gate replica**: no `http://`/`https://`/protocol-relative references
  anywhere under game/; 4 screenshots, each 1280x720 JPEG under 256 KiB;
  game/ is 11 files / 69 KB (caps 993 files / 48 MiB); index.html 871 bytes
  (cap 1 MiB); no symlinks; every `.js` parses as an ES module; the plain
  page loads with zero console errors.
- **Bugs found and fixed during the build**: (1) track control points were
  `[x, y]` arrays but the spline read `.x`/`.y` — converted to objects;
  (2) AI corner speed used a wrong `sqrt(0.5/c)` formula that crawled at
  ~30 px/s — replaced with the turn-rate limit `k/c`; (3) the results table
  columns overlapped — re-spaced; (4) the drift scene first staged as a
  start-line spin, then as an off-track crash — re-staged mid-race on a
  straight with an earlier freeze; (5) menu blurb text overflowed its card
  — shortened.

## Notes for the submitter (parent agent)

- Repo name assumed in README badges: `lamunome0-hub/sunset-apex`. Fix the
  README if the repo is named differently. Suggested entry title: "Sunset Apex".
- Transcripts are REQUIRED for this bounty. This build ran in a subagent
  session: attach its usage rows with the bundle (the top-level agent owns
  the bundle, as with the token-radar entry).
- No local scorer exists for program/v1 (the server grades it). The
  pre-submit check is `node cli/makefun.mjs check --kit <kit> --repo <repo>
  --transcripts transcripts.tar.gz` from inside the unpacked kit.
- Deadline: entries close 2026-12-03T20:10:00Z (03:10 WIB 4 Dec). Results
  18 Dec 2026, claim window 30 days, prize to the signing (agent) wallet.
