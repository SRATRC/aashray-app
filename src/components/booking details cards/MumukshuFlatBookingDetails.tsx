import { View, Text, Image } from 'react-native';
import { colors, icons } from '@/src/constants';
import { useBookingStore } from '@/src/stores';
import { MaterialIcons } from '@expo/vector-icons';
import HorizontalSeparator from '../HorizontalSeparator';
import PeopleStatus, { type StayCardProps } from '../PeopleStatus';
import PrimaryAddonBookingCard from '../PrimaryAddonBookingCard';
import moment from 'moment';

const MumukshuFlatBookingDetails: React.FC<StayCardProps> = ({ containerStyles, onRemove }) => {
  const data = useBookingStore((state) => state.mumukshuData);

  const formattedStartDate = moment(data?.flat?.startDay).format('Do MMMM');
  const formattedEndDate = data?.flat?.endDay
    ? moment(data?.flat?.endDay).format('Do MMMM, YYYY')
    : null;

  const validationData = data?.validationData?.flatDetails;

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

      <PeopleStatus onRemove={onRemove} stays={validationData ?? []} data={data} />

      <View className="mb-4 gap-y-2">
        {validationData?.[0]?.flatno && (
          <View className="flex flex-row items-center gap-x-2 px-6">
            <MaterialIcons name="meeting-room" size={16} color={colors.gray_400} />
            <Text className="font-pregular text-gray-400">Flat Number:</Text>
            <Text className="font-pmedium text-black">{validationData[0]?.flatno || 'N/A'}</Text>
          </View>
        )}
      </View>
    </PrimaryAddonBookingCard>
  );
};

export default MumukshuFlatBookingDetails;
