// Generates the colour blocks of tokens.css from Radix Colors 3.0.0 (MIT) plus the brand accent (UI 2027, A1).
// node tools/colors.mjs <radix package dir>   → prints the light and the dark block.
// Neutral "sand", accent = Radix indigo lightness/chroma with the brand hue, step 9 = brand colour (decision 2026-12-04).
// Where a Radix step misses a contrast pair of src/contrast-pairs.js, it is moved in OKLCH lightness until it passes.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const [dir] = process.argv.slice(2);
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
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), (Math.atan2(B, A) * 180) / Math.PI];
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
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** Moves fg darker (or lighter) until it reaches min against every background. */
const ensure = (fg, bgs, min, lighter) => {
  let [L, C, H] = toOklch(fg);
  let hex = fg;
  while (bgs.some((bg) => ratio(hex, bg) < min + 0.05) && L > 0.03 && L < 0.99) {
    L += lighter ? 0.004 : -0.004;
    hex = fromOklch([L, C, H]);
  }
  return hex;
};
const brand = (base, nine) => base.map((h, i) => (i === 8 ? nine : fromOklch([toOklch(h)[0], toOklch(h)[1], toOklch(nine)[2]])));

function block(mode) {
  const dark = mode === 'dark';
  const sfx = dark ? '-dark' : '';
  const n = read(`sand${sfx}.css`, 'sand');
  const a = brand(read(`indigo${sfx}.css`, 'indigo'), dark ? '#2f6ad6' : '#1f5fd1');
  const st = { success: read(`grass${sfx}.css`, 'grass'), warning: read(`amber${sfx}.css`, 'amber'), danger: read(`tomato${sfx}.css`, 'tomato'), info: read(`cyan${sfx}.css`, 'cyan') };
  const c = {
    canvas: dark ? n[0] : n[1],
    // Light panels are pure white: third-party text colours (Shiki's comments, #6E7781) keep 4.5:1 there (UI 2027, A1).
    surface: dark ? n[1] : '#ffffff',
    'surface-sunken': dark ? n[0] : n[2],
    'surface-raised': dark ? n[2] : '#ffffff',
    'surface-hover': n[3],
    // Dark: step 4 with 60 % of its colour and a touch darker, so a chosen row reads calm, not like a button (A19a).
    'surface-selected': dark ? fromOklch([toOklch(a[3])[0] - 0.01, toOklch(a[3])[1] * 0.6, toOklch(a[3])[2]]) : a[3],
    'surface-pressed': n[4],
    border: n[5],
    'border-hover': n[7],
    'text-on-accent': '#ffffff',
    'accent-subtle': a[2],
    'accent-border': a[6],
  };
  const backs = [c.canvas, c.surface, c['surface-sunken'], c['surface-raised']];
  const rows = [...backs, c['surface-hover'], c['surface-selected'], c['surface-pressed']];
  c['border-strong'] = ensure(n[7], backs, 3, dark);
  c.text = n[11];
  c['text-muted'] = ensure(n[10], rows, 4.5, dark);
  c['text-subtle'] = ensure(n[9], rows, 4.5, dark);
  c['text-disabled'] = n[8];
  c.accent = a[8];
  // Hover and pressed step the accent's lightness down (light) or up (dark) and keep white text at 4.5:1.
  const shift = (hex, dL) => { const [L, C, H] = toOklch(hex); return fromOklch([L + dL, C, H]); };
  c['accent-hover'] = ensure(shift(a[8], dark ? 0.03 : -0.04), ['#ffffff'], 4.5, false);
  c['accent-pressed'] = ensure(shift(a[8], dark ? -0.03 : -0.08), ['#ffffff'], 4.5, false);
  c['accent-text'] = ensure(a[10], [...backs, c['accent-subtle']], 4.5, dark);
  c.focus = ensure(a[8], backs, 3, dark);
  for (const [k, s] of Object.entries(st)) {
    c[`${k}-subtle`] = s[2];
    c[k] = ensure(s[10], [...backs, s[2]], 4.5, dark);
    c[`${k}-border`] = s[6];
  }
  c['danger-solid'] = ensure(st.danger[8], ['#ffffff'], 4.5, false);
  c['danger-solid-hover'] = ensure(fromOklch([toOklch(c['danger-solid'])[0] - 0.04, toOklch(c['danger-solid'])[1], toOklch(c['danger-solid'])[2]]), ['#ffffff'], 4.5, false);
  c['danger-solid-pressed'] = ensure(fromOklch([toOklch(c['danger-solid'])[0] - 0.08, toOklch(c['danger-solid'])[1], toOklch(c['danger-solid'])[2]]), ['#ffffff'], 4.5, false);
  return c;
}
for (const mode of ['light', 'dark']) {
  console.log(`/* ${mode} */`);
  for (const [k, v] of Object.entries(block(mode))) console.log(`  --cs-color-${k}: ${v};`);
}
