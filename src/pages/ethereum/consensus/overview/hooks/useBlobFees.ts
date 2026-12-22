import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  dimBlockBlobSubmitterServiceListOptions,
  fctBlobFeeDailyServiceListOptions,
} from '@/api/@tanstack/react-query.gen';
import { fctBlobFeeBySubmitterDailyServiceList } from '@/api/sdk.gen';
import type { FctBlobFeeDaily } from '@/api/types.gen';
import { useTableBounds } from '@/hooks/useBounds';
import { useNetwork } from '@/hooks/useNetwork';
import { blobSenders, spreadDays, type BlobSender } from '@/pages/ethereum/consensus/overview/blob-fees';
import { PAGE_SIZE } from '@/pages/ethereum/consensus/overview/constants';
import { dailyWindowStartDate, trimDailyRecords } from '@/pages/ethereum/consensus/overview/overview.utils';
import { currentUtcDate } from '@/utils/time';

/** Senders listed by address */
const LISTED_SENDERS = 8;

/** Most days of sender rows read, a page of the API's rows; a longer range is sampled evenly */
const SENDER_DAYS = 30;

/** Newest blocks searched for the names of the listed senders, about an hour */
const NAME_BLOCKS = 300;

export interface UseBlobFeesResult {
  /** False on a network without blob fee tables */
  isAvailable: boolean;
  /** The range's complete UTC days, oldest first */
  fees: FctBlobFeeDaily[];
  /** Newest day the table holds */
  lastDay: string | undefined;
  /** Days the senders were counted on, fewer than `fees` on a long range */
  senderDays: string[];
  senders: BlobSender[];
  /** Known names by sender address */
  names: Map<string, string>;
  feesLoading: boolean;
  sendersLoading: boolean;
  feesError: { message?: string } | null;
  sendersError: { message?: string } | null;
}

/** What blobs cost and who posted them, over the last `days` complete UTC days or, with null, all of them */
export function useBlobFees(days: number | null): UseBlobFeesResult {
  const network = useNetwork().currentNetwork?.name;
  const bounds = useTableBounds('fct_blob_fee_daily');
  const startDate = dailyWindowStartDate(days);
  const feeOptions = fctBlobFeeDailyServiceListOptions({
    query: { day_start_date_ne: currentUtcDate(), order_by: 'day_start_date desc', page_size: PAGE_SIZE },
  });
  const feeQuery = useQuery({ ...feeOptions, retry: 2 });
  const newestFirst = feeQuery.data?.fct_blob_fee_daily;
  const fees = useMemo(() => trimDailyRecords([...(newestFirst ?? [])].reverse(), startDate), [newestFirst, startDate]);

  // Asked for as soon as the fee days arrive, so the page's charts drawing first can't hold it back.
  const senderQuery = useQuery({
    queryKey: ['consensus-overview', 'blob-senders', network, startDate, feeOptions.queryKey],
    queryFn: async ({ client, signal }) => {
      const { fct_blob_fee_daily: rows } = await client.ensureQueryData(feeOptions);
      const feeDays = trimDailyRecords([...(rows ?? [])].reverse(), startDate).map(row => row.day_start_date ?? '');
      const senderDays = spreadDays(feeDays, SENDER_DAYS);
      if (senderDays.length === 0) return { senderDays, senders: [] };
      const { data } = await fctBlobFeeBySubmitterDailyServiceList({
        query: { day_start_date_in_values: senderDays.join(','), order_by: 'blob_count desc', page_size: PAGE_SIZE },
        signal,
        throwOnError: true,
      });
      return { senderDays, senders: blobSenders(data.fct_blob_fee_by_submitter_daily ?? [], LISTED_SENDERS) };
    },
    enabled: !!network,
    retry: 2,
  });
  const senders = senderQuery.data?.senders ?? [];

  const listed = senders.flatMap(sender => sender.address ?? []);
  const nameQuery = useQuery({
    ...dimBlockBlobSubmitterServiceListOptions({
      query: {
        address_in_values: listed.join(','),
        block_number_gte: (bounds.data?.max ?? 0) - NAME_BLOCKS,
        page_size: PAGE_SIZE,
      },
    }),
    enabled: listed.length > 0 && !!bounds.data,
  });
  const nameRows = nameQuery.data?.dim_block_blob_submitter;
  const names = useMemo(
    () =>
      new Map(
        (nameRows ?? []).flatMap(row =>
          row.address && row.name && row.name !== 'Unknown' ? [[row.address, row.name] as const] : []
        )
      ),
    [nameRows]
  );

  return {
    isAvailable: !!bounds.data,
    fees,
    lastDay: newestFirst?.[0]?.day_start_date,
    senderDays: senderQuery.data?.senderDays ?? [],
    senders,
    names,
    feesLoading: feeQuery.isLoading,
    sendersLoading: senderQuery.isLoading,
    feesError: feeQuery.error,
    sendersError: senderQuery.error,
  };
}
