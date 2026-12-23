import { describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from '@tanstack/react-router';

import { routeTree } from '@/routeTree.gen';

const opens = async (path: string): Promise<string> => {
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [path] }) });
  await router.load();
  return router.state.location.href;
};

describe('links to pages that moved', () => {
  it.each([
    [
      '/ethereum/validators/execution-requests?t=1y&type=partial',
      '/ethereum/validators?tab=requests&t=1y&type=partial',
    ],
    ['/ethereum/validators/consolidations', '/ethereum/validators?tab=requests&type=consolidation&t=all'],
    [
      '/ethereum/validators/consolidations?network=hoodi&t=30d#queue',
      '/ethereum/validators?tab=requests&network=hoodi&t=30d&type=consolidation#queue',
    ],
    [
      '/ethereum/consensus/validator-requests?network=hoodi&t=1y&type=deposit',
      '/ethereum/validators?tab=requests&network=hoodi&t=1y&type=deposit',
    ],
    ['/ethereum/execution/repricing?t=fork&network=hoodi', '/ethereum/forks/glamsterdam?network=hoodi'],
    ['/ethereum/execution/repricing?t=90d', '/ethereum/execution/overview?t=90d#failed-transactions'],
    ['/ethereum/execution/repricing', '/ethereum/execution/overview?t=30d#failed-transactions'],
    ['/ethereum/execution/gas-dimensions', '/ethereum/execution/overview?t=30d#gas-chart'],
    ['/ethereum/execution/gas-dimensions?t=7d', '/ethereum/execution/overview?t=7d#gas-chart'],
    ['/ethereum/execution/gas-dimensions?t=7d#state-growth', '/ethereum/execution/state-growth?t=7d#state-growth'],
    [
      '/ethereum/execution/gas-profiler/simulate?network=hoodi&block=4240000&txSort=delta',
      '/ethereum/execution/gas-profiler?network=hoodi',
    ],
    ['/ethereum/execution/gas-profiler/simulate', '/ethereum/execution/gas-profiler'],
  ])('%s opens %s', async (from, to) => {
    const opened = new URL(await opens(from), 'http://lab');
    const expected = new URL(to, 'http://lab');
    expect(opened.pathname).toBe(expected.pathname);
    expect(Object.fromEntries(opened.searchParams)).toEqual(Object.fromEntries(expected.searchParams));
    expect(opened.hash).toBe(expected.hash);
  });
});
