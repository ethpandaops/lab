import type { JSX } from 'react';
import { Link } from '@tanstack/react-router';
import clsx from 'clsx';
import { ClientLabel } from '@/components/Ethereum/ClientLabel';
import { totalCount, type ClientReadiness, type StakeCounted } from '@/pages/ethereum/forks/utils/required-releases';
import { formatShare } from '@/utils/number';
import { STATES } from './states';

const rowClassName = 'grid items-center gap-x-3 px-card-inset md:gap-x-4';

/** A client's required version, linked to its page */
export function VersionLink({ client, version }: { client: string; version: string }): JSX.Element {
  return (
    <Link
      to="/ethereum/clients/$client/$version"
      params={{ client, version }}
      className="font-mono text-xs/5 font-medium whitespace-nowrap text-foreground underline decoration-foreground-25 underline-offset-4 hover:decoration-foreground"
    >
      {version}
    </Link>
  );
}

/** The version each client needs and, once counted, its share of all stake split by state, every bar on one scale */
export function ClientStake({
  clients,
  showStake,
  stake,
  otherLabel,
  versionHiddenBy,
}: {
  clients: ClientReadiness[];
  /** Whether the shares are known; without them the list still names the versions */
  showStake: boolean;
  stake: StakeCounted;
  /** What the row of clients without a required version is called */
  otherLabel: string;
  /** Clients that show no version in what the shares count */
  versionHiddenBy?: ReadonlySet<string>;
}): JSX.Element {
  const states = STATES.filter(({ state }) => stake === 'all' || state !== 'unknown');
  const columns = stake === 'all' ? 'grid-cols-client-stake' : 'grid-cols-client-stake-known';
  const total = clients.reduce((sum, { counts }) => sum + totalCount(counts), 0);
  const largest = Math.max(...clients.map(({ counts }) => totalCount(counts)));
  return (
    <div className="mx-card-bleed mb-card-bleed border-t border-border">
      <div
        aria-hidden
        className={clsx(
          rowClassName,
          columns,
          'border-b border-border py-1.5 text-xs/5 font-medium text-foreground-70'
        )}
      >
        <span>Client</span>
        <span className="max-md:hidden">Needs</span>
        {showStake && (
          <>
            <span className="max-md:hidden">Stake</span>
            {states.map(({ state, label }) => (
              <span key={state} className="text-right whitespace-nowrap">
                {label}
              </span>
            ))}
          </>
        )}
      </div>
      <ul className="divide-y divide-border">
        {clients.map(({ client, minVersion, counts }) => (
          <li key={client ?? 'other'} className={clsx(rowClassName, columns, 'py-1.5 text-sm/6')}>
            {client && minVersion ? (
              <>
                <span className="flex max-md:col-start-1 max-md:row-start-1">
                  <ClientLabel client={client} noLink />
                </span>
                <span className="flex max-md:col-start-1 max-md:row-start-2">
                  <VersionLink client={client} version={minVersion} />
                </span>
              </>
            ) : (
              <span className="text-sm/5 text-foreground max-md:col-start-1 max-md:row-span-2 max-md:row-start-1 md:col-span-2">
                {otherLabel}
              </span>
            )}
            {showStake && (
              <>
                <div className="flex items-center gap-2 max-md:col-start-2 max-md:-col-end-1 max-md:row-start-2">
                  <div
                    aria-hidden
                    className="flex h-2.5 gap-px overflow-hidden rounded-2xs transition-all duration-500 motion-reduce:transition-none"
                    style={{ width: `${(totalCount(counts) / largest) * 100}%` }}
                  >
                    {STATES.filter(({ state }) => counts[state] > 0).map(({ state, fillClassName }) => (
                      <div
                        key={state}
                        className={clsx(fillClassName, 'transition-all duration-500 motion-reduce:transition-none')}
                        style={{ width: `${(counts[state] / totalCount(counts)) * 100}%` }}
                      />
                    ))}
                  </div>
                  {client && versionHiddenBy?.has(client) && (
                    <span className="text-xs/5 whitespace-nowrap text-foreground-70">Version hidden</span>
                  )}
                </div>
                <dl className="contents">
                  {states.map(({ state, label }) => (
                    <div key={state} className="text-right max-md:row-start-1">
                      <dt className="sr-only">{label}</dt>
                      <dd
                        className={clsx(
                          'tabular-nums',
                          state === 'updated' ? 'font-semibold text-foreground' : 'text-foreground-80'
                        )}
                      >
                        {formatShare(counts[state] / total)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
