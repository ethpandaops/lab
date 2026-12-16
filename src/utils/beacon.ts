import type { Network } from '@/hooks/useConfig';
import { getActiveFork } from './forks';
import { isForkAtOrAfter } from './forkOrder';
import type { DataHue } from './dataVizColors';

/**
 * Beacon chain timing constants
 */
export const SECONDS_PER_SLOT = 12;
export const SLOTS_PER_EPOCH = 32;

/**
 * Slot deadlines from the consensus config, in basis points (1/10000) of the slot duration.
 * Sync committee messages and contributions share the attestation and aggregate deadlines.
 * @see https://github.com/ethereum/consensus-specs/blob/master/specs/phase0/validator.md
 * @see https://github.com/ethereum/consensus-specs/blob/master/specs/gloas/validator.md
 */
const ATTESTATION_DUE_BPS = 3333;
const AGGREGATE_DUE_BPS = 6667;
const ATTESTATION_DUE_BPS_GLOAS = 2500;
const PAYLOAD_DUE_BPS = 5000;
const PAYLOAD_ATTESTATION_DUE_BPS = 7500;

/** Rounds half up to the millisecond, like the spec's get_slot_component_duration_ms */
function bpsToMs(bps: number, slotDurationMs: number): number {
  return Math.floor((bps * slotDurationMs + 5000) / 10000);
}

/**
 * The deadlines inside one slot, in milliseconds from slot start.
 */
export interface SlotDeadlines {
  /** Attestations and sync committee messages are due. A block seen later gets no proposer boost. */
  attestationMs: number;
  /** Gloas: the PTC votes the payload present only if its envelope was seen by now. Null before Gloas. */
  payloadMs: number | null;
  /**
   * Gloas: PTC votes are due, and builder bids for the next slot are accepted from this time.
   * Null before Gloas.
   */
  payloadAttestationMs: number | null;
  /**
   * When the slot's blob data must be available: the attestation deadline before Gloas, and the PTC
   * deadline from Gloas on, since the PTC counts blobs unavailable only after it.
   */
  dataAvailabilityMs: number;
}

/**
 * Get the deadlines inside a slot of the given fork. Pass the slot's own fork (getForkForSlot), not
 * the network's current one, so slots before a fork keep their old deadlines.
 *
 * @example
 * ```tsx
 * getSlotDeadlines('fulu').attestationMs // 4000
 * getSlotDeadlines('gloas').payloadAttestationMs // 9000
 * ```
 */
export function getSlotDeadlines(fork: ForkVersion, slotDurationMs = SECONDS_PER_SLOT * 1000): SlotDeadlines {
  if (!isForkAtOrAfter(fork, 'gloas')) {
    const attestationMs = bpsToMs(ATTESTATION_DUE_BPS, slotDurationMs);
    return { attestationMs, payloadMs: null, payloadAttestationMs: null, dataAvailabilityMs: attestationMs };
  }

  const payloadAttestationMs = bpsToMs(PAYLOAD_ATTESTATION_DUE_BPS, slotDurationMs);
  return {
    attestationMs: bpsToMs(ATTESTATION_DUE_BPS_GLOAS, slotDurationMs),
    payloadMs: bpsToMs(PAYLOAD_DUE_BPS, slotDurationMs),
    payloadAttestationMs,
    dataAvailabilityMs: payloadAttestationMs,
  };
}

/**
 * Represents a phase within a beacon chain slot
 */
export interface SlotPhase {
  /** Label for this phase (e.g., "Block Proposal", "Attestation") */
  label: string;
  /** Duration of this phase in milliseconds */
  duration: number;
  /** Tailwind classes to apply to this phase background (e.g., 'bg-primary', 'bg-success border-2') */
  className: string;
  /** Tailwind classes to apply to the phase text (e.g., 'text-on-fill', 'text-foreground') */
  textClassName?: string;
  /** Optional description for accessibility */
  description?: string;
  /** Data-viz hue of the phase, for charts that mark where it starts */
  hue?: DataHue;
}

