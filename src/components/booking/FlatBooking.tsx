import { View, Text, Alert } from 'react-native';
import React, { useCallback, useState } from 'react';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuthStore, useBookingStore } from '@/src/stores';
import { types } from '@/src/constants';
import { keepPeople } from '@/src/utils/groupStays';
import { useClosedDates } from '@/src/hooks/useClosedDates';
import { useTabBarPadding } from '@/src/hooks/useTabBarPadding';
import CustomCalender from '../CustomCalender';
import CustomChipGroup from '../CustomChipGroup';
import OtherMumukshuForm from '../OtherMumukshuForm';
import CustomButton from '../CustomButton';
import GuestForm from '../GuestForm';
import handleAPICall from '@/src/utils/HandleApiCall';
import { withGuestCards } from '@/src/utils/withGuestCards';
import moment from 'moment';
import CustomAlert from '../CustomAlert';
import { isValidDob } from '@/src/utils/guestFields';

const CHIPS = ['Mumukshus', 'Guest'];
const INITIAL_MUMUKSHU_FORM = {
  startDay: '',
  endDay: '',
  mumukshus: [
    {
      cardno: '',
      mobno: '',
    },
  ],
};

const INITIAL_GUEST_FORM = {
  startDay: '',
  endDay: '',
  guests: [
    {
      name: '',
      gender: '',
      mobno: '',
      type: '',
      dob: '',
      center: '',
    },
  ],
};

