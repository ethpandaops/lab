import type { JSX } from 'react';

import { SelectMenu } from '@/components/Forms/SelectMenu';
import { FORK_DATES } from '@/pages/ethereum/pqai/orbit/constants';
import { daysBefore } from '@/pages/ethereum/pqai/orbit/utils/core';
import { ForkGlyph } from '@/pages/ethereum/pqai/simulator/components/Glyphs';
import { WordMenu } from '@/pages/ethereum/pqai/simulator/components/WordMenu';
import { LAST_FORK_DAY } from '@/pages/ethereum/pqai/simulator/utils/scenario';
import { Hint } from '@/pages/ethereum/pqai/simulator/components/Hint';

import type { ForkDateProps } from './MainControls.types';

const PICK = 'pick';
/** Days after the snapshot that "Another date" starts at */
const PICK_DAYS = 90;

/** When the fork is. In a row, where its date comes from is in the hint */
export function ForkDate({ scenario, snapshotDay, inRow = false, onChange }: ForkDateProps): JSX.Element {
  const named = FORK_DATES.find(d => d.day === scenario.fork);
  const source = named && (
    <span className={inRow ? undefined : 'text-xs text-muted'}>
      {named.label} (
      <a href={named.href} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
        {named.source}
      </a>
      )
    </span>
  );
  const choose = (day: string): void => onChange({ fork: day === PICK ? daysBefore(snapshotDay, -PICK_DAYS) : day });
  const date = !named && (
    <input
      type="date"
      aria-label="Fork date"
      min={snapshotDay}
      max={LAST_FORK_DAY}
      value={scenario.fork}
      onChange={event => {
        const day = event.target.value;
        if (day && day <= LAST_FORK_DAY) onChange({ fork: day });
      }}
      className="h-8 rounded-sm border border-border bg-surface px-2 text-sm text-foreground"
    />
  );
  const rule =
    'Pick any date. Merges still in the queue by then go through at the fork, and validators on 0x00 credentials or without a new key leave. Until then stake moves at the paces under Pace.';
  if (inRow) {
    return (
      <div className="flex shrink-0 items-center gap-2 text-sm">
        <ForkGlyph day={scenario.fork} />
        <Hint about="the fork date" label="Fork">
          {source && <>{source}. </>}
          {rule}
        </Hint>
        {date}
        <WordMenu
          label="Fork date"
          inRow
          value={named?.day ?? PICK}
          word={named?.short ?? ''}
          options={[
            ...FORK_DATES.map(d => ({ id: d.day as string, label: d.short, detail: d.label })),
            { id: PICK, label: 'Another date' },
          ]}
          onChange={choose}
        />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      <span className="flex items-center gap-1.5 text-sm text-foreground">
        <ForkGlyph day={scenario.fork} />
        Fork date
        <Hint about="the fork date">{rule}</Hint>
      </span>
      <SelectMenu
        value={named?.day ?? PICK}
        options={[
          ...FORK_DATES.map(d => ({ value: d.day as string, label: d.short })),
          { value: PICK, label: 'Another date' },
        ]}
        onChange={choose}
      />

      {date}
      {source}
    </div>
  );
}
