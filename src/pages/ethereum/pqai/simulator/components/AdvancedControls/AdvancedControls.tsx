import { useId, useState, type JSX, type ReactNode } from 'react';
import { ArrowPathIcon } from '@heroicons/react/20/solid';
import clsx from 'clsx';

import { Button } from '@/components/Elements/Button';
import { Checkbox } from '@/components/Forms/Checkbox';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Toggle } from '@/components/Forms/Toggle';
import { CORE_SIZES } from '@/pages/ethereum/pqai/orbit/constants';
import { EF_PLAN_URL } from '@/pages/ethereum/pqai/orbit/constants';
import { daysBefore } from '@/pages/ethereum/pqai/orbit/utils/core';
import { Hint } from '@/pages/ethereum/pqai/simulator/components/Hint';
import { AssumptionSlider } from '@/pages/ethereum/pqai/simulator/components/AssumptionSlider';
import { REGISTER_DAYS } from '@/pages/ethereum/pqai/simulator/utils/registration';
import { DEFAULT_SCENARIO, MAX_BALANCES, LIMITS, type Scenario } from '@/pages/ethereum/pqai/simulator/utils/scenario';

import type { AdvancedControlsProps } from './AdvancedControls.types';

type PickMode = Scenario['pick'];

/** Run counts offered. More steady the picture and take longer */
const RUN_COUNTS = [100, 200, 500, 1000, 2000] as const;
const EPOCH_HOURS = 6.4 / 60;
const inputClassName =
  'h-8 rounded-sm border border-border bg-surface px-2.5 text-sm text-foreground tabular-nums focus:border-primary focus:ring-primary';

const PACES = [
  {
    key: 'consolidations',
    label: 'Consolidations',
    hint: 'In each run, stakers do what others in their position did in past four-week stretches: some start merging, some keep going, some stop.',
  },
  {
    key: 'deposits',
    label: 'Deposits',
    hint: 'We expect the pace of the last 90 days, in the validator sizes new stake has been coming in.',
  },
  {
    key: 'exits',
    label: 'Exits',
    hint: "Bursts of exits fade, so we expect halfway between the last month's pace and the last year's.",
  },
] as const;
/** What deposits and exits are of in links from before we expected anything but last month's pace */
const LAST_MONTH = "Against the last 30 days' pace, as in the link you opened. Reset to use what we expect.";

/** A day as roughly as the plan names them, such as "mid-January 2027" */
function partOfMonth(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  const month = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  if (date.getUTCDate() <= 10) return `early ${month}`;
  return date.getUTCDate() <= 20 ? `mid-${month}` : `late ${month}`;
}

/** One stop past the longest time the slider offers */
const ALL_REGISTER = REGISTER_DAYS + 1;
const REGISTER_HINT =
  'Validators need a new key by the fork, and ones without it exit. Nobody has done this before, so the speed is borrowed from Capella in 2023, when stakers could first replace their 0x00 withdrawal credentials. After 105 days, 96% of validators at large stakers had, 82% at small ones and 69% where nobody is named.';

const PICKS: Array<{ value: PickMode | 'chosen'; label: string }> = [
  { value: 'random', label: 'Random' },
  { value: 'largest', label: 'Largest' },
  { value: 'smallest', label: 'Smallest' },
  { value: 'chosen', label: 'By name' },
];

/** "16 hours", "2.3 days" */
const wait = (epochs: number): string => {
  const hours = epochs * EPOCH_HOURS;
  if (hours < 48) return `${Math.max(1, Math.round(hours))} ${Math.round(hours) <= 1 ? 'hour' : 'hours'}`;
  return `${(hours / 24).toFixed(1)} days`;
};

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }): JSX.Element {
  return (
    <div className="flex flex-col items-start gap-1.5">
      <span className="flex items-center gap-1.5 text-sm text-foreground">
        {label}
        {hint && <Hint about={label}>{hint}</Hint>}
      </span>
      {children}
    </div>
  );
}

/** A whole number typed in, taken once it is in range so a half-typed one never runs */
function NumberInput({
  label,
  value,
  min,
  max,
  className,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  className?: string;
  onChange: (value: number) => void;
}): JSX.Element {
  const [draft, setDraft] = useState<string | null>(null);
  const read = Number(draft);
  const wrong = draft !== null && !(Number.isInteger(read) && read >= min && read <= max);
  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={label}
      aria-invalid={wrong}
      value={draft ?? String(value)}
      onChange={event => {
        const text = event.target.value.replace(/\D/g, '');
        setDraft(text);
        const next = Number(text);
        if (text && next >= min && next <= max) onChange(next);
      }}
      onBlur={() => setDraft(null)}
      className={clsx(inputClassName, wrong && 'border-danger', className)}
    />
  );
}

