import type { CountView } from '@/pages/ethereum/pqai/orbit/constants';

export interface SimulatorLinkProps {
  /** Today's core as the page shows it, from its first slice at twelve o'clock */
  segments: Array<{ key: string; share: number; color: string }>;
  /** How the page counts holders, which the simulator opens on so both agree about today */
  view: CountView;
}
