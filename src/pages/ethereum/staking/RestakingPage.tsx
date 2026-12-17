import type { JSX } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import { Stats } from '@/components/DataDisplay/Stats';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { fctEigenlayerDailyServiceList } from '@/api/sdk.gen';
import { useNow } from '@/hooks/useNow';
import { InspectSection } from '@/pages/ethereum/validators/components';
import { getDataVizColors } from '@/utils';
import { currentUtcDate, formatDayLabel } from '@/utils/time';
import { fitAxis } from '@/utils/axis';

import { OperatorsTable, SlashingsTable } from './components/RestakingTables';
import { StakingSkeleton } from './components/StakingSkeleton';
import {
  EIGENLAYER_FIRST_DAY,
  EIGENLAYER_SOURCES,
  EIGENLAYER_START_BLOCK,
  STAKING_RANGE_OPTIONS,
  type StakingRange,
} from './constants';
import { useGates } from './hooks/useGates';
import { useRestaking } from './hooks/useRestaking';
import { BALANCE_CHANGE_DAYS, balanceChange, isCurrent, slashingEvents } from './utils/restaking';
import { completeRows, daySeconds, formatCount, formatSignedEth, rangeStart } from './utils/staking';

const GWEI_PER_ETH = 1e9;

/**
 * EigenLayer restaking: restaked validators, the balance their pods have proven, delegated stakers and operators on
 * the latest day, restaked validators per day over the range (all of it by default), every operator, and any
 * slashings.
 */
export function RestakingPage(): JSX.Element {
  const navigate = useNavigate();
  const search = useSearch({ from: '/ethereum/staking/restaking' });
  const range: StakingRange = search.t ?? 'all';
  const nowMs = useNow(60_000);
  const today = currentUtcDate(nowMs);
  const gates = useGates(
    [
      {
        sources: EIGENLAYER_SOURCES.map(table => [table, EIGENLAYER_START_BLOCK] as [string, number]),
        table: 'fct_eigenlayer_daily',
        list: fctEigenlayerDailyServiceList,
        filter: { pod_count_gt: 0 },
        firstDay: EIGENLAYER_FIRST_DAY,
      },
    ],
    nowMs
  );
  const gate = gates.states[0] ?? 'none';
  const complete = gate === 'ready';
  const started = gate === 'indexing';
  const restaking = useRestaking(nowMs, complete);
  const { DATA_COLORS } = getDataVizColors();

  const allDays = completeRows(restaking.days).filter(d => (d.day_start_date ?? '') >= EIGENLAYER_FIRST_DAY);
  const stale = !isCurrent(restaking.days, nowMs);
  const latest = allDays.at(-1);
  const from = rangeStart(range, nowMs);
  const days = allDays.filter(d => (d.day_start_date ?? '') >= from);
  const first = days[0]?.day_start_date;
  const change = balanceChange(allDays);
  const validators = days.map(d => d.restaked_validator_count ?? 0);
  const validatorAxis = fitAxis(Math.min(...validators), Math.max(...validators), 1);
  const slashings = slashingEvents(restaking.slashings);
  const operators = [...restaking.operators].sort(
    (a, b) =>
      (b.restaked_validator_count ?? 0) - (a.restaked_validator_count ?? 0) ||
      (b.delegated_staker_count ?? 0) - (a.delegated_staker_count ?? 0)
  );
  const isLoading = gates.isLoading || restaking.isLoading;
  const error = gates.error ?? restaking.error;

  return (
    <Container>
      <Header title="Restaking" description="Validators restaked through EigenLayer, its operators and slashings" />

      {error && <Alert variant="error" title="Could not load restaking data" description={error.message} />}
      {!error && isLoading && <StakingSkeleton />}
      {!error && !isLoading && !complete && (
        <Alert
          variant="info"
          title={started ? 'EigenLayer history is still being indexed' : 'No restaking data for this network'}
          description={
            started ? 'Totals appear once it covers everything from EigenLayer\u2019s launch to now.' : undefined
          }
        />
      )}
      {!error && !isLoading && complete && !latest && (
        <Alert variant="info" title="No restaking data for this network" />
      )}

      {!error && !isLoading && complete && latest && (
        <div className="flex flex-col gap-10">
          {stale ? (
            <Alert
              variant="info"
              title="Restaking totals are still being indexed"
              description="The daily totals appear once they reach today."
            />
          ) : (
            <>
              <InspectSection title="Latest" meta={formatDayLabel(latest.day_start_date ?? today)}>
                <Stats
                  gridClassName="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5"
                  stats={[
                    {
                      id: 'validators',
                      name: 'Restaked validators',
                      value: formatCount(latest.restaked_validator_count),
                    },
                    {
                      id: 'balance',
                      name: 'Proven balance',
                      value: `${((latest.restaked_balance_gwei ?? 0) / GWEI_PER_ETH / 1e6).toFixed(2)}M ETH`,
                      ...(change === null
                        ? {}
                        : {
                            delta: {
                              value: `${formatSignedEth(change)} in ${BALANCE_CHANGE_DAYS}d`,
                              type: 'neutral' as const,
                            },
                          }),
                      subtitle: 'Pods prove it at checkpoints, so it trails the beacon chain',
                    },
                    { id: 'pods', name: 'EigenPods', value: formatCount(latest.pod_count) },
                    { id: 'stakers', name: 'Delegated stakers', value: formatCount(latest.delegated_staker_count) },
                    { id: 'operators', name: 'Registered operators', value: formatCount(latest.operator_count) },
                  ]}
                />
              </InspectSection>

              <InspectSection
                title="History"
                meta={
                  first ? `${formatDayLabel(first)} to ${formatDayLabel(latest.day_start_date ?? today)}` : undefined
                }
                actions={
                  <SegmentedControl
                    options={STAKING_RANGE_OPTIONS}
                    value={range}
                    onChange={value =>
                      navigate({
                        to: '/ethereum/staking/restaking',
                        search: { t: value },
                        replace: true,
                        resetScroll: false,
                      })
                    }
                    ariaLabel="Time range"
                  />
                }
              >
                <PopoutCard
                  title="Restaked validators"
                  subtitle="At the end of each day"
                  anchorId="restaked"
                  modalSize="full"
                >
                  {({ inModal }) => (
                    <MultiLineChart
                      series={[
                        {
                          name: 'Restaked validators',
                          data: days.map((d): [number, number] => [
                            daySeconds(d.day_start_date ?? ''),
                            d.restaked_validator_count ?? 0,
                          ]),
                          color: DATA_COLORS.blue,
                          showSymbol: false,
                        },
                      ]}
                      xAxis={{
                        type: 'time',
                        min: daySeconds(first ?? today),
                        max: daySeconds(latest.day_start_date ?? today),
                      }}
                      yAxis={{ name: 'Validators', min: validatorAxis?.min, max: validatorAxis?.max }}
                      height={inModal ? 600 : 320}
                      endLabels={false}
                    />
                  )}
                </PopoutCard>
              </InspectSection>
            </>
          )}

          <InspectSection title="Operators" meta="Now">
            <OperatorsTable operators={operators} />
          </InspectSection>

          {slashings.length > 0 && (
            <InspectSection title="Operator slashings" meta="Since EigenLayer launched">
              <SlashingsTable slashings={slashings} />
            </InspectSection>
          )}
        </div>
      )}
    </Container>
  );
}
