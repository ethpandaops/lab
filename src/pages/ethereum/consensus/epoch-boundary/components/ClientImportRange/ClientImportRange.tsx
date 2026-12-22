import type { JSX } from 'react';
import clsx from 'clsx';
import { ClientLogo } from '@/components/Ethereum/ClientLogo';
import {
  MIN_SAMPLE,
  type ClientImport,
  type TimingValue,
} from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

/** Filled against hollow, so the two read apart without their colours */
const SLOT_0_DOT = 'bg-primary';
const BASELINE_DOT = 'border-2 border-muted bg-surface';

/** The range needs about 100px, which the two-column card lacks between lg and xl; its key goes with it */
const RANGE_CELL = 'hidden sm:table-cell lg:hidden xl:table-cell';
const RANGE_KEY = 'hidden sm:inline-block lg:hidden xl:inline-block';

const known = (v: TimingValue): v is { ms: number; n: number } => v.ms !== null && v.n >= MIN_SAMPLE;

/** Block to head on each receiving client, from slots 2–31 to slot 0 */
export function ClientImportRange({ clients }: { clients: ClientImport[] }): JSX.Element {
  const rows = clients
    .flatMap(({ client, slot0, rest }) =>
      known(slot0) && known(rest) ? [{ client, slot0: slot0.ms, rest: rest.ms }] : []
    )
    .sort((a, b) => b.slot0 - a.slot0);
  const max = Math.max(1, ...rows.flatMap(r => [r.slot0, r.rest]));
  const at = (ms: number): string => `${(ms / max) * 100}%`;

  return (
    <table className="w-full text-xs sm:text-sm">
      <thead>
        <tr className="text-xs text-muted *:pb-2 *:font-medium">
          <th scope="col" className="text-left">
            Client
          </th>
          <th scope="col" className={clsx('w-2/5', RANGE_CELL)}>
            <span className="sr-only">Range</span>
          </th>
          <th scope="col" className="text-right whitespace-nowrap">
            <span aria-hidden className={clsx('mr-1.5 size-2 rounded-full', RANGE_KEY, SLOT_0_DOT)} />
            Slot 0
          </th>
          <th scope="col" className="pl-3 text-right whitespace-nowrap">
            <span aria-hidden className={clsx('mr-1.5 size-2 rounded-full', RANGE_KEY, BASELINE_DOT)} />
            Slots 2–31
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(r => (
          <tr key={r.client} className="border-t border-border *:py-2.5">
            <th scope="row" className="font-normal text-foreground">
              <span className="flex items-center gap-2 capitalize">
                <ClientLogo client={r.client} size={16} noLink decorative />
                {r.client}
              </span>
            </th>
            <td className={clsx('px-4', RANGE_CELL)} aria-hidden>
              <span className="relative block h-3">
                <span
                  className="absolute top-1 h-1 bg-border"
                  style={{ left: at(Math.min(r.rest, r.slot0)), width: at(Math.abs(r.slot0 - r.rest)) }}
                />
                <span
                  className={clsx('absolute top-1.5 size-2.5 -translate-1/2 rounded-full', BASELINE_DOT)}
                  style={{ left: at(r.rest) }}
                />
                <span
                  className={clsx('absolute top-1.5 size-2.5 -translate-1/2 rounded-full', SLOT_0_DOT)}
                  style={{ left: at(r.slot0) }}
                />
              </span>
            </td>
            <td className="text-right font-semibold whitespace-nowrap text-foreground tabular-nums">
              {r.slot0.toLocaleString()} ms
            </td>
            <td className="text-right whitespace-nowrap text-muted tabular-nums">{r.rest.toLocaleString()} ms</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
