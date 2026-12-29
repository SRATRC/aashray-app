// Raj Sharan: booking, paying for and cancelling a stay.
import { assert, flow } from '../lib/flow.mjs';
import { book, bookings, choose, pay, tapMiddle } from './_steps.mjs';

const stays = ({ db }, cardno) =>
  db('SELECT b.roomno, b.nights, b.status, b.roomtype, b.gender, b.hold_reason, b.hold_reason_meta, t.amount, t.discount, t.status paid FROM room_booking b LEFT JOIN transactions t ON t.bookingid = b.bookingid AND t.cardno = b.cardno WHERE b.cardno = ? AND b.checkin >= ? ORDER BY b.checkin', [cardno, '2027-01-12']);
const credits = async (me, cardno) => {
  const [{ credits }] = await me.db('SELECT credits FROM card_db WHERE cardno = ?', [cardno]);
  return typeof credits === 'string' ? JSON.parse(credits) : credits;
};

/** From the home page to the stay form with these days picked. */
async function pickStay(me, from, to) {
  await book(me, 'Raj Sharan');
  await me.pick(from);
  await me.pick(to);
}

flow('Pays for a stay', {}, async (me) => {
  const { asha } = me.world.people;
  await pickStay(me, 2, 4);
  await me.picture('stay form');
  await me.press('Book Now');
  await me.see('14th January - 16th January, 2027', 'Non AC ROOM', 'Any Floor', /available: 1/);
  await me.tap('Continue');
  await me.see('Room Charge', '₹1,400', 'Total Charge');
  await me.picture('review');
  await me.tap('Pay Now');
  await me.see('Rs 1400');
  await me.tap('Pay now');
  await me.see('Booking Confirmed');
  await me.picture('paid');
  const [stay] = await stays(me, asha.cardno);
  assert.equal(stay.status, 'pending checkin');
  assert.equal(stay.paid, 'completed');
  assert.ok(me.world.rooms.women.includes(stay.roomno), `room ${stay.roomno} is not a women's room`);
  await me.until('the confirmation message', async () => (await me.sent()).email.some((e) => e.subject === 'Bookings confirmed'));

  await me.tap('View Booking Details');
  await me.tap('Raj Sharan');
  await me.see('Paid', '14th January - 16th January, 2027');
  await me.tap('14th January - 16th January, 2027');
  await me.see('Non AC Room', '24h before check-in', 'Cancel Booking');
  await me.picture('in my bookings');
});

flow('A one day visit, and the days the calendar refuses', {
  before: ({ db, world }) => db("INSERT INTO blockdates (checkin, checkout, comments, allow_waitlist, updatedBy, createdAt, updatedAt) VALUES (?, ?, 'Repairs', 0, 'admin', NOW(), NOW())", [new Date(Date.parse(world.today) + 8 * 86400e3).toISOString().slice(0, 10), new Date(Date.parse(world.today) + 9 * 86400e3).toISOString().slice(0, 10)])
}, async (me) => {
  const { asha } = me.world.people;
  await book(me, 'Raj Sharan');
  await me.tap('One Day Visit');
  await me.pick(2);
  await me.press('Book Now');
  await me.see('Booking Successful');
  await me.tap('OK');
  await me.press('Book Now');
  await me.see(/already/i);
  await me.tap('OK').catch(() => {});
  const visits = await stays(me, asha.cardno);
  assert.equal(visits.length, 1, 'the same visit was saved twice');
  assert.deepEqual([visits[0].nights, visits[0].status], [0, 'pending checkin']);

  await me.pick(8);
  await me.see(/Closed · .*Pick another day/);
  await me.pick(34);
  await me.see(/Closed for Guru Purnima Utsav .*Pick another day/);
  await me.picture('closed for the Utsav');
  await me.pick(61);
  await me.see(/Waitlist only · /);

  await me.reach('Select Dates', { up: true });
  await me.tap('Select Dates');
  await me.pick(6);
  await me.pick(10);
  await me.see(/Closed · .*Pick new dates/);
  await me.picture('dates across a closed period');
  await me.pick(33);
  await me.pick(34);
  await me.see('Waitlist only for one night before an Utsav.');
  await me.press('Book Now');
  await me.see(/waiting: 1/);
  await me.tap('Continue');
  await me.tap('Confirm');
  await me.see('Request Received');
  const [, night] = await stays(me, asha.cardno);
  assert.deepEqual([night.status, night.hold_reason, night.amount], ['waiting', 'UTSAV_BOUNDARY', null]);
});

