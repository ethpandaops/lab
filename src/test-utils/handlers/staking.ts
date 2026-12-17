import { http, HttpResponse } from 'msw';
import type { Network } from '@/hooks/useConfig/useConfig.types';
import type { Bounds } from '@/hooks/useBounds';
import { BASE_URL, PATH_PREFIX } from '@/utils/api-config';

/** Mainnet, the one network the staking models run on */
export const stakingNetwork: Network = {
  name: 'mainnet',
  display_name: 'Mainnet',
  chain_id: 1,
  genesis_time: 1606824023,
  genesis_delay: 0,
  forks: { consensus: {} },
};

const boundsUrl = `${BASE_URL}${PATH_PREFIX}/:network/bounds`;
const rateDailyUrl = '*/fct_staking_protocol_rate_daily';

/** Lido's rate source from before its first report to the newest block any table has reached */
const lidoRateBounds: Bounds = {
  fct_lido_oracle_report: { min: 17_000_000, max: 26_650_000 },
};

/** MSW handlers for the staking pages' bounds and earliest-row reads, one per state a test or story needs */
export const stakingHandlers = {
  /** Lido's rate source whole and current */
  bounds: http.get(boundsUrl, () => HttpResponse.json(lidoRateBounds)),
  /** Lido's rate source reaching back only to block 20,948,453 */
  backfilling: http.get(boundsUrl, () =>
    HttpResponse.json({ fct_lido_oracle_report: { min: 20_948_453, max: 26_650_000 } })
  ),
  /** Whole, but trailing the newest block another table has reached by more than a day */
  behind: http.get(boundsUrl, () =>
    HttpResponse.json({
      fct_lido_oracle_report: { min: 17_000_000, max: 20_300_000 },
      int_lido_deposit: { min: 20_948_453, max: 26_650_000 },
    })
  ),
  boundsFailure: http.get(boundsUrl, () => HttpResponse.json({ message: 'unavailable' }, { status: 500 })),
  /** The latest rebuild ran from the whole history: Lido's first rate row is the day of its first report */
  rebuilt: http.get(rateDailyUrl, () =>
    HttpResponse.json({ fct_staking_protocol_rate_daily: [{ day_start_date: '2023-05-16', protocol: 'lido' }] })
  ),
  /** The latest rebuild ran while the source was partial: Lido's first rate row is days ago */
  partialRebuild: http.get(rateDailyUrl, () =>
    HttpResponse.json({ fct_staking_protocol_rate_daily: [{ day_start_date: '2026-12-10', protocol: 'lido' }] })
  ),
};
