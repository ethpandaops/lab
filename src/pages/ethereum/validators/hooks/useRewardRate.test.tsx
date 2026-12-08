import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';

import type { CredentialDay } from '@/pages/ethereum/validators/hooks/useCredentialHistory';
import { renderHook, server, waitFor } from '@/test-utils';

import { useRewardRate } from './useRewardRate';

const GWEI = 1e9;

const day = (date: string, totalStakeEth: number): CredentialDay => ({
  day: date,
  epoch: 0,
  byType: { '0x00': { count: 0, stakeEth: 0 }, '0x01': { count: 0, stakeEth: 0 }, '0x02': { count: 0, stakeEth: 0 } },
  activeCount: 0,
  totalStakeEth,
});

const reward = (date: string, attestation: number, proposer: number, sync: number, syncPenalty: number): object => ({
  day_start_date: date,
  attestation_total: attestation * GWEI,
  proposer_total: proposer * GWEI,
  sync_committee_reward: sync * GWEI,
  sync_committee_penalty: -syncPenalty * GWEI,
});

describe('useRewardRate', () => {
  it("adds up the rewards after the first snapshot, net of sync penalties, over the range's average stake", async () => {
    server.use(
      http.get('*/fct_validator_reward_total_daily', () =>
        HttpResponse.json({
          fct_validator_reward_total_daily: [
            reward('2026-09-25', 24, 5, 2, 1),
            reward('2026-09-24', 16, 3, 2, 1),
            reward('2026-09-23', 1_000, 0, 0, 0),
            reward('2026-09-22', 1_000, 0, 0, 0),
          ],
        })
      )
    );
    const history = [day('2026-09-23', 900), day('2026-09-24', 1_000), day('2026-09-25', 1_100)];

    const { result } = renderHook(() => useRewardRate(history));
    await waitFor(() => expect(result.current.rewardRate).not.toBeNull());

    expect(result.current.rewardRate).toBeCloseTo(50 / 1_000);
  });
});
