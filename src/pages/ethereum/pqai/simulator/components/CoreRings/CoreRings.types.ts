import type { ReactNode } from 'react';

/** One core split among holders. Each array has an entry per part, in the order of `parts` */
export interface CoreLine {
  run: number;
  shares: Float32Array;
  /** Where each part starts, as a share of the way round */
  starts: Float32Array;
  /** 1 for the holders that pass the mark in focus */
  lit: Uint8Array;
}

/** A holder, or many drawn as one, that has its own part of every line */
export interface RingPart {
  id: string;
  name: string;
  /** Colour as hex */
  color: string;
  /** Its usual share, for its name beside the rings */
  share: number;
}

export interface CoreRingsProps {
  /** In the order they are drawn, from twelve o'clock */
  parts: RingPart[];
  /** The runs, from the innermost ring outward */
  lines: CoreLine[];
  /** Today's validators as a core, and a pinned scenario's runs, drawn inside */
  today: CoreLine | null;
  pinned: CoreLine[] | null;
  /** Which of ⅓, ½ and ⅔ is in focus */
  focus: number;
  /** The part to keep while the others fade, or null for all */
  holder: string | null;
  onHover: (id: string | null) => void;
  /** A part was clicked or tapped */
  onSelect: (id: string) => void;
  /** Index into `lines` of the run read out, or null */
  active: number | null;
  onActive: (row: number | null) => void;
  /** What the picture shows, in words */
  label: string;
  /** The answer, in the middle */
  children: ReactNode;
}
