import { useMemo, type JSX } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import type { MarkLineConfig, SeriesData } from '@/components/Charts/MultiLine/MultiLine.types';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { SelectMenu } from '@/components/Forms/SelectMenu';
import { Card } from '@/components/Layout/Card';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { Table } from '@/components/Lists/Table';
import { useThemeColors } from '@/hooks/useThemeColors';
import {
  ReadinessVerdict,
  type ReadinessVerdictProps,
} from '@/pages/ethereum/post-quantum/readiness/components/ReadinessVerdict';
import { InspectSection } from '@/pages/ethereum/validators/components';
import { formatCompact, formatDayLabel } from '@/pages/ethereum/validators/utils/overview';
import { getDataVizColors } from '@/utils';
import { completeUtcDays } from '@/utils/time';

import { BunkerModeSkeleton } from './components/BunkerModeSkeleton';
import { LargestAddressesTable } from './components/LargestAddressesTable';
import { SignedAgainTable } from './components/SignedAgainTable';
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
  REACTION_DAYS,
  WAR_MODE_POST_URL,
  type BunkerRange,
  type HolderOption,
} from './constants';
import { useBunkerModeData } from './hooks/useBunkerModeData';
import { fitAxis } from './utils/axis';
import {
  bandShares,
  bunkerVerdict,
  CUTOFF_ETH,
  DORMANCY_LABEL,
  ETH_TIER_LABEL,
  holdersOf,
  idleOf,
  KEY_EXPOSURE_LABEL,
  KEY_EXPOSURES,
  neverSignedShare,
  reactions,
  SHARE_DIGITS,
  USD_TIER_LABEL,
  IDLE_DORMANCIES,
  type BunkerVerdict,
  type Dormancy,
  type HolderFilter,
  type KeyExposure,
} from './utils/key-exposure';

const HALF_DAY = 43_200;
/** Share of a time chart's axis the data may fill when it has marks, so their labels along the top clear it */
const DATA_HEADROOM = 0.65;
/** Smallest move, in percentage points, a share chart's axis spans, so day-to-day noise stays flat */
const SHARE_MIN_SPAN = 2;

const daySeconds = (day: string): number => Date.parse(`${day}T00:00:00Z`) / 1000;
const percent = (fraction: number): string => `${(fraction * 100).toFixed(SHARE_DIGITS)}%`;
const times = (ratio: number): string =>
  `${ratio < 10 ? ratio.toFixed(1) : Math.round(ratio).toLocaleString('en-US')}×`;

const link = (href: string, text: string): JSX.Element => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
    {text}
  </a>
);

const holderFilter = (option: HolderOption): HolderFilter =>
  'usdTier' in option ? cell => cell.usdTier >= option.usdTier : cell => cell.ethTier >= option.ethTier;

const values = (series: SeriesData[]): number[] =>
  series.flatMap(s => (s.data as Array<[number, number | null]>).flatMap(([, y]) => (y === null ? [] : [y])));

