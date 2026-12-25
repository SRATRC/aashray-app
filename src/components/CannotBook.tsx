import { View } from 'react-native';
import React from 'react';
import { status } from '../constants';
import { useBookingStore } from '../stores';
import Callout from './Callout';

const refusedStays = (validationData: any) =>
  [...(validationData?.roomDetails ?? []), ...(validationData?.flatDetails ?? [])].filter(
    (stay: any) => stay.status === status.STATUS_NOT_AVAILABLE
  );

export const isAnyoneRefused = (validationData: any) => refusedStays(validationData).length > 0;

// Who in the group cannot be booked, and why.
const CannotBook: React.FC<{ validationData: any }> = ({ validationData }) => {
  const mumukshuInfo = useBookingStore((state) => state.mumukshuInfo);
  const guestInfo = useBookingStore((state) => state.guestInfo);
  const refused = refusedStays(validationData);
  if (!refused.length) return null;

  return (
    <View className="mt-2 w-full gap-y-2 px-4">
      {refused.map((stay: any) => {
        const cardno = stay.mumukshu ?? stay.guest;
        const person = [...mumukshuInfo, ...guestInfo].find((p: any) => p.cardno === cardno);
        const name = person?.name || person?.issuedto || cardno;
        return <Callout key={cardno} variant="error" message={`${name}: ${stay.reason}`} />;
      })}
    </View>
  );
};

export default CannotBook;
