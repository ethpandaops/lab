import { describe, it, expect } from 'vitest';
import { getSlotDeadlines } from '@/utils/beacon';
import { getDeadlineMarkers } from './SlotProgressTimeline.utils';

describe('getDeadlineMarkers', () => {
  it('marks only the attestation deadline before gloas', () => {
    expect(getDeadlineMarkers(getSlotDeadlines('fulu')).map(({ label, ms }) => [label, ms])).toEqual([
      ['Attestation Deadline', 4000],
    ]);
  });

  it('marks the attestation, payload and payload attestation deadlines from gloas', () => {
    expect(getDeadlineMarkers(getSlotDeadlines('gloas')).map(({ label, ms }) => [label, ms])).toEqual([
      ['Attestation Deadline', 3000],
      ['Payload Deadline', 6000],
      ['Payload Attestation Deadline', 9000],
    ]);
  });
});
