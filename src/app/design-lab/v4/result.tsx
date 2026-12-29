import { useLocalSearchParams } from 'expo-router';

import { PaymentsResult } from '@/src/design-lab/v4/Payments';
import { ResultScreen } from '@/src/design-lab/v4/flows/Review';

/** Review's result, or (S11) the result of paying from Pending payments: `&from=payments`. */
export default function Result() {
  const { from, kind } = useLocalSearchParams<{ from?: string; kind?: string }>();
  return from === 'payments' ? <PaymentsResult failed={kind === 'failed'} /> : <ResultScreen />;
}
