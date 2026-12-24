import type { JSX } from 'react';
import clsx from 'clsx';

import { Card } from '@/components/Layout/Card';
import { Table } from '@/components/Lists/Table';
import { useThemeColors } from '@/hooks/useThemeColors';
import { THRESHOLDS, thresholdTitle } from '@/pages/ethereum/pqai/orbit/constants';
import { CHARTED_ENTITIES } from '@/pages/ethereum/pqai/orbit/utils/chart';
import { HolderName } from '@/pages/ethereum/pqai/orbit/components/HolderName';
import { SimulatorLink } from '@/pages/ethereum/pqai/orbit/components/SimulatorLink';
import type { Crossing, RankedEntity } from '@/pages/ethereum/pqai/orbit/utils/core';
import { formatEth, percent } from '@/pages/ethereum/pqai/orbit/utils/format';
import { getDataVizColors } from '@/utils';

import type { BarProps, CoreBarProps } from './CoreBar.types';

interface Segment {
  key: string;
  label: string;
  entity?: string;
  share: number;
  color: string;
}

/** Names the threshold table's Who cell shows before "+N more" */
const WHO_NAMES = 6;

/**
 * A bar's segments: the holders in `charted` in that order, the other named holders as "N more holders", and
 * unattributed validators
 */
function segmentsOf(
  entities: RankedEntity[],
  coreEth: number,
  charted: string[],
  colors: Map<string, string>,
  fallback: { rest: string; pooled: string },
  name: (id: string) => string
): Segment[] {
  const share = (eth: number): number => (coreEth > 0 ? eth / coreEth : 0);
  const byId = new Map(entities.map(e => [e.entity, e]));
  const rest = entities.filter(e => e.rank !== null && !charted.includes(e.entity));
  const pooledEth = entities.filter(e => e.rank === null).reduce((sum, e) => sum + e.coreEth, 0);
  return [
    ...charted.map(id => ({
      key: id,
      entity: id,
      label: name(id),
      share: share(byId.get(id)?.coreEth ?? 0),
      color: colors.get(id) ?? fallback.rest,
    })),
    {
      key: 'rest',
      label: `${rest.length.toLocaleString('en-US')} more holders`,
      share: share(rest.reduce((sum, e) => sum + e.coreEth, 0)),
      color: fallback.rest,
    },
    { key: 'pooled', label: 'Unattributed', share: share(pooledEth), color: fallback.pooled },
  ].filter(s => s.share > 0);
}

