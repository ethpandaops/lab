import { useMemo, type JSX } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import clsx from 'clsx';

import { Badge } from '@/components/Elements/Badge';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { Disclosure } from '@/components/Layout/Disclosure';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { Table } from '@/components/Lists/Table';
import { CoreBar } from '@/pages/ethereum/post-quantum/orbit/components/CoreBar';
import { EntityPicker } from '@/pages/ethereum/post-quantum/orbit/components/EntityPicker';
import { ForkDatePicker } from '@/pages/ethereum/post-quantum/orbit/components/ForkDatePicker';
import {
  CORE_SIZES,
  IZAR_SPEC_URL,
  PACE_OPTIONS,
  THRESHOLDS,
  thresholdTitle,
} from '@/pages/ethereum/post-quantum/orbit/constants';
import { useProposalsData } from '@/pages/ethereum/post-quantum/orbit/hooks/useProposalsData';
import { CHARTED_ENTITIES, extendColors } from '@/pages/ethereum/post-quantum/orbit/utils/chart';
import { HolderName } from '@/pages/ethereum/post-quantum/orbit/components/HolderName';
import { crossings, isAggregate, rankEntities } from '@/pages/ethereum/post-quantum/orbit/utils/core';
import { formatEth, percent } from '@/pages/ethereum/post-quantum/orbit/utils/format';
import { daysUntil, proposalRows, type ProposalRow } from '@/pages/ethereum/post-quantum/orbit/utils/proposals';
import { InspectSection } from '@/pages/ethereum/validators/components';
import { useCredentialHistory } from '@/pages/ethereum/validators/hooks/useCredentialHistory';
import { formatDayLabel } from '@/pages/ethereum/validators/utils/overview';
import { apiErrorMessage } from '@/utils/api-error';

import type { ProposalsProps } from './Proposals.types';

const PICKER_ENTITIES = 16;
const DASH = <span className="text-muted">-</span>;

const count = (n: number | null): string => (n === null ? 'None' : n.toLocaleString('en-US'));

/** A proposal's name, with the holders that merge when it names them */
function proposalName(row: ProposalRow, name: (id: string) => string): string {
  return row.proposal.merge === 'chosen' && row.mergers.length > 0
    ? `${row.proposal.label} (${row.mergers.map(name).join(', ')})`
    : row.proposal.label;
}

/** Today's-rules row at a core size, the baseline the other rules at that size compare with */
const baselineOf = (rows: ProposalRow[], row: ProposalRow): ProposalRow | undefined =>
  rows.find(r => r.proposal.id === 'today' && r.coreSize === row.coreSize);

const topNamed = (row: ProposalRow): string[] =>
  rankEntities(row.core.entities, row.core.coreEth)
    .filter(e => e.rank !== null)
    .slice(0, CHARTED_ENTITIES)
    .map(e => e.entity);

/**
 * The proposals for the post-quantum fork side by side, each at every core size, as the core would be if PQ-Orbit
 * forked on the chosen day: how many holders it takes to pass ⅓, ½ and ⅔, the largest holder and what reverting
 * finality costs. A later day extends each holder's recent trend. The selected row's holders show against no merging at
 * that size.
 */
