// The booking lists: pulling down shows what staff changed, and a next page that fails can be asked for again.
import { assert, flow } from '../lib/flow.mjs';
import { bookings, ready } from './_steps.mjs';

/** Pulls the list down until the new words are there: the first pull can start while the page is still settling. */
async function pullTo(me, ...words) {
  await me.wait(1000);
  await me.pull();
  await me.see(...words);
}

flow('Lists: pulling each booking list down shows what staff changed', {
  as: 'hetal'
}, async (me) => {
  const { hetal } = me.world.people;
  const cancel = (table) => me.db(`UPDATE ${table} SET status = 'cancelled' WHERE cardno = ?`, [hetal.cardno]);
  for (const [page, table] of [['Raj Adhyayan', 'shibir_booking_db'], ['Raj Sharan', 'room_booking'], ['Raj Pravas', 'travel_db'], ['Raj Utsav', 'utsav_booking']]) {
    await bookings(me, page);
    await me.see(/confirmed|checkin/);
    await me.gone(/cancelled, /);
    await cancel(table);
    await me.gone(/cancelled, /); // nothing changes until it is pulled
    await pullTo(me, /cancelled, /);
    await me.picture(`${page} after pulling`);
    await me.tab('Home');
  }
  await bookings(me, 'Raj Prasad');
  await me.see(/JAN 13.*lunch/);
  await me.db('UPDATE food_db SET lunch = 0 WHERE cardno = ? AND date = ?', [hetal.cardno, me.day(1)]);
  await me.wait(1000);
  await me.pull();
  await me.gone(/JAN 13.*lunch/);
  await me.see(/JAN 13.*breakfast/);
});

flow('Lists: pulling Pending Payments down drops what staff settled', { as: 'bhavin' }, async (me) => {
  const { bhavin } = me.world.people;
  const { adhyayan } = me.world.events;
  await ready(me);
  await me.tap('Pending Payments');
  await me.see(new RegExp(adhyayan.name));
  const { changedRows } = await me.db("UPDATE transactions SET status = 'completed' WHERE cardno = ? AND category = 'adhyayan'", [bhavin.cardno]);
  assert.ok(changedRows > 0);
  await me.see(new RegExp(adhyayan.name));
  await me.wait(1000);
  await me.pull();
  await me.gone(new RegExp(adhyayan.name));
  await me.picture('adhyayan settled');
});

/** Fifteen stays: two pages. */
const MANY = {
  as: 'mira',
  before: async ({ db, world, day }) => {
    const { cardno, gender } = world.people.mira;
    for (let n = 1; n <= 14; n++)
      await db("INSERT INTO room_booking (bookingid, cardno, roomno, checkin, checkout, nights, roomtype, gender, status, updatedBy, createdAt, updatedAt) VALUES (?, ?, '20A', ?, ?, 1, 'nac', ?, 'pending checkin', 'USER', NOW(), NOW())",
        [`e2e-page-${n}`, cardno, day(20 + 2 * n), day(21 + 2 * n), gender ?? 'F']);
  },
  expected: /network|Failed to fetch|stay|room/i
};

/** Down to the end of the list, with the server out of reach. */
async function nextPageFails(me) {
  await bookings(me, 'Raj Sharan');
  await me.see(/pending checkin/);
  await me.network('down', { match: 'stay' });
  for (let i = 0; i < 6; i++) await me.swipe('50%,85%', '50%,25%', 300);
  await me.wait(8000); // the app's own tries are over
  await me.gone(/No more bookings at the moment/);
}

flow('Lists: a next page of stays that failed to load comes when the list is scrolled again', MANY, async (me) => {
  await nextPageFails(me);
  await me.network('up');
  for (let i = 0; i < 3; i++) await me.swipe('50%,30%', '50%,80%', 300);
  for (let i = 0; i < 8; i++) await me.swipe('50%,85%', '50%,25%', 300);
  await me.see(/No more bookings at the moment/);
  await me.picture('all pages');
});

flow('Lists: a next page of stays that failed to load says so and offers to try again', {
  ...MANY,
  only: 'android', // the iPhone keeps trying by itself, and shows it
  known: 'on Android, when the next page of a booking list fails to load, "Failed to load more items" and its Retry button show only while a second try is running and then vanish, so the list just looks finished'
}, async (me) => {
  await nextPageFails(me);
  await me.see(/Retry|Try Again/);
});
