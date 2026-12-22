import type { JSX } from 'react';
import { ChevronDownIcon } from '@heroicons/react/20/solid';
import { Disclosure, DisclosureButton, DisclosurePanel, Field, Label } from '@headlessui/react';
import clsx from 'clsx';

import { Button } from '@/components/Elements/Button';
import { Checkbox } from '@/components/Forms/Checkbox';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { SelectMenu } from '@/components/Forms/SelectMenu';
import { Card } from '@/components/Layout/Card';
import { CORE_SIZES, FORK_DATES, type CoreSize } from '@/pages/ethereum/pqai/orbit/constants';
import { daysBefore } from '@/pages/ethereum/pqai/orbit/utils/core';

import {
  changedCount,
  DEFAULT_SCENARIO,
  isDefault,
  MAX_BALANCES,
  mergerCount,
  PRESETS,
  presetOf,
  type MaxBalance,
} from '@/pages/ethereum/pqai/simulator/utils/scenario';
import { LARGEST } from '@/pages/ethereum/pqai/simulator/utils/simulation';
import { AssumptionSlider } from '@/pages/ethereum/pqai/simulator/components/AssumptionSlider';
import type { ScenarioControlsProps } from './ScenarioControls.types';

const PICK = 'pick';
/** Days after the snapshot that "Another date" starts at */
const PICK_DAYS = 90;

const PACES = [
  { key: 'consolidations', label: 'Consolidations' },
  { key: 'deposits', label: 'Deposits' },
  { key: 'exits', label: 'Exits' },
] as const;

