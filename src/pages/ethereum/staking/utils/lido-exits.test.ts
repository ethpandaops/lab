import { describe, expect, it } from 'vitest';

import { lidoOperators } from './lido-exits';

describe('lidoOperators', () => {
  it("sums daily counts and takes the median over the window's individual exits, not the daily medians", () => {
    const daily = [
      { day_start_date: '2026-12-01', staking_module_id: 1, node_operator_id: 7, exit_requests: 3, exits: 1 },
      { day_start_date: '2026-12-02', staking_module_id: 1, node_operator_id: 7, exit_requests: 1, exits: 2 },
      { day_start_date: '2026-12-02', staking_module_id: 3, node_operator_id: 7, exit_requests: 5, exits: 0 },
    ];
    const exits = [
      { staking_module_id: 1, node_operator_id: 7, request_to_exit_seconds: 100 },
      { staking_module_id: 1, node_operator_id: 7, request_to_exit_seconds: 900 },
      { staking_module_id: 1, node_operator_id: 7, request_to_exit_seconds: 1_100 },
      { staking_module_id: 1, node_operator_id: 7, request_to_exit_seconds: null },
    ];
    const names = [{ staking_module_id: 1, node_operator_id: 7, name: 'Stakefish' }];

    expect(lidoOperators(daily, exits, names)).toEqual([
      expect.objectContaining({
        moduleId: 3,
        operatorId: 7,
        name: undefined,
        requests: 5,
        exits: 0,
        medianSeconds: null,
      }),
      expect.objectContaining({
        moduleId: 1,
        operatorId: 7,
        name: 'Stakefish',
        requests: 4,
        exits: 3,
        medianSeconds: 900,
        longestSeconds: 1_100,
      }),
    ]);
  });
});
