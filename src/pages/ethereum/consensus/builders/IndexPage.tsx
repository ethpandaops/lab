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
import { formatDayLabel } from '@/utils/time';
import { getDataVizColors } from '@/utils';
import { glamsterdamSpan, spanDays, spanLabel, type GlamsterdamWindow } from '@/utils/glamsterdam';
import { GLAMSTERDAM_WINDOW_OPTIONS } from '@/utils/glamsterdam-search';

import { BuilderLedgerTable } from './components/BuilderLedgerTable';
import { BuildersSkeleton } from './components/BuildersSkeleton';
import { BUILDERS_TABLES } from './constants';
import { useBuilderDays } from './hooks/useBuilderDays';
import { builderLedger, dailyShares, effectiveBuilders, operatorsOf, weiToEth } from './utils/builders';

const GWEI_PER_ETH = 1e9;

/**
 * Builders since Glamsterdam's enshrined proposer-builder separation: who builds each day's payloads, whether the
 * chain paid their bids, the builder registry, and each builder's ledger over the range.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate();
  const search = useSearch({ from: '/ethereum/consensus/builders' });
  const window: GlamsterdamWindow = search.t ?? '30d';

  const themeColors = useThemeColors();
  const { CHART_CATEGORICAL_COLORS: palette, DATA_COLORS } = getDataVizColors();
  const { network, activation, status, nowMs } = useGlamsterdam(BUILDERS_TABLES);

  const span = activation && status === 'ready' ? glamsterdamSpan(window, activation, nowMs) : null;
  const { performance, registry, builders, isLoading, error } = useBuilderDays(span);
  const operatorOf = operatorsOf(builders, network?.genesis_time ?? 0);
  const byOperator = builders.length > 0;

  const dayList = span ? spanDays(span) : [];
  const labels = dayList.map(formatDayLabel);
  const shares = dailyShares(performance, dayList, operatorOf);
  const ledger = builderLedger(performance, operatorOf);
  const effective = effectiveBuilders(performance, dayList, operatorOf);
  const byDay = (field: (d: string) => number | null): (number | null)[] => dayList.map(field);
  const sumDay = (day: string, f: (r: (typeof performance)[number]) => number, digits = 3): number | null => {
    const rows = performance.filter(r => r.day_start_date === day);
    return rows.length ? Number(rows.reduce((a, r) => a + f(r), 0).toFixed(digits)) : null;
  };
  const registryByDay = new Map(registry.map(r => [r.day_start_date ?? '', r]));
  const layerColor = (key: string | null, lowestIndex: number | null): string =>
    key === null
      ? themeColors.muted
      : lowestIndex === null
        ? DATA_COLORS.slate
        : (palette[lowestIndex % palette.length] as string);

  return (
    <Container>
      <Header
        title="Builders"
        description="Who builds each payload since enshrined proposer-builder separation, and whether the chain paid their bids"
      />

      <SegmentedControl
        options={GLAMSTERDAM_WINDOW_OPTIONS}
        value={window}
        onChange={value =>
          navigate({ to: '/ethereum/consensus/builders', search: { t: value }, replace: true, resetScroll: false })
        }
        ariaLabel="Time range"
        className="mb-6"
      />

      <GlamsterdamNotice
        status={status}
        networkName={network?.display_name ?? ''}
        activation={activation}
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
            subtitle="Share of each day's blocks with a winning bid"
            anchorId="blocks-by-builder"
            modalSize="full"
          >
            {({ inModal }) => (
              <MultiLineChart
                series={shares.map(layer => ({
                  name: layer.name,
                  data: layer.values,
                  color: layerColor(layer.key, layer.lowestIndex),
                  seriesType: 'bar',
                  stack: 'share',
                }))}
                xAxis={{ type: 'category', labels }}
                yAxis={{ name: 'Share of blocks', min: 0, max: 100, formatter: v => `${v}%` }}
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
              title="Bids paid per day"
              subtitle="Bid value the chain paid to proposers, bids it left unpaid because the block's same-slot attestations fell short of the builder-payment quorum, and payments promised inside the payload, which the chain doesn't enforce. Withheld payloads are winning bids whose builder never revealed the payload"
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
                      name: 'Promised in payload',
                      data: byDay(d => sumDay(d, r => weiToEth(r.execution_payment))),
                      color: palette[4],
                      seriesType: 'bar',
                      stack: 'value',
                    },
                    {
                      name: 'Withheld payloads',
                      data: byDay(d => sumDay(d, r => r.withheld_count ?? 0, 0)),
                      color: themeColors.warning,
                      yAxisIndex: 1,
                      showSymbol: false,
                    },
                  ]}
                  xAxis={{ type: 'category', labels }}
                  yAxis={{ name: 'ETH', min: 0 }}
                  secondaryYAxis={{ name: 'Payloads', min: 0, minInterval: 1 }}
                  height={inModal ? 600 : 300}
                  showLegend
                  legendPosition="top"
                  enableDataZoom
                  syncGroup={inModal ? undefined : 'builders'}
                />
              )}
            </PopoutCard>

            <PopoutCard
              title="Builder registry"
              subtitle={
                byOperator
                  ? "Builders in the registry at each day's last epoch and those that won a block, each builder index counted once, and the effective number of external operators by block share (1 ÷ HHI), where builders sharing an execution address are one operator"
                  : "Builders at each day's last epoch, those that won a block, and the effective number by block share (1 ÷ HHI)"
              }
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
                    {
                      name: 'Active stake',
                      data: byDay(d => {
                        const balance = registryByDay.get(d)?.active_balance;
                        return balance === undefined ? null : Math.round(balance / GWEI_PER_ETH);
                      }),
                      color: themeColors.foreground,
                      yAxisIndex: 1,
                      showSymbol: false,
                    },
                  ]}
                  xAxis={{ type: 'category', labels }}
                  yAxis={{ name: 'Builders', min: 0, minInterval: 1 }}
                  secondaryYAxis={{ name: 'ETH', min: 0 }}
                  height={inModal ? 600 : 300}
                  showLegend
                  legendPosition="top"
                  enableDataZoom
                  syncGroup={inModal ? undefined : 'builders'}
                />
              )}
            </PopoutCard>
          </div>

          <BuilderLedgerTable rows={ledger} byOperator={byOperator} />
        </div>
      )}
    </Container>
  );
}