flow('A senior books an AC room on the ground floor', { as: 'leela' }, async (me) => {
  const { leela } = me.world.people;
  await bookings(me, 'Raj Sharan');
  await me.see(/state of nirvana/);
  await me.picture('no stays yet');
  await pickStay(me, 2, 4);
  await choose(me, 'Non AC', 'AC');
  await choose(me, 'Any Floor', 'Only Ground Floor');
  await me.press('Book Now');
  await me.see('AC ROOM', 'Ground Floor', /available: 1/);
  await me.tap('Continue');
  await me.see('₹2,200');
  await pay(me, 2200);
  const [stay] = await stays(me, leela.cardno);
  assert.ok(me.world.rooms.seniorWomenAc.includes(stay.roomno), `room ${stay.roomno}`);
  assert.deepEqual([stay.roomtype, stay.gender, stay.paid, Number(stay.amount)], ['ac', 'SCF', 'completed', 2200]);
  await me.tap('View Booking Details');
  await me.tap('Raj Sharan');
  await me.tap('14th January - 16th January, 2027');
  await me.see('AC Room', 'Yes');
});

flow('Part paid with credits, one kept for later, then both cancelled', {
  as: 'pooja',
  before: ({ db, world }) => db('UPDATE card_db SET credits = ? WHERE cardno = ?', [JSON.stringify({ room: 500 }), world.people.pooja.cardno])
}, async (me) => {
  const { pooja } = me.world.people;
  const first = '14th January - 16th January, 2027';
  const second = '18th January - 20th January, 2027';
  await pickStay(me, 2, 4);
  await me.press('Book Now');
  await me.tap('Continue');
  await me.see('Subtotal', 'Total Credits Applied', '−₹500', '₹900');
  await me.picture('review with credits');
  await pay(me, 900);
  assert.equal((await credits(me, pooja.cardno)).room || 0, 0);

  await me.tap('View Booking Details');
  await pickStay(me, 6, 8);
  await me.press('Book Now');
  await me.tap('Continue');
  await me.tap('Pay Later');
  await me.see('Pay Later Notice', /within 24 hours/);
  await me.tap('I Understand, Proceed');
  await me.see('Request Received');
  let saved = await stays(me, pooja.cardno);
  assert.deepEqual(saved.map((s) => [s.status, s.paid, Number(s.amount), Number(s.discount)]), [['pending checkin', 'completed', 900, 500], ['pending', 'pending', 1400, 0]]);

  await me.tap('View Request Details');
  await bookings(me, 'Raj Sharan');
  await me.tap(first);
  await me.press('Cancel Booking');
  await me.see('Are you sure you want to cancel this room booking?');
  await me.back();
  if (me.ios) await me.tap({ text: 'Yes, Cancel' });
  else await me.tap('Cancel Booking').then(() => me.tap('Yes, Cancel'));
  await me.until('the paid stay cancelled', async () => (await stays(me, pooja.cardno))[0].status === 'cancelled');
  await me.see(/credited/);
  assert.equal((await credits(me, pooja.cardno)).room, 1400);

  await me.tap(first);
  await me.tap(second);
  await me.press('Cancel Booking');
  await me.tap('Yes, Cancel');
  await me.until('the unpaid stay cancelled', async () => (await stays(me, pooja.cardno))[1].status === 'cancelled');
  saved = await stays(me, pooja.cardno);
  assert.deepEqual(saved.map((s) => s.paid), ['credited', 'cancelled']);
  assert.equal((await credits(me, pooja.cardno)).room, 1400);
  await me.picture('both cancelled');
});

