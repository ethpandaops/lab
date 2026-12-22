import { useMemo, type JSX } from 'react';

import type { IntBlockAccessListParallelism } from '@/api/types.gen';
import { MultiLineChart } from '@/components/Charts/MultiLine';
import { ScatterAndLineChart } from '@/components/Charts/ScatterAndLine';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { ScrollAnchor } from '@/components/Navigation/ScrollAnchor';
import type { CeilingView } from '@/pages/ethereum/execution/block-access-lists/constants';
import type { AccessListTimeline } from '@/pages/ethereum/execution/block-access-lists/types';
import {
  ceilingByFullness,
  formatCeiling,
  formatPercent,
  fullness,
  speedupCeiling,
} from '@/pages/ethereum/execution/block-access-lists/utils/access-lists';
import type { TooltipFormatterParam, TooltipFormatterParams } from '@/types/echarts';
import { getDataVizColors } from '@/utils';

const VIEWS = [
  { value: 'fullness', label: 'By gas used' },
  { value: 'time', label: 'Over time' },
] as const;

/** A sampled block's tooltip: how full it is and its ceiling */
function blockTooltip(params: TooltipFormatterParams): string {
  const { value } = (Array.isArray(params) ? params[0] : params) as TooltipFormatterParam;
  if (!Array.isArray(value)) return '';
  const [full = 0, ceiling = 0] = value;
  return `${formatPercent(full)} full<br/>At most ${formatCeiling(ceiling)} faster`;
}

/** How many times faster blocks could run in parallel at most, by how full they are and over the range */
export function SpeedupCeilingCard({
  sample,
  isLoading,
  error,
  timeline: { axis, series, sparse },
  view,
  onViewChange,
}: {
  sample: IntBlockAccessListParallelism[];
  isLoading: boolean;
  error: Error | null;
  timeline: AccessListTimeline;
  view: CeilingView;
  onViewChange: (view: CeilingView) => void;
}): JSX.Element {
  const { CHART_CATEGORICAL_COLORS: palette } = getDataVizColors();
  const bands = useMemo(() => ceilingByFullness(sample), [sample]);
  const points = useMemo(
    () =>
      sample.flatMap((block): [number, number][] => {
        const full = fullness(block);
        const ceiling = speedupCeiling(block.critical_path_share);
        return full !== null && ceiling !== null ? [[full, ceiling]] : [];
      }),
    [sample]
  );
  const busy = bands[0]?.median;

  return (
    <Card
      title={
        <ScrollAnchor id="speedup-ceiling">
          <span className="text-lg/7 tracking-tight">
            {busy === undefined
              ? 'How much faster blocks could run in parallel'
              : `Blocks at least half full could run at most ${formatCeiling(busy)} faster in parallel`}
          </span>
        </ScrollAnchor>
      }
      subtitle="Median block, on unlimited cores. Its largest transaction still runs start to finish, which sets the limit"
    >
      <div className="grid gap-6 *:min-w-0 lg:grid-cols-3 lg:gap-8">
        <div className="self-start">
          {error ? (
            <Alert variant="error" title="Could not load the sampled blocks" description={error.message} />
          ) : isLoading ? (
            <LoadingContainer className="h-44" />
          ) : (
            <>
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="align-bottom text-xs text-muted *:pb-2 *:pl-2 *:text-right *:font-medium *:first:pl-0 *:first:text-left">
                    <th scope="col">Gas used of limit</th>
                    <th scope="col">Median</th>
                    <th scope="col">Lowest 5%</th>
                    <th scope="col">Blocks</th>
                  </tr>
                </thead>
                <tbody>
                  {bands.map((band, i) => (
                    <tr
                      key={band.label}
                      className="border-t border-border text-right tabular-nums *:py-2.5 *:pl-2 *:first:pl-0 *:first:text-left"
                    >
                      <th scope="row" className="font-normal text-foreground">
                        {band.label}
                      </th>
                      <td className={i === 0 ? 'text-lg/6 font-semibold text-primary' : 'text-foreground'}>
                        {band.median === undefined ? 'too few' : formatCeiling(band.median)}
                      </td>
                      <td className="text-muted">{band.lowest === undefined ? '–' : formatCeiling(band.lowest)}</td>
                      <td className="text-muted">{band.blocks.toLocaleString('en-US')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-xs/5 text-muted">
                {sample.length.toLocaleString('en-US')} blocks spread across the range
              </p>
            </>
          )}
        </div>
        <div className="flex flex-col gap-4 lg:col-span-2">
          <SegmentedControl
            options={VIEWS}
            value={view}
            onChange={onViewChange}
            ariaLabel="Speedup ceiling by"
            className="self-start pointer-coarse:h-10"
          />
          {view === 'time' ? (
            <MultiLineChart
              series={[
                {
                  name: 'Median of all blocks',
                  data: series(r => speedupCeiling(r?.p50_critical_path_share)),
                  color: palette[0],
                  showSymbol: sparse,
                },
                {
                  name: 'Lowest 5%',
                  data: series(r => speedupCeiling(r?.p95_critical_path_share)),
                  color: palette[0],
                  lineStyle: 'dashed',
                  showSymbol: sparse,
                },
              ]}
              xAxis={{ type: 'category', ...axis }}
              yAxis={{ name: 'Times faster at most', min: 0, formatter: v => `${v}×`, valueDecimals: 1 }}
              height={260}
              showLegend
              legendPosition="top"
            />
          ) : isLoading ? (
            <LoadingContainer className="h-75" />
          ) : (
            !error && (
              <ScatterAndLineChart
                scatterSeries={[{ name: 'Block', data: points, color: palette[0], symbolSize: 5 }]}
                xAxisTitle="Gas used, % of limit"
                yAxisTitle="Times faster at most"
                xMin={0}
                xMax={100}
                yMin={0}
                xAxisFormatter={v => `${v}%`}
                yAxisFormatter={v => `${v}×`}
                tooltipFormatter={blockTooltip}
                showLegend={false}
                height={300}
              />
            )
          )}
        </div>
      </div>
    </Card>
  );
}
