// Packages the entry: copies game/ and screenshots/ beside this file into the output directory
// (MAKEFUN_OUTPUT_DIR or /output) and writes dossier.json there with the bounty's caps.
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

try {
  mkdirSync(out, { recursive: true });
  for (const name of ['game', 'screenshots']) {
    const src = join(here, name);
    const dst = join(out, name);
    rmSync(dst, { recursive: true, force: true });
    if (existsSync(src)) cpSync(src, dst, { recursive: true });
  }
  const bytes = buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(out, 'dossier.json'), bytes);
  const doc = JSON.parse(Buffer.from(bytes).toString('utf8')) as { text: string; images: unknown[] };
  console.log(`dossier.json written to ${out}: ${bytes.length} bytes, ${doc.images.length} screenshot(s), ${Buffer.byteLength(doc.text)} text bytes`);
} catch (err) {
  if (err instanceof DossierError) {
    console.log(`dossier refused: ${err.message}`);
    process.exit(1);
  }
  throw err;
}
