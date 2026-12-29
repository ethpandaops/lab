import type { JSX, ReactNode } from 'react';
import clsx from 'clsx';
import { ArrowTopRightOnSquareIcon } from '@heroicons/react/16/solid';
import { ClientLabel } from '@/components/Ethereum/ClientLabel';
import { MultiLineChart } from '@/components/Charts/MultiLine';
import { useNow } from '@/hooks/useNow';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useVersionCounts } from '@/pages/ethereum/clients/hooks/useVersionCounts';
import { secondsToCountdown } from '@/pages/ethereum/forks/components/ForkShared/countdown';
import {
  summariseReadiness,
  totalBlocks,
  type ReleaseReadinessSummary,
  type RequiredRelease,
  type StateCounts,
} from '@/pages/ethereum/forks/utils/required-releases';
import { formatShare } from '@/utils/number';
import { completeBucketEnd } from '@/utils/time';

const DAY = 86400;
export type State = keyof StateCounts;
export const LABEL: Record<State, string> = { updated: 'Updated', old: 'Not updated', unknown: "Can't tell" };
export const FILL: Record<State, string> = {
  updated: 'bg-success',
  old: 'bg-warning-30',
  unknown: 'bg-hatch bg-muted-10',
};
export const ORDER: State[] = ['updated', 'old', 'unknown'];

export interface Data {
  summary: ReleaseReadinessSummary;
  share: Record<State, number>;
  total: number;
  gained: number;
}

export function useData(release: RequiredRelease, activatesAt: number): Data | null {
  const nowMs = useNow(60_000);
  const to = completeBucketEnd('hour', Math.min(nowMs, activatesAt * 1000));
  const from = to - 11 * DAY;
  const { rows, isLoading } = useVersionCounts({ grain: 'hourly', layer: 'consensus', from, to, retry: 3 });
  if (isLoading || rows.length === 0) return null;
  const summary = summariseReadiness(rows, release, from, to);
  const total = totalBlocks(summary.latest);
  const share = {
    updated: summary.latest.updated / total,
    old: summary.latest.old / total,
    unknown: summary.latest.unknown / total,
  };
  const before = summary.trend.find(p => p.time === to - DAY);
  const gained = before ? share.updated - before.counts.updated / totalBlocks(before.counts) : 0;
  return { summary, share, total, gained };
}

export const points = (x: number): string => (x * 100).toFixed(1);

export function Countdown({ at, align = 'end' }: { at: number; align?: 'end' | 'start' | 'between' }): JSX.Element {
  const now = Math.floor(useNow() / 1000);
  const c = secondsToCountdown(Math.max(0, at - now));
  const cells: Array<[number, string]> = [
    [c.days, 'days'],
    [c.hours, 'hours'],
    [c.minutes, 'min'],
    [c.seconds, 'sec'],
  ];
  return (
    <div className={clsx('flex gap-5', align === 'end' && 'sm:justify-end', align === 'between' && 'justify-between')}>
      {cells.map(([value, unit]) => (
        <div key={unit}>
          <div className="text-3xl/9 font-semibold tracking-tight text-accent tabular-nums">
            {String(value).padStart(unit === 'days' ? 1 : 2, '0')}
          </div>
          <div className="text-xs/5 text-muted">{unit}</div>
        </div>
      ))}
    </div>
  );
}

