import { fitClearance, type ToolPrinter } from './toolFit';

/**
 * What a scan adds to the room of a printed fit, per side in mm: a scanner's own error of some 0.1 to 0.2 mm and the hull's
 * steps. Own choice, not printed yet: with PLA's fits it gives 0.3, 0.4 and 0.5 mm.
 */
export const SCAN_ROOM = 0.25;
export const POCKET_FITS = { tight: 'clamp', fitting: 'push', loose: 'slide' } as const;
export type PocketFit = keyof typeof POCKET_FITS;

/** The room of a pocket for a scanned thing per side, in mm: the material's fit and what a scan adds; never none. */
export function pocketClearance(fit: PocketFit, printer: ToolPrinter): number {
  return Math.max(0.1, Math.round((fitClearance(POCKET_FITS[fit], printer) + SCAN_ROOM) * 100) / 100);
}

/** Where the thing goes into its pocket: the direction it comes out to. */
export const OPENINGS = { top: [0, 0, 1], bottom: [0, 0, -1], front: [0, -1, 0], back: [0, 1, 0], left: [-1, 0, 0], right: [1, 0, 0] } as const;
export type Opening = keyof typeof OPENINGS;
