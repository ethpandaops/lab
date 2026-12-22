import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { SlotFilters, SlotSort } from '@/pages/ethereum/slots/IndexPage.types';
import { GAS_PER_BLOB, VALUE_SORT_SECONDS } from '@/pages/ethereum/slots/utils/slot-query';
import { fetchSlotsPage, type SlotsPageArgs } from './useSlotsPage';

type Row = Record<string, unknown> & { slot: number; slot_start_date_time: number };

/** In-memory tables standing in for the API; genesis is 0 so a slot starts at slot * 12 */
const tables: Record<string, Row[]> = {};
const FIRST = 1000;
const LAST = 3999;
let mevUntil = LAST;

const isMissed = (slot: number): boolean => slot % 10 === 3;
const isMev = (slot: number): boolean => !isMissed(slot) && slot % 3 === 0 && slot <= mevUntil;
const entityOf = (slot: number): string => (slot % 5 === 0 ? 'lido' : 'kiln');
const gasOf = (slot: number): number => ((slot * 37) % 30) * 1_000_000;
const clOf = (slot: number): string => (slot % 4 === 0 ? 'teku' : 'lighthouse');

function buildTables(): void {
  const slots = Array.from({ length: LAST - FIRST + 1 }, (_, i) => FIRST + i);
  const at = (slot: number): Row => ({ slot, slot_start_date_time: slot * 12 });
  tables.fct_block_proposer_head = slots.map(slot => ({
    ...at(slot),
    proposer_validator_index: slot % 7,
    block_root: isMissed(slot) ? null : `0x${slot}`,
  }));
  tables.int_block_proposer_canonical = tables.fct_block_proposer_head;
  tables.fct_block_proposer = slots.map(slot => ({ ...at(slot), status: isMissed(slot) ? 'missed' : 'canonical' }));
  tables.fct_block_proposer_entity = slots.map(slot => ({ ...at(slot), organisation: entityOf(slot) }));
  const blocks = slots.filter(slot => !isMissed(slot));
  tables.fct_block_head = blocks.map(slot => ({
    ...at(slot),
    execution_payload_block_number: slot + 1,
    execution_payload_gas_used: gasOf(slot),
    execution_payload_blob_gas_used: (slot % 7) * GAS_PER_BLOB,
    execution_payload_transactions_count: slot % 11,
  }));
  // Finalized blocks, with an orphaned block beside the canonical one in slots ending in 5
  tables.fct_block = blocks.flatMap(slot => [
    ...(slot % 10 === 5 ? [{ ...at(slot), status: 'orphaned', execution_payload_transactions_count: 0 }] : []),
    {
      ...at(slot),
      status: 'canonical',
      execution_payload_block_number: slot + 1,
      execution_payload_transactions_count: 100 + (slot % 11),
    },
  ]);
  tables.fct_block_mev_head = blocks
    .filter(isMev)
    .map(slot => ({ ...at(slot), relay_names: [slot % 2 === 0 ? 'Aestus' : 'Flashbots'], builder_pubkey: '0xb' }));
  tables.fct_block_graffiti = blocks.map(slot => ({
    ...at(slot),
    consensus_client: clOf(slot),
    execution_client: 'geth',
  }));
  tables.fct_block_graffiti_head = tables.fct_block_graffiti.map(row => ({ ...row, block_root: `0x${row.slot}` }));
  tables.fct_engine_new_payload_by_slot = [];
  tables.fct_block_payload_ptc_vote_head = [];
  tables.fct_slot_payload_outcome = [];
}

/** Every request made, by table */
const calls: { table: string; query: Record<string, string | number> }[] = [];
/** Tables whose reads fail */
const failing = new Set<string>();

