import { useCallback, useState, type RefCallback } from 'react';

export interface GraphSize {
  /** The width the graph is laid out at, in pixels. 0 until it is on the page */
  width: number;
  /** Pixels between the graph's edge and its plot: the panel's own padding, `px-4 sm:px-5` */
  inset: number;
}

/** Tailwind's `sm` breakpoint */
const SM = 640;

/** The size to draw a graph at, and the ref of the element that it fills */
export function useGraphSize(): [ref: RefCallback<HTMLElement>, size: GraphSize] {
  const [size, setSize] = useState<GraphSize>({ width: 0, inset: 16 });
  const ref = useCallback((element: HTMLElement | null) => {
    if (!element) return;
    const measure = (): void => setSize({ width: element.clientWidth, inset: window.innerWidth < SM ? 16 : 20 });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size];
}
