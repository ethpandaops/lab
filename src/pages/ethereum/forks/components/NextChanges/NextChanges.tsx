import type { JSX } from 'react';
import { Link } from '@tanstack/react-router';
import { buttonClassName } from '@/components/Elements/Button';
import { Epoch } from '@/components/Ethereum/Epoch';
import { Slot } from '@/components/Ethereum/Slot';
import { Card } from '@/components/Layout/Card';
import { ChangeDescription, ChangeIcon, ChangeName } from '@/pages/ethereum/forks/components/ChangeName';
import { Activation, Facts } from '@/pages/ethereum/forks/components/ForkShared';
import type { NetworkChange } from '@/pages/ethereum/forks/utils/fork-timeline';
import { SLOTS_PER_EPOCH } from '@/utils/beacon';

/** The changes still to come, soonest first, each with the time left until it */
export function NextChanges({ changes }: { changes: NetworkChange[] }): JSX.Element {
  return (
    <Card header={<h2 className="text-sm/6 font-semibold text-foreground">Up next</h2>}>
      <ul className="divide-y divide-border">
        {changes.map(change => (
          <li
            key={`${change.kind}-${change.epoch}`}
            className="flex flex-col items-start gap-4 py-5 first:pt-0 last:pb-0"
          >
            <div className="flex items-start gap-4">
              <ChangeIcon change={change} size="lg" />
              <div className="min-w-0">
                <h3 className="flex flex-wrap items-baseline gap-x-2 text-xl/7 tracking-tight">
                  <ChangeName change={change} />
                </h3>
                <ChangeDescription change={change} />
              </div>
            </div>
            <Activation at={change.at} />
            <Facts
              facts={[
                { label: 'Epoch', value: <Epoch epoch={change.epoch} /> },
                { label: 'Slot', value: <Slot slot={change.epoch * SLOTS_PER_EPOCH} /> },
              ]}
            />
            {change.kind === 'release' && (
              <Link
                to="/ethereum/forks/$fork"
                params={{ fork: change.release.slug }}
                className={buttonClassName({ size: 'lg' })}
              >
                Do I need to update?
              </Link>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
