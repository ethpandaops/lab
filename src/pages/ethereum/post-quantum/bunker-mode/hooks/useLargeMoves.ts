import { useQuery } from '@tanstack/react-query';

import { fctAddressEthBalanceDailyServiceList } from '@/api/sdk.gen';
import type { FctAddressEthBalanceDaily } from '@/api/types.gen';
import { useNetwork } from '@/hooks/useNetwork';
import { MOVE_ETH, weiToEth, type AddressBalance } from '@/pages/ethereum/post-quantum/bunker-mode/utils/key-exposure';
import { offsetPageToken } from '@/utils/page-token';

const PAGE_SIZE = 1_000;
/** Addresses one lookup names, which keeps its URL short */
const LOOKUP_SIZE = 100;

type Balances = Map<string, AddressBalance>;

const toBalances = (rows: readonly FctAddressEthBalanceDaily[]): Balances =>
  new Map(rows.map(row => [row.address ?? '', { exposure: row.key_exposure ?? '', eth: weiToEth(row.balance) }]));

/**
 * Balances on `firstDay` and `lastDay` of every address that held `MOVE_ETH` or more never-signed on either day: the
 * only addresses whose never-signed ETH can have changed by that much between them.
 */
export function useLargeMoves(
  firstDay: string | undefined,
  lastDay: string | undefined
): { first: Balances; last: Balances; isLoading: boolean; error: Error | null } {
  const { currentNetwork } = useNetwork();

  const result = useQuery({
    queryKey: ['bunker-mode', 'large-moves', currentNetwork?.name, firstDay, lastDay],
    queryFn: async ({ signal }) => {
      const neverSignedFrom = async (day: string): Promise<FctAddressEthBalanceDaily[]> => {
        const rows: FctAddressEthBalanceDaily[] = [];
        for (let page = 0; ; page++) {
          const { data } = await fctAddressEthBalanceDailyServiceList({
            query: {
              day_start_date_eq: day,
              key_exposure_eq: 'never_signed',
              order_by: 'balance desc',
              page_size: PAGE_SIZE,
              page_token: offsetPageToken(page, PAGE_SIZE),
            },
            signal,
            throwOnError: true,
          });
          const batch = data.fct_address_eth_balance_daily ?? [];
          rows.push(...batch.filter(row => weiToEth(row.balance) >= MOVE_ETH));
          if (batch.length < PAGE_SIZE || weiToEth(batch.at(-1)?.balance) < MOVE_ETH) return rows;
        }
      };
      const lookup = async (day: string, addresses: string[]): Promise<FctAddressEthBalanceDaily[]> => {
        const chunks = Array.from({ length: Math.ceil(addresses.length / LOOKUP_SIZE) }, (_, i) =>
          addresses.slice(i * LOOKUP_SIZE, (i + 1) * LOOKUP_SIZE)
        );
        const pages = await Promise.all(
          chunks.map(chunk =>
            fctAddressEthBalanceDailyServiceList({
              query: { day_start_date_eq: day, address_in_values: chunk.join(','), page_size: chunk.length },
              signal,
              throwOnError: true,
            }).then(({ data }) => data.fct_address_eth_balance_daily ?? [])
          )
        );
        return pages.flat();
      };

      const [onFirst, onLast] = await Promise.all([neverSignedFrom(firstDay!), neverSignedFrom(lastDay!)]);
      const first = toBalances(onFirst);
      const last = toBalances(onLast);
      const [earlier, later] = await Promise.all([
        lookup(
          firstDay!,
          [...last.keys()].filter(a => !first.has(a))
        ),
        lookup(
          lastDay!,
          [...first.keys()].filter(a => !last.has(a))
        ),
      ]);
      toBalances(earlier).forEach((balance, address) => first.set(address, balance));
      toBalances(later).forEach((balance, address) => last.set(address, balance));
      return { first, last };
    },
    enabled: !!currentNetwork && !!firstDay && !!lastDay,
  });

  return {
    first: result.data?.first ?? new Map(),
    last: result.data?.last ?? new Map(),
    isLoading: result.isLoading,
    error: result.error as Error | null,
  };
}
