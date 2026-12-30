// A flat owner books their own flat for Mumukshus and guests.
import { assert, flow } from '../lib/flow.mjs';
import { book, hideKeyboard, pay, tapMiddle } from './_steps.mjs';

const flats = (me, ...people) =>
  me.db('SELECT b.cardno, b.bookedBy, b.flatno, b.nights, b.status, b.hold_reason, t.amount, t.status paid FROM flat_booking b LEFT JOIN transactions t ON t.bookingid = b.bookingid WHERE b.cardno IN (?) AND b.checkin >= ? ORDER BY b.cardno DESC', [people, me.day(0)]);
/** Types into the next empty phone field, then puts the number pad away by tapping the heading above it. */
async function enterPhone(me, placeholder, phone, heading) {
  await tapMiddle(me, { text: placeholder, below: heading }); // Android also finds the hint behind a filled field
  await me.wait(1500); // the form moves when the keyboard opens
  await me.steps({ inputText: phone });
  await (me.ios ? me.tap(heading) : hideKeyboard(me));
}
const mumukshu = (me, n, phone) => enterPhone(me, "Enter Mumukshu's Phone Number", phone, `Details for Mumukshu - ${n}`);
const guest = (me, n, phone) => enterPhone(me, 'Enter Guest Phone Number', phone, `Details for Guest - ${n}`);

flow('A flat owner books it for a Mumukshu and himself, leaving out one who has a flat already', { as: 'nitin' }, async (me) => {
  const { nitin, dev, hetal } = me.world.people;
  await book(me, 'Flat');
  await me.see('Mumukshus', 'Guest');
  await me.gone('Self');
  await me.pick(15);
  await me.pick(17);
  await mumukshu(me, 1, hetal.phone);
  await me.see(/Hetal Desai/);
  await me.press("Add More Mumukshu's");
  await mumukshu(me, 2, dev.phone);
  await me.see(/Dev Mehta/);
  await me.press("Add More Mumukshu's");
  await mumukshu(me, 3, nitin.phone);
  await me.see(/Nitin Parekh/);
  await me.picture('three people for the flat');
  await me.press('Book Now');
  await me.see('Flat already booked', 'Continue without Hetal');
  await me.picture('one has a flat already');
  await me.tap('Continue without Hetal');
  await me.tap('Continue');
  // The owner stays free; the other person pays the room rate.
  await me.see('Review Booking');
  await me.reach('₹1,400');
  await me.picture('flat charges');
  await pay(me, 1400);
  const made = await flats(me, dev.cardno, nitin.cardno);
  assert.deepEqual(made.map((r) => [r.cardno, r.bookedBy, r.flatno, r.nights, r.status, Number(r.amount || 0)]), [
    [nitin.cardno, null, 101, 2, 'pending checkin', 0],
    [dev.cardno, nitin.cardno, 101, 2, 'pending checkin', 1400]
  ]);
});

flow('A co-owner asks for more than nine nights for two guests, who go on the waiting list', { as: 'payal' }, async (me) => {
  const { payal, tara } = me.world.people;
  const nina = '5888888888';
  await book(me, 'Flat');
  await me.tap('Guest');
  await me.pick(1);
  await me.pick(11);
  await guest(me, 1, tara.phone);
  await me.see(/Tara Guest/);
  await me.press('Add More Guests');
  await guest(me, 2, nina);
  await me.see(/Guest not found/);
  await tapMiddle(me, { text: 'Guest Name', below: 'Guest Name' });
  await me.steps({ inputText: 'Nina Visitor' });
  await me.done();
  await tapMiddle(me, /Select Gender/);
  await me.tap('Female');
  await tapMiddle(me, /Select Guest Type/);
  await me.tap('Family');
  await me.press('Book Now');
  await me.see('Guest Booking Details', 'Tara Guest', 'Nina Visitor', /Waitlist/);
  await me.picture('guests over the limit');
  await me.tap('Continue');
  await me.see('Review Booking');
  await me.gone('Charges', 'Pay Now');
  await me.see('This makes 10 nights in 30 days. Staff approve anything over 9.');
  await me.picture('nothing to pay, reason asked');
  await tapMiddle(me, 'e.g. Seva, study, health');
  await me.steps({ inputText: 'Family visit' });
  await me.done();
  await me.tap('Confirm Booking');
  await me.see('Request Received');
  const made = await me.db('SELECT b.flatno, b.nights, b.status, b.hold_reason, t.amount FROM flat_booking b LEFT JOIN transactions t ON t.bookingid = b.bookingid WHERE b.bookedBy = ? AND b.checkin = ?', [payal.cardno, me.day(1)]);
  const waiting = [102, 10, 'waiting', 'ROLLING_WINDOW_LIMIT', null];
  assert.deepEqual(made.map((r) => [r.flatno, r.nights, r.status, r.hold_reason, r.amount]), [waiting, waiting]);
});
