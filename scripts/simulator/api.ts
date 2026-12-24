import { setTimeout } from 'node:timers/promises';

const API = 'https://lab.ethpandaops.io/api/v1/mainnet/';
const TRIES = 5;
const PAGE = 10_000;
/** Requests in flight at once, so a backtest never crowds out the site's own readers */
const AT_ONCE = 4;

async function page(table: string, query: Record<string, string>): Promise<Record<string, unknown>> {
  const url = `${API}${table}?${new URLSearchParams(query)}`;
  for (let left = TRIES; ; left--) {
    try {
      let response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
      while (response.status === 429) {
        const { retry_after = 1 } = (await response.json()) as { retry_after?: number };
        await setTimeout(retry_after * 1000);
        response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
      }
      if (response.ok) return (await response.json()) as Record<string, unknown>;
      throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`);
    } catch (error) {
      if (left === 1) throw new Error(`${table} ${JSON.stringify(query).slice(0, 200)}`, { cause: error });
      await setTimeout((TRIES - left + 1) * 2000);
    }
  }
}

/** Every row of `table` matching `query` */
export async function rows<T>(table: string, query: Record<string, string | number>): Promise<T[]> {
  const asked = Object.fromEntries(Object.entries(query).map(([k, v]) => [k, String(v)]));
  const all: T[] = [];
  for (let token = ''; ; ) {
    const got = await page(table, { ...asked, page_size: String(PAGE), ...(token && { page_token: token }) });
    for (const row of (got[table] ?? []) as T[]) all.push(row);
    token = String(got.next_page_token ?? '');
    if (!token) return all;
  }
}

/** The first row of `table` matching `query`, or null when there is none */
export async function first<T>(table: string, query: Record<string, string>): Promise<T | null> {
  const got = await page(table, { ...query, page_size: '1' });
  return ((got[table] ?? []) as T[])[0] ?? null;
}

/** `work` on each of `items`, a few at a time, in order */
export async function each<I>(items: I[], work: (item: I) => Promise<void>): Promise<void> {
  const left = items.values();
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (const item of left) await work(item);
    })
  );
}
