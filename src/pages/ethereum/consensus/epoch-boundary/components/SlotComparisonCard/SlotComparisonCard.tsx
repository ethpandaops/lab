import { type JSX, useMemo, useState } from 'react';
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
  type OutcomeCounts,
  type OutcomeRow,
} from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

type Count = (c: OutcomeCounts) => number;

const orphaned: Count = c => c.orphaned;
const missed: Count = c => c.missed;

/** What the chart shows at each slot of the epoch */
type PositionView = 'failed' | 'missed';

/** One line of the comparison */
interface ComparisonRow {
  label: string;
  count: Count;
  /** Empty payloads don't exist before Gloas */
  needsGloas?: boolean;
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
  const slot0 = useMemo(() => sumGroup(rows, '0'), [rows]);
  const rest = useMemo(() => sumGroup(rows, '2-31'), [rows]);
  const before = useMemo(() => beforeRows && sumGroup(beforeRows, '0'), [beforeRows]);
  const positions = useMemo(() => sumByPosition(rows), [rows]);
  const positionsBefore = useMemo(() => beforeRows && sumByPosition(beforeRows), [beforeRows]);

  const lines: ComparisonRow[] = [
    { label: 'Orphaned or empty', count: failures, headline: true },
    { label: 'Orphaned', count: orphaned },
    { label: 'Empty', count: c => c.empty, needsGloas: true },
    { label: 'Missed', count: missed },
    { label: 'Full', count: c => c.full },
  ];

  const share = (count: number, slots: number): number | null => (slots > 0 ? (count / slots) * 100 : null);
  const failedSeries = [
    { name: 'Orphaned', color: themeColors.primary, data: positions.map(c => share(c.orphaned, c.slots)) },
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

  return (
    <Card
      title="Slot 0 against slots 2–31"
      subtitle={gloas ? `${scope}. An empty block landed without its payload.` : scope}
    >
      <div className="grid gap-6 *:min-w-0 lg:grid-cols-2 lg:gap-8">
        <table className="w-full text-left text-xs sm:text-sm">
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
              const count0 = line.count(slot0);
              const countRest = line.count(rest);
              const enough = slot0.slots >= MIN_SAMPLE && rest.slots >= MIN_SAMPLE;
              return (
                <tr key={line.label} className="border-t border-border align-top *:py-2.5 *:pr-2 *:last:pr-0">
                  <th scope="row" className={clsx('text-foreground', line.headline ? 'font-semibold' : 'font-normal')}>
                    {line.label}
                  </th>
                  <td>
                    {missing ? (
                      <span className="text-muted">n/a</span>
                    ) : (
                      <ShareValue num={count0} den={slot0.slots} headline={line.headline} />
                    )}
                  </td>
                  {before && (
                    <td className="text-muted tabular-nums">
                      {line.needsGloas || !before
                        ? 'n/a'
                        : before.slots < MIN_SAMPLE
                          ? 'too few'
                          : formatRate(line.count(before), before.slots)}
                    </td>
                  )}
                  <td className="tabular-nums">
                    {missing ? <span className="text-muted">n/a</span> : (formatRate(countRest, rest.slots) ?? 'n/a')}
                  </td>
                  <td className="text-right font-semibold text-foreground tabular-nums">
                    {missing || !enough ? '–' : (formatRatio(count0 / slot0.slots, countRest / rest.slots) ?? '–')}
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
