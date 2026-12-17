import { useNavigate, useSearch } from '@tanstack/react-router';

import type { StakingRange } from '@/pages/ethereum/staking/constants';

/** The range in the URL, shared by every tab, or `fallback` without one, and a setter that keeps the tab */
export function useStakingRange(fallback: StakingRange): [StakingRange, (range: StakingRange) => void] {
  const navigate = useNavigate();
  const search = useSearch({ from: '/ethereum/staking/' });
  const setRange = (t: StakingRange): void => {
    navigate({ to: '/ethereum/staking', search: { ...search, t }, replace: true, resetScroll: false });
  };
  const range = search.t ?? fallback;
  return [range, setRange];
}
