import type { ReleaseState } from '@/pages/ethereum/forks/utils/required-releases';

/** The states in the order bars stack them, so the updated part starts at zero and is what meets the half mark */
export const STATES: ReadonlyArray<{ state: ReleaseState; label: string; fillClassName: string }> = [
  { state: 'updated', label: 'Updated', fillClassName: 'bg-success' },
  { state: 'old', label: 'Not updated', fillClassName: 'bg-foreground-25' },
  { state: 'unknown', label: "Can't tell", fillClassName: 'bg-hatch outline -outline-offset-1 outline-foreground-25' },
];
