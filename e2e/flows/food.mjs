// Raj Prasad: booking meals for yourself, Mumukshus and guests, the two time limits, the list and cancelling.
import { assert, flow } from '../lib/flow.mjs';
import { book, bookings, hideKeyboard, tapMiddle } from './_steps.mjs';

const ALL = 'Breakfast, Lunch, Dinner';
const guestPhone = /Enter Guest Phone Number/;
const mumukshuPhone = /Enter Mumukshu's Phone Number/;
// The app works the time limits out from the phone's own time zone. The test phones use this Mac's.
const outsideIndia = new Date().getTimezoneOffset() !== -330;

const meals = ({ db }, cardno) =>
  db('SELECT date, breakfast b, lunch l, dinner d, spicy, hightea, bookedBy FROM food_db WHERE cardno = ? AND date >= ? ORDER BY date', [cardno, '2027-01-12']);
const charges = ({ db }, cardno) => db("SELECT category, amount, status FROM transactions WHERE cardno = ? AND category IN ('breakfast','lunch','dinner')", [cardno]);
const total = (rows) => rows.reduce((sum, x) => sum + Number(x.amount), 0);

/** Types a phone number. The round QR button stands above the bottom bar, so the field is first moved clear of it. */
async function phone(me, field, number) {
  await tapMiddle(me, field);
  await me.type(field, number);
  await hideKeyboard(me);
}

// A meal's row in the list that slides up. On Android it reads like the chip on top, so it is the second match; the iPhone adds a comma.
const row = (me, name) => (me.ios ? { text: new RegExp(`^${name}, `) } : { text: new RegExp(`^${name}$`), index: 1 });

/** Presses the form's Book Now. On the iPhone it can stop under the round QR button, so it is lifted first. */
async function bookNow(me) {
  if (!me.ios) return me.press('Book Now');
  await me.reach('Book Now');
  await me.swipe('8%,75%', '8%,35%');
  await me.wait(1500); // a tap while the page still slides lands somewhere else
  await me.tap('Book Now');
}

