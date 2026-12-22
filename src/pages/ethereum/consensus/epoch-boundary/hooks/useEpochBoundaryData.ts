import { useMemo } from 'react';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type {
  FctBlockFirstSeenBySlotInEpochDaily,
  FctBlockImportBySlotInEpochDaily,
  FctBlockPayloadFirstSeenBySlotInEpochDaily,
  FctBlockProposerByEntity,
  FctSlotPayloadOutcome,
  IntSlotProposerClient,
} from '@/api/types.gen';
import {
  fctBlockFirstSeenBySlotInEpochDailyServiceList,
  fctBlockImportBySlotInEpochDailyServiceList,
  fctBlockPayloadFirstSeenBySlotInEpochDailyServiceList,
  fctBlockProposerByEntityServiceList,
  fctSlotPayloadOutcomeByClientDailyServiceList,
  fctSlotPayloadOutcomeByClientEntityDailyServiceList,
  fctSlotPayloadOutcomeByEntityDailyServiceList,
  fctSlotPayloadOutcomeBySlotInEpochDailyServiceList,
  fctSlotPayloadOutcomeServiceList,
  intSlotProposerClientServiceList,
} from '@/api/sdk.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { glamsterdamActivation } from '@/utils/glamsterdam';
import { completeUtcDays } from '@/utils/time';
import {
  CLIENT_ENTITY_TABLE,
  CLIENT_TABLE,
  ENTITY_TABLE,
  FIRST_SEEN_TABLE,
  IMPORT_TABLE,
  OUTCOME_TABLE,
  PAGE_SIZE,
  PAYLOAD_SEEN_TABLE,
  PROPOSER_CLIENT_TABLE,
  PROPOSER_TABLE,
  SLOT_TABLE,
  TABLE_ROWS,
} from '@/pages/ethereum/consensus/epoch-boundary/constants';
import {
  newestBySlot,
  onSide,
  operatorOutcomes,
  splitForkDay,
  topOperatorByClient,
  type ForkDay,
  type ForkSide,
  type OutcomeRow,
} from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

const DAY_SECONDS = 86_400;
const SIDES: ForkSide[] = ['since', 'before'];

export interface EpochBoundaryData {
  /** The complete UTC days of the window, oldest first */
  days: string[];
  /** The day of the Gloas fork, split at the fork, when the window holds it */
  fork: ForkDay | undefined;
  outcomes: OutcomeRow[];
  firstSeen: FctBlockFirstSeenBySlotInEpochDaily[];
  /** Every operator's slot-0 rows, and slots 2–31 of the operators either side of the fork lists */
  operatorRows: OutcomeRow[];
  /** Import times on Xatu's nodes, one row per slot group, receiving client and day */
  imports: FctBlockImportBySlotInEpochDaily[];
  /** Payload envelope first-seen times, one row per slot group and day */
  payloads: FctBlockPayloadFirstSeenBySlotInEpochDaily[];
  isLoading: boolean;
  error: Error | null;
  /** Slots 2–31 of the listed operators load after their slot 0 */
  operatorsLoading: boolean;
  /** The timing rollups load apart, so their failure leaves the rest of the page up */
  timingLoading: boolean;
  timingError: Error | null;
  /** Approximate per-client rows at slot 0 and slots 2–31, one per client, client source and day */
  clientRows: OutcomeRow[];
  /** Per client and operator: every slot-0 row, and slots 2–31 of each client's largest failing operator */
  clientOperatorRows: OutcomeRow[];
  /** The per-client rollups load apart too */
  clientLoading: boolean;
  clientError: Error | null;
}

type PageReader = Parameters<typeof fetchAllPages>[0];

/** Every page of a table for one window of the current network */
function useRows<T>(
  table: string,
  service: PageReader,
  query: Record<string, unknown>,
  enabled = true
): UseQueryResult<T[]> {
  const network = useNetwork().currentNetwork?.name;
  return useQuery({
    queryKey: ['epoch-boundary', network, table, query],
    queryFn: ({ signal }) => fetchAllPages<T>(service, { query: { ...query, page_size: PAGE_SIZE } }, table, signal),
    enabled: enabled && !!network,
  });
}

