import { z } from 'zod';

import { CUTOFF_ETH, KEY_EXPOSURES } from '@/pages/ethereum/post-quantum/bunker-mode/utils/key-exposure';

/** Range every chart and the table follow; `all` starts when the daily history does */
export type BunkerRange = '30d' | '90d' | '1y' | 'all';

export const BUNKER_RANGE_DAYS: Record<BunkerRange, number | null> = {
  '30d': 30,
  '90d': 90,
  '1y': 365,
  all: null,
};

export const BUNKER_RANGE_OPTIONS = [
  { value: '30d', label: '30d' },
  { value: '90d', label: '90d' },
  { value: '1y', label: '1y' },
  { value: 'all', label: 'All' },
] as const;

export const DEFAULT_BUNKER_RANGE: BunkerRange = '90d';

/**
 * Which addresses the page counts as holders: an ETH balance band's lower bound, or a US dollar band's at each day's
 * ETH/USD close, matching the rollup's `eth_tier` and `usd_tier`. ETH bands are numbers in the URL (`?holders=1000`),
 * since the router reads a numeric search value as a number
 */
export const HOLDER_OPTIONS = [
  {
    value: 'all',
    label: `All holders (${CUTOFF_ETH}+ ETH)`,
    who: `holders of ${CUTOFF_ETH} ETH or more`,
    ethTier: CUTOFF_ETH,
  },
  { value: 10, label: '10+ ETH', who: 'holders of 10 ETH or more', ethTier: 10 },
  { value: 100, label: '100+ ETH', who: 'holders of 100 ETH or more', ethTier: 100 },
  { value: 1000, label: '1,000+ ETH', who: 'holders of 1,000 ETH or more', ethTier: 1_000 },
  { value: 10000, label: '10,000+ ETH', who: 'holders of 10,000 ETH or more', ethTier: 10_000 },
  { value: 100000, label: '100,000+ ETH', who: 'holders of 100,000 ETH or more', ethTier: 100_000 },
  { value: 'usd1m', label: '$1M+', who: 'holders of $1M or more', usdTier: 1e6 },
  { value: 'usd10m', label: '$10M+', who: 'holders of $10M or more', usdTier: 1e7 },
  { value: 'usd100m', label: '$100M+', who: 'holders of $100M or more', usdTier: 1e8 },
  { value: 'usd1b', label: '$1B+', who: 'holders of $1B or more', usdTier: 1e9 },
] as const satisfies readonly {
  value: string | number;
  label: string;
  who: string;
  ethTier?: number;
  usdTier?: number;
}[];

export type HolderOption = (typeof HOLDER_OPTIONS)[number];
export type HolderValue = HolderOption['value'];

export const DEFAULT_HOLDERS: HolderValue = 'all';

const holderValues = HOLDER_OPTIONS.map(o => o.value) as HolderValue[];

export const bunkerSearchSchema = z.object({
  t: z.enum(['30d', '90d', '1y', 'all']).optional().catch(undefined),
  holders: z.literal(holderValues).optional().catch(undefined),
  largest: z.literal(KEY_EXPOSURES).optional().catch(undefined),
});

/** Anchor of the largest-addresses section, which a link with `largest` scrolls to */
export const LARGEST_ANCHOR = 'largest-addresses';

export const BUNKER_MODE_CALL_URL = 'https://x.com/drakefjustin/status/2107837081313505768';
export const WAR_MODE_POST_URL = 'https://x.com/drakefjustin/status/2128545577956782355';
export const AGENCIES_STATEMENT_URL =
  'https://www.cisa.gov/news-events/news/joint-statement-recent-advances-cryptographic-and-cybersecurity-capabilities';
export const PQAI_2_URL = 'https://blog.ethereum.org/en/2026/12/08/pqai-2';

/**
 * News the charts mark, on its first UTC day. Dec 2–3 is the US agencies' warning and Drake's war mode post the day
 * after, marked once
 */
export const BUNKER_EVENTS = [
  { day: '2026-10-07', label: 'Bunker Call' },
  { day: '2026-12-02', label: 'War Mode' },
] as const;

/** Days from each marked date the flows table averages over */
export const REACTION_DAYS = 7;

/** Addresses the largest-addresses table lists at first, and adds each time it shows more */
export const LARGEST_PAGE = 100;
export const LARGEST_MAX = 1_000;
