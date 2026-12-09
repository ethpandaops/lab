import { type JSX } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { createForkMarkLines, MultiLineChart } from '@/components/Charts/MultiLine';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useForks } from '@/hooks/useForks';
import { useGlamsterdam } from '@/hooks/useGlamsterdam';
import { useThemeColors } from '@/hooks/useThemeColors';
import { formatDayLabel } from '@/pages/ethereum/validators/utils/overview';
import { getDataVizColors } from '@/utils';
import { GLAMSTERDAM_WINDOW_OPTIONS, glamsterdamSpan, spanDays, type GlamsterdamWindow } from '@/utils/glamsterdam';

import { BuilderLedgerTable } from './components/BuilderLedgerTable';
import { BuildersSkeleton } from './components/BuildersSkeleton';
import { BUILDERS_TABLES } from './constants';
import { useBuilderDays } from './hooks/useBuilderDays';
import { builderLedger, dailyShares, effectiveBuilders, weiToEth } from './utils/builders';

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
  const { CHART_CATEGORICAL_COLORS: palette } = getDataVizColors();
  const { allForks } = useForks();
  const { network, activation, status } = useGlamsterdam(BUILDERS_TABLES);

  const span = activation && status === 'ready' ? glamsterdamSpan(window, activation) : null;
  const { performance, registry, isLoading, error } = useBuilderDays(span);

  const dayList = span ? spanDays(span) : [];
  const labels = dayList.map(formatDayLabel);
  const shares = dailyShares(performance, dayList);
  const ledger = builderLedger(performance);
  const effective = effectiveBuilders(performance, dayList);
  const byDay = (field: (d: string) => number | null): (number | null)[] => dayList.map(field);
  const sumDay = <T extends { day_start_date?: string }>(rows: T[], day: string, f: (r: T) => number): number =>
    rows.filter(r => r.day_start_date === day).reduce((a, r) => a + f(r), 0);
  const registryByDay = new Map(registry.map(r => [r.day_start_date ?? '', r]));
  const markLines =
    network && window === 'all'
      ? createForkMarkLines({ forks: allForks, labels, genesisTime: network.genesis_time, includeForks: ['gloas'] })
      : [];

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

      {status === 'unscheduled' && (
        <Alert
          variant="info"
          title={`Glamsterdam isn't scheduled on ${network?.display_name}`}
          description="Builders bid for payloads from the Glamsterdam fork on."
        />
      )}
      {status === 'pending' && (
        <Alert
          variant="info"
          title="No builder data yet"
          description={`Lab has no settled builder bids for ${network?.display_name} yet.`}
        />
      )}
      {error && <Alert variant="error" title="Could not load builders" description={error.message} />}
      {!error && (status === 'loading' || (status === 'ready' && isLoading)) && <BuildersSkeleton />}

      {!error && status === 'ready' && !isLoading && (
        <div className="flex flex-col gap-4">
          <PopoutCard
            title="Blocks by builder"
            subtitle="Share of each day's blocks with a winning bid"
            anchorId="blocks-by-builder"
            modalSize="full"
          >
            {({ inModal }) => (
              <MultiLineChart
                series={shares.map((layer, i) => ({
                  name: layer.name,
                  data: layer.values,
                  color: layer.builderIndex === null ? themeColors.muted : palette[i % palette.length],
                  seriesType: 'bar',
                  stack: 'share',
                }))}
                xAxis={{ type: 'category', labels }}
                yAxis={{ name: 'Share of blocks', min: 0, max: 100, formatter: v => `${v}%` }}
                height={inModal ? 600 : 340}
                showLegend
                legendPosition="top"
                enableDataZoom
                markLines={markLines}
                syncGroup={inModal ? undefined : 'builders'}
              />
            )}
          </PopoutCard>

          <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
            <PopoutCard
              title="Bids paid per day"
              subtitle="Bid value the chain paid to proposers, and bids it left unpaid"
              anchorId="bids-paid"
              modalSize="full"
            >
              {({ inModal }) => (
                <MultiLineChart
                  series={[
                    {
                      name: 'Paid',
                      data: byDay(d => Number(sumDay(performance, d, r => weiToEth(r.paid_value)).toFixed(3))),
                      color: palette[1],
                      seriesType: 'bar',
                      stack: 'value',
                    },
                    {
                      name: 'Unpaid',
                      data: byDay(d => Number(sumDay(performance, d, r => weiToEth(r.unpaid_value)).toFixed(3))),
                      color: themeColors.danger,
                      seriesType: 'bar',
                      stack: 'value',
                    },
                    {
                      name: 'Withheld payloads',
                      data: byDay(d => sumDay(performance, d, r => r.withheld_count ?? 0)),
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
                  markLines={markLines}
                  syncGroup={inModal ? undefined : 'builders'}
                />
              )}
            </PopoutCard>

            <PopoutCard
              title="Builder registry"
              subtitle="Builders at each day's last epoch, those that won a block, and the effective number by block share (1 ÷ HHI)"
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
                      name: 'Effective builders',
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
                  markLines={markLines}
                  syncGroup={inModal ? undefined : 'builders'}
                />
              )}
            </PopoutCard>
          </div>

          <BuilderLedgerTable rows={ledger} />
        </div>
      )}
    </Container>
  );
}
