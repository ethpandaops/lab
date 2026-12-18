import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';

import type { DimValidatorAttribution, DimValidatorLabel } from '@/api/types.gen';
import { NetworkContext } from '@/contexts/NetworkContext';
import { render, screen, server, waitFor } from '@/test-utils';
import { entitiesNetwork } from '@/test-utils/handlers';

import { EntityLinks, EntityPrincipals } from './EntityHeader';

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
  { validator_index: 0, organisation: 'coinbase', principal: '', custodian: '' },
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
    const role = [...params.keys()].some(key => key.startsWith('principal_')) ? 'principal' : 'custodian';
    // Like the API: only the first filter on a column applies, and excluded values are trimmed
    const filter = [...params.entries()].find(([key]) => key.startsWith(`${role}_`));
    const matches = (value: string): boolean => {
      if (filter?.[0] === `${role}_not_in_values`)
        return !filter[1]
          .split(',')
          .map(v => v.trim())
          .includes(value);
      if (filter?.[0] === `${role}_like`) return value !== '';
      return true;
    };
    const rows = attribution
      .filter(row => row.organisation === params.get('organisation_eq') && matches(row[role] ?? ''))
      .sort((x, y) => (params.get('order_by') === `${role} desc` ? (y[role] ?? '').localeCompare(x[role] ?? '') : 0));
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

describe('EntityPrincipals', () => {
  it('names every principal and custodian behind the organisation once, in alphabetical order', async () => {
    server.use(...handlers);
    render(<EntityPrincipals entity="coinbase" />, { wrapper });

    expect(await screen.findByText('Principals')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('ARK Invest, BlackRock')).toBeInTheDocument());
    expect(screen.getByText('Custodian')).toBeInTheDocument();
    expect(screen.getByText('Coinbase Custody')).toBeInTheDocument();
  });

  it('shows nothing for an organisation with no one behind it', async () => {
    server.use(...handlers);
    const { container } = render(<EntityPrincipals entity="kiln" />, { wrapper });
    expect(container).not.toBeEmptyDOMElement();
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});

describe('EntityLinks', () => {
  it('links the website, and nothing when there is no website or protocol', () => {
    const { container } = render(<EntityLinks entity="kiln" />, { wrapper });
    expect(container).toBeEmptyDOMElement();

    render(<EntityLinks entity="htx" label={{ label: 'htx', url: 'https://en.wikipedia.org/wiki/HTX_(exchange)' }} />, {
      wrapper,
    });
    expect(screen.getByRole('link', { name: 'en.wikipedia.org' })).toHaveAttribute(
      'href',
      'https://en.wikipedia.org/wiki/HTX_(exchange)'
    );
  });
});
