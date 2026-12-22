import { type JSX, type ReactNode, useEffect, useRef, useState } from 'react';
import { ChevronRightIcon } from '@heroicons/react/20/solid';

interface TableScrollerProps {
  /** Shows a cue while content is scrolled out of view on the right */
  cue: boolean;
  children: ReactNode;
}

/** Scrolls a wide table sideways within its container */
export function TableScroller({ cue, children }: TableScrollerProps): JSX.Element {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [hasMore, setHasMore] = useState(false);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!cue || !scroller) return;
    const update = (): void => setHasMore(scroller.scrollLeft < scroller.scrollWidth - scroller.clientWidth - 1);
    const observer = new ResizeObserver(update);
    observer.observe(scroller);
    if (scroller.firstElementChild) observer.observe(scroller.firstElementChild);
    scroller.addEventListener('scroll', update, { passive: true });
    return () => {
      observer.disconnect();
      scroller.removeEventListener('scroll', update);
    };
  }, [cue]);

  return (
    <div className="relative">
      <div ref={scrollerRef} className="overflow-x-auto">
        {children}
      </div>
      {cue && hasMore && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 flex w-12 justify-end bg-linear-to-l from-surface to-transparent pt-1"
        >
          <ChevronRightIcon className="size-5 text-foreground" />
        </div>
      )}
    </div>
  );
}
