import { useMemo, type JSX } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import type { MarkLineConfig, SeriesData } from '@/components/Charts/MultiLine/MultiLine.types';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { SelectMenu } from '@/components/Forms/SelectMenu';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import {
  ReadinessVerdict,
  type ReadinessVerdictProps,
} from '@/pages/ethereum/pqai/readiness/components/ReadinessVerdict';
import { InspectSection } from '@/pages/ethereum/validators/components';
import { formatDayLabel } from '@/pages/ethereum/validators/utils/overview';
import { getDataVizColors } from '@/utils';
import { completeUtcDays } from '@/utils/time';

import { BunkerModeSkeleton } from './components/BunkerModeSkeleton';
import { LargeMoves } from './components/LargeMoves';
import { LargestAddressesTable } from './components/LargestAddressesTable';
import {
  AGENCIES_STATEMENT_URL,
  BUNKER_EVENTS,
  BUNKER_MODE_CALL_URL,
  BUNKER_RANGE_OPTIONS,
  DEFAULT_BUNKER_RANGE,
  DEFAULT_HOLDERS,
  HOLDER_OPTIONS,
  LARGEST_ANCHOR,
  PQAI_2_URL,
  WAR_MODE_POST_URL,
  type BunkerRange,
  type HolderOption,
} from './constants';
import { useBunkerModeData } from './hooks/useBunkerModeData';
import { useLargeMoves } from './hooks/useLargeMoves';
import { fitAxis } from '@/utils/axis';
import {
  bunkerVerdict,
  CUTOFF_ETH,
  holdersOf,
  KEY_EXPOSURE_LABEL,
  KEY_EXPOSURES,
  largeMoves,
  SHARE_DIGITS,
  type BunkerVerdict,
  type HolderFilter,
  type KeyExposure,
} from './utils/key-exposure';

const HALF_DAY = 43_200;
/** Share of a time chart's axis the data may fill when it has marks, so their labels along the top clear it */
const DATA_HEADROOM = 0.65;

const daySeconds = (day: string): number => Date.parse(`${day}T00:00:00Z`) / 1000;
const percent = (fraction: number): string => `${(fraction * 100).toFixed(SHARE_DIGITS)}%`;

const link = (href: string, text: string): JSX.Element => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
    {text}
  </a>
);

const holderFilter = (option: HolderOption): HolderFilter =>
  'usdTier' in option ? cell => cell.usdTier >= option.usdTier : cell => cell.ethTier >= option.ethTier;

const VERDICT_ANSWER: Record<BunkerVerdict['state'], Pick<ReadinessVerdictProps, 'answer' | 'good'>> = {
  rising: { answer: 'Yes', good: true },
  flat: { answer: 'No real change', good: null },
  falling: { answer: 'No', good: false },
};

/** One sentence on how the never-signed share of the holders' ETH moved over the range */
function shareMove(verdict: BunkerVerdict, who: string): string {
  const now = `${who[0]?.toUpperCase()}${who.slice(1)} keep ${percent(verdict.shareTo)} of their ETH in never-signed addresses`;
  const since = formatDayLabel(verdict.from);
  if (percent(verdict.shareTo) === percent(verdict.shareFrom)) return `${now}, as they did on ${since}.`;
  const direction = verdict.shareTo > verdict.shareFrom ? 'up' : 'down';
  return `${now}, ${direction} from ${percent(verdict.shareFrom)} on ${since}.`;
}

