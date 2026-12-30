import { useEffect } from 'react';

import { SPACE_MICE, spaceMouseOf, type SpaceMouseId } from '../../../shared/spaceMouse';
import { runCommand } from '../commands/useCommand';
import { useStudio } from '../state/store';
import { pressedCommands, readReport, type Triple } from './spaceMouse';

// WebHID as far as PartBuddy uses it; TypeScript's DOM types do not have it.
interface HidDevice extends EventTarget {
  readonly opened: boolean;
  readonly vendorId: number;
  readonly productId: number;
  readonly productName: string;
  readonly collections: readonly { usagePage?: number; usage?: number }[];
  open(): Promise<void>;
  close(): Promise<void>;
}
interface Hid extends EventTarget {
  getDevices(): Promise<HidDevice[]>;
  /** WebIDL ignores members a filter does not know (`pro`). */
  requestDevice(options: { filters: readonly SpaceMouseId[] }): Promise<HidDevice[]>;
}
type DeviceEvent = Event & { device: HidDevice };
type ReportEvent = Event & { device: HidDevice; reportId: number; data: DataView };

/** Missing outside Chromium (unit tests, a browser preview) and wherever the platform offers no WebHID: nothing happens. */
const hid = (): Hid | undefined => (globalThis.navigator as (Navigator & { hid?: Hid }) | undefined)?.hid;

/** What the cap does now (raw counts), read by the 3D view each frame; zero while it rests or no device is there. */
export const spaceMouseAxes: { translation: Triple; rotation: Triple } = { translation: [0, 0, 0], rotation: [0, 0, 0] };

let wake: (() => void) | null = null;
/** The 3D view asks to hear of each move: it draws on demand and must start drawing again. */
export function onSpaceMouseMove(listener: (() => void) | null): void {
  wake = listener;
}

let device: HidDevice | null = null;
let pro = false;
let buttons = 0;

function onReport(event: Event): void {
  const { reportId, data } = event as ReportEvent;
  const report = readReport(reportId, data);
  if (!report) return;
  if (report.translation) spaceMouseAxes.translation = report.translation;
  if (report.rotation) spaceMouseAxes.rotation = report.rotation;
  if (report.buttons !== undefined) {
    for (const id of pressedCommands(buttons, report.buttons, pro)) runCommand(id);
    buttons = report.buttons;
  }
  wake?.();
}

function release(): void {
  device?.removeEventListener('inputreport', onReport);
  device = null;
  buttons = 0;
  spaceMouseAxes.translation = [0, 0, 0];
  spaceMouseAxes.rotation = [0, 0, 0];
  useStudio.setState({ spaceMouse: null });
}

async function take(next: HidDevice): Promise<void> {
  const id = spaceMouseOf(next);
  if (device || !id) return;
  // Taken before it opens: a second call meanwhile (start and plug-in at once) leaves it alone.
  device = next;
  pro = id.pro === true;
  try {
    if (!next.opened) await next.open();
  } catch (error: unknown) {
    console.warn('PartBuddy: the 3D mouse could not be opened', error);
    device = null;
    return;
  }
  next.addEventListener('inputreport', onReport);
  useStudio.setState({ spaceMouse: next.productName || 'SpaceMouse' });
}

/** Asks for a 3D mouse (settings › 3D view, "Connect …"); the main process picks it among 3Dconnexion's. */
export async function connectSpaceMouse(): Promise<void> {
  const api = hid();
  if (!api) return;
  const [picked] = await api.requestDevice({ filters: SPACE_MICE });
  if (picked) await take(picked);
}

export const spaceMouseSupported = (): boolean => hid() !== undefined;

/** Takes up a 3D mouse already allowed at the start and one plugged in later; lets it go when unplugged. */
export function useSpaceMouse(): void {
  useEffect(() => {
    const api = hid();
    if (!api) return;
    const onConnect = (event: Event) => void take((event as DeviceEvent).device);
    const onDisconnect = (event: Event) => {
      if ((event as DeviceEvent).device === device) release();
    };
    api.addEventListener('connect', onConnect);
    api.addEventListener('disconnect', onDisconnect);
    api.getDevices().then(
      (devices) => {
        const first = devices.find((entry) => spaceMouseOf(entry));
        if (first) void take(first);
      },
      (error: unknown) => {
        console.warn('PartBuddy: listing the 3D mice failed', error);
      },
    );
    return () => {
      api.removeEventListener('connect', onConnect);
      api.removeEventListener('disconnect', onDisconnect);
      const open = device;
      release();
      void open?.close().catch(() => undefined);
    };
  }, []);
}
