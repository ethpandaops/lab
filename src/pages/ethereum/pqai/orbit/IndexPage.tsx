import { useMemo, type JSX } from 'react';
import { TabGroup, TabPanel, TabPanels } from '@headlessui/react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { Alert } from '@/components/Feedback/Alert';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { ScrollableTabs } from '@/components/Navigation/ScrollableTabs';
import { Tab } from '@/components/Navigation/Tab';
import { useTabState } from '@/hooks/useTabState';
import { InspectSection } from '@/pages/ethereum/validators/components';
import { formatDayLabel } from '@/pages/ethereum/validators/utils/overview';
import { getDataVizColors } from '@/utils';
import { apiErrorMessage } from '@/utils/api-error';

import { CoreBar } from './components/CoreBar';
import { CoreChange } from './components/CoreChange';
import { CoreTable } from './components/CoreTable';
import { CountBy } from './components/CountBy';
import { OrbitSkeleton } from './components/OrbitSkeleton';
import { Proposals } from './components/Proposals';
import {
  CORE_SIZES,
  CORE_SIZE_URL,
  DEFAULT_COUNT_ROLE,
  DEFAULT_CORE_SIZE,
  DEFAULT_ORBIT_RANGE,
  DEFAULT_PACE,
  HOLDERS_ANCHOR,
  MAGICIANS_POST_URL,
  ORBIT_RANGE_DAYS,
  ORBIT_TABS,
  PACE_DAYS,
  SPEC_URL,
  splitRoleOf,
  type CoreSize,
  type CountView,
  type OrbitSearch,
} from './constants';
import { useCoreSizes } from './hooks/useCoreSizes';
import { useHolderNames } from './hooks/useHolderNames';
import { useHolderTotals } from './hooks/useHolderTotals';
import { useOrbitData } from './hooks/useOrbitData';
import { entityColors } from './utils/chart';
import {
  crossings,
  currentRulesNeeded,
  daysBefore,
  largestHolders,
  rankEntities,
  splittableHolders,
  type CoreDay,
  type HolderTotal,
} from './utils/core';
import { ROW_IDS, type CoreSpan } from './utils/proposals';

/** Hues holders are drawn in, slate left for the rest and red left for the Passes badges */
const ENTITY_HUES = [
  'blue',
  'orange',
  'emerald',
  'violet',
  'yellow',
  'cyan',
  'pink',
  'lime',
  'indigo',
  'teal',
  'amber',
  'sky',
  'purple',
  'fuchsia',
  'green',
] as const;

/** Holders the Split control offers */
const SPLITTABLE = 6;

/** A day with each holder's whole stake from `totals` */
const withTotals = (day: CoreDay, totals: ReadonlyMap<string, HolderTotal>): CoreDay => ({
  ...day,
  entities: day.entities.map(e => ({ ...e, total: totals.get(e.entity) ?? null })),
});

const link = (href: string, text: string): JSX.Element => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
    {text}
  </a>
);

/** The row the Proposals tab opens on: every address merging, at the spec's core size */
const DEFAULT_ROW = `every-${DEFAULT_CORE_SIZE}`;

