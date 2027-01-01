import { useEffect, useMemo, type JSX } from 'react';
import { Navigate, useNavigate, useParams, useRouteContext, useRouter, useSearch } from '@tanstack/react-router';
import { TabGroup, TabPanel, TabPanels } from '@headlessui/react';

import { Stats } from '@/components/DataDisplay/Stats';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Entity } from '@/components/Ethereum/Entity';
import { Badge } from '@/components/Elements/Badge';
import { Card } from '@/components/Layout/Card';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { ScrollableTabs } from '@/components/Navigation/ScrollableTabs';
import { Tab } from '@/components/Navigation/Tab';
import { useNetwork } from '@/hooks/useNetwork';
import { useNetworkChangeRedirect } from '@/hooks/useNetworkChangeRedirect';
import { epochToTimestamp } from '@/utils';
import { toUtcDate } from '@/utils/time';
import { useTabState } from '@/hooks/useTabState';
import { formatCompact, formatDayLabel } from '@/pages/ethereum/validators/utils/overview';

import { EntityClients } from './components/EntityClients';
import { EntityCompounding } from './components/EntityCompounding';
import { StakeSplit } from './components/StakeSplit';
import { EntityLinks, EntityPrincipals } from './components/EntityHeader';
import { EntityProposals } from './components/EntityProposals';
import { EntityStakeChart } from './components';
import { PerformanceStats } from './components/PerformanceStats';
import { StakalyticsCredit } from './components/StakalyticsCredit';
import { TableFromNote } from './components/TableFromNote';
import { ENTITY_TABLES } from './api/entity-models';
import { addDays, dayOf } from './utils/overview';
import { PerformanceTrend } from './components/PerformanceTrend';
import {
  DETAIL_WINDOW_DAYS,
  DETAIL_WINDOW_OPTIONS,
  ENTITY_GROUP_COLUMNS,
  type DetailWindow,
  type EntityGroup,
} from './constants';
import {
  MAX_WHALE_MATCHES,
  useEntityLatestStake,
  useEntityLookup,
  useEntityPerformance,
  useEntityPerformanceHistory,
  useValidatorLabels,
} from './hooks';
import { formatLabel, labelSourceText, setEntityPageName } from './utils/labels';
import { formatPeriod, formatShare } from './utils/performance';

/** The window as text, for subtitles */
const WINDOW_TEXT: Record<DetailWindow, string> = {
  '7d': 'last 7 days',
  '30d': 'last 30 days',
  '90d': 'last 90 days',
  '1y': 'last year',
  all: 'all history',
};

/**
 * One organisation: its size and where its label comes from up top; then how it performs against the network, how far
 * it has moved onto compounding credentials, its stake over time, who operates it, the blocks it proposed and the
 * clients it runs. As an operator page, the same for the validators it runs, and whose they are.
 */
