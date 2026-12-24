import type { JSX } from 'react';

import { AssumptionSlider } from '@/pages/ethereum/pqai/simulator/components/AssumptionSlider';
import { MergeGlyph } from '@/pages/ethereum/pqai/simulator/components/Glyphs';
import { DEFAULT_SCENARIO, mergerCount } from '@/pages/ethereum/pqai/simulator/utils/scenario';
import { LARGEST } from '@/pages/ethereum/pqai/simulator/utils/simulation';

import type { RowControlProps } from './MainControls.types';
import { mergersText } from './mergersText';

/** How many of the largest stakers merge, the setting that moves the answer most */
export function MergeSlider({ scenario, inRow = false, onChange }: RowControlProps): JSX.Element {
  const count = mergerCount(scenario);
  const hint = [
    `How many of the ${LARGEST} largest merge.`,
    `Each ${scenario.decider} decides once for all its ETH${scenario.lido === 'split' ? ", and so does each of Lido's node operators" : ''}.`,
    'Validators only merge with others run by the same operator, and at Rocket Pool and ether.fi only within one address.',
    ...(scenario.csm === 'apart' ? ["Lido's community module stays apart unless you turn it on under Advanced."] : []),
  ].join(' ');
  return (
    <AssumptionSlider
      label={inRow ? `Largest ${LARGEST}` : 'Largest that merge'}
      glyph={<MergeGlyph merged={count / LARGEST} className="size-4 shrink-0" />}
      inRow={inRow}
      hint={hint}
      value={count}
      valueText={mergersText(scenario)}
      shortText={String(count)}
      max={LARGEST}
      step={1}
      defaultValue={DEFAULT_SCENARIO.top}
      onChange={top => onChange({ top, who: null })}
    />
  );
}
