import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { OrbitControls } from 'three-stdlib';
import { adjustOrbit, fitCamera, followSea, framing, headlineAzimuth } from './storm-camera';
import { getWaveHeight } from './wave-field';

const live = { lowQuality: false, zoom: 1, lighting: 'scene' } as const;

describe('Night Watch framing', () => {
  it('preserves the fitted cruiser, waterline detail and deck angles', () => {
    const expected = {
      ship: [2.14346, 4.42772, 10.25755, 2.685],
      detail: [4.3014, 2.33928, 5.25436, 1.21],
      deck: [4.53404, 11.07711, 4.67587, 2.685],
    };
    for (const view of ['ship', 'detail', 'deck'] as const) {
      const { position, focus } = fitCamera(3, 55, 1040 / 758, view, live);
      expect([...position.toArray(), focus.y].map(n => Number(n.toFixed(5)))).toEqual(expected[view]);
    }
  });

  it('keeps headline strikes in the home composition and follows the next orbit across the seam', () => {
    for (const tier of [1, 2, 3, 4, 5] as const) {
      const { bearing } = framing[tier];
      const front = 0.345 - bearing * 0.51;
      const { position } = fitCamera(tier, 55, 16 / 9, 'ship', live);
      expect(headlineAzimuth(front, bearing, position)).toEqual(front);
      for (const yaw of [-1.4, 2.1, 3.15]) {
        const next = position.clone().applyAxisAngle(new Vector3(0, 1, 0), yaw);
        const site = headlineAzimuth(front, bearing, next);
        expect(Math.sin(site)).toBeCloseTo(Math.sin(front - yaw));
        expect(Math.cos(site)).toBeCloseTo(Math.cos(front - yaw));
      }
    }
  });

  it('keeps the lens out of the swell without feeding heave back into manual orbit', () => {
    const camera = new PerspectiveCamera();
    const controls = new OrbitControls(new PerspectiveCamera());
    const focus = new Vector3();
    try {
      for (const tier of [1, 2, 3, 4, 5] as const) {
        const fit = fitCamera(tier, 60, 390 / 738, 'ship', live);
        controls.object.position.copy(fit.position);
        controls.target.copy(fit.focus);
        const radius = tier === 5 ? 11 : tier === 4 ? 5 : 0;
        for (let time = 0; time < 30; time += 0.25) {
          followSea(camera, focus, controls, tier, 'ship', time, 1.925, radius);
          const { x, y, z } = camera.position;
          expect(y - getWaveHeight(x, z, time, 1.925, radius)).toBeGreaterThan(0.65);
        }
        expect(controls.object.position.equals(fit.position)).toBe(true);
        expect(controls.target.equals(fit.focus)).toBe(true);
        expect(adjustOrbit(controls, 'ArrowRight')).toBe(true);
        expect(controls.object.position.equals(fit.position)).toBe(false);
        const before = controls.getDistance();
        adjustOrbit(controls, '+');
        expect(controls.getDistance()).toBeLessThan(before);
        expect(adjustOrbit(controls, 'Tab')).toBe(false);
      }
    } finally {
      controls.dispose();
    }
  });
});
