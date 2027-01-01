import type { JSX } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { Alert } from '@/components/Feedback/Alert';
import { useNow } from '@/hooks/useNow';
import { completeBucketEnd } from '@/utils/time';
import { BRIDGE_GATES, CHANGE_GROUP_ORDER, CHANGE_GROUPS, type ChangeGroup } from '@/pages/ethereum/bridges/constants';
import { ChainFilter } from '@/pages/ethereum/bridges/components/ChainFilter';
import { FilterChips } from '@/pages/ethereum/bridges/components/FilterChips';
import { NoBridgeData } from '@/pages/ethereum/bridges/components/NoBridgeData';
import { useBridgeTables } from '@/pages/ethereum/bridges/hooks/useBridgeTables';
import { useContractChanges } from '@/pages/ethereum/bridges/hooks/useContractChanges';
import { parseChains } from '@/pages/ethereum/bridges/utils/bridges';

import { ChangeTimeline } from './components/ChangeTimeline';
import { ChangesSkeleton } from './components/ChangesSkeleton';
import { changeEvents, eventsOfKinds, parseKinds } from './utils/changes';

const TABLES = [BRIDGE_GATES.changes];

/** Bridge contract changes over the last 90 days, one plain sentence per transaction */
export function ChangesTab(): JSX.Element {
  const { chain, kinds: kindsParam } = useSearch({ from: '/ethereum/bridges' });
  const navigate = useNavigate({ from: '/ethereum/bridges/' });
  const nowMs = useNow(60_000);
  const { status, has } = useBridgeTables(TABLES);
  const ready = status === 'ready';
  const today = completeBucketEnd('day', nowMs);
  const changes = useContractChanges(today, ready && has(BRIDGE_GATES.changes));
  const isLoading = status === 'loading' || changes.isLoading;

  const events = changeEvents(changes.rows, parseChains(chain));
  const kinds = parseKinds(kindsParam);
  const shown = eventsOfKinds(events, kinds);

  return (
    <>
      {(ready || status === 'loading') && (
        <div className="mb-6 flex flex-col gap-4">
          <ChainFilter disabled={isLoading} />
          <FilterChips<ChangeGroup>
            label="Kind of change"
            allLabel="All"
            options={CHANGE_GROUP_ORDER.filter(group => group !== 'apps').map(group => ({
              value: group,
              label: CHANGE_GROUPS[group],
            }))}
            extraOptions={[{ value: 'apps', label: CHANGE_GROUPS.apps }]}
            selected={kinds}
            onChange={next =>
              navigate({
                search: prev => ({ ...prev, kinds: next.length ? next.join(',') : undefined }),
                replace: true,
                resetScroll: false,
              })
            }
            disabled={isLoading}
          />
        </div>
      )}
      {status === 'missing' && <NoBridgeData reason="network" />}
      {(status === 'error' || changes.error) && (
        <Alert variant="error" title="Could not load contract changes" description={changes.error?.message} />
      )}
      {!changes.error && isLoading && <ChangesSkeleton />}
      {!changes.error && ready && !isLoading && (
        <ChangeTimeline
          events={shown}
          resetKey={[chain, kindsParam].join()}
          picked={kinds}
          emptyMessage={
            kinds.length ? 'No changes of these kinds in the last 90 days' : 'No contract changes in the last 90 days'
          }
        />
      )}
    </>
  );
}
