import { z } from 'zod';

import { REQUEST_TYPES, type RequestType } from '@/pages/ethereum/validators/utils/execution-requests';

/** Complete UTC days the page covers, ending yesterday; `all` starts at the table's first complete day */
export const REQUESTS_WINDOW_DAYS = { '30d': 30, '90d': 90, '1y': 365, all: null } as const;
export type RequestsWindow = keyof typeof REQUESTS_WINDOW_DAYS;

export const REQUESTS_WINDOW_OPTIONS = [
  { value: '30d', label: '30d' },
  { value: '90d', label: '90d' },
  { value: '1y', label: '1y' },
  { value: 'all', label: 'All' },
] as const;

/** Each request type's name on the page and its value in the URL's `type` */
export const REQUEST_TYPE_TABS = {
  exit_request: { label: 'Exits', slug: 'exit' },
  withdrawal_request: { label: 'Partial withdrawals', slug: 'partial' },
  consolidation: { label: 'Consolidations', slug: 'consolidation' },
  switch_to_compounding: { label: 'Switches to 0x02', slug: 'switch' },
  deposit: { label: 'Deposits', slug: 'deposit' },
} as const satisfies Record<RequestType, { label: string; slug: string }>;

export type RequestTypeSlug = (typeof REQUEST_TYPE_TABS)[RequestType]['slug'];

const SLUGS = ['exit', 'partial', 'consolidation', 'switch', 'deposit'] as const satisfies readonly RequestTypeSlug[];

/** The request type a URL slug names */
export const requestTypeOf = (slug: RequestTypeSlug | undefined): RequestType =>
  REQUEST_TYPES.find(type => REQUEST_TYPE_TABS[type].slug === slug) ?? 'exit_request';

/** The range a `t` in the URL picks. The Overview tab shares `t` and has a 2y, which here is all of the history. */
export const requestsWindowOf = (t: RequestsWindow | '2y' | undefined): RequestsWindow =>
  t === '2y' ? 'all' : (t ?? '30d');

/** A request type's slug; a table name such as exit_request maps to its slug */
export const requestTypeSearchSchema = z
  .union([z.enum(SLUGS), z.enum(REQUEST_TYPES).transform(type => REQUEST_TYPE_TABS[type].slug)])
  .optional()
  .catch(undefined);
