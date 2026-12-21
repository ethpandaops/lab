import { formatCompact } from '@/pages/ethereum/validators/utils/overview';

/** "12.3M ETH", "1,900 ETH" */
export const formatEth = (eth: number): string => `${formatCompact(eth)} ETH`;

/** "37.6%" */
export const percent = (fraction: number, digits = 1): string => `${(fraction * 100).toFixed(digits)}%`;

/** "+120", "-5", "0" */
export const signed = (n: number): string => (n > 0 ? `+${n.toLocaleString('en-US')}` : n.toLocaleString('en-US'));