flow('No room free: joins the waiting list and leaves it', {
  before: ({ db }) => db("UPDATE roomdb SET roomstatus = 'blocked' WHERE gender IN ('F', 'SCF')")
}, async (me) => {
  const { asha } = me.world.people;
  await pickStay(me, 2, 4);
  await me.press('Book Now');
  await me.see(/waiting: 1/);
  await me.tap('Continue');
  await me.see('Confirm');
  await me.gone('Pay Now', 'Total Charge');
  await me.tap('Confirm');
  await me.see('Request Received');
  const [stay] = await stays(me, asha.cardno);
  assert.deepEqual([stay.status, stay.hold_reason, stay.amount], ['waiting', 'ROOM_UNAVAILABLE', null]);
  await me.tap('View Request Details');
  await bookings(me, 'Raj Sharan');
  await me.tap('14th January - 16th January, 2027');
  await me.see(/waiting/, 'Cancel Booking');
  await me.picture('on the waiting list');
  await me.press('Cancel Booking');
  await me.tap('Yes, Cancel');
  await me.until('the request cancelled', async () => (await stays(me, asha.cardno))[0].status === 'cancelled');
});

flow('Over nine nights needs a reason, and the same days cannot be asked twice', { as: 'raj' }, async (me) => {
  const { raj } = me.world.people;
  await pickStay(me, 2, 4);
  await me.press('Book Now');
  await me.tap('Continue');
  await me.see(/This makes 10 nights in 30 days/, 'Reason for longer stay');
  await me.tap('Confirm');
  await me.wait(1500);
  assert.equal((await stays(me, raj.cardno)).length, 0, 'booked without a reason');
  await me.type('e.g. Seva, study, health', 'Seva');
  await me.done();
  await me.picture('longer stay');
  await me.tap('Confirm');
  await me.see('Request Received');
  const [stay] = await stays(me, raj.cardno);
  const meta = typeof stay.hold_reason_meta === 'string' ? JSON.parse(stay.hold_reason_meta) : stay.hold_reason_meta;
  assert.deepEqual([stay.status, stay.hold_reason, meta.userReason], ['waiting', 'ROLLING_WINDOW_LIMIT', 'Seva']);

  await me.tap('View Request Details');
  await pickStay(me, 2, 4);
  await me.press('Book Now');
  await me.see('Room already booked', 'Okay');
  await me.picture('days already booked');
  await me.tap('Okay');
  await me.see('Raj Sharan Booking', 'Book for');
  assert.equal((await stays(me, raj.cardno)).length, 1);
});

flow('After one request, days that overlap it say so and the app still answers', {
  as: 'raj',
  only: 'ios',
  known: 'After booking a stay, picking days that overlap it opens Booking Details with no message, and nothing on the screen answers any more (Back, Continue). The app has to be closed.'
}, async (me) => {
  await pickStay(me, 2, 4);
  await me.press('Book Now');
  await me.tap('Continue');
  await me.type('e.g. Seva, study, health', 'Seva');
  await me.done();
  await me.tap('Confirm');
  await me.see('Request Received');
  await me.tap('View Request Details');
  await pickStay(me, 3, 5);
  await me.press('Book Now');
  await me.see('Room already booked', 'Okay');
});

/** Turns three of the world's stays into Asha's: one today, one in five days, one waiting. */
async function giveStays({ db, world, network }) {
  const b = world.bookings;
  const ids = [b.hetalStay, b.bhavinStay, b.jinalStay];
  await db('UPDATE room_booking SET cardno = ? WHERE bookingid IN (?)', [world.people.asha.cardno, ids]);
  await db('UPDATE transactions SET cardno = ? WHERE bookingid IN (?)', [world.people.asha.cardno, ids]);
  await db("UPDATE room_booking SET status = 'pending checkin' WHERE bookingid = ?", [b.bhavinStay]);
  await db("UPDATE transactions SET status = 'completed' WHERE bookingid = ?", [b.bhavinStay]);
  await network('down', { match: 'stay/bookings' });
}

