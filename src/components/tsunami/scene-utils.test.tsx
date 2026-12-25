// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook } from '@testing-library/react';
import { LightningHeadlines } from './LightningHeadlines';
import { firstFrame, headlineFrame, headlines, articleUrl } from './thunderclap/headlines';
import { layout } from './thunderclap/lettering';
import {
  createSeededRandom, getLightningEnvelope, getSceneCaptureOptions, useReducedMotion, useSceneCaptureOptions,
} from './scene-utils';

let osReducedMotion: boolean;
let media: EventTarget;

function address(url: string) {
  window.history.replaceState(null, '', url);
}

function changeHash(parameters: string) {
  act(() => {
    address(`${window.location.pathname}${window.location.search}${parameters ? `#${parameters}` : ''}`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  address('/tsunami');
  osReducedMotion = false;
  media = new EventTarget();
  Object.defineProperty(media, 'matches', { get: () => osReducedMotion });
  vi.stubGlobal('matchMedia', vi.fn(() => media));
});

afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  address('/tsunami');
});

describe('deterministic scene capture controls', () => {
  it('reads query-only capture controls and gives hash values priority on initial load and hash changes', () => {
    address('/tsunami?capture=1&time=2&wave=30&angle=-1&zoom=1.2&reducedMotion=1');
    const { result } = renderHook(() => ({ options: useSceneCaptureOptions(), reduced: useReducedMotion() }));
    expect(result.current.options).toMatchObject({ time: 2, wavePercent: 30, angle: -1, zoom: 1.2 });
    expect(result.current.reduced).toBe(true);

    changeHash('time=9&wave=80&angle=1.4&zoom=1.8&reducedMotion=0');
    expect(result.current.options).toMatchObject({ time: 9, wavePercent: 80, angle: 1.4, zoom: 1.8 });
    expect(result.current.reduced).toBe(false);
    const fresh = renderHook(() => ({ options: useSceneCaptureOptions(), reduced: useReducedMotion() }));
    expect(fresh.result.current).toEqual(result.current);

    changeHash('time=3.5&wave=60&angle=-0.7&reducedMotion=1');
    expect(result.current.options).toMatchObject({ time: 3.5, wavePercent: 60, angle: -0.7, zoom: 1.2 });
    expect(result.current.reduced).toBe(true);
    changeHash('capture=0&reducedMotion=0');
    expect(result.current.options.time).toBeUndefined();
    expect(result.current.options.wavePercent).toBeUndefined();
    expect(result.current.reduced).toBe(false);
  });

  it('reproduces fixed capture options and seeded effects after unrelated capture history', () => {
    const fixture = '/tsunami?capture=1&time=2&wave=20#time=8.75&wave=64&days=500&angle=0.75&zoom=1.4&lighting=flash&quality=low';
    address(fixture);
    const first = getSceneCaptureOptions();
    const random = createSeededRandom(1492);
    const sequence = Array.from({ length: 64 }, () => random());
    address('/tsunami#capture=1&time=9000&wave=99&quality=high');
    getSceneCaptureOptions();
    const unrelated = createSeededRandom(888);
    Array.from({ length: 100 }, () => unrelated());
    address(fixture);
    expect(getSceneCaptureOptions()).toEqual(first);
    expect(first).toEqual({
      time: 8.75, wavePercent: 64, daysSinceStart: 500, angle: 0.75, zoom: 1.4,
      lighting: 'flash', lowQuality: true,
    });
    const fresh = createSeededRandom(1492);
    expect(Array.from({ length: 64 }, () => fresh())).toEqual(sequence);
    expect(sequence.every(value => value >= 0 && value < 1)).toBe(true);
  });

  it('uses safe defaults for invalid numbers and clamps finite values to supported capture bounds', () => {
    address('/tsunami#capture=1&time=NaN&wave=nope&days=Infinity&angle=-Infinity&zoom=Infinity&lighting=invalid');
    expect(getSceneCaptureOptions()).toEqual({
      time: 4.25, wavePercent: 52.2, daysSinceStart: 248, angle: 0, zoom: 1,
      lighting: 'scene', lowQuality: false,
    });
    address('/tsunami#capture=1&time=-10&wave=130&days=50000&angle=99&zoom=0.1');
    expect(getSceneCaptureOptions()).toMatchObject({ time: 0, wavePercent: 100, daysSinceStart: 10000, angle: Math.PI * 2, zoom: 0.5 });
    address('/tsunami#capture=1&time=20000&wave=-2&days=-1&angle=-99&zoom=99');
    expect(getSceneCaptureOptions()).toMatchObject({ time: 10000, wavePercent: 0, daysSinceStart: 0, angle: -Math.PI * 2, zoom: 2.5 });
    address('/tsunami#capture=0&time=2&wave=20&quality=low');
    expect(getSceneCaptureOptions()).toEqual({ zoom: 1, lighting: 'scene', lowQuality: true });
  });

  it('cannot disable an OS reduced-motion preference through query or hash overrides', () => {
    osReducedMotion = true;
    address('/tsunami?reducedMotion=1#reducedMotion=0');
    const { result } = renderHook(useReducedMotion);
    expect(result.current).toBe(true);
    changeHash('reducedMotion=0');
    expect(result.current).toBe(true);
    act(() => { osReducedMotion = false; media.dispatchEvent(new Event('change')); });
    expect(result.current).toBe(false);
    changeHash('reducedMotion=1');
    expect(result.current).toBe(true);
    act(() => { osReducedMotion = true; media.dispatchEvent(new Event('change')); });
    changeHash('reducedMotion=0');
    expect(result.current).toBe(true);
  });
});
describe('headlines on the storm clock', () => {
  it('lands one message per bolt, including the first one 1.4 seconds after readiness', () => {
    expect(headlineFrame(firstFrame).readable).toBe(false);
    expect(headlineFrame(firstFrame + 1.4).age).toBeCloseTo(0);
    for (let i = 0; i < 15; i++) {
      const strike = 1.92 + i * 8.5;
      expect(getLightningEnvelope(strike)).toBeCloseTo(1);
      expect(headlineFrame(strike)).toEqual({ index: i % 5, age: 0, readable: true });
      expect(headlineFrame(strike - 0.3).readable).toBe(false);
      expect(headlineFrame(strike + 2.2).readable).toBe(true);
      expect(headlineFrame(strike + 2.5).readable).toBe(false);
    }
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps clean camera views free of a partial headline and starts on the next complete bolt', () => {
    for (const time of [1.94, 4.25, 7.6]) expect(headlineFrame(time, 1).index).toBe(-1);
    expect(headlineFrame(10.42, 1)).toMatchObject({ index: 0, readable: true });
    for (const time of [1.92, 10.42, 35.92]) expect(headlineFrame(time, Infinity).index).toBe(-1);
  });

  it('keeps both lines below the top controls and within each scene', () => {
    for (const [width, height] of [[320, 250], [390, 338], [568, 160], [568, 212], [1440, 810], [320, 660]]) {
      for (let i = 0; i < headlines.length; i++) {
        const box = layout(width, height, i);
        const lifted = box.leadY - box.intro / 2 - Math.min(width, height) * 0.05;
        expect(lifted).toBeGreaterThan(58);
        expect(box.mainY + box.cap / 2).toBeLessThan(height);
        expect(box.mainWidth).toBeLessThan(width * 0.9);
        expect(box.leadWidth).toBeLessThan(width * 0.8);
      }
    }
  });

  it('renders only the supplied active line, without independent timers', () => {
    const onReading = vi.fn();
    const page = render(<LightningHeadlines index={0} reduced={false} onReading={onReading} />);
    expect(page.container.textContent).toBe('AI is replacing entire industries');
    act(() => { vi.advanceTimersByTime(60000); });
    expect(page.container.textContent).toBe('AI is replacing entire industries');
    page.rerender(<LightningHeadlines index={-1} reduced={false} onReading={onReading} />);
    expect(page.container.textContent).toBe('');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('holds the article until both focus and hover leave, including unmount during a hold', () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    const onReading = vi.fn();
    const page = render(<LightningHeadlines index={4} reduced={false} onReading={onReading} />);
    const link = page.getByRole('link', { name: 'Learn to ride it.' });
    expect(link.getAttribute('href')).toBe(articleUrl);
    expect(link.getAttribute('rel')).toContain('noopener');
    fireEvent.pointerOver(link, { pointerType: 'mouse' });
    expect(onReading).toHaveBeenLastCalledWith(true);
    act(() => link.focus());
    fireEvent.pointerOut(link, { pointerType: 'mouse' });
    expect(onReading).toHaveBeenLastCalledWith(true);
    act(() => link.blur());
    expect(onReading).toHaveBeenLastCalledWith(false);
    act(() => link.focus());
    page.unmount();
    expect(onReading).toHaveBeenLastCalledWith(false);
  });

  it.each([
    { index: -1, reduced: true },
    { index: 'transcript' as const, reduced: false },
  ])('offers the complete text with reduced motion or unavailable lettering ($index)', ({ index, reduced }) => {
    const page = render(<LightningHeadlines index={index} reduced={reduced} onReading={vi.fn()} />);
    const summary = page.getByText('Read headlines');
    expect(summary.textContent).toBe('Read headlines (5)');
    fireEvent.click(summary);
    // Native details dispatches its toggle event in a new task.
    act(() => { vi.advanceTimersByTime(0); });
    expect(page.getByRole('link').getAttribute('href')).toBe(articleUrl);
    expect(page.container.querySelectorAll('p')).toHaveLength(5);
    expect(page.container.querySelector('.lightning-headline')).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });
});
