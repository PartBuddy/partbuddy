// Lässt Codex (stärkstes Modell) die Zielbilder für UI 2027 erzeugen: je Auftrag 3 Richtungen A/B/C.
// node zielbilder.mjs <jobs.json> <ausgabeordner> [--nur name,name] [--parallel 3]
// Bilder, die schon da sind, werden übersprungen; ein gescheiterter Lauf steht in <job>/<v>.log.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [jobsFile, outDir] = process.argv.slice(2);
const flag = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const only = flag('nur', '')?.split(',').filter(Boolean) ?? [];
const parallel = Number(flag('parallel', '3'));
const MODEL = flag('modell', 'gpt-6.2-astra');
const { style, variants, jobs } = JSON.parse(readFileSync(jobsFile, 'utf8'));

const tasks = [];
for (const job of jobs) {
  if (only.length && !only.includes(job.name)) continue;
  const missing = (job.images ?? []).filter((p) => !existsSync(p));
  if (missing.length) { console.log(`wartet ${job.name}: Foto fehlt noch (${missing.join(', ')})`); continue; }
  for (const [key, direction] of Object.entries(variants)) {
    const dir = resolve(outDir, job.name);
    if (existsSync(join(dir, `${key}.png`))) continue;
    tasks.push({ job, key, direction, dir });
  }
}

function run({ job, key, direction, dir }) {
  mkdirSync(dir, { recursive: true });
  const prompt = [
    `Use your image generation tool to create ONE image and save it as ${key}.png in the current folder (${job.size ?? '1440x900'} px, scale with ffmpeg if needed). Do not write code, HTML or SVG.`,
    `Product: PartBuddy, a Windows desktop app for AI-assisted design of FDM 3D-printed parts (3D view of the part, structure tree, assistant chat, print check). This is a target design for 2027 at the level of the best professional desktop tools (Linear, Figma, Plasticity, Shapr3D, Fusion).`,
    `Subject: ${job.subject}`,
    job.content ? `Real content to show (use these exact German texts, no lorem ipsum, no gibberish): ${job.content}` : '',
    job.images?.length ? 'The attached screenshots show the current state of this exact surface in the app: keep its content and purpose, redesign the look and layout.' : '',
    `Design direction ${key}: ${direction}`,
    `Design system (must follow): ${style}`,
  ].filter(Boolean).join('\n\n');
  writeFileSync(join(dir, `${key}.prompt.txt`), prompt);
  const images = (job.images ?? []).map((p) => resolve(p));
  const args = ['exec', '-m', MODEL, '--enable', 'image_generation', '-s', 'workspace-write', '--skip-git-repo-check', '-C', dir, ...images.flatMap((p) => ['--image', p]), '-'];
  return new Promise((done) => {
    const started = Date.now();
    const child = spawn('codex', args, { cwd: dir, shell: true });
    let log = '';
    child.stdout.on('data', (d) => (log += d));
    child.stderr.on('data', (d) => (log += d));
    child.stdin.end(prompt);
    child.on('close', (code) => {
      writeFileSync(join(dir, `${key}.log`), log);
      const ok = existsSync(join(dir, `${key}.png`));
      console.log(`${ok ? 'ok ' : 'FEHLT'} ${job.name}/${key} ${Math.round((Date.now() - started) / 1000)} s (exit ${code})`);
      done();
    });
  });
}

const queue = [...tasks];
console.log(`${queue.length} Bilder, ${parallel} parallel, Modell ${MODEL}`);
await Promise.all(Array.from({ length: parallel }, async () => { while (queue.length) await run(queue.shift()); }));
