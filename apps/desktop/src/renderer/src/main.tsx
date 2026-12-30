import { StrictMode } from 'react';
import i18n from 'i18next';
import { createRoot } from 'react-dom/client';

import { App } from './App';
import { platform } from './platform';
import { buttonClass } from './ui/Button';
import { applyLanguage, initI18n, localeFrom } from './i18n';
import '@fontsource-variable/inter';
import './styles.css';
import { readGraphics } from './viewer/readGraphics';

initI18n(localeFrom(navigator.language));
// The graphics are read now, while the GPU process is idle: the WebGL context this takes was made when the view first
// opened, and under software GL (SwiftShader) it waited there 0.4-1 s in the renderer for the GPU process to finish
// drawing the window; made here, it takes a few milliseconds. The start page picture draws in it later (readGraphics.ts).
readGraphics();
// The window starts in the language of the app's start (`--lang`, which tests also set); a language chosen since then
// holds after a reload too, as the crash screen's "Reload" does.
if ((performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload') {
  void platform()
    .settings.general()
    // shortcut: "system" keeps the start language, so a switch back to "system" in this session reverts on a reload;
    // pass the start's --lang to the renderer if that ever matters.
    .then((info) => {
      if (info.language !== 'system') applyLanguage(info);
    }, (error: unknown) => {
      console.warn(`language setting could not be read: ${error instanceof Error ? error.message : String(error)}`);
    });
}

const root = document.getElementById('root');
if (!root) throw new Error('Root element missing');

// `?gallery` shows every control in every state for the UI screenshots (e2e/ui-gallery.spec.ts).
if (new URLSearchParams(location.search).has('gallery')) {
  void import('./ui/Gallery').then(({ Gallery }) => {
    createRoot(root).render(
      <StrictMode>
        <Gallery />
      </StrictMode>,
    );
  });
} else {
  createRoot(root, {
    // React drops the whole interface on an uncaught error; the stack goes to the log (main reads
    // console errors) and the window says so instead of turning white.
    onUncaughtError: (error) => {
      if (document.querySelector('[data-testid="crash-screen"]')) return;
      console.error(`interface crashed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
      const title = document.createElement('h1');
      title.textContent = i18n.t('app.crashed.title');
      title.className = 'text-lg font-semibold text-text';
      const message = document.createElement('p');
      message.textContent = i18n.t('app.crashed.text');
      message.className = 'max-w-text-max text-center text-sm text-text-muted';
      const reload = document.createElement('button');
      reload.textContent = i18n.t('app.crashed.reload');
      reload.className = buttonClass('primary');
      reload.onclick = () => {
        reload.disabled = true;
        location.reload();
      };
      const log = document.createElement('button');
      log.textContent = i18n.t('app.crashed.openLog');
      log.className = buttonClass('secondary');
      log.onclick = () => {
        void platform().settings.revealLog();
      };
      const actions = document.createElement('div');
      actions.className = 'flex gap-2';
      actions.append(reload, log);
      // Outside React's container: React empties #root after this call, which left the screen blank (UI 2027 A0c).
      const screen = document.createElement('div');
      screen.setAttribute('role', 'alert');
      screen.dataset.testid = 'crash-screen';
      screen.className = 'fixed inset-0 flex flex-col items-center justify-center gap-3 bg-canvas p-6 text-md text-text';
      screen.replaceChildren(title, message, actions);
      root.hidden = true;
      document.body.append(screen);
      reload.focus();
    },
  }).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
