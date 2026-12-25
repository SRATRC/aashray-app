import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/src/stores';
import handleAPICall from '@/src/utils/HandleApiCall';

export interface ClosedPeriod {
  from: string;
  to: string;
  kind: 'closed' | 'waitlist' | 'utsav';
  name?: string;
  attending?: boolean;
  checkoutOnFirstDay?: boolean;
}

// The calendar works without this list, so an older server or no network shows no error.
export const useClosedDates = (): ClosedPeriod[] => {
  const cardno = useAuthStore((state) => state.user?.cardno);

  const { data } = useQuery<ClosedPeriod[]>({
    queryKey: ['closedDates', cardno],
    queryFn: () =>
      new Promise((resolve, reject) => {
        handleAPICall(
          'GET',
          '/stay/closed-dates',
          { cardno },
          null,
          (res: any) =>
            resolve(
              res.data.map((period: ClosedPeriod) => ({
                ...period,
                checkoutOnFirstDay: period.kind === 'utsav',
              }))
            ),
          () => {},
          (error: any) => reject(new Error(error.message)),
          false
        );
      }),
    enabled: !!cardno,
    retry: false,
  });

  return data ?? [];
};