function Bar({ segments, projected }: BarProps): JSX.Element {
  return (
    <div
      className={clsx('h-10 rounded-sm', projected && 'outline-2 outline-offset-2 outline-foreground outline-dashed')}
    >
      <div className="flex size-full overflow-hidden rounded-sm">
        {segments.map(s => (
          <div
            key={s.key}
            className="border-r border-surface"
            style={{ width: `${s.share * 100}%`, backgroundColor: s.color }}
            title={s.label}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * The core as one bar of its holders, largest first, with ⅓, ½ and ⅔ marked across it, and for each mark what passing
 * it lets a holder do, how many holders and how much stake it takes in the core and with every validator voting, and
 * who passes it. A baseline bar above, such as today's core, shows what changed, with the same holders named.
 */
export function CoreBar({
  entities,
  colors,
  crossings,
  coreEth,
  networkEth,
  currentRules,
  baseline,
  label,
  projected = false,
  simulate,
  names,
}: CoreBarProps): JSX.Element {
  const themeColors = useThemeColors();
  const { DATA_COLORS } = getDataVizColors();
  const fallback = { rest: DATA_COLORS.slate, pooled: themeColors.muted };
  const { name } = names;
  const charted = entities
    .filter(e => e.rank !== null)
    .slice(0, CHARTED_ENTITIES)
    .map(e => e.entity);
  const segments = segmentsOf(entities, coreEth, charted, colors, fallback, name);
  const rows = [
    ...(baseline
      ? [
          {
            key: 'baseline',
            label: baseline.label,
            segments: segmentsOf(baseline.entities, baseline.coreEth, charted, colors, fallback, name),
            projected: baseline.projected ?? false,
          },
        ]
      : []),
    { key: 'main', label, segments, projected },
  ];
  const today = projected ? ', today' : '';

  return (
    <Card footer={simulate && <SimulatorLink segments={segments} view={simulate} />}>
      <div className="flex flex-col gap-6">
        <div className="flex gap-3">
          {baseline && (
            <div className="flex shrink-0 flex-col gap-2 pt-7">
              {rows.map(r => (
                <span key={r.key} className="flex h-10 items-center text-sm text-muted">
                  {r.label}
                </span>
              ))}
            </div>
          )}
          <div className="relative min-w-0 flex-1 pt-7">
            {THRESHOLDS.map(t => (
              <div
                key={t.id}
                className="absolute inset-y-0 z-10 border-l border-dashed border-foreground"
                style={{ left: `${t.share * 100}%` }}
              >
                <span className="absolute top-0 left-1.5 text-xs/5 font-semibold whitespace-nowrap text-foreground">
                  {t.label}
                </span>
              </div>
            ))}
            <div className="flex flex-col gap-2">
              {rows.map(r => (
                <Bar key={r.key} segments={r.segments} projected={r.projected} />
              ))}
            </div>
          </div>
        </div>

        <ul className="flex flex-wrap gap-x-5 gap-y-2">
          {baseline && <li className="text-sm text-muted">{label}:</li>}
          {segments.map(s => (
            <li key={s.key} className="flex items-center gap-2 text-sm">
              <span className="size-3 shrink-0 rounded-xs" style={{ backgroundColor: s.color }} />
              {s.entity ? (
                <HolderName id={s.entity} names={names} className="text-foreground" />
              ) : (
                <span className="text-foreground">{s.label}</span>
              )}
              <span className="text-muted tabular-nums">{percent(s.share)}</span>
            </li>
          ))}
        </ul>

        <Table
          variant="nested"
          data={crossings}
          getRowKey={row => row.threshold.id}
          columns={[
            {
              header: 'Enough to',
              accessor: (row: Crossing) => thresholdTitle(row.threshold),
              cellClassName: 'font-semibold text-foreground whitespace-nowrap',
            },
            {
              header: 'Holders under PQ-Orbit',
              accessor: (row: Crossing) => (row.entities ? row.entities.length.toLocaleString('en-US') : 'None'),
              cellClassName: 'tabular-nums font-medium text-foreground',
            },
            {
              header: `Holders under current rules${today}`,
              accessor: (row: Crossing) => {
                if (!currentRules) return <span className="text-muted">-</span>;
                const n = currentRules[THRESHOLDS.indexOf(row.threshold)];
                return n === null || n === undefined ? 'None' : n.toLocaleString('en-US');
              },
              cellClassName: 'tabular-nums',
            },
            {
              header: 'Stake it takes under PQ-Orbit',
              accessor: (row: Crossing) => formatEth(row.threshold.share * coreEth),
              cellClassName: 'tabular-nums text-foreground',
            },
            {
              header: `Stake under current rules${today}`,
              accessor: (row: Crossing) => formatEth(row.threshold.share * networkEth),
              cellClassName: 'tabular-nums',
            },
            {
              header: 'Who',
              accessor: (row: Crossing) =>
                row.entities ? (
                  <ul className="flex min-w-40 flex-wrap items-center gap-x-3 gap-y-1">
                    {row.entities.slice(0, WHO_NAMES).map(e => (
                      <li key={e.entity} className="flex items-center gap-1.5">
                        <span
                          className="size-2.5 shrink-0 rounded-xs"
                          style={{ backgroundColor: colors.get(e.entity) ?? fallback.rest }}
                        />
                        <HolderName id={e.entity} names={names} className="text-foreground" />
                      </li>
                    ))}
                    {row.entities.length > WHO_NAMES && (
                      <li className="text-muted">+{(row.entities.length - WHO_NAMES).toLocaleString('en-US')} more</li>
                    )}
                  </ul>
                ) : (
                  'No named holders'
                ),
            },
          ]}
        />
      </div>
    </Card>
  );
}
