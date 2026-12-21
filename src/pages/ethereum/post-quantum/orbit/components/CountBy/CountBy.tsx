import type { JSX } from 'react';
import clsx from 'clsx';

import { Badge } from '@/components/Elements/Badge';
import { Card } from '@/components/Layout/Card';
import { Table } from '@/components/Lists/Table';
import {
  COUNT_ROLES,
  splitRoleOf,
  THRESHOLDS,
  thresholdTitle,
  type CountRole,
} from '@/pages/ethereum/post-quantum/orbit/constants';
import { percent } from '@/pages/ethereum/post-quantum/orbit/utils/format';
import { formatDayLabel } from '@/pages/ethereum/validators/utils/overview';

import type { CountByProps } from './CountBy.types';

type RoleRow = (typeof COUNT_ROLES)[number];

const KNOWN_HOLDER = 'Core with a known holder';

/** What chips split a holder into, by the role it splits by */
const SPLIT_INTO: Record<CountRole, string> = {
  operator_organisation: 'Split into operators',
  organisation: 'Split into organisations',
};

/**
 * How many holders it takes today to pass ⅓, ½ and ⅔ of the core, counted by organisation and by operator
 * organisation, one row each with how much of the core the role names; the row picked is how the page counts holders.
 * Chosen holders can be split, such as Lido into the companies running its keys.
 */
export function CountBy({ day, view, roles, selectedNeeded, splittable, names, onChange }: CountByProps): JSX.Element {
  const select = (by: CountRole): void => {
    if (by !== view.by) onChange({ by, split: [], splitBy: splitRoleOf(by) });
  };
  const toggle = (id: string): void =>
    onChange({ ...view, split: view.split.includes(id) ? view.split.filter(s => s !== id) : [...view.split, id] });
  const needed = (role: RoleRow, i: number): number | string =>
    (role.id === view.by ? selectedNeeded[i] : roles[role.id].needed[i]) ?? 'None';

  const radio = (role: RoleRow): JSX.Element => {
    const selected = role.id === view.by;
    return (
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="radio"
          name="orbit-count-by"
          className="peer sr-only"
          checked={selected}
          onChange={() => select(role.id)}
        />
        <span
          aria-hidden
          className={clsx(
            'relative mt-0.5 size-4 shrink-0 rounded-full border peer-focus-visible:ring-2 peer-focus-visible:ring-primary-50',
            'before:absolute before:inset-1 before:rounded-full before:bg-background',
            selected ? 'border-primary bg-primary before:block' : 'border-border bg-background before:hidden'
          )}
        />
        <span className="flex flex-col">
          <span className={clsx('font-semibold', selected ? 'text-primary' : 'text-foreground')}>{role.label}</span>
          <span className="text-xs text-muted">{role.question}</span>
        </span>
      </label>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Badge color="green" size="small">
          Recorded
        </Badge>
        <span className="text-sm text-muted">{formatDayLabel(day)}</span>
      </div>

      <Card className="hidden sm:block">
        <Table
          variant="nested"
          data={[...COUNT_ROLES]}
          getRowKey={role => role.id}
          onRowClick={role => select(role.id)}
          getRowClassName={role => clsx('cursor-pointer', role.id === view.by && 'bg-primary-10')}
          columns={[
            { header: 'Count holders by', accessor: radio },
            ...THRESHOLDS.map((t, i) => ({
              header: thresholdTitle(t),
              accessor: (role: RoleRow) => needed(role, i),
              cellClassName: 'text-lg/7 font-semibold text-foreground tabular-nums',
            })),
            {
              header: KNOWN_HOLDER,
              accessor: (role: RoleRow) => percent(roles[role.id].named),
              cellClassName: 'tabular-nums',
            },
          ]}
        />
      </Card>

      <div className="flex flex-col gap-2 sm:hidden">
        {COUNT_ROLES.map(role => (
          <div
            key={role.id}
            className={clsx(
              'flex flex-col gap-3 rounded-sm p-3 ring-1 ring-inset',
              role.id === view.by ? 'bg-primary-10 ring-primary' : 'bg-surface ring-border'
            )}
          >
            {radio(role)}
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
              {THRESHOLDS.map((t, i) => (
                <div key={t.id}>
                  <dt className="text-xs text-muted">{thresholdTitle(t)}</dt>
                  <dd className="text-lg/7 font-semibold text-foreground tabular-nums">{needed(role, i)}</dd>
                </div>
              ))}
              <div>
                <dt className="text-xs text-muted">{KNOWN_HOLDER}</dt>
                <dd className="text-lg/7 font-semibold text-foreground tabular-nums">
                  {percent(roles[role.id].named)}
                </dd>
              </div>
            </dl>
          </div>
        ))}
      </div>

      {splittable.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted">{SPLIT_INTO[view.splitBy]}</span>
          {splittable.map(id => {
            const pressed = view.split.includes(id);
            return (
              <button
                key={id}
                type="button"
                aria-pressed={pressed}
                onClick={() => toggle(id)}
                className={clsx(
                  'h-8 rounded-sm px-3 text-xs font-medium ring-1 transition-colors ring-inset focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-50',
                  pressed
                    ? 'bg-primary-15 text-primary ring-primary'
                    : 'bg-surface text-muted ring-border hover:bg-muted-10 hover:text-foreground'
                )}
              >
                {names.name(id)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
