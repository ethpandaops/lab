import { type JSX, useState, useCallback, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { QuestionMarkCircleIcon } from '@heroicons/react/24/solid';
import clsx from 'clsx';
import type { GasTooltipProps } from './GasTooltip.types';
import { getGasExplanations } from './GasTooltip.types';

const SIZE_CLASSES = {
  sm: 'size-3',
  md: 'size-4',
  lg: 'size-5',
};

const WIDTH = 288;
const SCREEN_MARGIN = 8;

/**
 * GasTooltip - Informational tooltip explaining gas concepts
 *
 * Displays an info icon that shows a tooltip with an explanation
 * of the specified gas type when hovered or focused.
 *
 * @example
 * ```tsx
 * // Basic usage
 * <span>Intrinsic Gas: 21,000 <GasTooltip type="intrinsic" /></span>
 *
 * // Custom content
 * <GasTooltip type="evm" customContent={<div>Custom explanation</div>} />
 * ```
 */
export function GasTooltip({
  type,
  context,
  customContent,
  size = 'sm',
  className,
  capPercent,
  isContractCreation,
  isGlamsterdam,
}: GasTooltipProps): JSX.Element {
  const [isVisible, setIsVisible] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0, arrow: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const explanations = getGasExplanations(context, isGlamsterdam);

  // Get base explanation and override based on context
  let explanation = explanations[type];
  if (type === 'refund' && capPercent) {
    explanation = {
      ...explanation,
      description: `Gas returned for storage cleanup operations (SSTORE setting to zero). Capped at ${capPercent} of total gas used.`,
    };
  }
  if (type === 'intrinsic' && isContractCreation) {
    explanation = {
      ...explanation,
      description: `Base transaction cost charged before execution. Includes: ${isGlamsterdam ? '12,000 base + 12,000' : '21,000 base + 32,000'} contract creation + calldata cost (4 gas per zero byte, 16 per non-zero) + access list cost. For failed transactions, this may be unavailable.`,
    };
  }

  const handleMouseEnter = useCallback(() => setIsVisible(true), []);
  const handleMouseLeave = useCallback(() => setIsVisible(false), []);
  const handleFocus = useCallback(() => setIsVisible(true), []);
  const handleBlur = useCallback(() => setIsVisible(false), []);

  // Calculate position when tooltip becomes visible
  useEffect(() => {
    if (isVisible && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      const rightmost = document.documentElement.clientWidth - WIDTH - SCREEN_MARGIN;
      const left = Math.max(SCREEN_MARGIN, Math.min(center - WIDTH / 2, rightmost));

      setPosition({
        top: rect.top - 8, // 8px gap above the button
        left,
        arrow: center - left,
      });
    }
  }, [isVisible]);

  const tooltipContent = isVisible && (
    <div
      id={`gas-tooltip-${type}`}
      role="tooltip"
      className="fixed z-9999 -translate-y-full rounded-sm border border-border bg-background p-3"
      style={{ top: position.top, left: position.left, width: WIDTH }}
    >
      {customContent ?? (
        <>
          <div className="mb-1.5 text-sm font-medium text-foreground">{explanation.title}</div>
          <div className="text-xs/5 text-muted">{explanation.description}</div>
        </>
      )}
      {/* Tooltip arrow */}
      <div
        className="absolute -bottom-1 size-2 -translate-x-1/2 rotate-45 border-r border-b border-border bg-background"
        style={{ left: position.arrow }}
      />
    </div>
  );

  return (
    <span className={clsx('relative inline-flex items-center', className)}>
      <button
        ref={buttonRef}
        type="button"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onFocus={handleFocus}
        onBlur={handleBlur}
        className="text-muted-60 transition-colors hover:text-muted focus:outline-none"
        aria-label={`Info about ${explanation.title}`}
        aria-describedby={isVisible ? `gas-tooltip-${type}` : undefined}
      >
        <QuestionMarkCircleIcon className={SIZE_CLASSES[size]} />
      </button>

      {tooltipContent && createPortal(tooltipContent, document.body)}
    </span>
  );
}
