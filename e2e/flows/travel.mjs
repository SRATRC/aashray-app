// Raj Pravas: asking for a ride, staff giving the fare, paying, bus details and cancelling.
import { assert, flow } from '../lib/flow.mjs';
import { book, bookings, hideKeyboard, tapMiddle } from './_steps.mjs';

const RC = 'Research Centre';
const COMMENTS = /Please specify a location if/;
const mumukshuPhone = /Enter Mumukshu's Phone Number/;

const trips = ({ db }, cardno) =>
  db('SELECT bookingid, date, pickup_point, drop_point, status, type, total_people, luggage, comments, arrival_time, leaving_post_adhyayan, bookedBy FROM travel_db WHERE cardno = ? AND date >= ? ORDER BY date, createdAt', [cardno, '2027-01-12']);

/** What a staff member does in the staff panel. */
async function staffDecides(me, bookingid, status, more = {}) {
  const login = await me.api('POST', '/admin/auth/login', { username: 'travelAdmin', password: me.world.password });
  const answer = await me.api('POST', '/admin/travel/booking/status', { bookingid, status, adminComments: '', ...more }, { authorization: `Bearer ${login.body.token}` });
  assert.equal(answer.status, 200, JSON.stringify(answer.body));
}

/** Chooses one place. The list is long, so it is scrolled inside the sheet. */
async function place(me, field, name, swipes = 0) {
  await tapMiddle(me, field);
  await me.wait(600); // the list is still sliding up
  // The list is long. A swipe in its lower half scrolls it.
  for (let i = 0; i < swipes; i++) await me.swipe('50%,90%', '50%,58%', 600);
  await me.press(name);
}

