import { useCallback, useEffect, useRef, type RefObject } from 'react';

/**
 * Plays an element's animations once when it has come into view, and again when `play` is called. They don't restart
 * while they run, and never play with reduced motion on. `animate` must be stable between renders.
 */
export function usePlayInView<T extends Element>(
  animate: (element: T, delay: number) => Animation[],
  delay = 0
): { ref: RefObject<T | null>; play: () => void } {
  const ref = useRef<T>(null);
  const playingRef = useRef<Animation[]>([]);
  const start = useCallback(
    (after: number): void => {
      if (!ref.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      if (playingRef.current.some(animation => animation.playState !== 'finished')) return;
      playingRef.current = animate(ref.current, after);
    },
    [animate]
  );
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        start(delay);
        observer.disconnect();
      },
      { threshold: 1 }
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      playingRef.current.forEach(animation => animation.cancel());
      playingRef.current = [];
    };
  }, [start, delay]);
  return { ref, play: useCallback(() => start(0), [start]) };
}
