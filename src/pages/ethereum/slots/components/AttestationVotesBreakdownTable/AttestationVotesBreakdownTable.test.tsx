import { describe, expect, it } from 'vitest';
import type { FctAttestationVoteByBlockRoot } from '@/api/types.gen';
import { render, screen } from '@/test-utils';
import { AttestationVotesBreakdownTable } from './AttestationVotesBreakdownTable';

const votes = [
  { slot: 100, block_root: '0xcurrent0000000000000000000000000000000000000000000000000000000000', vote_count: 31321 },
  { slot: 98, block_root: '0xstale000000000000000000000000000000000000000000000000000000000000', vote_count: 1 },
] satisfies FctAttestationVoteByBlockRoot[];

describe('AttestationVotesBreakdownTable', () => {
  it('counts votes cast against votes expected and shows a single vote as under 0.1%', () => {
    render(
      <AttestationVotesBreakdownTable
        votes={votes}
        currentSlot={100}
        votedForBlocks={[]}
        expectedValidatorCount={34033}
      />
    );

    expect(screen.getByText('31,322 of 34,033 expected')).toBeInTheDocument();
    expect(screen.getByText('1').closest('tr')).toHaveTextContent('<0.1%');
    expect(screen.getByText('Offline').closest('tr')).toHaveTextContent('8.0%');
  });

  it('counts votes alone when the expected count is unknown', () => {
    render(
      <AttestationVotesBreakdownTable votes={votes} currentSlot={100} votedForBlocks={[]} expectedValidatorCount={0} />
    );

    expect(screen.getByText('31,322 votes')).toBeInTheDocument();
    expect(screen.queryByText('% of Total')).not.toBeInTheDocument();
  });
});
