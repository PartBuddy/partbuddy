// Builds the 2027 colour scales from Radix Colors 3.0.0 (MIT) plus a brand accent scale, and checks contrast.
// node tokens2027.mjs <radix package dir> <out.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const [dir, out] = process.argv.slice(2);

const read = (file, name) => {
  const css = readFileSync(join(dir, file), 'utf8');
  return Array.from({ length: 12 }, (_, i) => new RegExp(`--${name}-${i + 1}: (#[0-9a-f]{6})`).exec(css)[1]);
};
const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const toOklch = (h) => {
  const [r, g, b] = hex2rgb(h).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), (Math.atan2(B, A) * 180) / Math.PI];
};
const fromOklch = ([L, C, H]) => {
  const A = C * Math.cos((H * Math.PI) / 180), B = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return '#' + rgb.map((c) => Math.round(Math.min(1, Math.max(0, gam(c))) * 255).toString(16).padStart(2, '0')).join('');
};
const lum = (h) => { const [r, g, b] = hex2rgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100; };

// Brand accent: Radix indigo's lightness and chroma per step, the brand hue; step 9 is the brand colour itself.
const brand = (base, nine) => {
  const hue = toOklch(nine)[2];
  return base.map((h, i) => (i === 8 ? nine : fromOklch([toOklch(h)[0], toOklch(h)[1], hue])));
};
const scales = {
  light: {
    gray: read('gray.css', 'gray'),
    sand: read('sand.css', 'sand'),
    accent: brand(read('indigo.css', 'indigo'), '#1f5fd1'),
    success: read('grass.css', 'grass'),
    warning: read('amber.css', 'amber'),
    danger: read('tomato.css', 'tomato'),
    info: read('cyan.css', 'cyan'),
  },
  dark: {
    gray: read('gray-dark.css', 'gray'),
    sand: read('sand-dark.css', 'sand'),
    accent: brand(read('indigo-dark.css', 'indigo'), '#2f6ad6'),
    success: read('grass-dark.css', 'grass'),
    warning: read('amber-dark.css', 'amber'),
    danger: read('tomato-dark.css', 'tomato'),
    info: read('cyan-dark.css', 'cyan'),
  },
};
// Checks: text steps 11/12 on app backgrounds 1–3 ≥ 4.5; step 7/8 borders on 1/2 ≥ 3 for controls; white on accent 9 ≥ 4.5.
const checks = [];
for (const [mode, s] of Object.entries(scales)) for (const neutral of ['gray', 'sand']) {
  const n = s[neutral];
  for (const bg of [0, 1, 2]) {
    checks.push([mode, neutral, `text 12 on ${bg + 1}`, ratio(n[11], n[bg]), 4.5]);
    checks.push([mode, neutral, `text 11 on ${bg + 1}`, ratio(n[10], n[bg]), 4.5]);
    checks.push([mode, neutral, `accent 11 on ${bg + 1}`, ratio(s.accent[10], n[bg]), 4.5]);
    for (const k of ['success', 'warning', 'danger', 'info']) checks.push([mode, neutral, `${k} 11 on ${bg + 1}`, ratio(s[k][10], n[bg]), 4.5]);
  }
  checks.push([mode, neutral, 'control border 8 on 2', ratio(n[7], n[1]), 3]);
  checks.push([mode, neutral, 'focus accent 8 on 1', ratio(s.accent[7], n[0]), 3]);
  checks.push([mode, neutral, 'focus accent 9 on 1', ratio(s.accent[8], n[0]), 3]);
}
checks.push(['light', '-', 'white on accent 9', ratio('#ffffff', scales.light.accent[8]), 4.5]);
checks.push(['dark', '-', 'white on accent 9', ratio('#ffffff', scales.dark.accent[8]), 4.5]);
const failed = checks.filter((c) => c[3] < c[4]);
writeFileSync(out, JSON.stringify({ source: '@radix-ui/colors 3.0.0 (MIT); accent = Radix indigo L/C with brand hue, step 9 = brand', scales, failed, checks }, null, 1));
console.log('accent light', scales.light.accent.join(' '));
console.log('accent dark ', scales.dark.accent.join(' '));
console.log('failed:', failed.length ? failed.map((f) => f.join(' ')).join('\n') : 'none');

// Semantic tokens: where a Radix step misses WCAG on PartBuddy's backgrounds, darken (light) or lighten (dark) it in OKLCH until it passes.
const ensure = (fg, bgs, min, dark) => {
  let [L, C, H] = toOklch(fg);
  let hex = fg;
  while (bgs.some((bg) => ratio(hex, bg) < min) && L > 0.05 && L < 0.98) {
    L += dark ? 0.005 : -0.005;
    hex = fromOklch([L, C, H]);
  }
  return hex;
};
const semantic = (mode, neutral) => {
  const s = scales[mode], n = s[neutral], dark = mode === 'dark';
  const bgs = [n[0], n[1], n[2]];
  const status = (k) => ({ [`${k}`]: ensure(s[k][10], bgs, 4.5, dark), [`${k}-solid`]: k === 'warning' ? s[k][8] : ensure(s[k][8], ['#ffffff'], 4.5, false), [`${k}-subtle`]: s[k][2], [`${k}-border`]: s[k][6] });
  return {
    canvas: n[1], surface: n[0], 'surface-sunken': n[2], 'surface-raised': dark ? n[2] : n[0], 'surface-overlay': dark ? n[3] : n[0],
    'surface-hover': n[3], 'surface-pressed': n[4], 'surface-selected': s.accent[3], 'surface-selected-hover': s.accent[4],
    separator: n[5], border: n[6], 'border-strong': ensure(n[7], [n[0], n[1]], 3, dark), 'border-hover': n[7],
    text: n[11], 'text-muted': n[10], 'text-subtle': ensure(n[9], bgs, 4.5, dark), 'text-disabled': n[8], 'text-on-accent': '#ffffff',
    accent: s.accent[8], 'accent-hover': s.accent[9], 'accent-pressed': dark ? s.accent[7] : s.accent[10], 'accent-text': ensure(s.accent[10], bgs, 4.5, dark), 'accent-subtle': s.accent[2], 'accent-border': s.accent[6],
    focus: s.accent[8],
    ...status('success'), ...status('warning'), ...status('danger'), ...status('info'),
  };
};
const css = [];
for (const neutral of ['sand', 'gray']) for (const mode of ['light', 'dark']) {
  const t = semantic(mode, neutral);
  css.push(`/* ${neutral} · ${mode} */\n:root[data-neutral="${neutral}"]${mode === 'dark' ? '[data-theme="dark"]' : ''} {\n${Object.entries(t).map(([k, v]) => `  --cs-color-${k}: ${v};`).join('\n')}\n}`);
  const n = scales[mode][neutral];
  const bad = Object.entries(t).filter(([k]) => /^(text|text-muted|text-subtle|accent-text|success|warning|danger|info)$/.test(k)).flatMap(([k, v]) => [0, 1, 2].filter((i) => ratio(v, n[i]) < 4.5).map((i) => `${k} on ${i + 1}: ${ratio(v, n[i])}`));
  console.log(neutral, mode, bad.length ? bad.join(', ') : 'all text ≥ 4.5', '| border-strong on 2:', ratio(t['border-strong'], n[1]), '| focus on 1:', ratio(t.focus, n[0]));
}
writeFileSync(out.replace(/\.json$/, '.css'), css.join('\n\n') + '\n');
