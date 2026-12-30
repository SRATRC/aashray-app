// What a booking for other people can add on the way: rows for rooms, meals and travel, and paying later or not at all.
import { assert, flow } from '../lib/flow.mjs';
import { FLOOR, adhyayanFor, dateBox, number, one, remove, who, without } from './_addons.mjs';
import { book, hideKeyboard, tapMiddle } from './_steps.mjs';

const rooms = (me, ...people) =>
  me.db('SELECT b.cardno, b.roomtype, b.nights, b.status, b.gender, DATE_FORMAT(b.checkin, \'%Y-%m-%d\') checkin FROM room_booking b WHERE b.cardno IN (?) AND b.checkin >= ? ORDER BY b.cardno, b.checkin', [people, me.day(0)]);

flow('Two Mumukshus for an Adhyayan get their own room, meals and travel rows, then pay later', {}, async (me) => {
  const { asha, dev, kishor } = me.world.people;
  const { adhyayan } = me.world.events;
  const both = [dev.cardno, kishor.cardno];
  await adhyayanFor(me, 'Mumukshus');
  await number(me, /Enter Mumukshu's Phone Number/, dev.phone);
  await me.see(/Dev Mehta/);
  await me.press("Add More Mumukshu's");
  await me.reach('Details for Mumukshu - 2');
  await number(me, { text: /Enter Mumukshu's Phone Number/, below: 'Details for Mumukshu - 2' }, kishor.phone);
  await me.see(/Kishor Shah/);
  await me.press('Confirm');
  await me.see('Booking Details', 'Add Ons');

  await me.reach('Raj Sharan Booking');
  await me.tapIcon('Raj Sharan Booking');
  await dateBox(me, '24th January 2027', 'leave');
  await dateBox(me, '26th January 2027', 'leave');
  await who(me, 'Mumukshu group - 1', /Dev Mehta/);
  await one(me, 'Mumukshu group - 1', /^Non AC/, 'AC');
  await tapMiddle(me, 'Add More Mumukshus');
  await who(me, 'Mumukshu group - 2', /Kishor Shah/);
  await one(me, 'Mumukshu group - 2', 'Select Room Type', 'Non AC');
  await one(me, 'Mumukshu group - 2', FLOOR, 'Only Ground Floor');
  await me.picture('two room rows');

  await me.reach('Raj Prasad Booking');
  await me.tapIcon('Raj Prasad Booking');
  await dateBox(me, { text: '24th January 2027', below: 'Raj Prasad Booking' }, 'leave');
  await who(me, 'Mumukshu group - 1', /Dev Mehta/);
  await without(me, 'Mumukshu group - 1', 'Lunch', 'Dinner');
  await tapMiddle(me, { text: 'Add More Mumukshus', below: 'Hightea' }); // the one of the meals, not of the rooms
  await who(me, 'Mumukshu group - 2', /Kishor Shah/);
  await without(me, 'Mumukshu group - 2', 'Breakfast');
  await me.press('Continue');

  await me.see('Review Booking');
  await me.reach('₹4,600');
  await me.picture('charges with two rooms');
  await me.tap('Pay Later');
  await me.tap('I Understand, Proceed');
  await me.see('Request Received');

  const made = await rooms(me, ...both);
  assert.deepEqual(made.map((r) => [r.cardno, r.roomtype, r.nights, r.status]), [[dev.cardno, 'ac', 2, 'pending'], [kishor.cardno, 'nac', 2, 'pending']]);
  const meals = await me.db('SELECT cardno, breakfast, lunch, dinner FROM food_db WHERE cardno IN (?) AND date = ? ORDER BY cardno', [both, me.day(adhyayan.from)]);
  assert.deepEqual(meals.map((m) => [m.cardno, !!m.breakfast, !!m.lunch, !!m.dinner]), [[dev.cardno, true, false, false], [kishor.cardno, false, true, true]]);
  const seats = await me.db('SELECT status, bookedBy FROM shibir_booking_db WHERE cardno IN (?) AND shibir_id = ?', [both, adhyayan.id]);
  assert.deepEqual(seats.map((s) => [s.status, s.bookedBy]), [['pending', asha.cardno], ['pending', asha.cardno]]);
});

flow('Travel rows for two Mumukshus can be added, changed and taken away again', {}, async (me) => {
  const { dev, kishor } = me.world.people;
  const both = [dev.cardno, kishor.cardno];
  await adhyayanFor(me, 'Mumukshus');
  await number(me, /Enter Mumukshu's Phone Number/, dev.phone);
  await me.see(/Dev Mehta/);
  await me.press("Add More Mumukshu's");
  await me.reach('Details for Mumukshu - 2');
  await number(me, { text: /Enter Mumukshu's Phone Number/, below: 'Details for Mumukshu - 2' }, kishor.phone);
  await me.see(/Kishor Shah/);
  await me.press('Confirm');
  await me.see('Add Ons');

  // A row of each kind added and removed again.
  await me.reach('Raj Sharan Booking');
  await me.tapIcon('Raj Sharan Booking');
  await tapMiddle(me, 'Add More Mumukshus');
  await me.reach('Mumukshu group - 2');
  await remove(me, 'Mumukshu group - 2');
  await me.reach('Raj Sharan Booking', { up: true });
  await me.tapIcon('Raj Sharan Booking');
  await me.gone('Checkin Date');

  await me.reach('Raj Pravas Booking');
  await me.tapIcon('Raj Pravas Booking');
  await dateBox(me, '24th January 2027', 'keep');
  await who(me, 'Mumukshu group - 1', /Dev Mehta/);
  await one(me, 'Mumukshu group - 1', 'Select Pickup Location', /Dadar \(Swaminarayan Temple\)/);
  await tapMiddle(me, { text: 'Select any Luggage', below: 'Mumukshu group - 1' });
  await me.wait(600);
  await me.press('1 Cabin Bag');
  await me.wait(600);
  await me.tap(/^Select \(1\)/);
  await me.wait(800);
  await tapMiddle(me, 'Add More Mumukshus');
  await who(me, 'Mumukshu group - 2', /Kishor Shah/);
  await one(me, 'Mumukshu group - 2', 'Select Pickup Location', /Amar Mahal/);
  await tapMiddle(me, { text: 'Select any Luggage', below: 'Mumukshu group - 2' });
  await me.wait(600);
  await me.press('1 Suitcase');
  await me.wait(600);
  await me.tap(/^Select \(1\)/);
  await me.wait(800);
  await me.picture('two travel rows');
  await me.press('Continue');
  await me.see('Review Booking');
  await me.tap('Pay Later');
  await me.tap('I Understand, Proceed');
  await me.see('Request Received');

  const trips = await me.db('SELECT cardno, pickup_point, drop_point, luggage FROM travel_db WHERE cardno IN (?) AND date = ? ORDER BY cardno', [both, me.day(me.world.events.adhyayan.from)]);
  assert.deepEqual(trips.map((t) => [t.cardno, t.pickup_point, t.drop_point, t.luggage]), [
    [dev.cardno, 'Dadar (Swaminarayan Temple)', 'Research Centre', '1 Cabin Bag'],
    [kishor.cardno, 'Amar Mahal', 'Research Centre', '1 Suitcase']
  ]);
  assert.equal((await rooms(me, ...both)).length, 0, 'a room that was taken off was still booked');
});

flow('Guests for an Adhyayan get room and meal rows, and the payment fails', {}, async (me) => {
  const { asha, tara } = me.world.people;
  const { adhyayan } = me.world.events;
  const kavi = '5000009999';
  await adhyayanFor(me, 'Guest');
  await number(me, /Enter Guest Phone Number/, tara.phone);
  await me.see(/Tara Guest/);
  await me.press('Add More Guests');
  await me.reach('Details for Guest - 2');
  await number(me, { text: /Enter Guest Phone Number/, below: 'Details for Guest - 2' }, kavi);
  await me.see(/Guest not found/);
  await me.reach({ text: 'Guest Name', below: 'Guest Name' });
  await me.type({ text: 'Guest Name', below: 'Guest Name' }, 'Kavi Test');
  await hideKeyboard(me);
  await me.press('Select Gender');
  await me.tap('Female');
  await me.press('Select Guest Type');
  await me.tap('Friend');
  // The box scrolls inside itself, and the iPhone reports Confirm as seen while it is still cut off below.
  if (me.ios) await me.swipe('50%,75%', '50%,30%');
  if (me.ios) await me.wait(1500);
  await (me.ios ? me.tap('Confirm') : me.press('Confirm'));
  await me.see('Guest Booking Details', 'Add Ons');

  await me.reach('Raj Sharan Booking');
  await me.tapIcon('Raj Sharan Booking');
  await dateBox(me, '24th January 2027', 'leave');
  await who(me, 'Guests group - 1', /Tara Guest/);
  await one(me, 'Guests group - 1', /^Non AC/, 'AC');
  await tapMiddle(me, 'Add More Guests');
  await me.reach('Guests group - 2');
  await remove(me, 'Guests group - 2');
  await tapMiddle(me, 'Add More Guests');
  await who(me, 'Guests group - 2', /Kavi Test/);
  // A new guest row already stands on Non AC and Any Floor.

  await me.reach('Raj Prasad Booking');
  await me.tapIcon('Raj Prasad Booking');
  await who(me, 'Guests group - 1', /Tara Guest/);
  await without(me, 'Guests group - 1', 'Breakfast', 'Dinner');
  await tapMiddle(me, { text: 'Add More Guests', below: 'Hightea' });
  await me.reach('Guests group - 2');
  await remove(me, 'Guests group - 2');
  await me.press('Continue');

  await me.see('Review Booking');
  await me.reach(/₹[\d,]+/);
  await me.picture('guest charges before paying');
  await me.tap('Pay Now');
  await me.see(/Rs \d+/);
  await me.tap('Fail payment');
  await me.see('Payment Failed');

  const made = await me.db('SELECT b.status, c.issuedto, b.roomtype FROM room_booking b JOIN card_db c ON c.cardno = b.cardno WHERE b.bookedBy = ? AND b.checkin = ? ORDER BY c.issuedto', [asha.cardno, me.day(adhyayan.from)]);
  assert.deepEqual(made.map((r) => [r.issuedto, r.roomtype, r.status]), [['Kavi Test', 'nac', 'pending'], ['Tara Guest', 'ac', 'pending']]);
  const owed = await me.db('SELECT DISTINCT t.status FROM transactions t JOIN shibir_booking_db b ON b.bookingid = t.bookingid WHERE b.shibir_id = ? AND b.bookedBy = ?', [adhyayan.id, asha.cardno]);
  assert.ok(owed.length && owed.every((t) => t.status !== 'completed'), JSON.stringify(owed));
});

/** A two-night stay for one other person, up to the page that asks for the money. */
async function stayFor(me, kind, phone, name) {
  await book(me, 'Raj Sharan');
  await me.pick(2);
  await me.pick(4);
  await me.press(kind === 'Guest' ? 'Guest' : 'Mumukshus');
  await tapMiddle(me, kind === 'Guest' ? 'Enter Guest Phone Number' : "Enter Mumukshu's Phone Number");
  await me.steps({ inputText: phone });
  await (me.ios ? me.tap(`Details for ${kind} - 1`) : hideKeyboard(me));
  await me.see(new RegExp(name));
  await me.press('Book Now');
  await me.press('Continue');
  await me.see('Review Booking', '₹1,400');
}

flow('A Mumukshu\'s stay: the payment fails, and the booking waits to be paid', {}, async (me) => {
  const { dev } = me.world.people;
  await stayFor(me, 'Mumukshu', dev.phone, 'Dev Mehta');
  await me.tap('Pay Now');
  await me.see('Rs 1400');
  await me.tap('Fail payment');
  await me.see('Payment Failed');
  assert.deepEqual((await rooms(me, dev.cardno)).map((r) => r.status), ['pending']);
  await me.tap('Try Again');
  await me.see('Payment Summary', /Booked for Dev Mehta/);
});

flow('A guest\'s stay kept for later shows in Pending Payments', {}, async (me) => {
  const { tara } = me.world.people;
  await stayFor(me, 'Guest', tara.phone, 'Tara Guest');
  await me.tap('Pay Later');
  await me.tap('I Understand, Proceed');
  await me.see('Request Received');
  assert.deepEqual((await rooms(me, tara.cardno)).map((r) => r.status), ['pending']);
  await me.tap('Return to Home');
  await me.tap('Pending Payments');
  await me.see(/Booked for Tara Guest/);
});
