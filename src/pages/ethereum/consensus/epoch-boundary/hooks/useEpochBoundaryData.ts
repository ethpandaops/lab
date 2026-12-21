import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type {
  FctBlockFirstSeenBySlotInEpochDaily,
  FctBlockImportBySlotInEpochDaily,
  FctBlockPayloadFirstSeenBySlotInEpochDaily,
  FctSlotPayloadOutcomeByClientDaily,
  FctSlotPayloadOutcomeByClientEntityDaily,
  FctSlotPayloadOutcomeByEntityDaily,
  FctSlotPayloadOutcomeBySlotInEpochDaily,
} from '@/api/types.gen';
import {
  fctBlockFirstSeenBySlotInEpochDailyServiceList,
  fctBlockImportBySlotInEpochDailyServiceList,
  fctBlockPayloadFirstSeenBySlotInEpochDailyServiceList,
  fctSlotPayloadOutcomeByClientDailyServiceList,
  fctSlotPayloadOutcomeByClientEntityDailyServiceList,
  fctSlotPayloadOutcomeByEntityDailyServiceList,
  fctSlotPayloadOutcomeBySlotInEpochDailyServiceList,
} from '@/api/sdk.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { fetchAllPages } from '@/utils/api-pagination';
import { completeUtcDays } from '@/utils/time';
import {
  CLIENT_ENTITY_TABLE,
  CLIENT_TABLE,
  ENTITY_ROWS,
  ENTITY_TABLE,
  FIRST_SEEN_TABLE,
  IMPORT_TABLE,
  OUTCOME_TABLE,
  PAGE_SIZE,
  PAYLOAD_SEEN_TABLE,
} from '@/pages/ethereum/consensus/epoch-boundary/constants';
import {
  entityOutcomes,
  failures,
  topOperatorByClient,
  type ClientTopOperator,
  type EntityOutcomes,
} from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

export interface EpochBoundaryData {
  /** The complete UTC days of the window, oldest first */
  days: string[];
  outcomes: FctSlotPayloadOutcomeBySlotInEpochDaily[];
  firstSeen: FctBlockFirstSeenBySlotInEpochDaily[];
  /** The entities with the most slot-0 failures, and the unattributed proposers, with their slot 0 and slots 2–31 counts */
  entities: EntityOutcomes[];
  /** The daily rows behind `entities`, one per operator organisation, slot group and day */
  entityRows: FctSlotPayloadOutcomeByEntityDaily[];
  /** Import times on Xatu's nodes, one row per slot group, receiving client and day */
  imports: FctBlockImportBySlotInEpochDaily[];
  /** Payload envelope first-seen times, one row per slot group and day */
  payloads: FctBlockPayloadFirstSeenBySlotInEpochDaily[];
  isLoading: boolean;
  error: Error | null;
  /** The timing rollups load apart, so their failure leaves the rest of the page up */
  timingLoading: boolean;
  timingError: Error | null;
  /** Approximate per-client rows at slot 0 and slots 2–31, one per client, client source and day */
  clientRows: FctSlotPayloadOutcomeByClientDaily[];
  /** Per client, the operator with the most slot-0 failures and its own slot 0 and slots 2–31 counts */
  clientTopOperators: Map<string, ClientTopOperator>;
  /** The per-client rollups load apart too */
  clientLoading: boolean;
  clientError: Error | null;
}

/** Operator organisations with the most slot-0 failures, and the unattributed ones */
function topOperators(rows: FctSlotPayloadOutcomeByEntityDaily[]): string[] {
  const byOperator = new Map<string, number>();
  for (const e of entityOutcomes(rows)) {
    byOperator.set(e.operatorOrganisation, (byOperator.get(e.operatorOrganisation) ?? 0) + failures(e.slot0));
  }
  const named = [...byOperator]
    .filter(([operator, n]) => operator !== 'unknown' && n > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, ENTITY_ROWS)
    .map(([operator]) => operator);
  return [...named, 'unknown'];
}

/** Sums organisation rows into one row per operator organisation, the entity the page names */
function byOperator(rows: FctSlotPayloadOutcomeByEntityDaily[]): FctSlotPayloadOutcomeByEntityDaily[] {
  return rows.map(r => ({ ...r, organisation: r.operator_organisation }));
}

/**
 * Reads the epoch boundary rollups for the window's complete UTC days: outcomes at each slot position, first-seen and
 * import times by slot group, and slot 0 against slots 2–31 for the entities with the most slot-0 failures.
 */
