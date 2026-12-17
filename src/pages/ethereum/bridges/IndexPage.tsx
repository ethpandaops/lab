import type { JSX } from 'react';
import { TabGroup, TabPanel, TabPanels } from '@headlessui/react';

import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { ScrollableTabs } from '@/components/Navigation/ScrollableTabs';
import { Tab } from '@/components/Navigation/Tab';
import { useTabState } from '@/hooks/useTabState';
import { BRIDGE_TABS } from '@/pages/ethereum/bridges/constants';

import { ChangesTab } from './changes';
import { OverviewTab } from './overview';
import { ProofsTab } from './proofs';
import { WithdrawalsTab } from './withdrawals';

/** Rollup bridges on Ethereum: an overview, withdrawals, proofs and contract changes, one tab each */
export function IndexPage(): JSX.Element {
  const { selectedIndex, onChange } = useTabState(BRIDGE_TABS.map(id => ({ id })));
  return (
    <Container>
      <Header
        title="Bridges"
        description="ETH each bridge holds on Ethereum, its withdrawals and proofs, and changes to its contracts"
      />
      <TabGroup selectedIndex={selectedIndex} onChange={onChange}>
        <ScrollableTabs>
          <Tab className="px-2.5 sm:px-4">Overview</Tab>
          <Tab className="px-2.5 sm:px-4">Withdrawals</Tab>
          <Tab className="px-2.5 sm:px-4">Proofs</Tab>
          <Tab className="px-2.5 sm:px-4">Changes</Tab>
        </ScrollableTabs>
        <TabPanels className="mt-6 min-h-screen">
          <TabPanel>
            <OverviewTab />
          </TabPanel>
          <TabPanel>
            <WithdrawalsTab />
          </TabPanel>
          <TabPanel>
            <ProofsTab />
          </TabPanel>
          <TabPanel>
            <ChangesTab />
          </TabPanel>
        </TabPanels>
      </TabGroup>
    </Container>
  );
}
