import { useEffect, useRef, type JSX } from 'react';
import { useThemeColors } from '@/hooks/useThemeColors';
import type { StakeCell } from '@/pages/ethereum/forks/utils/stake-groups';
import { STATES } from './states';

const GAP = 1;
const TRAVEL_MS = 650;
/** How much later the squares furthest right leave, so the move reads as one sweep */
const STAGGER_MS = 180;

const ease = (part: number): number => (part < 0.5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2);

/** A square for each block, which travels when its spot changes. `spots` holds an x, a y and an opacity for each */
export function SquaresCanvas({
  blocks,
  spots,
  width,
  height,
  pitch,
}: {
  blocks: readonly StakeCell[];
  spots: Float32Array;
  width: number;
  height: number;
  pitch: number;
}): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const shownRef = useRef<{ blocks: readonly StakeCell[]; width: number; height: number; spots: Float32Array }>(
    undefined
  );
  const { success, foreground } = useThemeColors();

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const before = shownRef.current;
    const ratio = window.devicePixelRatio || 1;
    // Squares on their way out of a taller layout still need its room
    const room = Math.max(height, before?.height ?? 0);
    canvas.width = width * ratio;
    canvas.height = room * ratio;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${room}px`;
    const size = pitch - GAP;
    const draw = (now: Float32Array): void => {
      shownRef.current = { blocks, width, height, spots: now };
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, room);
      context.strokeStyle = foreground;
      context.lineWidth = 0.8;
      for (const { state } of STATES) {
        context.fillStyle = state === 'updated' ? success : foreground;
        for (let i = 0; i < blocks.length; i++) {
          const [x, y, opacity] = [now[i * 3]!, now[i * 3 + 1]!, now[i * 3 + 2]!];
          if (blocks[i]!.state !== state || opacity === 0) continue;
          context.globalAlpha = opacity * { updated: 1, old: 0.3, unknown: 0.38 }[state];
          if (state === 'unknown') context.strokeRect(x + 0.4, y + 0.4, size - 0.8, size - 0.8);
          else context.fillRect(x, y, size, size);
        }
      }
    };
    const from = before?.spots;
    const still =
      !from ||
      before.blocks !== blocks ||
      before.width !== width ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) {
      draw(spots);
      return;
    }
    let start: number | undefined;
    let frame = requestAnimationFrame(function step(time) {
      start ??= time;
      const spent = time - start;
      if (spent >= TRAVEL_MS + STAGGER_MS) {
        draw(spots);
        return;
      }
      const now = new Float32Array(spots.length);
      for (let i = 0; i < spots.length; i += 3) {
        const delay = (from[i]! / width) * STAGGER_MS;
        const part = ease(Math.min(1, Math.max(0, (spent - delay) / TRAVEL_MS)));
        const [leaves, arrives] = [spots[i + 2] === 0, from[i + 2] === 0];
        // One that comes or goes fades where it is
        const moved = leaves ? 0 : arrives ? 1 : part;
        now[i] = from[i]! + (spots[i]! - from[i]!) * moved;
        now[i + 1] = from[i + 1]! + (spots[i + 1]! - from[i + 1]!) * moved;
        now[i + 2] = from[i + 2]! + (spots[i + 2]! - from[i + 2]!) * part;
      }
      draw(now);
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [blocks, spots, width, height, pitch, success, foreground]);

  return <canvas ref={canvasRef} aria-hidden className="absolute top-0 left-0" />;
}
