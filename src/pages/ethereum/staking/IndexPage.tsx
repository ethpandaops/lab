import type { JSX } from 'react';
import { TabGroup, TabPanel, TabPanels } from '@headlessui/react';
import { useSearch } from '@tanstack/react-router';

import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { ScrollableTabs } from '@/components/Navigation/ScrollableTabs';
import { Tab } from '@/components/Navigation/Tab';
import { useTabState } from '@/hooks/useTabState';

import { STAKING_PROTOCOLS, STAKING_TABS } from './constants';
import { OverviewTab } from './OverviewTab';
import { ProtocolTab } from './ProtocolTab';
import { RestakingTab } from './RestakingTab';

/**
 * Staking in one page: the liquid staking protocols side by side, a tab per protocol on one template, and EigenLayer
 * restaking. Each tab gates on its own tables; the range in `t` carries across tabs.
 */
export function IndexPage(): JSX.Element {
  const { selectedIndex, onChange } = useTabState(STAKING_TABS.map(id => ({ id })));
  const { tab } = useSearch({ from: '/ethereum/staking/' });

  return (
    <Container>
      <Header
        title="Staking"
        description="Exchange rate, yield, flows and withdrawal queues of liquid staking protocols, and EigenLayer restaking"
      />
      <TabGroup selectedIndex={tab ? selectedIndex : 0} onChange={onChange}>
        <ScrollableTabs>
          <Tab>Overview</Tab>
          {STAKING_PROTOCOLS.map(p => (
            <Tab key={p.id} className="whitespace-nowrap">
              {p.name}
            </Tab>
          ))}
          <Tab>Restaking</Tab>
        </ScrollableTabs>
        {/* At least a viewport tall, so a tab still loading does not shorten the page and lose the scroll position */}
        <TabPanels className="mt-6 min-h-screen">
          <TabPanel>
            <OverviewTab />
          </TabPanel>
          {STAKING_PROTOCOLS.map(p => (
            <TabPanel key={p.id}>
              <ProtocolTab protocol={p} />
            </TabPanel>
          ))}
          <TabPanel>
            <RestakingTab />
          </TabPanel>
        </TabPanels>
      </TabGroup>
    </Container>
  );
}