/** The settings of one tab past the main four, so opening them never buries the results */
export function AdvancedControls({
  tab,
  scenario,
  largest,
  orbitWaitEpochs,
  disabled,
  onChange,
  active,
  runs,
  onActive,
}: AdvancedControlsProps): JSX.Element {
  const rowId = useId();
  const mode = scenario.who ? 'chosen' : scenario.pick;
  const registering = scenario.register === 'all' ? null : daysBefore(scenario.fork, scenario.register);
  const merging = new Set(scenario.who);
  const setStake = (id: string, percentage: number): void => {
    const { [id]: _, ...others } = scenario.shares;
    onChange({ shares: percentage === scenario.stake ? others : { ...others, [id]: percentage } });
  };
  const setPick = (next: PickMode | 'chosen'): void => {
    if (next !== 'chosen') onChange({ pick: next, who: null, top: scenario.who?.length ?? scenario.top });
    else onChange({ who: scenario.who ?? largest.slice(0, scenario.top).map(o => o.id) });
  };

  return (
    <div className="flex flex-col gap-4">
      {tab === 'stakers' && (
        <div className="flex flex-col gap-4">
          <SegmentedControl
            ariaLabel="Which of the largest merge"
            className="w-full [&>button]:flex-1 [&>button]:px-1"
            value={mode}
            options={PICKS}
            onChange={setPick}
          />
          <AssumptionSlider
            disabled={disabled}
            label="Stake each merges"
            value={scenario.stake}
            valueText={`${scenario.stake}%`}
            max={100}
            step={5}
            defaultValue={DEFAULT_SCENARIO.stake}
            onChange={stake => onChange({ stake, shares: {} })}
          />
          <div className="flex flex-col gap-1">
            {mode === 'chosen' && (
              <div className="mb-1 flex gap-2">
                <Button variant="secondary" size="xs" onClick={() => onChange({ who: largest.map(o => o.id) })}>
                  Select all
                </Button>
                <Button variant="secondary" size="xs" onClick={() => onChange({ who: [] })}>
                  Clear all
                </Button>
              </div>
            )}
            {largest.map(({ id, name }) => {
              const value = scenario.shares[id] ?? scenario.stake;
              const idle = mode === 'chosen' && !merging.has(id);
              return (
                <div key={id} className="flex h-7 items-center gap-2 max-lg:h-11 max-lg:gap-3">
                  {mode === 'chosen' && (
                    <Checkbox
                      id={`${rowId}-${id}`}
                      aria-label={`${name} merges`}
                      checked={merging.has(id)}
                      className="shrink-0"
                      onChange={checked =>
                        onChange({ who: largest.map(o => o.id).filter(o => (o === id ? checked : merging.has(o))) })
                      }
                    />
                  )}
                  <span
                    className={clsx(
                      'min-w-0 flex-1 truncate text-xs max-lg:text-sm',
                      idle ? 'text-muted' : 'text-foreground'
                    )}
                  >
                    {name}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={value}
                    disabled={disabled || idle}
                    aria-label={`Stake ${name} merges`}
                    aria-valuetext={`${value}%`}
                    onChange={event => setStake(id, Number(event.target.value))}
                    className="h-1 w-20 shrink-0 cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-40 max-lg:h-10 max-lg:w-36"
                  />
                  <span
                    className={clsx(
                      'w-8 shrink-0 text-right text-xs tabular-nums max-lg:w-10',
                      id in scenario.shares ? 'font-semibold text-primary' : 'text-muted'
                    )}
                  >
                    {value}%
                  </span>
                </div>
              );
            })}
          </div>
          <div className="flex flex-col border-t border-border pt-2">
            {scenario.by !== 'operator_organisation' && (
              <div className="flex min-h-9 items-center justify-between gap-3 max-lg:min-h-11">
                <span className="text-sm text-foreground">Split Lido by node operator</span>
                <Toggle
                  checked={scenario.lido === 'split'}
                  onChange={split => onChange({ lido: split ? 'split' : 'one' })}
                  srLabel="Split Lido by node operator"
                  size="small"
                />
              </div>
            )}
            <div className="flex min-h-9 items-center justify-between gap-3 max-lg:min-h-11">
              <span className="flex items-center gap-1.5 text-sm text-foreground">
                Lido's community module merges
                <Hint about="Lido's community module">
                  About 23,000 validators run by small operators. They stay apart unless this is on, even when everyone
                  else merges.
                </Hint>
              </span>
              <Toggle
                checked={scenario.csm === 'merges'}
                onChange={merges => onChange({ csm: merges ? 'merges' : 'apart' })}
                srLabel="Lido's community module merges"
                size="small"
              />
            </div>
          </div>
        </div>
      )}

      {tab === 'pace' && (
        <div className="flex flex-col gap-3">
          <span className="text-xs text-muted">
            Until the fork, against {scenario.flow === 'lastMonth' ? 'the last month' : 'what we expect'}.
          </span>
          {PACES.map(({ key, label, hint }) => (
            <AssumptionSlider
              key={key}
              disabled={disabled}
              label={label}
              hint={scenario.flow === 'lastMonth' && key !== 'consolidations' ? LAST_MONTH : hint}
              value={scenario[key]}
              valueText={`${scenario[key]}%`}
              max={200}
              step={10}
              defaultValue={DEFAULT_SCENARIO[key]}
              onChange={value => onChange({ [key]: value })}
            />
          ))}
          <div className="flex flex-col border-t border-border pt-3">
            <AssumptionSlider
              disabled={disabled}
              label="Time to register new keys"
              hint={REGISTER_HINT}
              value={scenario.register === 'all' ? ALL_REGISTER : scenario.register}
              valueText={scenario.register === 'all' ? 'Everyone makes it' : `${scenario.register} days`}
              max={ALL_REGISTER}
              step={1}
              defaultValue={DEFAULT_SCENARIO.register === 'all' ? ALL_REGISTER : DEFAULT_SCENARIO.register}
              onChange={days => onChange({ register: days === ALL_REGISTER ? 'all' : days })}
            />
            {registering && (
              <span className="text-xs text-muted">
                From {partOfMonth(registering)} to the fork. The{' '}
                <a
                  href={EF_PLAN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline"
                >
                  EF plan
                </a>{' '}
                aims to open registering in mid-January, which isn’t decided yet.
              </span>
            )}
          </div>
        </div>
      )}

      {tab === 'core' && (
        <div className="flex flex-col gap-4">
          <Field label="Validators in the core">
            <SegmentedControl
              ariaLabel="Validators in the core"
              value={String(scenario.core)}
              options={CORE_SIZES.map(c => ({ value: String(c), label: c.toLocaleString('en-US') }))}
              onChange={c => onChange({ core: Number(c) })}
            />
            <NumberInput
              label="Another core size"
              className="w-full"
              value={scenario.core}
              min={LIMITS.core.min}
              max={LIMITS.core.max}
              onChange={core => onChange({ core })}
            />
          </Field>
          <Field label="Largest validator allowed">
            <SegmentedControl
              ariaLabel="Largest validator allowed"
              value={String(scenario.cap)}
              options={MAX_BALANCES.map(c => ({ value: String(c), label: `${c.toLocaleString('en-US')} ETH` }))}
              onChange={c => onChange({ cap: Number(c) })}
            />
          </Field>
          <div className="flex flex-col">
            <AssumptionSlider
              disabled={disabled}
              label="Orbit seats"
              value={scenario.orbit}
              valueText={scenario.orbit.toLocaleString('en-US')}
              min={256}
              max={LIMITS.orbit.max}
              step={256}
              defaultValue={DEFAULT_SCENARIO.orbit}
              onChange={orbit => onChange({ orbit })}
            />
            {orbitWaitEpochs !== null && (
              <span className="text-xs text-muted">
                Outside the core, a turn every{' '}
                <span className="font-semibold text-foreground tabular-nums">{wait(orbitWaitEpochs)}</span>
              </span>
            )}
          </div>
        </div>
      )}

      {tab === 'runs' && (
        <div className="flex flex-col gap-4">
          <AssumptionSlider
            disabled={disabled}
            label="Look at one run"
            value={active === null ? 0 : active + 1}
            valueText={
              active === null ? 'All' : `${(active + 1).toLocaleString('en-US')} of ${runs.toLocaleString('en-US')}`
            }
            max={runs}
            step={1}
            onChange={run => onActive(run === 0 ? null : run - 1)}
          />
          <Field label="Number of runs">
            <SegmentedControl
              ariaLabel="Number of runs"
              className="[&>button]:px-2"
              value={String(scenario.runs)}
              options={RUN_COUNTS.map(c => ({ value: String(c), label: c.toLocaleString('en-US') }))}
              onChange={c => onChange({ runs: Number(c) })}
            />
          </Field>
          <Field
            label="Seed"
            hint="Picks which runs are drawn. The same seed, settings and starting day always give the same result."
          >
            <div className="flex w-full gap-2">
              <NumberInput
                label="Seed"
                className="min-w-0 flex-1"
                value={scenario.seed}
                min={0}
                max={LIMITS.seed.max}
                onChange={seed => onChange({ seed })}
              />
              <Button
                variant="secondary"
                size="sm"
                leadingIcon={<ArrowPathIcon />}
                onClick={() => onChange({ seed: Math.floor(Math.random() * 1_000_000) })}
              >
                Shuffle
              </Button>
            </div>
          </Field>
        </div>
      )}
    </div>
  );
}
