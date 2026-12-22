import type { JSX } from 'react';
import { TabGroup, TabPanel, TabPanels } from '@headlessui/react';

import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { ScrollableTabs } from '@/components/Navigation/ScrollableTabs';
import { Tab } from '@/components/Navigation/Tab';
import { useTabState } from '@/hooks/useTabState';

import { VALIDATORS_TABS } from './constants';
import { OverviewTab } from './OverviewTab';
import { RequestsTab } from './requests';

/**
 * The validator set, and the requests sent to it from the execution layer, one tab each. A tab reads its data only
 * while it is open; the range in `t` carries across tabs.
 */
export function IndexPage(): JSX.Element {
  const { selectedIndex, onChange } = useTabState(VALIDATORS_TABS.map(id => ({ id })));

  return (
    <Container>
      <Header title="Validators" description="Validator set, stake, queues and rewards across the network" />
      <TabGroup selectedIndex={selectedIndex} onChange={onChange}>
        <ScrollableTabs>
          <Tab>Overview</Tab>
          <Tab>Requests</Tab>
        </ScrollableTabs>
        {/* At least a viewport tall, so a tab still loading does not shorten the page and lose the scroll position */}
        <TabPanels className="mt-6 min-h-screen">
          <TabPanel>
            <OverviewTab />
          </TabPanel>
          <TabPanel>
            <RequestsTab />
          </TabPanel>
        </TabPanels>
      </TabGroup>
    </Container>
  );
}
