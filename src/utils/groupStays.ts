// People in a group stay: their names, who cannot be booked, and the booking without them.
import { status } from '@/src/constants';
import { useBookingStore } from '@/src/stores';

// A guest flat keeps its people as plain card numbers.
const cardOf = (item: any) =>
  typeof item === 'string' ? item : (item?.cardno ?? item?.mumukshu ?? item?.guest);

export const staysOf = (data: any): any[] => [
  ...(data?.validationData?.roomDetails ?? []),
  ...(data?.validationData?.flatDetails ?? []),
];

export const nameOf = (data: any, cardno: string): string => {
  const find = (value: any): string | undefined => {
    if (!value || typeof value !== 'object') return undefined;
    if (value.cardno === cardno && (value.issuedto || value.name)) {
      return value.issuedto || value.name;
    }
    for (const child of Object.values(value)) {
      const name = find(child);
      if (name) return name;
    }
    return undefined;
  };
  return find([data, useBookingStore.getState().guestInfo]) ?? `Card ${cardno}`;
};

export const refusedCards = (data: any): string[] =>
  staysOf(data)
    .filter((stay) => stay.status === status.STATUS_NOT_AVAILABLE)
    .map(cardOf);

const withoutPeople = (value: any, cards: string[]): any => {
  if (Array.isArray(value)) {
    return value
      .filter((item) => !cards.includes(cardOf(item)))
      .map((item) => withoutPeople(item, cards))
      .filter((item) => item?.mumukshus?.length !== 0 && item?.guests?.length !== 0);
  }
  if (value?.constructor !== Object) return value;
  const result = Object.fromEntries(
    Object.entries(value).map(([key, child]) => [key, withoutPeople(child, cards)])
  );
  // The picker of an added stay keeps its own list of who is ticked.
  for (const [people, ticks] of [
    ['mumukshus', 'mumukshuIndices'],
    ['guests', 'guestIndices'],
  ]) {
    if (!value[people] || !value[ticks]) continue;
    const inOrder = [...value[ticks]].sort((a, b) => a - b);
    result[ticks] = inOrder.filter((_, i) => !cards.includes(cardOf(value[people][i])));
  }
  return result;
};

const everyoneRefused = (data: any) =>
  staysOf(data).length > 0 && refusedCards(data).length === staysOf(data).length;

const isStayPrimary = (data: any) => data?.primary === 'room' || data?.primary === 'flat';

// Nobody is left to book, so the dates have to change.
export const nobodyLeft = (data: any) => isStayPrimary(data) && everyoneRefused(data);

// Back from "Change dates": true once, so the form keeps the people already typed in.
export const keepPeople = () => {
  const { guestData, mumukshuData, setGuestData, setMumukshuData } = useBookingStore.getState();
  if (!nobodyLeft(guestData) && !nobodyLeft(mumukshuData)) return false;
  setGuestData(({ validationData, ...rest }: any) => rest);
  setMumukshuData(({ validationData, ...rest }: any) => rest);
  return true;
};

// A stay added to another booking loses only the stay: the person keeps the rest.
export const removeRefused = (data: any) => {
  const cards = refusedCards(data);
  if (isStayPrimary(data)) return withoutPeople(data, cards);
  const { room, validationData, ...rest } = data;
  if (everyoneRefused(data)) return rest;
  return {
    ...rest,
    room: withoutPeople(room, cards),
    validationData: withoutPeople(validationData, cards),
  };
};

export const continueLabel = (data: any) => {
  if (nobodyLeft(data)) return 'Change dates';
  if (!isStayPrimary(data) && everyoneRefused(data)) return 'Continue without a room';
  const cards = refusedCards(data);
  const who = cards.length === 1 ? nameOf(data, cards[0]).split(' ')[0] : `${cards.length} people`;
  return isStayPrimary(data) ? `Continue without ${who}` : `Continue without a room for ${who}`;
};
