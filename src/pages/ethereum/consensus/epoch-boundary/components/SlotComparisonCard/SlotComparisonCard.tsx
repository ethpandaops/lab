import { type JSX, type ReactNode, useMemo } from 'react';
import clsx from 'clsx';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { MultiLineChart } from '@/components/Charts/MultiLine';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { useThemeColors } from '@/hooks/useThemeColors';
import { ShareValue } from '@/pages/ethereum/consensus/epoch-boundary/components/ShareValue';
import { CONTROL_CLASS } from '@/pages/ethereum/consensus/epoch-boundary/constants';
import {
  MIN_SAMPLE,
  failures,
  formatRate,
  formatRatio,
  shareAxisFormatter,
  sumByPosition,
  sumGroup,
  without,
  type OperatorOutcomes,
  type OutcomeCounts,
  type OutcomeRow,
  type OutcomeView,
} from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

type Count = (c: OutcomeCounts) => number;

const orphaned: Count = c => c.orphaned;

/** One line of the comparison: an outcome, or one operator's share of it */
interface ComparisonRow {
  label: ReactNode;
  count: Count;
  slot0: OutcomeCounts;
  before: OutcomeCounts | undefined;
  rest: OutcomeCounts;
  /** Empty payloads don't exist before Gloas */
  needsGloas?: boolean;
  headline?: boolean;
  /** Part of the row above */
  nested?: boolean;
  /** Its slots 2–31 are still loading */
  pending?: boolean;
}

interface SlotComparisonCardProps {
  /** The outcomes the card counts */
  rows: OutcomeRow[];
  /** The days those outcomes cover */
  scope: string;
  /** The outcomes before the fork, when the card shows the side since it */
  beforeRows: OutcomeRow[] | undefined;
  gloas: boolean;
  /** The operator with the most orphaned slot-0 blocks, with its own counts over the same days */
  topOperator:
    | { name: string; now: OperatorOutcomes; before: OutcomeCounts | undefined; restLoading: boolean }
    | undefined;
  /** The outcomes the charts can draw, and the one they do */
  views: OutcomeView[];
  view: OutcomeView;
  onViewChange: (view: OutcomeView['value']) => void;
  /** The same outcome's share day by day */
  daily: ReactNode;
}

