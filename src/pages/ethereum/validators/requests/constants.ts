import type { RequestType } from '@/pages/ethereum/validators/utils/execution-requests';

/** Days the tab covers, up to now. All but 24h are UTC days, ending with today; `all` starts at the first day there is */
export const REQUESTS_WINDOW_DAYS = { '24h': 1, '7d': 7, '30d': 30, '90d': 90, '1y': 365, all: null } as const;
export type RequestsWindow = keyof typeof REQUESTS_WINDOW_DAYS;

export const REQUESTS_WINDOW_OPTIONS = [
  { value: '24h', label: '24h' },
  { value: '7d', label: '7d' },
  { value: '30d', label: '30d' },
  { value: '90d', label: '90d' },
  { value: '1y', label: '1y' },
  { value: 'all', label: 'All' },
] as const;

export const REQUEST_TYPE_LABELS: Record<RequestType, string> = {
  exit_request: 'Exits',
  consolidation: 'Consolidations',
  withdrawal_request: 'Partial withdrawals',
  switch_to_compounding: 'Switches to 0x02',
  deposit: 'Deposits',
};

/** Exits and partial withdrawals go to one contract, consolidations and switches to another, as in the fee graph */
export const REQUEST_TYPE_CLASSES: Record<RequestType, string> = {
  exit_request: 'text-data-blue',
  consolidation: 'text-data-emerald',
  withdrawal_request: 'text-data-blue',
  switch_to_compounding: 'text-data-emerald',
  deposit: 'text-data-slate',
};

/**
 * The range a `t` in the URL picks: 24 hours by default, or 7 days on a network without hourly data. The Overview tab
 * shares `t` and has a 2y, which here is all of the history.
 */
export const requestsWindowOf = (t: RequestsWindow | '2y' | undefined, hasHours: boolean): RequestsWindow => {
  if (t === '2y') return 'all';
  return t && (t !== '24h' || hasHours) ? t : hasHours ? '24h' : '7d';
};
