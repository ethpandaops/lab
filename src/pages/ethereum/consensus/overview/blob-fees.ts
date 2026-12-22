import type { FctBlobFeeBySubmitterDaily } from '@/api/types.gen';

const WEI_PER_GWEI = 1e9;

/** What blobs cost, in Gwei per blob */
interface BlobCost {
  /** Fee for the blob gas */
  blobFee: number;
  /** Fee for the ordinary gas of the transactions that carried the blobs */
  executionFee: number;
}

export interface BlobSender {
  /** The sending address, or null for every sender past the listed ones */
  address: string | null;
  blobs: number;
}

interface FeeRow {
  blob_count?: number;
  blob_fee?: string;
  execution_fee?: string;
}

/** Fees of `rows` over their blobs, undefined without blobs */
export function costPerBlob(rows: FeeRow[]): BlobCost | undefined {
  let blobs = 0;
  let blobFee = 0;
  let executionFee = 0;
  for (const row of rows) {
    blobs += row.blob_count ?? 0;
    blobFee += Number(row.blob_fee ?? 0);
    executionFee += Number(row.execution_fee ?? 0);
  }
  if (blobs === 0) return undefined;
  return { blobFee: blobFee / WEI_PER_GWEI / blobs, executionFee: executionFee / WEI_PER_GWEI / blobs };
}

/** At most `limit` of `days`, evenly spread and with both ends */
export function spreadDays(days: string[], limit: number): string[] {
  if (days.length <= limit) return days;
  return Array.from({ length: limit }, (_, i) => days[Math.round((i * (days.length - 1)) / (limit - 1))]!);
}

/** The middle value of `values`, or the mean of the two middle ones */
export function median(values: number[]): number | undefined {
  const sorted = [...values].sort((a, b) => a - b);
  const upper = sorted[Math.floor(sorted.length / 2)];
  const lower = sorted[Math.ceil(sorted.length / 2) - 1];
  return upper === undefined || lower === undefined ? undefined : (lower + upper) / 2;
}

/** The `limit` senders of the most blobs, then everyone else as one row */
export function blobSenders(rows: FctBlobFeeBySubmitterDaily[], limit: number): BlobSender[] {
  const blobsOf = new Map<string, number>();
  for (const { submitter_address: address, blob_count: blobs } of rows) {
    if (address) blobsOf.set(address, (blobsOf.get(address) ?? 0) + (blobs ?? 0));
  }
  const ranked = [...blobsOf].map(([address, blobs]) => ({ address, blobs })).sort((a, b) => b.blobs - a.blobs);
  const rest = ranked.slice(limit);
  return [
    ...ranked.slice(0, limit),
    ...(rest.length > 0 ? [{ address: null, blobs: rest.reduce((sum, sender) => sum + sender.blobs, 0) }] : []),
  ];
}
