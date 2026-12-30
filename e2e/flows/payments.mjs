// Paying: a failed or closed payment, several at once, the 24-hour limit, members abroad and double taps.
import { assert, flow } from '../lib/flow.mjs';
import { book, pay } from './_steps.mjs';

const money = (me, cardno) =>
  me.db('SELECT category, amount, status FROM transactions WHERE cardno = ? AND createdAt > ? ORDER BY category, amount', [cardno, '2027-01-11']);

/** A two-night Non AC room for yourself, up to the page that asks for the money. */
async function twoNights(me, from) {
  await book(me, 'Raj Sharan');
  await me.pick(from);
  await me.pick(from + 2);
  await me.press('Book Now');
  await me.tap('Continue');
  await me.see('Review Booking', '₹1,400');
}

async function pendingPayments(me) {
  await me.tab('Home');
  await me.tap('Pending Payments');
  await me.see(/Payment Summary|financially responsible/);
}

flow('A failed payment and then a closed one, both tried again from Pending Payments', {}, async (me) => {
  const { asha } = me.world.people;
  await twoNights(me, 2);
  await me.tap('Pay Now');
  await me.see('Rs 1400');
  await me.tap('Fail payment');
  await me.see('Payment Failed');
  await me.picture('payment failed');
  await me.tap('Try Again');

  await me.see('Payment Summary', /Room Booking/);
  await me.tap(/Room Booking/);
  await me.tap(/Proceed to Payment • ₹1,400/);
  await me.see('Rs 1400');
  await me.tap('Close payment');
  await me.see('Payment Failed');
  assert.notEqual((await money(me, asha.cardno))[0].status, 'completed');
  await me.tap('Contact Support');
  await me.see('Contact Information');

  await me.restart();
  await pendingPayments(me);
  await me.tap(/Select All \(1 valid items\)/);
  await me.tap(/Proceed to Payment • ₹1,400/);
  await me.tap('Pay now');
  await me.see('Booking Confirmed');
  assert.deepEqual((await money(me, asha.cardno)).map((t) => [t.category, t.amount, t.status]), [['room', 1400, 'completed']]);
  const stays = await me.db('SELECT status FROM room_booking WHERE cardno = ? AND checkin = ?', [asha.cardno, me.day(2)]);
  assert.deepEqual(stays.map((s) => s.status), ['pending checkin']);
});

flow('Pays three pending bookings together, and the one left out is cancelled after a day', { as: 'bhavin' }, async (me) => {
  const { bhavin } = me.world.people;
  const trip = () => me.db('SELECT status FROM travel_db WHERE bookingid = ?', [me.world.bookings.bhavinTravel]);
  await pendingPayments(me);
  await me.see(/4 total items/);
  await me.picture('four pending');
  await me.tap(/Select All \(4 valid items\)/);
  await me.see(/Proceed to Payment • ₹4,400/);
  await me.tap(/Travel Booking/);
  await me.tap(/Proceed to Payment • ₹3,700/);
  await me.see('Rs 3700');
  await me.tap('Pay now');
  await me.see('Booking Confirmed');
  const paid = await me.db('SELECT category, status FROM transactions WHERE cardno = ? ORDER BY amount', [bhavin.cardno]);
  assert.deepEqual(paid.map((t) => [t.category, t.status]), [['adhyayan', 'completed'], ['travel', 'pending'], ['room', 'completed'], ['utsav', 'completed']]);

  await me.later({ hours: 25 });
  await me.restart();
  await pendingPayments(me);
  await me.see(/1 expired payment worth/, /Expired/);
  await me.picture('expired payment');
  await me.tap(/Travel Booking/);
  await me.gone(/Proceed to Payment/);

  await me.jobs();
  assert.notEqual((await trip())[0].status, 'proceed for payment');
  await me.restart();
  await pendingPayments(me);
  await me.see(/financially responsible/);
});

flow('A member abroad sees what to pay at the office, which never expires, and can pay it online', { as: 'sam' }, async (me) => {
  const { sam } = me.world.people;
  await pendingPayments(me);
  await me.see('International Payment Notice', /Cash payment pending/);
  await me.picture('pay at the office');
  await me.later({ hours: 25 });
  await me.jobs();
  await me.restart();
  await pendingPayments(me);
  await me.see(/Cash payment pending/);
  await me.gone(/Expired/);
  await me.tap(/Room Booking/);
  await me.see('International Payment');
  await me.tap(/Room Booking/);
  await me.gone('International Payment');
  await me.tap(/Room Booking/);
  await me.tap(/Proceed to Payment • ₹1,400/);
  await me.tap('Pay now');
  await me.see('Booking Confirmed');
  assert.deepEqual((await me.db('SELECT status FROM transactions WHERE cardno = ?', [sam.cardno])).map((t) => t.status), ['completed']);
});

flow('Tapping Pay Now twice books once, and Pay Later explains the 24 hours', {}, async (me) => {
  const { asha } = me.world.people;
  await twoNights(me, 2);
  await me.tapTwice('Pay Now');
  await me.see('Rs 1400');
  await me.tap('Pay now');
  await me.see('Booking Confirmed');
  assert.equal((await money(me, asha.cardno)).length, 1);

  await me.tap('View Booking Details');
  await twoNights(me, 8);
  await me.tap('Pay Later');
  await me.see('Pay Later Notice', /complete the payment within 24 hours/);
  await me.picture('pay later notice');
  await me.tapTwice('I Understand, Proceed');
  await me.see('Request Received');
  await me.tap('Return to Home');
  await me.tap('Pending Payments');
  await me.tap(/Room Booking/);
  await me.tapTwice(/Proceed to Payment • ₹1,400/);
  await me.see('Rs 1400');
  await me.tap('Pay now');
  await me.see('Booking Confirmed');
  assert.deepEqual((await money(me, asha.cardno)).map((t) => t.status), ['completed', 'completed']);
  const stays = await me.db('SELECT checkin, status FROM room_booking WHERE cardno = ? AND checkin >= ? ORDER BY checkin', [asha.cardno, me.day(0)]);
  assert.deepEqual(stays.map((s) => s.status), ['pending checkin', 'pending checkin']);
});

flow('A payment screen left open for long gives a notice, and closing it late keeps you on Pending Payments', {}, async (me) => {
  const { asha } = me.world.people;
  await twoNights(me, 2);
  await me.tap('Pay Later');
  await me.tap('I Understand, Proceed');
  await me.see('Request Received');
  await me.tap('Return to Home');
  await pendingPayments(me);
  await me.tap(/Room Booking/);
  await me.tap(/Proceed to Payment • ₹1,400/);
  await me.see('Rs 1400');
  await me.wait(11000); // the app waits ten seconds before it says anything
  await me.tap('Close payment');
  await me.see('Payment is taking longer than expected');
  await me.picture('slow payment notice');
  await me.see('Payment Summary', /Room Booking/);
  await me.gone('Payment Failed');
  assert.notEqual((await money(me, asha.cardno))[0].status, 'completed');
  // The same request can still be paid.
  await me.wait(5000); // the notice sits over the top of the page
  await me.tap(/Room Booking/);
  await me.tap(/Proceed to Payment • ₹1,400/);
  await me.see('Rs 1400');
  await me.tap('Pay now');
  await me.see('Booking Confirmed');
  assert.equal((await money(me, asha.cardno))[0].status, 'completed');
});
