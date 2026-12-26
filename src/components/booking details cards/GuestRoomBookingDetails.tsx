import { View, Text, Image } from 'react-native';
import { useMemo } from 'react';
import { icons } from '@/src/constants';
import { useBookingStore } from '@/src/stores';
import HorizontalSeparator from '../HorizontalSeparator';
import PrimaryAddonBookingCard from '../PrimaryAddonBookingCard';
import PeopleStatus, { type StayCardProps } from '../PeopleStatus';
import moment from 'moment';

const GuestRoomBookingDetails: React.FC<StayCardProps> = ({ containerStyles, onRemove }) => {
  const guestData = useBookingStore((store) => store.guestData);

  const groupedBookings = useMemo(() => {
    const roomDetails = guestData?.validationData?.roomDetails || [];
    const groups: { [key: string]: any } = {};

    roomDetails.forEach((booking: any) => {
      const range =
        booking.range ||
        (() => {
          if (booking.dates) {
            const parts = booking.dates.split(' to ');
            if (parts.length === 2) {
              return { start: parts[0], end: parts[1] };
            }
          }
          return {
            start: guestData?.room?.startDay,
            end: guestData?.room?.endDay,
          };
        })();

      const key = `${range.start}-${range.end}`;
      if (!groups[key]) {
        groups[key] = {
          range,
          bookings: [],
        };
      }
      groups[key].bookings.push(booking);
    });

    return Object.values(groups);
  }, [guestData]);

  const renderBookingItem = (group: any, index: number) => {
    const formattedStartDate = moment(group.range.start).format('Do MMMM');
    const formattedEndDate = moment(group.range.end).format('Do MMMM, YYYY');

    return (
      <>
        <View className="flex flex-row items-center gap-x-4 p-4">
          <Image source={icons.room} className="h-10 w-10" resizeMode="contain" />
          <View className="w-full flex-1 justify-center gap-y-1">
            <Text className="text-md font-pmedium">
              {`${formattedStartDate} - ${formattedEndDate}`}
            </Text>
          </View>
        </View>

        <HorizontalSeparator otherStyles={'mb-2'} />

        <PeopleStatus onRemove={onRemove} stays={group.bookings} data={guestData} />
      </>
    );
  };

  return (
    <PrimaryAddonBookingCard
      containerStyles={containerStyles}
      title="Raj Sharan Booking"
      items={groupedBookings}
      renderItem={renderBookingItem}
    />
  );
};

export default GuestRoomBookingDetails;
