// S7: the Food category's body is handed in here, so BookHub never imports flows/Food (which
// imports BookHub). S8: the Travel category's too. S9: Adhyayan and Utsav too.
import { BookTab } from '@/src/design-lab/v4/BookHub';
import { AdhyayanBody } from '@/src/design-lab/v4/flows/Adhyayan';
import { FoodBody } from '@/src/design-lab/v4/flows/Food';
import { TravelBody } from '@/src/design-lab/v4/flows/Travel';
import { UtsavBody } from '@/src/design-lab/v4/flows/Utsav';

export default function Book() {
  return <BookTab food={FoodBody} travel={TravelBody} adhyayan={AdhyayanBody} utsav={UtsavBody} />;
}
