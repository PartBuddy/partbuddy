import { describe, expect, it } from 'vitest';

import type { EngineInfo } from '../../../shared/contract';
import { engineStateOf } from './FirstStart';

const found: EngineInfo = { path: 'C:\\Program Files\\SolidCraft\\solidcraft.exe', source: 'automatic', version: '0.54.1', support: 'recommended', minimum: '0.40.1', recommended: '0.54.1', restartNeeded: false };

describe('engineStateOf (first start, A13)', () => {
  it('tells searching, missing, too old, restart and ready apart', () => {
    expect(engineStateOf(null)).toBe('searching');
    expect(engineStateOf({ ...found, path: null, support: 'unknown' })).toBe('missing');
    expect(engineStateOf({ ...found, version: '0.30.0', support: 'tooOld' })).toBe('tooOld');
    // Installed after the start and found by "Look again": not too old, it runs after a restart.
    expect(engineStateOf({ ...found, restartNeeded: true })).toBe('restart');
    expect(engineStateOf(found)).toBe('ready');
    expect(engineStateOf({ ...found, version: null, support: 'unknown' })).toBe('ready');
  });
});