/**
 * A slot phase boundary expressed in basis points of the slot duration, on the
 * same scale as the consensus config deadlines. Each phase runs from the
 * previous phase's end to endBps.
 */
interface SlotPhaseSpec {
  label: string;
  /** Phase end as basis points (1/10000) of the slot duration */
  endBps: number;
  className: string;
  textClassName: string;
  description: string;
  hue: DataHue;
}

/**
 * Pre-gloas slot structure, each phase named for what starts it: the block at
 * slot start, attestations at the attestation deadline (1/3 of the slot) and
 * aggregation at the aggregate deadline (2/3), as in the phase0 honest
 * validator's "Attesting" and "Attestation aggregation" sections.
 */
const PRE_GLOAS_PHASE_SPECS: SlotPhaseSpec[] = [
  {
    label: 'Block',
    endBps: ATTESTATION_DUE_BPS,
    className: 'bg-surface border-b-4 border-b-data-cyan-50',
    textClassName: 'text-phase-cyan font-bold',
    description: 'Proposer broadcasts the block',
    hue: 'cyan',
  },
  {
    label: 'Attestations',
    endBps: AGGREGATE_DUE_BPS,
    className: 'bg-surface border-b-4 border-b-data-green-50',
    textClassName: 'text-phase-green font-bold',
    description: 'Attesters broadcast attestations from the attestation deadline',
    hue: 'green',
  },
  {
    label: 'Aggregation',
    endBps: 10000,
    className: 'bg-surface border-b-4 border-b-data-amber-50',
    textClassName: 'text-phase-amber font-bold',
    description: 'Aggregators broadcast aggregate attestations from the aggregate deadline',
    hue: 'amber',
  },
];

/**
 * Gloas (ePBS, EIP-7732) slot structure, each phase named for what starts it.
 * The beacon block only commits to a builder's execution payload bid; the
 * builder reveals the execution payload envelope by the payload deadline
 * (PAYLOAD_DUE_BPS), and the Payload Timeliness Committee (PTC) broadcasts
 * payload attestations by the payload attestation deadline. Aggregates are due
 * with the payload, and bids for the next slot open at the payload attestation
 * deadline.
 */
const GLOAS_PHASE_SPECS: SlotPhaseSpec[] = [
  {
    label: 'Block',
    endBps: ATTESTATION_DUE_BPS_GLOAS,
    className: 'bg-surface border-b-4 border-b-data-cyan-50',
    textClassName: 'text-phase-cyan font-bold',
    description: "Proposer broadcasts the beacon block, which commits to a builder's execution payload bid",
    hue: 'cyan',
  },
  {
    label: 'Attestations',
    endBps: PAYLOAD_DUE_BPS,
    className: 'bg-surface border-b-4 border-b-data-green-50',
    textClassName: 'text-phase-green font-bold',
    description:
      'Attesters broadcast attestations from the attestation deadline; the builder reveals the execution payload envelope by the payload deadline',
    hue: 'green',
  },
  {
    label: 'PTC',
    endBps: PAYLOAD_ATTESTATION_DUE_BPS,
    className: 'bg-surface border-b-4 border-b-data-purple-50',
    textClassName: 'text-phase-purple font-bold',
    description:
      'Aggregators broadcast aggregates; Payload Timeliness Committee (PTC) members broadcast payload attestations on whether the payload arrived by the payload deadline and its blob data is available, due by the payload attestation deadline',
    hue: 'purple',
  },
  {
    label: 'Bids',
    endBps: 10000,
    className: 'bg-surface border-b-4 border-b-data-amber-50',
    textClassName: 'text-phase-amber font-bold',
    description: 'Builders broadcast execution payload bids for the next slot',
    hue: 'amber',
  },
];

function phasesFromSpec(specs: SlotPhaseSpec[], slotDurationMs: number): SlotPhase[] {
  let previousEndMs = 0;

  return specs.map(spec => {
    const endMs = bpsToMs(spec.endBps, slotDurationMs);
    const phase: SlotPhase = {
      label: spec.label,
      duration: endMs - previousEndMs,
      className: spec.className,
      textClassName: spec.textClassName,
      description: spec.description,
      hue: spec.hue,
    };
    previousEndMs = endMs;

    return phase;
  });
}

