import type { JSX } from 'react';

import { Dialog } from '@/components/Overlays/Dialog';

import { LARGEST, RUNS } from '@/pages/ethereum/pqai/simulator/utils/simulation';
import type { HowItWorksProps } from './HowItWorks.types';

/** The method, one click away */
export function HowItWorks({ open, onClose, day, coreSize }: HowItWorksProps): JSX.Element {
  const steps = [
    {
      title: 'Start from today',
      text: `Every Mainnet validator on ${day}, by withdrawal address. Validators already exiting are left out, and queued consolidations count as done.`,
    },
    {
      title: 'Move to the fork',
      text: 'Consolidations, deposits and exits carry on at the pace of the last 30 days, unless you change it. 0x00 validators leave at the fork.',
    },
    {
      title: 'Merge',
      text: `Each of the ${LARGEST} largest organisations merges or doesn't, as one decision. Everyone else decides address by address. Validators only merge with others run by the same operator.`,
    },
    {
      title: 'Fill the core',
      text: `The ${coreSize.toLocaleString('en-US')} validators with the most stake take the seats. Only their votes count toward finality.`,
    },
    {
      title: `Repeat ${RUNS} times`,
      text: 'Each run draws who merges again. The same settings always give the same result.',
    },
  ];
  return (
    <Dialog open={open} onClose={onClose} title="How this works" size="lg">
      <ol className="flex flex-col gap-4">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span className="w-4 shrink-0 text-sm/6 text-muted tabular-nums">{i + 1}</span>
            <div>
              <h3 className="text-sm/6 font-semibold text-foreground">{s.title}</h3>
              <p className="text-sm/6 text-muted">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-5 border-t border-border pt-4 text-sm/6 text-foreground">
        The runs cover chance within your settings. They don&apos;t say how likely the settings are: no staker&apos;s
        plans are in the data.
      </p>
    </Dialog>
  );
}
