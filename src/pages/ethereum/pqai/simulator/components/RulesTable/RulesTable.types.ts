import type { CountBy } from '@/pages/ethereum/pqai/simulator/utils/owners';

/** Holders it takes to pass ⅓, ½ and ⅔ of all stake, and what reverting finality costs, on one day */
export interface RuleSet {
  needed: Array<number | null>;
  revertEth: number;
}

export interface RulesTableProps {
  /** What the counts are of */
  view: CountBy;
  today: RuleSet;
  fork: RuleSet;
}
