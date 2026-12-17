// My flat (S7). A flat stay is the Raj Sharan page with My flat picked in Room: the owner stays
// free, everyone else pays the Non AC rate a night, and there are no room fields. It then goes
// to the same Review and pay. Backend: flatBooking (only an owner books; owners are charged 0,
// others roomCharge(NAC) x nights; stay credit first). Docs 04 agree.
// This file must not import BookHub: BookHub imports FlatNote from here.
import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { PRICE, rupees, useDraft } from '../booking';
import { Txt } from '../kit';
import { applyLabParams, useLab } from '../mock';
import { nav } from '../nav';

/**
 * Each redirect carries a new `at`, so the Book tab picks the category again even when a tab
 * was tapped since the last one (same `cat`, same params, no change to see otherwise).
 */
let at = 0;
const bookAt = (cat: 'stay' | 'food' | 'travel') => ({
  pathname: '/design-lab/v4/book' as const,
  params: { cat, at: String(++at) },
});

/** Under My flat in Room: who pays. Built from the price table, never typed in. */
export const FLAT_NOTE = `You stay free. Anyone else is ${rupees(PRICE.nightFlat)} a night.`;

export function FlatNote() {
  return (
    <Txt testID="Room note" v="caption" style={{ paddingHorizontal: 20, paddingTop: 6 }}>
      {FLAT_NOTE}
    </Txt>
  );
}

/**
 * /design-lab/v4/book/flat (a link, or the old Flat tile). An owner lands on the Book tab's
 * Raj Sharan with My flat already picked; anyone else lands on the Book tab as it is, with no
 * My flat (PLAN S7). The lab switches are read here first: this page's effect runs before the
 * flow page's.
 */
export function FlatRoute() {
  const params = useLocalSearchParams();
  const key = JSON.stringify(params);
  useEffect(() => {
    applyLabParams(params);
    if (useLab.getState().isFlatOwner) {
      const d = useDraft.getState();
      const was = d.type;
      d.begin('stay');
      // A new stay when coming from another category: its dates are not this stay's nights.
      if (was !== 'stay') d.set({ start: undefined, end: undefined });
      d.set({
        flat: true,
        mode: 'dates',
        party: useDraft.getState().party ?? { self: true },
      });
    }
    // Back to the tab under this page (or onto it, from a cold link), never a second one.
    nav.landTo(bookAt('stay'));
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <View testID="Flat route" style={{ flex: 1 }} />;
}

/** /design-lab/v4/book/food: the Food category of the Book tab (S7). */
export function FoodRoute() {
  const params = useLocalSearchParams();
  const key = JSON.stringify(params);
  useEffect(() => {
    applyLabParams(params);
    nav.landTo(bookAt('food'));
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <View testID="Food route" style={{ flex: 1 }} />;
}

/** /design-lab/v4/book/travel: the Travel category of the Book tab (S8). */
export function TravelRoute() {
  const params = useLocalSearchParams();
  const key = JSON.stringify(params);
  useEffect(() => {
    applyLabParams(params);
    nav.landTo(bookAt('travel'));
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <View testID="Travel route" style={{ flex: 1 }} />;
}
