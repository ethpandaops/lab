import type { JSX } from 'react';

import { ForkDate } from './ForkDate';
import type { MainControlsProps } from './MainControls.types';
import { MergeSlider } from './MergeSlider';
import { OthersSlider } from './OthersSlider';
import { Presets } from './Presets';

/** Who merges and when: the settings most readers need */
export function MainControls({ scenario, snapshotDay, withMergers, onChange }: MainControlsProps): JSX.Element {
  return (
    <>
      <Presets scenario={scenario} onChange={onChange} />
      {withMergers && <MergeSlider scenario={scenario} onChange={onChange} />}
      <OthersSlider scenario={scenario} onChange={onChange} />
      <ForkDate scenario={scenario} snapshotDay={snapshotDay} onChange={onChange} />
    </>
  );
}