/**
 * Default Ethereum beacon chain slot phases (12000 milliseconds total).
 *
 * Based on standard beacon chain slot timing:
 * - 0-4000ms: Block - Proposer broadcasts the block
 * - 4000-8000ms: Attestations - Validators attest to the block
 * - 8000-12000ms: Aggregations - Attestations are aggregated
 */
export const DEFAULT_BEACON_SLOT_PHASES: SlotPhase[] = phasesFromSpec(PRE_GLOAS_PHASE_SPECS, SECONDS_PER_SLOT * 1000);

/**
 * Get the slot phases for a fork. Gloas and later forks use the ePBS slot
 * structure; everything earlier keeps the classic three-phase layout.
 */
export function getSlotPhases(fork?: ForkVersion | null, slotDurationMs = SECONDS_PER_SLOT * 1000): SlotPhase[] {
  const specs = fork && isForkAtOrAfter(fork, 'gloas') ? GLOAS_PHASE_SPECS : PRE_GLOAS_PHASE_SPECS;

  return phasesFromSpec(specs, slotDurationMs);
}

export { isForkAtOrAfter } from './forkOrder';

/**
 * Convert slot number to Unix timestamp
 *
 * @param slot - Slot number
 * @param genesisTime - Genesis time in Unix seconds
 * @returns Unix timestamp in seconds
 *
 * @example
 * ```tsx
 * slotToTimestamp(100, 1606824023) // Returns 1606825223
 * ```
 */
export function slotToTimestamp(slot: number, genesisTime: number): number {
  return genesisTime + slot * SECONDS_PER_SLOT;
}

/**
 * Convert Unix timestamp to slot number
 *
 * @param timestamp - Unix timestamp in seconds
 * @param genesisTime - Genesis time in Unix seconds
 * @returns Beacon chain slot number
 *
 * @example
 * ```tsx
 * timestampToSlot(1606825223, 1606824023) // Returns 100
 * ```
 */
export function timestampToSlot(timestamp: number, genesisTime: number): number {
  return Math.floor((timestamp - genesisTime) / SECONDS_PER_SLOT);
}

/**
 * Convert slot number to epoch number
 *
 * @param slot - Slot number
 * @returns Epoch number
 *
 * @example
 * ```tsx
 * slotToEpoch(100) // Returns 3 (100 / 32 = 3.125, floored to 3)
 * ```
 */
export function slotToEpoch(slot: number): number {
  return Math.floor(slot / SLOTS_PER_EPOCH);
}

/**
 * Convert epoch number to Unix timestamp (start of first slot in epoch)
 *
 * @param epoch - Epoch number
 * @param genesisTime - Genesis time in Unix seconds
 * @returns Unix timestamp in seconds
 *
 * @example
 * ```tsx
 * epochToTimestamp(10, 1606824023) // Returns 1606827863 (10 * 32 * 12 seconds after genesis)
 * ```
 */
export function epochToTimestamp(epoch: number, genesisTime: number): number {
  return genesisTime + epoch * SLOTS_PER_EPOCH * SECONDS_PER_SLOT;
}

/**
 * Get the slot range for a given epoch
 *
 * @param epoch - Epoch number
 * @returns Object with firstSlot and lastSlot of the epoch
 *
 * @example
 * ```tsx
 * getEpochSlotRange(10) // Returns { firstSlot: 320, lastSlot: 351 }
 * ```
 */
export function getEpochSlotRange(epoch: number): { firstSlot: number; lastSlot: number } {
  const firstSlot = epoch * SLOTS_PER_EPOCH;
  const lastSlot = firstSlot + SLOTS_PER_EPOCH - 1;
  return { firstSlot, lastSlot };
}

/**
 * Beacon chain fork version identifiers
 */
export type ForkVersion = 'phase0' | 'altair' | 'bellatrix' | 'capella' | 'deneb' | 'electra' | 'fulu' | 'gloas';

