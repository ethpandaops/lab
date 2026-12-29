import { describe, expect, it, vi } from 'vitest';
import type { JSX, ReactNode } from 'react';
import { http, HttpResponse } from 'msw';
import { NetworkContext } from '@/contexts/NetworkContext';
import type { Network } from '@/hooks/useConfig';
import { render, screen, server } from '@/test-utils';
import { getRequiredReleases } from '@/pages/ethereum/forks/utils/required-releases';
import { BASE_URL, PATH_PREFIX } from '@/utils/api-config';
import { createQueryClient } from '@/utils/query-client';
import { ReleaseReadiness } from './ReleaseReadiness';

const mainnet: Network = {
  name: 'mainnet',
  display_name: 'Mainnet',
  chain_id: 1,
  genesis_time: 1606824023,
  genesis_delay: 604800,
  forks: { consensus: {} },
};
const release = getRequiredReleases(mainnet)[0]!;
/** Activated, so the window is the 24 hours before it whatever the clock says */
const ACTIVATES_AT = 1767225600;

const tableUrl = `${BASE_URL}${PATH_PREFIX}/fct_block_graffiti_client_version_hourly`;
const bounds = http.get(`${BASE_URL}${PATH_PREFIX}/:network/bounds`, () =>
  HttpResponse.json({ fct_block_graffiti_client_version_hourly: { min: 0, max: ACTIVATES_AT + 3600 } })
);
const row = (client: string, version: string, status: string, count: number): object => ({
  updated_date_time: ACTIVATES_AT,
  hour_start_date_time: ACTIVATES_AT - 3600,
  layer: 'consensus',
  client,
  version,
  commit_prefix: '',
  release_status: status,
  block_count: count,
});

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <NetworkContext
      value={{ currentNetwork: mainnet, networks: [mainnet], isLoading: false, setCurrentNetwork: vi.fn() }}
    >
      {children}
    </NetworkContext>
  );
}

describe('ReleaseReadiness', () => {
  it('shows updated, unknown and old stake, adding up to 100%', async () => {
    server.use(
      bounds,
      http.get(tableUrl, ({ request }) =>
        HttpResponse.json({
          fct_block_graffiti_client_version_hourly:
            new URL(request.url).searchParams.get('hour_start_date_time_lt') !== String(ACTIVATES_AT)
              ? []
              : [
                  row('lighthouse', 'v9.0.0', 'commit_match', 126),
                  row('prysm', 'v7.4.0', 'commit_match', 449),
                  row('unknown', '', 'none', 425),
                ],
        })
      )
    );
    render(<ReleaseReadiness release={release} activatesAt={ACTIVATES_AT} />, { wrapper });
    const updated = await screen.findByText('13%');
    expect(updated.previousSibling).toHaveTextContent('Updated');
    expect(screen.getByText('42%').previousSibling).toHaveTextContent("Can't tell");
    expect(screen.getByText('45%').previousSibling).toHaveTextContent('Not updated');
    const others = screen.getByText('Other or not shown').closest('tr')!;
    expect(others).toHaveTextContent('42.5%');
  });

  it('says when client versions fail to load', async () => {
    server.use(
      bounds,
      http.get(tableUrl, () => HttpResponse.json({ message: 'down' }, { status: 500 }))
    );
    render(<ReleaseReadiness release={release} activatesAt={ACTIVATES_AT} />, {
      wrapper,
      client: createQueryClient({ retry: false, retryDelay: 0 }),
    });
    expect(await screen.findByText("Couldn't load client versions")).toBeInTheDocument();
  });
});
