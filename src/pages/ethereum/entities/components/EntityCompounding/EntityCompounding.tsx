import { useMemo, type JSX, type ReactNode } from 'react';
import clsx from 'clsx';

import { MultiLineChart, type SeriesData } from '@/components/Charts/MultiLine';
import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useNetwork } from '@/hooks/useNetwork';
import { useThemeColors } from '@/hooks/useThemeColors';
import type { EntityStakeDay } from '@/pages/ethereum/entities/hooks';
import { groupName } from '@/pages/ethereum/entities/utils/groups';
import { EntityProgressTable } from '@/pages/ethereum/post-quantum/readiness/components/EntityProgressTable';
import {
  entityProgress,
  entityRows,
  movedByEntity,
  type EntityProgress,
  type EntityStatus,
} from '@/pages/ethereum/post-quantum/readiness/utils/remaining';
import { rangeStartEpoch } from '@/pages/ethereum/validators/consolidations/utils/consolidations';
import { useConsolidationsByEntity } from '@/pages/ethereum/validators/hooks/useConsolidationsByEntity';
import { useCredentialHistory } from '@/pages/ethereum/validators/hooks/useCredentialHistory';
import { useEntityCredentials } from '@/pages/ethereum/validators/hooks/useEntityCredentials';
import {
  CREDENTIAL_LABELS,
  CREDENTIAL_TYPES,
  formatCompact,
  formatDayLabel,
  type CredentialType,
} from '@/pages/ethereum/validators/utils/overview';
import { epochToTimestamp, getDataVizColors } from '@/utils';
import { toUtcDate } from '@/utils/time';

const STATUS: Record<EntityStatus, { label: string; className: string }> = {
  stalled: { label: 'Stalled', className: 'text-warning' },
  moving: { label: 'Moving', className: 'text-primary' },
  'cut-over': { label: 'Cut over', className: 'text-success' },
  started: { label: 'Started on 0x02', className: 'text-success' },
};

export interface EntityCompoundingProps {
  /** Entity name, or a group value such as "*lido" */
  entity: string;
  /** The entity's stake on every day, oldest first */
  days: EntityStakeDay[];
  /** Days the window spans; null for everything since Electra */
  windowDays: number | null;
  /** The window as column headers name it, e.g. "30d" or "since Electra" */
  range: string;
  /** The range control */
  control: ReactNode;
}

const formatMonth = (seconds: number): string =>
  new Date(seconds * 1000).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });

/** The status in one sentence: what moved over the window, what is left and when it would be done */
function summary(progress: EntityProgress, span: string, offAtElectraEth: number): string {
  const left = `${formatCompact(progress.remainingEth)} ETH left`;
  switch (progress.status) {
    case 'cut-over':
      return `Its stake is on 0x02; it held ${formatCompact(offAtElectraEth)} ETH off 0x02 at Electra.`;
    case 'started':
      return 'Its stake is on 0x02, with none to move at Electra.';
    case 'moving':
      return `${formatCompact(progress.movedEth)} ETH moved onto 0x02 ${span}; ${left}, all on 0x02 by ${formatMonth(progress.doneBy ?? 0)} at this pace.`;
    case 'stalled':
      return progress.movedEth < 1
        ? `Nothing moved onto 0x02 ${span}; ${left}.`
        : `${formatCompact(progress.movedEth)} ETH moved onto 0x02 ${span}; ${left}, over ten years at this pace.`;
  }
}

const area = (stack: string): Partial<SeriesData> => ({
  stack,
  showArea: true,
  areaOpacity: 0.85,
  lineWidth: 0,
  showSymbol: false,
});

/**
 * How far one entity has moved onto compounding (0x02) credentials over the window, never before Electra: its share
 * on 0x02, stake its validators moved and when the rest follows at that pace, by the same rules as the readiness page,
 * what it moved and merged each day, its stake and validators by credential type each day, and for a group, each
 * operator's progress.
 */
