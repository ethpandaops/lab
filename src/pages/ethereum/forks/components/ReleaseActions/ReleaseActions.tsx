import type { JSX } from 'react';
import clsx from 'clsx';
import { ArrowTopRightOnSquareIcon, CheckIcon, MinusIcon } from '@heroicons/react/16/solid';
import { ClientLogo } from '@/components/Ethereum/ClientLogo';
import { ReleasePicture } from '@/pages/ethereum/forks/components/ReleasePicture';
import { VersionLink } from '@/pages/ethereum/forks/components/VersionLink';
import type { RequiredRelease } from '@/pages/ethereum/forks/utils/required-releases';
import { formatDay } from '@/pages/ethereum/forks/utils/format-day';
import { formatClientName } from '@/utils/graffiti';
import { PauseTimeline } from './PauseTimeline';

const LINK_CLASS_NAME =
  'inline-flex items-center gap-1 text-xs/5 text-foreground underline decoration-foreground-25 underline-offset-4 hover:decoration-foreground';

/** The version each client needs, with a link to the official list for the clients that had none when this was written */
function Versions({ release }: { release: RequiredRelease }): JSX.Element {
  const { minVersions, pendingClients = [], versionList } = release;
  return (
    <div className="flex gap-x-6 gap-y-2.5 text-xs/4 text-foreground-70 max-xl:flex-col">
      <h3 className="flex shrink-0 gap-x-1 xl:flex-col">
        <span className="font-semibold text-foreground">Update to</span> or later
      </h3>
      <ul
        aria-label="Versions needed"
        className="flex grow flex-wrap gap-y-1.5 max-sm:-mr-4 sm:grid sm:grid-cols-4 sm:gap-x-6 sm:gap-y-2.5 xl:flex xl:flex-nowrap xl:justify-between"
      >
        {[...Object.keys(minVersions), ...pendingClients].map(client => {
          const version = minVersions[client];
          return (
            <li key={client} className="flex min-w-1/2 items-center gap-1 whitespace-nowrap sm:min-w-0 sm:gap-2">
              <ClientLogo client={client} size={20} className="max-sm:size-3.5!" noLink decorative />
              <div className="flex items-baseline gap-1 sm:block">
                <div>{formatClientName(client)}</div>
                {version ? (
                  <VersionLink client={client} version={version} />
                ) : (
                  <a href={versionList.href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS_NAME}>
                    {versionList.label}
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The readers who have to update, or those who don't, under one answer */
function RoleGroup({ roles, mustUpdate }: { roles: RequiredRelease['roles']; mustUpdate: boolean }): JSX.Element {
  const Icon = mustUpdate ? CheckIcon : MinusIcon;
  return (
    <section
      className={clsx('flex items-center gap-x-4 rounded-sm p-3', mustUpdate ? 'bg-success-15' : 'bg-foreground-5')}
    >
      <h3
        className={clsx(
          'order-last ml-auto flex w-14 shrink-0 items-center gap-1 text-lg/6 font-semibold',
          mustUpdate ? 'text-success' : 'text-foreground-70'
        )}
      >
        <Icon aria-hidden className="size-5" />
        {mustUpdate ? 'Yes' : 'No'}
      </h3>
      <ul className="flex min-w-0 flex-col gap-3">
        {roles.map(({ picture, who, todo }, i) => (
          <ReleasePicture
            key={who}
            picture={picture}
            delay={i * 400}
            className="flex items-center gap-3 text-sm/5"
            pictureClassName="h-8 w-16 max-sm:hidden"
          >
            <div>
              <div className="font-semibold text-foreground">{who}</div>
              <div className="text-foreground-70">{todo}</div>
            </div>
          </ReleasePicture>
        ))}
      </ul>
    </section>
  );
}

/** Whether a reader has to update for a required release and what, beside what the update does and for how long */
export function ReleaseActions({
  release,
  activatesAt,
}: {
  release: RequiredRelease;
  /** When the change activates (unix seconds) */
  activatesAt: number;
}): JSX.Element {
  return (
    <section className="border-t border-border pt-4">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-4">
        <h2 className="text-base/6 font-semibold text-foreground">Do I need to update?</h2>
        <ul className="flex gap-x-4 sm:ml-auto">
          {release.links.map(({ label, href }) => (
            <li key={href}>
              <a href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS_NAME}>
                {label}
                <ArrowTopRightOnSquareIcon aria-hidden className="size-3.5 text-foreground-60" />
              </a>
            </li>
          ))}
        </ul>
      </div>
      <div className="mb-4 flex gap-x-12 gap-y-5 max-lg:flex-col">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <RoleGroup roles={release.roles.filter(({ mustUpdate }) => mustUpdate)} mustUpdate />
          <RoleGroup roles={release.roles.filter(({ mustUpdate }) => !mustUpdate)} mustUpdate={false} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <p className="text-sm/5 text-foreground">{release.change}</p>
          {release.pause && <PauseTimeline {...release.pause} from={formatDay(activatesAt)} />}
        </div>
      </div>
      <Versions release={release} />
    </section>
  );
}
