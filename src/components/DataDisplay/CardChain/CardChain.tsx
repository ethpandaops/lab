import { useEffect, useRef, useState, type JSX, type ReactNode } from 'react';
import { ChevronLeftIcon, ChevronRightIcon, ArrowRightIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
import clsx from 'clsx';
import type { CardChainItem, CardChainProps } from './CardChain.types';

/** Classes for a card's place in the chain: narrow screens drop the oldest cards and give their room to the rest */
const cardSlot = (index: number, count: number): string => {
  const fromEnd = count - 1 - index;
  return clsx(
    'flex-1',
    fromEnd >= 4 && 'hidden xl:block',
    fromEnd === 3 && 'hidden lg:block',
    (fromEnd === 1 || fromEnd === 2) && 'hidden sm:block'
  );
};

/**
 * Skeleton loading state for a single card
 */
function CardSkeleton({ className }: { className: string }): JSX.Element {
  return (
    <div className={clsx('relative', className)}>
      <div className="relative">
        {/* 3D top face */}
        <div className="absolute inset-x-1 -top-2 h-3 rounded-t-xs bg-border-30" />
        {/* Main card */}
        <div className="animate-pulse rounded-xs border border-border-50 bg-surface p-4">
          <div className="mb-3 pt-1">
            <div className="mb-1 h-3 w-10 rounded-xs bg-border-50" />
            <div className="h-6 w-24 rounded-xs bg-border-50" />
          </div>
          <div className="border-t border-border-50 pt-3">
            <div className="flex gap-3">
              <div className="flex-1">
                <div className="mb-1 h-3 w-8 rounded-xs bg-border-50" />
                <div className="h-4 w-12 rounded-xs bg-border-50" />
              </div>
              <div className="flex-1">
                <div className="mb-1 h-3 w-10 rounded-xs bg-border-50" />
                <div className="h-4 w-14 rounded-xs bg-border-50" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * A single card in the chain
 */
function ChainCard({
  item,
  isLast,
  highlightBadgeText,
}: {
  item: CardChainItem;
  isLast: boolean;
  highlightBadgeText: string;
}): JSX.Element {
  const isHighlighted = item.isHighlighted ?? false;
  const fillPercentage = item.fillPercentage ?? 0;

  return (
    <div
      className={clsx('relative transition-all duration-300', isLast ? 'z-10 scale-105' : 'hover:z-10 hover:scale-102')}
    >
      {/* Main card face */}
      <div
        className={clsx(
          'relative overflow-hidden rounded-sm border bg-surface transition-colors',
          isHighlighted ? 'border-primary' : 'border-border group-hover:border-primary-50'
        )}
      >
        {/* Fill visualization (background) */}
        <div
          className={clsx(
            'absolute inset-x-0 bottom-0 transition-all duration-500',
            isHighlighted ? 'bg-primary-10' : 'bg-muted-5'
          )}
          style={{ height: `${fillPercentage}%` }}
        />

        {/* Content */}
        <div className="relative p-4">
          {/* Highlight badge */}
          {isHighlighted && (
            <div className="absolute -top-px right-3 rounded-b-xs bg-primary px-2 py-0.5">
              <span className="text-2xs font-semibold tracking-wider text-on-fill">{highlightBadgeText}</span>
            </div>
          )}

          {/* Label and main value */}
          <div className="mb-3 pt-1">
            <div className="text-2xs font-medium tracking-wider text-muted uppercase">{item.label}</div>
            <div
              className={clsx(
                'font-mono text-xl font-semibold tabular-nums',
                isHighlighted ? 'text-primary' : 'text-foreground'
              )}
            >
              {typeof item.value === 'number' ? item.value.toLocaleString() : item.value}
            </div>
          </div>

          {/* Stats */}
          {item.stats && item.stats.length > 0 && (
            <div className="flex gap-2 border-t border-border-50 pt-3">
              {item.stats.map(stat => (
                <div key={stat.label} className="flex-1">
                  <div className="text-2xs text-muted">{stat.label}</div>
                  <div className="font-mono text-sm font-semibold text-foreground">
                    {typeof stat.value === 'number' ? stat.value.toLocaleString() : stat.value}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Hover overlay */}
        <div className="absolute inset-0 flex items-center justify-center bg-transparent opacity-0 transition-all duration-300 group-hover:bg-primary-5 group-hover:opacity-100">
          <div className="rounded-full bg-primary-90 p-2">
            <ArrowRightIcon className="size-4 text-on-fill" />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Navigation arrow button
 */
function NavArrow({
  direction,
  onClick,
  disabled,
  loading,
  badgeCount,
  title,
}: {
  direction: 'left' | 'right';
  onClick?: () => void;
  disabled: boolean;
  loading?: boolean;
  badgeCount?: number;
  title: string;
}): JSX.Element {
  const Icon = direction === 'left' ? ChevronLeftIcon : ChevronRightIcon;
  const showBadge = badgeCount !== undefined && badgeCount > 0 && !loading;

  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      className={clsx(
        'relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full border transition-all',
        loading
          ? 'border-primary-50 bg-primary-5 text-primary'
          : !disabled
            ? 'border-border bg-surface text-muted hover:border-primary hover:bg-primary-10 hover:text-primary'
            : 'cursor-not-allowed border-border-50 bg-surface-50 text-muted-30'
      )}
      title={title}
    >
      {loading ? <ArrowPathIcon className="size-5 animate-spin" /> : <Icon className="size-5" />}
      {showBadge && (
        <span className="absolute -top-2 -right-2 flex size-5 items-center justify-center rounded-full bg-primary text-2xs font-semibold text-on-fill">
          {badgeCount > 99 ? '99+' : badgeCount}
        </span>
      )}
    </button>
  );
}

/**
 * CardChain displays a horizontal chain of linked cards with 3D styling,
 * connecting lines, and navigation arrows. Useful for displaying sequential
 * items like blocks, epochs, or slots.
 */
export function CardChain({
  items,
  highlightBadgeText = 'LATEST',
  renderItemWrapper,
  onLoadPrevious,
  onLoadNext,
  hasPreviousItems = false,
  hasNextItems = false,
  nextItemCount,
  isLoading = false,
  isFetching = false,
  skeletonCount = 6,
  className,
}: CardChainProps): JSX.Element {
  // --- Slide animation state ---
  const prevIdsRef = useRef<(string | number)[]>([]);
  const [slideDirection, setSlideDirection] = useState<'left' | 'right' | null>(null);
  const [animationKey, setAnimationKey] = useState(0);
  // The arrow last clicked, so only its button spins while that load is fetching
  const [fetchDirection, setFetchDirection] = useState<'left' | 'right' | null>(null);

  useEffect(() => {
    if (isLoading || items.length === 0) return;

    const currentIds = items.map(i => i.id);
    const prevIds = prevIdsRef.current;
    const newFirstId = currentIds[0];
    const prevFirstId = prevIds[0];

    // Skip initial render or identical item sets
    if (
      newFirstId !== undefined &&
      prevFirstId !== undefined &&
      JSON.stringify(currentIds) !== JSON.stringify(prevIds)
    ) {
      // Compare as numbers if both are numeric, otherwise use string comparison
      const newFirst = Number(newFirstId);
      const prevFirst = Number(prevFirstId);
      const isNumeric = !Number.isNaN(newFirst) && !Number.isNaN(prevFirst);

      if (isNumeric ? newFirst > prevFirst : newFirstId > prevFirstId) {
        setSlideDirection('left'); // newer blocks → cards enter from right
      } else {
        setSlideDirection('right'); // older blocks → cards enter from left
      }
      setAnimationKey(k => k + 1);
      setFetchDirection(null);
    }

    prevIdsRef.current = currentIds;
  }, [items, isLoading]);

  const staggerMs = 50;
  const durationMs = 350;

  // Default wrapper just renders children
  const wrapItem = (item: CardChainItem, index: number, children: ReactNode): ReactNode => {
    if (renderItemWrapper) {
      return renderItemWrapper(item, index, children);
    }
    return (
      <div key={item.id} className="group relative flex-1">
        {children}
      </div>
    );
  };

  return (
    <div
      className={clsx(
        'relative overflow-hidden rounded-sm bg-surface p-6 outline -outline-offset-1 outline-border',
        className
      )}
    >
      {/* Flowing line connecting all cards */}
      <div className="absolute inset-x-15 top-1/2 h-0.5 -translate-y-1/2">
        <div className="size-full bg-border" />
      </div>

      <div className="relative flex items-center gap-3">
        {/* Left arrow - load previous items */}
        {onLoadPrevious && (
          <NavArrow
            direction="left"
            onClick={() => {
              setFetchDirection('left');
              onLoadPrevious();
            }}
            disabled={!hasPreviousItems || isLoading}
            loading={isFetching && fetchDirection === 'left'}
            title={hasPreviousItems ? 'Load previous items' : 'No previous items available'}
          />
        )}

        {/* Cards */}
        <div className="flex flex-1 items-stretch justify-between gap-4">
          {isLoading
            ? // Loading skeleton
              Array.from({ length: skeletonCount }).map((_, index) => (
                // eslint-disable-next-line @eslint-react/no-array-index-key -- placeholders carry no data and never reorder
                <CardSkeleton key={index} className={cardSlot(index, skeletonCount)} />
              ))
            : // Actual items
              items.map((item, index) => {
                const isLast = index === items.length - 1;
                const cardElement = <ChainCard item={item} isLast={isLast} highlightBadgeText={highlightBadgeText} />;

                // Apply stagger animation when direction is set
                const animStyle =
                  slideDirection != null
                    ? {
                        animation: `chain-slide-${slideDirection} ${durationMs}ms ease-out both`,
                        animationDelay: `${
                          slideDirection === 'left'
                            ? (items.length - 1 - index) * staggerMs // rightmost leads
                            : index * staggerMs // leftmost leads
                        }ms`,
                      }
                    : undefined;

                return (
                  <div
                    key={`${item.id}-${animationKey}`}
                    className={cardSlot(index, items.length)}
                    style={animStyle}
                    onAnimationEnd={event => {
                      // Clear direction after the last visible card finishes
                      const { previousElementSibling, nextElementSibling } = event.currentTarget;
                      const later = slideDirection === 'left' ? previousElementSibling : nextElementSibling;
                      if (!later?.clientWidth) setSlideDirection(null);
                    }}
                  >
                    {wrapItem(item, index, cardElement)}
                  </div>
                );
              })}
        </div>

        {/* Right arrow - load next items (only show when there are next items) */}
        {onLoadNext && hasNextItems && (
          <NavArrow
            direction="right"
            onClick={() => {
              setFetchDirection('right');
              onLoadNext();
            }}
            disabled={isLoading}
            loading={isFetching && fetchDirection === 'right'}
            badgeCount={nextItemCount}
            title="Load next items"
          />
        )}
      </div>
    </div>
  );
}
