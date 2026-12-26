import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  continueLabel,
  everyoneRefused,
  isStayPrimary,
  nameOf,
  nobodyLeft,
  refusedCards,
  removePeople,
  staysOf,
} from '@/src/utils/groupStays';
import CustomButton from './CustomButton';
import PageHeader from './PageHeader';

export function useStayEdits(data: any, setData: (data: any) => void) {
  const router = useRouter();
  const [previous, setPrevious] = useState<{ booking: any; message: string }[]>([]);
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => {
        setPrevious([]);
        setFocused(false);
      };
    }, [])
  );
  const empty = isStayPrimary(data) && !!data.validationData && !staysOf(data).length;
  const refused = refusedCards(data);
  const remove = (cards: string[]) => {
    const who = cards.length === 1 ? nameOf(data, cards[0]) : `${cards.length} people`;
    const message = isStayPrimary(data) ? `${who} removed` : `Room removed for ${who}`;
    setPrevious([...previous, { booking: data, message }]);
    setData(removePeople(data, cards));
  };
  const last = previous[previous.length - 1];
  const undo = last && (
    <View className="flex-row items-center gap-x-2">
      <Text accessibilityLiveRegion="polite" className="flex-1 font-pregular text-sm text-gray-700">
        {last.message}
      </Text>
      <Pressable
        accessibilityRole="button"
        className="min-h-[44px] justify-center px-2"
        onPress={() => {
          setData(last.booking);
          setPrevious(previous.slice(0, -1));
        }}>
        <Text className="font-psemibold text-base text-gray-900 underline">Undo</Text>
      </Pressable>
    </View>
  );
  return {
    // A single refusal is a request error on the backend. Keep its known reason in place.
    validate: focused && !empty && !everyoneRefused(data),
    onRemove: (card: string) => remove([card]),
    undo,
    someoneRefused: !!refused.length,
    label: continueLabel(data),
    continueWithoutRefused: () =>
      nobodyLeft(data) ? router.dismissTo('/book-now') : remove(refused),
    emptyScreen: empty && (
      <SafeAreaView className="flex-1 bg-white">
        <PageHeader title="Booking Details" />
        <View className="flex-1 items-center justify-center gap-y-4 px-4">
          <Ionicons name="people-outline" size={36} color="#4b5563" />
          <Text className="font-pmedium text-lg">No one selected</Text>
        </View>
        <View className="px-4 pb-4">
          {undo}
          <CustomButton
            text="Choose people"
            textStyles="shrink text-center !text-gray-900"
            handlePress={() => router.dismissTo('/book-now')}
            containerStyles="min-h-[52px]"
          />
        </View>
      </SafeAreaView>
    ),
  };
}
