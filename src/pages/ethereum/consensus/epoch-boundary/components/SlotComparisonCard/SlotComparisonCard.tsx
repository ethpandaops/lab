import { type JSX, type ReactNode, useMemo } from 'react';
import clsx from 'clsx';
import { Card } from '@/components/Layout/Card';
import { MultiLineChart } from '@/components/Charts/MultiLine';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { useThemeColors } from '@/hooks/useThemeColors';
import { getDataVizColors } from '@/utils';
import { ShareValue } from '@/pages/ethereum/consensus/epoch-boundary/components/ShareValue';
import { CONTROL_CLASS } from '@/pages/ethereum/consensus/epoch-boundary/constants';
import {
  MIN_SAMPLE,
  failures,
  formatRate,
  formatRatio,
  formatShareTick,
  sumByPosition,
  sumGroup,
  type OutcomeCounts,
  type OutcomeRow,
  type OutcomeView,
} from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

/** One line of the comparison */
interface ComparisonRow {
  label: string;
  count: (c: OutcomeCounts) => number;
  /** Empty payloads don't exist before Gloas, so the row has no share before the fork */
  sinceGloas?: boolean;
  headline?: boolean;
}

interface SlotComparisonCardProps {
  /** The outcomes the card counts */
  rows: OutcomeRow[];
  /** The outcomes before the fork, when the card shows the side since it */
  beforeRows: OutcomeRow[] | undefined;
  gloas: boolean;
  /** The outcomes the charts can draw, and the one they do */
  views: OutcomeView[];
  view: OutcomeView;
  onViewChange: (view: OutcomeView['value']) => void;
  /** The same outcome's share day by day */
  daily: ReactNode;
}

/** How many times as often slot 0 fails, as the card's title says it; undefined when too few failed to say so */
function headlineRatio(slot0: OutcomeCounts, rest: OutcomeCounts): string | undefined {
  if (failures(slot0) < MIN_SAMPLE || !failures(rest)) return undefined;
  return formatRatio(failures(slot0) / slot0.slots, failures(rest) / rest.slots)?.replace('>', 'over ');
}

