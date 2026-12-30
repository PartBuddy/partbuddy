import '@fontsource-variable/inter';
import i18next from 'i18next';
import ICU from 'i18next-icu';
import { createRoot } from 'react-dom/client';
import { initReactI18next } from 'react-i18next';

import './v2027.css';
// The 2027 values override the current tokens for this page only (loaded after v2027.css).
import '../../../../docs/ui-2027/tokens-2027.css';
import { run } from './actions';
import { App } from './App';
import de from './i18n/de.json';
import en from './i18n/en.json';
import { frames, startStates, useV, views, workStates, type Store } from './store';

function pick<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  return allowed.find((a) => a === value) ?? fallback;
}

// The page is steered by its URL, so every photo is reproducible.
const q = new URLSearchParams(window.location.search);
const view = pick(q.get('view'), views, 'workspace');
useV.setState({
  view,
  startState: pick(q.get('state'), startStates, 'projects'),
  work: pick(q.get('state'), workStates, 'done'),
  theme: q.get('theme') === 'dark' ? 'dark' : 'light',
  contrast: q.get('contrast') === 'more',
  neutral: q.get('neutral') === 'gray' ? 'gray' : 'sand',
  lang: q.get('lang') === 'en' ? 'en' : 'de',
  frame: pick(q.get('frame'), frames, 'fill'),
  bar: q.get('bar') !== '0',
  zoom: Number(q.get('zoom') ?? 1) || 1,
  checkOpen: q.get('open') === 'check',
  palette: { open: q.get('open') === 'palette', query: q.get('q') ?? '' },
  settingsSection: q.get('section') ?? 'general',
  dialog: (['saveVersion', 'deleteForever', 'template'] as const).find((d) => d === q.get('dialog')) ?? null,
});

/** Theme, contrast, neutral tone, language and UI zoom go to <html> before React renders (the 3D view reads tokens). */
function apply(s: Store) {
  const root = document.documentElement;
  root.dataset.theme = s.theme;
  root.dataset.neutral = s.neutral;
  if (s.contrast) root.dataset.contrast = 'more';
  else delete root.dataset.contrast;
  root.lang = s.lang;
  root.style.zoom = s.zoom === 1 ? '' : String(s.zoom);
  root.style.colorScheme = s.theme;
  if (i18next.isInitialized && i18next.language !== s.lang) void i18next.changeLanguage(s.lang);
}
apply(useV.getState());
useV.subscribe(apply);

void i18next
  .use(ICU)
  .use(initReactI18next)
  .init({
    resources: { de: { translation: de }, en: { translation: en } },
    lng: useV.getState().lang,
    fallbackLng: false,
    keySeparator: false,
    nsSeparator: false,
    interpolation: { escapeValue: false },
    returnNull: false,
  });

const root = document.getElementById('root');
if (!root) throw new Error('Root element missing');
// No StrictMode: its double effects leave the viewport prototype's camera controls on a disposed instance.
createRoot(root).render(<App />);

// `toasts=1` shows the notification set (progress, undo, error) for the photos.
if (q.get('toasts') === '1') window.setTimeout(() => ['project.export3mf', 'edit.undo', 'project.exportStep'].forEach(run), 300);
