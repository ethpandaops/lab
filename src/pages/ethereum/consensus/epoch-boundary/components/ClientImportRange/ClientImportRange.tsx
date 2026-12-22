import type { JSX } from 'react';
import clsx from 'clsx';
import { ClientLogo } from '@/components/Ethereum/ClientLogo';
import { TimeValue } from '@/pages/ethereum/consensus/epoch-boundary/components/TimeValue';
import {
  hasEnoughSamples,
  timeDifference,
  type ClientImport,
} from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

/** Filled against hollow, so the two read apart without their colours */
const SLOT_0_DOT = 'bg-primary';
const BASELINE_DOT = 'border-2 border-muted bg-surface';

/** The range needs about 100px, which the two-column card lacks between lg and xl; its key goes with it */
const RANGE_CELL = 'hidden sm:table-cell lg:hidden xl:table-cell';
const RANGE_KEY = 'hidden sm:inline-block lg:hidden xl:inline-block';

/** Block to head on each receiving client at slot 0 and slots 2–31, the slowest first and those with too few samples last */
export function ClientImportRange({ clients }: { clients: ClientImport[] }): JSX.Element {
  const rows = clients
    .map(({ client, slot0, rest }) => ({
      client,
      slot0,
      rest,
      range: hasEnoughSamples(slot0) && hasEnoughSamples(rest) ? { slot0: slot0.ms, rest: rest.ms } : undefined,
    }))
    .sort((a, b) => (b.range?.slot0 ?? -1) - (a.range?.slot0 ?? -1));
  const max = Math.max(1, ...rows.flatMap(({ range }) => (range ? [range.slot0, range.rest] : [])));
  const at = (ms: number): string => `${(ms / max) * 100}%`;

  return (
    <table className="w-full text-xs sm:text-sm">
      <thead>
        <tr className="text-xs text-muted *:pb-2 *:font-medium">
          <th scope="col" className="text-left">
            Client
          </th>
          <th scope="col" className={clsx('w-1/4', RANGE_CELL)}>
            <span className="sr-only">Range</span>
          </th>
          <th scope="col" className="text-right whitespace-nowrap">
            <span aria-hidden className={clsx('mr-1.5 size-2 rounded-full', RANGE_KEY, SLOT_0_DOT)} />
            Slot 0
          </th>
          <th scope="col" className="pl-2 text-right whitespace-nowrap sm:pl-3">
            <span aria-hidden className={clsx('mr-1.5 size-2 rounded-full', RANGE_KEY, BASELINE_DOT)} />
            Slots 2–31
          </th>
          <th scope="col" className="pl-2 text-right sm:pl-3">
            Difference
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(r => (
          <tr key={r.client} className="border-t border-border align-top *:py-2.5">
            <th scope="row" className="font-normal text-foreground">
              <span className="flex items-center gap-2 capitalize">
                <ClientLogo client={r.client} size={16} noLink decorative />
                {r.client}
              </span>
            </th>
            <td className={clsx('px-3', RANGE_CELL)} aria-hidden>
              {r.range && (
                <span className="relative mt-1 block h-3">
                  <span
                    className="absolute top-1 h-1 bg-border"
                    style={{
                      left: at(Math.min(r.range.rest, r.range.slot0)),
                      width: at(Math.abs(r.range.slot0 - r.range.rest)),
                    }}
                  />
                  <span
                    className={clsx('absolute top-1.5 size-2.5 -translate-1/2 rounded-full', BASELINE_DOT)}
                    style={{ left: at(r.range.rest) }}
                  />
                  <span
                    className={clsx('absolute top-1.5 size-2.5 -translate-1/2 rounded-full', SLOT_0_DOT)}
                    style={{ left: at(r.range.slot0) }}
                  />
                </span>
              )}
            </td>
            <td className="text-right">
              <TimeValue value={r.slot0} />
            </td>
            <td className="pl-2 text-right sm:pl-3">
              <TimeValue value={r.rest} muted />
            </td>
            <td className="pl-2 text-right whitespace-nowrap text-foreground tabular-nums sm:pl-3">
              {timeDifference(r.slot0, r.rest)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
