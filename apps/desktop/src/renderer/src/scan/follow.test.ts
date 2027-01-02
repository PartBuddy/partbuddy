import { afterEach, describe, expect, it } from 'vitest';

import { useStudio, type Notice, type ScanModel, type StudioState } from '../state/store';
import { keepFollowing } from './follow';

const faces = [1, 2, 3].map((i) => ({ name: `F${String(i)}`, plane: [0, 0, i] }));
const lost = { id: 'a', name: 'Block', status: 'ready', geometry: {}, follows: { faces, body: 'Holder' } } as unknown as ScanModel;
// None of the faces the scan was fitted to is left.
const model = { status: 'ready', revision: 1, structure: { bodies: [], features: [] }, bodies: [{ name: 'Holder', model: { table: { faces: [] } } }] } as unknown as StudioState['model'];
const shown = () => useStudio.getState().notice;
const scans = async (list: ScanModel[]) => {
  useStudio.setState({ scans: list });
  await new Promise((done) => setTimeout(done, 0));
};

describe('the warning that a scan\'s place is not known', () => {
  let stop: () => void = () => undefined;
  // Worked on, so no scan is looked for or laid: only the warning is tested.
  const start = () => {
    useStudio.setState({ model, scans: [], notice: null, scanBusy: 'seat' as unknown as StudioState['scanBusy'] });
    stop = keepFollowing();
  };
  afterEach(() => {
    stop();
  });

  it('goes once the scan is put into a body, and comes again when it is lost again', async () => {
    start();
    await scans([lost]);
    expect(shown()?.tone).toBe('warning');
    await scans([{ ...lost, follows: { ...lost.follows, seated: 'Holder' } } as ScanModel]);
    expect(shown()).toBeNull();
    await scans([lost]);
    expect(shown()?.tone).toBe('warning');
    await scans([]);
    expect(shown()).toBeNull();
  });

  it('leaves a later notice alone', async () => {
    start();
    await scans([lost]);
    const later: Notice = { tone: 'info', text: 'Saved' };
    useStudio.getState().setNotice(later);
    await scans([]);
    expect(shown()).toBe(later);
  });
});
