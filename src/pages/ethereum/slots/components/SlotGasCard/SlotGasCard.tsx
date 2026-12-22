import type { JSX, ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import clsx from 'clsx';

import { Card } from '@/components/Layout/Card';
import { formatPercent } from '@/pages/ethereum/execution/block-access-lists/utils/access-lists';
import { formatGasCompact } from '@/utils/gas';

/** One kind of gas as a bar along the block's limit, with a mark at the target */
function GasBar({
  label,
  gas,
  limit,
  className,
}: {
  label: string;
  gas: number;
  limit: number;
  className: string;
}): JSX.Element {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4 text-sm">
        <span className="text-muted">{label}</span>
        <span className="text-foreground tabular-nums">{formatGasCompact(gas)}</span>
      </div>
      <div className="relative mt-1 h-3 rounded-2xs bg-muted-10">
        <div
          className={clsx('h-full rounded-2xs', className)}
          style={{ width: `${Math.min(100, (gas / limit) * 100)}%` }}
        />
        <span aria-hidden className="absolute -inset-y-0.5 left-1/2 border-l border-foreground" />
      </div>
    </div>
  );
}

/** How full the block is, by execution and state gas since Glamsterdam, or by gas used before it */
export function SlotGasCard({
  gasUsed,
  gasLimit,
  split,
  stateBytes,
  footer,
}: {
  gasUsed: number;
  gasLimit: number;
  /** Execution and state gas; undefined before Glamsterdam or when the block has no usable split */
  split?: { execution: number; state: number };
  stateBytes?: number;
  footer?: ReactNode;
}): JSX.Element {
  return (
    <Card
      title={`${formatPercent((gasUsed / gasLimit) * 100)} full`}
      subtitle={
        split
          ? `Set by ${split.state > split.execution ? 'state' : 'execution'} gas, the larger of the two`
          : 'Gas used of the limit'
      }
      footer={footer}
      className="flex flex-col"
    >
      <div className="flex flex-col gap-4">
        {split ? (
          <>
            <GasBar label="Execution gas" gas={split.execution} limit={gasLimit} className="bg-data-blue" />
            <GasBar label="State gas" gas={split.state} limit={gasLimit} className="bg-data-amber" />
          </>
        ) : (
          <GasBar label="Gas used" gas={gasUsed} limit={gasLimit} className="bg-data-blue" />
        )}
        <div className="relative h-4 text-xs text-muted tabular-nums">
          <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">
            Target {formatGasCompact(gasLimit / 2)}
          </span>
          <span className="absolute right-0 whitespace-nowrap">Limit {formatGasCompact(gasLimit)}</span>
        </div>
        {split && stateBytes !== undefined && (
          <dl className="flex items-baseline justify-between gap-4 border-t border-border pt-3 text-sm">
            <dt>
              <Link to="/ethereum/execution/state-growth" hash="state-growth" className="text-primary hover:underline">
                New state
              </Link>
            </dt>
            <dd className="text-foreground tabular-nums">{stateBytes.toLocaleString('en-US')} bytes</dd>
          </dl>
        )}
      </div>
    </Card>
  );
}
