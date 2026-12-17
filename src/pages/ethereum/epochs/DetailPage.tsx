import { useParams, useNavigate, Link } from '@tanstack/react-router';
import { useEffect } from 'react';
import { TabGroup, TabPanel, TabPanels } from '@headlessui/react';
import { ChevronLeftIcon, ChevronRightIcon, EyeIcon } from '@heroicons/react/24/outline';

import { Alert } from '@/components/Feedback/Alert';
import { BaseFeeChart } from '@/components/Ethereum/BaseFeeChart';
import { BlobCountChart } from '@/components/Ethereum/BlobCountChart';
import { BlockArrivalTimesChart } from '@/components/Ethereum/BlockArrivalTimesChart';
import { BlockSizeChart } from '@/components/Ethereum/BlockSizeChart';
import { BlockValueChart } from '@/components/Ethereum/BlockValueChart';
import { GasUsedChart } from '@/components/Ethereum/GasUsedChart';
import { MevAdoptionChart } from '@/components/Ethereum/MevAdoptionChart';
import { MevBuilderDistributionChart } from '@/components/Ethereum/MevBuilderDistributionChart';
import { MevRelayDistributionChart } from '@/components/Ethereum/MevRelayDistributionChart';
import { TopEntitiesChart } from '@/components/Ethereum/TopEntitiesChart';
import { TransactionCountChart } from '@/components/Ethereum/TransactionCountChart';
import type { Stat } from '@/components/DataDisplay/Stats/Stats.types';
import { Container } from '@/components/Layout/Container';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { Header } from '@/components/Layout/Header';
import { Button } from '@/components/Elements/Button';
import { Tab } from '@/components/Navigation/Tab';
import { ScrollableTabs } from '@/components/Navigation/ScrollableTabs';
import { formatEpoch } from '@/utils';
import { getForkForSlot, getSlotDeadlines, isForkAtOrAfter, SLOTS_PER_EPOCH } from '@/utils/beacon';
import { weiToEth } from '@/utils/ethereum';
import { useBeaconClock } from '@/hooks/useBeaconClock';
import { useNetwork } from '@/hooks/useNetwork';
import { useNetworkChangeRedirect } from '@/hooks/useNetworkChangeRedirect';
import { outcomeAt, usePayloadOutcomes, type PayloadOutcomes } from '@/hooks/usePayloadOutcomes';
import { useTabState } from '@/hooks/useTabState';
import { Route } from '@/routes/ethereum/epochs/$epoch';

import { EpochHeader, EpochSlotsTable, EpochDetailSkeleton, EpochFinality } from './components';
import { useEpochDetailData } from './hooks';

/**
 * Full and empty payloads among the epoch's slots from `startSlot` up to `endSlot` (exclusive). Slots the outcome
 * table has not reached yet count as pending.
 */
function payloadStats(payloads: PayloadOutcomes, startSlot: number, endSlot: number): Stat[] {
  if (payloads.state === 'loading' || payloads.state === 'error') {
    const loading = payloads.state === 'loading';
    const value = loading ? <LoadingContainer className="h-8 w-20 rounded-xs" /> : '–';
    return [
      {
        id: 'full-payloads',
        name: 'Full payloads',
        value,
        subtitle: loading ? undefined : <span className="text-danger">Could not load</span>,
      },
      { id: 'empty-payloads', name: 'Empty payloads', value },
    ];
  }
  let full = 0;
  let empty = 0;
  let pending = 0;
  for (let slot = startSlot; slot < endSlot; slot++) {
    const outcome = outcomeAt(payloads, slot);
    if (outcome === 'Full') full++;
    if (outcome === 'Empty') empty++;
    if (outcome === 'Pending') pending++;
  }
  return [
    {
      id: 'full-payloads',
      name: 'Full payloads',
      value: `${full} / ${SLOTS_PER_EPOCH}`,
      valueClassName: full === SLOTS_PER_EPOCH ? 'text-success' : 'text-foreground',
      subtitle: pending > 0 ? `${pending} ${pending === 1 ? 'slot' : 'slots'} pending` : undefined,
    },
    {
      id: 'empty-payloads',
      name: 'Empty payloads',
      value: empty,
      valueClassName: empty > 0 ? 'text-warning' : 'text-foreground',
    },
  ];
}