/** The three shares as one bar, with the half mark and how far the updated part is from it */
export function StakeBar({ share, tall = true }: { share: Record<State, number>; tall?: boolean }): JSX.Element {
  const gap = 0.5 - share.updated;
  return (
    <div className="relative pt-8 pb-7">
      <div className={clsx('flex gap-0.5 overflow-hidden rounded-sm', tall ? 'h-14' : 'h-8')}>
        {ORDER.filter(s => share[s] > 0).map(s => (
          <div key={s} className={FILL[s]} style={{ width: `${share[s] * 100}%` }} />
        ))}
      </div>
      <div className="absolute top-0 bottom-7 left-1/2 -ml-px border-l-2 border-foreground">
        <span className="absolute top-0 left-2 text-sm/6 font-semibold whitespace-nowrap text-foreground">
          Half of stake
        </span>
      </div>
      {gap > 0 && (
        <div
          className="absolute bottom-0 flex h-6 items-center gap-1 text-xs/5 font-medium whitespace-nowrap text-foreground sm:gap-2"
          style={{ left: `${share.updated * 100}%`, width: `${gap * 100}%` }}
        >
          <span className="h-2 w-px bg-muted" />
          <span className="-ml-1 h-px flex-1 bg-muted sm:-ml-2" />
          <span className="tabular-nums">{points(gap)} points to half</span>
          <span className="-mr-1 h-px flex-1 bg-muted sm:-mr-2" />
          <span className="h-2 w-px bg-muted" />
        </div>
      )}
    </div>
  );
}

const NOTE: Record<State, string> = {
  updated: 'On a version that applies the change',
  old: 'On an older version',
  unknown: 'Version not shown, or not certain',
};

export function Legend({
  share,
  notes = true,
  solid = false,
}: {
  share: Record<State, number>;
  notes?: boolean;
  solid?: boolean;
}): JSX.Element {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
      {ORDER.map(s => (
        <div key={s} className="flex gap-3">
          <span
            className={clsx('mt-1 size-4 shrink-0 rounded-xs', solid && s === 'unknown' ? 'bg-muted-50' : FILL[s])}
          />
          <div className="flex min-w-0 flex-1 flex-wrap content-start items-baseline gap-x-2">
            <dt className="text-sm/6 font-medium text-foreground">{LABEL[s]}</dt>
            <dd className="text-sm/6 font-semibold text-foreground tabular-nums">{formatShare(share[s])}</dd>
            {notes && <dd className="basis-full text-xs/5 text-muted">{NOTE[s]}</dd>}
          </div>
        </div>
      ))}
    </dl>
  );
}

/** The stack with updated at the bottom and can't tell at the top, up to activation */
export function Trend({
  summary,
  activatesAt,
  height,
  only = false,
}: {
  summary: ReleaseReadinessSummary;
  activatesAt: number;
  height: number;
  only?: boolean;
}): JSX.Element {
  const colors = useThemeColors();
  const start = summary.trend[0]?.time ?? 0;
  const pct = (c: StateCounts, s: State): number => Number(((c[s] / totalBlocks(c)) * 100).toFixed(1));
  const color = { updated: colors.success, old: colors.warning, unknown: colors.muted };
  const opacity = { updated: 0.9, old: 0.22, unknown: 0.45 };
  return (
    <MultiLineChart
      series={[
        ...ORDER.filter(s => !only || s === 'updated').map(s => ({
          name: LABEL[s],
          data: summary.trend.map(p => [p.time, pct(p.counts, s)] as [number, number]),
          color: color[s],
          stack: 'share',
          showArea: true,
          areaOpacity: opacity[s],
          showSymbol: false,
        })),
        {
          name: 'Half of stake',
          data: [
            [start, 50],
            [activatesAt, 50],
          ] as Array<[number, number]>,
          color: colors.foreground,
          lineStyle: 'dashed' as const,
          showSymbol: false,
        },
      ]}
      xAxis={{ type: 'time', min: start, max: activatesAt + DAY / 2 }}
      yAxis={{ min: 0, max: only ? 60 : 100, formatter: v => `${v}%` }}
      markLines={[{ xValue: activatesAt, label: 'Pause starts', color: colors.foreground }]}
      height={height}
      showLegend={only}
      legendPosition="top"
    />
  );
}