export function Proposals({
  today,
  refreshing,
  organisations,
  view,
  names,
  spans,
  sizesLoading,
  sizesError,
  paceStartEpoch,
  pace,
  onPaceChange,
  currentRules,
  forkDate,
  onForkDateChange,
  colors,
  palette,
  selected,
  exits,
  onExitsChange,
}: ProposalsProps): JSX.Element {
  const data = useProposalsData(view);
  const navigate = useNavigate();
  const onSelect = (id: string): void => {
    navigate({ to: '.', search: prev => ({ ...prev, row: id }), replace: true, resetScroll: false });
  };
  const latestDay = today.day;
  const days = daysUntil(latestDay, forkDate);
  const credentials = useCredentialHistory(days > 0 ? (paceStartEpoch ?? undefined) : undefined);
  const offered = useMemo(
    () =>
      today.entities
        .filter(e => !isAggregate(e.entity))
        .slice(0, PICKER_ENTITIES)
        .map(e => e.entity),
    [today]
  );
  const chosenExits = useMemo(() => exits.filter(e => offered.includes(e)), [exits, offered]);
  const rows = useMemo(
    () =>
      data.validators === null || data.groups.length === 0
        ? []
        : proposalRows(
            {
              today,
              spans,
              groups: data.groups,
              organisations,
              validators: data.validators,
              credentials: credentials.days,
            },
            chosenExits,
            days
          ),
    [data.groups, data.validators, today, spans, organisations, credentials.days, chosenExits, days]
  );
  const row = rows.find(r => r.id === selected) ?? rows[0];
  const baseline = row && baselineOf(rows, row);
  const barColors = useMemo(() => {
    if (!row) return colors;
    const reserved = rankEntities(today.entities, today.coreEth)
      .filter(e => e.rank !== null)
      .slice(0, CHARTED_ENTITIES)
      .flatMap(e => colors.get(e.entity) ?? []);
    return extendColors(colors, topNamed(row), palette, reserved);
  }, [row, colors, palette, today]);
  const loading = refreshing || data.isLoading || sizesLoading || (days > 0 && credentials.isLoading);
  const error = data.error ?? sizesError ?? (days > 0 ? credentials.error : null);
  const source = (r: ProposalRow): JSX.Element =>
    r.measured ? (
      <Badge color="green" size="small">
        Recorded
      </Badge>
    ) : days > 0 ? (
      projection
    ) : (
      <Badge color="gray" size="small">
        Modelled
      </Badge>
    );
  const when = forkDate && days > 0 ? formatDayLabel(forkDate) : null;
  const projection = (
    <Badge color="yellow" size="small">
      Projection
    </Badge>
  );

  return (
    <>
      <InspectSection
        title="How many holders it takes to stop or take over the chain"
        meta={
          when ? (
            <span className="flex items-center gap-2">
              {projection}
              {when}
            </span>
          ) : (
            formatDayLabel(latestDay)
          )
        }
        note={
          <>
            Each row is the core if PQ-Orbit forked on that day with that proposal and core size. No fork date is set,
            and the rules are only penciled in (
            <a href={IZAR_SPEC_URL} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
              Izar spec
            </a>
            ).
          </>
        }
      >
        <ForkDatePicker latestDay={latestDay} value={forkDate} onChange={onForkDateChange} disabled={loading}>
          {days > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium text-foreground">Pace from</span>
              <SegmentedControl options={PACE_OPTIONS} value={pace} onChange={onPaceChange} ariaLabel="Pace from" />
            </div>
          )}
        </ForkDatePicker>
        {error && <Alert variant="error" title="Could not load the proposals" description={apiErrorMessage(error)} />}
        {!error && loading && <LoadingContainer className="h-110 w-full rounded-sm" shimmer={false} />}
        {!error && !loading && rows.length === 0 && (
          <Alert variant="info" title="No withdrawal addresses recorded yet" />
        )}
        {!error && !loading && rows.length > 0 && (
          <Card>
            <Table
              variant="nested"
              data={rows}
              getRowKey={r => r.id}
              onRowClick={r => onSelect(r.id)}
              getRowClassName={r =>
                clsx(
                  'cursor-pointer',
                  r.id === row?.id && 'bg-primary-soft',
                  r.coreSize === CORE_SIZES[0] && r.proposal.id !== 'today' && 'border-t-2 border-border'
                )
              }
              columns={[
                {
                  header: 'Proposal',
                  accessor: r =>
                    r.coreSize === CORE_SIZES[0] ? (
                      <span className="flex w-32 flex-col items-start gap-1 whitespace-normal sm:w-auto">
                        <span className="font-medium text-foreground">{proposalName(r, names.organisation)}</span>
                        {source(r)}
                      </span>
                    ) : (
                      ''
                    ),
                },
                {
                  header: 'Core size',
                  accessor: r => (
                    <Link
                      from="/ethereum/post-quantum/orbit"
                      to="."
                      search={prev => ({ ...prev, row: r.id })}
                      replace
                      resetScroll={false}
                      className={clsx(
                        'text-foreground tabular-nums hover:underline',
                        r.id === row?.id && 'font-semibold'
                      )}
                      aria-current={r.id === row?.id ? 'true' : undefined}
                    >
                      {r.coreSize.toLocaleString('en-US')}
                    </Link>
                  ),
                },
                ...THRESHOLDS.map((t, i) => ({
                  header: thresholdTitle(t),
                  accessor: (r: ProposalRow) => count(r.needed[i] ?? null),
                  cellClassName: 'tabular-nums font-medium text-foreground',
                })),
                {
                  header: 'Largest holder',
                  accessor: r => (r.top.entity ? <HolderName id={r.top.entity} names={names} /> : DASH),
                },
                {
                  header: "Largest holder's share",
                  accessor: r => (r.top.entity ? percent(r.top.share) : DASH),
                  cellClassName: 'tabular-nums',
                },
                {
                  header: (
                    <>
                      <span className="block">Slashed to</span>revert finality
                    </>
                  ),
                  accessor: r => formatEth(r.core.coreEth / 3),
                  cellClassName: 'tabular-nums',
                },
              ]}
            />
          </Card>
        )}
        <Disclosure
          title={`If some holders don't register a post-quantum key${chosenExits.length ? `: ${chosenExits.length} exited` : ''}`}
        >
          <EntityPicker
            names={names}
            legend="Exited at the fork, in every proposal"
            options={offered}
            selected={chosenExits}
            onChange={onExitsChange}
            disabled={data.isLoading}
          />
        </Disclosure>
      </InspectSection>

      {row && baseline && (
        <InspectSection
          title={`${proposalName(row, names.organisation)}, core of ${row.coreSize.toLocaleString('en-US')}`}
          anchorId="pace-projection"
          meta={
            <span className="flex items-center gap-2">
              {source(row)}
              {when ?? formatDayLabel(latestDay)}
            </span>
          }
        >
          <CoreBar
            names={names}
            entities={rankEntities(row.core.entities, row.core.coreEth)}
            colors={barColors}
            crossings={crossings(row.core.entities, row.core.coreEth)}
            coreEth={row.core.coreEth}
            networkEth={today.networkEth}
            currentRules={currentRules}
            {...(row.id === baseline.id
              ? {}
              : {
                  baseline: {
                    label: 'No merging',
                    entities: rankEntities(baseline.core.entities, baseline.core.coreEth),
                    coreEth: baseline.core.coreEth,
                    projected: !baseline.measured,
                  },
                  label: 'Proposal',
                })}
            projected={!row.measured}
          />
        </InspectSection>
      )}
    </>
  );
}
