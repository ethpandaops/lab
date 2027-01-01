import { useQuery } from '@tanstack/react-query';
import { fctValidatorCountByCredentialTypeDailyServiceListOptions } from '@/api/@tanstack/react-query.gen';

/** Validators with 0x00 credentials on each of the last 90 days, oldest first. Empty while they load and when they can't */
export function useBlsCount(): { days: { time: number; count: number }[]; isLoading: boolean } {
  const { data, isLoading } = useQuery(
    fctValidatorCountByCredentialTypeDailyServiceListOptions({
      query: {
        credential_type_eq: '0x00',
        day_start_date_ne: '1970-01-01',
        order_by: 'day_start_date desc',
        page_size: 90,
      },
    })
  );
  const days = (data?.fct_validator_count_by_credential_type_daily ?? [])
    .map(row => ({ time: row.epoch_start_date_time ?? 0, count: row.validator_count ?? 0 }))
    .reverse();
  return { days, isLoading };
}
