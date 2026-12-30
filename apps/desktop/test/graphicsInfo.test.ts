import { describe, expect, it } from 'vitest';

import { adapterName, isSoftware, type GraphicsInfo } from '../src/renderer/src/viewer/graphicsInfo';
import { autoQuality, qualityLevel } from '../src/renderer/src/viewer/quality';

describe('graphics info', () => {
  it('names the adapter without ANGLE and its API', () => {
    expect(adapterName('ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x00002786) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('NVIDIA GeForce RTX 4070');
    expect(adapterName('ANGLE (Intel, Intel(R) UHD Graphics 770 (0x00004680) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('Intel(R) UHD Graphics 770');
    expect(adapterName('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)')).toBe('Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE))');
    expect(adapterName('Apple M2')).toBe('Apple M2');
  });

  it('tells software drawing apart', () => {
    expect(isSoftware('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)')).toBe(true);
    expect(isSoftware('ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe(true);
    expect(isSoftware('ANGLE (AMD, AMD Radeon RX 7800 XT (0x0000747E) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe(false);
    expect(isSoftware('ANGLE (Microsoft, Microsoft WARP Adapter, D3D11)')).toBe(true);
    expect(isSoftware(null)).toBe(false);
  });
});

describe('automatic display quality', () => {
  const hardware = (adapter: string | null): GraphicsInfo => ({ backend: 'webgl2', adapter, software: isSoftware(adapter) });
  const level = (adapter: string) => autoQuality(hardware(`ANGLE (Vendor, ${adapter} (0x00001234) Direct3D11 vs_5_0 ps_5_0, D3D11)`));

  it('draws software and no WebGL with performance', () => {
    expect(autoQuality(hardware('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)'))).toBe('performance');
    expect(autoQuality(hardware('ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)'))).toBe('performance');
    expect(autoQuality({ backend: 'none', adapter: null, software: false })).toBe('performance');
  });

  it('draws graphics in the processor balanced', () => {
    for (const adapter of ['Intel(R) UHD Graphics 770', 'Intel(R) Iris(R) Xe Graphics', 'Intel(R) HD Graphics 620', 'Intel(R) Arc(TM) Graphics', 'AMD Radeon(TM) Graphics', 'AMD Radeon 780M Graphics', 'AMD Radeon(TM) Vega 8 Graphics', 'Qualcomm(R) Adreno(TM) X1-85 GPU']) {
      expect(level(adapter), adapter).toBe('balanced');
    }
    // The driver hides the adapter: the middle level.
    expect(autoQuality(hardware(null))).toBe('balanced');
  });

  it('draws graphics cards and Apple M chips with quality', () => {
    for (const adapter of ['NVIDIA Quadro RTX 4000', 'NVIDIA GeForce RTX 4070', 'AMD Radeon RX 7800 XT', 'AMD Radeon Pro W7600', 'Intel(R) Arc(TM) A770 Graphics', 'Intel(R) Arc(TM) B580 Graphics']) {
      expect(level(adapter), adapter).toBe('quality');
    }
    expect(autoQuality(hardware('ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)'))).toBe('quality');
  });

  it('keeps a level the user chose', () => {
    const never = () => {
      throw new Error('read the graphics');
    };
    expect(qualityLevel('balanced', never)).toBe('balanced');
    expect(qualityLevel('auto', () => hardware('ANGLE (NVIDIA, NVIDIA Quadro RTX 4000 (0x00001EB1) Direct3D11 vs_5_0 ps_5_0, D3D11)'))).toBe('quality');
  });
});
