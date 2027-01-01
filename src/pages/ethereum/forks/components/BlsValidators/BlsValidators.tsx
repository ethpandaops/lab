import { useState, type JSX, type ReactNode } from 'react';
import clsx from 'clsx';
import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { OutLink, PanelNote } from '@/components/Overlays/PanelNote';
import type { Network } from '@/hooks/useConfig';
import { useNow } from '@/hooks/useNow';
import { StakalyticsCredit } from '@/pages/ethereum/entities/components/StakalyticsCredit';
import { useValidatorLabels } from '@/pages/ethereum/entities/hooks/useValidatorLabels';
import { ChoiceSwitch } from '@/pages/ethereum/forks/components/ChoiceSwitch';
import { useBlsValidators, type Conversions, type NewValidators } from '@/pages/ethereum/forks/hooks/useBlsValidators';
import { PACE_DAYS, validatorsLeft, type Holder } from '@/pages/ethereum/forks/utils/bls-validators';
import { formatDay, shortName } from '@/pages/ethereum/forks/utils/format-day';
import { countAlternatives, formatForkDay, plannedFork } from '@/pages/ethereum/forks/utils/planned-forks';
import { BarPlot } from './BarPlot';
import { ForkPlan } from './ForkPlan';
import { HolderSquares, SquareLegend, type HolderGroup } from './HolderSquares';
import { RemainingChart, type RemainingProjection } from './RemainingChart';

const DAY = 86_400;
type Unit = 'validators' | 'eth';
const UNITS = [
  { value: 'validators', label: 'Validators' },
  { value: 'eth', label: 'ETH' },
] as const;

const whole = (value: number): string => Math.round(value).toLocaleString('en-US');
/** "318k", "2.8k", "650" */
const shortEth = (eth: number): string =>
  eth >= 10_000 ? `${Math.round(eth / 1000)}k` : eth >= 1000 ? `${(eth / 1000).toFixed(1)}k` : whole(eth);
/** Words for validators, or the ETH they stand for. Estimates are rounded and marked */
const quantity = (validators: number, unit: Unit, ethEach: number, isEstimate: boolean): string =>
  `${isEstimate ? '~' : ''}${
    unit === 'eth' ? shortEth(validators * ethEach) : whole(isEstimate ? Math.round(validators / 10) * 10 : validators)
  }`;
const monthName = (month: string, withYear: boolean): string =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    ...(withYear && { year: 'numeric' }),
    timeZone: 'UTC',
  });
const dayName = (day: string): string => formatDay(Date.parse(`${day}T00:00:00Z`) / 1000);

/** What a panel shows while its numbers load or when they can't */
function Pending({
  section,
  what,
  className,
}: {
  section: { isLoading: boolean; error: unknown; retry: () => void };
  what: string;
  className: string;
}): JSX.Element {
  if (section.isLoading) return <LoadingContainer className={clsx('w-full rounded-sm', className)} />;
  if (!section.error) return <p className="text-sm/6 text-foreground-70">No data for {what} yet.</p>;
  return (
    <Alert
      variant="error"
      title={`Couldn't load ${what}`}
      actions={[{ label: 'Try again', onClick: section.retry }]}
      className="w-full"
    />
  );
}

/** Says that a panel's numbers stopped updating */
function Stale({
  section: { data, error, retry },
  what,
}: {
  section: { data: unknown; error: unknown; retry: () => void };
  what: string;
}): JSX.Element | null {
  if (data === undefined || error === null) return null;
  return (
    <Alert
      variant="error"
      title={`Couldn't refresh ${what}`}
      description="Some numbers are old or missing."
      actions={[{ label: 'Try again', onClick: retry }]}
      className="mb-3 w-full"
    />
  );
}

function PanelTitle({ children, note, aside }: { children: string; note: ReactNode; aside?: ReactNode }): JSX.Element {
  return (
    <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className="flex items-center gap-1.5">
        <h2 className="text-sm/5 font-semibold text-foreground">{children}</h2>
        {note}
      </div>
      {aside}
    </div>
  );
}

const RANGES = [
  { value: 'days', label: '90 days' },
  { value: 'months', label: '2 years' },
] as const;

