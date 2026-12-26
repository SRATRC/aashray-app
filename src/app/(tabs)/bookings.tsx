import React, { useState, useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { AppState, View, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { types } from '@/src/constants';
import { useQueryClient } from '@tanstack/react-query';
import RoomBookingCancellation from '@/src/components/cancel booking/RoomBookingCancellation';
import FoodBookingCancellation from '@/src/components/cancel booking/FoodBookingCancellation';
import TravelBookingCancellation from '@/src/components/cancel booking/TravelBookingCancellation';
import AdhyayanBookingCancellation from '@/src/components/cancel booking/AdhyayanBookingCancellation';
import EventBookingCancellation from '@/src/components/cancel booking/EventBookingCancellation';
import CustomChipGroup from '@/src/components/CustomChipGroup';

const LIST_QUERY: Record<string, string> = {
  [types.booking_type_adhyayan]: 'adhyayanBooking',
  [types.booking_type_room]: 'roomBooking',
  [types.booking_type_food]: 'foodBooking',
  [types.booking_type_travel]: 'travelBooking',
  [types.booking_type_event]: 'utsavBooking',
};

const BookingCategories = () => {
  const queryClient = useQueryClient();
  const [selectedChip, setSelectedChip] = useState<string>(types.booking_type_adhyayan);

  const CHIPS = [
    types.booking_type_adhyayan,
    types.booking_type_room,
    types.booking_type_food,
    types.booking_type_travel,
    types.booking_type_event,
  ];

  // Bookings change outside this tab (a new booking, a payment, staff), so refresh the open list each time it is shown.
  useFocusEffect(
    useCallback(() => {
      const refresh = () =>
        queryClient.invalidateQueries(
          { queryKey: [LIST_QUERY[selectedChip]] },
          { cancelRefetch: false }
        );
      refresh();
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') refresh();
      });
      return () => subscription.remove();
    }, [queryClient, selectedChip])
  );

  return (
    <View className="w-full flex-1">
      <View className="w-full px-4">
        <Text className="mt-6 font-psemibold text-2xl">{`${selectedChip} Booking`}</Text>

        <CustomChipGroup
          chips={CHIPS}
          selectedChip={selectedChip}
          handleChipPress={setSelectedChip}
        />
      </View>

      {selectedChip === types.booking_type_room && <RoomBookingCancellation />}
      {selectedChip === types.booking_type_food && <FoodBookingCancellation />}
      {selectedChip === types.booking_type_travel && <TravelBookingCancellation />}
      {selectedChip === types.booking_type_adhyayan && <AdhyayanBookingCancellation />}
      {selectedChip === types.booking_type_event && <EventBookingCancellation />}
    </View>
  );
};

const Bookings: React.FC = () => {
  return (
    <SafeAreaView className="flex-1 bg-white" edges={['top']}>
      <View className="flex-1">
        <BookingCategories />
      </View>
    </SafeAreaView>
  );
};

export default Bookings;
