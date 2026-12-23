import type { ReactNode } from 'react';

export interface WordMenuProps<T extends string> {
  /** What the word chooses, for screen readers */
  label: string;
  /** Null when none of the options is in effect */
  value: T | null;
  /** The word as the sentence has it now */
  word: string;
  options: ReadonlyArray<{ id: T; label: string; detail?: string; picture?: ReactNode }>;
  /** Whether it sits in a row of controls rather than a sentence */
  inRow?: boolean;
  onChange: (value: T) => void;
}