/** Entity rollup rows keyed by the operator alone */
const byOperator = (rows: OutcomeRow[] | undefined): OutcomeRow[] =>
  (rows ?? []).map(r => ({ ...r, organisation: r.operator_organisation }));

/**
 * Reads the epoch boundary rollups for the window's complete UTC days: outcomes at each slot position, first-seen and
 * import times by slot group, and slot 0 against slots 2–31 per operator and per client. The rollups count whole days,
 * so when the window holds the Gloas fork, that day's slots are read one by one to tell its two sides apart.
 */
export function useEpochBoundaryData(windowDays: number): EpochBoundaryData {
  const { currentNetwork } = useNetwork();
  const days = useMemo(() => completeUtcDays(windowDays), [windowDays]);
  const dayFilter = { day_start_date_in_values: days.join(',') };

  const activation = useMemo(() => glamsterdamActivation(currentNetwork), [currentNetwork]);
  const forkDay = activation && days.includes(activation.day) ? activation.day : undefined;
  const forkDayStart = forkDay ? Date.parse(`${forkDay}T00:00:00Z`) / 1000 : 0;
  const forkSlots = {
    slot_start_date_time_gte: forkDayStart,
    slot_start_date_time_lt: forkDayStart + DAY_SECONDS,
    order_by: 'slot_start_date_time asc',
  };
  const slots = useRows<FctSlotPayloadOutcome>(SLOT_TABLE, fctSlotPayloadOutcomeServiceList, forkSlots, !!forkDay);
  const proposers = useRows<FctBlockProposerByEntity>(
    PROPOSER_TABLE,
    fctBlockProposerByEntityServiceList,
    forkSlots,
    !!forkDay
  );
  const proposerClients = useRows<IntSlotProposerClient>(
    PROPOSER_CLIENT_TABLE,
    intSlotProposerClientServiceList,
    forkSlots,
    !!forkDay
  );
  const fork = useMemo(() => {
    if (!forkDay || !activation || !slots.data || !proposers.data) return undefined;
    const operators = newestBySlot(proposers.data);
    const clients = newestBySlot(proposerClients.data ?? []);
    return splitForkDay(forkDay, activation.timestamp, [...newestBySlot(slots.data).values()], slot => ({
      operator: operators.get(slot)?.operator_organisation,
      client: clients.get(slot)?.consensus_client,
      clientSource: clients.get(slot)?.client_source,
    }));
  }, [forkDay, activation, slots.data, proposers.data, proposerClients.data]);
  const forkPending = !!forkDay && (slots.isLoading || proposers.isLoading);

  const outcomes = useRows<OutcomeRow>(OUTCOME_TABLE, fctSlotPayloadOutcomeBySlotInEpochDailyServiceList, {
    ...dayFilter,
    order_by: 'day_start_date asc, slot_in_epoch asc',
  });
  const firstSeen = useRows<FctBlockFirstSeenBySlotInEpochDaily>(
    FIRST_SEEN_TABLE,
    fctBlockFirstSeenBySlotInEpochDailyServiceList,
    { ...dayFilter, order_by: 'day_start_date asc, slot_in_epoch_group asc, proposal_status asc' }
  );
  const imports = useRows<FctBlockImportBySlotInEpochDaily>(IMPORT_TABLE, fctBlockImportBySlotInEpochDailyServiceList, {
    ...dayFilter,
    observation_count_gt: 0,
    order_by: 'day_start_date asc, slot_in_epoch_group asc, consensus_client asc',
  });
  const payloads = useRows<FctBlockPayloadFirstSeenBySlotInEpochDaily>(
    PAYLOAD_SEEN_TABLE,
    fctBlockPayloadFirstSeenBySlotInEpochDailyServiceList,
    { ...dayFilter, order_by: 'day_start_date asc, slot_in_epoch_group asc' }
  );

  // Slot 0 has a few hundred proposals a day, so every operator's slot-0 rows are small. Slots 2–31 are read only for
  // the operators listed on either side of the fork.
  const operatorQuery = {
    ...dayFilter,
    slot_count_gt: 0,
    order_by: 'day_start_date asc, organisation asc, operator_organisation asc',
  };
  const operatorSlot0 = useRows<OutcomeRow>(ENTITY_TABLE, fctSlotPayloadOutcomeByEntityDailyServiceList, {
    ...operatorQuery,
    slot_in_epoch_group_eq: '0',
  });
  const listedOperators = useMemo(() => {
    if (!operatorSlot0.data || forkPending) return [];
    return [
      ...new Set(
        SIDES.flatMap(side =>
          operatorOutcomes(onSide(operatorSlot0.data, fork, side))
            .slice(0, TABLE_ROWS)
            .map(o => o.operator)
        )
      ),
    ].sort();
  }, [operatorSlot0.data, fork, forkPending]);
  const operatorRest = useRows<OutcomeRow>(
    ENTITY_TABLE,
    fctSlotPayloadOutcomeByEntityDailyServiceList,
    { ...operatorQuery, slot_in_epoch_group_eq: '2-31', operator_organisation_in_values: listedOperators.join(',') },
    listedOperators.length > 0
  );
  const operatorRows = useMemo(
    () => byOperator([...(operatorSlot0.data ?? []), ...(operatorRest.data ?? [])]),
    [operatorSlot0.data, operatorRest.data]
  );

  const clients = useRows<OutcomeRow>(CLIENT_TABLE, fctSlotPayloadOutcomeByClientDailyServiceList, {
    ...dayFilter,
    slot_in_epoch_group_in_values: '0,2-31',
    slot_count_gt: 0,
    order_by: 'day_start_date asc, slot_in_epoch_group asc, consensus_client asc, client_source asc',
  });
  // Like the operator table: every slot-0 row, then slots 2–31 only for each client's largest failing operator
  const clientOperatorQuery = {
    ...dayFilter,
    slot_count_gt: 0,
    order_by: 'day_start_date asc, consensus_client asc, operator_organisation asc',
  };
  const clientSlot0 = useRows<OutcomeRow>(CLIENT_ENTITY_TABLE, fctSlotPayloadOutcomeByClientEntityDailyServiceList, {
    ...clientOperatorQuery,
    slot_in_epoch_group_eq: '0',
  });
  const clientForkPending = forkPending || (!!forkDay && proposerClients.isLoading);
  const clientOperators = useMemo(() => {
    if (!clientSlot0.data || clientForkPending) return [];
    return [
      ...new Set(
        SIDES.flatMap(side =>
          [...topOperatorByClient(onSide(clientSlot0.data, fork, side)).values()].map(top => top.operator)
        )
      ),
    ].sort();
  }, [clientSlot0.data, fork, clientForkPending]);
  const clientRest = useRows<OutcomeRow>(
    CLIENT_ENTITY_TABLE,
    fctSlotPayloadOutcomeByClientEntityDailyServiceList,
    {
      ...clientOperatorQuery,
      slot_in_epoch_group_eq: '2-31',
      operator_organisation_in_values: clientOperators.join(','),
    },
    clientOperators.length > 0
  );
  const clientOperatorRows = useMemo(
    () => [...(clientSlot0.data ?? []), ...(clientRest.data ?? [])],
    [clientSlot0.data, clientRest.data]
  );

  return {
    days,
    fork,
    outcomes: outcomes.data ?? [],
    firstSeen: firstSeen.data ?? [],
    operatorRows,
    imports: imports.data ?? [],
    payloads: payloads.data ?? [],
    isLoading: outcomes.isLoading || firstSeen.isLoading || operatorSlot0.isLoading || forkPending,
    error:
      outcomes.error ?? firstSeen.error ?? operatorSlot0.error ?? operatorRest.error ?? slots.error ?? proposers.error,
    operatorsLoading: operatorRest.isLoading,
    timingLoading: imports.isLoading || payloads.isLoading,
    timingError: imports.error ?? payloads.error,
    clientRows: clients.data ?? [],
    clientOperatorRows,
    clientLoading: clients.isLoading || clientSlot0.isLoading || clientRest.isLoading || clientForkPending,
    clientError: clients.error ?? clientSlot0.error ?? clientRest.error ?? proposerClients.error,
  };
}
