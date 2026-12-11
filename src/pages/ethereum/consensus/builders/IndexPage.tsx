import { type JSX } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import { GlamsterdamNotice } from '@/components/Ethereum/GlamsterdamNotice';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useGlamsterdam } from '@/hooks/useGlamsterdam';
import { useThemeColors } from '@/hooks/useThemeColors';
import { getDataVizColors } from '@/utils';
import { bucketLabel, rowBucket, spanBuckets, spanLabel, type GlamsterdamWindow } from '@/utils/glamsterdam';
import { GLAMSTERDAM_GRAIN_OPTIONS, GLAMSTERDAM_WINDOW_OPTIONS } from '@/utils/glamsterdam-search';

import { BuilderLedgerTable } from './components/BuilderLedgerTable';
import { BuildersSkeleton } from './components/BuildersSkeleton';
import { BUILDERS_TABLES } from './constants';
import { useBuilderDays } from './hooks/useBuilderDays';
import { builderLedger, dailyShares, effectiveBuilders, operatorSlots, operatorsOf, weiToEth } from './utils/builders';

const GWEI_PER_ETH = 1e9;

/**
 * Builders since Glamsterdam's enshrined proposer-builder separation: who builds each day's payloads, or each hour's
 * around a fork, whether the chain paid their bids, builders' deposits and balance, the builder registry, and each
 * builder's ledger over the range.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate({ from: '/ethereum/consensus/builders' });
  const search = useSearch({ from: '/ethereum/consensus/builders' });
  const window: GlamsterdamWindow = search.t ?? '30d';

  const themeColors = useThemeColors();
  const { CHART_CATEGORICAL_COLORS: palette, DATA_COLORS } = getDataVizColors();
  const { network, activation, grain, hourly, status, span } = useGlamsterdam(BUILDERS_TABLES, window, search.g);

  const { performance, registry, builders, isLoading, error } = useBuilderDays(span);
  const operatorOf = operatorsOf(builders, network?.genesis_time ?? 0);
  const byOperator = builders.length > 0;

  const dayList = span ? spanBuckets(span) : [];
  const labels = dayList.map(bucketLabel);
  const period = grain === 'hour' ? 'hour' : 'day';
  const shares = dailyShares(performance, dayList, operatorOf);
  const ledger = builderLedger(performance, operatorOf);
  const effective = effectiveBuilders(performance, dayList, operatorOf);
  const byDay = (field: (d: string) => number | null): (number | null)[] => dayList.map(field);
  const sumDay = (day: string, f: (r: (typeof performance)[number]) => number): number | null => {
    const rows = performance.filter(r => rowBucket(r) === day);
    return rows.length ? Number(rows.reduce((a, r) => a + f(r), 0).toFixed(3)) : null;
  };
  const registryByDay = new Map(registry.map(r => [rowBucket(r), r]));
  const slots = operatorSlots(builders);
  const layerColor = (key: string | null, rank: number | null): string => {
    if (key === null) return themeColors.muted;
    if (rank === null) return DATA_COLORS.slate;
    const slot = slots.get(key) ?? slots.size + rank;
    return palette[slot % palette.length] as string;
  };
  const gweiToEth = (gwei: number | undefined): number | null =>
    gwei === undefined ? null : Number((gwei / GWEI_PER_ETH).toFixed(3));

  return (
    <Container>
      <Header
        title="Builders"
        description="Who builds each payload since enshrined proposer-builder separation, and whether the chain paid their bids"
      />

      {(status === 'ready' || (hourly && status !== 'loading')) && (
        <div className="mb-6 flex flex-wrap gap-3">
          <SegmentedControl
            options={GLAMSTERDAM_WINDOW_OPTIONS}
            value={window}
            onChange={value =>
              navigate({
                to: '/ethereum/consensus/builders',
                search: prev => ({ ...prev, t: value }),
                replace: true,
                resetScroll: false,
              })
            }
            ariaLabel="Time range"
          />
          {hourly && (
            <SegmentedControl
              options={GLAMSTERDAM_GRAIN_OPTIONS}
              value={grain}
              onChange={value =>
                navigate({
                  to: '/ethereum/consensus/builders',
                  search: prev => ({ ...prev, g: value }),
                  replace: true,
                  resetScroll: false,
                })
              }
              ariaLabel="Rows per day or hour"
            />
          )}
        </div>
      )}

      <GlamsterdamNotice
        status={status}
        networkName={network?.display_name ?? ''}
        activation={activation}
        grain={grain}
        unscheduled="Builders bid for payloads from the Glamsterdam fork on."
        pending={{
          title: 'No builder data yet',
          description: `Lab has no settled builder bids for ${network?.display_name} yet.`,
        }}
      />
      {error && <Alert variant="error" title="Could not load builders" description={error.message} />}
      {!error && (status === 'loading' || (status === 'ready' && isLoading)) && <BuildersSkeleton />}
      {!error && span && !isLoading && performance.length === 0 && (
        <Alert
          variant="info"
          title="No builder records in this range"
          description={`Lab has no builder bids for ${spanLabel(span)} yet.`}
        />
      )}

      {!error && span && !isLoading && performance.length > 0 && (
        <div className="flex flex-col gap-4">
          <PopoutCard
            title={byOperator ? 'Blocks by operator' : 'Blocks by builder'}
            subtitle={`Share of each ${period}'s beacon blocks by who built the payload; missed slots aren't counted`}
            anchorId="blocks-by-builder"
            modalSize="full"
          >
            {({ inModal }) => (
              <MultiLineChart
                series={shares.map(layer => ({
                  name: layer.name,
                  data: layer.values,
                  color: layerColor(layer.key, layer.rank),
                  seriesType: 'bar',
                  stack: 'share',
                }))}
                xAxis={{ type: 'category', labels }}
                yAxis={{ name: '% of blocks', min: 0, max: 100, formatter: v => `${v}%` }}
                height={inModal ? 600 : 340}
                showLegend
                legendPosition="top"
                enableDataZoom
                syncGroup={inModal ? undefined : 'builders'}
              />
            )}
          </PopoutCard>

          <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
            <PopoutCard
              title={`Bids paid per ${period}`}
              subtitle={`ETH the chain paid proposers for winning bids each ${period}, bids it left unpaid, and payments builders promised outside the protocol`}
              modalDescription="An unpaid bid is one whose payload didn't land and whose slot's attesters stayed below the builder-payment quorum (EIP-7732). A trusted payment is one a builder promised to pay the proposer itself, outside the protocol; the chain doesn't enforce it."
              anchorId="bids-paid"
              modalSize="full"
            >
              {({ inModal }) => (
                <MultiLineChart
                  series={[
                    {
                      name: 'Paid',
                      data: byDay(d => sumDay(d, r => weiToEth(r.paid_value))),
                      color: palette[1],
                      seriesType: 'bar',
                      stack: 'value',
                    },
                    {
                      name: 'Unpaid',
                      data: byDay(d => sumDay(d, r => weiToEth(r.unpaid_value))),
                      color: themeColors.danger,
                      seriesType: 'bar',
                      stack: 'value',
                    },
                    {
                      name: 'Trusted payment (not enforced)',
                      data: byDay(d => sumDay(d, r => weiToEth(r.execution_payment))),
                      color: palette[4],
                      seriesType: 'bar',
                      stack: 'value',
                    },
                  ]}
                  xAxis={{ type: 'category', labels }}
                  yAxis={{ name: 'ETH', min: 0, valueDecimals: 1 }}
                  height={inModal ? 600 : 300}
                  showLegend
                  legendPosition="top"
                  enableDataZoom
                  syncGroup={inModal ? undefined : 'builders'}
                />
              )}
            </PopoutCard>

            <PopoutCard
              title="Builder deposits and balance"
              subtitle={`ETH builders deposited and paid in bids each ${period}, and the balance they pay bids from`}
              modalDescription={
                grain === 'hour'
                  ? "Deposits are the ETH builders added to the registry each hour, bids paid the ETH the chain moved from builders to proposers, and the balance what active builders held at each hour's end."
                  : "Deposits are the ETH builders added to the registry each day, bids paid the ETH the chain moved from builders to proposers, and the balance what active builders held at each day's last epoch."
              }
              anchorId="deposits"
              modalSize="full"
            >
              {({ inModal }) => (
                <MultiLineChart
                  series={[
                    {
                      name: 'Deposits',
                      data: byDay(d => gweiToEth(registryByDay.get(d)?.deposit_amount)),
                      color: palette[0],
                      seriesType: 'bar',
                    },
                    {
                      name: 'Bids paid',
                      data: byDay(d => sumDay(d, r => weiToEth(r.paid_value))),
                      color: palette[1],
                      seriesType: 'bar',
                    },
                    {
                      name: `Balance at ${period} end`,
                      data: byDay(d => gweiToEth(registryByDay.get(d)?.active_balance)),
                      color: themeColors.foreground,
                      showSymbol: false,
                    },
                  ]}
                  xAxis={{ type: 'category', labels }}
                  yAxis={{ name: 'ETH', min: 0, valueDecimals: 1 }}
                  height={inModal ? 600 : 300}
                  showLegend
                  legendPosition="top"
                  enableDataZoom
                  syncGroup={inModal ? undefined : 'builders'}
                />
              )}
            </PopoutCard>
          </div>

          <PopoutCard
            title="Builder registry"
            subtitle={`Builders in the registry, those that won a block, and the effective number of operators each ${period}`}
            modalDescription={`Active builders are those in the registry at ${grain === 'hour' ? "each hour's end" : "each day's last epoch"}${
              byOperator
                ? ", and each builder index that won a block counts once. Effective operators is 1 ÷ HHI of the external operators' block shares, where builders sharing an execution address are one operator."
                : ". Effective builders is 1 ÷ HHI of the builders' block shares."
            }`}
            anchorId="registry"
            modalSize="full"
          >
            {({ inModal }) => (
              <MultiLineChart
                series={[
                  {
                    name: 'Active builders',
                    data: byDay(d => registryByDay.get(d)?.active_builder_count ?? null),
                    color: palette[0],
                    showSymbol: false,
                  },
                  {
                    name: 'Won a block',
                    data: byDay(d => registryByDay.get(d)?.winning_builder_count ?? null),
                    color: palette[1],
                    showSymbol: false,
                  },
                  {
                    name: byOperator ? 'Effective operators' : 'Effective builders',
                    data: effective,
                    color: palette[2],
                    lineStyle: 'dashed',
                    showSymbol: false,
                  },
                ]}
                xAxis={{ type: 'category', labels }}
                yAxis={{ name: 'Builders', min: 0, minInterval: 1 }}
                height={inModal ? 600 : 300}
                showLegend
                legendPosition="top"
                enableDataZoom
                syncGroup={inModal ? undefined : 'builders'}
              />
            )}
          </PopoutCard>

          <BuilderLedgerTable rows={ledger} byOperator={byOperator} rangeLabel={spanLabel(span)} />
        </div>
      )}
    </Container>
  );
}
