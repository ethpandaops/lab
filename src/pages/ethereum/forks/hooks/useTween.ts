import { useEffect, useRef, useState } from 'react';

const DURATION_MS = 550;

/**
 * The numbers on their way to `target`, so what they draw moves to a new value together. They jump with reduced motion
 * on, and when there are more or fewer of them than before.
 */
export function useTween(target: readonly number[]): readonly number[] {
  const [shown, setShown] = useState(target);
  const shownRef = useRef(target);
  const key = target.join();
  useEffect(() => {
    const goal = key.split(',').map(Number);
    const from = shownRef.current;
    if (from.length === goal.length && goal.every((value, i) => value === from[i])) return;
    const show = (values: readonly number[]): void => {
      shownRef.current = values;
      setShown(values);
    };
    const still = from.length !== goal.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let start: number | undefined;
    let frame = requestAnimationFrame(function step(now) {
      start ??= now;
      const part = still ? 1 : Math.min(1, (now - start) / DURATION_MS);
      const eased = 1 - (1 - part) ** 4;
      show(part === 1 ? goal : goal.map((value, i) => from[i]! + (value - from[i]!) * eased));
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [key]);
  return shown.length === target.length ? shown : target;
}