export function useEpochBoundaryData(windowDays: number): EpochBoundaryData {
  const { currentNetwork } = useNetwork();
  const days = useMemo(() => completeUtcDays(windowDays), [windowDays]);
  const dayFilter = days.join(',');
  const network = currentNetwork?.name;
  const sameNetwork = <T>(previous: T | undefined, previousQuery?: { queryKey: readonly unknown[] }): T | undefined =>
    previousQuery?.queryKey[1] === network ? previous : undefined;

  const outcomes = useQuery({
    queryKey: ['epoch-boundary', network, OUTCOME_TABLE, dayFilter],
    queryFn: ({ signal }) =>
      fetchAllPages<FctSlotPayloadOutcomeBySlotInEpochDaily>(
        fctSlotPayloadOutcomeBySlotInEpochDailyServiceList,
        {
          query: {
            day_start_date_in_values: dayFilter,
            page_size: PAGE_SIZE,
            order_by: 'day_start_date asc, slot_in_epoch asc',
          },
        },
        OUTCOME_TABLE,
        signal
      ),
    enabled: !!network,
    placeholderData: sameNetwork,
  });

  const firstSeen = useQuery({
    queryKey: ['epoch-boundary', network, FIRST_SEEN_TABLE, dayFilter],
    queryFn: ({ signal }) =>
      fetchAllPages<FctBlockFirstSeenBySlotInEpochDaily>(
        fctBlockFirstSeenBySlotInEpochDailyServiceList,
        {
          query: {
            day_start_date_in_values: dayFilter,
            page_size: PAGE_SIZE,
            order_by: 'day_start_date asc, slot_in_epoch_group asc, proposal_status asc',
          },
        },
        FIRST_SEEN_TABLE,
        signal
      ),
    enabled: !!network,
    placeholderData: sameNetwork,
  });

  const imports = useQuery({
    queryKey: ['epoch-boundary', network, IMPORT_TABLE, dayFilter],
    queryFn: ({ signal }) =>
      fetchAllPages<FctBlockImportBySlotInEpochDaily>(
        fctBlockImportBySlotInEpochDailyServiceList,
        {
          query: {
            day_start_date_in_values: dayFilter,
            observation_count_gt: 0,
            page_size: PAGE_SIZE,
            order_by: 'day_start_date asc, slot_in_epoch_group asc, consensus_client asc',
          },
        },
        IMPORT_TABLE,
        signal
      ),
    enabled: !!network,
    placeholderData: sameNetwork,
  });

  const payloads = useQuery({
    queryKey: ['epoch-boundary', network, PAYLOAD_SEEN_TABLE, dayFilter],
    queryFn: ({ signal }) =>
      fetchAllPages<FctBlockPayloadFirstSeenBySlotInEpochDaily>(
        fctBlockPayloadFirstSeenBySlotInEpochDailyServiceList,
        {
          query: {
            day_start_date_in_values: dayFilter,
            page_size: PAGE_SIZE,
            order_by: 'day_start_date asc, slot_in_epoch_group asc',
          },
        },
        PAYLOAD_SEEN_TABLE,
        signal
      ),
    enabled: !!network,
    placeholderData: sameNetwork,
  });

  const clients = useQuery({
    queryKey: ['epoch-boundary', network, CLIENT_TABLE, dayFilter],
    queryFn: ({ signal }) =>
      fetchAllPages<FctSlotPayloadOutcomeByClientDaily>(
        fctSlotPayloadOutcomeByClientDailyServiceList,
        {
          query: {
            day_start_date_in_values: dayFilter,
            slot_in_epoch_group_in_values: '0,2-31',
            slot_count_gt: 0,
            page_size: PAGE_SIZE,
            order_by: 'day_start_date asc, slot_in_epoch_group asc, consensus_client asc, client_source asc',
          },
        },
        CLIENT_TABLE,
        signal
      ),
    enabled: !!network,
    placeholderData: sameNetwork,
  });

  // Like the entity table: every slot-0 row, then slots 2–31 only for each client's largest failing operator
  const clientSlot0 = useQuery({
    queryKey: ['epoch-boundary', network, CLIENT_ENTITY_TABLE, '0', dayFilter],
    queryFn: ({ signal }) =>
      fetchAllPages<FctSlotPayloadOutcomeByClientEntityDaily>(
        fctSlotPayloadOutcomeByClientEntityDailyServiceList,
        {
          query: {
            day_start_date_in_values: dayFilter,
            slot_in_epoch_group_eq: '0',
            slot_count_gt: 0,
            page_size: PAGE_SIZE,
            order_by: 'day_start_date asc, consensus_client asc, operator_organisation asc',
          },
        },
        CLIENT_ENTITY_TABLE,
        signal
      ),
    enabled: !!network,
    placeholderData: sameNetwork,
  });

  const slot0Tops = useMemo(
    () => (clientSlot0.data ? topOperatorByClient(clientSlot0.data) : undefined),
    [clientSlot0.data]
  );
  const clientOperatorIds = useMemo(
    () => (slot0Tops ? [...new Set([...slot0Tops.values()].map(t => t.operator))] : undefined),
    [slot0Tops]
  );

  const clientRest = useQuery({
    queryKey: ['epoch-boundary', network, CLIENT_ENTITY_TABLE, '2-31', dayFilter, clientOperatorIds],
    queryFn: ({ signal }) =>
      fetchAllPages<FctSlotPayloadOutcomeByClientEntityDaily>(
        fctSlotPayloadOutcomeByClientEntityDailyServiceList,
        {
          query: {
            day_start_date_in_values: dayFilter,
            slot_in_epoch_group_eq: '2-31',
            operator_organisation_in_values: clientOperatorIds?.join(','),
            slot_count_gt: 0,
            page_size: PAGE_SIZE,
            order_by: 'day_start_date asc, consensus_client asc, operator_organisation asc',
          },
        },
        CLIENT_ENTITY_TABLE,
        signal
      ),
    enabled: !!network && !!clientOperatorIds?.length,
    placeholderData: sameNetwork,
  });

  // Wait for the window's client rows, its slot 0 and the operators' own slots 2–31, so a share or a ratio without an
  // operator never mixes windows or uses a partial baseline
  const clientRestReady =
    !clients.isPlaceholderData &&
    !clientSlot0.isPlaceholderData &&
    (!clientOperatorIds?.length || (!!clientRest.data && !clientRest.isPlaceholderData));
  const clientTopOperators = useMemo(() => {
    if (!slot0Tops || !clientRestReady) return new Map<string, ClientTopOperator>();
    const tops = new Set([...slot0Tops].map(([client, t]) => `${client}\u0000${t.operator}`));
    const rows = [...(clientSlot0.data ?? []), ...(clientRest.data ?? [])].filter(r =>
      tops.has(`${r.consensus_client ?? 'unknown'}\u0000${r.operator_organisation ?? 'unknown'}`)
    );
    return topOperatorByClient(rows);
  }, [slot0Tops, clientRestReady, clientSlot0.data, clientRest.data]);

  // Slot 0 has a few hundred proposals a day, so every entity's slot-0 rows are small. Slots 2–31 are read only for
  // the entities the table lists.
  const slot0 = useQuery({
    queryKey: ['epoch-boundary', network, ENTITY_TABLE, '0', dayFilter],
    queryFn: ({ signal }) =>
      fetchAllPages<FctSlotPayloadOutcomeByEntityDaily>(
        fctSlotPayloadOutcomeByEntityDailyServiceList,
        {
          query: {
            day_start_date_in_values: dayFilter,
            slot_in_epoch_group_eq: '0',
            slot_count_gt: 0,
            page_size: PAGE_SIZE,
            order_by: 'day_start_date asc, organisation asc, operator_organisation asc',
          },
        },
        ENTITY_TABLE,
        signal
      ),
    enabled: !!network,
    placeholderData: sameNetwork,
  });

  const operators = useMemo(() => (slot0.data ? topOperators(byOperator(slot0.data)) : undefined), [slot0.data]);

  const rest = useQuery({
    queryKey: ['epoch-boundary', network, ENTITY_TABLE, '2-31', dayFilter, operators],
    queryFn: ({ signal }) =>
      fetchAllPages<FctSlotPayloadOutcomeByEntityDaily>(
        fctSlotPayloadOutcomeByEntityDailyServiceList,
        {
          query: {
            day_start_date_in_values: dayFilter,
            slot_in_epoch_group_eq: '2-31',
            operator_organisation_in_values: operators?.join(','),
            slot_count_gt: 0,
            page_size: PAGE_SIZE,
            order_by: 'day_start_date asc, organisation asc, operator_organisation asc',
          },
        },
        ENTITY_TABLE,
        signal
      ),
    enabled: !!network && !!operators?.length,
    placeholderData: sameNetwork,
  });

  const entityRows = useMemo(() => {
    if (!slot0.data || !rest.data || !operators) return [];
    const listed = new Set(operators);
    return byOperator([...slot0.data, ...rest.data]).filter(r => listed.has(r.operator_organisation ?? 'unknown'));
  }, [slot0.data, rest.data, operators]);
  const entities = useMemo(() => entityOutcomes(entityRows), [entityRows]);

  return {
    days,
    outcomes: outcomes.data ?? [],
    firstSeen: firstSeen.data ?? [],
    entities,
    entityRows,
    imports: imports.data ?? [],
    payloads: payloads.data ?? [],
    isLoading: outcomes.isLoading || firstSeen.isLoading || slot0.isLoading || rest.isLoading,
    error: outcomes.error ?? firstSeen.error ?? slot0.error ?? rest.error ?? null,
    timingLoading: imports.isLoading || payloads.isLoading,
    timingError: imports.error ?? payloads.error ?? null,
    clientRows: clients.data ?? [],
    clientTopOperators,
    clientLoading: clients.isLoading || clientSlot0.isLoading || clientRest.isLoading,
    clientError: clients.error ?? clientSlot0.error ?? clientRest.error ?? null,
  };
}
