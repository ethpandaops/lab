import type { Claim } from '@/pages/ethereum/bridges/utils/bridges';

export interface ContestedTableProps {
  rows: Claim[];
  /** Changes with what the rows were picked by, which sends the table back to its first page */
  resetKey?: string;
}

export interface ClaimLinkProps {
  claim: Claim;
}
