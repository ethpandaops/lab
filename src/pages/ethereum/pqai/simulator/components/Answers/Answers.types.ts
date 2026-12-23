import type { CountBy } from '@/pages/ethereum/pqai/simulator/utils/owners';

export interface AnswersProps {
  view: CountBy;
  /** Each run's holder counts for ⅓, ½ and ⅔ */
  needed: Array<Array<number | null>>;
  today: Array<number | null>;
  pinned: Array<Array<number | null>> | null;
  /** Whether every run comes out the same because nothing is left to chance */
  certain: boolean;
  focus: number;
  onFocus: (threshold: number) => void;
}
