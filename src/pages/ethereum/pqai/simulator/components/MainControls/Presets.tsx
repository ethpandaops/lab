import type { JSX } from 'react';
import clsx from 'clsx';

import { ScenarioGlyph } from '@/pages/ethereum/pqai/simulator/components/Glyphs';
import { WordMenu } from '@/pages/ethereum/pqai/simulator/components/WordMenu';
import { PRESETS, presetOf, type Preset } from '@/pages/ethereum/pqai/simulator/utils/scenario';
import { LARGEST } from '@/pages/ethereum/pqai/simulator/utils/simulation';

import type { RowControlProps } from './MainControls.types';

const pictureOf = (p: Preset): JSX.Element => <ScenarioGlyph largest={p.top / LARGEST} others={p.rest / 100} />;

/** Named places to put the two sliders, each with a picture of what it does: buttons, or in a row one menu */
export function Presets({ scenario, inRow = false, onChange }: RowControlProps): JSX.Element {
  const preset = presetOf(scenario);
  const choose = (p: Preset): void =>
    onChange({ top: p.top, rest: p.rest, pick: 'random', who: null, stake: 100, shares: {} });
  if (inRow) {
    return (
      <WordMenu
        label="Preset"
        inRow
        value={preset?.id ?? null}
        word={preset?.label ?? 'Custom'}
        options={PRESETS.map(p => ({
          id: p.id,
          label: p.label,
          detail: `${p.top} of the ${LARGEST} largest, ${p.rest}% of others`,
          picture: pictureOf(p),
        }))}
        onChange={id => PRESETS.filter(p => p.id === id).forEach(choose)}
      />
    );
  }
  return (
    <div role="group" aria-label="Presets" className="grid grid-cols-2 gap-2">
      {PRESETS.map(p => (
        <button
          key={p.id}
          type="button"
          aria-pressed={p === preset}
          onClick={() => choose(p)}
          className={clsx(
            'flex h-15 cursor-pointer flex-col items-center justify-center gap-2 rounded-sm px-1 text-xs font-medium ring-1 transition-colors ring-inset focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary',
            p === preset
              ? 'text-foreground ring-primary'
              : 'text-muted ring-border hover:bg-muted-10 hover:text-foreground'
          )}
        >
          {pictureOf(p)}
          {p.label}
        </button>
      ))}
    </div>
  );
}
