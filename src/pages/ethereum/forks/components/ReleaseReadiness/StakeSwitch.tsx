import type { JSX } from 'react';
import type { StakeCounted } from '@/pages/ethereum/forks/utils/required-releases';
import { ChoiceSwitch } from '@/pages/ethereum/forks/components/ChoiceSwitch';

/** The page's bar in small: updated, not updated, and what can't be told, which Known leaves out */
function BarIcon({ updated, old, unknown = false }: { updated: number; old: number; unknown?: boolean }): JSX.Element {
  return (
    <svg viewBox="0 0 24 12" aria-hidden className="h-3 w-6 @max-xs:hidden">
      <rect width={updated} height={12} rx={1} className="fill-success" />
      <rect x={updated + 1} width={old} height={12} rx={1} className="fill-foreground-25" />
      {unknown && (
        <path
          transform={`translate(${updated + old + 2} 0)`}
          d="M0.5 4.5L4.5 0.5M0.5 9L9 0.5M2 11.5L8.5 5M6 11.5L8.5 9"
          className="stroke-foreground-60"
          strokeWidth={1.25}
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

const OPTIONS = [
  { value: 'all', label: 'All stake', icon: <BarIcon updated={5} old={8} unknown /> },
  { value: 'known', label: 'Known stake', icon: <BarIcon updated={8.5} old={14.5} /> },
] as const;

/** Which stake every share on the page is of */
export function StakeSwitch({
  stake,
  onChange,
}: {
  stake: StakeCounted;
  onChange: (stake: StakeCounted) => void;
}): JSX.Element {
  return <ChoiceSwitch label="Shares of" options={OPTIONS} value={stake} onChange={onChange} />;
}
