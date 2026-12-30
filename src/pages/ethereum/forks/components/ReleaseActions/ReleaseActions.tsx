import type { JSX } from 'react';
import clsx from 'clsx';
import { ArrowTopRightOnSquareIcon, CheckIcon, MinusIcon } from '@heroicons/react/16/solid';
import { Card } from '@/components/Layout/Card';
import { ReleasePicture } from '@/pages/ethereum/forks/components/ReleasePicture';
import type { RequiredRelease } from '@/pages/ethereum/forks/utils/required-releases';
import { formatDay } from '@/pages/ethereum/forks/utils/format-day';
import { PauseTimeline } from './PauseTimeline';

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
    <Card
      header={
        <div className="flex flex-wrap items-baseline gap-x-4">
          <h2 className="text-sm/6 font-semibold text-foreground">Do I need to update?</h2>
          {release.roleNote && <p className="text-xs/5 text-foreground-70">{release.roleNote}</p>}
          <ul className="flex gap-x-4 sm:ml-auto">
            {release.links.map(({ label, href }) => (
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
      }
    >
      <div className="flex gap-x-12 gap-y-5 max-xl:flex-col xl:items-center">
        <ul className="flex shrink-0 flex-col gap-2.5 xl:max-w-1/2">
          {release.roles.map(({ picture, who, mustUpdate, todo }, i) => (
            <ReleasePicture
              key={who}
              picture={picture}
              delay={i * 400}
              className="flex items-center gap-3 text-sm/5"
              pictureClassName="order-1 h-8 w-16"
            >
              <span
                className={clsx(
                  'flex w-11 shrink-0 items-center gap-1 font-semibold',
                  mustUpdate ? 'text-success' : 'text-foreground-70'
                )}
              >
                {mustUpdate ? (
                  <CheckIcon aria-hidden className="size-4" />
                ) : (
                  <MinusIcon aria-hidden className="size-4" />
                )}
                {mustUpdate ? 'Yes' : 'No'}
              </span>
              <div className="order-2">
                <div className="font-semibold text-foreground">{who}</div>
                <div className="text-foreground-70">{todo}</div>
              </div>
            </ReleasePicture>
          ))}
        </ul>
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <p className="text-sm/5 text-foreground">{release.change}</p>
          {release.pause && <PauseTimeline {...release.pause} from={formatDay(activatesAt)} />}
        </div>
      </div>
    </Card>
  );
}
