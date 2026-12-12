#!/usr/bin/env node
// Keeps the website (PartBuddy/partbuddy.github.io) in step with the app; used by
// .github/workflows/site-sync.yml, runnable by hand for a check.
//
//   node tools/site-sync.mjs content <website-dir>
//     copies site/site-content.json, its German twin site-content.de.json (same structure, checked
//     here), the schema and site/whats-new.de.md to <website-dir>/src/data/ and writes the release
//     snapshot <website-dir>/src/data/releases.json from the GitHub API (GITHUB_TOKEN, read).
//   node tools/site-sync.mjs check
//     only checks that site-content.de.json has the structure of site-content.json and that both
//     whats-new files name the same version (site-check.yml runs it on pull requests).
//   node tools/site-sync.mjs pr <website-dir> <branch> <title>
//     commits what changed in <website-dir> to <branch>, pushes it and opens a pull request
//     unless one is open (SITE_REPO_TOKEN: contents + pull requests write on the website repo).
//
// DRY_RUN=1 prints what would be pushed and requested instead of doing it.
import { execFileSync } from 'node:child_process';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [mode, website, branch, title] = process.argv.slice(2);
const dry = process.env.DRY_RUN === '1';
const APP = process.env.GITHUB_REPOSITORY ?? 'PartBuddy/partbuddy';
const SITE = 'PartBuddy/partbuddy.github.io';

async function api(path, token, init = {}) {
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'partbuddy-site-sync', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
  });
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

// The German facts must say the same things: same keys, same list lengths, same pictures.
function sameShape(en, de, at = 'site-content') {
  if (Array.isArray(en) !== Array.isArray(de) || typeof en !== typeof de) throw new Error(`${at}: English and German differ in type`);
  if (Array.isArray(en)) {
    if (en.length !== de.length) throw new Error(`${at}: ${en.length} entries in English, ${de.length} in German`);
    en.forEach((v, i) => sameShape(v, de[i], `${at}[${i}]`));
  } else if (en && typeof en === 'object') {
    const [a, b] = [Object.keys(en).sort().join(), Object.keys(de).sort().join()];
    if (a !== b) throw new Error(`${at}: keys differ (${a} / ${b})`);
    for (const k of Object.keys(en)) {
      if ((k === 'shot' || k === 'size') && en[k] !== de[k]) throw new Error(`${at}.${k}: "${en[k]}" in English, "${de[k]}" in German`);
      sameShape(en[k], de[k], `${at}.${k}`);
    }
  }
}

function check() {
  const read = (f) => readFileSync(join(repo, 'site', f), 'utf8');
  sameShape(JSON.parse(read('site-content.json')), JSON.parse(read('site-content.de.json')));
  const [en, de] = ['whats-new.md', 'whats-new.de.md'].map((f) => read(f).split(/\r?\n/)[0]);
  if (en !== de) throw new Error(`whats-new.md starts with "${en}", whats-new.de.md with "${de}": write both for the same version`);
  console.log('[site-sync] English and German site content match');
}

async function content() {
  const data = join(website, 'src', 'data');
  check();
  for (const f of ['site-content.json', 'site-content.de.json', 'site-content.schema.json', 'whats-new.de.md']) copyFileSync(join(repo, 'site', f), join(data, f));
  // Published releases only, with the fields src/lib/releases.ts of the website reads.
  const list = await api(`/repos/${APP}/releases?per_page=30`, process.env.GITHUB_TOKEN);
  const releases = list
    .filter((r) => !r.draft)
    .map(({ tag_name, published_at, html_url, body, draft, prerelease, assets }) => ({
      tag_name, published_at, html_url, body, draft, prerelease,
      assets: assets.map(({ name, browser_download_url }) => ({ name, browser_download_url })),
    }));
  writeFileSync(join(data, 'releases.json'), `${JSON.stringify(releases, null, 2)}\n`);
  console.log(`[site-sync] content copied, ${releases.length} releases in the snapshot`);
}

async function pullRequest() {
  if (!branch || !title) throw new Error('usage: pr <website-dir> <branch> <title>');
  const git = (...args) => execFileSync('git', ['-C', website, ...args], { encoding: 'utf8' }).trim();
  git('add', '-A');
  if (!git('status', '--porcelain')) return console.log('[site-sync] nothing changed, no pull request');
  const files = git('diff', '--cached', '--stat');
  if (dry) return console.log(`[site-sync] DRY_RUN: would push ${branch} and open "${title}"\n${files}`);
  git('switch', '-C', branch);
  git('-c', 'user.name=partbuddy-site-sync', '-c', 'user.email=site-sync@users.noreply.github.com', 'commit', '-q', '-m', title);
  const token = process.env.SITE_REPO_TOKEN;
  // The checkout keeps no credentials (persist-credentials: false); the token goes only into this push.
  git('push', '-f', `https://x-access-token:${token}@github.com/${SITE}.git`, `HEAD:refs/heads/${branch}`);
  const [owner] = SITE.split('/');
  const open = await api(`/repos/${SITE}/pulls?state=open&head=${owner}:${branch}`, token);
  if (open.length) return console.log(`[site-sync] updated ${open[0].html_url}`);
  const source = process.env.GITHUB_SERVER_URL ? `${process.env.GITHUB_SERVER_URL}/${APP}/actions/runs/${process.env.GITHUB_RUN_ID}` : APP;
  const pr = await api(`/repos/${SITE}/pulls`, token, {
    method: 'POST',
    body: JSON.stringify({ title, head: branch, base: 'main', body: `Generated by the site-sync workflow of the app repository (${source}).\n\n${'```'}\n${files}\n${'```'}` }),
  });
  console.log(`[site-sync] opened ${pr.html_url}`);
}

if (mode === 'check') check();
else if (!website) throw new Error('usage: check | content <website-dir> | pr <website-dir> <branch> <title>');
else if (mode === 'content') await content();
else if (mode === 'pr') await pullRequest();
else throw new Error(`unknown mode ${mode}`);
