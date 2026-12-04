import { createRoot } from 'react-dom/client';
import { Object3D } from 'three';

import '../../../../docs/ui-2027/tokens-2027.css';
import { readColors } from './colors';
import { loadScene } from './models';
import { readParams } from './params';
import { probe } from './probe';
import { Viewport } from './Viewport';

// CAD convention: Z is up (as in the app and the clickdummy viewer).
Object3D.DEFAULT_UP.set(0, 0, 1);

const params = readParams(window.location.search);
document.documentElement.dataset.theme = params.theme === 'dunkel' ? 'dark' : 'light';
Object.assign(document.body.style, { margin: '0', overflow: 'hidden', background: 'var(--cs-viewer-background-bottom)' });

const root = document.getElementById('root');
if (!root) throw new Error('Root element missing');
Object.assign(root.style, { position: 'fixed', inset: '0' });

loadScene(params.model)
  .then((scene) => {
    createRoot(root).render(<Viewport params={params} scene={scene} colors={readColors()} />);
  })
  .catch((error: unknown) => {
    probe.error = error instanceof Error ? error.message : String(error);
    root.textContent = probe.error;
  });