/** Applies the subset of the API's filter grammar the page uses */
function list(table: string) {
  return async ({ query }: { query: Record<string, string | number> }) => {
    calls.push({ table, query });
    if (failing.has(table)) throw new Error(`${table} unavailable`);
    let rows = [...(tables[table] ?? [])];
    for (const [key, raw] of Object.entries(query)) {
      const match = /^(.*)_(eq|gte|lte|lt|in_values|has|ends_with|contains)$/.exec(key);
      const [, field, op] = match ?? [];
      if (field === undefined || op === undefined) continue;
      const set = op === 'in_values' ? new Set(String(raw).split(',').map(Number)) : undefined;
      rows = rows.filter(row => {
        const value = row[field] as number | string | string[];
        if (op === 'eq') return value === raw;
        if (op === 'gte') return (value as number) >= Number(raw);
        if (op === 'lte') return (value as number) <= Number(raw);
        if (op === 'lt') return (value as number) < Number(raw);
        if (set) return set.has(value as number);
        if (op === 'has') return (value as string[]).includes(String(raw));
        if (op === 'contains') return String(value).includes(String(raw));
        return String(value).endsWith(String(raw));
      });
    }
    const order = String(query.order_by ?? 'slot desc')
      .split(',')
      .map(part => part.trim().split(' '));
    rows.sort((a, b) => {
      for (const [field, dir] of order) {
        if (field === undefined) continue;
        const diff = (a[field] as number) - (b[field] as number);
        if (diff !== 0) return dir === 'desc' ? -diff : diff;
      }
      return 0;
    });
    const offset = Number(query.page_token ?? 0);
    const size = Number(query.page_size);
    const page = rows.slice(offset, offset + size);
    const next = offset + size < rows.length ? String(offset + size) : undefined;
    return { data: { [table]: page, next_page_token: next } };
  };
}

vi.mock('@/api/sdk.gen', () => ({
  fctBlockProposerHeadServiceList: list('fct_block_proposer_head'),
  fctBlockProposerServiceList: list('fct_block_proposer'),
  fctBlockProposerEntityServiceList: list('fct_block_proposer_entity'),
  fctBlockHeadServiceList: list('fct_block_head'),
  fctBlockServiceList: list('fct_block'),
  fctBlockMevHeadServiceList: list('fct_block_mev_head'),
  fctBlockGraffitiServiceList: list('fct_block_graffiti'),
  fctBlockGraffitiHeadServiceList: list('fct_block_graffiti_head'),
  fctEngineNewPayloadBySlotServiceList: list('fct_engine_new_payload_by_slot'),
  fctSlotPayloadOutcomeServiceList: list('fct_slot_payload_outcome'),
  fctBlockPayloadPtcVoteHeadServiceList: list('fct_block_payload_ptc_vote_head'),
  intBlockProposerCanonicalServiceList: list('int_block_proposer_canonical'),
}));

/** Every page from the first, following next cursors */
async function allPages(args: Omit<SlotsPageArgs, 'cursor'>, headStart?: number): Promise<number[][]> {
  const pages: number[][] = [];
  let cursor: string | undefined;
  do {
    const page = await fetchSlotsPage({ ...args, cursor }, 0, false, headStart);
    pages.push(page.rows.map(row => row.slot));
    cursor = page.nextCursor;
  } while (cursor && pages.length < 1000);
  return pages;
}

const slotsWhere = (predicate: (slot: number) => boolean): number[] =>
  Array.from({ length: LAST - FIRST + 1 }, (_, i) => LAST - i).filter(predicate);

const args = (filters: SlotFilters, sort: SlotSort = 'slot', pageSize = 25): Omit<SlotsPageArgs, 'cursor'> => ({
  filters,
  sort,
  dir: 'desc',
  pageSize,
});

/** Now, just after the last slot starts */
const NOW = (LAST + 1) * 12;

