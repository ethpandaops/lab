import { type JSX, useMemo, useState } from 'react';
import clsx from 'clsx';
import { Card } from '@/components/Layout/Card';
import { MultiLineChart } from '@/components/Charts/MultiLine';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { useThemeColors } from '@/hooks/useThemeColors';
import { getDataVizColors } from '@/utils';
import { ShareValue } from '@/pages/ethereum/consensus/epoch-boundary/components/ShareValue';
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
} from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

type Count = (c: OutcomeCounts) => number;

const orphaned: Count = c => c.orphaned;
const empty: Count = c => c.empty;
const missed: Count = c => c.missed;

/** What the chart shows at each slot of the epoch */
type PositionView = 'failed' | 'missed';

/** One outcome of the comparison */
interface ComparisonRow {
  label: string;
  count: Count;
  slot0: OutcomeCounts;
  before: OutcomeCounts | undefined;
  rest: OutcomeCounts;
  /** No block could be empty before Gloas */
  sinceGloas?: boolean;
  headline?: boolean;
}

interface SlotComparisonCardProps {
  /** The outcomes the card counts */
  rows: OutcomeRow[];
  /** The days those outcomes cover */
  scope: string;
  /** The outcomes before the fork, when the card shows the side since it */
  beforeRows: OutcomeRow[] | undefined;
  gloas: boolean;
}

/** Slot 0 against slots 2–31, outcome by outcome, beside the share of proposals that failed or were missed at each slot of the epoch */
export function SlotComparisonCard({ rows, scope, beforeRows, gloas }: SlotComparisonCardProps): JSX.Element {
  const [view, setView] = useState<PositionView>('failed');
  const themeColors = useThemeColors();
  const { DATA_COLORS } = getDataVizColors();
  const slot0 = useMemo(() => sumGroup(rows, '0'), [rows]);
  const rest = useMemo(() => sumGroup(rows, '2-31'), [rows]);
  const before = useMemo(() => beforeRows && sumGroup(beforeRows, '0'), [beforeRows]);
  const positions = useMemo(() => sumByPosition(rows), [rows]);
  const positionsBefore = useMemo(() => beforeRows && sumByPosition(beforeRows), [beforeRows]);

  const lines: ComparisonRow[] = [
    ...(gloas ? [{ label: 'Orphaned or empty', count: failures, slot0, before, rest, headline: true }] : []),
    { label: 'Orphaned', count: orphaned, slot0, before, rest, headline: !gloas },
    ...(gloas ? [{ label: 'Empty', count: empty, slot0, before, rest, sinceGloas: true }] : []),
    { label: 'Missed', count: missed, slot0, before, rest },
    { label: 'Full', count: c => c.full, slot0, before, rest },
  ];

  const share = (count: number, slots: number): number | null => (slots > 0 ? (count / slots) * 100 : null);
  const outcomes: { name: string; color: string; count: Count }[] =
    view === 'missed'
      ? [{ name: 'Missed', color: themeColors.danger, count: missed }]
      : [
          { name: 'Orphaned', color: themeColors.warning, count: orphaned },
          ...(gloas ? [{ name: 'Empty', color: DATA_COLORS.blue, count: empty }] : []),
        ];
  const shown = view === 'missed' ? missed : gloas ? failures : orphaned;
  const tallestLater = Math.max(0, ...positions.slice(1).map(c => share(shown(c), c.slots) ?? 0));
  const series = outcomes.map(({ name, color, count }) => {
    const own = share(count(slot0), slot0.slots) ?? 0;
    // Slot 0's part is named beside the bar when the bars after it are too short to run into the name
    const label = own / 2 > tallestLater && {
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
      data: positions.flatMap((c, i) => {
        const value = share(count(c), c.slots);
        return value === null ? [] : [{ value: [i, value] as [number, number], ...(i === 0 && label && { label }) }];
      }),
    };
  });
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
          initiallyVisible: false,
        },
      ]
    : [];

  return (
    <Card
      title="Slot 0 against slots 2–31"
      subtitle={gloas ? `${scope}. An empty block landed without its payload.` : scope}
    >
      <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-2 lg:gap-8">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead>
            <tr className="align-bottom text-xs text-muted *:pr-2 *:pb-2 *:text-right *:font-medium *:whitespace-nowrap *:first:text-left *:last:pr-0 sm:*:pr-4">
              <th scope="col">Outcome</th>
              <th scope="col">Slot 0</th>
              {before && <th scope="col">Before</th>}
              <th scope="col">Slots 2–31</th>
              <th scope="col">Ratio</th>
            </tr>
          </thead>
          <tbody>
            {lines.map(line => {
              const count0 = line.count(line.slot0);
              const countRest = line.count(line.rest);
              const enough = line.slot0.slots >= MIN_SAMPLE && line.rest.slots >= MIN_SAMPLE;
              return (
                <tr
                  key={line.label}
                  className="border-t border-border align-top *:py-2.5 *:pr-2 *:text-right *:first:text-left *:last:pr-0 sm:*:pr-4"
                >
                  <th scope="row" className={clsx('text-foreground', line.headline ? 'font-semibold' : 'font-normal')}>
                    {line.label}
                  </th>
                  <td>
                    <ShareValue num={count0} den={line.slot0.slots} headline={line.headline} />
                  </td>
                  {before && (
                    <td className="text-muted tabular-nums">
                      {line.sinceGloas || !line.before
                        ? 'n/a'
                        : line.before.slots < MIN_SAMPLE
                          ? 'too few'
                          : formatRate(line.count(line.before), line.before.slots)}
                    </td>
                  )}
                  <td className="text-muted tabular-nums">{formatRate(countRest, line.rest.slots) ?? 'n/a'}</td>
                  <td className="text-foreground tabular-nums">
                    {enough ? (formatRatio(count0 / line.slot0.slots, countRest / line.rest.slots) ?? '–') : '–'}
                  </td>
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
            xAxis={{
              type: 'category',
              labels: positions.map((_, i) => `Slot ${i}`),
              formatter: slot => (slot === 'Slot 0' ? slot : String(slot).replace('Slot ', '')),
            }}
            yAxis={{ name: 'Share of proposals', min: 0, formatter: formatShareTick }}
            height={320}
            showLegend
            legendPosition="top"
          />
        </div>
      </div>
    </Card>
  );
}
