import type { TFunction } from 'i18next';
import i18next from 'i18next';
import { BufferAttribute, BufferGeometry } from 'three';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { initI18n } from '../i18n';
import { useStudio, type BodyModel, type ModelState } from '../state/store';
import { buildForm, cutPocket, endWork, insertPiece, keepCut } from './actions';
import { askScanWorker } from './worker';

vi.mock('./worker', async (original) => ({ ...(await original<object>()), askScanWorker: vi.fn(), endScanWorker: vi.fn() }));

const pocket = vi.fn();
const others = vi.fn();
const settled = () => new Promise((done) => setTimeout(done, 0));
const notice = () => useStudio.getState().notice;
const t: TFunction = i18next.t.bind(i18next);

/** A revision as the view has it: what SolidCraft hides is in the structure only. */
function design(documentId: string, revision: number, { visible = true, steps = [1, 2], suppressed = false } = {}): ModelState {
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(9), 3)).setIndex([0, 1, 2]);
  const body = { name: 'Holder', model: { geometry, table: { faces: [] } } } as unknown as BodyModel;
  const structure = { features: steps.map((id) => ({ id, suppressed: suppressed && id === 2, rolledBack: false })), marker: null, bodies: [{ name: 'Holder', visible, feature: 1 }], sketches: [] };
  return { status: 'ready', documentId, revision, designName: '', bodies: visible ? [body] : [], sketches: [], structure } as unknown as ModelState;
}