function ConversionsPanel({ days, months }: Conversions): JSX.Element {
  const [range, setRange] = useState<'days' | 'months'>('days');
  const recent = days.slice(-90);
  const total = (range === 'days' ? recent : months).reduce((sum, { count }) => sum + count, 0);
  const bars =
    range === 'days'
      ? recent.map(({ day, count }, i) => ({
          name: dayName(day),
          value: count,
          tick: i % 30 === 7 ? dayName(day) : undefined,
        }))
      : months.map(({ month, count }, i) => ({
          name: monthName(month, true),
          value: count,
          tick: i % 6 === 1 ? monthName(month, false) : undefined,
        }));
  return (
    <>
      <PanelTitle
        note={
          <PanelNote
            about="conversions"
            steps={[
              {
                key: 'count',
                text: 'Count the messages in blocks that move a validator from 0x00 to a withdrawal address.',
              },
              { key: 'once', text: 'A validator can do this once, so none counts twice.' },
              { key: 'group', text: 'Group them by UTC day or month. Today is left out of the days until it is over.' },
            ]}
            doubts={[
              { question: 'Why the spikes?', answer: 'One owner often converts many validators at once.' },
              { question: 'Data', answer: 'Blocks, every hour.' },
            ]}
          />
        }
        aside={<ChoiceSwitch label="Conversions over" options={RANGES} value={range} onChange={setRange} compact />}
      >
        Conversions
      </PanelTitle>
      <BarPlot
        key={range}
        label="Conversions"
        bars={bars}
        fillClassName="fill-success"
        summary={
          <>
            <span className="font-semibold text-foreground">{whole(total)}</span>{' '}
            {range === 'days' ? 'in the last 90 days' : `since ${monthName(months[0]!.month, true)}`}
          </>
        }
      />
    </>
  );
}

function NewPanel({
  fresh,
  queue,
  hezeIsLive,
}: {
  fresh: NewValidators;
  queue: number | undefined;
  hezeIsLive: boolean;
}): JSX.Element {
  const { months, created, converted, pending, lostSinceHeze, lostSinceHezeEth } = fresh;
  return (
    <>
      <PanelTitle
        note={
          <PanelNote
            about="new validators"
            steps={[
              {
                key: 'created',
                text: 'Count validators created with 0x00 credentials, by the month they were created.',
              },
              {
                key: 'queue',
                text: 'Look in the deposit queue for 0x00 deposits whose key has no validator yet. Only those are at risk.',
              },
              {
                key: 'topup',
                text: 'Leave out top-ups. Most carry blank credentials, which look like 0x00 but change nothing.',
              },
            ]}
            doubts={[
              {
                question: 'Which deposits would Heze drop?',
                answer:
                  'Those made after it, for sure. The EF says also those still queued, while the newest spec spares them. Until they agree, clear the queue first.',
              },
              { question: 'Data', answer: 'Blocks and the deposit queue, about half an hour behind.' },
            ]}
          />
        }
      >
        New 0x00 validators
      </PanelTitle>
      <BarPlot
        label="New 0x00 validators"
        bars={months.map(({ month, count }, i) => ({
          name: monthName(month, true),
          value: count,
          tick: i % 2 === 1 ? monthName(month, false) : undefined,
        }))}
        fillClassName="fill-foreground-40"
        summary={
          <>
            <span className="font-semibold text-foreground">{whole(created)}</span> in 12 months, {whole(converted)}{' '}
            since converted
          </>
        }
      />
      <p className="mt-2 text-xs/5 text-foreground-70">
        {hezeIsLive ? (
          <>
            <span className={clsx('font-semibold', lostSinceHeze > 0 ? 'text-danger' : 'text-foreground')}>
              {whole(lostSinceHeze)} {lostSinceHeze === 1 ? 'deposit' : 'deposits'}
            </span>{' '}
            made since Heze {lostSinceHeze === 1 ? 'was' : 'were'} lost
            {lostSinceHeze > 0 && `, with ${shortEth(lostSinceHezeEth)} ETH`}.
          </>
        ) : (
          <>
            <span className={clsx('font-semibold', pending > 0 ? 'text-danger' : 'text-foreground')}>
              {whole(pending)}
              {queue !== undefined && queue >= pending && ` of ${whole(queue)}`} deposits in the queue
            </span>{' '}
            would create one. Whether Heze drops those still waiting isn&apos;t settled.
          </>
        )}
      </p>
    </>
  );
}