export const VERSIONS: Array<{ client: string; version?: string; repo?: string }> = [
  { client: 'lighthouse', version: 'v9.0.0', repo: 'sigp/lighthouse' },
  { client: 'prysm', version: 'v7.5.0', repo: 'OffchainLabs/prysm' },
  { client: 'teku', version: '26.12.1', repo: 'Consensys-Incorporated/teku' },
  { client: 'nimbus', version: 'v26.12.1', repo: 'status-im/nimbus-eth2' },
  { client: 'lodestar', version: 'v2.1.1', repo: 'ChainSafe/lodestar' },
  { client: 'silver', version: 'v0.1.0-alpha.33', repo: 'gattaca-com/silver' },
  { client: 'grandine' },
  { client: 'ethlambda' },
];

export function VersionLink({ client }: { client: string }): JSX.Element {
  const v = VERSIONS.find(x => x.client === client);
  if (!v?.version) return <span className="text-xs/5 text-muted">Pending</span>;
  return (
    <a
      href={`https://github.com/${v.repo}/releases/tag/${v.version}`}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 font-mono text-xs/5 text-primary hover:underline"
    >
      {v.version}
      <ArrowTopRightOnSquareIcon className="size-3" />
    </a>
  );
}

/** A row per client: the version it needs, and its stake split by state on one scale */
export function ClientRows({ data, all = false }: { data: Data; all?: boolean }): JSX.Element {
  const max = Math.max(...data.summary.clients.map(c => totalBlocks(c.counts)));
  const shown = data.summary.clients.filter(c => all || totalBlocks(c.counts) > 0);
  const cols = 'sm:grid sm:grid-cols-[11rem_9rem_1fr_5rem_5rem_5rem] sm:items-center sm:gap-4';
  return (
    <div className="-mx-4 -mb-4 sm:-mx-5 sm:-mb-5">
      <div className={clsx('hidden border-b border-border px-5 pb-2 text-xs/5 font-medium text-muted', cols)}>
        <span>Client</span>
        <span>Needs</span>
        <span>Share of all stake</span>
        {ORDER.map(s => (
          <span key={s} className="text-right">
            {LABEL[s]}
          </span>
        ))}
      </div>
      <div className="divide-y divide-border">
        {shown.map(c => (
          <div key={c.client ?? 'other'} className={clsx('px-4 py-3 sm:px-5 sm:py-2.5', cols)}>
            <div className="flex items-center justify-between">
              {c.client ? (
                <ClientLabel client={c.client} noLink />
              ) : (
                <span className="text-sm/6">Other or not shown</span>
              )}
              <span className="sm:hidden">{c.client && <VersionLink client={c.client} />}</span>
            </div>
            <span className="max-sm:hidden">{c.client && <VersionLink client={c.client} />}</span>
            <div className="my-2 flex h-3 gap-px overflow-hidden rounded-xs sm:my-0">
              {ORDER.filter(s => c.counts[s] > 0).map(s => (
                <div key={s} className={FILL[s]} style={{ width: `${(c.counts[s] / max) * 100}%` }} />
              ))}
            </div>
            <div className="flex justify-between text-xs/5 tabular-nums sm:contents sm:text-sm/6">
              {ORDER.map(s => (
                <span
                  key={s}
                  className={clsx('sm:text-right', s === 'updated' ? 'font-medium text-foreground' : 'text-muted')}
                >
                  <span className="sm:hidden">{LABEL[s]} </span>
                  {formatShare(c.counts[s] / data.total)}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
      {all && (
        <p className="border-t border-border px-4 py-3 text-xs/5 text-muted sm:px-5">
          Releases for Grandine and Ethlambda are pending. Execution clients don’t need an update for this, unless yours
          has a built-in consensus client.
        </p>
      )}
    </div>
  );
}

export function A({ href, children }: { href: string; children: ReactNode }): JSX.Element {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
      {children}
    </a>
  );
}
export const EIP = 'https://eips.ethereum.org/EIPS/eip-8560';
export const EF = 'https://blog.ethereum.org/en/2026/12/29/cl-upgrade-jan727';
