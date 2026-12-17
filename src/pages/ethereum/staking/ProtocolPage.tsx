import type { JSX } from 'react';
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import clsx from 'clsx';

import { Stats } from '@/components/DataDisplay/Stats';
import type { Stat } from '@/components/DataDisplay/Stats/Stats.types';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useNetwork } from '@/hooks/useNetwork';
import { useNow } from '@/hooks/useNow';
import { InspectSection } from '@/pages/ethereum/validators/components';
import { fctLidoExitRequestDailyServiceList } from '@/api/sdk.gen';
import { formatDayLabel } from '@/utils/time';

import { ExitsByOperatorTable } from './components/ExitsByOperatorTable';
import { AprChart, FlowsChart, QueueFlowChart, QueueOpenChart } from './components/StakingCharts';
import { StakingSkeleton } from './components/StakingSkeleton';
import {
  DEFAULT_STAKING_RANGE,
  LIDO_EXIT_SOURCES,
  LIDO_FIRST_EXIT_DAY,
  stakingProtocol,
  type StakingProtocol,
  type StakingRange,
} from './constants';
import { useGates, useProtocolGates, type Gate } from './hooks/useGates';
import { LIDO_EXIT_DAYS, useLidoExits } from './hooks/useLidoExits';
import { useRateUpdates } from './hooks/useRateUpdates';
import { useStakingDays } from './hooks/useStakingDays';
import type { ProtocolViewProps, UnknownProtocolProps } from './ProtocolPage.types';
import {
  completeDays,
  completeRows,
  flowDays,
  formatAge,
  formatApr,
  formatCount,
  formatSignedEth,
  queueDays,
  rateDays,
  summarize,
  rangeOptions,
  rangeStart,
} from './utils/staking';

