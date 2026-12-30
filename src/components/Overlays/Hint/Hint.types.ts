import type { ReactNode } from 'react';

export interface HintProps {
  /** What the hint is about, for its button's name */
  about: string;
  /** A sentence or two */
  /** Text to click in place of the icon */
  label?: string;
  /** Colour of the open or focused icon: the brand's, or neutral beside a chart whose colours should stand out */
  tone?: 'primary' | 'neutral';
  children: ReactNode;
}
