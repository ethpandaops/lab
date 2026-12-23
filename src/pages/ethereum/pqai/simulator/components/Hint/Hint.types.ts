import type { ReactNode } from 'react';

export interface HintProps {
  /** What the hint is about, for its button's name */
  about: string;
  /** A sentence or two */
  /** Text to click in place of the icon */
  label?: string;
  children: ReactNode;
}
