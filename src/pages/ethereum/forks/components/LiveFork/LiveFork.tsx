import type { JSX } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowTopRightOnSquareIcon } from '@heroicons/react/16/solid';
import { Timestamp } from '@/components/DataDisplay/Timestamp';
import { Epoch } from '@/components/Ethereum/Epoch';
import { Slot } from '@/components/Ethereum/Slot';
import { Card } from '@/components/Layout/Card';
import { ChangeDescription, ChangeIcon, ChangeName } from '@/pages/ethereum/forks/components/ChangeName';
import { Facts } from '@/pages/ethereum/forks/components/ForkShared';
import { formatLiveFor, type BlobChange, type ForkChange } from '@/pages/ethereum/forks/utils/fork-timeline';
import { SLOTS_PER_EPOCH } from '@/utils/beacon';

const LINK_CLASS_NAME =
  'inline-flex items-center gap-1 text-xs/5 text-foreground underline decoration-foreground-25 underline-offset-4 hover:decoration-foreground';

/** The fork the network runs now */
export function LiveFork({
  change,
  blobs,
}: {
  change: ForkChange;
  /** The blob limit in force, when the network's configuration has one */
  blobs?: BlobChange;
}): JSX.Element {
  const { fork, epoch, at } = change;
  const { combinedName, executionName } = fork;
  const links = [
    {
      label: 'Forkcast',
      href: combinedName ? `https://forkcast.org/upgrade/${combinedName}` : 'https://forkcast.org',
    },
    { label: 'Roadmap', href: 'https://ethereum.org/en/roadmap/' },
  ];
  return (
    <Card header={<h2 className="text-sm/6 font-semibold text-foreground">Live now</h2>}>
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-4">
          <ChangeIcon change={change} size="lg" />
          <div className="min-w-0">
            <h3 className="flex flex-wrap items-baseline gap-x-2 text-xl/7 tracking-tight">
              <ChangeName change={change} />
            </h3>
            <ChangeDescription change={change} />
          </div>
        </div>
        <Facts
          facts={[
            { label: 'Activated', value: <Timestamp timestamp={at} format="date" /> },
            { label: 'Live for', value: formatLiveFor(change.liveFor) },
            { label: 'Epoch', value: <Epoch epoch={epoch} /> },
            { label: 'Slot', value: <Slot slot={epoch * SLOTS_PER_EPOCH} /> },
            ...(executionName
              ? [{ label: 'Execution name', value: <span className="capitalize">{executionName}</span> }]
              : []),
            ...(blobs ? [{ label: 'Max blobs per block', value: blobs.maxBlobs }] : []),
          ]}
        />
        <ul className="flex flex-wrap gap-x-4 gap-y-2">
          <li>
            <Link to="/ethereum/live" className={LINK_CLASS_NAME}>
              Live view
            </Link>
          </li>
          {links.map(({ label, href }) => (
            <li key={href}>
              <a href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS_NAME}>
                {label}
                <ArrowTopRightOnSquareIcon aria-hidden className="size-3.5 text-foreground-60" />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
