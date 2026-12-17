import type { JSX } from 'react';
import { ArrowDownIcon, ArrowUpIcon } from '@heroicons/react/16/solid';
import { Link } from '@tanstack/react-router';
import clsx from 'clsx';
import type { StatsProps } from './Stats.types';

/**
 * Headline numbers rendered as one KPI strip: a single hairline panel split into cells by
 * internal rules, rather than a separate card per number.
 *
 * Each cell draws its rule on its right and bottom edges; the panel clips the rules that fall on
 * its outer edge, so any column count (and an incomplete last row) gets clean dividers.
 */
export function Stats({ stats, title, className, gridClassName }: StatsProps): JSX.Element {
  return (
    <div
      className={clsx(
        // Inside a Card body, bleed to the card edges so the card is the only panel
        'in-data-[slot=card-body]:mx-card-bleed in-data-[slot=card-body]:first:mt-card-bleed in-data-[slot=card-body]:last:mb-card-bleed',
        className
      )}
    >
      {title && <h3 className="mb-3 text-sm/6 font-semibold text-foreground">{title}</h3>}

      <dl
        className={clsx(
          gridClassName ??
            'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6',
          'gap-0! overflow-hidden rounded-sm bg-surface outline -outline-offset-1 outline-border',
          // Inside a Card body the card is the panel: run flush to its edges with no second outline, and stay transparent
          // so the card's inset outline still shows along them
          'in-data-[slot=card-body]:rounded-none in-data-[slot=card-body]:bg-transparent in-data-[slot=card-body]:outline-none'
        )}
      >
        {stats.map(item => {
          const Icon = item.icon;

          return (
            <div key={item.id} className="relative flex min-w-0 flex-col px-4 py-3.5 shadow-divider sm:px-5">
              <dt className="flex min-w-0 items-center gap-1.5 text-xs/5 font-medium text-muted">
                {Icon && (
                  <Icon
                    aria-hidden="true"
                    className="size-3.5 shrink-0"
                    style={item.iconColor ? { color: item.iconColor } : undefined}
                  />
                )}
                <span className="min-w-0 wrap-break-word">{item.name}</span>
              </dt>

              <dd className="mt-1 flex min-w-0 flex-wrap items-baseline gap-x-2">
                <span
                  className={clsx(
                    'truncate text-2xl/8 font-semibold tracking-tight tabular-nums',
                    item.valueClassName ?? 'text-foreground'
                  )}
                >
                  {item.value}
                </span>
                {item.delta && (
                  <span
                    className={clsx(
                      'flex shrink-0 items-center text-xs font-medium tabular-nums',
                      item.delta.type === 'increase'
                        ? 'text-success'
                        : item.delta.type === 'decrease'
                          ? 'text-danger'
                          : 'text-muted'
                    )}
                  >
                    {item.delta.type === 'increase' ? (
                      <ArrowUpIcon aria-hidden="true" className="size-3.5" />
                    ) : item.delta.type === 'decrease' ? (
                      <ArrowDownIcon aria-hidden="true" className="size-3.5" />
                    ) : null}
                    <span className="sr-only">
                      {item.delta.type === 'increase'
                        ? 'Increased'
                        : item.delta.type === 'decrease'
                          ? 'Decreased'
                          : 'Changed'}{' '}
                      by{' '}
                    </span>
                    {item.delta.value}
                  </span>
                )}

                {/* A div in a dl holds only dt and dd, so the rest of the cell wraps onto its own lines here */}
                {item.subtitle && (
                  <div className="mt-0.5 min-w-0 basis-full text-xs/5 wrap-break-word text-muted">{item.subtitle}</div>
                )}

                {item.link && (
                  <Link
                    to={item.link.to}
                    className="mt-2 basis-full text-xs font-medium text-primary transition-colors hover:text-primary-80"
                  >
                    {item.link.label}
                    <span className="sr-only"> {item.name} stats</span>
                  </Link>
                )}

                {item.accentColor && (
                  <div className="absolute inset-x-0 top-0 h-0.5" style={{ backgroundColor: item.accentColor }} />
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