async function luggage(me, field, ...items) {
  await tapMiddle(me, field);
  await me.wait(600);
  for (const item of items) await me.press(item);
  await me.wait(600); // the button moves up as the chosen chips appear; a tap on the move is lost
  await me.tap(/^Select \(/);
  await me.gone(/^Select \(/);
}

/** The time of the flight or train: quarter to the hour the clock shows now on Android, the hour itself on an iPhone. */
async function flightTime(me) {
  await tapMiddle(me, { text: 'Flight/Train Time', below: 'Flight/Train Time' });
  if (me.ios) return me.tap('Confirm');
  await me.steps(
    { tapOn: { id: 'android:id/toggle_mode' } },
    { tapOn: { id: 'android:id/input_hour' } }, { eraseText: 2 }, { inputText: '6' },
    { tapOn: { id: 'android:id/input_minute' } }, { eraseText: 2 }, { inputText: '45' }
  );
  await me.tap('OK');
}

/** press() can stop with the button under the round QR button, so it is lifted first. */
async function bookNow(me) {
  await me.reach('Book Now');
  await me.swipe('8%,75%', '8%,35%');
  await me.wait(1500); // a tap while the page still slides lands on the field above and opens its list
  await me.tap('Book Now');
}

/** From the filled form to "Request Received". */
async function send(me) {
  await bookNow(me);
  await me.tap('Continue');
  await me.see('Review Booking');
  await me.press(/^Confirm( Booking)?$/);
  await me.see('Request Received');
}

flow('Raj Pravas: asks for a ride from the airport, staff set the fare, and it is paid from Pending Payments', {}, async (me) => {
  const { asha } = me.world.people;
  await book(me, 'Raj Pravas');
  await me.pick(3);
  await place(me, 'Select Pickup Location', 'Airport Terminal 2');
  await me.see(RC);
  await flightTime(me);
  await luggage(me, 'Select any Luggage', '1 Suitcase', '1 Cabin Bag');
  await send(me);
  let [ride] = await trips(me, asha.cardno);
  assert.deepEqual([ride.date, ride.pickup_point, ride.drop_point, ride.status, ride.type], [me.day(3), 'Airport Terminal 2', RC, 'awaiting confirmation', 'Regular']);
  assert.equal(ride.luggage, '1 Suitcase, 1 Cabin Bag');
  if (!me.ios) assert.match(ride.arrival_time, /:45/);

  await me.tap('Return to Home');
  await bookings(me, 'Raj Pravas');
  await me.see(/awaiting confirmation/i);
  await staffDecides(me, ride.bookingid, 'proceed for payment', { charges: 700, adminComments: 'Meet at Gate 4' });
  await me.pull();
  await me.see(/proceed for payment/i);
  await me.tap(/15th January, 2027/);
  await me.reach(/Meet at Gate 4/);
  await me.see(/₹ 700/, 'Airport Terminal 2');
  await me.picture('approved');

  await me.tab('Home');
  await me.press('Pending Payments');
  await me.tap(/Travel Booking.*Booked for Asha Mehta/);
  await me.tap(/Proceed to Payment • ₹700/);
  await me.see('Rs 700');
  await me.tap('Pay now');
  await me.until('the ride to be confirmed', async () => (await trips(me, asha.cardno))[0].status === 'confirmed');
  const [paid] = await me.db('SELECT amount, status FROM transactions WHERE bookingid = ?', [ride.bookingid]);
  assert.deepEqual([Number(paid.amount), paid.status], [700, 'completed']);
});

flow('Raj Pravas: a full car for a Mumukshu, to the station after an Adhyayan, with no luggage', {}, async (me) => {
  const { asha, dev } = me.world.people;
  await book(me, 'Raj Pravas');
  await me.pick(5);
  await me.press('Mumukshus');
  await tapMiddle(me, mumukshuPhone);
  await me.type(mumukshuPhone, dev.phone);
  await hideKeyboard(me);
  await me.see(new RegExp(dev.name));
  await tapMiddle(me, 'Regular');
  await me.tap('Full Car');
  await tapMiddle(me, /please specify total people/);
  await me.type(/please specify total people/, '4');
  await hideKeyboard(me);
  await place(me, 'Select Pickup Location', RC);
  await place(me, 'Select Drop Location', 'Railway Station (CSMT)', 2);
  await flightTime(me);
  await luggage(me, 'Select any luggage', 'NONE');
  await tapMiddle(me, { text: 'No', below: /Leaving post adhyayan/ });
  await me.tap('Yes');
  await send(me);
  const ride = (await trips(me, dev.cardno)).find((x) => x.date === me.day(5));
  assert.deepEqual(
    [ride.date, ride.pickup_point, ride.drop_point, ride.type, ride.total_people, ride.luggage, ride.leaving_post_adhyayan, ride.bookedBy],
    [me.day(5), RC, 'Railway Station (CSMT)', 'Full Car', 4, 'NONE', 1, asha.cardno]
  );
  await me.tap('View Request Details');
  await me.swipe('90%,16%', '20%,16%');
  await me.tap('Raj Pravas');
  await me.see(/Booked For.*Dev Mehta/);
  await me.picture('booked for a Mumukshu');
});

flow('Raj Pravas: an unfinished form cannot be sent, Utsav days offer Utsav places, and Other needs a comment', {}, async (me) => {
  const { asha } = me.world.people;
  await book(me, 'Raj Pravas');
  await me.pick(34);
  // Book Now stays switched off until the form is complete.
  await bookNow(me);
  await me.gone('Add Ons');
  await tapMiddle(me, 'Select Pickup Location');
  await me.wait(600);
  await me.see('Borivali (Indraprasth Shopping Centre)', 'Dadar (Pritam Da Dhaba)');
  await me.picture('Utsav day places');
  for (let i = 0; i < 3; i++) await me.swipe('50%,90%', '50%,58%', 600);
  await me.press('Other (enter location in comments)');
  await luggage(me, 'Select any Luggage', '2 Cabin Bags');
  await bookNow(me);
  await me.gone('Add Ons');
  await tapMiddle(me, COMMENTS);
  await me.type(COMMENTS, 'Thane station');
  // Enter would only start a new line here. Maestro's way on the iPhone drags the page and can open the luggage list.
  if (me.ios) await me.tap('Comments');
  else await me.steps('hideKeyboard');
  await send(me);
  const [ride] = await trips(me, asha.cardno);
  assert.deepEqual([ride.date, ride.pickup_point, ride.drop_point, ride.comments, ride.luggage], [me.day(34), 'Other (enter location in comments)', RC, 'Thane station', '2 Cabin Bags']);
});

flow('Raj Pravas: a second ride the same way on the same day is refused', { as: 'dev', expected: /400|already/i }, async (me) => {
  const { dev } = me.world.people;
  await book(me, 'Raj Pravas');
  await me.pick(1);
  await place(me, 'Select Pickup Location', 'Amar Mahal');
  await luggage(me, 'Select any Luggage', '2 Suitcases');
  await bookNow(me);
  await me.see('Travel already booked for this direction on the selected date');
  await me.picture('already booked');
  await me.tap('Okay');
  assert.equal((await trips(me, dev.cardno)).length, 1);
});

flow('Raj Pravas: bus details, cancelling with the next in line moving up, and past rides', {
  as: 'hetal',
  before: async ({ db, world, day }) =>
    db("INSERT INTO travel_db (bookingid, cardno, date, pickup_point, drop_point, type, luggage, total_people, status, updatedBy, createdAt, updatedAt) VALUES ('e2e-ride-old', ?, ?, 'Airoli', ?, 'regular', 'NONE', 1, 'confirmed', 'USER', NOW(), NOW())",
      [world.people.hetal.cardno, day(-30), 'Research Centre'])
}, async (me) => {
  const { hetal, jinal } = me.world.people;
  await bookings(me, 'Raj Pravas');
  await me.see(/13th January, 2027/);
  await me.tap(/13th January, 2027/);
  await me.press('View Bus Details');
  await me.see(/Bus 1/, /Co-ordinator/, /5000000114/);
  await me.picture('bus details');
  await me.tap('Close');
  await me.press('Cancel Booking');
  await me.see('Are you sure you want to cancel this travel booking?');
  await me.tap('Yes, Cancel');
  await me.until('the ride to be cancelled', async () => (await trips(me, hetal.cardno))[0].status === 'cancelled');
  await me.see(/cancelled/i);
  assert.equal((await trips(me, jinal.cardno))[0].status, 'awaiting confirmation');

  await me.press('Past Bookings');
  await me.reach(/December, 2026/);
  await me.tap('Hide old bookings');
  await me.gone(/December, 2026/);
});

flow('Raj Pravas: nothing booked, and the list failing to load', { expected: /network|travel/i }, async (me) => {
  await me.tab('Bookings');
  await me.network('down', { match: 'travel' });
  await me.swipe('90%,16%', '20%,16%');
  await me.tap('Raj Pravas');
  await me.see(/Unable to load Travel Bookings/);
  await me.picture('rides did not load');
  await me.network('up');
  await me.tap('Try Again');
  await me.see('Empty itinerary? Your Research Centre calls.');
  await me.picture('no rides');
});
