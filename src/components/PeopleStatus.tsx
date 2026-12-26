import { Pressable, View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, status } from '@/src/constants';
import { useAuthStore } from '@/src/stores';
import { isStayPrimary, nameOf, stayLabel } from '@/src/utils/groupStays';

export interface StayCardProps {
  containerStyles: string;
  onRemove: (card: string) => void;
}

export default function PeopleStatus({
  stays,
  data,
  onRemove,
}: Omit<StayCardProps, 'containerStyles'> & { stays: any[]; data: any }) {
  const self = useAuthStore((state) => state.user.cardno);
  const addon = !isStayPrimary(data);
  return (
    <View className="px-4 pb-2">
      {addon && (
        <Text className="mb-1 font-pregular text-sm text-gray-600">
          {data.primary === 'adhyayan'
            ? 'Removing a room keeps the Adhyayan booking.'
            : 'Remove rooms here. Other bookings stay the same.'}
        </Text>
      )}
      {stays.map((stay) => {
        const card = stay.mumukshu ?? stay.guest;
        const name = nameOf(data, card);
        const available = stay.status === status.STATUS_AVAILABLE;
        const waiting = stay.status === status.STATUS_WAITING;
        return (
          <View key={card} className="flex-row items-center gap-x-3 py-2">
            <View
              style={{ borderRadius: 18 }}
              className={`h-9 w-9 items-center justify-center ${available ? 'bg-emerald-50' : waiting ? 'bg-amber-50' : 'bg-slate-100'}`}>
              <Ionicons
                name={
                  available ? 'checkmark' : waiting ? 'time-outline' : 'information-circle-outline'
                }
                color={available ? '#047857' : waiting ? '#92400e' : colors.gray_600}
                size={21}
              />
            </View>
            <View className="flex-1">
              <Text className="font-pmedium text-base text-black">
                {name}
                {self === card ? ' (you)' : ''}
              </Text>
              <Text
                className={`font-pregular text-sm ${available ? 'text-emerald-800' : waiting ? 'text-amber-800' : 'text-gray-600'}`}>
                {stayLabel(stay)}
              </Text>
            </View>
            <Pressable
              className="-mr-2 h-12 w-12 items-center justify-center rounded-full active:bg-gray-200"
              accessibilityRole="button"
              accessibilityLabel={addon ? `Remove room for ${name}` : `Remove ${name} from booking`}
              onPress={() => onRemove(card)}>
              <Ionicons name="close" size={22} color={colors.gray_600} />
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}
