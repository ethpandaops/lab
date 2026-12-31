import type { JSX, ReactNode } from 'react';

/** A picture of a panel's method, drawn at rest as its last step leaves it, and how it plays through the steps */
export interface NoteScene {
  still: JSX.Element;
  play: (svg: SVGSVGElement) => Animation[];
}

export interface NoteStep {
  key: string;
  text: ReactNode;
}

export interface PanelNoteProps {
  about: string;
  /** Drawn over the steps, which light up as it gets to them. Without one the steps stand on their own */
  scene?: NoteScene;
  steps: NoteStep[];
  /** What a reader may wonder about the numbers, answered in a line each */
  doubts: ReadonlyArray<{ question: string; answer: string }>;
}
