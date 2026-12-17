import type { Claim } from '@/pages/ethereum/bridges/utils/bridges';

export interface ContestedTableProps {
  rows: Claim[];
}

export interface ClaimLinkProps {
  claim: Claim;
}
