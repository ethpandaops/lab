import type { JSX } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { Alert } from '@/components/Feedback/Alert';
import { SelectMenu } from '@/components/Forms/SelectMenu';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { useNow } from '@/hooks/useNow';
import { completeBucketEnd } from '@/utils/time';
import { BRIDGE_GATES, CHANGE_TYPES, type ChangeType } from '@/pages/ethereum/bridges/constants';
import { ChainFilter } from '@/pages/ethereum/bridges/components/ChainFilter';
import { NoBridgeData } from '@/pages/ethereum/bridges/components/NoBridgeData';
import { useBridgeTables } from '@/pages/ethereum/bridges/hooks/useBridgeTables';
import { useContractChanges } from '@/pages/ethereum/bridges/hooks/useContractChanges';

import { ChangeTimeline } from './components/ChangeTimeline';
import { ChangesSkeleton } from './components/ChangesSkeleton';
import { changeEvents, protocolEvents } from './utils/changes';

const TABLES = [BRIDGE_GATES.changes];

/** Bridge contract changes over the last 90 days, one plain sentence per transaction */
export function IndexPage(): JSX.Element {
  const { chain } = useSearch({ from: '/ethereum/bridges' });
  const { type } = useSearch({ from: '/ethereum/bridges/changes' });
  const navigate = useNavigate({ from: '/ethereum/bridges/changes' });
  const nowMs = useNow(60_000);
  const { status, has } = useBridgeTables(TABLES);
  const ready = status === 'ready';
  const today = completeBucketEnd('day', nowMs);
  const changes = useContractChanges(today, ready && has(BRIDGE_GATES.changes));
  const isLoading = status === 'loading' || changes.isLoading;

  const events = changeEvents(changes.rows, chain);
  const types = (Object.keys(CHANGE_TYPES) as ChangeType[]).filter(
    t => t === type || events.some(event => event.types.includes(t))
  );
  const shown = type ? events.filter(event => event.types.includes(type)) : protocolEvents(events);

  return (
    <Container>
      <Header
        title="Contract changes"
        description="Upgrades, owner and admin changes, pauses and config changes on bridge contracts"
      />
      {(ready || status === 'loading') && (
        <div className="mb-6 flex flex-wrap gap-3">
          <ChainFilter disabled={isLoading} />
          <div className="w-48">
            <SelectMenu<ChangeType | ''>
              label="Change"
              showLabel
              options={[{ value: '', label: 'All changes' }, ...types.map(t => ({ value: t, label: CHANGE_TYPES[t] }))]}
              value={type ?? ''}
              onChange={value =>
                navigate({ search: prev => ({ ...prev, type: value || undefined }), replace: true, resetScroll: false })
              }
              disabled={isLoading}
            />
          </div>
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
          emptyMessage={
            type ? 'No changes of this kind in the last 90 days' : 'No contract changes in the last 90 days'
          }
        />
      )}
    </Container>
  );
}