describe('fetchSlotsPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW * 1000);
    mevUntil = LAST;
    calls.length = 0;
    failing.clear();
    buildTables();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads the newest page from the last hour, not the whole table', async () => {
    const first = await fetchSlotsPage({ ...args({}), cursor: undefined }, 0, false);
    expect(first.rows).toHaveLength(25);
    // Every read that lists slots in order; joins read the page's slots by number
    const reads = calls.filter(call => call.query.order_by);
    expect(reads.length).toBeGreaterThan(0);
    for (const { query } of reads) {
      expect(query.slot_start_date_time_lt).toBeDefined();
      expect(Number(query.slot_start_date_time_gte)).toBeGreaterThanOrEqual(NOW + 1 - 3600);
    }
  });

  it('widens past an empty hour, one window at a time', async () => {
    // Nothing in the last day: the head page widens to 7 days
    vi.setSystemTime((NOW + 86400) * 1000);
    const first = await fetchSlotsPage({ ...args({}), cursor: undefined }, 0, false);
    expect(first.rows.map(r => r.slot)).toEqual(slotsWhere(() => true).slice(0, 25));
    const widths = calls
      .filter(call => call.table === 'fct_block_proposer_head')
      .map(call => Number(call.query.slot_start_date_time_lt) - Number(call.query.slot_start_date_time_gte));
    expect(widths).toEqual([3600, 6 * 3600, 86400, 7 * 86400]);
  });

  it('bounds value sorts without a range to the last week', async () => {
    vi.setSystemTime((NOW + VALUE_SORT_SECONDS - 120) * 1000);
    const page = await fetchSlotsPage({ ...args({}, 'gas'), cursor: undefined }, 0, false);
    // Only the slots of the last two minutes before the table ends are in range
    expect(page.rows.every(row => row.slot * 12 >= NOW - 121)).toBe(true);
    const reads = calls.filter(call => call.table === 'fct_block_head' && call.query.order_by);
    expect(reads.every(call => Number(call.query.slot_start_date_time_gte) >= NOW - 121)).toBe(true);
  });

  it('pages through every slot newest first, and Previous returns the page before', async () => {
    const first = await fetchSlotsPage({ ...args({}), cursor: undefined }, 0, false);
    expect(first.rows.map(r => r.slot)).toEqual(slotsWhere(() => true).slice(0, 25));
    const second = await fetchSlotsPage({ ...args({}), cursor: first.nextCursor }, 0, false);
    expect(second.rows[0]?.slot).toBe(LAST - 25);
    const third = await fetchSlotsPage({ ...args({}), cursor: second.nextCursor }, 0, false);
    const back = await fetchSlotsPage({ ...args({}), cursor: third.prevCursor }, 0, false);
    expect(back.rows.map(r => r.slot)).toEqual(second.rows.map(r => r.slot));

    expect((await allPages(args({}))).flat()).toEqual(slotsWhere(() => true));
  });

  it('joins filters across tables without skipping or repeating slots between pages', async () => {
    const filters: SlotFilters = { entity: 'lido', source: 'local', cl: 'teku' };
    const expected = slotsWhere(s => entityOf(s) === 'lido' && !isMissed(s) && !isMev(s) && clOf(s) === 'teku');
    expect(expected.length).toBeGreaterThan(3);
    expect((await allPages(args(filters, 'slot', 3))).flat()).toEqual(expected);

    // Driven by the graffiti table, read in several batches
    const local = slotsWhere(s => !isMissed(s) && !isMev(s) && clOf(s) === 'lighthouse');
    expect((await allPages(args({ source: 'local', cl: 'lighthouse' }, 'slot', 50))).flat()).toEqual(local);
  });

  it('returns a short page with a cursor to keep searching when matches are sparse', async () => {
    // Driven by the graffiti table; no block carries that many blobs
    const filters: SlotFilters = { el: 'geth', blobsMin: 99 };
    const first = await fetchSlotsPage({ ...args(filters), cursor: undefined }, 0, false);
    expect(first.rows).toEqual([]);
    expect(first.partial).toBe(true);
    expect(first.searchedTo).toBeGreaterThan(FIRST);
    const rest = await allPages(args(filters));
    expect(rest.flat()).toEqual([]);
    expect(rest.length).toBeGreaterThan(1);
  });

  it('marks missed slots from the proposer table and finds them by status', async () => {
    const pages = await allPages(args({ status: 'missed' }, 'slot', 7));
    expect(pages.flat()).toEqual(slotsWhere(isMissed));
    const first = await fetchSlotsPage({ ...args({}), cursor: undefined }, 0, false);
    const missed = first.rows.find(row => isMissed(row.slot))!;
    expect(missed).toMatchObject({ status: 'missed', source: null, gasUsed: null });
  });

  it('orders by gas used across pages, with filters checked on other tables', async () => {
    const expected = slotsWhere(s => !isMissed(s) && clOf(s) === 'teku').sort((a, b) => gasOf(b) - gasOf(a) || b - a);
    expect((await allPages(args({ cl: 'teku' }, 'gas', 4))).flat()).toEqual(expected);
  });

  it('does not call a block local before the MEV table has reached it', async () => {
    mevUntil = 1190;
    buildTables();
    const page = await fetchSlotsPage({ ...args({}), cursor: undefined }, 0, false);
    const recent = page.rows.filter(row => row.slot > 1190 && !isMissed(row.slot));
    expect(recent.every(row => row.source === null)).toBe(true);
    const local = (await allPages(args({ source: 'local' }, 'slot', 10))).flat();
    expect(local[0]).toBeLessThanOrEqual(1190);
  });

  it('reads slots before the proposer head table from the canonical table', async () => {
    const headStart = 2000;
    // The canonical table only holds finalized slots
    tables.int_block_proposer_canonical = (tables.fct_block_proposer_head ?? []).filter(row => row.slot < 3900);
    // The status table reaches genesis, but only knows orphaned blocks from the head table's first slot
    for (const table of ['fct_block_proposer_head', 'fct_block_proposer_entity']) {
      tables[table] = (tables[table] ?? []).filter(row => row.slot >= headStart);
    }

    expect((await allPages(args({}), headStart)).flat()).toEqual(slotsWhere(() => true));
    expect((await allPages(args({ status: 'missed' }, 'slot', 7), headStart)).flat()).toEqual(slotsWhere(isMissed));
    // Orphaned blocks are only known from the head table's first slot, so the search stops there
    calls.length = 0;
    expect((await allPages(args({ status: 'orphaned' }), headStart)).flat()).toEqual([]);
    const statusReads = calls.filter(call => call.table === 'fct_block_proposer');
    expect(statusReads.length).toBeGreaterThan(0);
    expect(statusReads.every(call => Number(call.query.slot_start_date_time_gte) >= headStart * 12)).toBe(true);

    const old = await fetchSlotsPage({ ...args({}), cursor: 'lt:2010' }, 0, false, headStart);
    expect(old.rows.map(row => row.slot)).toEqual(slotsWhere(s => s < 2010).slice(0, 25));
    expect(old.rows.find(row => row.slot < headStart && isMissed(row.slot))).toMatchObject({
      status: 'missed',
      entity: null,
    });
    // Previous reads back up across the split
    const back = await fetchSlotsPage({ ...args({}), cursor: old.prevCursor }, 0, false, headStart);
    expect(back.rows.map(row => row.slot)).toEqual(slotsWhere(s => s >= 2010).slice(-25));
  });

  it('shows finalized blocks from fct_block and newer ones from fct_block_head', async () => {
    const finalTo = 3900;
    const txs = (rows: { slot: number; txCount: number | null }[]): [number, number | null][] =>
      rows.map(row => [row.slot, row.txCount]);
    const finalTxs = (slot: number): number => 100 + (slot % 11);

    const head = await fetchSlotsPage({ ...args({}), cursor: undefined }, 0, false, undefined, finalTo);
    expect(txs(head.rows)).toEqual(slotsWhere(s => s > LAST - 25).map(s => [s, isMissed(s) ? null : s % 11]));

    const old = await fetchSlotsPage({ ...args({}), cursor: 'lt:2010' }, 0, false, undefined, finalTo);
    expect(txs(old.rows)).toEqual(
      slotsWhere(s => s < 2010)
        .slice(0, 25)
        .map(s => [s, isMissed(s) ? null : finalTxs(s)])
    );

    // Value sorts page through fct_block_head but still show the finalized block
    const byGas = await fetchSlotsPage({ ...args({}, 'gas'), cursor: undefined }, 0, false, undefined, finalTo);
    for (const row of byGas.rows) expect(row.txCount).toBe(row.slot <= finalTo ? finalTxs(row.slot) : row.slot % 11);
  });

  it('filters by blob count from the payload blob gas', async () => {
    const pages = await allPages(args({ blobsMax: 0 }, 'slot', 10));
    expect(pages.flat()).toEqual(slotsWhere(s => !isMissed(s) && s % 7 === 0));
  });

  it('shows the newest final outcome beside live PTC votes, and keeps the list when outcomes fail', async () => {
    // An unmerged older version of the slot arrives after the newer one
    tables.fct_slot_payload_outcome = [
      { slot: LAST, slot_start_date_time: LAST * 12, updated_date_time: 20, payload_outcome: 'empty' },
      { slot: LAST, slot_start_date_time: LAST * 12, updated_date_time: 10, payload_outcome: 'missed' },
    ];
    tables.fct_block_payload_ptc_vote_head = [
      { slot: LAST, slot_start_date_time: LAST * 12, payload_present_votes: 500, ptc_validators_seen: 512 },
    ];
    const starts = { fct_slot_payload_outcome: 0 };
    const page = await fetchSlotsPage({ ...args({}), cursor: undefined }, 0, true, undefined, undefined, starts);
    expect(page.rows[0]).toMatchObject({ slot: LAST, outcome: 'empty', ptcPresentVotes: 500, ptcVotesSeen: 512 });
    expect(page.rows[1]).toMatchObject({ outcome: null, outcomeFailed: false });

    failing.add('fct_slot_payload_outcome');
    const failed = await fetchSlotsPage({ ...args({}), cursor: undefined }, 0, true, undefined, undefined, starts);
    expect(failed.rows).toHaveLength(25);
    expect(failed.rows[0]).toMatchObject({ outcome: null, outcomeFailed: true, ptcPresentVotes: 500 });
  });

  describe('slots after the last finalized one, from Gloas on', () => {
    const finalTo = LAST - 9;
    const payload = (slot: number, root: string, gas: number, status = 'VALID'): Row => ({
      slot,
      slot_start_date_time: slot * 12,
      block_root: root,
      status,
      block_number: slot + 1,
      gas_used: gas,
      tx_count: 40,
      blob_count: 6,
    });
    const load = (filters: SlotFilters = {}, starts = {}): ReturnType<typeof fetchSlotsPage> =>
      fetchSlotsPage({ ...args(filters), cursor: undefined }, 0, true, undefined, finalTo, starts);

    beforeEach(() => {
      // The block's own row has no payload: its number is null, or 0 in older rows, and its transactions can be 0
      tables.fct_block_head = (tables.fct_block_head ?? []).map(row => ({
        ...row,
        execution_payload_block_number: row.slot === LAST - 1 ? null : 0,
        execution_payload_gas_used: null,
        execution_payload_blob_gas_used: null,
        execution_payload_transactions_count: 0,
      }));
      tables.fct_block_graffiti = (tables.fct_block_graffiti ?? []).filter(row => row.slot <= finalTo);
      tables.fct_block_graffiti_head = [LAST, LAST - 1].map(slot => ({
        slot,
        slot_start_date_time: slot * 12,
        block_root: `0x${slot}`,
        consensus_client: 'prysm',
        execution_client: 'besu',
      }));
    });

    it('takes gas, transactions, blobs and clients from the tables that have them', async () => {
      // Both kinds of node report the block, and an orphaned block shares its slot
      tables.fct_engine_new_payload_by_slot = [
        payload(LAST, `0x${LAST}`, 30e6),
        payload(LAST, `0x${LAST}`, 30e6),
        payload(LAST, '0xorphan', 5e6),
        payload(LAST - 1, `0x${LAST - 1}`, 7e6, 'INVALID'),
      ];
      const { rows } = await load();
      expect(rows[0]).toMatchObject({
        blockNumber: LAST + 1,
        gasUsed: 30e6,
        txCount: 40,
        blobCount: 6,
        cl: 'prysm',
        el: 'besu',
      });
      // No node has run it yet: unknown, not zero
      expect(rows[1]).toMatchObject({ blockNumber: null, gasUsed: null, txCount: null, cl: 'prysm' });
      // Finalized slots keep their own rows
      expect(rows.find(row => row.slot === finalTo - 1)).toMatchObject({ cl: clOf(finalTo - 1), el: 'geth' });
    });

    it("leaves a block empty when its payload was run but didn't land", async () => {
      tables.fct_engine_new_payload_by_slot = [payload(LAST, `0x${LAST}`, 30e6)];
      tables.fct_slot_payload_outcome = [
        { slot: LAST, slot_start_date_time: LAST * 12, updated_date_time: 1, payload_outcome: 'empty' },
      ];
      const { rows } = await load({}, { fct_slot_payload_outcome: 0 });
      expect(rows[0]).toMatchObject({
        outcome: 'empty',
        blockNumber: null,
        gasUsed: null,
        txCount: null,
        blobCount: null,
      });
    });

    it('matches a client filter against the same clients it shows', async () => {
      // An orphaned block's client doesn't stand for its slot
      tables.fct_block_graffiti_head?.push({
        slot: LAST - 2,
        slot_start_date_time: (LAST - 2) * 12,
        block_root: '0xorphan',
        consensus_client: 'prysm',
        execution_client: 'besu',
      });
      expect((await load({ cl: 'prysm' })).rows.map(row => row.slot)).toEqual([LAST, LAST - 1]);
      expect((await load({ builder: '0xb', cl: 'prysm' })).rows.map(row => row.slot)).toEqual([LAST]);
    });
  });

  it("doesn't list a finalized orphan by its own clients, which the list doesn't show", async () => {
    const finalTo = 3900;
    const orphan = finalTo - 4;
    // The slot's only block was orphaned: the finalized graffiti skips it, the head graffiti and proposer tables don't
    tables.fct_block_graffiti = (tables.fct_block_graffiti ?? []).filter(
      row => row.slot <= finalTo && row.slot !== orphan
    );
    tables.fct_block_graffiti_head = (tables.fct_block_graffiti_head ?? []).map(row =>
      row.slot === orphan ? { ...row, consensus_client: 'grandine', execution_client: 'besu' } : row
    );
    const load = (filters: SlotFilters): ReturnType<typeof fetchSlotsPage> =>
      fetchSlotsPage(
        { ...args({ slotMin: orphan - 2, slotMax: orphan + 2, ...filters }) },
        0,
        false,
        undefined,
        finalTo
      );

    expect((await load({})).rows.find(row => row.slot === orphan)).toMatchObject({ cl: null, el: null });
    expect((await load({ cl: 'grandine', el: 'besu' })).rows).toEqual([]);
    // Its neighbours are still found
    const teku = [orphan - 2, orphan - 1, orphan + 1, orphan + 2].filter(s => !isMissed(s) && clOf(s) === 'teku');
    const lighthouse = [orphan - 2, orphan - 1, orphan + 1, orphan + 2].filter(s => !isMissed(s) && clOf(s) !== 'teku');
    expect((await load({ cl: 'teku' })).rows.map(row => row.slot)).toEqual(teku.reverse());
    expect((await load({ cl: 'lighthouse' })).rows.map(row => row.slot)).toEqual(lighthouse.reverse());
  });

  it('reads no outcomes on a network without the outcome table', async () => {
    await fetchSlotsPage({ ...args({}), cursor: undefined }, 0, true);
    expect(calls.some(call => call.table === 'fct_slot_payload_outcome')).toBe(false);
  });
});
