import { useMemo, type JSX } from 'react';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import type { MarkLineConfig } from '@/components/Charts/MultiLine/MultiLine.types';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import {
  ORBIT_RANGE_OPTIONS,
  PROJECTION_END,
  THRESHOLDS,
  thresholdTitle,
} from '@/pages/ethereum/post-quantum/orbit/constants';
import { daySeconds, point } from '@/pages/ethereum/post-quantum/orbit/utils/chart';
import { crossings } from '@/pages/ethereum/post-quantum/orbit/utils/core';
import { soloPassing } from '@/pages/ethereum/post-quantum/orbit/utils/pace';
import { daysUntil } from '@/pages/ethereum/post-quantum/orbit/utils/proposals';
import { InspectSection } from '@/pages/ethereum/validators/components';
import { formatDayLabel } from '@/pages/ethereum/validators/utils/overview';
import { getDataVizColors } from '@/utils';

import type { CoreChangeProps } from './CoreChange.types';

/** Days one holder starts passing a share alone that the chart marks, the latest kept */
const MARKED_STEPS = 3;
const DAY_SECONDS = 86_400;
/** Room after a projected crossing, as a share of the chart's span, so its drop and marker clear the plot's edge */
const END_ROOM = 0.03;
const [, HALF] = THRESHOLDS;

/**
 * How many holders it took to pass ⅓, ½ and ⅔ of the core on each day of the range, each line in its own colour and
 * dash, with the days one holder alone starts passing a share marked. When one holder alone would pass ½ by the last
 * fork date the Proposals tab offers, at each holder's pace over the range, a dashed projection runs the ½ line on to
 * that day and marks it.
 */
export function CoreChange({
  days,
  coreSize,
  refreshing,
  names,
  range,
  onRangeChange,
}: CoreChangeProps): JSX.Element | null {
  const themeColors = useThemeColors();
  const { DATA_COLORS } = getDataVizColors();
  const needed = useMemo(() => days.map(d => crossings(d.entities, d.coreEth)), [days]);
  const first = days[0];
  const last = days.at(-1);
  const passing = useMemo(
    () => (first && last ? soloPassing(first, last, coreSize, HALF, daysUntil(last.day, PROJECTION_END)) : null),
    [first, last, coreSize]
  );
  if (!first || !last) return null;

  const looks = [
    { color: themeColors.foreground, lineStyle: 'solid' },
    { color: DATA_COLORS.amber, lineStyle: 'solid' },
    { color: DATA_COLORS.violet, lineStyle: 'dotted' },
  ] as const;
  const lastSeconds = daySeconds(last.day);
  const passingSeconds = passing ? lastSeconds + passing.day * DAY_SECONDS : null;
  const lastHalf = needed.at(-1)?.[1]?.entities?.length ?? null;
  const steps: MarkLineConfig[] = THRESHOLDS.flatMap((t, i) =>
    days.flatMap((d, j) => {
      const now = needed[j]?.[i]?.entities;
      const before = needed[j - 1]?.[i]?.entities;
      if (j === 0 || now?.length !== 1 || before?.length === 1 || !now[0]) return [];
      return [{ day: d.day, label: `${names.name(now[0].entity)} alone: ${thresholdTitle(t)}` }];
    })
  )
    .sort((a, b) => a.day.localeCompare(b.day))
    .slice(-MARKED_STEPS)
    .map(step => ({
      xValue: daySeconds(step.day),
      label: step.label,
      labelPosition: 'end',
      color: themeColors.muted,
    }));
  if (passing && passingSeconds !== null) {
    steps.push({
      xValue: passingSeconds,
      label: `${names.name(passing.entity)} alone: ${thresholdTitle(HALF)}`,
      labelPosition: 'end',
      color: themeColors.muted,
    });
  }

  return (
    <InspectSection
      title="How this changed"
      anchorId="entities-needed"
      meta={`${formatDayLabel(first.day)} to ${formatDayLabel(last.day)}, core of ${coreSize.toLocaleString('en-US')}`}
      note={
        first.minEth <= 32
          ? 'Until early 2026 nearly every validator held 32 ETH, so the core was a random draw among them. Consolidation into larger validators since then decides who holds it.'
          : undefined
      }
      actions={
        <SegmentedControl options={ORBIT_RANGE_OPTIONS} value={range} onChange={onRangeChange} ariaLabel="Time range" />
      }
    >
      {refreshing ? (
        <LoadingContainer className="h-96 w-full rounded-sm" shimmer={false} />
      ) : (
        <PopoutCard title="Holders it takes to pass each share" modalSize="full">
          {({ inModal }) => (
            <MultiLineChart
              series={[
                ...THRESHOLDS.map((t, i) => ({
                  name: thresholdTitle(t),
                  data: days.map((d, j) => point(daySeconds(d.day), needed[j]?.[i]?.entities?.length ?? null)),
                  color: looks[i]?.color,
                  lineStyle: looks[i]?.lineStyle,
                  lineWidth: 2,
                  step: 'end' as const,
                  showSymbol: false,
                })),
                ...(passing
                  ? [
                      {
                        name: 'Projection',
                        data: [
                          point(lastSeconds, lastHalf),
                          ...passing.steps.map(s => point(lastSeconds + s.day * DAY_SECONDS, s.holders)),
                        ],
                        color: DATA_COLORS.amber,
                        lineStyle: 'dashed' as const,
                        lineWidth: 2,
                        step: 'end' as const,
                        showSymbol: false,
                      },
                    ]
                  : []),
              ]}
              xAxis={{
                type: 'time',
                min: daySeconds(first.day),
                max:
                  passingSeconds === null
                    ? lastSeconds
                    : passingSeconds + Math.max(DAY_SECONDS, (passingSeconds - daySeconds(first.day)) * END_ROOM),
              }}
              yAxis={{ name: 'Holders', min: 0, minInterval: 1 }}
              height={inModal ? 600 : 300}
              showLegend
              legendPosition="top"
              markLines={steps}
            />
          )}
        </PopoutCard>
      )}
    </InspectSection>
  );
}
