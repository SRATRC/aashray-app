// A bad connection: none, very slow, never answering, and coming back. Nothing may be booked twice.
import { assert, flow } from '../lib/flow.mjs';
import { book, bookings, pay } from './_steps.mjs';

const stays = (me, cardno) => me.db('SELECT status FROM room_booking WHERE cardno = ? AND checkin >= ?', [cardno, me.day(0)]);

async function fillStay(me, from) {
  await book(me, 'Raj Sharan');
  await me.pick(from);
  await me.pick(from + 2);
  await me.press('Book Now');
}

flow('Lists say when there is no connection, and Try Again brings them back', {}, async (me) => {
  await me.network('down');

  await bookings(me, 'Raj Sharan');
  await me.see('Try Again');
  await me.picture('stays with no connection');
  await me.network('up');
  await me.tap('Try Again');
  await me.see(/all caught up/);

  await me.network('down');
  await me.tab('Home');
  await me.tap('Menu');
  await me.see('Try Again');
  await me.picture('menu with no connection');
  await me.network('up');
  await me.tap('Try Again');
  await me.gone('Try Again');

  await me.back();
  await me.network('down');
  await me.tab('Profile');
  await me.press('Transaction History');
  await me.see('Try Again');
  await me.network('up');
  await me.tap('Try Again');
  await me.see(/1,400/);
  await me.back();

  await me.network('down');
  await me.tab('Book Now');
  await me.see('Try Again');
  await me.network('up');
  await me.tap('Try Again');
  await me.see(/Atma Siddhi Adhyayan/);
});

flow('A check that is never answered gives up, and a booking with no connection can be sent again', {}, async (me) => {
  const { asha } = me.world.people;
  await me.network('hang', { match: 'mumukshu/validate' });
  await fillStay(me, 2);
  await me.tap('Continue');
  await me.wait(31000);
  await me.see('The server is slow. Please try again.');
  await me.picture('check never answered');
  await me.network('up');
  await me.tap('Okay');
  await me.tap('Continue');
  await me.see('Review Booking', '₹1,400');

  await me.network('down', { match: 'mumukshu/booking' });
  await me.tap('Pay Now');
  await me.see(/Network Error/);
  assert.equal((await stays(me, asha.cardno)).length, 0);
  await me.network('up');
  await pay(me, 1400);
  assert.deepEqual((await stays(me, asha.cardno)).map((s) => s.status), ['pending checkin']);
});

flow('A save that is never answered says it may have gone through, and a slow one books once', {}, async (me) => {
  const { asha } = me.world.people;
  await fillStay(me, 2);
  await me.tap('Continue');
  await me.see('Review Booking', '₹1,400');

  await me.network('hang', { match: 'mumukshu/booking' });
  await me.tap('Pay Later');
  await me.tap('I Understand, Proceed');
  // The app waits two minutes before it gives up on a save, and says so for a few seconds only.
  await me.steps({ extendedWaitUntil: { visible: { text: '(?s).*It may have gone through. Check first.*' }, timeout: 140000 } });
  await me.picture('save never answered');
  assert.equal((await stays(me, asha.cardno)).length, 0);

  await me.network('slow', { match: 'mumukshu/booking', ms: 20000 });
  await me.tap('Pay Later');
  await me.tap('I Understand, Proceed');
  // While it is on its way both buttons are busy.
  if (me.ios) await me.see(/Pay Now, In progress/, /Pay Later, In progress/);
  else await me.see({ text: 'Pay Now', enabled: false }, { text: 'Pay Later', enabled: false });
  await me.wait(15000);
  await me.see('Request Received');
  assert.deepEqual((await stays(me, asha.cardno)).map((s) => s.status), ['pending']);
});
