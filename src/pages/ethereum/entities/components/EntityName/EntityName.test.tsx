import { describe, expect, it } from 'vitest';

import { render, screen } from '@/test-utils';

import { EntityName } from './EntityName';

const labels = new Map([
  ['figment', { role: 'operator_organisation', label: 'figment', display_name: 'Figment' }],
  ['lido', { role: 'organisation', label: 'lido', display_name: 'Lido' }],
]);

describe('EntityName', () => {
  it('links an operator to its operator page and an entity to its entity page', async () => {
    render(
      <>
        <EntityName id="figment" group="operator" labels={labels} />
        <EntityName id="lido" group="entity" labels={labels} />
      </>
    );

    expect(await screen.findByRole('link', { name: 'Figment' })).toHaveAttribute(
      'href',
      '/ethereum/entities/operator/figment'
    );
    expect(screen.getByRole('link', { name: 'Lido' })).toHaveAttribute('href', '/ethereum/entities/lido');
  });

  it('leaves unattributed validators unlinked', async () => {
    render(<EntityName id="unknown" group="operator" labels={labels} />);

    expect(await screen.findByText('Unattributed')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
