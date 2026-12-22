import { type JSX, type ReactNode, useMemo, useState } from 'react';
import clsx from 'clsx';
import { Card } from '@/components/Layout/Card';
import { MultiLineChart } from '@/components/Charts/MultiLine';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { useThemeColors } from '@/hooks/useThemeColors';
import { ShareValue } from '@/pages/ethereum/consensus/epoch-boundary/components/ShareValue';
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
} from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

type Count = (c: OutcomeCounts) => number;

const orphaned: Count = c => c.orphaned;
const missed: Count = c => c.missed;

/** What the chart shows at each slot of the epoch */
type PositionView = 'failed' | 'missed';

/** One line of the comparison: an outcome, or one operator's share of it */
interface ComparisonRow {
  label: ReactNode;
  count: Count;
  slot0: OutcomeCounts;
  before: OutcomeCounts | undefined;
  rest: OutcomeCounts;
  /** Empty payloads don't exist before Gloas, so the row has no share before the fork */
  sinceGloas?: boolean;
  headline?: boolean;
  /** Part of the row above */
  nested?: boolean;
}

interface SlotComparisonCardProps {
  /** The outcomes the card counts */
  rows: OutcomeRow[];
  /** The outcomes before the fork, when the card shows the side since it */
  beforeRows: OutcomeRow[] | undefined;
  gloas: boolean;
  /** The operator with the most orphaned slot-0 blocks, with its own counts over the same days */
  topOperator: { name: string; now: OperatorOutcomes; before: OutcomeCounts | undefined } | undefined;
}

/** How many times as often slot 0 fails, as the card's title says it; undefined when the counts don't support a ratio */
function headlineRatio(slot0: OutcomeCounts, rest: OutcomeCounts): string | undefined {
  if (slot0.slots < MIN_SAMPLE || rest.slots < MIN_SAMPLE || !failures(slot0) || !failures(rest)) return undefined;
  return formatRatio(failures(slot0) / slot0.slots, failures(rest) / rest.slots)?.replace('>', 'over ');
}

