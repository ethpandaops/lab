import type { JSX } from 'react';
import clsx from 'clsx';
import { ArrowTopRightOnSquareIcon } from '@heroicons/react/16/solid';
import { Card } from '@/components/Layout/Card';
import { OutLink, PanelNote } from '@/components/Overlays/PanelNote';
import { Activation } from '@/pages/ethereum/forks/components/ForkShared';
import { BLS_VALIDATORS_NAME } from '@/pages/ethereum/forks/utils/bls-validators';
import {
  daysUntil,
  FORK_NAMES,
  formatForkDay,
  type ForkStanding,
  type PlannedFork,
} from '@/pages/ethereum/forks/utils/planned-forks';

const TAGS: Record<ForkStanding, string> = {
  live: 'Live',
  scheduled: 'Scheduled',
  target: 'Target',
  undated: 'No date',
};

const inDays = (days: number): string => (days === 1 ? '1 day' : `${days} days`);

/** The time left to the next of the two forks that change something for 0x00 validators */
function NextFork({ heze, izar, now }: { heze: PlannedFork; izar: PlannedFork; now: number }): JSX.Element {
  const next = heze.standing === 'live' || (heze.at === undefined && izar.at !== undefined) ? izar : heze;
  const name = FORK_NAMES[next.name];
  if (next.standing === 'scheduled' && next.at !== undefined) {
    return (
      <div className="md:text-right">
        <p className="text-sm/5 font-semibold text-foreground">{name}</p>
        <Activation at={next.at} />
      </div>
    );
  }
  const later = next === heze && izar.standing === 'target' && izar.at !== undefined ? daysUntil(izar.at, now) : null;
  const [title, detail] =
    next.standing === 'live'
      ? [`${name} is live`, 'The count below is from just before it.']
      : next.standing === 'target' && next.at !== undefined
        ? [
            daysUntil(next.at, now) === 0
              ? `${name} is aimed at today`
              : `${inDays(daysUntil(next.at, now))} to ${name}`,
            later === null ? 'A target, not confirmed.' : `${later} to Izar. Targets, not confirmed.`,
          ]
        : [`${name} has no date`, 'Nothing to count down to yet.'];
  return (
    <div className="md:text-right">
      <p className="text-2xl/8 font-semibold tracking-tight text-foreground tabular-nums">{title}</p>
      <p className="text-xs/5 text-foreground-70">{detail}</p>
    </div>
  );
}

function Stop({ fork, text, isLast = false }: { fork: PlannedFork; text: string; isLast?: boolean }): JSX.Element {
  const { name, standing } = fork;
  const isAgreed = standing === 'live' || standing === 'scheduled';
  const matters = name !== 'gloas';
  return (
    <li
      className={clsx(
        'relative pt-5 pr-2.5 text-xs/4.5 text-foreground-70 sm:col-span-1',
        name === 'heze' ? 'col-span-2' : 'col-span-3'
      )}
    >
      <span
        aria-hidden
        className={clsx(
          'absolute top-1.25 left-0 border-t-2 border-foreground-25',
          isLast ? 'right-1/3' : 'right-0',
          !isAgreed && 'border-dashed'
        )}
      />
      <span
        aria-hidden
        className={clsx(
          'absolute top-0 left-0 size-3 rounded-full border-2',
          matters ? 'border-danger' : 'border-foreground',
          isAgreed ? (matters ? 'bg-danger' : 'bg-foreground') : 'bg-surface'
        )}
      />
      <p className="text-sm/5 font-semibold text-foreground">{FORK_NAMES[name]}</p>
      <p className="flex flex-wrap items-center gap-x-1.5 tabular-nums">
        {formatForkDay(fork)}
        <span
          className={clsx(
            'rounded-xs px-1 text-2xs/4 outline -outline-offset-1',
            isAgreed ? 'bg-foreground-12 text-foreground outline-transparent' : 'outline-foreground-40 outline-dashed'
          )}
        >
          {TAGS[standing]}
        </span>
      </p>
      <p className="mt-0.5">{text}</p>
    </li>
  );
}

const LINKS = [
  { label: 'EIP-8365', href: 'https://eips.ethereum.org/EIPS/eip-8365' },
  { label: 'EF announcement', href: 'https://blog.ethereum.org/en/2026/12/31/disallow-new-0x00-validators' },
];

/** What EIP-8365 does, when the forks are due, and what each does to 0x00 validators */
export function ForkPlan({
  gloas,
  heze,
  izar,
  now,
}: {
  gloas: PlannedFork;
  heze: PlannedFork;
  izar: PlannedFork;
  now: number;
}): JSX.Element {
  return (
    <Card>
      <div className="flex flex-col justify-between gap-x-6 gap-y-3 md:flex-row">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h1 className="text-2xl/8 font-semibold tracking-tight text-foreground">{BLS_VALIDATORS_NAME}</h1>
            <PanelNote
              about="the fork dates"
              steps={[
                { key: 'scheduled', text: 'Scheduled: the date is agreed.' },
                {
                  key: 'target',
                  text: (
                    <>
                      Target: the earliest date shown on a{' '}
                      <OutLink href="https://forkcast.org/calls/acde/252/">developer call</OutLink>. Nobody has agreed
                      to it, and it can slip.
                    </>
                  ),
                },
              ]}
              doubts={[
                {
                  question: 'Are the rules final?',
                  answer:
                    'No. EIP-8365 and the EF say deposits still queued at Heze are lost, while the newest spec spares them.',
                },
                {
                  question: 'What about existing ones?',
                  answer:
                    'EIP-8365 leaves them alone. EIP-8433 would exit them, but no upgrade has it. Separately, the EF expects Izar to end conversions and exit whoever is left, with their ETH locked. An open proposal would keep conversions.',
                },
              ]}
            />
          </div>
          <p className="text-xs/5 text-foreground-70">
            From Heze, a deposit that would create one is skipped and its ETH is lost. Existing ones don&apos;t change.
          </p>
          <ul className="mt-1 flex gap-x-4">
            {LINKS.map(({ label, href }) => (
              <li key={href}>
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs/5 text-foreground underline decoration-foreground-25 underline-offset-4 hover:decoration-foreground"
                >
                  {label}
                  <ArrowTopRightOnSquareIcon aria-hidden className="size-3.5 text-foreground-60" />
                </a>
              </li>
            ))}
          </ul>
        </div>
        <NextFork heze={heze} izar={izar} now={now} />
      </div>
      <ol className="mt-4 grid grid-cols-8 border-t border-border pt-4.5 sm:grid-cols-3">
        <Stop fork={gloas} text="Nothing changes for 0x00" />
        <Stop fork={heze} text="Deposits for new 0x00 validators lose their ETH" />
        <Stop fork={izar} text="Separate plan: end conversions and lock what's left" isLast />
      </ol>
    </Card>
  );
}
