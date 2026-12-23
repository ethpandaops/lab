import { mergerCount, type Scenario } from '@/pages/ethereum/pqai/simulator/utils/scenario';
import { LARGEST } from '@/pages/ethereum/pqai/simulator/utils/simulation';

/** "10 of 20", "the 10 largest", "10 by name" */
export function mergersText(s: Scenario): string {
  const n = mergerCount(s);
  if (s.who) return `${n} by name`;
  return s.pick === 'random' ? `${n} of ${LARGEST}` : `the ${n} ${s.pick}`;
}