export function DetailPage(): React.JSX.Element {
  const params = useParams({ from: '/ethereum/epochs/$epoch' });
  const context = Route.useRouteContext();
  const navigate = useNavigate();

  // Redirect to epochs index when network changes
  useNetworkChangeRedirect(context.redirectOnNetworkChange);

  // Parse and validate epoch parameter
  const parsed = parseInt(params.epoch, 10);
  const epoch = isNaN(parsed) || parsed < 0 ? null : parsed;

  // Determine if this is the current epoch (for auto-refetch)
  const { epoch: currentEpoch, slot: currentSlot } = useBeaconClock();
  const isLiveEpoch = epoch !== null && epoch === currentEpoch;

  // Fetch data for this epoch
  const { data, isLoading, error } = useEpochDetailData(epoch ?? 0, isLiveEpoch);

  const { currentNetwork } = useNetwork();
  const firstSlot = (epoch ?? 0) * SLOTS_PER_EPOCH;
  const isGloas = isForkAtOrAfter(getForkForSlot(firstSlot, currentNetwork), 'gloas');
  const payloads = usePayloadOutcomes(firstSlot, SLOTS_PER_EPOCH, isGloas);
  const showPayloads = isGloas && payloads.state !== 'missing';

  // Keyboard navigation
  useEffect(() => {
    if (epoch === null) return;

    const handleKeyDown = (event: KeyboardEvent): void => {
      // Only handle arrow keys if not in an input/textarea
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        event.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (event.key === 'ArrowLeft' && epoch > 0) {
        event.preventDefault();
        navigate({ to: '/ethereum/epochs/$epoch', params: { epoch: String(epoch - 1) } });
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        navigate({ to: '/ethereum/epochs/$epoch', params: { epoch: String(epoch + 1) } });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [epoch, navigate]);

  // Tab state management with URL search params
  const { selectedIndex, onChange } = useTabState([
    { id: 'slots' },
    {
      id: 'blocks',
      anchors: [
        'blob-count-chart',
        'gas-chart',
        'transaction-count-chart',
        'base-fee-chart',
        'block-size-chart',
        'block-arrival-times-chart',
      ],
    },
    { id: 'validators', anchors: ['missed-attestations-chart'] },
    {
      id: 'mev',
      anchors: [
        'mev-adoption-chart',
        'block-value-chart',
        'mev-builder-distribution-chart',
        'mev-relay-distribution-chart',
      ],
    },
  ]);

  // Handle invalid epoch
  if (epoch === null) {
    return (
      <Container>
        <Header title="Invalid Epoch" />
        <Alert variant="error" title="Invalid Epoch" description={`"${params.epoch}" is not a valid epoch number.`} />
      </Container>
    );
  }

  // Loading state
  if (isLoading) {
    return (
      <Container>
        <EpochDetailSkeleton epoch={epoch} />
      </Container>
    );
  }

  // Error state
  if (error) {
    return (
      <Container>
        <Header title={`Epoch ${formatEpoch(epoch)}`} />
        <Alert variant="error" title="Error Loading Epoch Data" description={error.message} />
      </Container>
    );
  }

  // No data state
  if (!data) {
    return (
      <Container>
        <Header title={`Epoch ${formatEpoch(epoch)}`} />
        <Alert variant="info" title="No data for this epoch" />
      </Container>
    );
  }

  const startSlot = epoch * 32;
  const endSlot = startSlot + 31;

  return (
    <Container>
      {/* Navigation Controls */}
      <div className="mb-6 flex items-center justify-between gap-4">
        <Button
          variant="secondary"
          size="sm"
          rounded="sm"
          leadingIcon={<ChevronLeftIcon />}
          disabled={epoch === 0}
          onClick={() => navigate({ to: '/ethereum/epochs/$epoch', params: { epoch: String(epoch - 1) } })}
          aria-label="Previous epoch"
        >
          Previous
        </Button>
        <div className="flex-1" />
        <Link
          to="/ethereum/data-availability/custody"
          search={{
            epoch,
            hour: Math.floor(data.stats.epochStartDateTime / 3600) * 3600,
            date: new Date(data.stats.epochStartDateTime * 1000).toISOString().split('T')[0],
            slot: undefined,
          }}
          className="flex items-center gap-1.5 rounded-sm border border-accent-30 bg-accent-10 px-3 py-2 text-sm font-medium text-accent transition-all hover:border-accent-50 hover:bg-accent-20"
        >
          <EyeIcon className="size-4" />
          <span>View Custody</span>
        </Link>
        <Button
          variant="secondary"
          size="sm"
          rounded="sm"
          trailingIcon={<ChevronRightIcon />}
          onClick={() => navigate({ to: '/ethereum/epochs/$epoch', params: { epoch: String(epoch + 1) } })}
          aria-label="Next epoch"
        >
          Next
        </Button>
      </div>

      {/* Unified Header with all stats integrated */}
      <EpochHeader
        epoch={epoch}
        stats={data.stats}
        timestamp={data.stats.epochStartDateTime}
        extraStats={showPayloads ? payloadStats(payloads, startSlot, Math.min(currentSlot + 1, endSlot + 1)) : []}
      />

      <div className="mt-6">
        <EpochFinality epochStartDateTime={data.stats.epochStartDateTime} />
      </div>

      {/* Tabbed Content */}
      <div className="mt-8">
        <TabGroup selectedIndex={selectedIndex} onChange={onChange}>
          <ScrollableTabs>
            <Tab>Slots</Tab>
            <Tab>Blocks</Tab>
            <Tab>Validators</Tab>
            <Tab>MEV</Tab>
          </ScrollableTabs>

          {/* At least a viewport tall, so a tab still loading does not shorten the page and lose the scroll position */}
          <TabPanels className="mt-6 min-h-screen">
            {/* Slots Tab */}
            <TabPanel>
              <EpochSlotsTable slots={data.slots} payloads={showPayloads ? payloads : undefined} />
            </TabPanel>

            {/* Blocks Tab */}
            <TabPanel>
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <BlobCountChart
                  data={data.blockProductionTimeSeries.map(d => ({ x: d.slot, value: d.blobCount }))}
                  xAxis={{ name: 'Slot', min: startSlot, max: endSlot }}
                  anchorId="blob-count-chart"
                  relativeSlots={{ epoch }}
                  syncGroup="slot-number"
                />
                <GasUsedChart
                  data={data.blockProductionTimeSeries
                    .filter(d => d.gasUsed !== null)
                    .map(d => ({ x: d.slot, gasUsed: d.gasUsed!, gasLimit: d.gasLimit ?? undefined }))}
                  xAxis={{ name: 'Slot', min: startSlot, max: endSlot }}
                  anchorId="gas-chart"
                  relativeSlots={{ epoch }}
                  syncGroup="slot-number"
                />
                <TransactionCountChart
                  data={data.blockProductionTimeSeries
                    .filter(d => d.transactionCount !== null)
                    .map(d => ({ x: d.slot, value: d.transactionCount! }))}
                  xAxis={{ name: 'Slot', min: startSlot, max: endSlot }}
                  anchorId="transaction-count-chart"
                  relativeSlots={{ epoch }}
                  syncGroup="slot-number"
                />
                <BaseFeeChart
                  data={data.blockProductionTimeSeries
                    .filter(d => d.baseFeePerGas !== null)
                    .map(d => ({ x: d.slot, value: d.baseFeePerGas! }))}
                  xAxis={{ name: 'Slot', min: startSlot, max: endSlot }}
                  anchorId="base-fee-chart"
                  relativeSlots={{ epoch }}
                  syncGroup="slot-number"
                />
                <BlockSizeChart
                  data={data.blockSizeTimeSeries.map(d => ({
                    x: d.slot,
                    consensusSize: d.consensusSize,
                    consensusSizeCompressed: d.consensusSizeCompressed,
                    executionSize: d.executionSize,
                    executionSizeCompressed: d.executionSizeCompressed,
                  }))}
                  xAxis={{ name: 'Slot', min: startSlot, max: endSlot }}
                  anchorId="block-size-chart"
                  relativeSlots={{ epoch }}
                  syncGroup="slot-number"
                />
                <BlockArrivalTimesChart
                  data={data.blockArrivalTimeSeries.map(d => ({
                    x: d.slot,
                    min: d.min,
                    p05: d.p05,
                    p50: d.p50,
                    p90: d.p90,
                    max: d.max,
                  }))}
                  xAxis={{ name: 'Slot', min: startSlot, max: endSlot }}
                  anchorId="block-arrival-times-chart"
                  relativeSlots={{ epoch }}
                  syncGroup="slot-number"
                  attestationDeadlineMs={getSlotDeadlines(getForkForSlot(startSlot, currentNetwork)).attestationMs}
                />
              </div>
            </TabPanel>

            {/* Validators Tab */}
            <TabPanel>
              <TopEntitiesChart
                data={data.missedAttestationsByEntity.map(m => ({ x: m.slot, entity: m.entity, count: m.count }))}
                xAxis={{ name: 'Slot', min: startSlot, max: endSlot }}
                yAxis={{ name: 'Missed' }}
                title="Offline Validators"
                topN={10}
                anchorId="missed-attestations-chart"
                emptyMessage="No offline validators detected in this epoch"
                relativeSlots={{ epoch }}
                syncGroup="slot-number"
              />
            </TabPanel>

            {/* MEV Tab */}
            <TabPanel>
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <MevAdoptionChart
                  data={data.mevTimeSeries
                    .filter(d => data.slots.some(s => s.slot === d.slot && s.status !== 'missed'))
                    .map(d => ({ hasMev: d.hasMev }))}
                  anchorId="mev-adoption-chart"
                />
                <BlockValueChart
                  data={data.mevTimeSeries
                    .filter(d => d.blockValue !== null)
                    .map(d => ({ x: d.slot, value: weiToEth(d.blockValue!) }))}
                  xAxis={{ name: 'Slot', min: startSlot, max: endSlot }}
                  anchorId="block-value-chart"
                  relativeSlots={{ epoch }}
                  syncGroup="slot-number"
                />
                <MevBuilderDistributionChart data={data.mevTimeSeries} anchorId="mev-builder-distribution-chart" />
                <MevRelayDistributionChart data={data.mevTimeSeries} anchorId="mev-relay-distribution-chart" />
              </div>
            </TabPanel>
          </TabPanels>
        </TabGroup>
      </div>
    </Container>
  );
}
