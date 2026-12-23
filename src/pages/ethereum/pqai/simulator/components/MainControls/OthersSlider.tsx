import type { JSX } from 'react';

import { AssumptionSlider } from '@/pages/ethereum/pqai/simulator/components/AssumptionSlider';
import { MergeGlyph } from '@/pages/ethereum/pqai/simulator/components/Glyphs';
import { DEFAULT_SCENARIO } from '@/pages/ethereum/pqai/simulator/utils/scenario';
import { LARGEST } from '@/pages/ethereum/pqai/simulator/utils/simulation';

import type { RowControlProps } from './MainControls.types';

/** The chance that any staker past the largest merges */
export function OthersSlider({ scenario, inRow = false, onChange }: RowControlProps): JSX.Element {
  return (
    <AssumptionSlider
      label="Everyone else"
      hint={`The chance that anyone past the ${LARGEST} largest merges. Each withdrawal address decides on its own.${scenario.lido === 'split' ? " So does each of Lido's node operators." : ''}`}
      glyph={<MergeGlyph merged={scenario.rest / 100} className="size-3 shrink-0" />}
      inRow={inRow}
      value={scenario.rest}
      valueText={`${scenario.rest}% chance`}
      shortText={`${scenario.rest}%`}
      max={100}
      step={5}
      defaultValue={DEFAULT_SCENARIO.rest}
      onChange={rest => onChange({ rest })}
    />
  );
}
