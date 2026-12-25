import { View, Text } from 'react-native';
import React from 'react';
import { status } from '@/src/constants';
import { nameOf } from '@/src/utils/groupStays';

const LOOKS: { [key: string]: { label: string; text: string; chip: string } } = {
  [status.STATUS_AVAILABLE]: {
    label: 'Available',
    text: 'text-green-200',
    chip: 'bg-green-100',
  },
  [status.STATUS_WAITING]: {
    label: 'Waiting list',
    text: 'text-amber-800',
    chip: 'bg-amber-50',
  },
  [status.STATUS_NOT_AVAILABLE]: {
    label: 'Not available',
    text: 'text-red-200',
    chip: 'bg-red-100',
  },
};

const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('');

// One row for each person in a stay: who can be booked, who waits, who cannot and why.
const PeopleStatus: React.FC<{ stays: any[]; data: any }> = ({ stays, data }) => (
  <View className="gap-y-4 px-4 pb-4">
    {stays.map((stay) => {
      const cardno = stay.mumukshu ?? stay.guest;
      const name = nameOf(data, cardno);
      const look = LOOKS[stay.status] ?? LOOKS[status.STATUS_WAITING];
      return (
        <View key={cardno} className="flex-row items-center gap-x-3">
          <View className="h-9 w-9 items-center justify-center rounded-full bg-gray-100">
            <Text className="font-pmedium text-xs text-gray-500">{initials(name)}</Text>
          </View>
          <View className="flex-1">
            <Text className="font-pmedium text-base text-black" numberOfLines={1}>
              {name}
            </Text>
            {!!stay.reason && (
              <Text className="font-pregular text-sm text-gray-500">{stay.reason}</Text>
            )}
          </View>
          <View className={`rounded-lg px-2 py-1 ${look.chip}`}>
            <Text className={`font-pregular text-sm ${look.text}`}>{look.label}</Text>
          </View>
        </View>
      );
    })}
  </View>
);

export default PeopleStatus;