/** What is worth knowing about a holder beyond its squares */
function holderDetail({ name, eth, states, fell }: HolderGroup & { fell?: number }): string {
  const parts = [`${shortEth(eth)} ETH.`];
  if (states.silent > 0) parts.push(`${whole(states.silent)} silent.`);
  if (states.exited > 0) parts.push(`${whole(states.exited)} exited and stuck.`);
  if (fell !== undefined) {
    parts.push(
      fell > 0 ? `${whole(fell)} fewer active than ${PACE_DAYS} days ago.` : `None gone in ${PACE_DAYS} days.`
    );
  }
  return `${name}: ${parts.join(' ')}`;
}

/**
 * The validators that still have 0x00 withdrawal credentials, from now to the fork that is due to lock them: how many
 * would be left at today's pace, how fast they convert, who holds them, and which are stuck
 */
export function BlsValidators({ network }: { network: Network }): JSX.Element {
  const now = useNow(60_000) / 1000;
  const [unit, setUnit] = useState<Unit>('validators');
  const [alternative, setAlternative] = useState('0');
  const [view, setView] = useState<'today' | 'izar'>('izar');
  const [picked, setPicked] = useState<string>();

  const [gloas, heze, izar] = (['gloas', 'heze', 'izar'] as const).map(name =>
    plannedFork(network, name, now, Number(alternative))
  ) as [ReturnType<typeof plannedFork>, ReturnType<typeof plannedFork>, ReturnType<typeof plannedFork>];
  const isOver = izar.standing === 'live';
  const { counts, conversions, holders, fresh, queue } = useBlsValidators({
    now,
    endsAt: isOver ? izar.at : undefined,
    hezeAt: heze.standing === 'live' ? heze.at : undefined,
  });
  const owners = useValidatorLabels('organisation').labels;
  const operators = useValidatorLabels('operator_organisation').labels;
  const nameOf = (id: string): string =>
    shortName(owners.get(id)?.display_name || operators.get(id)?.display_name || id);

  const measured = counts.data;
  const last = measured?.at(-1);
  const held = holders.data?.groups.reduce(
    (sum, { count, eth }) => ({ count: sum.count + count, eth: sum.eth + eth }),
    {
      count: 0,
      eth: 0,
    }
  );
  const ethEach = held && held.count > 0 ? held.eth / held.count : 0;
  const shownUnit = ethEach > 0 ? unit : 'validators';
  const pace = conversions.data?.pace;
  const izarAt = izar.standing === 'target' || izar.standing === 'scheduled' ? izar.at : undefined;
  const leftAt = (at: number, perDay = pace?.now ?? 0): number =>
    last ? validatorsLeft(last.count, perDay, last.time, at) : 0;
  const projection: RemainingProjection | undefined =
    last && pace && izarAt !== undefined && izarAt > now
      ? {
          at: izarAt,
          value: leftAt(izarAt),
          low: leftAt(izarAt, pace.fastest),
          high: leftAt(izarAt, pace.slowest),
          needed: leftAt(now) / Math.max(1, (izarAt - now) / DAY),
          now: { time: now, value: leftAt(now) },
        }
      : undefined;
  const say = (validators: number, isEstimate: boolean): string => quantity(validators, shownUnit, ethEach, isEstimate);

  const isLate = last !== undefined && last.time < (Math.floor((isOver ? izar.at! : now) / DAY) - 1) * DAY;
  const lastDay = last ? formatDay(last.time) : '';
  const rows = last
    ? [
        { name: isLate ? lastDay : isOver ? 'At Izar' : 'Today', value: last.count, isEstimate: false, isEnd: isOver },
        ...(projection && heze.at !== undefined && heze.at > now && heze.at < projection.at
          ? [{ name: 'Heze', value: leftAt(heze.at), isEstimate: true, isEnd: false }]
          : []),
        ...(projection ? [{ name: 'Izar', value: projection.value, isEstimate: true, isEnd: true }] : []),
      ]
    : [];
  const end = rows.at(-1);
  const options = Array.from({ length: countAlternatives(network) + 1 }, (_, i) => ({
    value: String(i),
    label: formatForkDay(plannedFork(network, 'izar', now, i)).replace('~', ''),
  })).filter(({ label }) => label !== '');

  const leaving = last && projection ? last.count - projection.value : 0;
  const fellLately = holders.data?.groups.reduce((sum, { fell = 0 }) => sum + fell, 0) ?? 0;
  const canLook = projection !== undefined && fellLately > 0;
  const isAtIzar = canLook && view === 'izar';
  const keyOf = (group: Holder): string => group.id ?? (group.others ? 'others' : 'unmatched');
  const groups = (holders.data?.groups ?? []).map(group => ({
    ...group,
    key: keyOf(group),
    name: group.others ? `${group.others.length} others` : group.id === undefined ? 'Not matched' : nameOf(group.id),
    leaving: fellLately > 0 ? Math.min(group.count, (leaving * (group.fell ?? 0)) / fellLately) : 0,
  }));
  const pickedGroup = groups.find(({ key }) => key === picked);
  const inState = (state: 'silent' | 'exited'): number => groups.reduce((sum, { states }) => sum + states[state], 0);

  const leftNote = (about: string): JSX.Element => (
    <PanelNote
      about={about}
      steps={[
        {
          key: 'count',
          text: "Count every validator with 0x00 credentials, with those that exited but can't withdraw.",
        },
        ...(projection && pace
          ? [
              {
                key: 'pace',
                text: `Count conversions in the last ${PACE_DAYS} days: ${whole(pace.now * PACE_DAYS)}, or ${pace.now.toFixed(1)} a day.`,
              },
              { key: 'take', text: 'Take that many off each day until the fork.' },
            ]
          : []),
        ...(ethEach > 0
          ? [{ key: 'eth', text: `ETH is validators times ${ethEach.toFixed(1)}, their average balance now.` }]
          : []),
      ]}
      doubts={[
        ...(projection && pace
          ? [
              {
                question: 'How sure is it?',
                answer: `It assumes no rush. The range is the fastest and slowest ${PACE_DAYS} days of the past year, ${pace.fastest.toFixed(1)} and ${pace.slowest.toFixed(1)} a day, kept up until the fork.`,
              },
            ]
          : []),
        { question: 'Data', answer: 'The validator set and blocks, every hour.' },
      ]}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <ForkPlan gloas={gloas} heze={heze} izar={izar} now={now} />

      <Card>
        <h2 className="text-base/6 font-semibold text-foreground">Still on 0x00</h2>
        <p className="mb-4 text-xs/5 text-foreground-70">
          No withdrawal address, so their ETH can&apos;t leave until they convert. EIP-8365 doesn&apos;t touch them.
          What Izar does to them is a separate plan.
        </p>
        {!measured || !last || !end ? (
          <Pending section={counts} what="0x00 validators" className="h-72" />
        ) : (
          <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
            <div className="min-w-0">
              <Stale section={counts} what="the count" />
              <div className="flex min-h-8 items-center gap-2">
                {ethEach > 0 && (
                  <ChoiceSwitch label="Count in" options={UNITS} value={unit} onChange={setUnit} compact />
                )}
                {leftNote('what is left')}
              </div>
              <div className="my-3.5 flex items-center gap-3">
                <span
                  className={clsx(
                    'text-5xl font-semibold tracking-tight tabular-nums lg:text-6xl',
                    end.isEnd ? 'text-danger' : 'text-foreground'
                  )}
                >
                  {say(end.value, end.isEstimate)}
                </span>
                <div className="min-w-0">
                  <p className="text-base/5 text-foreground sm:text-lg/6">
                    {shownUnit === 'eth' && 'ETH '}
                    {end.isEstimate
                      ? 'left on 0x00 at Izar'
                      : isLate
                        ? `on 0x00 on ${lastDay}`
                        : isOver
                          ? 'still on 0x00 at Izar'
                          : 'on 0x00 today'}
                  </p>
                  <p className="text-xs/5 text-foreground-70 tabular-nums">
                    {end.isEstimate && "At today's pace: "}
                    {ethEach > 0 &&
                      `${quantity(end.value, shownUnit === 'eth' ? 'validators' : 'eth', ethEach, end.isEstimate)} ${shownUnit === 'eth' ? 'validators' : 'ETH'}`}
                    {end.isEstimate &&
                      `${ethEach > 0 ? ', ' : ''}${Math.round((end.value / last.count) * 100)}% of ${isLate ? `${lastDay}'s count` : "today's"}`}
                  </p>
                </div>
              </div>
              {rows.length > 1 && (
                <ul className="flex flex-col gap-1.5 text-sm/5">
                  {rows.map(({ name, value, isEstimate, isEnd }) => (
                    <li key={name} className="flex items-center gap-2.5 text-foreground">
                      <span className="w-12 shrink-0">{name}</span>
                      <span className="h-5 min-w-0 flex-1 overflow-hidden rounded-2xs bg-foreground-12">
                        <span
                          className={clsx('block h-full', isEnd ? 'bg-danger' : 'bg-foreground-40')}
                          style={{ width: `${(value / last.count) * 100}%` }}
                        />
                      </span>
                      <span className="w-16 shrink-0 text-right font-semibold tabular-nums">
                        {say(value, isEstimate)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {projection && pace && (
                <>
                  <p className="mt-3.5 flex flex-wrap gap-x-5 text-sm/6 text-foreground-70 tabular-nums">
                    <span>
                      <span className="text-lg/6 font-semibold text-foreground">{whole(pace.now)} a day</span> now
                    </span>
                    <span>
                      <span className="text-lg/6 font-semibold text-foreground">
                        {whole(Math.ceil(projection.needed))} a day
                      </span>{' '}
                      to clear it
                    </span>
                  </p>
                  <p className="mt-1.5 text-xs/5 text-foreground-70 tabular-nums">
                    {say(projection.low, true)} to {say(projection.high, true)} at the past year&apos;s fastest and
                    slowest pace.
                  </p>
                </>
              )}
              {izar.standing === 'target' && options.length > 1 && (
                <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs/5 text-foreground-70">
                  If Izar is
                  <ChoiceSwitch
                    label="If Izar is on"
                    options={options}
                    value={alternative}
                    onChange={setAlternative}
                    compact
                  />
                </div>
              )}
            </div>
            <RemainingChart
              measured={measured.map(({ time, count, activeEth }) => ({
                time,
                // The daily table has no ETH for exited validators, so theirs is today's
                value:
                  shownUnit === 'eth' && ethEach > 0
                    ? (activeEth +
                        (holders.data?.groups.reduce((sum, group) => sum + group.eth, 0) ?? 0) -
                        last.activeEth) /
                      ethEach
                    : count,
              }))}
              projection={projection}
              heze={heze}
              izar={izar}
              unitsEach={shownUnit === 'eth' ? ethEach : 1}
              format={say}
              lastName={isOver || isLate ? lastDay : 'Today'}
              note={leftNote('the chart')}
            />
          </div>
        )}
        {!isOver && (
          <p className="mt-4 rounded-sm bg-foreground-5 px-3 py-2.5 text-sm/5 text-foreground">
            <span className="font-semibold">Run one?</span>{' '}
            <OutLink href="https://launchpad.ethereum.org/en/withdrawals">Convert it</OutLink> before Izar. To keep
            validating after, it also needs a post-quantum key.
          </p>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <Stale section={conversions} what="conversions" />
          {conversions.data ? (
            <ConversionsPanel {...conversions.data} />
          ) : (
            <Pending section={conversions} what="conversions" className="h-52" />
          )}
        </Card>
        <Card>
          <Stale section={fresh} what="new validators" />
          {fresh.data ? (
            <NewPanel fresh={fresh.data} queue={queue.data} hezeIsLive={heze.standing === 'live'} />
          ) : (
            <Pending section={fresh} what="new validators" className="h-52" />
          )}
        </Card>
      </div>

      <Card>
        <Stale section={holders} what="who holds them" />
        {groups.length === 0 ? (
          <Pending section={holders} what="who holds them" className="h-64" />
        ) : (
          <div className="flex flex-col gap-3">
            <PanelTitle
              note={
                <PanelNote
                  about="who is left"
                  steps={[
                    { key: 'square', text: 'One square is 10 validators, gathered by who owns or runs them.' },
                    {
                      key: 'match',
                      text: 'Names come from Stakalytics labels. Those lean on withdrawal addresses, and 0x00 validators have none, so most match nobody.',
                    },
                    {
                      key: 'silent',
                      text: 'Silent: active, with no attestation in a block for 26 weeks.',
                    },
                    ...(canLook
                      ? [
                          {
                            key: 'izar',
                            text: `At Izar: as many turn green as convert by then at today's pace, shared out by how many active validators each group lost in the last ${PACE_DAYS} days.`,
                          },
                        ]
                      : []),
                  ]}
                  doubts={[
                    {
                      question: 'Are the silent ones lost?',
                      answer: "We can't tell. Their signing key is offline, but the withdrawal key may still exist.",
                    },
                    { question: 'Data', answer: `The validator set of ${dayName(holders.data!.day)}, every hour.` },
                  ]}
                />
              }
              aside={
                canLook && (
                  <ChoiceSwitch
                    label="Show validators"
                    options={[
                      { value: 'today', label: 'Today' },
                      { value: 'izar', label: 'At Izar' },
                    ]}
                    value={view}
                    onChange={setView}
                    compact
                  />
                )
              }
            >
              Who&apos;s left
            </PanelTitle>
            <SquareLegend isAtIzar={isAtIzar} />
            <HolderSquares
              groups={groups}
              isAtIzar={isAtIzar}
              format={({ count, eth }) => (shownUnit === 'eth' ? `${shortEth(eth)} ETH` : whole(count))}
              picked={picked}
              onPick={setPicked}
            />
            <p className="min-h-5 text-xs/5 text-foreground-70" aria-live="polite">
              {pickedGroup ? holderDetail(pickedGroup) : 'Pick a group for more.'}
            </p>
          </div>
        )}
      </Card>

      <Card>
        <PanelTitle
          note={
            <PanelNote
              about="stuck validators and deposits"
              steps={[
                { key: 'silent', text: 'Silent: active, with no attestation in a block for 26 weeks.' },
                { key: 'stuck', text: "Exited: still on 0x00, so the ETH can't leave." },
                {
                  key: 'lost',
                  text: 'No validator: 0x00 deposits that left the queue without creating one. Counted since May 2025, when deposits moved to this queue.',
                },
              ]}
              doubts={[
                {
                  question: "What can't we see?",
                  answer: 'Conversions a node turns down. They are never passed on, so they leave no trace.',
                },
              ]}
            />
          }
        >
          Stuck or failing
        </PanelTitle>
        <dl className="mt-2 grid grid-cols-3 gap-x-4">
          {[
            { key: 'silent', value: holders.data && inState('silent'), label: 'silent for 6 months', section: holders },
            {
              key: 'exited',
              value: holders.data && inState('exited'),
              label: "exited, can't withdraw",
              section: holders,
            },
            {
              key: 'lost',
              value: fresh.data?.lost,
              label: `${fresh.data?.lost === 1 ? 'deposit' : 'deposits'} made no validator`,
              section: fresh,
            },
          ].map(({ key, value, label, section }) => (
            <div key={key} className="flex flex-col-reverse justify-end">
              <dt className="text-sm/5 text-foreground-70">{label}</dt>
              <dd className="text-2xl/8 font-semibold tracking-tight text-foreground tabular-nums">
                {value !== undefined ? (
                  whole(value)
                ) : section.isLoading ? (
                  <LoadingContainer className="h-6 w-16 rounded-xs" />
                ) : (
                  '–'
                )}
              </dd>
            </div>
          ))}
        </dl>
      </Card>

      <StakalyticsCredit neutral changed />
    </div>
  );
}
