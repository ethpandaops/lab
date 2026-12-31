import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type JSX,
  type ReactNode,
  type Ref,
} from 'react';
import { ArrowPathIcon, QuestionMarkCircleIcon } from '@heroicons/react/16/solid';
import { SCENE_HEIGHT, SCENE_WIDTH, STEP_MS } from './PanelNote.constants';
import type { NoteScene, NoteStep, PanelNoteProps } from './PanelNote.types';

const GAP = 6;
const EDGE = 12;
/** Long enough to cross the gap between the button and the note */
const LEAVE_MS = 200;

/** A link out of the page, in the page's own colours */
export function OutLink({ href, children }: { href: string; children: ReactNode }): JSX.Element {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-foreground underline decoration-foreground-25 underline-offset-4 hover:decoration-foreground"
    >
      {children}
    </a>
  );
}

/** The steps, numbered. Under a scene, each number has a lit copy that shows once the scene gets to it */
function Steps({ steps, ref }: { steps: NoteStep[]; ref?: Ref<HTMLOListElement> }): JSX.Element {
  return (
    <ol ref={ref} className="flex flex-col gap-1.5">
      {steps.map(({ key, text }, i) => (
        <li key={key} className="flex gap-2">
          <span
            aria-hidden
            className="relative mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-foreground-15 text-2xs font-semibold text-foreground"
          >
            {i + 1}
            <span
              data-part="number"
              className="absolute inset-0 flex items-center justify-center rounded-full bg-foreground text-surface"
            >
              {i + 1}
            </span>
          </span>
          <span>{text}</span>
        </li>
      ))}
    </ol>
  );
}

/** The scene over its numbered steps, each of which lights up as the scene gets to it. It plays once, and on request */
function Method({ scene, steps }: { scene: NoteScene; steps: NoteStep[] }): JSX.Element {
  const svgRef = useRef<SVGSVGElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const playingRef = useRef<Animation[]>([]);
  // A refresh of the numbers redraws the scene as it rests, without playing it again
  const sceneRef = useRef(scene);
  useEffect(() => {
    sceneRef.current = scene;
  }, [scene]);
  const play = useCallback((): void => {
    const [svg, list] = [svgRef.current, listRef.current];
    if (!svg || !list || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    playingRef.current.forEach(animation => animation.cancel());
    playingRef.current = [
      ...sceneRef.current.play(svg),
      ...[...list.querySelectorAll('[data-part="number"]')].map((el, i) =>
        el.animate([{ opacity: 0 }, { opacity: 1 }], { delay: i * STEP_MS, duration: 250, fill: 'backwards' })
      ),
    ];
  }, []);
  useEffect(() => {
    play();
    return () => playingRef.current.forEach(animation => animation.cancel());
  }, [play]);
  return (
    <>
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-foreground">How it&apos;s worked out</h3>
        <button
          type="button"
          onClick={play}
          className="relative flex cursor-pointer items-center gap-1 rounded-xs text-foreground-70 before:absolute before:-inset-2 hover:text-foreground focus:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground motion-reduce:hidden"
        >
          <ArrowPathIcon aria-hidden className="size-3.5" />
          Replay
        </button>
      </div>
      <svg ref={svgRef} viewBox={`0 0 ${SCENE_WIDTH} ${SCENE_HEIGHT}`} aria-hidden className="w-full overflow-visible">
        {scene.still}
      </svg>
      <Steps ref={listRef} steps={steps} />
    </>
  );
}

/** How a panel's numbers come about, behind a question mark that opens on hover, click, tap or by keyboard */
export function PanelNote({ about, scene, steps, doubts }: PanelNoteProps): JSX.Element {
  const id = useId();
  const rootRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const noteRef = useRef<HTMLDivElement>(null);
  const leaveRef = useRef<number>(undefined);
  /** One opened by hover closes when the pointer leaves; a pinned one stays until dismissed */
  const [open, setOpen] = useState<'hovered' | 'pinned'>();
  const isOpen = open !== undefined;

  useEffect(() => () => window.clearTimeout(leaveRef.current), []);
  useLayoutEffect(() => {
    const [note, button] = [noteRef.current, buttonRef.current];
    if (!isOpen || !note || !button) return;
    // The browser's top layer, so the panel the note is in doesn't cut it off
    note.showPopover?.();
    const { clientWidth } = document.documentElement;
    note.style.maxWidth = `${clientWidth - 2 * EDGE}px`;
    const at = button.getBoundingClientRect();
    const isOver = at.bottom + GAP + note.offsetHeight > window.innerHeight && at.top > note.offsetHeight + GAP;
    const furthest = clientWidth - note.offsetWidth - EDGE;
    note.style.left = `${Math.max(EDGE, Math.min(at.left - EDGE, furthest)) + window.scrollX}px`;
    note.style.top = `${(isOver ? at.top - GAP - note.offsetHeight : at.bottom + GAP) + window.scrollY}px`;
  }, [isOpen]);
  useEffect(() => {
    if (!isOpen) return;
    const width = window.innerWidth;
    const onPointerDown = (event: Event): void => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(undefined);
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      if (noteRef.current?.contains(document.activeElement)) buttonRef.current?.focus();
      setOpen(undefined);
    };
    // A phone's toolbar changes only the height
    const onResize = (): void => {
      if (window.innerWidth !== width) setOpen(undefined);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [isOpen]);

  return (
    <span
      ref={rootRef}
      className="inline-flex"
      onPointerEnter={event => {
        if (event.pointerType !== 'mouse') return;
        window.clearTimeout(leaveRef.current);
        setOpen(current => current ?? 'hovered');
      }}
      onPointerLeave={event => {
        if (event.pointerType !== 'mouse') return;
        leaveRef.current = window.setTimeout(
          () => setOpen(current => (current === 'hovered' ? undefined : current)),
          LEAVE_MS
        );
      }}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(undefined);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-label={`How ${about} is worked out`}
        aria-expanded={isOpen}
        aria-controls={isOpen ? id : undefined}
        onClick={() => setOpen(open === 'pinned' ? undefined : 'pinned')}
        className="relative cursor-pointer rounded-full text-foreground-40 transition-colors before:absolute before:-inset-2.5 hover:text-foreground focus:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground aria-expanded:text-foreground"
      >
        <QuestionMarkCircleIcon aria-hidden className="size-4" />
      </button>
      {isOpen && (
        <div
          ref={noteRef}
          id={id}
          popover="manual"
          className="absolute inset-auto m-0 w-78 animate-row-new rounded-sm bg-surface p-3 text-left text-xs/5 font-normal whitespace-normal text-foreground-70 shadow-sm outline -outline-offset-1 outline-foreground-15"
        >
          <div className="flex flex-col gap-2.5">
            {scene ? (
              <Method scene={scene} steps={steps} />
            ) : (
              <>
                <h3 className="font-semibold text-foreground">How it&apos;s worked out</h3>
                <Steps steps={steps} />
              </>
            )}
            <div className="flex flex-col gap-1.5 border-t border-border pt-2.5">
              {doubts.map(({ question, answer }) => (
                <p key={question}>
                  <span className="font-semibold text-foreground">{question}</span> {answer}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}
    </span>
  );
}