/** What the page covers, e.g. "rETH exchange rate, yield and flows" */
function description(protocol: StakingProtocol): string {
  const parts = [
    'exchange rate',
    'yield',
    ...(protocol.noFlows ? [] : ['flows']),
    ...(protocol.noQueue ? [] : ['withdrawal queue']),
  ];
  return `${protocol.token} ${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

/** Page for a protocol id the route doesn't know */
function UnknownProtocol({ id }: UnknownProtocolProps): JSX.Element {
  return (
    <Container>
      <Header title="Staking" />
      <Alert
        variant="info"
        title={`No staking protocol called ${id}`}
        description={
          <Link to="/ethereum/staking/overview" className="text-primary hover:underline">
            See every protocol
          </Link>
        }
      />
    </Container>
  );
}

/**
 * One liquid staking protocol: its latest rate, APR and queue, then over the range its 7-day APR with each rate update,
 * the ETH deposited and paid out, and the withdrawal queue. Lido adds exit requests by node operator.
 */
export function ProtocolPage(): JSX.Element {
  const { protocol: id } = useParams({ from: '/ethereum/staking/$protocol' });
  const protocol = stakingProtocol(id);
  return protocol ? <ProtocolView key={protocol.id} protocol={protocol} /> : <UnknownProtocol id={id} />;
}

/** The page for a known protocol */
function ProtocolView({ protocol }: ProtocolViewProps): JSX.Element {
  const navigate = useNavigate();
  const search = useSearch({ from: '/ethereum/staking/$protocol' });
  const range: StakingRange = search.t ?? DEFAULT_STAKING_RANGE;
  const nowMs = useNow(60_000);
  const { currentNetwork } = useNetwork();
  const exitGate: Gate = {
    sources: [...LIDO_EXIT_SOURCES, ['fct_validator_event', currentNetwork?.genesis_time ?? 0]],
    table: 'fct_lido_exit_request_daily',
    list: fctLidoExitRequestDailyServiceList,
    firstDay: LIDO_FIRST_EXIT_DAY,
  };
  const gates = useProtocolGates([protocol], nowMs);
  const exitGates = useGates(protocol.id === 'lido' ? [exitGate] : [], nowMs);
  const gate = gates.states[0] ?? { rates: 'none', flows: 'none' };
  const ratesReady = gate.rates === 'ready';
  const data = useStakingDays(range, nowMs, ratesReady, protocol.id);
  const summary = summarize(protocol, data, gate, nowMs);
  const updates = useRateUpdates(protocol.id, range, nowMs, ratesReady);

  const exitsReady = exitGates.states[0] === 'ready';
  const lidoExits = useLidoExits(nowMs, exitsReady);

  const from = rangeStart(range, nowMs);
  const inRange = (day: string | undefined): boolean => (day ?? '') >= from;
  const rates = completeRows(rateDays(data.rates, protocol.id)).filter(r => inRange(r.day_start_date));
  const flows =
    summary.flows === 'ready' ? completeDays(flowDays(data.flows, protocol.id)).filter(d => inRange(d.day)) : [];
  const queue = summary.queue ? completeDays(queueDays(data.queues, protocol.id)).filter(d => inRange(d.day)) : [];
  const firstDay = rates[0]?.day_start_date;
  const lastDay = rates.at(-1)?.day_start_date;

  const error = gates.error ?? data.error;
  const isLoading = gates.isLoading || data.isLoading;
  const chartHeight = (inModal: boolean): number => (inModal ? 600 : 300);

  const stats: Stat[] = summary.rate
    ? [
        {
          id: 'rate',
          name: `${protocol.rateBase} per ${protocol.rateToken}`,
          value: (summary.rate.share_rate ?? 0).toFixed(4),
        },
        { id: 'apr7', name: '7d APR', value: formatApr(summary.rate.apr_7d) },
        { id: 'apr30', name: '30d APR', value: formatApr(summary.rate.apr_30d) },
        ...(summary.queue
          ? [
              {
                id: 'queue',
                name: `Unfinalized withdrawals, ${protocol.token}`,
                value: formatCount(Math.round(summary.queue.openAmount)),
              },
              { id: 'requests', name: 'Unfinalized requests', value: formatCount(summary.queue.openRequests) },
              {
                id: 'oldest',
                name: 'Oldest unfinalized request',
                value: summary.queue.oldestOpen ? formatAge(summary.queue.oldestOpen, nowMs) : '-',
              },
            ]
          : []),
        ...(summary.netFlow !== null
          ? [{ id: 'net', name: 'Net ETH flow, 30d', value: formatSignedEth(summary.netFlow) }]
          : []),
      ]
    : [];

  return (
    <Container>
      <Header title={protocol.name} description={description(protocol)} />

      {error && <Alert variant="error" title={`Could not load ${protocol.name}`} description={error.message} />}
      {!error && isLoading && <StakingSkeleton />}
      {!error && !isLoading && !summary.rate && (
        <Alert
          variant="info"
          title={
            summary.rates === 'indexing'
              ? `${protocol.name} history is still being indexed`
              : `No ${protocol.name} data for this network`
          }
          description={summary.rates === 'indexing' ? 'This page fills in once it is complete.' : undefined}
        />
      )}

      {!error && !isLoading && summary.rate && (
        <div className="flex flex-col gap-10">
          <InspectSection title="Latest" meta={formatDayLabel(summary.rate.day_start_date ?? '')}>
            <Stats stats={stats} gridClassName="grid grid-cols-2 md:grid-cols-4" />
            <p className="text-sm text-muted">
              Validators and stake share are on the{' '}
              <Link
                to="/ethereum/entities/$entity"
                params={{ entity: protocol.entity }}
                className="text-primary hover:underline"
              >
                {protocol.entityName} entity page
              </Link>
              .
            </p>
          </InspectSection>

          <InspectSection
            title="History"
            meta={firstDay && lastDay ? `${formatDayLabel(firstDay)} to ${formatDayLabel(lastDay)}` : undefined}
            actions={
              <SegmentedControl
                options={rangeOptions(range, data.isPlaceholderData)}
                value={range}
                onChange={value =>
                  navigate({
                    to: '/ethereum/staking/$protocol',
                    params: { protocol: protocol.id },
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
              className={clsx('flex flex-col gap-4 transition-opacity', data.isPlaceholderData && 'opacity-60')}
              aria-busy={data.isPlaceholderData}
            >
              <PopoutCard title="7-day APR" anchorId="apr" modalSize="full">
                {({ inModal }) => (
                  <>
                    <AprChart
                      lines={[{ id: protocol.id, name: '7-day APR', days: rates }]}
                      updates={updates.updates}
                      height={chartHeight(inModal)}
                    />
                    {updates.error && <p className="text-sm text-muted">Could not load the rate updates.</p>}
                  </>
                )}
              </PopoutCard>

              {flows.length > 0 && (
                <PopoutCard
                  title="ETH deposited and paid out"
                  subtitle={`Per day. ${protocol.paidOut ?? ''}`}
                  anchorId="flows"
                  modalSize="full"
                >
                  {({ inModal }) => <FlowsChart days={flows} height={chartHeight(inModal)} />}
                </PopoutCard>
              )}

              {queue.length > 0 ? (
                <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
                  <PopoutCard
                    title="Withdrawals requested and finalized"
                    subtitle={`${protocol.token} per day`}
                    anchorId="queue-flow"
                    modalSize="full"
                  >
                    {({ inModal }) => (
                      <QueueFlowChart days={queue} token={protocol.token} height={chartHeight(inModal)} />
                    )}
                  </PopoutCard>
                  <PopoutCard
                    title="Unfinalized withdrawals"
                    subtitle="At the end of each day, and the oldest request's age"
                    anchorId="queue"
                    modalSize="full"
                  >
                    {({ inModal }) => (
                      <QueueOpenChart days={queue} token={protocol.token} height={chartHeight(inModal)} />
                    )}
                  </PopoutCard>
                </div>
              ) : summary.flows === 'indexing' ? (
                <p className="text-sm text-muted">
                  {protocol.noQueue ? 'Flows appear' : 'Flows and the withdrawal queue appear'} once their history is
                  indexed.
                </p>
              ) : (
                (protocol.noQueue || protocol.noFlows) && (
                  <p className="text-sm text-muted">{protocol.noFlows ?? protocol.noQueue?.reason}</p>
                )
              )}
            </div>
          </InspectSection>

          {exitsReady && (lidoExits.isLoading || lidoExits.error || lidoExits.operators.length > 0) && (
            <InspectSection
              title="Exit requests by node operator"
              anchorId="exits"
              meta={`Last ${LIDO_EXIT_DAYS} days`}
              note="Time to exit runs from Lido's first request for a validator to the slot its exit started"
            >
              {lidoExits.error && (
                <Alert variant="error" title="Could not load exit requests" description={lidoExits.error.message} />
              )}
              {!lidoExits.error && lidoExits.isLoading && (
                <LoadingContainer className="h-96 w-full rounded-sm" shimmer={false} />
              )}
              {!lidoExits.error && !lidoExits.isLoading && <ExitsByOperatorTable operators={lidoExits.operators} />}
            </InspectSection>
          )}
        </div>
      )}
    </Container>
  );
}
