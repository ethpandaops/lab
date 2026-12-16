import { describe, it, expect } from 'vitest';
import type { Network } from '@/hooks/useConfig';
import { type ForkVersion, getForkForSlot, getSlotDeadlines, getSlotPhases, SLOTS_PER_EPOCH } from './beacon';

const network: Network = {
  name: 'testnet',
  display_name: 'Test Network',
  chain_id: 12345,
  genesis_time: 1655733600,
  genesis_delay: 0,
  forks: {
    consensus: {
      electra: { epoch: 0, min_client_versions: {} },
      fulu: { epoch: 50, min_client_versions: {} },
      gloas: { epoch: 100, min_client_versions: {} },
    },
  },
};

function phaseEnds(fork: ForkVersion): Record<string, number> {
  let endMs = 0;
  return Object.fromEntries(
    getSlotPhases(fork).map(phase => {
      endMs += phase.duration;
      return [phase.label, endMs];
    })
  );
}

describe('slot deadlines and phases', () => {
  it('end pre-gloas phases at the 4s attestation deadline', () => {
    const deadlines = getSlotDeadlines('fulu');
    expect(deadlines).toEqual({
      attestationMs: 4000,
      payloadMs: null,
      payloadAttestationMs: null,
      dataAvailabilityMs: 4000,
    });
    expect(phaseEnds('fulu')).toEqual({ Block: 4000, Attestations: 8000, Aggregation: 12000 });
  });

  it('end gloas phases at the attestation, payload and payload attestation deadlines', () => {
    const deadlines = getSlotDeadlines('gloas');
    expect(deadlines).toEqual({
      attestationMs: 3000,
      payloadMs: 6000,
      payloadAttestationMs: 9000,
      dataAvailabilityMs: 9000,
    });
    expect(phaseEnds('gloas')).toEqual({
      Block: deadlines.attestationMs,
      Attestations: deadlines.payloadMs,
      PTC: deadlines.payloadAttestationMs,
      Bids: 12000,
    });
  });

  it('keeps the old deadlines for the last slot before the fork', () => {
    const forkSlot = 100 * SLOTS_PER_EPOCH;
    expect(getSlotDeadlines(getForkForSlot(forkSlot - 1, network)).attestationMs).toBe(4000);
    expect(getSlotDeadlines(getForkForSlot(forkSlot, network)).attestationMs).toBe(3000);
  });
});