/** Slot 0 against slots 2–31, outcome by outcome, with one outcome's share at each slot of the epoch and day by day */
export function SlotComparisonCard({
  rows,
  beforeRows,
  gloas,
  views,
  view,
  onViewChange,
  daily,
}: SlotComparisonCardProps): JSX.Element {
  const themeColors = useThemeColors();
  const { DATA_COLORS } = getDataVizColors();
  const slot0 = useMemo(() => sumGroup(rows, '0'), [rows]);
  const rest = useMemo(() => sumGroup(rows, '2-31'), [rows]);
  const before = useMemo(() => beforeRows && sumGroup(beforeRows, '0'), [beforeRows]);
  const positions = useMemo(() => sumByPosition(rows), [rows]);
  const positionsBefore = useMemo(() => beforeRows && sumByPosition(beforeRows), [beforeRows]);
  const headline = headlineRatio(slot0, rest);
  const enough = slot0.slots >= MIN_SAMPLE && rest.slots >= MIN_SAMPLE;

  const lines: ComparisonRow[] = [
    ...(gloas ? [{ label: 'Orphaned or empty', count: failures, headline: true }] : []),
    { label: 'Orphaned', count: c => c.orphaned, headline: !gloas },
    ...(gloas ? [{ label: 'Empty', count: (c: OutcomeCounts) => c.empty, sinceGloas: true }] : []),
    { label: 'Missed', count: c => c.missed },
    { label: 'Full', count: c => c.full },
  ];

  const shares = (at: OutcomeCounts[], count: (c: OutcomeCounts) => number): (number | null)[] =>
    at.map(c => (c.slots > 0 ? (count(c) / c.slots) * 100 : null));
  const orphaned = { name: 'Orphaned', color: themeColors.warning, count: (c: OutcomeCounts) => c.orphaned };
  const empty = { name: 'Empty', color: DATA_COLORS.blue, count: (c: OutcomeCounts) => c.empty };
  const missed = { name: 'Missed', color: themeColors.danger, count: (c: OutcomeCounts) => c.missed };
  const outcomes = {
    orphaned: [orphaned],
    empty: gloas ? [empty] : [],
    failed: gloas ? [orphaned, empty] : [orphaned],
    missed: [missed],
  }[view.value];
  const tallestLater = Math.max(0, ...shares(positions.slice(1), view.count).map(v => v ?? 0));
  const outcomeSeries = outcomes.map(({ name, color, count }) => {
    const data = shares(positions, count);
    // Slot 0's part is named beside the bar when the bars after it are too short to run into the name
    const label = (data[0] ?? 0) / 2 > tallestLater && {
      show: true,
      position: 'right',
      formatter: `${name} ${formatRate(count(slot0), slot0.slots)}`,
      color: themeColors.foreground,
      fontSize: 12,
    };
    return {
      name,
      color,
      seriesType: 'bar' as const,
      stack: 'outcome',
      data: data.flatMap((value, i) =>
        value === null ? [] : [{ value: [i, value] as [number, number], ...(i === 0 && label && { label }) }]
      ),
    };
  });
  // No payload could be empty before Gloas
  const beforeSeries =
    positionsBefore && view.value !== 'empty'
      ? [
          {
            name: 'Before Gloas',
            color: themeColors.foreground,
            data: shares(positionsBefore, view.count),
            step: 'middle' as const,
            lineWidth: 1,
            showSymbol: false,
            showEndLabel: false,
          },
        ]
      : [];
  const series = [...outcomeSeries, ...beforeSeries];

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
            <tr className="align-bottom text-xs text-muted *:pb-2 *:pl-2 *:text-right *:font-medium *:first:pl-0 *:first:text-left sm:*:whitespace-nowrap">
              <th scope="col">Outcome</th>
              <th scope="col">Slot 0</th>
              <th scope="col">Slots 2–31</th>
              <th scope="col">Ratio</th>
              {before && <th scope="col">Slot 0 before</th>}
            </tr>
          </thead>
          <tbody>
            {lines.map(line => (
              <tr
                key={line.label}
                className="border-t border-border text-right align-top tabular-nums *:py-2.5 *:pl-2 *:first:pl-0 *:first:text-left"
              >
                <th scope="row" className={clsx('text-foreground', line.headline ? 'font-semibold' : 'font-normal')}>
                  {line.label}
                </th>
                <td>
                  <ShareValue num={line.count(slot0)} den={slot0.slots} headline={line.headline} />
                </td>
                <td className="text-muted">{formatRate(line.count(rest), rest.slots) ?? 'n/a'}</td>
                <td className="text-foreground">
                  {(enough && formatRatio(line.count(slot0) / slot0.slots, line.count(rest) / rest.slots)) || '–'}
                </td>
                {before && (
                  <td className="text-muted">
                    {line.sinceGloas
                      ? 'n/a'
                      : before.slots < MIN_SAMPLE
                        ? 'too few'
                        : formatRate(line.count(before), before.slots)}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>

        <section className="flex flex-col gap-4">
          <SegmentedControl
            options={views}
            value={view.value}
            onChange={onViewChange}
            ariaLabel="Outcome"
            className={clsx('self-start', CONTROL_CLASS)}
          />
          <h4 className="text-sm/6 font-semibold text-foreground">{view.name}, by slot of the epoch</h4>
          <MultiLineChart
            series={series}
            xAxis={{
              type: 'category',
              labels: positions.map((_, i) => String(i)),
              tooltipLabels: positions.map((_, i) => `Slot ${i}`),
            }}
            yAxis={{ name: 'Share of proposals', min: 0, formatter: formatShareTick }}
            height={240}
            showLegend
            legendPosition="top"
          />
        </section>

        <section className="lg:col-span-2">
          <h4 className="mb-4 text-sm/6 font-semibold text-foreground">{view.name}, day by day</h4>
          {daily}
        </section>
      </div>
    </Card>
  );
}
