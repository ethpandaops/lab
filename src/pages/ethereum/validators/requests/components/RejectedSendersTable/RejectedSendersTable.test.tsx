import type { JSX } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { NetworkContext } from '@/contexts/NetworkContext';
import { fireEvent, render, screen } from '@/test-utils';
import { gloasNetwork } from '@/test-utils/handlers';
import type { RejectedSender } from '@/pages/ethereum/validators/utils/execution-requests';

import { RejectedSendersTable } from './RejectedSendersTable';

const CONTRACTS = [`0xc1${'0'.repeat(38)}`, `0xc2${'0'.repeat(38)}`];

const sender = (requests: number): RejectedSender => ({
  sender: `0xaa${'0'.repeat(38)}`,
  sources: [
    [CONTRACTS[0]!, requests - 2],
    [CONTRACTS[1]!, 2],
  ],
  requestType: 'exit_request',
  rejectionReason: 'unknown_validator',
  requests,
  validators: 1,
});

const table = (requests: number): JSX.Element => (
  <NetworkContext
    value={{ currentNetwork: gloasNetwork, networks: [gloasNetwork], isLoading: false, setCurrentNetwork: vi.fn() }}
  >
    <RejectedSendersTable senders={[sender(requests)]} isLoading={false} />
  </NetworkContext>
);

describe('RejectedSendersTable', () => {
  it('opens the contracts of a sender, and keeps them open when the rows refresh', () => {
    const { rerender } = render(table(5));
    expect(screen.queryByTitle(CONTRACTS[0]!)).toBeNull();
    const button = screen.getByRole('button', { name: 'via 2 contracts' });
    button.focus();
    fireEvent.click(button);
    expect(screen.getAllByRole('listitem').map(item => item.textContent)).toEqual(['0xc100…00003', '0xc200…00002']);

    rerender(table(9));
    expect(screen.getAllByRole('listitem').map(item => item.textContent)).toEqual(['0xc100…00007', '0xc200…00002']);
    expect(button).toHaveFocus();
  });
});