/** Takes meals out of the list that slides up. */
async function without(me, field, ...names) {
  await tapMiddle(me, field);
  for (const n of names) await me.tap(row(me, n));
  await me.tap(/^Select \(/);
}

// The iPhone cannot read what is inside the filter list, so a line is tapped by its place, counted from the last one.
// The checks on the meal cards afterwards show that the right line was taken.
async function option(me, fromLast, android) {
  if (!me.ios) return android();
  await me.wait(1200); // the list is still sliding up
  await me.steps({ tapOn: { point: `8%,${Math.round(93.3 - 3.2 * fromLast)}%` } });
  await me.wait(800);
}

flow('Raj Prasad: books for yourself with every option, and the same meals twice', { as: 'mira' }, async (me) => {
  const { mira } = me.world.people;
  await bookings(me, 'Raj Prasad');
  await me.see(/No food bookings/);
  await me.picture('no meals');

  await book(me, 'Raj Prasad');
  await me.see(/before 11 AM of the previous day/);
  await me.picture('meal form');
  await me.pick(2);
  await me.pick(3);
  await without(me, ALL, 'Dinner');
  await me.press('Regular');
  await me.tap('Non Spicy');
  await me.press('None');
  await me.tap('Coffee');
  await bookNow(me);
  await me.see('Booking Successful');
  await me.tap('OK');
  let rows = await meals(me, mira.cardno);
  assert.deepEqual(rows.map((x) => [x.date, x.b, x.l, x.d, x.spicy, x.hightea]), [[me.day(2), 1, 1, 0, 0, 'COFFEE'], [me.day(3), 1, 1, 0, 0, 'COFFEE']]);

  // The same days again with dinner added: the meals join the same day, nothing is doubled.
  await me.press('Breakfast, Lunch');
  await me.tap({ text: /^Dinner$/ });
  await me.tap(/^Select \(/);
  await me.press('Coffee');
  await me.tap('Tea');
  await bookNow(me);
  await me.see('Booking Successful');
  await me.tap('OK');
  rows = await meals(me, mira.cardno);
  assert.deepEqual(rows.map((x) => [x.date, x.b, x.l, x.d, x.hightea]), [[me.day(2), 1, 1, 1, 'TEA'], [me.day(3), 1, 1, 1, 'TEA']]);
  assert.equal((await charges(me, mira.cardno)).length, 0, 'a Seva Kutir member was charged for meals');
});

flow('Raj Prasad: a Mumukshu with no stay cannot book, and no day picked is refused', {}, async (me) => {
  const { asha } = me.world.people;
  await book(me, 'Raj Prasad');
  await bookNow(me);
  await me.see(/Invalid date|Please fill all fields/);
  await me.tap('Okay');
  await me.reach({ id: /day_2027-01-15/ }, { up: true });
  // On the iPhone that stops with the week still cut off under the tabs, where a tap would miss the day.
  if (me.ios) await me.swipe('8%,45%', '8%,70%');
  if (me.ios) await me.wait(1000);
  await me.pick(2);
  await bookNow(me);
  await me.see('Must have room booked on one or more selected dates');
  await me.picture('no room');
  await me.tap('Okay');
  assert.equal((await meals(me, asha.cardno)).length, 0);
});

flow('Raj Prasad: asks to fill all fields when no day is picked', { known: 'With no day picked the app still sends the booking and shows "Invalid date" instead of "Please fill all fields".' }, async (me) => {
  await book(me, 'Raj Prasad');
  await bookNow(me);
  await me.see('Please fill all fields');
});

flow('Raj Prasad: a wrong number, and a Mumukshu without a room, are refused', {}, async (me) => {
  const { dev } = me.world.people;
  await book(me, 'Raj Prasad');
  await me.pick(2);
  await me.press('Mumukshus');
  await phone(me, mumukshuPhone, '5000000000');
  await me.see(/not found|Unable to verify|No user/i);
  await me.picture('number not found');
  // The iPhone does not show a filled box's text to the test, so the box is found by its title.
  await me.clear(me.ios ? { below: 'Phone Number', index: 0 } : '5000000000', 12);
  await phone(me, mumukshuPhone, dev.phone);
  await me.see(new RegExp(dev.name));
  await bookNow(me);
  await me.see('Must have room booked on one or more selected dates');
  await me.tap('Okay');
  assert.equal((await meals(me, dev.cardno)).length, 0);
});

flow('Raj Prasad: books for two Mumukshus free of charge, removes a third, and booking again adds nothing', {}, async (me) => {
  const { asha, hetal, mira } = me.world.people;
  await book(me, 'Raj Prasad');
  await me.pick(2);
  await me.press('Mumukshus');
  await phone(me, mumukshuPhone, hetal.phone);
  await me.see(new RegExp(hetal.name));
  await tapMiddle(me, "Add More Mumukshu's");
  await me.reach('Details for Mumukshu - 2');
  await me.tapIcon('Details for Mumukshu - 2');
  await me.gone('Details for Mumukshu - 2');

  await tapMiddle(me, "Add More Mumukshu's");
  await phone(me, mumukshuPhone, mira.phone);
  await me.see(new RegExp(mira.name));
  await tapMiddle(me, { text: 'Regular', below: /Mira Kothari/ });
  await me.tap('Non Spicy');
  await without(me, { text: ALL, below: /Mira Kothari/ }, 'Breakfast');
  await bookNow(me);
  await me.see('Booking Successful');
  await me.tap('OK');
  await bookNow(me);
  await me.see('Booking Successful');
  await me.tap('OK');

  const day2 = async (who) => (await meals(me, who.cardno)).filter((x) => x.date === me.day(2)).map((x) => [x.b, x.l, x.d, x.spicy, x.bookedBy]);
  assert.deepEqual(await day2(hetal), [[1, 1, 1, 1, asha.cardno]]);
  assert.deepEqual(await day2(mira), [[0, 1, 1, 0, asha.cardno]]);
  assert.equal((await charges(me, asha.cardno)).length, 0, 'members were charged for meals');
});

flow('Raj Prasad: two guests, one of them new, and the payment fails', {}, async (me) => {
  const { asha, tara } = me.world.people;
  await book(me, 'Raj Prasad');
  await me.pick(2);
  await me.press('Guest');
  await phone(me, guestPhone, tara.phone);
  await me.see(new RegExp(tara.name));

  await tapMiddle(me, 'Add More Guests');
  await phone(me, guestPhone, '5000009999');
  await me.see(/Guest not found/);
  await tapMiddle(me, { text: 'Guest Name', below: 'Guest Name' });
  await me.type({ text: 'Guest Name', below: 'Guest Name' }, 'Kavi Test');
  await hideKeyboard(me);
  await tapMiddle(me, 'Select Gender');
  await me.tap('Male');
  await tapMiddle(me, 'Select Guest Type');
  await me.tap('Family');
  await without(me, { text: ALL, below: 'Guest Type' }, 'Breakfast', 'Lunch');
  await tapMiddle(me, 'Add More Guests');
  await me.reach('Details for Guest - 3');
  await me.tapIcon('Details for Guest - 3');
  await me.gone('Details for Guest - 3');

  // Tara has all three meals (60 + 120 + 120), the new guest only dinner (120).
  await bookNow(me);
  await me.see('Rs 420');
  await me.tap('Fail payment');
  await me.see(/Payment Failed/i);
  const owed = await charges(me, asha.cardno);
  assert.equal(owed.length, 4);
  assert.equal(total(owed), 420);
  assert.ok(owed.every((x) => x.status !== 'completed'), `charges: ${JSON.stringify(owed)}`);
  const [kavi] = await me.db('SELECT issuedto, res_status FROM card_db WHERE mobno = ?', ['5000009999']);
  assert.deepEqual([kavi.issuedto, kavi.res_status], ['Kavi Test', 'GUEST']);
  await me.press('Try Again');
  await me.see(/Pending Payments/, /420/);
});

flow('Raj Prasad: pays for a guest, cancels one of the meals for credit, and filters by person', {}, async (me) => {
  const { asha, tara } = me.world.people;
  await book(me, 'Raj Prasad');
  await me.pick(2);
  await me.pick(3);
  await me.press('Guest');
  await phone(me, guestPhone, tara.phone);
  await me.see(new RegExp(tara.name));
  await bookNow(me);
  await me.see('Rs 600');
  await me.tap('Pay now');
  await me.see('Booking Confirmed');
  await me.tap('Return to Home');
  let paid = await charges(me, asha.cardno);
  assert.equal(total(paid), 600);
  assert.deepEqual([...new Set(paid.map((x) => x.status))], ['completed']);
  assert.deepEqual((await meals(me, tara.cardno)).map((x) => x.bookedBy), [asha.cardno, asha.cardno]);

  await bookings(me, 'Raj Prasad');
  await me.see(/JAN 15.*dinner.*Tara Guest/);
  await me.tap(/JAN 15.*dinner/);
  await me.tap(/Cancel \(1\) Booking/);
  await me.until('the dinner to be cancelled', async () => (await meals(me, tara.cardno))[1].d === 0);
  paid = await charges(me, asha.cardno);
  assert.equal(paid.filter((x) => x.status !== 'completed').length, 1);
  const [{ credits }] = await me.db('SELECT credits FROM card_db WHERE cardno = ?', [asha.cardno]);
  assert.equal(Number((typeof credits === 'string' ? JSON.parse(credits) : credits)?.food), 120);

  await me.tap('Booked For');
  await option(me, 1, () => me.tap('Self'));
  await me.see(/No food bookings/);
  await me.tap('Self');
  await option(me, 2, () => me.tap('All'));
  await me.see(/JAN 14.*Tara Guest/);
});

flow('Raj Prasad: a long list loads page by page and every filter narrows it', {
  as: 'mira',
  before: async ({ db, world, day }) => {
    for (let n = 1; n <= 7; n++)
      await db("INSERT INTO food_db (id, cardno, date, breakfast, lunch, dinner, spicy, hightea, updatedBy, createdAt, updatedAt) VALUES (?, ?, ?, 1, 1, 1, ?, 'TEA', 'USER', NOW(), NOW())",
        [`e2e-meal-${n}`, world.people.mira.cardno, day(n), n === 2 ? 0 : 1]);
  },
  expected: /network|Failed to fetch|foods|guests/i
}, async (me) => {
  await me.tab('Bookings');
  await me.network('down', { match: 'food' });
  await me.tap('Raj Prasad');
  await me.see(/Unable to load Food Bookings/);
  await me.picture('meals did not load');
  await me.network('up');
  await me.tap('Try Again');
  await me.see(/JAN 13.*breakfast/);
  await me.picture('meals');
  // 21 meals, 15 to a page.
  await me.reach(/JAN 19.*dinner/);
  await me.swipe('50%,80%', '50%,30%');
  await me.reach(/No more bookings at the moment/);
  await me.pull();
  for (let i = 0; i < 5; i++) await me.swipe('50%,35%', '50%,85%', 200);

  await me.reach('Meal Type', { up: true });
  await me.tap('Meal Type');
  await option(me, 0, async () => {
    await me.see(/Filter meal/);
    await me.wait(800); // the list is still sliding up
    await me.steps({ tapOn: { text: '(?-i)Dinner' } }); // with a capital: the cards behind the list say "dinner"
  });
  await me.see(/JAN 13.*dinner/);
  await me.gone(/JAN 13.*lunch/);
  await me.tap('Spice Level');
  await option(me, 0, async () => {
    await me.see(/Filter spice/);
    await me.wait(800);
    await me.tap('Non Spicy');
  });
  await me.see(/JAN 14.*dinner.*Mild/);
  await me.gone(/JAN 13.*dinner/);
  await me.tap('Date');
  // The iPhone has a wheel that stands on the 11th: a tap two lines down turns it to the 13th.
  if (me.ios) await me.steps({ tapOn: { point: '45%,80%' } });
  else await me.tap({ text: /^13$/ });
  if (me.ios) await me.wait(1500);
  await me.tap(me.ios ? 'Confirm' : 'OK');
  await me.see(/13th January 2027/, /No food bookings/);
});

flow('Raj Prasad: the iPhone screen reader can read the filter lists', {
  as: 'hetal', only: 'ios',
  known: 'on an iPhone the list that slides up from a meal filter is silent to VoiceOver: none of its lines can be read or chosen'
}, async (me) => {
  await bookings(me, 'Raj Prasad');
  await me.tap('Meal Type');
  await me.see(/Filter meal/);
});

flow('Raj Prasad: cancels meals with two taps, selects all, and past meals are not listed', {
  as: 'hetal',
  before: async ({ db, world, day }) =>
    db("INSERT INTO food_db (id, cardno, date, breakfast, lunch, dinner, spicy, hightea, updatedBy, createdAt, updatedAt) VALUES ('e2e-meal-old', ?, ?, 1, 1, 1, 1, 'TEA', 'USER', NOW(), NOW())",
      [world.people.hetal.cardno, day(-1)]),
  expected: /network|Failed to cancel/i
}, async (me) => {
  const { hetal } = me.world.people;
  const tomorrow = async () => (await meals(me, hetal.cardno)).filter((x) => x.date === me.day(1)).map((x) => [x.b, x.l, x.d])[0];
  await bookings(me, 'Raj Prasad');
  await me.see(/JAN 12.*lunch/, /JAN 13.*breakfast/);
  await me.gone(/JAN 11/);
  await me.picture('hetal meals');
  await me.tap(/JAN 12.*lunch/); // today's meal can no longer be cancelled
  await me.gone(/Cancel \(/);

  await me.tap(/JAN 13.*lunch/);
  await me.see(/1 of 3 selected/);
  await me.tap('Select All');
  await me.see(/Cancel \(3\) Bookings/);
  await me.picture('all selected');
  await me.tap('Deselect All');
  await me.gone(/Cancel \(/);
  await me.tap(/JAN 13.*lunch/);
  await me.tap(/JAN 13.*lunch/);
  await me.gone(/Cancel \(/);

  await me.tap(/JAN 13.*lunch/);
  await me.network('down', { match: 'food/cancel' });
  await me.tap(/Cancel \(1\) Booking/);
  await me.see(/Cancel \(1\) Booking/);
  assert.deepEqual(await tomorrow(), [1, 1, 1]);
  await me.network('up');
  await me.wait(4000); // the failure message sits over the button
  await me.tap(/Cancel \(1\) Booking/);
  await me.until('lunch to be cancelled', async () => (await tomorrow())[1] === 0);
  await me.gone(/JAN 13.*lunch/);
  assert.deepEqual(await tomorrow(), [1, 0, 1]);
});

flow('Raj Prasad: at five to eleven tomorrow can still be booked', { as: 'mira', time: '10:55' }, async (me) => {
  await book(me, 'Raj Prasad');
  await me.pick(1);
  await bookNow(me);
  await me.see('Booking Successful');
  assert.deepEqual((await meals(me, me.world.people.mira.cardno)).map((x) => x.date), [me.day(1)]);
});

flow('Raj Prasad: at five past eleven tomorrow is closed', {
  as: 'mira', time: '11:05',
  known: outsideIndia && 'On a phone set to a time zone outside India, tomorrow can still be booked after 11 AM India time. The server does not stop it.'
}, async (me) => {
  await book(me, 'Raj Prasad');
  await me.pick(1);
  await me.pick(3);
  await bookNow(me);
  await me.see('Booking Successful');
  assert.deepEqual((await meals(me, me.world.people.mira.cardno)).map((x) => x.date), [me.day(3)]);
});

flow('Raj Prasad: after eight in the evening tomorrow\'s meal cannot be picked for cancelling', {
  as: 'hetal', time: '20:30',
  known: outsideIndia && 'On a phone set to a time zone outside India, tomorrow\'s meals can be ticked after 8 PM India time, and the server then refuses.',
  expected: /400|8:00 PM|Failed to cancel/
}, async (me) => {
  await bookings(me, 'Raj Prasad');
  await me.tap(/JAN 13.*lunch/);
  await me.gone(/Cancel \(1\)/);
});
