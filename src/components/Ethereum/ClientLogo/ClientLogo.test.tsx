import { describe, expect, it } from 'vitest';
import { render, screen } from '@/test-utils';
import { ClientLogo } from './ClientLogo';

describe('ClientLogo', () => {
  it('loads a known client’s logo, under any of its names', () => {
    render(<ClientLogo client="go-ethereum" noLink />);
    expect(screen.getByRole('img', { name: 'go-ethereum' })).toHaveAttribute(
      'src',
      expect.stringMatching(/geth\.png$/)
    );
  });

  it('shows an icon for a name Lab has no logo for, without requesting one', () => {
    const { container } = render(<ClientLogo client="rust-libp2p" />);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByTitle('rust-libp2p').querySelector('svg')).not.toBeNull();
  });
});
