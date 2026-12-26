/** Adds the card numbers POST /guest returned, by phone: names repeat and the reply comes back in a different order. */
export const withGuestCards = <T extends { mobno?: any; cardno?: string; issuedto?: string }>(
  guests: T[],
  saved: any[]
): T[] =>
  guests.map((guest) => {
    const match = saved.find((s) => String(s.mobno) === String(guest.mobno));
    return match
      ? { ...guest, cardno: match.cardno, issuedto: guest.issuedto || match.issuedto }
      : guest;
  });
