import type { JSX } from 'react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import clsx from 'clsx';

import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useNow } from '@/hooks/useNow';
import { InspectSection } from '@/pages/ethereum/validators/components';
import { formatDayLabel } from '@/utils/time';

import { ProtocolsTable } from './components/ProtocolsTable';
import { AprChart, NetFlowChart } from './components/StakingCharts';
import { StakingSkeleton } from './components/StakingSkeleton';
import { DEFAULT_STAKING_RANGE, STAKING_PROTOCOLS, type StakingRange } from './constants';
import { useProtocolGates } from './hooks/useGates';
import { useStakingDays } from './hooks/useStakingDays';
import {
  completeDays,
  completeRows,
  flowDays,
  rangeOptions,
  rangeStart,
  rateDays,
  summarize,
  TRAILING_DAYS,
} from './utils/staking';

/**
 * Liquid staking protocols side by side: each one's latest exchange rate, APR, withdrawal queue and net flow, then
 * 7-day APR and net ETH flow per day over the range.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate();
  const search = useSearch({ from: '/ethereum/staking/overview' });
  const range: StakingRange = search.t ?? DEFAULT_STAKING_RANGE;
  const nowMs = useNow(60_000);
  const gates = useProtocolGates(STAKING_PROTOCOLS, nowMs);
  const data = useStakingDays(
    range,
    nowMs,
    gates.states.some(g => g.rates === 'ready')
  );

  const summaries = STAKING_PROTOCOLS.map((p, i) =>
    summarize(p, data, gates.states[i] ?? { rates: 'none', flows: 'none' }, nowMs)
  );
  const anyReady = summaries.some(s => s.rate);
  const indexing = summaries.some(s => s.rates === 'indexing' || s.flows === 'indexing');
  const shown = summaries.filter(s => s.rate || s.rates === 'indexing');
  const from = rangeStart(range, nowMs);
  const aprLines = summaries
    .filter(s => s.rates === 'ready')
    .map(s => ({
      id: s.protocol.id,
      name: s.protocol.name,
      days: completeRows(rateDays(data.rates, s.protocol.id)).filter(r => (r.day_start_date ?? '') >= from),
    }));
  const flowProtocols = summaries
    .filter(s => s.flows === 'ready')
    .map(s => ({ id: s.protocol.id, name: s.protocol.name, days: completeDays(flowDays(data.flows, s.protocol.id)) }));
  const chartDays = [
    ...aprLines.flatMap(l => l.days.map(d => d.day_start_date ?? '')),
    ...flowProtocols.flatMap(p => p.days.map(d => d.day)).filter(day => day >= from),
  ].sort();
  const trailing = range !== '30d';
  const first = chartDays[0];
  const last = chartDays.at(-1);

  const error = gates.error ?? data.error;
  const isLoading = gates.isLoading || data.isLoading;

  return (
    <Container>
      <Header
        title="Staking"
        description="Exchange rate, yield, withdrawal queue and flows of each liquid staking protocol"
      />

      {error && <Alert variant="error" title="Could not load staking data" description={error.message} />}
      {!error && isLoading && <StakingSkeleton />}
      {!error && !isLoading && !anyReady && (
        <Alert
          variant="info"
          title={
            indexing ? 'Staking protocol history is still being indexed' : 'No staking protocol data for this network'
          }
          description={indexing ? 'Each protocol appears once its history is complete.' : undefined}
        />
      )}

      {!error && !isLoading && anyReady && (
        <div className="flex flex-col gap-10">
          <InspectSection title="Protocols" meta="Latest">
            <ProtocolsTable summaries={shown} nowMs={nowMs} />
            {indexing && (
              <p className="text-sm text-muted">Figures marked Indexing appear once their history is complete.</p>
            )}
            <p className="text-sm text-muted">
              APR comes from each token&apos;s exchange rate, net of protocol fees. Validators and stake share are on{' '}
              <Link to="/ethereum/entities" className="text-primary hover:underline">
                Entities
              </Link>
              .
            </p>
          </InspectSection>

          <InspectSection
            title="History"
            meta={first && last ? `${formatDayLabel(first)} to ${formatDayLabel(last)}` : undefined}
            actions={
              <SegmentedControl
                options={rangeOptions(range, data.isPlaceholderData)}
                value={range}
                onChange={value =>
                  navigate({
                    to: '/ethereum/staking/overview',
                    search: { t: value },
                    replace: true,
                    resetScroll: false,
                  })
                }
                ariaLabel="Time range"
              />
            }
          >
            <div
              className={clsx(
                'grid gap-4 transition-opacity *:min-w-0 xl:grid-cols-2',
                data.isPlaceholderData && 'opacity-60'
              )}
              aria-busy={data.isPlaceholderData}
            >
              <PopoutCard title="7-day APR" subtitle="Daily, by protocol" anchorId="apr" modalSize="full">
                {({ inModal }) => <AprChart lines={aprLines} height={inModal ? 600 : 320} />}
              </PopoutCard>
              {flowProtocols.length > 0 && (
                <PopoutCard
                  title="Net ETH flow"
                  subtitle={`ETH deposited minus ETH paid out, ${trailing ? `summed over the trailing ${TRAILING_DAYS} days` : 'per day'}. ether.fi's deposits include stETH, which Lido counted already`}
                  anchorId="net-flow"
                  modalSize="full"
                >
                  {({ inModal }) => (
                    <NetFlowChart
                      protocols={flowProtocols}
                      trailing={trailing}
                      from={from}
                      height={inModal ? 600 : 320}
                    />
                  )}
                </PopoutCard>
              )}
            </div>
          </InspectSection>
        </div>
      )}
    </Container>
  );
}