/** Slot 0 against slots 2–31, outcome by outcome, beside one outcome's share at each slot of the epoch and day by day */
export function SlotComparisonCard({
  rows,
  scope,
  beforeRows,
  gloas,
  topOperator,
  views,
  view,
  onViewChange,
  daily,
}: SlotComparisonCardProps): JSX.Element {
  const themeColors = useThemeColors();
  const slot0 = useMemo(() => sumGroup(rows, '0'), [rows]);
  const rest = useMemo(() => sumGroup(rows, '2-31'), [rows]);
  const before = useMemo(() => beforeRows && sumGroup(beforeRows, '0'), [beforeRows]);
  const positions = useMemo(() => sumByPosition(rows), [rows]);
  const positionsBefore = useMemo(() => beforeRows && sumByPosition(beforeRows), [beforeRows]);

  const lines: ComparisonRow[] = [
    { label: 'Orphaned or empty', count: failures, slot0, before, rest, headline: true },
    { label: 'Orphaned', count: orphaned, slot0, before, rest },
    ...(topOperator
      ? [
          {
            label: `${topOperator.name} (operator)`,
            count: orphaned,
            slot0: topOperator.now.slot0,
            before: topOperator.before,
            rest: topOperator.now.rest,
            nested: true,
            pending: topOperator.restLoading,
          },
          {
            label: 'Everyone else',
            count: orphaned,
            slot0: without(slot0, topOperator.now.slot0),
            before: before && topOperator.before && without(before, topOperator.before),
            rest: without(rest, topOperator.now.rest),
            nested: true,
            pending: topOperator.restLoading,
          },
        ]
      : []),
    { label: 'Empty', count: c => c.empty, slot0, before, rest, needsGloas: true },
    { label: 'Missed', count: c => c.missed, slot0, before, rest },
    { label: 'Full', count: c => c.full, slot0, before, rest },
  ];

  const share = (count: number, slots: number): number | null => (slots > 0 ? (count / slots) * 100 : null);
  const topOrphans = topOperator?.now.slot0.orphaned ?? 0;
  const orphanedSeries = [
    ...(topOperator
      ? [
          {
            name: `Orphaned, ${topOperator.name}`,
            color: themeColors.danger,
            data: positions.map((c, i) => (i === 0 ? share(topOrphans, c.slots) : null)),
          },
        ]
      : []),
    {
      name: topOperator ? 'Orphaned, everyone else' : 'Orphaned',
      color: themeColors.accent,
      data: positions.map((c, i) => share(c.orphaned - (i === 0 ? topOrphans : 0), c.slots)),
    },
  ];
  const emptySeries = gloas
    ? [{ name: 'Empty', color: themeColors.warning, data: positions.map(c => share(c.empty, c.slots)) }]
    : [];
  const viewSeries = {
    orphaned: orphanedSeries,
    empty: emptySeries,
    failed: [...orphanedSeries, ...emptySeries],
    missed: [{ name: 'Missed', color: themeColors.muted, data: positions.map(c => share(c.missed, c.slots)) }],
  }[view.value].map(s => ({ ...s, seriesType: 'bar' as const, stack: 'outcome' }));
  // No payload could be empty before Gloas
  const beforeSeries =
    positionsBefore && view.value !== 'empty'
      ? [
          {
            name: 'Before Gloas',
            color: themeColors.foreground,
            data: positionsBefore.map(c => share(view.count(c), c.slots)),
            step: 'middle' as const,
            lineWidth: 1,
            showSymbol: false,
            showEndLabel: false,
          },
        ]
      : [];
  const series = [...viewSeries, ...beforeSeries];

  return (
    <Card
      title="Slot 0 against slots 2–31"
      subtitle={gloas ? `${scope}. An empty block landed without its payload.` : scope}
    >
      <div className="grid gap-6 *:min-w-0 lg:grid-cols-2 lg:gap-8">
        <table className="w-full self-start text-left text-xs sm:text-sm">
          <thead>
            <tr className="align-bottom text-xs text-muted *:pb-2 *:font-semibold *:whitespace-nowrap">
              <th scope="col">Outcome</th>
              <th scope="col">Slot 0</th>
              {before && <th scope="col">Before</th>}
              <th scope="col">Slots 2–31</th>
              <th scope="col" className="text-right">
                Ratio
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map(line => {
              const missing = line.needsGloas && !gloas;
              const count0 = line.count(line.slot0);
              const countRest = line.count(line.rest);
              const enough = !line.pending && line.slot0.slots >= MIN_SAMPLE && line.rest.slots >= MIN_SAMPLE;
              return (
                <tr
                  key={String(line.label)}
                  className={clsx(
                    'align-top *:pr-2 *:pb-2.5 *:last:pr-0',
                    !line.nested && 'border-t border-border *:pt-2.5'
                  )}
                >
                  <th
                    scope="row"
                    className={clsx(
                      line.nested ? 'pl-3 font-normal text-muted' : 'text-foreground',
                      !line.nested && (line.headline ? 'font-semibold' : 'font-normal')
                    )}
                  >
                    {line.label}
                  </th>
                  <td>
                    {missing ? (
                      <span className="text-muted">n/a</span>
                    ) : (
                      <ShareValue num={count0} den={line.slot0.slots} headline={line.headline} />
                    )}
                  </td>
                  {before && (
                    <td className="text-muted tabular-nums">
                      {line.needsGloas || !line.before
                        ? 'n/a'
                        : line.before.slots < MIN_SAMPLE
                          ? 'too few'
                          : formatRate(line.count(line.before), line.before.slots)}
                    </td>
                  )}
                  <td className="tabular-nums">
                    {line.pending ? (
                      <LoadingContainer className="h-4 w-10" />
                    ) : missing ? (
                      <span className="text-muted">n/a</span>
                    ) : (
                      (formatRate(countRest, line.rest.slots) ?? 'n/a')
                    )}
                  </td>
                  <td className="text-right font-semibold text-foreground tabular-nums">
                    {missing || !enough
                      ? '–'
                      : (formatRatio(count0 / line.slot0.slots, countRest / line.rest.slots) ?? '–')}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="flex flex-col gap-4">
          <SegmentedControl
            options={views}
            value={view.value}
            onChange={onViewChange}
            ariaLabel="Outcome"
            className={clsx('self-start', CONTROL_CLASS)}
          />
          <section>
            <h4 className="mb-2 text-sm/6 font-semibold text-foreground">By slot of the epoch</h4>
            <div className="h-65 lg:h-52">
              <MultiLineChart
                series={series}
                xAxis={{
                  type: 'category',
                  labels: positions.map((_, i) => String(i)),
                  tooltipLabels: positions.map((_, i) => `Slot ${i}`),
                }}
                yAxis={{ name: 'Proposals (%)', min: 0, formatter: shareAxisFormatter(series) }}
                height="100%"
                showLegend
                legendPosition="top"
              />
            </div>
          </section>
          <section>
            <h4 className="mb-2 text-sm/6 font-semibold text-foreground">By UTC day</h4>
            <div className="h-55 lg:h-48">{daily}</div>
          </section>
        </div>
      </div>
    </Card>
  );
}
