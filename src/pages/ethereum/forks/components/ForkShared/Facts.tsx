import type { JSX, ReactNode } from 'react';

/** Values under their labels, side by side */
export function Facts({ facts }: { facts: ReadonlyArray<{ label: string; value: ReactNode }> }): JSX.Element {
  return (
    <div className="@container w-full">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm/5 @md:grid-cols-3 @4xl:grid-cols-6">
        {facts.map(({ label, value }) => (
          <div key={label}>
            <dt className="text-xs/5 text-foreground-70">{label}</dt>
            <dd className="text-foreground tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
