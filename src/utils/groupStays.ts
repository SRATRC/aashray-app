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

export const everyoneRefused = (data: any) =>
  staysOf(data).length > 0 && refusedCards(data).length === staysOf(data).length;

export const isStayPrimary = (data: any) => data?.primary === 'room' || data?.primary === 'flat';

// Nobody is left to book, so the dates have to change.
export const nobodyLeft = (data: any) => isStayPrimary(data) && everyoneRefused(data);

// Keep only the people still listed when the member asks to change dates.
export const keepPeople = () => {
  const { guestData, mumukshuData, setGuestData, setMumukshuData } = useBookingStore.getState();
  const data = [guestData, mumukshuData].find(nobodyLeft);
  if (!data) return;
  setGuestData(({ validationData, ...rest }: any) => rest);
  setMumukshuData(({ validationData, ...rest }: any) => rest);
  const cards = refusedCards(data);
  return (people: any[]) => {
    const remaining = people.filter((person) => cards.includes(person.cardno));
    return remaining.length ? remaining : people;
  };
};

// A stay added to another booking loses only the stay: the person keeps the rest.
export const removePeople = (data: any, cards: string[]) => {
  if (isStayPrimary(data)) {
    const next = withoutPeople(data, cards);
    for (const key of ['food', 'travel', 'adhyayan']) {
      const addon = next[key];
      if (!addon) continue;
      const groups = addon.mumukshuGroup ?? addon.guestGroup ?? addon.mumukshus ?? addon.guests;
      if (!groups?.length) delete next[key];
    }
    return next;
  }
  const { room, validationData, ...rest } = data;
  const roomDetails = withoutPeople(validationData.roomDetails, cards);
  return {
    ...rest,
    ...(roomDetails.length ? { room: withoutPeople(room, cards) } : {}),
    validationData: { ...validationData, roomDetails },
  };
};

// The add-on pickers keep both people and positions in the primary stay list.
// Removing a person can shift every later position.
export function alignAddon(form: any, people: any[]) {
  const guest = !!(form.guestGroup || form.guests);
  const groups = guest ? 'guestGroup' : 'mumukshuGroup';
  const members = guest ? 'guests' : 'mumukshus';
  const ticks = guest ? 'guestIndices' : 'mumukshuIndices';
  const align = (group: any) => {
    const selected = group[members].filter((person: any) =>
      people.some((p) => cardOf(p) === cardOf(person))
    );
    const indices = selected.map((person: any) => {
      const index = people.findIndex((p) => cardOf(p) === cardOf(person));
      return guest ? index : String(index);
    });
    return { ...group, [members]: selected, [ticks]: indices };
  };
  return form[groups] ? { ...form, [groups]: form[groups].map(align) } : align(form);
}

export const stayLabel = ({ status: state, reason, holdReason }: any) => {
  if (state === status.STATUS_AVAILABLE) return 'Available';
  if (state === status.STATUS_WAITING) {
    if (holdReason === 'ROOM_UNAVAILABLE') return 'Waitlist · No room free';
    if (holdReason === 'UTSAV_BOUNDARY') return 'Waitlist · Next to an Utsav';
    return 'Waitlist';
  }
  if (/^(Already has a room|Room already booked)/.test(reason)) return 'Room already booked';
  if (/^(Already has a flat|Flat already booked)/.test(reason)) return 'Flat already booked';
  if (/^(Closed on these dates|Dates are blocked)/.test(reason)) return 'Closed on these dates';
  return reason?.replace(/^(At .+) on these dates$/, '$1') || 'Cannot book this stay';
};

export const continueLabel = (data: any) => {
  if (nobodyLeft(data)) return 'Change dates';
  if (!isStayPrimary(data) && everyoneRefused(data)) return 'Continue without a room';
  const cards = refusedCards(data);
  const who = cards.length === 1 ? nameOf(data, cards[0]).split(' ')[0] : `${cards.length} people`;
  return isStayPrimary(data) ? `Continue without ${who}` : `Continue without a room for ${who}`;
};
