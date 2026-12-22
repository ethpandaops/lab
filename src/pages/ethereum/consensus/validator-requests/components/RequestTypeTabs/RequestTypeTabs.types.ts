import type { RequestType, RequestTypeSummary } from '@/pages/ethereum/validators/utils/execution-requests';

export interface RequestTypeTabsProps {
  /** Each type's counts over the range */
  counts: Record<RequestType, Pick<RequestTypeSummary, 'sent' | 'applied' | 'unknown'>>;
}
