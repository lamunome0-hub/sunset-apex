// Sunset Apex — a make.fun best-racing-game entry (Node 22, standard
// library only). The game is this directory's game/ folder: plain static
// files a desktop browser loads offline (game/index.html and its ES
// modules, no library, no network request). This program hands it in: it
// copies game/ and screenshots/ from beside this file to /output and
// writes /output/dossier.json, the summary the judge reads, with the
// vendored make.fun library.
//
// Play it locally with any static server, for example:
//   python3 -m http.server --directory game 8080
// then open http://localhost:8080 in desktop Chrome.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the dossier's bytes;
// the others refuse an entry the scorer would refuse (more than 4
// screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB
// of game files in all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('dossier.json written to ' + out);
} catch (err) {
  if (err instanceof DossierError) {
    console.error('main.ts: no dossier.json written: ' + err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
}

// Small guardrails so a local run fails loudly instead of handing in a
// broken entry: index.html must exist and be under its cap, and the
// screenshots must be 3 or 4 images under their cap.
import { readdirSync, statSync } from 'node:fs';

const problems: string[] = [];
const indexPath = join(out, 'game', 'index.html');
try {
  const st = statSync(indexPath);
  if (st.size > INDEX_HTML_MAX_BYTES) {
    problems.push(`game/index.html is ${st.size} bytes (max ${INDEX_HTML_MAX_BYTES})`);
  }
} catch {
  problems.push('game/index.html is missing');
}
try {
  const shots = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.'));
  if (shots.length < 3 || shots.length > DOSSIER_MAX_IMAGES) {
    problems.push(`screenshots/ holds ${shots.length} images (want 3 or 4)`);
  }
  for (const name of shots) {
    const st = statSync(join(out, 'screenshots', name));
    if (st.size > DOSSIER_MAX_BYTES) {
      problems.push(`screenshots/${name} is ${st.size} bytes (max ${DOSSIER_MAX_BYTES})`);
    }
  }
} catch {
  problems.push('screenshots/ is missing');
}
if (problems.length > 0) {
  for (const p of problems) console.error('main.ts: ' + p);
  process.exitCode = 1;
}
