import type { RefObject } from 'react';

export interface SummaryBarProps {
  needed: Array<Array<number | null>>;
  /** The results the bar stands in for while they are off screen */
  resultsRef: RefObject<HTMLElement | null>;
}
