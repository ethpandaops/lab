import { useEffect, useLayoutEffect, useRef, type JSX } from 'react';
import type { CoreLinesProps } from './CoreLines.types';

const MORPH_MS = 220;
const FADED = 0.12;

const easeOut = (t: number): number => 1 - (1 - t) ** 3;

/**
 * Every run as one thin bar of the core, drawn on a canvas. When the lines change, each holder's share moves from what
 * is on screen to its new value, so a drag reads as one picture bending rather than a series of redraws.
 */
export function CoreLines({
  lines,
  colors,
  restColor,
  picked,
  activeRow,
  activeColor,
  className,
}: CoreLinesProps): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  /** Shares on screen, row by row, which the next morph starts from */
  const shownRef = useRef<Float32Array[]>([]);
  const frameRef = useRef(0);
  const drawRef = useRef<(progress: number, from: Float32Array[]) => void>(() => {});

  useLayoutEffect(() => {
    drawRef.current = (progress, from) => {
      const canvas = canvasRef.current;
      const context = canvas?.getContext('2d');
      if (!canvas || !context) return;
      const ratio = window.devicePixelRatio || 1;
      const width = Math.round(canvas.clientWidth * ratio);
      const height = Math.round(canvas.clientHeight * ratio);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      context.clearRect(0, 0, width, height);
      const rowHeight = height / lines.length;
      shownRef.current = lines.map((line, row) => {
        const start = from[row];
        const shares =
          start?.length === line.shares.length
            ? line.shares.map((to, k) => (start[k] ?? to) + (to - (start[k] ?? to)) * progress)
            : line.shares;
        const top = Math.round(row * rowHeight);
        const thickness = Math.max(1, Math.round((row + 1) * rowHeight) - top);
        context.globalAlpha = picked && !picked.has(line.run) ? FADED : 1;
        context.fillStyle = restColor;
        context.fillRect(0, top, width, thickness);
        let left = 0;
        for (const k of line.order) {
          const right = left + (shares[k] ?? 0) * width;
          context.fillStyle = colors[k] ?? restColor;
          context.fillRect(Math.round(left), top, Math.round(right) - Math.round(left), thickness);
          left = right;
        }
        return shares;
      });
      if (activeRow !== null) {
        const top = Math.round(activeRow * rowHeight);
        context.globalAlpha = 1;
        context.fillStyle = activeColor;
        context.fillRect(0, top - ratio, width, ratio);
        context.fillRect(0, top + Math.max(rowHeight, ratio), width, ratio);
      }
    };
  });

  useEffect(() => {
    const from = shownRef.current;
    const still = from.length !== lines.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) {
      drawRef.current(1, []);
      return;
    }
    const start = performance.now();
    const step = (now: number): void => {
      const t = Math.min(1, (now - start) / MORPH_MS);
      drawRef.current(easeOut(t), from);
      if (t < 1) frameRef.current = requestAnimationFrame(step);
    };
    frameRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameRef.current);
  }, [lines]);

  useEffect(() => drawRef.current(1, []), [colors, restColor, picked, activeRow, activeColor]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => drawRef.current(1, []));
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden />;
}
