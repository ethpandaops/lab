import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@/test-utils';
import { useTween } from './useTween';

const reduceMotion = (matches: boolean): void => void vi.stubGlobal('matchMedia', () => ({ matches }));

describe('useTween', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] }));
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('moves through values in between, ends on the target and then stops', () => {
    reduceMotion(false);
    const { result, rerender } = renderHook(({ target }) => useTween(target), { initialProps: { target: [10, 0] } });
    expect(vi.getTimerCount()).toBe(0);
    rerender({ target: [20, 5] });
    act(() => void vi.advanceTimersByTime(120));
    expect(result.current[0]).toBeGreaterThan(10);
    expect(result.current[0]).toBeLessThan(20);
    act(() => void vi.advanceTimersByTime(1000));
    expect(result.current).toEqual([20, 5]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('goes straight to the target with reduced motion', () => {
    reduceMotion(true);
    const { result, rerender } = renderHook(({ target }) => useTween(target), { initialProps: { target: [10] } });
    rerender({ target: [20] });
    act(() => void vi.advanceTimersByTime(20));
    expect(result.current).toEqual([20]);
  });
});
