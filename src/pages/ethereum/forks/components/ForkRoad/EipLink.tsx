import type { JSX, ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { ChevronRightIcon } from '@heroicons/react/16/solid';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { useBlsCount } from '@/pages/ethereum/forks/hooks/useBlsCount';
import { useUpdatedShare } from '@/pages/ethereum/forks/hooks/useUpdatedShare';
import { BLS_VALIDATORS_NAME, BLS_VALIDATORS_SLUG } from '@/pages/ethereum/forks/utils/bls-validators';
import type { EipPage, NetworkChange } from '@/pages/ethereum/forks/utils/fork-timeline';
import { formatDay } from '@/pages/ethereum/forks/utils/format-day';
import { formatUpdatedShare, type RequiredRelease } from '@/pages/ethereum/forks/utils/required-releases';

const DAY = 86_400;
const whole = (value: number): string => value.toLocaleString('en-US');

/** The way to an EIP's page: its name and number, the figure worth knowing now, and a small graph of it */
function EipCard({
  slug,
  title,
  figure,
  graph,
  isLoading = false,
}: {
  slug: string;
  title: string;
  figure?: ReactNode;
  graph?: ReactNode;
  /** Keeps the graph's room */
  isLoading?: boolean;
}): JSX.Element {
  return (
    <Link
      to="/ethereum/forks/$fork"
      params={{ fork: slug }}
      className="block max-w-md rounded-xs px-3 py-2.5 outline -outline-offset-1 outline-border transition-colors hover:bg-foreground-5 focus-visible:outline-2 focus-visible:outline-foreground"
    >
      <span className="flex items-start justify-between gap-2">
        <span className="text-sm/5 font-semibold text-foreground">{title}</span>
        <ChevronRightIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-foreground-60" />
      </span>
      <span className="block text-xs/5 text-foreground-70 tabular-nums">
        <span className="whitespace-nowrap">{slug.toUpperCase()}</span>
        {figure && <> · {figure}</>}
      </span>
      {(graph || isLoading) && (
        <span className="mt-2 block h-12">{graph ?? <LoadingContainer className="h-7 w-full rounded-xs" />}</span>
      )}
    </Link>
  );
}

/** A count over time, from zero so that its height is the count */
function CountLine({ days }: { days: readonly { time: number; count: number }[] }): JSX.Element {
  const most = Math.max(...days.map(({ count }) => count), 1);
  const points = days.map(({ count }, i) => `${(i / (days.length - 1)) * 100},${24 - (count / most) * 22}`);
  const [first, last] = [days[0]!, days.at(-1)!];
  return (
    <>
      <svg aria-hidden viewBox="0 0 100 24" preserveAspectRatio="none" className="block h-7 w-full overflow-visible">
        <polygon points={`0,24 ${points.join(' ')} 100,24`} className="fill-foreground-15" />
        <polyline
          points={points.join(' ')}
          fill="none"
          strokeWidth={2}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          className="stroke-foreground"
        />
      </svg>
      <span className="flex justify-between text-xs/5 text-foreground-70 tabular-nums">
        <span>
          {whole(first.count)} on {formatDay(first.time)}
        </span>
        <span>{whole(last.count)}</span>
      </span>
    </>
  );
}

/** A share (0-1) as a bar, against the half that is needed */
function HalfBar({ share }: { share: number }): JSX.Element {
  return (
    <span className="relative block pt-2">
      <span className="block h-3 overflow-hidden rounded-2xs bg-foreground-15">
        <span className="block h-full bg-success" style={{ width: `${share * 100}%` }} />
      </span>
      <span aria-hidden className="absolute top-1 left-1/2 -ml-px h-5 border-l-2 border-foreground" />
      <span className="mt-2 block text-center text-xs/5 text-foreground-70">Half of stake</span>
    </span>
  );
}

function BlsValidatorsCard({ now }: { now: number }): JSX.Element {
  const { days, isLoading } = useBlsCount();
  const last = days.at(-1);
  const isLate = last && last.time < (Math.floor(now / DAY) - 1) * DAY;
  return (
    <EipCard
      slug={BLS_VALIDATORS_SLUG}
      title={BLS_VALIDATORS_NAME}
      figure={
        last && (
          <>
            <span className="font-semibold text-foreground">{whole(last.count)}</span>{' '}
            {isLate ? `on 0x00 on ${formatDay(last.time)}` : 'still on 0x00'}
          </>
        )
      }
      graph={days.length > 1 ? <CountLine days={days} /> : undefined}
      isLoading={isLoading}
    />
  );
}

/** A required release before it starts. The stop it is under has its name */
export function ReleaseCard({ release, now }: { release: RequiredRelease; now: number }): JSX.Element {
  const { share, isLoading } = useUpdatedShare(release, now);
  return (
    <EipCard
      slug={release.slug}
      title="Do I need to update?"
      figure={
        share !== undefined && (
          <>
            <span className="font-semibold text-foreground">{formatUpdatedShare(share, 0)}</span> looks updated
          </>
        )
      }
      graph={share !== undefined ? <HalfBar share={share} /> : undefined}
      isLoading={isLoading}
    />
  );
}

function StartedReleaseCard({ change: { id, name, release } }: { change: NetworkChange }): JSX.Element {
  const until = release?.pause?.until.name.replace(' upgrade', '');
  return (
    <EipCard
      slug={id}
      title={name}
      figure={
        <>
          <span className="font-semibold text-foreground">On</span>
          {until && ` until ${until}`}
        </>
      }
    />
  );
}

/** An EIP's page under the fork it belongs to */
export function EipLink({ page, now }: { page: EipPage; now: number }): JSX.Element {
  return page.kind === 'release' ? <StartedReleaseCard change={page.change} /> : <BlsValidatorsCard now={now} />;
}
