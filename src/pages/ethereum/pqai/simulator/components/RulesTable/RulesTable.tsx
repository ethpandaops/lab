import type { JSX } from 'react';

import { THRESHOLDS } from '@/pages/ethereum/pqai/orbit/constants';
import { formatEth } from '@/pages/ethereum/pqai/orbit/utils/format';

import { passingText, viewInfo } from '@/pages/ethereum/pqai/simulator/utils/scenario';

import type { RuleSet, RulesTableProps } from './RulesTable.types';

/** The three answers and the cost of reverting under today's rules, where every validator votes */
export function RulesTable({ view, today, fork }: RulesTableProps): JSX.Element {
  const rows: Array<{ id: string; label: string; value: (s: RuleSet) => string }> = [
    ...THRESHOLDS.map((t, i) => ({
      id: t.id,
      label: passingText(t, view).title.replace('the core', 'all stake'),
      value: (s: RuleSet) => s.needed[i]?.toLocaleString('en-US') ?? 'None',
    })),
    { id: 'revert', label: 'Slashed to revert finality', value: s => formatEth(s.revertEth) },
  ];
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">
        How many {viewInfo(view).many} each takes, and the cost of reverting finality
      </caption>
      <thead className="text-xs text-muted">
        <tr>
          <td />
          <th scope="col" className="pb-2 pl-3 text-right font-normal">
            Today
          </th>
          <th scope="col" className="pb-2 pl-3 text-right font-normal">
            Fork
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border border-t border-border">
        {rows.map(r => (
          <tr key={r.id}>
            <th scope="row" className="py-3 text-left font-normal text-foreground">
              {r.label}
            </th>
            {[today, fork].map((set, i) => (
              <td
                key={i ? 'fork' : 'today'}
                className="py-3 pl-3 text-right font-medium whitespace-nowrap text-foreground tabular-nums"
              >
                {r.value(set)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
