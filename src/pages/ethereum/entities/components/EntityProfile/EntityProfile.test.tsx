import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import type { DimValidatorAttribution, DimValidatorLabel } from '@/api/types.gen';
import { NetworkContext } from '@/contexts/NetworkContext';
import { render, screen, server, waitFor } from '@/test-utils';
import { entitiesNetwork } from '@/test-utils/handlers';

import { EntityProfile } from './EntityProfile';

function wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <NetworkContext
      value={{
        currentNetwork: entitiesNetwork,
        networks: [entitiesNetwork],
        isLoading: false,
        setCurrentNetwork: vi.fn(),
      }}
    >
      {children}
    </NetworkContext>
  );
}

const attribution: DimValidatorAttribution[] = [
  { validator_index: 1, organisation: 'coinbase', principal: 'ark-invest', custodian: 'coinbase-custody' },
  { validator_index: 2, organisation: 'coinbase', principal: 'ark-invest', custodian: '' },
  { validator_index: 3, organisation: 'coinbase', principal: 'blackrock', custodian: 'coinbase-custody' },
  { validator_index: 4, organisation: 'kiln', principal: '', custodian: '' },
];

const labels: DimValidatorLabel[] = [
  { role: 'principal', label: 'ark-invest', display_name: 'ARK Invest' },
  { role: 'principal', label: 'blackrock', display_name: 'BlackRock' },
  { role: 'custodian', label: 'coinbase-custody', display_name: 'Coinbase Custody' },
];

const handlers = [
  http.get('*/dim_validator_attribution', ({ request }) => {
    const params = new URL(request.url).searchParams;
    const role = params.has('principal_like') ? 'principal' : 'custodian';
    const excluded = (params.get(`${role}_not_in_values`) ?? '').split(',');
    const rows = attribution.filter(
      row => row.organisation === params.get('organisation_eq') && !!row[role] && !excluded.includes(row[role] ?? '')
    );
    return HttpResponse.json({ dim_validator_attribution: rows.slice(0, 1) });
  }),
  http.get('*/dim_validator_label', ({ request }) => {
    const params = new URL(request.url).searchParams;
    const ids = (params.get('label_in_values') ?? '').split(',');
    return HttpResponse.json({
      dim_validator_label: labels.filter(row => row.role === params.get('role_eq') && ids.includes(row.label ?? '')),
    });
  }),
];

describe('EntityProfile', () => {
  it('names every principal and custodian behind the organisation, with its label evidence', async () => {
    server.use(...handlers);
    render(
      <EntityProfile
        entity="coinbase"
        label={{ label: 'coinbase', source: 'address_seed', basis: 'legacy', url: 'https://coinbase.com/' }}
      />,
      { wrapper }
    );

    expect(await screen.findByText('Principals')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('ARK Invest')).toBeInTheDocument());
    expect(screen.getByText('BlackRock')).toBeInTheDocument();
    expect(screen.getByText('Custodian')).toBeInTheDocument();
    expect(screen.getByText('Coinbase Custody')).toBeInTheDocument();
    expect(screen.getByText('Known withdrawal addresses')).toBeInTheDocument();
    expect(screen.getByText('Earlier label list')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'coinbase.com' })).toHaveAttribute('href', 'https://coinbase.com/');
  });

  it('shows nothing for an organisation with no evidence and no one behind it', async () => {
    server.use(...handlers);
    const { container } = render(<EntityProfile entity="kiln" />, { wrapper });

    expect(container).not.toBeEmptyDOMElement();
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});
