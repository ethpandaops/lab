import type { ReactNode } from 'react';

export interface IconButtonProps {
  /** Its name, shown under it while it is pointed at or focused */
  label: string;
  onClick: () => void;
  disabled?: boolean;
  /** Whether what it opens is open */
  expanded?: boolean;
  /** The icon */
  children: ReactNode;
}
