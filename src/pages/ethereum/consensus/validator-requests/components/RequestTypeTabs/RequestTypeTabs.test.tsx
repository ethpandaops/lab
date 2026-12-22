import { describe, expect, it } from 'vitest';
import { useState, type JSX } from 'react';
import { TabGroup } from '@headlessui/react';

import { fireEvent, render, screen } from '@/test-utils';

import { RequestTypeTabs } from './RequestTypeTabs';

const counts = {
  exit_request: { sent: 1485, applied: 1099, unknown: 0 },
  withdrawal_request: { sent: 4214, applied: 4210, unknown: 2 },
  consolidation: { sent: 100507, applied: 100196, unknown: 0 },
  switch_to_compounding: { sent: 2925, applied: 2897, unknown: 0 },
  deposit: { sent: 11508, applied: 11508, unknown: 0 },
};

function Tabs(): JSX.Element {
  const [index, setIndex] = useState(0);
  return (
    <TabGroup selectedIndex={index} onChange={setIndex}>
      <RequestTypeTabs counts={counts} />
    </TabGroup>
  );
}

describe('RequestTypeTabs', () => {
  it('shows each type with how many took effect, and marks only the selected one', () => {
    render(<Tabs />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map(tab => tab.textContent)).toEqual([
      'Exits1,099of 1,485 took effect',
      'Partial withdrawals4,210of 4,214 took effect, 2 unclear',
      'Consolidations100,196of 100,507 took effect',
      'Switches to 0x022,897of 2,925 took effect',
      'Deposits11,508of 11,508 took effect',
    ]);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');

    fireEvent.click(tabs[2]!);
    expect(screen.getAllByRole('tab')[2]).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByRole('tab').filter(tab => tab.getAttribute('aria-selected') === 'true')).toHaveLength(1);
  });
});