describe('a pocket cut while something else happens', () => {
  beforeAll(() => {
    Object.assign(globalThis, { document: { documentElement: {} }, window: { partbuddy: { scans: { pocket, piece: others, sketch: others, freeform: others } } } });
    initI18n('en');
  });
  beforeEach(() => {
    endWork();
    vi.mocked(askScanWorker).mockReset().mockResolvedValue({ least: 0.38, low: 0.4, tight: new Float32Array() });
    pocket.mockReset();
    useStudio.setState({ notice: null, model: design('a', 1, { steps: [1] }), scanHull: { stl: new Uint8Array(), clearance: 0.4, near: new BufferGeometry(), filled: null } as never });
  });

  it('says a refusal in its own project only, however soon the other one is opened', async () => {
    const refused = { ok: false, reason: 'refused', detail: 'no body' };
    // The answer comes before the other project is shown: opening it waits for SolidCraft.
    pocket.mockResolvedValueOnce(refused);
    await cutPocket('scan', 'Holder', t);
    expect(notice()?.tone).toBe('danger');
    useStudio.setState({ model: design('b', 1) });
    endWork();
    expect(notice()).toBeNull();
    // And after.
    useStudio.setState({ model: design('a', 1), scanHull: { stl: new Uint8Array(), clearance: 0.4, near: new BufferGeometry(), filled: null } as never });
    let answer: (cut: unknown) => void = () => undefined;
    pocket.mockReturnValueOnce(new Promise((done) => (answer = done)));
    const cutting = cutPocket('scan', 'Holder', t);
    useStudio.setState({ model: design('b', 1) });
    answer(refused);
    await cutting;
    expect(notice()).toBeNull();
  });

  it('measures a body hidden while it is cut once it is shown again', async () => {
    pocket.mockResolvedValueOnce({ ok: true, revision: 2 });
    const cutting = cutPocket('scan', 'Holder', t);
    useStudio.setState({ model: design('a', 3, { visible: false }) });
    await cutting;
    expect(useStudio.getState().scanBusy).toBe(false);
    expect(notice()?.text).toContain('"Holder"');
    expect(askScanWorker).not.toHaveBeenCalled();
    useStudio.setState({ model: design('a', 4) });
    await settled();
    expect(notice()?.text).toContain('at least 0.38 mm of room');
  });

  it('measures again when the body was hidden while it was measured', async () => {
    pocket.mockResolvedValueOnce({ ok: true, revision: 2 });
    useStudio.setState({ model: design('a', 2) });
    vi.mocked(askScanWorker).mockImplementationOnce(() => {
      useStudio.setState({ model: design('a', 3, { visible: false }) });
      return Promise.resolve({ least: 0.38, low: 0.4, tight: new Float32Array() });
    });
    await cutPocket('scan', 'Holder', t);
    useStudio.setState({ model: design('a', 4) });
    await settled();
    expect(askScanWorker).toHaveBeenCalledTimes(2);
    expect(notice()?.text).toContain('at least 0.38 mm of room');
  });

  it('measures nothing once the pocket was taken back while the body was hidden', async () => {
    pocket.mockResolvedValueOnce({ ok: true, revision: 2 });
    const cutting = cutPocket('scan', 'Holder', t);
    useStudio.setState({ model: design('a', 3, { visible: false }) });
    await cutting;
    useStudio.setState({ model: design('a', 5, { steps: [1] }) });
    useStudio.setState({ model: design('a', 6) });
    await settled();
    expect(askScanWorker).not.toHaveBeenCalled();
  });

  it('measures again when the body was hidden and shown again within one measurement', async () => {
    pocket.mockResolvedValueOnce({ ok: true, revision: 2 });
    useStudio.setState({ model: design('a', 2) });
    vi.mocked(askScanWorker).mockImplementationOnce(() => {
      useStudio.setState({ model: design('a', 3, { visible: false }) });
      useStudio.setState({ model: design('a', 4) });
      return Promise.resolve({ least: 0.1, low: 0.4, tight: new Float32Array() });
    });
    await cutPocket('scan', 'Holder', t);
    await settled();
    expect(notice()?.text).toContain('at least 0.38 mm of room');
  });

  it('waits for the step of the pocket, for other work, and no longer than its project is open', async () => {
    pocket.mockResolvedValue({ ok: true, revision: 2 });
    const hidden = async () => {
      useStudio.setState({ model: design('a', 1), scanHull: { stl: new Uint8Array(), clearance: 0.4, near: new BufferGeometry(), filled: null } as never });
      const cutting = cutPocket('scan', 'Holder', t);
      useStudio.setState({ model: design('a', 3, { visible: false }) });
      await cutting;
    };
    await hidden();
    useStudio.setState({ model: design('a', 4, { suppressed: true }) });
    await settled();
    expect(askScanWorker).not.toHaveBeenCalled();
    useStudio.setState({ scanBusy: true });
    useStudio.setState({ model: design('a', 5) });
    await settled();
    expect(askScanWorker).not.toHaveBeenCalled();
    useStudio.setState({ scanBusy: false });
    await settled();
    expect(askScanWorker).toHaveBeenCalledTimes(1);
    await hidden();
    useStudio.setState({ model: design('b', 9) });
    useStudio.setState({ model: design('a', 10) });
    await settled();
    expect(askScanWorker).toHaveBeenCalledTimes(1);
  });

  it('keeps a refusal while its project stays open', async () => {
    pocket.mockResolvedValueOnce({ ok: false, reason: 'refused', detail: '' });
    await cutPocket('scan', 'Holder', t);
    // As when the language is changed.
    endWork();
    expect(notice()?.tone).toBe('danger');
  });

  it.each([
    ['a piece', () => insertPiece(t)],
    ['a sketch', () => keepCut({ sketch: { loops: [] }, used: [], axis: 0, at: 0 } as never, null, t)],
    ['a free form', () => buildForm(t)],
  ])('says nothing of %s in another project', async (_, run) => {
    for (const result of [{ ok: false, reason: 'timeout', detail: '' }, { ok: true, body: 'New', sketch: 'New', profiles: 1, revision: 2 }]) {
      useStudio.setState({ model: design('a', 1), scanRestore: { chosen: 0, proposals: [{ stl: new Uint8Array(), geometry: new BufferGeometry() }] } as never, scanForm: { scan: 'scan', ask: {}, form: { rings: [] }, geometry: new BufferGeometry() } as never });
      others.mockReset().mockImplementationOnce(() => {
        useStudio.setState({ model: design('b', 1), scanTool: 'mine' as never });
        return Promise.resolve(result);
      });
      await run();
      expect(others).toHaveBeenCalledTimes(1);
      expect(notice()).toBeNull();
      expect(useStudio.getState().scanTool).toBe('mine');
    }
  });
});