/** Each x's total across stacked series, or each value when nothing is stacked */
const stackedValues = (series: SeriesData[]): number[] => {
  if (!series.some(s => s.stack)) return values(series);
  const totals = new Map<number, number>();
  for (const s of series)
    for (const [x, y] of s.data as Array<[number, number | null]>) totals.set(x, (totals.get(x) ?? 0) + (y ?? 0));
  return [...totals.values()];
};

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
 * Whether holders are moving ETH into addresses that have never signed, for the holders the dropdown picks: the
 * never-signed share of their ETH and addresses, what each address type holds, new never-signed holders and those that
 * signed each day, the never-signed share of each balance band, and the largest addresses. Everything follows the range.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate();
  const search = useSearch({ from: '/ethereum/post-quantum/bunker-mode' });
  const range: BunkerRange = search.t ?? DEFAULT_BUNKER_RANGE;
  const option = HOLDER_OPTIONS.find(o => o.value === (search.holders ?? DEFAULT_HOLDERS)) ?? HOLDER_OPTIONS[0];
  const filter = useMemo(() => holderFilter(option), [option]);
  const byDollars = 'usdTier' in option;
  const flowsTier = 'ethTier' in option ? option.ethTier : CUTOFF_ETH;
  const themeColors = useThemeColors();
  const { DATA_COLORS } = getDataVizColors();
  const { days, flows, flowsThrough, idle, rangeFilter, isLoading, error } = useBunkerModeData(range, flowsTier);
  const first = days[0];
  const last = days.at(-1);

  const holders = useMemo(() => days.map(d => ({ day: d.day, holders: holdersOf(d, filter) })), [days, filter]);
  const verdict = useMemo(() => bunkerVerdict(days, filter), [days, filter]);
  const reacted = useMemo(() => reactions(flows, BUNKER_EVENTS, REACTION_DAYS), [flows]);
  const idleHolders = useMemo(() => idle.map(d => ({ day: d.day, ...idleOf(d, filter) })), [idle, filter]);
  const listFilter = useMemo<HolderFilter>(
    () => ('ethTier' in option ? cell => cell.ethTier >= option.ethTier : () => true),
    [option]
  );
  const signedAgainTotal = useMemo(
    () =>
      idle.reduce((sum, d) => {
        const { woken } = idleOf(d, listFilter);
        return sum + IDLE_DORMANCIES.reduce<number>((n, band) => n + woken[band].count, 0);
      }, 0),
    [idle, listFilter]
  );
  const prices = useMemo(() => new Map(days.map(d => [d.day, d.price])), [days]);

  const setSearch = (patch: Partial<typeof search>, hash?: string): void => {
    navigate({
      to: '/ethereum/post-quantum/bunker-mode',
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
  const dormancyColors: Record<Dormancy, string> = {
    0: DATA_COLORS.slate,
    1: DATA_COLORS.sky,
    3: DATA_COLORS.amber,
    5: DATA_COLORS.red,
    8: DATA_COLORS.violet,
  };
  const markLines: MarkLineConfig[] =
    first && last
      ? BUNKER_EVENTS.filter(e => e.day >= first.day && e.day <= last.day).map(e => ({
          xValue: daySeconds(e.day),
          label: e.label,
        }))
      : [];
  const fill = markLines.length ? DATA_HEADROOM : 1;
  const timeAxis =
    first && last ? { type: 'time' as const, min: daySeconds(first.day), max: daySeconds(last.day) } : null;
  const barAxis = timeAxis && { ...timeAxis, min: timeAxis.min - HALF_DAY, max: timeAxis.max + HALF_DAY };

  const shareSeries = (value: 'eth' | 'count'): SeriesData[] => [
    {
      name: 'Never signed',
      data: holders.map(({ day, holders: h }) => {
        const share = neverSignedShare(h, value);
        return [daySeconds(day), share === null ? null : Number((share * 100).toFixed(2))] as [number, number | null];
      }),
      color: colors.never_signed,
      showSymbol: false,
    },
  ];

  const typeSeries = (value: 'eth' | 'count'): SeriesData[] =>
    KEY_EXPOSURES.map(exposure => ({
      name: KEY_EXPOSURE_LABEL[exposure],
      data: holders.map(({ day, holders: h }) => [daySeconds(day), Math.round(h[exposure][value])] as [number, number]),
      color: colors[exposure],
      showSymbol: false,
    }));

  const flowSeries = (value: 'eth' | 'count'): SeriesData[] => [
    {
      name: 'New never-signed holders',
      data: flows.map(f => [daySeconds(f.day), Math.round(f.newHolders[value])] as [number, number]),
      color: colors.never_signed,
      seriesType: 'bar',
    },
    {
      name: 'Never-signed holders that signed',
      data: flows.map(f => [daySeconds(f.day), Math.round(f.signedHolders[value])] as [number, number]),
      color: colors.signed,
      seriesType: 'bar',
    },
  ];

  const idleSeries = (value: 'eth' | 'count'): SeriesData[] =>
    IDLE_DORMANCIES.map(band => ({
      name: DORMANCY_LABEL[band],
      data: idleHolders.map(d => [daySeconds(d.day), Math.round(d.idle[band][value])] as [number, number]),
      color: dormancyColors[band],
      showSymbol: false,
      showArea: true,
      stack: 'idle',
    }));

  const wakeSeries = (value: 'eth' | 'count'): SeriesData[] =>
    IDLE_DORMANCIES.map(band => ({
      name: DORMANCY_LABEL[band],
      data: idleHolders.map(d => [daySeconds(d.day), Math.round(d.woken[band][value])] as [number, number]),
      color: dormancyColors[band],
      seriesType: 'bar',
      stack: 'woken',
    }));

  const timeChart = (
    series: SeriesData[],
    yAxis: { name: string; formatter?: (v: number) => string; minInterval?: number },
    inModal: boolean,
    scale: 'share' | 'zero' | 'bars'
  ): JSX.Element | null => {
    if (!timeAxis || !barAxis) return null;
    const ys = stackedValues(series);
    const axis =
      scale === 'share'
        ? fitAxis(Math.min(...ys), Math.max(...ys), fill, SHARE_MIN_SPAN, 100)
        : fitAxis(0, Math.max(0, ...ys), fill);
    return (
      <MultiLineChart
        series={series}
        xAxis={scale === 'bars' ? barAxis : timeAxis}
        yAxis={{ ...yAxis, min: axis?.min ?? 0, max: axis?.max }}
        height={inModal ? 600 : 320}
        showLegend={series.length > 1}
        legendPosition="top"
        markLines={markLines}
        endLabels={false}
        syncGroup={inModal ? undefined : 'bunker-days'}
      />
    );
  };

  const bandChart = (
    bands: 'ethTier' | 'usdTier',
    labels: Record<number, string>,
    inModal: boolean
  ): JSX.Element | null => {
    if (!first || !last) return null;
    const shares = bandShares(first, last, bands, filter);
    const toPercent = (share: number | null): number | null =>
      share === null ? null : Number((share * 100).toFixed(2));
    return (
      <MultiLineChart
        series={[
          {
            name: formatDayLabel(first.day),
            data: shares.map(s => toPercent(s.from)),
            color: themeColors.muted,
            seriesType: 'bar',
            barMaxWidth: 28,
          },
          {
            name: formatDayLabel(last.day),
            data: shares.map(s => toPercent(s.to)),
            color: colors.never_signed,
            seriesType: 'bar',
            barMaxWidth: 28,
          },
        ]}
        xAxis={{ type: 'category', labels: shares.map(s => labels[s.tier] ?? String(s.tier)), interval: 0 }}
        yAxis={{ name: 'Never signed', min: 0, formatter: v => `${v}%` }}
        height={inModal ? 600 : 300}
        showLegend
        legendPosition="top"
      />
    );
  };

  const flowsSuffix = byDollars ? ', all holders' : '';
  const reactionRows = [
    ...(reacted.before ? [{ key: 'before', label: 'Before', ...reacted.before, ratio: null as number | null }] : []),
    ...reacted.after.map(r => ({ key: r.event.day, label: r.event.label, ...r })),
  ];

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
        {byDollars && (
          <p className="text-sm text-muted">
            Valued at each day&apos;s ETH/USD close, so a price move carries addresses across the line.
          </p>
        )}
      </div>

      {error && <Alert variant="error" title="Could not load address balances" description={error.message} />}
      {!error && !isLoading && last && last.day < (completeUtcDays(1)[0] ?? last.day) && (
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

          <InspectSection title="Never-signed share">
            <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
              <PopoutCard title="Of ETH held" anchorId="share-eth" modalSize="full">
                {({ inModal }) =>
                  timeChart(shareSeries('eth'), { name: 'Never signed', formatter: v => `${v}%` }, inModal, 'share')
                }
              </PopoutCard>
              <PopoutCard title="Of addresses" anchorId="share-addresses" modalSize="full">
                {({ inModal }) =>
                  timeChart(shareSeries('count'), { name: 'Never signed', formatter: v => `${v}%` }, inModal, 'share')
                }
              </PopoutCard>
            </div>
          </InspectSection>

          <InspectSection title="By address type">
            <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
              <PopoutCard title="ETH held" anchorId="type-eth" modalSize="full">
                {({ inModal }) => timeChart(typeSeries('eth'), { name: 'ETH' }, inModal, 'zero')}
              </PopoutCard>
              <PopoutCard title="Addresses" anchorId="type-addresses" modalSize="full">
                {({ inModal }) =>
                  timeChart(typeSeries('count'), { name: 'Addresses', minInterval: 1 }, inModal, 'zero')
                }
              </PopoutCard>
            </div>
          </InspectSection>

          <InspectSection
            title="In and out of bunker mode"
            note={
              [
                flowsThrough !== null && flowsThrough < last.day
                  ? `An address counts once it has held its new state for 7 days, so moves run to ${formatDayLabel(flowsThrough)}.`
                  : '',
                byDollars
                  ? `Moves are recorded by ETH balance, not dollar value, so these count all holders of ${CUTOFF_ETH} ETH or more.`
                  : '',
              ]
                .filter(Boolean)
                .join(' ') || undefined
            }
          >
            <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
              <PopoutCard title={`Addresses per day${flowsSuffix}`} anchorId="moves-addresses" modalSize="full">
                {({ inModal }) =>
                  timeChart(flowSeries('count'), { name: 'Addresses', minInterval: 1 }, inModal, 'bars')
                }
              </PopoutCard>
              <PopoutCard title={`ETH per day${flowsSuffix}`} anchorId="moves-eth" modalSize="full">
                {({ inModal }) => timeChart(flowSeries('eth'), { name: 'ETH' }, inModal, 'bars')}
              </PopoutCard>
            </div>
            {reacted.after.length > 0 && (
              <Card title={`ETH into new never-signed holders a day${flowsSuffix}`}>
                <Table
                  variant="nested"
                  data={reactionRows}
                  getRowKey={row => row.key}
                  columns={[
                    { header: 'Period', accessor: row => row.label, cellClassName: 'text-foreground font-medium' },
                    {
                      header: 'From',
                      accessor: row => formatDayLabel(row.from),
                      cellClassName: 'tabular-nums whitespace-nowrap',
                    },
                    { header: 'Days', accessor: row => row.days, cellClassName: 'tabular-nums' },
                    {
                      header: 'ETH a day',
                      accessor: row => `${formatCompact(row.ethPerDay)} ETH`,
                      cellClassName: 'tabular-nums whitespace-nowrap text-foreground',
                    },
                    ...(reacted.before
                      ? [
                          {
                            header: 'Times the rate before',
                            accessor: (row: (typeof reactionRows)[number]) =>
                              row.ratio === null ? '' : times(row.ratio),
                            cellClassName: 'tabular-nums whitespace-nowrap text-foreground',
                          },
                        ]
                      : []),
                  ]}
                />
              </Card>
            )}
          </InspectSection>

          <InspectSection title="Signed holders that haven't signed in a year or more">
            <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
              <PopoutCard title="ETH held" anchorId="idle-eth" modalSize="full">
                {({ inModal }) => timeChart(idleSeries('eth'), { name: 'ETH' }, inModal, 'zero')}
              </PopoutCard>
              <PopoutCard title="Addresses" anchorId="idle-addresses" modalSize="full">
                {({ inModal }) =>
                  timeChart(idleSeries('count'), { name: 'Addresses', minInterval: 1 }, inModal, 'zero')
                }
              </PopoutCard>
            </div>
          </InspectSection>

          <InspectSection
            title="Signed again after a year or more"
            note={
              byDollars
                ? `The list goes by ETH held, not dollar value, so it lists all holders of ${CUTOFF_ETH} ETH or more.`
                : undefined
            }
          >
            <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
              <PopoutCard title="Addresses per day" anchorId="signed-again-addresses" modalSize="full">
                {({ inModal }) =>
                  timeChart(wakeSeries('count'), { name: 'Addresses', minInterval: 1 }, inModal, 'bars')
                }
              </PopoutCard>
              <PopoutCard title="ETH they held, per day" anchorId="signed-again-eth" modalSize="full">
                {({ inModal }) => timeChart(wakeSeries('eth'), { name: 'ETH' }, inModal, 'bars')}
              </PopoutCard>
            </div>
            <SignedAgainTable
              rangeFilter={rangeFilter}
              minEth={'ethTier' in option ? option.ethTier : CUTOFF_ETH}
              total={signedAgainTotal}
              prices={prices}
            />
          </InspectSection>

          <InspectSection title="Never-signed share by balance">
            <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
              <PopoutCard title="By ETH held" anchorId="bands-eth" modalSize="full">
                {({ inModal }) => bandChart('ethTier', ETH_TIER_LABEL, inModal)}
              </PopoutCard>
              <PopoutCard title="By US dollar value" anchorId="bands-usd" modalSize="full">
                {({ inModal }) => bandChart('usdTier', USD_TIER_LABEL, inModal)}
              </PopoutCard>
            </div>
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