const FlatBooking = () => {
  const { user } = useAuthStore();
  const updateMumukshuBooking = useBookingStore((state) => state.updateMumukshuBooking);
  const updateGuestBooking = useBookingStore((state) => state.updateGuestBooking);
  const setGuestInfo = useBookingStore((state) => state.setGuestInfo);
  const setMumukshuInfo = useBookingStore((state) => state.setMumukshuInfo);
  const router = useRouter();
  const tabBarPadding = useTabBarPadding();
  // A flat stays available in an Utsav, and from the last day of any other closed period.
  const closedPeriods = useClosedDates()
    .filter((period) => period.kind !== 'utsav')
    .map(({ from, to, kind }) => ({
      from,
      to: from === to ? to : moment(to).subtract(1, 'day').format('YYYY-MM-DD'),
      kind,
      checkoutOnFirstDay: true,
    }));
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [selectedChip, setSelectedChip] = useState(CHIPS[0]);
  const handleChipClick = (chip: any) => {
    setSelectedChip(chip);
  };

  const [mumukshuForm, setMumukshuForm] = useState(INITIAL_MUMUKSHU_FORM);
  const addMumukshuForm = () => {
    setMumukshuForm((prev) => ({
      ...prev,
      mumukshus: [
        ...prev.mumukshus,
        {
          cardno: '',
          mobno: '',
        },
      ],
    }));
  };

  const removeMumukshuForm = (indexToRemove: any) => {
    setMumukshuForm((prev) => ({
      ...prev,
      mumukshus: prev.mumukshus.filter((_, index) => index !== indexToRemove),
    }));
  };

  const handleMumukshuFormChange = (index: any, key: any, value: any) => {
    setMumukshuForm((prev) => ({
      ...prev,
      mumukshus: prev.mumukshus.map((mumukshu, i) =>
        i === index ? { ...mumukshu, [key]: value } : mumukshu
      ),
    }));
  };

  const isMumukshuFormValid = () => {
    if (!mumukshuForm.startDay || !mumukshuForm.endDay) {
      return false;
    }

    return mumukshuForm.mumukshus.every((mumukshu) => {
      return mumukshu.mobno && mumukshu.mobno?.length == 10 && mumukshu.cardno;
    });
  };

  const [guestForm, setGuestForm] = useState(INITIAL_GUEST_FORM);
  useFocusEffect(
    useCallback(() => {
      const remaining = keepPeople();
      if (remaining) {
        setGuestForm((prev) => ({
          ...prev,
          guests: remaining(prev.guests),
        }));
        setMumukshuForm((prev) => ({
          ...prev,
          mumukshus: remaining(prev.mumukshus),
        }));
        return;
      }
      setMumukshuForm(({ startDay, endDay }) => ({ ...INITIAL_MUMUKSHU_FORM, startDay, endDay }));
      // The calendar keeps its dates, so only the people are cleared.
      setGuestForm(({ startDay, endDay }) => ({ ...INITIAL_GUEST_FORM, startDay, endDay }));
    }, [])
  );
  const addGuestForm = () => {
    setGuestForm((prev) => ({
      ...prev,
      guests: [
        ...prev.guests,
        {
          name: '',
          gender: '',
          mobno: '',
          type: '',
          dob: '',
          center: '',
        },
      ],
    }));
  };

  const handleGuestFormChange = (index: any, field: any, value: any) => {
    const updatedForms = guestForm.guests.map((guest, i) =>
      i === index ? { ...guest, [field]: value } : guest
    );
    setGuestForm((prev) => ({ ...prev, guests: updatedForms }));
  };

  const removeGuestForm = (indexToRemove: any) => {
    setGuestForm((prev) => ({
      ...prev,
      guests: prev.guests.filter((_, index) => index !== indexToRemove),
    }));
  };

  const isGuestFormValid = () => {
    if (!guestForm.startDay || !guestForm.endDay) {
      return false;
    }

    return guestForm.guests.every((guest: any) => {
      if (guest.cardno) return guest.mobno && guest.mobno?.length == 10;
      else
        return (
          guest.name &&
          guest.gender &&
          guest.type &&
          isValidDob(guest.dob) &&
          guest.center &&
          guest.mobno &&
          guest.mobno?.length == 10
        );
    });
  };

  function transformMumukshuData(inputData: any) {
    const { startDay, endDay, mumukshus } = inputData;

    return {
      startDay,
      endDay,
      mumukshuGroup: mumukshus.map((mumukshu: any) => mumukshu),
    };
  }

  return (
    <View className="mt-3 w-full flex-1">
      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 8,
          paddingBottom: tabBarPadding + 20,
        }}
        showsVerticalScrollIndicator={false}
        alwaysBounceVertical={false}
        keyboardShouldPersistTaps="handled">
        <CustomCalender
          type={'period'}
          closedPeriods={closedPeriods}
          startDay={mumukshuForm.startDay}
          setStartDay={(day: any) => {
            setGuestForm((prev) => ({ ...prev, startDay: day, endDay: '' }));
            setMumukshuForm((prev) => ({
              ...prev,
              startDay: day,
              endDay: '',
            }));
          }}
          endDay={mumukshuForm.endDay}
          setEndDay={(day: any) => {
            setGuestForm((prev) => ({ ...prev, endDay: day }));
            setMumukshuForm((prev) => ({ ...prev, endDay: day }));
          }}
          minDate={moment().format('YYYY-MM-DD')}
        />

        <View className="mt-7 flex w-full flex-col">
          <Text className="font-pmedium text-base text-gray-600">Book for</Text>
          <CustomChipGroup
            chips={CHIPS}
            selectedChip={selectedChip}
            handleChipPress={handleChipClick}
            containerStyles={'mt-1'}
            chipContainerStyles={'py-2'}
            textStyles={'text-sm'}
          />
        </View>

        {selectedChip === CHIPS[0] && (
          <OtherMumukshuForm
            mumukshuForm={mumukshuForm}
            setMumukshuForm={setMumukshuForm}
            handleMumukshuFormChange={handleMumukshuFormChange}
            addMumukshuForm={addMumukshuForm}
            removeMumukshuForm={removeMumukshuForm}
          />
        )}

        {selectedChip === CHIPS[1] && (
          <GuestForm
            guestForm={guestForm}
            setGuestForm={setGuestForm}
            handleGuestFormChange={handleGuestFormChange}
            addGuestForm={addGuestForm}
            removeGuestForm={removeGuestForm}
          />
        )}

        <CustomButton
          text="Book Now"
          handlePress={async () => {
            setIsSubmitting(true);
            if (selectedChip == CHIPS[0]) {
              if (!isMumukshuFormValid()) {
                CustomAlert.alert('Validation Error', 'Please fill all required fields');
                setIsSubmitting(false);
                return;
              }

              // Transform and save flat booking data
              const mumukshuInfoArray = mumukshuForm.mumukshus.map((mumukshu: any) => ({
                cardno: mumukshu.cardno,
                name: mumukshu.issuedto,
              }));
              setMumukshuInfo(mumukshuInfoArray);
              const flatData = transformMumukshuData(mumukshuForm);
              await updateMumukshuBooking('flat', flatData);
              router.push(`/mumukshuBooking/${types.FLAT_DETAILS_TYPE}`);
              setIsSubmitting(false);
            }

            if (selectedChip == CHIPS[1]) {
              if (!isGuestFormValid()) {
                CustomAlert.alert('Validation Error', 'Please fill all required fields');
                setIsSubmitting(false);
                return;
              }

              await handleAPICall(
                'POST',
                '/guest',
                null,
                {
                  cardno: user.cardno,
                  guests: guestForm.guests,
                },
                async (res: any) => {
                  // Store guest information (cardno and name/issuedto) in the store
                  const guestInfoArray = res.guests.map((apiGuest: any) => ({
                    cardno: apiGuest.cardno,
                    name: apiGuest.issuedto || apiGuest.name,
                  }));
                  setGuestInfo(guestInfoArray);

                  const updatedGuests = withGuestCards<any>(guestForm.guests, res.guests).map(
                    (guest) => guest.cardno
                  );

                  // Transform and save guest flat booking data
                  const transformedData = {
                    startDay: guestForm.startDay,
                    endDay: guestForm.endDay,
                    guests: updatedGuests,
                  };

                  // Keep the new card numbers, so "Change dates" does not create the guests again.
                  setGuestForm((prev) => ({
                    ...prev,
                    guests: prev.guests.map((guest: any, i) => ({
                      ...guest,
                      cardno: guest.cardno || updatedGuests[i],
                    })),
                  }));

                  await updateGuestBooking('flat', transformedData);
                  router.push(`/guestBooking/${types.FLAT_DETAILS_TYPE}`);
                  setIsSubmitting(false);
                },
                () => {
                  setIsSubmitting(false);
                }
              );
            }
          }}
          containerStyles="mt-7 min-h-[62px]"
          isLoading={isSubmitting}
          isDisabled={
            selectedChip === CHIPS[0]
              ? !isMumukshuFormValid()
              : selectedChip === CHIPS[1]
                ? !isGuestFormValid()
                : false
          }
        />
      </KeyboardAwareScrollView>
    </View>
  );
};

export default FlatBooking;
