import { describe, expect, it } from 'vitest';
import { render, screen } from '@/test-utils';
import { requiredReleasesNetwork } from '@/test-utils/handlers';
import { RequiredReleasesCard } from './RequiredReleasesCard';

describe('RequiredReleasesCard', () => {
  it('links to the release and says whether it has activated', () => {
    const { rerender } = render(<RequiredReleasesCard network={requiredReleasesNetwork} currentEpoch={501247} />);
    expect(screen.getByRole('link', { name: 'Attester slashing pause' })).toHaveAttribute(
      'href',
      expect.stringContaining('/ethereum/forks/eip-8560')
    );
    expect(screen.getByText('Upcoming')).toBeInTheDocument();
    rerender(<RequiredReleasesCard network={requiredReleasesNetwork} currentEpoch={501248} />);
    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('shows nothing on a network without a required release', () => {
    const { container } = render(
      <RequiredReleasesCard network={{ ...requiredReleasesNetwork, name: 'hoodi' }} currentEpoch={501248} />
    );
    expect(container).toBeEmptyDOMElement();
  });
});
