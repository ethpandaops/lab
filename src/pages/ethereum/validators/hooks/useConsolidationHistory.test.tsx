import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';

import { renderHook, server, waitFor } from '@/test-utils';

import { useConsolidationHistory } from './useConsolidationHistory';

const GWEI = 1e9;

describe('useConsolidationHistory', () => {
  it('joins each day with its end-of-day queue and switches, and keeps an empty wait as null', async () => {
    server.use(
      http.get('*/fct_validator_consolidation_daily', () =>
        HttpResponse.json({
          fct_validator_consolidation_daily: [
            {
              day_start_date: '2026-09-24',
              epoch: 474_000,
              queued_count: 3,
              queued_effective_balance: 96 * GWEI,
              processed_count: 2,
              processed_effective_balance: 64 * GWEI,
              churn_wait_epochs_p50: 7,
              churn_wait_epochs_max: 16,
              updated_date_time: 1_790_000_000,
            },
            {
              day_start_date: '2026-09-25',
              epoch: 474_225,
              queued_count: 0,
              queued_effective_balance: 0,
              processed_count: 1,
              processed_effective_balance: 32 * GWEI,
              churn_wait_epochs_p50: null,
              churn_wait_epochs_max: null,
              updated_date_time: 1_790_000_000,
            },
          ],
        })
      ),
      http.get('*/fct_validator_queue_daily', () =>
        HttpResponse.json({
          fct_validator_queue_daily: [
            {
              day_start_date: '2026-09-25',
              epoch: 474_225,
              pending_consolidation_count: 4,
              pending_consolidation_source_effective_balance: 128 * GWEI,
            },
          ],
        })
      ),
      http.get('*/fct_validator_operation_daily', () =>
        HttpResponse.json({
          fct_validator_operation_daily: [
            { day_start_date: '2026-09-24', operation: 'switch_to_compounding', operation_count: 5 },
          ],
        })
      )
    );

    const { result } = renderHook(() => useConsolidationHistory(473_000));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBeNull();
    expect(result.current.days).toEqual([
      {
        day: '2026-09-24',
        epoch: 474_000,
        queued: 3,
        queuedEth: 96,
        processed: 2,
        processedEth: 64,
        waitEpochsP50: 7,
        waitEpochsMax: 16,
        pending: null,
        pendingEth: null,
        switches: 5,
      },
      {
        day: '2026-09-25',
        epoch: 474_225,
        queued: 0,
        queuedEth: 0,
        processed: 1,
        processedEth: 32,
        waitEpochsP50: null,
        waitEpochsMax: null,
        pending: 4,
        pendingEth: 128,
        switches: null,
      },
    ]);
  });
});
