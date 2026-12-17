import type { JSX } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { Alert } from '@/components/Feedback/Alert';
import { SelectMenu } from '@/components/Forms/SelectMenu';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { useNow } from '@/hooks/useNow';
import { completeBucketEnd } from '@/utils/time';
import {
  BRIDGE_TABLES,
  CHANGE_TYPES,
  DAY_SECONDS,
  HISTORY_DAYS,
  type ChangeType,
} from '@/pages/ethereum/bridges/constants';
import { ChainFilter } from '@/pages/ethereum/bridges/components/ChainFilter';
import { NoBridgeData } from '@/pages/ethereum/bridges/components/NoBridgeData';
import { useBridgeTables } from '@/pages/ethereum/bridges/hooks/useBridgeTables';
import { useContractChanges } from '@/pages/ethereum/bridges/hooks/useContractChanges';

import { ChangeTimeline } from './components/ChangeTimeline';
import { ChangesSkeleton } from './components/ChangesSkeleton';
import { changeEvents } from './utils/changes';

const TABLES = [BRIDGE_TABLES.changes];

/** Bridge contract changes over the last 90 days, one plain sentence per transaction */
export function IndexPage(): JSX.Element {
  const { chain } = useSearch({ from: '/ethereum/bridges' });
  const { type } = useSearch({ from: '/ethereum/bridges/changes' });
  const navigate = useNavigate({ from: '/ethereum/bridges/changes' });
  const nowMs = useNow(60_000);
  const { status, has } = useBridgeTables(TABLES);
  const ready = status === 'ready';
  const today = completeBucketEnd('day', nowMs);
  const changes = useContractChanges(today - HISTORY_DAYS * DAY_SECONDS, today, ready && has(BRIDGE_TABLES.changes));
  const isLoading = status === 'loading' || changes.isLoading;

  const events = changeEvents(changes.rows, chain);
  const types = (Object.keys(CHANGE_TYPES) as ChangeType[]).filter(
    t => t === type || events.some(event => event.types.includes(t))
  );
  const shown = type ? events.filter(event => event.types.includes(type)) : events;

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
      {status === 'error' && <Alert variant="error" title="Could not load contract changes" />}
      {changes.error && (
        <Alert variant="error" title="Could not load contract changes" description={changes.error.message} />
      )}
      {!changes.error && isLoading && <ChangesSkeleton />}
      {!changes.error && ready && !isLoading && changes.rows.length === 0 && <NoBridgeData reason="rows" />}
      {!changes.error && ready && !isLoading && changes.rows.length > 0 && <ChangeTimeline events={shown} />}
    </Container>
  );
}
