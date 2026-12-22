import { type JSX, useState } from 'react';
import clsx from 'clsx';
import type { SortingState } from '@tanstack/react-table';
import { MultiLineChart } from '@/components/Charts/MultiLine';
import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Alert } from '@/components/Feedback/Alert';
import { Button } from '@/components/Elements/Button';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { Dialog } from '@/components/Overlays/Dialog';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useHostingNetworks } from '@/pages/ethereum/data-availability/custody/hooks/useHostingNetworks';
import type { HostingNetwork, ProbeCounts } from '@/pages/ethereum/data-availability/custody/utils/hosting-networks';
import { formatShare } from '@/utils';
import { getDataVizColors } from '@/utils/dataVizColors';
import { spanLabel } from '@/utils/glamsterdam';
import { formatDayLabel } from '@/utils/time';

/** Networks the card draws and lists, those that missed the most columns; the rest are in the full list */
const CARD_NETWORKS = 5;

const missedShare = ({ probes, missed }: ProbeCounts): number => (probes > 0 ? missed / probes : 0);

/** A miss share, to two decimals once one would round it to zero */
function formatMissed(counts: ProbeCounts): string {
  const share = missedShare(counts);
  return formatShare(share, share > 0 && share < 0.001 ? 2 : 1);
}

const formatPeers = (peers: number): string => (peers < 1 ? '<1' : Math.round(peers).toLocaleString());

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
  },
  {
    accessorKey: 'peersPerDay',
    id: 'peers',
    header: 'Peers a day',
    sortDescFirst: true,
    cell: ({ row }) => formatPeers(row.original.peersPerDay),
  },
];

/** Every hosting network, sortable and paged */
function NetworksTable({ networks }: { networks: HostingNetwork[] }): JSX.Element {
  const [sorting, setSorting] = useState<SortingState>([{ id: 'missed', desc: true }]);
  return (
    <DataTable
      data={networks}
      columns={COLUMNS}
      getRowId={row => row.name}
      sorting={sorting}
      onSortingChange={setSorting}
      hideGlobalFilter
      hideColumnVisibility
    />
  );
}

/** Which hosting networks' peers answered custody probes without the column, day by day and over the window */
export function HostingNetworksCard(): JSX.Element {
  const { data, isLoading, error } = useHostingNetworks();
  const [listOpen, setListOpen] = useState(false);
  const themeColors = useThemeColors();
  const palette = getDataVizColors().CHART_CATEGORICAL_COLORS;

  const first = data?.days[0];
  const last = data?.days.at(-1);
  const hasProbes = !!data && data.hosting.probes > 0;
  const peersPerDay = (data?.networks ?? []).reduce((sum, network) => sum + network.peersPerDay, 0);
  const span = first && last ? spanLabel({ from: first, to: last }) : undefined;
  const title = hasProbes
    ? `Hosting networks missed ${formatMissed(data.hosting)} of the columns asked for${
        data.other.probes > 0 ? `, other networks ${formatMissed(data.other)}` : ''
      }`
    : 'Columns missed by hosting network';
  // The table's rows are the chart's legend: each carries its line's colour and dash
  const lines = (data?.networks ?? [])
    .filter(network => network.missed > 0)
    .slice(0, CARD_NETWORKS)
    .map((network, i) => ({ ...network, color: palette[i % palette.length], dashed: false }));

  return (
    <>
      <PopoutCard
        title={title}
        subtitle={span}
        modalDescription="A column is missed when a peer that should hold it answers without it. Probes that time out aren't counted as missed. Other networks are home, business and unlocated ones. A company's networks count together, and the chart leaves out days with under 100 probes."
        anchorId="hosting-networks"
        modalSize="full"
      >
        {({ inModal }) =>
          error ? (
            <Alert variant="error" title="Could not load hosting networks" description={error.message} />
          ) : isLoading || !data ? (
            <LoadingContainer className="h-96 lg:h-52" />
          ) : !hasProbes ? (
            <p className="text-sm text-muted">No hosting peers were probed in the last 30 days.</p>
          ) : (
            <div className="grid gap-x-8 gap-y-3 *:min-w-0 lg:grid-cols-2">
              <MultiLineChart
                series={[
                  ...lines.map(({ name, color }) => ({ name, color, data: data.missedByDay(name) })),
                  {
                    name: 'All hosting',
                    color: themeColors.foreground,
                    lineStyle: 'dashed' as const,
                    data: data.missedByDay(),
                  },
                ]}
                xAxis={{ type: 'category', labels: data.days.map(formatDayLabel) }}
                yAxis={{ name: 'Columns missed', min: 0, formatter: value => `${Number(value.toFixed(2))}%` }}
                height={inModal ? 480 : 150}
                endLabels={false}
              />
              <div className="flex flex-col items-start gap-1">
                <table className="w-full text-xs tabular-nums">
                  <thead>
                    <tr className="text-right whitespace-nowrap text-muted *:pb-1 *:pl-3 *:font-medium *:first:pl-0 *:first:text-left">
                      <th scope="col">Hosting network</th>
                      <th scope="col">Share missed</th>
                      <th scope="col">Missed</th>
                      <th scope="col" className="hidden sm:table-cell">
                        Peers a day
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ...lines,
                      {
                        ...data.hosting,
                        name: 'All hosting',
                        color: themeColors.foreground,
                        dashed: true,
                        peersPerDay,
                      },
                    ].map(row => (
                      <tr
                        key={row.name}
                        className="border-t border-border text-right text-muted *:py-1 *:pl-3 *:first:pl-0 *:first:text-left"
                      >
                        <th scope="row" className="w-full max-w-0 font-normal">
                          <span className="flex items-center gap-2 text-foreground" title={row.name}>
                            <span
                              aria-hidden
                              className={clsx('w-4 shrink-0 border-t-2', row.dashed && 'border-dashed')}
                              style={{ borderColor: row.color }}
                            />
                            <span className="truncate">{row.name}</span>
                          </span>
                        </th>
                        <td className="font-semibold whitespace-nowrap text-foreground">{formatMissed(row)}</td>
                        <td>{row.missed.toLocaleString()}</td>
                        <td className="hidden sm:table-cell">{formatPeers(row.peersPerDay)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <Button variant="soft" size="sm" className="pointer-coarse:h-10" onClick={() => setListOpen(true)}>
                  All {data.networks.length} hosting networks
                </Button>
              </div>
            </div>
          )
        }
      </PopoutCard>
      {data && (
        <Dialog
          open={listOpen}
          onClose={() => setListOpen(false)}
          title="Hosting networks"
          description={span}
          size="xl"
        >
          <NetworksTable networks={data.networks} />
        </Dialog>
      )}
    </>
  );
}
