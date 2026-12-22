import { type JSX, useState } from 'react';
import type { SortingState } from '@tanstack/react-table';
import { MultiLineChart } from '@/components/Charts/MultiLine';
import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Alert } from '@/components/Feedback/Alert';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useHostingNetworks } from '@/pages/ethereum/data-availability/custody/hooks/useHostingNetworks';
import type { HostingNetwork, ProbeCounts } from '@/pages/ethereum/data-availability/custody/utils/hosting-networks';
import { formatShare } from '@/utils';
import { getDataVizColors } from '@/utils/dataVizColors';
import { spanLabel } from '@/utils/glamsterdam';
import { formatDayLabel } from '@/utils/time';

/** Networks the chart draws, those that missed the most columns */
const CHART_NETWORKS = 5;

const missedShare = ({ probes, missed }: ProbeCounts): number => (probes > 0 ? missed / probes : 0);

/** A miss share, to two decimals once one would round it to zero */
function formatMissed(counts: ProbeCounts): string {
  const share = missedShare(counts);
  return formatShare(share, share > 0 && share < 0.001 ? 2 : 1);
}

const COLUMNS: DataTableColumn<HostingNetwork>[] = [
  {
    accessorKey: 'name',
    id: 'name',
    header: 'Hosting network',
    cell: ({ row }) => (
      <span className="block max-w-32 truncate sm:max-w-72" title={row.original.name}>
        {row.original.name}
      </span>
    ),
    meta: { cellClassName: 'text-foreground' },
  },
  {
    accessorFn: missedShare,
    id: 'share',
    header: 'Share missed',
    sortDescFirst: true,
    cell: ({ row }) => formatMissed(row.original),
    meta: { cellClassName: 'font-semibold text-foreground' },
  },
  {
    accessorKey: 'missed',
    id: 'missed',
    header: 'Missed',
    sortDescFirst: true,
    cell: ({ row }) => row.original.missed.toLocaleString(),
  },
  {
    accessorKey: 'probes',
    id: 'probes',
    header: 'Asked for',
    sortDescFirst: true,
    cell: ({ row }) => row.original.probes.toLocaleString(),
    meta: { columnClassName: 'hidden sm:table-cell' },
  },
  {
    accessorKey: 'peersPerDay',
    id: 'peers',
    header: 'Peers a day',
    sortDescFirst: true,
    cell: ({ row }) => {
      const peers = row.original.peersPerDay;
      return peers < 1 ? '<1' : Math.round(peers).toLocaleString();
    },
    meta: { columnClassName: 'hidden sm:table-cell' },
  },
];

/** Which hosting networks' peers answered custody probes without the column, day by day and over the window */
export function HostingNetworksCard(): JSX.Element {
  const { data, isLoading, error } = useHostingNetworks();
  const themeColors = useThemeColors();
  const palette = getDataVizColors().CHART_CATEGORICAL_COLORS;
  const [sorting, setSorting] = useState<SortingState>([{ id: 'missed', desc: true }]);

  const first = data?.days[0];
  const last = data?.days.at(-1);
  const hasProbes = !!data && data.hosting.probes > 0;
  const title = hasProbes
    ? `Hosting networks missed ${formatMissed(data.hosting)} of the columns asked for${
        data.other.probes > 0 ? `, other networks ${formatMissed(data.other)}` : ''
      }`
    : 'Columns missed by hosting network';

  return (
    <PopoutCard
      title={title}
      subtitle={first && last ? spanLabel({ from: first, to: last }) : undefined}
      modalDescription="A column is missed when a peer that should hold it answers without it. Probes that time out aren't counted as missed. Other networks are home, business and unlocated ones. A company's networks count together, and the chart leaves out days with under 100 probes."
      anchorId="hosting-networks"
      modalSize="full"
    >
      {({ inModal }) =>
        error ? (
          <Alert variant="error" title="Could not load hosting networks" description={error.message} />
        ) : isLoading || !data ? (
          <div className="flex flex-col gap-4">
            <LoadingContainer className="h-70" />
            <LoadingContainer className="h-80" />
          </div>
        ) : !hasProbes ? (
          <p className="text-sm text-muted">No hosting peers were probed in the last 30 days.</p>
        ) : (
          <div className="flex flex-col gap-4">
            <MultiLineChart
              series={[
                ...data.networks
                  .filter(network => network.missed > 0)
                  .slice(0, CHART_NETWORKS)
                  .map(({ name }, i) => ({
                    name,
                    color: palette[i % palette.length],
                    data: data.missedByDay(name),
                  })),
                {
                  name: 'All hosting',
                  color: themeColors.foreground,
                  lineStyle: 'dashed' as const,
                  data: data.missedByDay(),
                },
              ]}
              xAxis={{ type: 'category', labels: data.days.map(formatDayLabel) }}
              yAxis={{ name: 'Columns missed', min: 0, formatter: value => `${Number(value.toFixed(2))}%` }}
              height={inModal ? 480 : 280}
              showLegend
              legendPosition="top"
              endLabels={false}
            />
            <DataTable
              data={data.networks}
              columns={COLUMNS}
              getRowId={row => row.name}
              sorting={sorting}
              onSortingChange={setSorting}
              hideGlobalFilter
              hideColumnVisibility
              density="comfortable"
            />
          </div>
        )
      }
    </PopoutCard>
  );
}