/** Slot 0 against slots 2–31, outcome by outcome, beside the share of proposals that failed or were missed at each slot of the epoch */
export function SlotComparisonCard({ rows, beforeRows, gloas, topOperator }: SlotComparisonCardProps): JSX.Element {
  const [view, setView] = useState<PositionView>('failed');
  const themeColors = useThemeColors();
  const slot0 = useMemo(() => sumGroup(rows, '0'), [rows]);
  const rest = useMemo(() => sumGroup(rows, '2-31'), [rows]);
  const before = useMemo(() => beforeRows && sumGroup(beforeRows, '0'), [beforeRows]);
  const positions = useMemo(() => sumByPosition(rows), [rows]);
  const positionsBefore = useMemo(() => beforeRows && sumByPosition(beforeRows), [beforeRows]);

  const lines: ComparisonRow[] = [
    ...(gloas ? [{ label: 'Orphaned or empty', count: failures, slot0, before, rest, headline: true }] : []),
    { label: 'Orphaned', count: orphaned, slot0, before, rest, headline: !gloas },
    ...(topOperator
      ? [
          {
            label: `${topOperator.name} (operator)`,
            count: orphaned,
            slot0: topOperator.now.slot0,
            before: topOperator.before,
            rest: topOperator.now.rest,
            nested: true,
          },
          {
            label: 'Everyone else',
            count: orphaned,
            slot0: without(slot0, topOperator.now.slot0),
            before: before && topOperator.before && without(before, topOperator.before),
            rest: without(rest, topOperator.now.rest),
            nested: true,
          },
        ]
      : []),
    ...(gloas ? [{ label: 'Empty', count: (c: OutcomeCounts) => c.empty, slot0, before, rest, sinceGloas: true }] : []),
    { label: 'Missed', count: missed, slot0, before, rest },
    { label: 'Full', count: c => c.full, slot0, before, rest },
  ];

  const share = (count: number, slots: number): number | null => (slots > 0 ? (count / slots) * 100 : null);
  const topOrphans = topOperator?.now.slot0.orphaned ?? 0;
  const failedSeries = [
    {
      name: topOperator ? 'Orphaned, everyone else' : 'Orphaned',
      color: themeColors.accent,
      data: positions.map((c, i) => share(c.orphaned - (i === 0 ? topOrphans : 0), c.slots)),
    },
    ...(topOperator
      ? [
          {
            name: `Orphaned, ${topOperator.name} at slot 0`,
            color: themeColors.danger,
            data: positions.map((c, i) => (i === 0 ? share(topOrphans, c.slots) : null)),
          },
        ]
      : []),
    ...(gloas
      ? [{ name: 'Empty', color: themeColors.warning, data: positions.map(c => share(c.empty, c.slots)) }]
      : []),
  ];
  const missedSeries = [
    { name: 'Missed', color: themeColors.muted, data: positions.map(c => share(c.missed, c.slots)) },
  ];
  const series = (view === 'missed' ? missedSeries : failedSeries).map(s => ({
    ...s,
    seriesType: 'bar' as const,
    stack: 'outcome',
  }));
  const beforeSeries = positionsBefore
    ? [
        {
          name: 'Before Gloas',
          color: themeColors.foreground,
          data: positionsBefore.map(c => share((view === 'missed' ? missed : failures)(c), c.slots)),
          step: 'middle' as const,
          lineWidth: 1,
          showSymbol: false,
          showEndLabel: false,
        },
      ]
    : [];

  const headline = headlineRatio(slot0, rest);

  return (
    <Card
      title={
        <span className="text-lg/7 tracking-tight">
          {headline
            ? `Slot 0 is ${gloas ? 'orphaned or empty' : 'orphaned'} ${headline} as often as slots 2–31`
            : 'Slot 0 against slots 2–31'}
        </span>
      }
      subtitle={gloas && 'Empty: the block landed without its payload'}
    >
      <div className="grid gap-6 *:min-w-0 lg:grid-cols-2 lg:gap-8">
        <table className="w-full self-start text-left text-xs sm:text-sm">
          <thead>
            <tr className="align-bottom text-xs text-muted *:pr-2 *:pb-2 *:font-semibold *:last:pr-0 sm:*:whitespace-nowrap">
              <th scope="col">Outcome</th>
              <th scope="col">Slot 0</th>
              <th scope="col">Slots 2–31</th>
              <th scope="col" className="text-right">
                Ratio
              </th>
              {before && (
                <th scope="col" className="text-right">
                  Slot 0 before
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {lines.map(line => {
              const count0 = line.count(line.slot0);
              const countRest = line.count(line.rest);
              const enough = line.slot0.slots >= MIN_SAMPLE && line.rest.slots >= MIN_SAMPLE;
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
                    <ShareValue num={count0} den={line.slot0.slots} headline={line.headline} />
                  </td>
                  <td className="tabular-nums">{formatRate(countRest, line.rest.slots) ?? 'n/a'}</td>
                  <td className="text-right font-semibold text-foreground tabular-nums">
                    {(enough && formatRatio(count0 / line.slot0.slots, countRest / line.rest.slots)) || '–'}
                  </td>
                  {before && (
                    <td className="text-right text-muted tabular-nums">
                      {line.sinceGloas || !line.before
                        ? 'n/a'
                        : line.before.slots < MIN_SAMPLE
                          ? 'too few'
                          : formatRate(line.count(line.before), line.before.slots)}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>

        <div>
          <SegmentedControl
            options={[
              { value: 'failed', label: gloas ? 'Orphaned or empty' : 'Orphaned' },
              { value: 'missed', label: 'Missed' },
            ]}
            value={view}
            onChange={setView}
            ariaLabel="Outcome at each slot of the epoch"
            className="mb-4"
          />
          <MultiLineChart
            series={[...series, ...beforeSeries]}
            xAxis={{ type: 'category', labels: positions.map((_, i) => String(i)), name: 'Slot in epoch' }}
            yAxis={{ name: 'Proposals (%)', min: 0, formatter: shareAxisFormatter([...series, ...beforeSeries]) }}
            height={320}
            showLegend
            legendPosition="top"
          />
        </div>
      </div>
    </Card>
  );
}