/**
 * Two tabs: who holds the core today, who passes ⅓, ½ and ⅔ of it and how that changed over a range; and the proposals
 * for the post-quantum fork compared by who could halt or take over the chain, today or on a later fork date at a
 * recent pace.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate();
  const search = useSearch({ from: '/ethereum/pqai/orbit' });
  const coreSize = DEFAULT_CORE_SIZE;
  const by = search.by ?? DEFAULT_COUNT_ROLE;
  const splitBy = splitRoleOf(by);
  const splitKey = (search.split ?? []).join(',');
  const view = useMemo<CountView>(
    () => ({ by, splitBy, split: splitKey ? splitKey.split(',') : [] }),
    [by, splitBy, splitKey]
  );
  const names = useHolderNames(view);
  const range = search.t ?? DEFAULT_ORBIT_RANGE;
  const pace = search.pace ?? DEFAULT_PACE;
  const rangeDays = ORBIT_RANGE_DAYS[range];
  const loadDays = rangeDays === null ? null : Math.max(rangeDays, PACE_DAYS[pace]);
  const selectedRow = search.row && ROW_IDS.includes(search.row) ? search.row : DEFAULT_ROW;
  const { selectedIndex, onChange } = useTabState(
    ORBIT_TABS.map(({ id, aliases, anchors }) => ({ id, aliases: [...aliases], anchors: [...anchors] }))
  );
  const {
    days: recorded,
    roles,
    todayRows,
    supported,
    isLoading,
    refreshing,
    error,
  } = useOrbitData(coreSize, view, loadDays);
  const largestOrganisations = useMemo(() => largestHolders(todayRows, 'organisation'), [todayRows]);
  const totals = useHolderTotals(view, recorded.at(-1)?.day ?? null);
  const days = useMemo(() => {
    const newest = recorded.at(-1);
    return newest ? [...recorded.slice(0, -1), withTotals(newest, totals)] : recorded;
  }, [recorded, totals]);
  const paceStart = useMemo(() => {
    const newest = days.at(-1);
    return newest ? (days.find(d => d.day >= daysBefore(newest.day, PACE_DAYS[pace])) ?? days[0]) : undefined;
  }, [days, pace]);
  const sizes = useCoreSizes(coreSize, view, paceStart?.day ?? null, recorded.at(-1)?.day ?? null);
  const spans = useMemo(() => {
    const [start, today] = [paceStart, days.at(-1)];
    const result: Partial<Record<CoreSize, CoreSpan>> = start && today ? { [coreSize]: { start, today } } : {};
    for (const size of CORE_SIZES) {
      const span = sizes.spans[size];
      if (span) result[size] = { start: span.start, today: withTotals(span.today, totals) };
    }
    return result;
  }, [days, paceStart, sizes.spans, totals, coreSize]);
  const { DATA_COLORS } = getDataVizColors();
  const palette = useMemo(() => ENTITY_HUES.map(hue => DATA_COLORS[hue]), [DATA_COLORS]);
  const last = days.at(-1);

  const setSearch = (patch: Partial<OrbitSearch>): void => {
    navigate({
      to: '/ethereum/pqai/orbit',
      search: { ...search, ...patch },
      replace: true,
      resetScroll: false,
    });
  };

  const facts = useMemo(() => {
    if (!last) return null;
    const history = rangeDays === null ? days : days.filter(d => d.day >= daysBefore(last.day, rangeDays));
    const changeFrom = history[0];
    return {
      ranked: rankEntities(last.entities, last.coreEth),
      colors: entityColors(days, palette),
      crossed: crossings(last.entities, last.coreEth),
      currentRules: currentRulesNeeded(totals, last.networkEth),
      changeFrom,
      seatsBefore: new Map(changeFrom?.entities.map(e => [e.entity, e.seats])),
      history,
    };
  }, [days, last, palette, rangeDays, totals]);

  return (
    <Container>
      <Header
        title="Orbit"
        description={
          <>
            Only the core, the validators with the most stake (
            {link(CORE_SIZE_URL, `${DEFAULT_CORE_SIZE.toLocaleString('en-US')} in the Mainnet config`)}), counts toward
            finality and the chain head ({link(SPEC_URL, 'spec')}, {link(MAGICIANS_POST_URL, 'proposal')})
          </>
        }
      />

      {!supported && !isLoading && <Alert variant="info" title="PQ-Orbit's core is tracked on mainnet only" />}
      {supported && error && (
        <Alert variant="error" title="Could not load the core" description={apiErrorMessage(error)} />
      )}
      {supported && !error && isLoading && <OrbitSkeleton />}
      {supported && !error && !isLoading && !last && <Alert variant="info" title="No core data yet" />}

      {supported && !error && !isLoading && last && facts && (
        <>
          <div className="mb-8">
            <CountBy
              day={last.day}
              view={view}
              roles={roles}
              splittable={[
                ...new Set([...splittableHolders(todayRows, view.by, view.splitBy, SPLITTABLE), ...view.split]),
              ]}
              selectedNeeded={facts.crossed.map(c => c.entities?.length ?? null)}
              names={names}
              onChange={next =>
                setSearch({
                  by: next.by === DEFAULT_COUNT_ROLE ? undefined : next.by,
                  split: next.split.length ? [...next.split] : undefined,
                  exits: undefined,
                })
              }
            />
          </div>
          <TabGroup selectedIndex={selectedIndex} onChange={onChange}>
            <ScrollableTabs>
              {ORBIT_TABS.map(t => (
                <Tab key={t.id} className="whitespace-nowrap">
                  {t.label}
                </Tab>
              ))}
            </ScrollableTabs>
            <TabPanels className="mt-6">
              <TabPanel className="flex flex-col gap-10">
                <InspectSection
                  title="Who passes ⅓, ½ and ⅔ of the core today"
                  meta={formatDayLabel(last.day)}
                  note="Finality needs two thirds of the core's stake to vote, so more than a third can stop it by going offline."
                >
                  <CoreBar
                    names={names}
                    entities={facts.ranked}
                    currentRules={facts.currentRules}
                    colors={facts.colors}
                    crossings={facts.crossed}
                    coreEth={last.coreEth}
                    networkEth={last.networkEth}
                  />
                </InspectSection>
                <CoreChange
                  names={names}
                  days={facts.history}
                  coreSize={coreSize}
                  refreshing={refreshing}
                  range={range}
                  onRangeChange={t => setSearch({ t: t === DEFAULT_ORBIT_RANGE ? undefined : t })}
                />
                <InspectSection
                  title="Every holder in the core"
                  anchorId={HOLDERS_ANCHOR}
                  meta={formatDayLabel(last.day)}
                >
                  <CoreTable
                    names={names}
                    entities={facts.ranked}
                    networkEth={last.networkEth}
                    coreEth={last.coreEth}
                    seatsBefore={facts.seatsBefore}
                    changeLabel={rangeDays === null ? 'since Electra' : `over ${rangeDays} days`}
                  />
                </InspectSection>
              </TabPanel>
              <TabPanel className="flex flex-col gap-10">
                <Proposals
                  organisations={largestOrganisations}
                  view={view}
                  names={names}
                  today={last}
                  refreshing={refreshing}
                  spans={spans}
                  sizesLoading={sizes.isLoading}
                  sizesError={sizes.error}
                  paceStartEpoch={paceStart?.epoch ?? null}
                  pace={pace}
                  onPaceChange={p => setSearch({ pace: p === DEFAULT_PACE ? undefined : p })}
                  currentRules={facts.currentRules}
                  forkDate={search.fork ?? null}
                  onForkDateChange={fork => setSearch({ fork: fork ?? undefined })}
                  colors={facts.colors}
                  palette={palette}
                  selected={selectedRow}
                  exits={search.exits ?? []}
                  onExitsChange={exits => setSearch({ exits: exits.length ? exits : undefined })}
                />
              </TabPanel>
            </TabPanels>
          </TabGroup>
        </>
      )}
    </Container>
  );
}
