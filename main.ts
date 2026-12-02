// Meadowvale — main.ts
// Build script (Node 22, stdlib only, erasable TypeScript).
// Copies game/ and screenshots/ into the output directory and writes
// dossier.json with buildDossier from vendor/makefun-game.ts.
//
// Output directory resolution (never cwd-relative):
//   1. $MAKEFUN_OUTPUT_DIR, when set
//   2. /output, when it can be created
//   3. this script's own directory (the repository root)
//
// Run:  node main.ts
// The result is deterministic: running it twice (including once with
// cwd=/) produces byte-identical output.
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));

function resolveOutDir(): string {
  const env = process.env.MAKEFUN_OUTPUT_DIR;
  if (env && env.trim().length > 0) return env.trim();
  try {
    mkdirSync('/output', { recursive: true });
    return '/output';
  } catch {
    return SCRIPT_DIR;
  }
}

function main(): void {
  const outDir = resolveOutDir();
  const gameSrc = join(SCRIPT_DIR, 'game');
  const shotsSrc = join(SCRIPT_DIR, 'screenshots');
  if (!existsSync(gameSrc)) throw new Error('game/ not found next to main.ts');
  if (!existsSync(shotsSrc)) throw new Error('screenshots/ not found next to main.ts');

  mkdirSync(outDir, { recursive: true });
  // Start clean so stale files from an earlier build cannot linger.
  rmSync(join(outDir, 'game'), { recursive: true, force: true });
  rmSync(join(outDir, 'screenshots'), { recursive: true, force: true });
  rmSync(join(outDir, 'dossier.json'), { force: true });

  cpSync(gameSrc, join(outDir, 'game'), { recursive: true });
  cpSync(shotsSrc, join(outDir, 'screenshots'), { recursive: true });

  const dossier = buildDossier(outDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(outDir, 'dossier.json'), dossier);

  console.log(`Meadowvale build OK -> ${outDir}`);
  console.log(`dossier.json: ${dossier.length} bytes`);
}

main();