/**
 * Whether holders are moving ETH into addresses that have never signed, for the holders the dropdown picks: where their
 * ETH sits by whether its key is exposed, the ETH moving into and out of never-signed addresses each day, and the
 * largest addresses. Everything follows the range.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate();
  const search = useSearch({ from: '/ethereum/pqai/bunker-mode' });
  const range: BunkerRange = search.t ?? DEFAULT_BUNKER_RANGE;
  const option = HOLDER_OPTIONS.find(o => o.value === (search.holders ?? DEFAULT_HOLDERS)) ?? HOLDER_OPTIONS[0];
  const filter = useMemo(() => holderFilter(option), [option]);
  const byDollars = 'usdTier' in option;
  const flowsTier = 'ethTier' in option ? option.ethTier : CUTOFF_ETH;
  const { DATA_COLORS } = getDataVizColors();
  const { days, flows, flowsThrough, isLoading, error } = useBunkerModeData(range, flowsTier);
  const first = days[0];
  const last = days.at(-1);

  const verdict = useMemo(() => bunkerVerdict(days, filter), [days, filter]);
  const moveBalances = useLargeMoves(first?.day, last?.day);
  const moves = useMemo(() => {
    if (!first || !last) return [];
    const holders = holdersOf(last, filter);
    const total = KEY_EXPOSURES.reduce((sum, e) => sum + holders[e].eth, 0);
    return largeMoves(moveBalances.first, moveBalances.last, { first: first.price, last: last.price }, filter, total);
  }, [first, last, moveBalances.first, moveBalances.last, filter]);
  const shares = useMemo(
    () =>
      days.map(d => {
        const holders = holdersOf(d, filter);
        const total = KEY_EXPOSURES.reduce((sum, e) => sum + holders[e].eth, 0);
        return { day: d.day, holders, total };
      }),
    [days, filter]
  );

  const setSearch = (patch: Partial<typeof search>, hash?: string): void => {
    navigate({
      to: '/ethereum/pqai/bunker-mode',
      search: { ...search, ...patch },
      hash,
      hashScrollIntoView: false,
      replace: true,
      resetScroll: false,
    });
  };

  const colors: Record<KeyExposure, string> = {
    never_signed: DATA_COLORS.emerald,
    signed: DATA_COLORS.orange,
    contract: DATA_COLORS.slate,
  };
  const marksFrom = (from: string, to: string): MarkLineConfig[] =>
    BUNKER_EVENTS.filter(e => e.day >= from && e.day <= to).map(e => ({ xValue: daySeconds(e.day), label: e.label }));

  const sharesChart = (inModal: boolean): JSX.Element | null => {
    const start = shares[0]?.day;
    const end = shares.at(-1)?.day;
    if (!start || !end) return null;
    const series: SeriesData[] = KEY_EXPOSURES.map(exposure => ({
      name: KEY_EXPOSURE_LABEL[exposure],
      data: shares.map(
        d =>
          [daySeconds(d.day), d.total > 0 ? Number(((d.holders[exposure].eth / d.total) * 100).toFixed(2)) : null] as [
            number,
            number | null,
          ]
      ),
      color: colors[exposure],
      showSymbol: false,
      showArea: true,
      stack: 'eth',
    }));
    return (
      <MultiLineChart
        series={series}
        xAxis={{ type: 'time', min: daySeconds(start), max: daySeconds(end) }}
        yAxis={{ name: 'Share of ETH', min: 0, max: 100, formatter: v => `${v}%` }}
        height={inModal ? 600 : 360}
        showLegend
        legendPosition="top"
        markLines={marksFrom(start, end)}
        endLabels={false}
      />
    );
  };

  const flowsChart = (inModal: boolean): JSX.Element | null => {
    const start = flows[0]?.day;
    const end = flows.at(-1)?.day;
    if (!start || !end) return null;
    const markLines = marksFrom(start, end);
    const series: SeriesData[] = [
      {
        name: 'Into never-signed addresses',
        data: flows.map(f => [daySeconds(f.day), Math.round(f.newHolders.eth)] as [number, number]),
        color: colors.never_signed,
        seriesType: 'bar',
      },
      {
        name: 'Signed, kept there',
        data: flows.map(f => [daySeconds(f.day), Math.round(f.signedKept.eth)] as [number, number]),
        color: colors.signed,
        seriesType: 'bar',
        stack: 'out',
      },
      {
        name: 'Signed and moved out',
        data: flows.map(f => [daySeconds(f.day), Math.round(f.signedMovedOut.eth)] as [number, number]),
        color: DATA_COLORS.violet,
        seriesType: 'bar',
        stack: 'out',
      },
    ];
    const peak = Math.max(0, ...flows.flatMap(f => [f.newHolders.eth, f.signedKept.eth + f.signedMovedOut.eth]));
    const axis = fitAxis(0, peak, markLines.length ? DATA_HEADROOM : 1);
    return (
      <MultiLineChart
        series={series}
        xAxis={{ type: 'time', min: daySeconds(start) - HALF_DAY, max: daySeconds(end) + HALF_DAY }}
        yAxis={{ name: 'ETH', min: 0, max: axis?.max }}
        height={inModal ? 600 : 320}
        showLegend
        legendPosition="top"
        markLines={markLines}
        endLabels={false}
      />
    );
  };

  return (
    <Container>
      <Header title="Bunker mode" description="Whether holders are moving ETH into addresses that have never signed" />

      <p className="mb-6 max-w-4xl text-sm/6 text-foreground">
        An Ethereum address is a hash of its public key, so an address that has never signed a transaction keeps its key
        hidden, and a break of the signature scheme has no key to attack. Justin Drake{' '}
        {link(BUNKER_MODE_CALL_URL, 'called for holding ETH there')} on Oct 7, and after{' '}
        {link(AGENCIES_STATEMENT_URL, 'US agencies warned')} of AI-found weaknesses in cryptography on Dec 2, he{' '}
        {link(WAR_MODE_POST_URL, 'urged custodians to move within weeks')}. The EF&apos;s {link(PQAI_2_URL, 'PQAI #2')}{' '}
        points users to it too.
      </p>

      <div className="mb-6 flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <SegmentedControl
            options={BUNKER_RANGE_OPTIONS}
            value={range}
            onChange={value => setSearch({ t: value })}
            ariaLabel="Time range"
          />
          <SelectMenu
            options={HOLDER_OPTIONS.map(o => ({ value: o.value, label: o.label }))}
            value={option.value}
            onChange={value => setSearch({ holders: value === DEFAULT_HOLDERS ? undefined : value })}
            className="w-56"
          />
          {first && last && (
            <span className="text-sm text-muted">
              {formatDayLabel(first.day)} to {formatDayLabel(last.day)}
            </span>
          )}
        </div>
      </div>

      {error && <Alert variant="error" title="Could not load address balances" description={error.message} />}
      {!error && !isLoading && last && last.day < (completeUtcDays(2)[0] ?? last.day) && (
        <div className="mb-6">
          <Alert variant="warning" title={`Balances are recorded up to ${formatDayLabel(last.day)}`} />
        </div>
      )}
      {!error && isLoading && <BunkerModeSkeleton />}
      {!error && !isLoading && (!first || !last) && (
        <Alert
          variant="info"
          title="No address balances for this network"
          description="No complete day of balances has been recorded for this network yet."
        />
      )}

      {!error && !isLoading && first && last && (
        <div className="flex flex-col gap-10">
          {verdict ? (
            <ReadinessVerdict
              question={`Are ${option.who} moving ETH into addresses that have never signed?`}
              {...VERDICT_ANSWER[verdict.state]}
              detail={shareMove(verdict, option.who)}
            />
          ) : (
            <Alert
              variant="info"
              title={`No ${option.who} on ${formatDayLabel(first.day)} or ${formatDayLabel(last.day)}`}
            />
          )}

          {verdict && (
            <InspectSection title="Large moves" anchorId="large-moves">
              <LargeMoves
                fromDay={verdict.from}
                toDay={verdict.to}
                points={(verdict.shareTo - verdict.shareFrom) * 100}
                moves={moves}
                resetKey={[option.value, range].join()}
                isLoading={moveBalances.isLoading}
                error={moveBalances.error}
              />
            </InspectSection>
          )}

          <InspectSection title="Where their ETH sits">
            <PopoutCard title="Share of ETH by address type" anchorId="where-eth-sits" modalSize="full">
              {({ inModal }) => sharesChart(inModal)}
            </PopoutCard>
          </InspectSection>

          <InspectSection
            title="Into and out of never-signed addresses"
            meta={flowsThrough !== null && flowsThrough < last.day ? `To ${formatDayLabel(flowsThrough)}` : undefined}
          >
            <PopoutCard
              title={byDollars ? 'ETH per day, all holders' : 'ETH per day'}
              subtitle="An address counts once it has stayed in its new state for 7 days"
              anchorId="bunker-flows"
              modalSize="full"
            >
              {({ inModal }) => flowsChart(inModal)}
            </PopoutCard>
          </InspectSection>

          <InspectSection title="Largest addresses" anchorId={LARGEST_ANCHOR} meta={formatDayLabel(last.day)}>
            <LargestAddressesTable
              day={last.day}
              fromDay={first.day}
              holders={holdersOf(last, () => true)}
              price={last.price}
              filter={search.largest ?? 'all'}
              onFilterChange={value => setSearch({ largest: value === 'all' ? undefined : value }, LARGEST_ANCHOR)}
            />
          </InspectSection>
        </div>
      )}
    </Container>
  );
}
