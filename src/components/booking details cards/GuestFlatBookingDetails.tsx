import { View, Text, Image } from 'react-native';
import { icons } from '@/src/constants';
import { useBookingStore } from '@/src/stores';
import HorizontalSeparator from '../HorizontalSeparator';
import PrimaryAddonBookingCard from '../PrimaryAddonBookingCard';
import PeopleStatus, { type StayCardProps } from '../PeopleStatus';
import moment from 'moment';

const GuestFlatBookingDetails: React.FC<StayCardProps> = ({ containerStyles, onRemove }) => {
  const guestData = useBookingStore((store) => store.guestData);
  const formattedStartDate = moment(guestData?.flat?.startDay).format('Do MMMM');
  const formattedEndDate = guestData?.flat?.endDay
    ? moment(guestData?.flat?.endDay).format('Do MMMM, YYYY')
    : null;

  return (
    <PrimaryAddonBookingCard containerStyles={containerStyles} title="Flat Booking">
      <View className="flex flex-row items-center gap-x-4 p-4">
        <Image source={icons.room} className="h-10 w-10" resizeMode="contain" />
        <View className="w-full flex-1 justify-center gap-y-1">
          <Text className="text-md font-pmedium">
            {`${formattedStartDate} - ${formattedEndDate}`}
          </Text>
        </View>
      </View>

      <HorizontalSeparator otherStyles={'mb-2'} />

      <PeopleStatus
        onRemove={onRemove}
        stays={guestData?.validationData?.flatDetails ?? []}
        data={guestData}
      />
      {/* {guestData.flat.charge && (
        <View className="flex flex-row items-center gap-x-2 px-6 pb-4">
          <Image source={icons.charge} className="h-4 w-4" resizeMode="contain" />
          <Text className="font-pregular text-gray-400">Charges:</Text>
          <Text className="font-pmedium text-black">₹ {guestData.flat.charge}</Text>
        </View>
      )} */}
    </PrimaryAddonBookingCard>
  );
};

export default GuestFlatBookingDetails;