/** Who merges and when, with the rest of the assumptions folded away */
export function ScenarioControls({
  scenario,
  largest,
  snapshotDay,
  disabled,
  onChange,
}: ScenarioControlsProps): JSX.Element {
  const preset = presetOf(scenario);
  const changed = changedCount(scenario);
  const named = FORK_DATES.find(d => d.day === scenario.fork);
  const merging = new Set(scenario.who);
  const reset = (): void => onChange({ ...DEFAULT_SCENARIO, by: scenario.by });

  return (
    <Card
      title="Scenario"
      actions={
        !isDefault(scenario) && (
          <Button variant="blank" size="xs" onClick={reset}>
            Reset
          </Button>
        )
      }
    >
      <fieldset disabled={disabled} className="flex flex-col gap-5">
        <div role="group" aria-label="Presets" className="grid grid-cols-2 gap-2">
          {PRESETS.map(p => (
            <button
              key={p.id}
              type="button"
              aria-pressed={p === preset}
              onClick={() => onChange({ top: p.top, rest: p.rest, who: null, stake: 100 })}
              className={clsx(
                'h-9 rounded-sm px-2 text-xs font-medium ring-1 transition-colors ring-inset focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-50',
                p === preset
                  ? 'bg-primary-15 text-primary ring-primary'
                  : 'text-muted ring-border hover:bg-muted-10 hover:text-foreground'
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2">
          {scenario.who ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-3 text-sm text-foreground">
                <span>Largest {LARGEST} that merge</span>
                <span className="font-semibold tabular-nums">
                  {scenario.who.length} of {LARGEST}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                {largest.map(({ id, name }) => (
                  <Field key={id} disabled={disabled} className="flex min-w-0 items-center gap-2">
                    <Checkbox
                      id={`merge-${id}`}
                      checked={merging.has(id)}
                      className="shrink-0"
                      onChange={checked =>
                        onChange({
                          who: largest.map(o => o.id).filter(o => (o === id ? checked : merging.has(o))),
                        })
                      }
                    />
                    <Label htmlFor={`merge-${id}`} className="truncate text-xs text-foreground">
                      {name}
                    </Label>
                  </Field>
                ))}
              </div>
            </div>
          ) : (
            <AssumptionSlider
              disabled={disabled}
              label={`Largest ${LARGEST} that merge`}
              value={scenario.top}
              valueText={`${scenario.top} of ${LARGEST}`}
              max={LARGEST}
              step={1}
              defaultValue={DEFAULT_SCENARIO.top}
              onChange={top => onChange({ top })}
            />
          )}
          <SegmentedControl
            className="self-start"
            ariaLabel="How the largest are picked"
            value={scenario.who ? 'chosen' : 'random'}
            options={[
              { value: 'random', label: 'Random each run' },
              { value: 'chosen', label: 'Choose who' },
            ]}
            onChange={mode =>
              onChange(
                mode === 'random'
                  ? { who: null, top: mergerCount(scenario) }
                  : { who: scenario.who ?? largest.slice(0, scenario.top).map(o => o.id) }
              )
            }
          />
        </div>

        <AssumptionSlider
          disabled={disabled}
          label="Everyone else"
          value={scenario.rest}
          valueText={`${scenario.rest}% chance each`}
          max={100}
          step={5}
          defaultValue={DEFAULT_SCENARIO.rest}
          onChange={rest => onChange({ rest })}
        />

        <div className="flex flex-col gap-1.5">
          <span className="text-sm text-foreground">Fork date</span>
          <SelectMenu
            value={named?.day ?? PICK}
            options={[
              ...FORK_DATES.map(d => ({ value: d.day as string, label: d.short })),
              { value: PICK, label: 'Another date' },
            ]}
            onChange={day => onChange({ fork: day === PICK ? daysBefore(snapshotDay, -PICK_DAYS) : day })}
            disabled={disabled}
          />
          {named ? (
            <span className="text-xs text-muted">
              {named.label} (
              <a href={named.href} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                {named.source}
              </a>
              )
            </span>
          ) : (
            <input
              type="date"
              aria-label="Fork date"
              min={snapshotDay}
              max="2028-12-31"
              value={scenario.fork}
              onChange={event => event.target.value && onChange({ fork: event.target.value })}
              className="h-8 rounded-sm border border-border bg-surface px-3 text-sm text-foreground"
            />
          )}
        </div>

        <Disclosure as="div" className="border-t border-border pt-3">
          <DisclosureButton className="group flex h-8 w-full items-center justify-between rounded-sm text-sm font-medium text-foreground focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-50">
            More assumptions
            <span className="flex items-center gap-2 text-xs font-normal text-muted">
              {changed > 0 && `${changed} changed`}
              <ChevronDownIcon className="size-5 transition-transform group-data-open:rotate-180" />
            </span>
          </DisclosureButton>
          <DisclosurePanel className="flex flex-col gap-5 pt-3">
            <div className="flex flex-col gap-2">
              <span className="text-xs text-muted">Until the fork, against the last 30 days</span>
              {PACES.map(({ key, label }) => (
                <AssumptionSlider
                  disabled={disabled}
                  key={key}
                  label={label}
                  value={scenario[key]}
                  valueText={`${scenario[key]}%`}
                  max={200}
                  step={10}
                  defaultValue={100}
                  onChange={value => onChange({ [key]: value })}
                />
              ))}
            </div>
            <div className="flex flex-col gap-3">
              <span className="text-xs text-muted">At the fork</span>
              <AssumptionSlider
                disabled={disabled}
                label="Stake each of the largest merges"
                value={scenario.stake}
                valueText={`${scenario.stake}%`}
                max={100}
                step={5}
                defaultValue={100}
                onChange={stake => onChange({ stake })}
              />
              <div className="flex flex-col items-start gap-1.5">
                <span className="text-sm text-foreground">Largest validator allowed</span>
                <SegmentedControl
                  ariaLabel="Largest validator allowed"
                  value={String(scenario.cap)}
                  options={MAX_BALANCES.map(b => ({ value: String(b), label: `${b.toLocaleString('en-US')} ETH` }))}
                  onChange={c => onChange({ cap: Number(c) as MaxBalance })}
                />
              </div>
              <div className="flex flex-col items-start gap-1.5">
                <span className="text-sm text-foreground">Validators in the core</span>
                <SegmentedControl
                  ariaLabel="Validators in the core"
                  value={String(scenario.core)}
                  options={CORE_SIZES.map(c => ({ value: String(c), label: c.toLocaleString('en-US') }))}
                  onChange={c => onChange({ core: Number(c) as CoreSize })}
                />
              </div>
            </div>
          </DisclosurePanel>
        </Disclosure>
      </fieldset>
    </Card>
  );
}