export function DetailPage({ group = 'entity' }: { group?: EntityGroup }): JSX.Element {
  const params = useParams({ strict: false });
  const { t } = useSearch({ strict: false }) as { t?: DetailWindow };
  const navigate = useNavigate();
  const context = useRouteContext({ strict: false }) as { redirectOnNetworkChange?: string };

  useNetworkChangeRedirect(context.redirectOnNetworkChange);

  const rawName = (group === 'entity' ? params.entity : params.operator) ?? '';
  const entityName = useMemo(() => {
    try {
      return decodeURIComponent(rawName);
    } catch {
      return null;
    }
  }, [rawName]);
  const entity = entityName ?? '';
  const lookup = useEntityLookup(entity, group);
  const counterpartGroup: EntityGroup = group === 'entity' ? 'operator' : 'entity';
  const counterpartLabel = useValidatorLabels(
    ENTITY_GROUP_COLUMNS[counterpartGroup],
    entity ? [entity] : []
  ).labels.get(entity);
  const label = lookup.label;
  const title = formatLabel(entity, label?.display_name);
  const router = useRouter();

  // The route's title and breadcrumb read the name when they are built, so rebuild them once the lookup settles; a
  // settled lookup without a label also replaces a name another network's page left for the same id
  const lookupSettled = !lookup.isLoading;
  useEffect(() => {
    if (lookupSettled && setEntityPageName(entity, title, group)) void router.invalidate();
  }, [entity, lookupSettled, title, router, group]);

  const window: DetailWindow = t ?? 'all';
  const windowDays = DETAIL_WINDOW_DAYS[window];

  const stake = useEntityLatestStake(entity, group);
  // Each section's first day, for its note while entity history backfills; the whole history has none
  const rangeStart = windowDays === null || !stake.day ? undefined : addDays(stake.day, 1 - windowDays);
  const { currentNetwork } = useNetwork();
  const electraEpoch = currentNetwork?.forks?.consensus?.electra?.epoch;
  const electraDay =
    currentNetwork && electraEpoch !== undefined
      ? toUtcDate(epochToTimestamp(electraEpoch, currentNetwork.genesis_time))
      : undefined;
  // Compounding never reads before Electra
  const compoundingStart = [rangeStart, electraDay].filter(Boolean).sort().at(-1);
  const performance = useEntityPerformance(window, group);
  const own = performance.entities.get(entity);
  const performanceWindow =
    performance.start !== undefined && performance.end !== undefined
      ? formatPeriod(performance.start, performance.end)
      : '';

  const { selectedIndex, onChange } = useTabState([
    { id: 'performance' },
    {
      id: 'compounding',
      anchors: ['entity-compounding-moves', 'entity-compounding-stake', 'entity-compounding-validators'],
    },
    { id: 'stake', anchors: ['entity-stake-chart'] },
    { id: group === 'entity' ? 'operators' : 'runs-for' },
    { id: 'blocks', anchors: ['block-proposals'] },
    { id: 'clients' },
  ]);
  // The trend's daily history loads only while the Performance tab is open
  const onPerformance = selectedIndex === 0;
  const history = useEntityPerformanceHistory(
    entity,
    onPerformance ? performance.start : undefined,
    onPerformance ? performance.end : undefined,
    group
  );

  const windowControl = (
    <SegmentedControl
      options={DETAIL_WINDOW_OPTIONS}
      value={window}
      onChange={value =>
        navigate({ to: '.', search: prev => ({ ...prev, t: value }), replace: true, resetScroll: false })
      }
      ariaLabel="Window"
    />
  );

  if (entityName === null) {
    return (
      <Container>
        <Header title={`Invalid ${group}`} />
        <Alert variant="error" title={`Invalid ${group}`} description={`"${rawName}" is not a valid ${group} name.`} />
      </Container>
    );
  }

  if (lookup.redirectTo) {
    return (
      <Navigate
        from="/ethereum/entities/$entity"
        to="/ethereum/entities/$entity"
        params={{ entity: lookup.redirectTo }}
        search={prev => prev}
        replace
      />
    );
  }

  if (lookup.whaleMatches.length > 0) {
    const matches = lookup.whaleMatches;
    return (
      <Container>
        <Header
          title={title}
          description={`This old name matches ${matches.length < MAX_WHALE_MATCHES ? matches.length : `at least ${matches.length}`} whales. Pick one to open it.`}
        />
        <Card title="Matching whales">
          <ul className="flex flex-col divide-y divide-border">
            {matches.map(match => (
              <li key={match.label} className="flex items-baseline justify-between gap-4 py-2 first:pt-0 last:pb-0">
                <Entity
                  entity={match.label}
                  label={formatLabel(match.label ?? '', match.display_name)}
                  className="text-primary"
                />
                <span className="text-sm text-muted tabular-nums">
                  {(match.validator_count ?? 0).toLocaleString()} validators
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </Container>
    );
  }

  if (stake.isLoading || lookup.isLoading) {
    return (
      <Container>
        <Header title={title} />
        <LoadingContainer className="h-96" />
      </Container>
    );
  }

  if (stake.error) {
    return (
      <Container>
        <Header title={title} />
        <Alert variant="error" title={`Could not load the ${group}`} description={stake.error.message} />
      </Container>
    );
  }

  if (!stake.latest && !label) {
    return (
      <Container>
        <Header title={title} />
        <Alert variant="info" title={`No validators for this ${group}`} />
      </Container>
    );
  }

  const latest = stake.latest;
  const source = labelSourceText(label);

  return (
    <Container>
      <Card
        header={
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h3 className="text-sm/6 font-semibold wrap-break-word text-foreground">{title}</h3>
              {group === 'operator' && (
                <Badge size="small" variant="border">
                  Operator
                </Badge>
              )}
              <EntityLinks
                entity={group === 'entity' ? entity : undefined}
                label={label}
                counterpart={counterpartLabel?.validator_count ? { group: counterpartGroup, id: entity } : undefined}
              />
            </div>
            {(stake.day || source) && (
              <p className="flex flex-wrap gap-x-4 text-xs/5 text-muted">
                {stake.day && <span>On {formatDayLabel(stake.day)}</span>}
                {source && <span>Label: {source}</span>}
              </p>
            )}
          </>
        }
      >
        <Stats
          gridClassName="grid grid-cols-2"
          stats={[
            { id: 'validators', name: 'Active validators', value: (latest?.validators ?? 0).toLocaleString() },
            {
              id: 'stake',
              name: 'Stake',
              value: latest ? `${formatCompact(latest.stakeEth)} ETH` : '-',
              subtitle: latest?.share != null ? `${formatShare(latest.share)} of all stake` : undefined,
            },
          ]}
        />
        {group === 'entity' && <EntityPrincipals entity={entity} />}
      </Card>

      <div className="mt-8">
        <TabGroup selectedIndex={selectedIndex} onChange={onChange}>
          <ScrollableTabs>
            <Tab>Performance</Tab>
            <Tab>Compounding</Tab>
            <Tab>Stake</Tab>
            <Tab>{group === 'entity' ? 'Operators' : 'Runs for'}</Tab>
            <Tab>Blocks</Tab>
            <Tab>Clients</Tab>
          </ScrollableTabs>

          {/* At least a viewport tall, so a tab still loading does not shorten the page and lose the scroll position */}
          <TabPanels className="mt-6 min-h-screen">
            <TabPanel className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {windowControl}
                {performanceWindow && <span className="text-sm text-muted">Finalized chain, {performanceWindow}</span>}
              </div>
              {performance.error ? (
                <Alert variant="error" title="Could not load performance" description={performance.error.message} />
              ) : performance.isLoading ? (
                <LoadingContainer className="h-48 rounded-sm" />
              ) : !own ? (
                <Alert variant="info" title="No attestation duties or proposals in this window" />
              ) : (
                <PerformanceStats own={own} network={performance.network} />
              )}
              {own && (
                <TableFromNote
                  tables={[ENTITY_TABLES.attestationsDaily, ENTITY_TABLES.proposalsDaily]}
                  rangeStart={performance.start !== undefined ? dayOf(performance.start) : undefined}
                />
              )}
              {own && (
                <PerformanceTrend
                  entity={title}
                  days={history.days}
                  own={history.entity}
                  network={history.network}
                  window={performanceWindow}
                  isLoading={history.isLoading}
                />
              )}
            </TabPanel>

            <TabPanel className="flex flex-col gap-4">
              <TableFromNote
                tables={['fct_validator_stake_by_entity_daily', 'fct_validator_consolidation_by_entity_daily']}
                rangeStart={compoundingStart}
              />
              <EntityCompounding entity={entity} group={group} windowDays={windowDays} control={windowControl} />
            </TabPanel>

            <TabPanel className="flex flex-col gap-4">
              <div className="self-start">{windowControl}</div>
              <TableFromNote tables={['fct_validator_stake_by_label_daily']} rangeStart={rangeStart} />
              <EntityStakeChart entity={entity} group={group} windowDays={windowDays} window={WINDOW_TEXT[window]} />
            </TabPanel>

            <TabPanel>
              {stake.day && (
                <StakeSplit
                  key={entityName}
                  rows={stake.split}
                  group={group === 'entity' ? 'operator' : 'entity'}
                  day={stake.day}
                />
              )}
            </TabPanel>

            <TabPanel>
              <EntityProposals entity={entityName} group={group} />
            </TabPanel>

            <TabPanel className="flex flex-col gap-4">
              <div className="self-start">{windowControl}</div>
              <TableFromNote
                tables={[
                  'fct_block_graffiti_client_by_entity_daily',
                  'fct_block_graffiti_client_version_by_entity_daily',
                ]}
                rangeStart={rangeStart}
              />
              <EntityClients entity={entityName} group={group} days={windowDays} window={WINDOW_TEXT[window]} />
            </TabPanel>
          </TabPanels>
        </TabGroup>
      </div>

      <footer className="mt-10 border-t border-border pt-4">
        <StakalyticsCredit />
      </footer>
    </Container>
  );
}

/** One operator organisation: the validators it runs, as {@link DetailPage} shows an entity's */
export function OperatorPage(): JSX.Element {
  return <DetailPage group="operator" />;
}
