import { describe, expect, it, vi } from 'vitest';
import type { JSX, ReactNode } from 'react';
import { http, HttpResponse } from 'msw';

import { NetworkContext } from '@/contexts/NetworkContext';
import { ThemeContext } from '@/contexts/ThemeContext';
import { render, screen, server, waitFor } from '@/test-utils';
import { configFixture, configHandlers, gloasNetwork } from '@/test-utils/handlers';

import { Sidebar } from './Sidebar';

const RANGE = { min: 1, max: 2 };

function renderSidebar(bounds: Record<string, typeof RANGE>): void {
  server.use(
    configHandlers.success,
    http.get('*/api/v1/:network/bounds', () => HttpResponse.json(bounds))
  );
  const wrapper = ({ children }: { children: ReactNode }): JSX.Element => (
    <NetworkContext
      value={{
        currentNetwork: gloasNetwork,
        networks: configFixture.networks,
        isLoading: false,
        setCurrentNetwork: vi.fn(),
      }}
    >
      <ThemeContext value={{ theme: 'light', setTheme: vi.fn(), clearTheme: vi.fn() }}>{children}</ThemeContext>
    </NetworkContext>
  );
  render(<Sidebar sidebarOpen={false} setSidebarOpen={vi.fn()} collapsed={false} setCollapsed={vi.fn()} />, {
    wrapper,
  });
}

describe('Sidebar', () => {
  it('leaves out pages whose tables the network does not have, and keeps one that has any of its tables', async () => {
    renderSidebar({ fct_block: RANGE, fct_transaction_state_gas_by_address_daily: RANGE });
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Staking' })).not.toBeInTheDocument());

    for (const name of ['Bridges', 'Builders', 'Validator Requests', 'Gas Profiler', 'Orbit']) {
      expect(screen.queryByRole('link', { name })).not.toBeInTheDocument();
    }
    for (const name of ['State Growth', 'Slots', 'Validators']) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument();
    }
  });
});
