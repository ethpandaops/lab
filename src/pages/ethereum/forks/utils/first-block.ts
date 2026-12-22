import type {
  FctAttestationFirstSeenChunked50Ms,
  FctBlockFirstSeenByNode,
  FctHeadFirstSeenByNode,
} from '@/api/types.gen';

/** Milliseconds of the slot one bar of the vote histogram covers */
export const VOTE_BIN_MS = 250;

/** Votes first seen in one bar, by whether they name the block */
export interface VoteBin {
  /** Milliseconds from slot start */
  from: number;
  block: number;
  other: number;
}

/** Votes for the slot as nodes first saw them, in bars of `VOTE_BIN_MS` across the slot's `slotMs` */
export function voteBins(rows: FctAttestationFirstSeenChunked50Ms[], blockRoot: string, slotMs: number): VoteBin[] {
  const bins = Array.from(
    { length: slotMs / VOTE_BIN_MS },
    (_, i): VoteBin => ({
      from: i * VOTE_BIN_MS,
      block: 0,
      other: 0,
    })
  );
  for (const row of rows) {
    const bin = bins[Math.floor((row.chunk_slot_start_diff ?? 0) / VOTE_BIN_MS)];
    if (bin) bin[row.block_root === blockRoot ? 'block' : 'other'] += row.attestation_count ?? 0;
  }
  return bins;
}

/** When one client's nodes took the block as their head, in milliseconds from slot start, the earliest first */
export interface ClientHeads {
  client: string;
  heads: { node: string; ms: number }[];
}

/** Each node's first head time for the block, by consensus client in name order */
export function headsByClient(rows: FctHeadFirstSeenByNode[]): ClientHeads[] {
  const nodes = new Map<string, { client: string; ms: number }>();
  for (const row of rows) {
    const client = row.meta_consensus_implementation;
    if (!client || row.seen_slot_start_diff == null) continue;
    const node = row.meta_client_name ?? '';
    const prior = nodes.get(node);
    if (!prior || row.seen_slot_start_diff < prior.ms) nodes.set(node, { client, ms: row.seen_slot_start_diff });
  }
  const clients = new Map<string, ClientHeads['heads']>();
  for (const [node, { client, ms }] of nodes) clients.set(client, [...(clients.get(client) ?? []), { node, ms }]);
  return [...clients]
    .map(([client, heads]) => ({ client, heads: heads.sort((a, b) => a.ms - b.ms) }))
    .sort((a, b) => a.client.localeCompare(b.client));
}

/** The median node's first sight of the block, in milliseconds from slot start; null when no node saw it */
export function medianArrival(rows: FctBlockFirstSeenByNode[]): number | null {
  const times = rows
    .flatMap(r => (r.seen_slot_start_diff == null ? [] : [r.seen_slot_start_diff]))
    .sort((a, b) => a - b);
  if (times.length === 0) return null;
  const middle = Math.floor(times.length / 2);
  const upper = times[middle] ?? 0;
  return times.length % 2 ? upper : ((times[middle - 1] ?? 0) + upper) / 2;
}
