import type { ReactNode } from 'react';

export interface FilterChip<T extends string> {
  value: T;
  label: ReactNode;
}

export interface FilterChipsProps<T extends string> {
  /** Shown above the chips and read out as the group's name */
  label: string;
  /** Label of the chip that clears the selection */
  allLabel: string;
  options: FilterChip<T>[];
  /** Options set apart after a divider, such as an opt-in group */
  extraOptions?: FilterChip<T>[];
  selected: readonly T[];
  /** Called with the new selection; empty means all */
  onChange: (selected: T[]) => void;
  /** Whether several options can be picked at once */
  multiple?: boolean;
  disabled?: boolean;
}
