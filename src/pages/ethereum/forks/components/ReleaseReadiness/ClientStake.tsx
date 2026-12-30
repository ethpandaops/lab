import type { JSX } from 'react';
import clsx from 'clsx';
import { Link } from '@tanstack/react-router';
import { ClientLabel } from '@/components/Ethereum/ClientLabel';
import { totalCount, type ClientReadiness } from '@/pages/ethereum/forks/utils/required-releases';
import { formatShare } from '@/utils/number';
import { STATES } from './states';

/** The version each client needs, and its share of all stake split by state, every bar on one scale */
export function ClientStake({
  clients,
  otherLabel,
  versionHiddenBy,
}: {
  clients: ClientReadiness[];
  /** What the row of clients without a required version is called */
  otherLabel: string;
  /** Clients that show no version in what the shares count */
  versionHiddenBy?: ReadonlySet<string>;
}): JSX.Element {
  const total = clients.reduce((sum, { counts }) => sum + totalCount(counts), 0);
  const largest = Math.max(...clients.map(({ counts }) => totalCount(counts)));
  return (
    <div className="mx-card-bleed mb-card-bleed text-sm/6">
      <div
        aria-hidden
        className="hidden border-b border-border px-card-inset pb-2 text-xs/5 font-medium text-foreground-70 md:grid md:grid-cols-client-stake md:gap-4"
      >
        <span>Client and required version</span>
        <span>Share of all stake</span>
        {STATES.map(({ state, label }) => (
          <span key={state} className="text-right">
            {label}
          </span>
        ))}
      </div>
      <ul className="divide-y divide-border">
        {clients.map(({ client, minVersion, counts }) => (
          <li
            key={client ?? 'other'}
            className="flex flex-col gap-2 px-card-inset py-3 md:grid md:grid-cols-client-stake md:items-center md:gap-4 md:py-2.5"
          >
            <div className="flex items-center justify-between gap-3">
              {client ? (
                <span className="flex items-center gap-2">
                  <ClientLabel client={client} noLink />
                  {versionHiddenBy?.has(client) && (
                    <span className="text-xs/5 whitespace-nowrap text-foreground-70">Version hidden</span>
                  )}
                </span>
              ) : (
                <span className="text-foreground">{otherLabel}</span>
              )}
              {client && minVersion && (
                <Link
                  to="/ethereum/clients/$client/$version"
                  params={{ client, version: minVersion }}
                  className="font-mono text-xs/6 whitespace-nowrap text-foreground underline decoration-foreground-25 underline-offset-4 hover:decoration-foreground"
                >
                  {minVersion}
                </Link>
              )}
            </div>
            <div
              aria-hidden
              className={clsx(
                'flex h-3 gap-px overflow-hidden rounded-2xs',
                totalCount(counts) === 0 && 'max-md:hidden'
              )}
            >
              {STATES.filter(({ state }) => counts[state] > 0).map(({ state, fillClassName }) => (
                <div key={state} className={fillClassName} style={{ width: `${(counts[state] / largest) * 100}%` }} />
              ))}
            </div>
            <dl className="flex justify-between md:contents">
              {STATES.map(({ state, label }) => (
                <div key={state} className="flex gap-1.5 text-xs/5 md:justify-end md:text-sm/6">
                  <dt className="text-foreground-70 md:sr-only">{label}</dt>
                  <dd className="font-medium text-foreground tabular-nums">{formatShare(counts[state] / total)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}
