import type { JSX } from 'react';
import { MultiLineChart } from '@/components/Charts/MultiLine';
import { BlobPosterLogo } from '@/components/Ethereum/BlobPosterLogo';
import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { Table } from '@/components/Lists/Table';
import { costPerBlob, median, type BlobSender } from '@/pages/ethereum/consensus/overview/blob-fees';
import { useBlobFees } from '@/pages/ethereum/consensus/overview/hooks/useBlobFees';
import { formatShare, truncateAddress } from '@/utils';
import { getDataVizColors } from '@/utils/dataVizColors';
import { spanLabel } from '@/utils/glamsterdam';
import { formatDayLabel } from '@/utils/time';

/** Days past which bars get too thin to tell apart */
const MAX_BARS = 90;

/** Gwei to the whole number, or to two digits below 10 */
function formatGwei(gwei: number): string {
  return gwei < 10 ? String(Number(gwei.toPrecision(2))) : Math.round(gwei).toLocaleString();
}

/** What a blob cost each day and who posted them, over the last `days` complete UTC days or, with null, all of them */
export function BlobFees({ days }: { days: number | null }): JSX.Element | null {
  const { DATA_COLORS } = getDataVizColors();
  const {
    isAvailable,
    fees,
    lastDay,
    senderDays,
    senders,
    names,
    feesLoading,
    sendersLoading,
    feesError,
    sendersError,
  } = useBlobFees(days);
  if (!isAvailable) return null;

  if (feesError || (!feesLoading && fees.length === 0)) {
    return (
      <Card title="What blobs cost">
        {feesError ? (
          <Alert variant="error" title="Could not load blob fees" description={feesError.message} />
        ) : (
          <p className="text-sm text-muted">
            {lastDay
              ? `No blob fees in this range. The latest are from ${formatDayLabel(lastDay)}.`
              : 'No blob fees yet.'}
          </p>
        )}
      </Card>
    );
  }

  const daily = fees.map(row => costPerBlob([row]));
  const typical = median(daily.flatMap(cost => (cost ? cost.blobFee + cost.executionFee : [])));
  const whole = costPerBlob(fees);
  const first = fees[0]?.day_start_date;
  const last = fees.at(-1)?.day_start_date;
  const span = first && last ? spanLabel({ from: first, to: last }) : undefined;
  const series = [
    { name: 'Execution fee', color: DATA_COLORS.blue, data: daily.map(cost => cost?.executionFee ?? null) },
    { name: 'Blob fee', color: DATA_COLORS.amber, data: daily.map(cost => cost?.blobFee ?? null) },
  ].map(line => ({
    ...line,
    stack: 'cost',
    ...(fees.length > MAX_BARS
      ? { showArea: true, areaOpacity: 1, lineWidth: 0 }
      : { seriesType: 'bar' as const, barMaxWidth: 40 }),
  }));

  const blobs = senders.reduce((sum, sender) => sum + sender.blobs, 0);
  const listed = senders.filter(sender => sender.address !== null);
  const listedBlobs = listed.reduce((sum, sender) => sum + sender.blobs, 0);
  const largest = Math.max(1, ...listed.map(sender => sender.blobs));

  return (
    <div className="grid items-start gap-4 *:min-w-0 xl:grid-cols-2">
      <PopoutCard
        title={
          whole && typical !== undefined
            ? `A blob cost ${formatGwei(typical)} Gwei${fees.length > 1 ? ' on the median day' : ''}, and execution was ${formatShare(
                whole.executionFee / (whole.blobFee + whole.executionFee),
                0
              )} of fees`
            : 'What blobs cost'
        }
        subtitle={span}
        modalDescription="All fees of the transactions that carried blobs, divided by the blobs they carried. The blob fee pays for blob gas, and the execution fee for the ordinary gas those transactions used."
        anchorId="blob-cost-chart"
        modalSize="full"
      >
        {({ inModal }) =>
          feesLoading ? (
            <LoadingContainer className="h-90" />
          ) : (
            <MultiLineChart
              series={series}
              xAxis={{ type: 'category', labels: fees.map(row => formatDayLabel(row.day_start_date ?? '')) }}
              yAxis={{ name: 'Gwei per blob', min: 0 }}
              height={inModal ? 600 : 360}
              showLegend
              legendPosition="top"
            />
          )
        }
      </PopoutCard>

      <Card
        title={
          senders.length === 0
            ? 'Who posts blobs'
            : listed.length < senders.length
              ? `The ${listed.length} largest senders posted ${formatShare(listedBlobs / blobs, 0)} of blobs`
              : `${listed.length} ${listed.length === 1 ? 'sender' : 'senders'} posted every blob`
        }
        subtitle={span && senderDays.length < fees.length ? `${senderDays.length} days spread over ${span}` : span}
      >
        {sendersError ? (
          <Alert variant="error" title="Could not load blob senders" description={sendersError.message} />
        ) : sendersLoading ? (
          <LoadingContainer className="h-90" />
        ) : senders.length === 0 ? (
          <p className="text-sm text-muted">No blob senders in this range yet.</p>
        ) : (
          <Table<BlobSender>
            variant="nested"
            data={senders}
            getRowKey={row => row.address ?? 'everyone-else'}
            columns={[
              {
                header: 'Sender',
                accessor: ({ address }) =>
                  address === null ? (
                    <span className="text-muted">Everyone else</span>
                  ) : (
                    <span className="flex items-center gap-2" title={address}>
                      <BlobPosterLogo poster={names.get(address) ?? 'Unknown'} size={16} className="shrink-0" />
                      {names.has(address) ? (
                        <span className="truncate text-foreground">{names.get(address)}</span>
                      ) : (
                        <span className="font-mono text-xs text-muted">{truncateAddress(address)}</span>
                      )}
                    </span>
                  ),
              },
              {
                header: <span className="sr-only">Blobs against the largest sender</span>,
                accessor: row =>
                  row.address !== null && (
                    <span
                      aria-hidden
                      className="block h-1.5 rounded-full bg-data-blue"
                      style={{ width: `${(row.blobs / largest) * 100}%` }}
                    />
                  ),
                cellClassName: 'hidden sm:table-cell sm:w-1/4',
                headerClassName: 'hidden sm:table-cell',
              },
              {
                header: 'Share of blobs',
                accessor: row => formatShare(row.blobs / blobs),
                cellClassName: 'text-right font-semibold text-foreground',
                headerClassName: 'text-right',
              },
              {
                header: 'Blobs a day',
                accessor: row => Math.round(row.blobs / senderDays.length).toLocaleString(),
                cellClassName: 'text-right text-muted',
                headerClassName: 'text-right',
              },
            ]}
          />
        )}
      </Card>
    </div>
  );
}
