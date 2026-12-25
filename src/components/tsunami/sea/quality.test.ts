import { describe, expect, it } from 'vitest';
import { pixelRatio, supportedSamples } from './quality';

describe('storm rendering budget', () => {
  it.each([
    [[8, 4, 2], [8, 4, 2], 4],
    [[2, 4], [2], 2],
    [[2], [4], 0],
    [[], [], 0],
  ] as const)('chooses a shared color and depth sample count for %j and %j', (color, depth, expected) => {
    const context = {
      RGBA16F: 1,
      DEPTH_COMPONENT24: 2,
      getInternalformatParameter: (_target: number, format: number) =>
        Int32Array.from(format === 1 ? color : depth),
    };
    expect(supportedSamples(context as unknown as WebGL2RenderingContext)).toBe(expected);
  });

  it('matches both tracker sizes and caps total pixels and the longest attachment', () => {
    expect(pixelRatio(1040, 904, 4096, 2)).toBe(2);
    expect(pixelRatio(390, 337.6, 4096, 3)).toBe(2);
    expect(pixelRatio(1040, 904, 4096, 1)).toBe(1.5);
    expect(pixelRatio(5340, 330, 4096, 1.5) * 5340).toBeCloseTo(4096);
    expect(pixelRatio(3840, 2160, 8192, 2) ** 2 * 3840 * 2160).toBeCloseTo(4_400_000);
  });
});