flow('My stays: no connection, room numbers, waiting message and past stays', { before: giveStays }, async (me) => {
  await bookings(me, 'Raj Sharan');
  await me.see('Oops! Something went wrong', /Unable to load Room Bookings/);
  await me.picture('could not load');
  await me.network('up');
  await me.tap('Try Again');

  await me.tap('12th January - 15th January, 2027');
  await me.see('19A');
  await me.tap('12th January - 15th January, 2027');
  await me.tap('17th January - 19th January, 2027');
  await me.see('24h before check-in', 'Cancel Booking');
  await me.gone('22A');
  await me.tap('17th January - 19th January, 2027');
  await me.tap('18th January - 20th January, 2027');
  await me.see(/will confirm|waiting|available/i, '24h before check-in');
  await me.picture('waiting with its reason');
  await me.tap('18th January - 20th January, 2027');

  await me.press(/past bookings/); // the iPhone reads the whole row as "Past Bookings"
  await me.see('Past Bookings');
  await me.reach('23rd December - 25th December, 2026');
  await me.picture('past stays');
  await me.press('Hide old bookings');
  await me.gone('23rd December - 25th December, 2026');
  await me.pull();
  await me.see('12th January - 15th January, 2027');
});

flow('One stay with food, travel and an Adhyayan in the same payment', {}, async (me) => {
  const { asha } = me.world.people;
  const list = async (field, option) => {
    await tapMiddle(me, field);
    await me.tap(option);
  };
  await pickStay(me, 12, 14);
  await me.press('Book Now');
  await me.tapIcon('Raj Adhyayan Booking');
  await me.press('Register');
  await me.tap('Unregister');
  await me.tap('Register');
  await me.see('Unregister');

  // The icon that opens an add-on also removes it, so each one is left open.
  await me.reach('Raj Prasad Booking', { up: true });
  await me.tapIcon('Raj Prasad Booking');
  await list(/Breakfast, Lunch, Dinner, /, /Dinner, /);
  await me.tap(/Select \(2\)/);
  await list(/Regular, /, /Non Spicy/);
  await list(/Tea, /, /Coffee/);

  await me.reach('Raj Pravas Booking');
  await me.tapIcon('Raj Pravas Booking');
  await list(/Select Pickup Location/, /Dadar \(Swaminarayan Temple\)/);
  await list(/Select any Luggage/, '1 Suitcase');
  await me.tap(/Select \(1\)/);
  await me.tap('Continue');

  await me.see('Review Booking', 'awaiting confirmation');
  await me.reach('Atma Siddhi Adhyayan');
  await me.reach('breakfast, lunch');
  await me.reach('₹1,900');
  await me.see('Room Charge', '₹1,400', 'Adhyayan Charge', '₹500', 'Total Charge');
  await me.picture('everything together');
  await pay(me, 1900);

  const rows = await me.db('SELECT category, amount, status FROM transactions WHERE cardno = ? AND bookingid <> ? ORDER BY category', [asha.cardno, me.world.bookings.ashaPastStay]);
  assert.deepEqual(rows.map((r) => [r.category, Number(r.amount), r.status]), [['adhyayan', 500, 'completed'], ['room', 1400, 'completed']]);
  const meals = await me.db('SELECT breakfast, lunch, dinner, spicy, hightea FROM food_db WHERE cardno = ?', [asha.cardno]);
  assert.equal(meals.length, 3);
  assert.deepEqual([meals[0].breakfast, meals[0].dinner, meals[0].spicy, meals[0].hightea], [1, 0, 0, 'COFFEE']);
  const [trip] = await me.db('SELECT status, pickup_point, drop_point, luggage FROM travel_db WHERE cardno = ?', [asha.cardno]);
  assert.deepEqual([trip.pickup_point, trip.drop_point, trip.luggage], ['Dadar (Swaminarayan Temple)', 'Research Centre', '1 Suitcase']);
  const [seat] = await me.db('SELECT status FROM shibir_booking_db WHERE cardno = ?', [asha.cardno]);
  assert.equal(seat.status, 'confirmed');
});
