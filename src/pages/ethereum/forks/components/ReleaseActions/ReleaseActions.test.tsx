import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@/test-utils';
import { requiredReleasesNetwork } from '@/test-utils/handlers';
import { getRequiredReleases } from '@/pages/ethereum/forks/utils/required-releases';
import { ReleaseActions } from './ReleaseActions';

const release = getRequiredReleases(requiredReleasesNetwork)[0]!;
/** 2027-01-07 06:27:35 UTC */
const ACTIVATES_AT = 1799303255;
const answer = (who: string): HTMLElement => screen.getByText(who).closest('li')!;

describe('ReleaseActions', () => {
  it('says who has to update and what, and who does not', () => {
    render(<ReleaseActions release={release} activatesAt={ACTIVATES_AT} />);
    expect(within(answer('I run validators')).getByText('Yes')).toBeInTheDocument();
    expect(answer('I run validators')).toHaveTextContent(/validator client\. Keep slashing protection on\.$/);
    expect(within(answer('I run another node')).getByText('Yes')).toBeInTheDocument();
    expect(within(answer('Neither')).getByText('No')).toBeInTheDocument();
  });

  it('gives the day a pause starts in UTC, and leaves the lines out for a change that pauses nothing', () => {
    const { rerender } = render(<ReleaseActions release={release} activatesAt={ACTIVATES_AT} />);
    expect(screen.getByText('Jan 7')).toBeInTheDocument();
    expect(screen.getByText('not slashed')).toBeInTheDocument();
    rerender(<ReleaseActions release={{ ...release, pause: undefined }} activatesAt={ACTIVATES_AT} />);
    expect(screen.queryByText('Jan 7')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'EIP-8560' })).toBeInTheDocument();
  });
});
