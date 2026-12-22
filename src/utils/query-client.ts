import { hashKey, QueryClient, type DefaultOptions, type Query, type QueryKey } from '@tanstack/react-query';
import type { Bounds, Config } from '@/lab-api';
import { getBoundsQueryKey, getConfigQueryKey } from '@/lab-api/@tanstack/react-query.gen';

declare global {
  interface Window {
    /** The configuration, set by lab-backend in index.html. */
    __CONFIG__?: Config;
    /** Each network's bounds, by network name, set by lab-backend in index.html. */
    __BOUNDS__?: Record<string, Bounds>;
  }
}

/**
 * The app's query client; tests and stories pass their own defaults, such as `{ retry: false }`.
 *
 * A failed query keeps retrying, backing off to every 30 s, so the app recovers when the API does.
 *
 * The configuration and bounds lab-backend injected into the page seed the cache, so the first render does not wait
 * for them. The Vite dev server serves the page unmodified, so there they are fetched.
 */
export function createQueryClient(queries: DefaultOptions['queries'] = {}): QueryClient {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        retry: Infinity,
        retryDelay: attempt => Math.min(1000 * 2 ** attempt, 30_000),
        ...queries,
      },
    },
  });

  if (window.__CONFIG__) client.setQueryData(getConfigQueryKey(), window.__CONFIG__);

  for (const [network, bounds] of Object.entries(window.__BOUNDS__ ?? {})) {
    client.setQueryData(getBoundsQueryKey({ path: { network } }), bounds);
  }

  return client;
}

/** The lab-api operations whose queries every network shares (operationIds in openapi/lab-backend.yaml). */
const NETWORK_FREE_QUERIES = new Set(['getConfig', 'getBounds']);

/** Whether every network shares a query: the configuration has no network, and bounds name theirs in their key. */
export function isNetworkFree([key]: QueryKey): boolean {
  return typeof key === 'object' && key !== null && '_id' in key && NETWORK_FREE_QUERIES.has(String(key._id));
}

/**
 * A view of `base`'s cache that keeps each network's queries apart, whatever their keys say: the same key is another
 * query on another network. `placeholderData` functions, such as `keepPreviousData`, are never given another network's
 * data.
 */
export function createNetworkQueryClient(base: QueryClient, network: string): QueryClient {
  const defaults = base.getDefaultOptions();
  const client = new QueryClient({
    queryCache: base.getQueryCache(),
    mutationCache: base.getMutationCache(),
    defaultOptions: {
      ...defaults,
      queries: {
        ...defaults.queries,
        queryKeyHashFn: key => (isNetworkFree(key) ? hashKey(key) : `${network}:${hashKey(key)}`),
      },
    },
  });

  const defaultQueryOptions = client.defaultQueryOptions.bind(client);
  client.defaultQueryOptions = ((options: Parameters<typeof defaultQueryOptions>[0]) => {
    const defaulted = defaultQueryOptions(options);
    const { placeholderData } = defaulted;
    if (options._defaulted || typeof placeholderData !== 'function') return defaulted;
    return {
      ...defaulted,
      placeholderData: (data: unknown, query: Query | undefined) =>
        query?.queryHash.startsWith(`${network}:`)
          ? placeholderData(data, query)
          : placeholderData(undefined, undefined),
    };
  }) as QueryClient['defaultQueryOptions'];

  return client;
}