/**
 * Metadata for a beacon chain fork
 */
export interface ForkMetadata {
  /** Fork version identifier */
  version: ForkVersion;
  /** Display name */
  name: string;
  /** Emoji icon representing the fork */
  emoji: string;
  /** Tailwind color classes for the fork label */
  color: string;
  /** Description of what the fork represents */
  description: string;
  /** Execution layer fork name (if applicable) */
  executionName?: string;
  /** Combined consensus + execution name (e.g., "dencun" for deneb + cancun) */
  combinedName?: string;
}

/**
 * Fork metadata constants for all beacon chain forks
 */
export const FORK_METADATA: Record<ForkVersion, ForkMetadata> = {
  phase0: {
    version: 'phase0',
    name: 'Phase 0',
    emoji: '🚀',
    color: 'bg-tag-gray-bg text-tag-gray-chip',
    description:
      'Genesis fork - Launched the beacon chain proof-of-stake consensus layer at epoch 0 with validator staking',
  },
  altair: {
    version: 'altair',
    name: 'Altair',
    emoji: '🦅',
    color: 'bg-tag-sky-bg text-tag-sky',
    description: 'First upgrade - Introduced sync committees for light client support and increased penalties',
  },
  bellatrix: {
    version: 'bellatrix',
    name: 'Bellatrix',
    emoji: '🐼',
    color: 'bg-tag-slate-bg text-tag-slate',
    description: 'The Merge - Transitioned Ethereum from proof-of-work to proof-of-stake consensus',
    executionName: 'paris',
    combinedName: 'merge',
  },
  capella: {
    version: 'capella',
    name: 'Capella',
    emoji: '🦉',
    color: 'bg-tag-blue-bg text-tag-blue',
    description: 'Shapella - Enabled validator withdrawals after 2+ years of staking (EIP-4895)',
    executionName: 'shanghai',
    combinedName: 'shapella',
  },
  deneb: {
    version: 'deneb',
    name: 'Deneb',
    emoji: '🐡',
    color: 'bg-tag-indigo-bg text-tag-indigo',
    description: 'Dencun - Introduced proto-danksharding with blob transactions, reducing L2 fees by ~90% (EIP-4844)',
    executionName: 'cancun',
    combinedName: 'dencun',
  },
  electra: {
    version: 'electra',
    name: 'Electra',
    emoji: '🦒',
    color: 'bg-tag-violet-bg text-tag-violet',
    description:
      'Pectra - Increased max validator balance to 2048 ETH, enabling consolidation and compounding (EIP-7251)',
    executionName: 'prague',
    combinedName: 'pectra',
  },
  fulu: {
    version: 'fulu',
    name: 'Fulu',
    emoji: '🦓',
    color: 'bg-tag-pink-bg text-tag-pink',
    description:
      'Fusaka - Implements PeerDAS for up to 8x blob throughput scaling (EIP-7594) and introduces blob parameter-only forks (EIP-7892)',
    executionName: 'osaka',
    combinedName: 'fusaka',
  },
  gloas: {
    version: 'gloas',
    name: 'Gloas',
    emoji: '🐋',
    color: 'bg-tag-amber-bg text-tag-amber',
    description:
      'Glamsterdam - Enshrines proposer-builder separation, splitting the execution payload from the block with a Payload Timeliness Committee (EIP-7732)',
    executionName: 'amsterdam',
    combinedName: 'glamsterdam',
  },
} as const;

/**
 * Determine the active fork for a given slot based on network fork schedule
 *
 * @param slot - Slot number
 * @param network - Network configuration containing fork schedule
 * @returns The active fork version for the slot
 *
 * @example
 * ```tsx
 * const fork = getForkForSlot(10000000, network);
 * // Returns 'deneb' if slot falls within Deneb fork range
 * ```
 */
export function getForkForSlot(slot: number, network: Network | null): ForkVersion {
  if (!network) {
    return 'electra';
  }

  const epoch = slotToEpoch(slot);
  const activeFork = getActiveFork(network, epoch);

  return activeFork?.name ?? 'phase0';
}