export function EntityCompounding({ entity, days, windowDays, range, control }: EntityCompoundingProps): JSX.Element {
  const { currentNetwork } = useNetwork();
  const themeColors = useThemeColors();
  const { CHART_CATEGORICAL_COLORS: palette } = getDataVizColors();
  const credentialColors: Record<CredentialType, string | undefined> = {
    '0x00': themeColors.muted,
    '0x01': palette[0],
    '0x02': palette[1],
  };

  const electraEpoch = currentNetwork?.forks?.consensus?.electra?.epoch;
  const fromEpoch =
    currentNetwork && electraEpoch !== undefined
      ? rangeStartEpoch(windowDays, electraEpoch, currentNetwork.genesis_time)
      : undefined;
  const network = useCredentialHistory(fromEpoch);
  const moves = useConsolidationsByEntity(entity);
  const group = groupName(entity);

  const window = useMemo(() => {
    const covered = new Set(network.days.map(d => d.day));
    return days.filter(d => covered.has(d.day));
  }, [days, network.days]);
  const first = window[0];
  const last = window.at(-1);
  const networkFirst = network.days.find(d => d.day === first?.day);
  const networkLast = network.days.find(d => d.day === last?.day);

  const genesisTime = currentNetwork?.genesis_time ?? 0;
  const fromSeconds = networkFirst ? epochToTimestamp(networkFirst.epoch, genesisTime) : 0;
  const toSeconds = networkLast ? epochToTimestamp(networkLast.epoch, genesisTime) : 0;
  const electraDay = electraEpoch !== undefined ? toUtcDate(epochToTimestamp(electraEpoch, genesisTime)) : undefined;
  const atElectra = days.find(d => d.day === electraDay);
  const operators = useEntityCredentials(
    group ? electraDay : undefined,
    group ? last?.day : undefined,
    group ? entity : undefined
  );

  const moved = useMemo(
    () => (first && last ? movedByEntity(moves.days, first.day, last.day) : new Map<string, number>()),
    [moves.days, first, last]
  );
  const movedEth = [...moved.values()].reduce((sum, eth) => sum + eth, 0);
  const start = atElectra?.stakeEth
    ? { stakeEth: atElectra.stakeEth, compoundingEth: atElectra.byType['0x02'].stakeEth }
    : null;
  const progress = first && last ? entityProgress({ ...last, start }, movedEth, fromSeconds, toSeconds) : null;
  const operatorRows = group ? entityRows(operators.entities, moved, new Set(), fromSeconds, toSeconds).rows : [];
  const daily = useMemo(() => {
    const byDay = new Map(window.map(d => [d.day, { consolidatedEth: 0, switchedEth: 0, mergedEth: 0 }]));
    for (const m of moves.days) {
      const day = byDay.get(m.day);
      if (!day) continue;
      day.consolidatedEth += m.consolidatedEth;
      day.switchedEth += m.switchedEth;
      day.mergedEth += m.mergedEth;
    }
    return [...byDay.values()];
  }, [window, moves.days]);

  const error = network.error ?? moves.error ?? operators.error;
  const isLoading = !currentNetwork || network.isLoading || moves.isLoading;
  const labels = window.map(d => formatDayLabel(d.day));
  const span = windowDays === null ? 'since Electra' : `in the last ${windowDays} days`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {control}
        {first && last && (
          <span className="text-sm text-muted">
            {formatDayLabel(first.day)} to {formatDayLabel(last.day)}
          </span>
        )}
      </div>

      {error ? (
        <Alert variant="error" title="Could not load compounding data" description={error.message} />
      ) : isLoading ? (
        <div className="flex flex-col gap-4">
          <LoadingContainer className="h-28 w-full rounded-sm" shimmer={false} />
          <LoadingContainer className="h-96 w-full rounded-sm" shimmer={false} />
        </div>
      ) : !progress || !first || !last ? (
        <Alert variant="info" title="No stake since Electra" description="Compounding credentials start at Electra." />
      ) : (
        <>
          <Card>
            <div className="flex flex-col gap-1">
              <span className={clsx('text-3xl/9 font-semibold tracking-tight', STATUS[progress.status].className)}>
                {STATUS[progress.status].label}
              </span>
              <p className="text-sm/6 text-foreground">
                {summary(progress, span, start ? start.stakeEth - start.compoundingEth : 0)}
              </p>
            </div>
          </Card>

          <PopoutCard title="Moved per day" anchorId="entity-compounding-moves" modalSize="full">
            {({ inModal }) => (
              <MultiLineChart
                series={[
                  {
                    name: 'Consolidated into 0x02',
                    data: daily.map(d => Math.round(d.consolidatedEth)),
                    color: palette[1],
                    seriesType: 'bar',
                    stack: 'onto',
                  },
                  {
                    name: 'Switched to 0x02',
                    data: daily.map(d => Math.round(d.switchedEth)),
                    color: palette[2],
                    seriesType: 'bar',
                    stack: 'onto',
                  },
                  {
                    name: 'Merged within 0x02',
                    data: daily.map(d => Math.round(d.mergedEth)),
                    color: themeColors.muted,
                    seriesType: 'bar',
                    stack: 'merged',
                  },
                ]}
                xAxis={{ type: 'category', labels }}
                yAxis={{ name: 'ETH', min: 0 }}
                height={inModal ? 600 : 280}
                showLegend
                legendPosition="top"
                enableDataZoom
                syncGroup={inModal ? undefined : 'entity-compounding'}
              />
            )}
          </PopoutCard>

          <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
            <PopoutCard title="Stake by credential type" anchorId="entity-compounding-stake" modalSize="full">
              {({ inModal }) => (
                <MultiLineChart
                  series={[
                    ...CREDENTIAL_TYPES.map(ct => ({
                      name: CREDENTIAL_LABELS[ct],
                      data: window.map(d => Math.round(d.byType[ct].stakeEth)),
                      color: credentialColors[ct],
                      ...area('stake'),
                    })),
                    {
                      name: 'Share on 0x02',
                      data: window.map(d =>
                        d.stakeEth ? Number(((d.byType['0x02'].stakeEth / d.stakeEth) * 100).toFixed(2)) : null
                      ),
                      color: themeColors.foreground,
                      yAxisIndex: 1,
                      showSymbol: false,
                    },
                  ]}
                  xAxis={{ type: 'category', labels }}
                  yAxis={{ name: 'ETH', min: 0 }}
                  secondaryYAxis={{ name: 'On 0x02', min: 0, max: 100, formatter: v => `${v}%` }}
                  height={inModal ? 600 : 320}
                  showLegend
                  legendPosition="top"
                  enableDataZoom
                  syncGroup={inModal ? undefined : 'entity-compounding'}
                />
              )}
            </PopoutCard>

            <PopoutCard title="Validators by credential type" anchorId="entity-compounding-validators" modalSize="full">
              {({ inModal }) => (
                <MultiLineChart
                  series={CREDENTIAL_TYPES.map(ct => ({
                    name: CREDENTIAL_LABELS[ct],
                    data: window.map(d => d.byType[ct].count),
                    color: credentialColors[ct],
                    ...area('validators'),
                  }))}
                  xAxis={{ type: 'category', labels }}
                  yAxis={{ name: 'Validators', min: 0 }}
                  height={inModal ? 600 : 320}
                  showLegend
                  legendPosition="top"
                  enableDataZoom
                  syncGroup={inModal ? undefined : 'entity-compounding'}
                />
              )}
            </PopoutCard>
          </div>

          {group && operatorRows.length > 0 && (
            <EntityProgressTable
              rows={operatorRows}
              range={range}
              pace={windowDays === null ? 'pace since Electra' : `${range} pace`}
              operatorsOf={group}
            />
          )}
        </>
      )}
    </div>
  );
}
