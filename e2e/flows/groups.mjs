// Raj Sharan for other people: Mumukshus, guests, and what a guest's own account can do.
import { assert, flow } from '../lib/flow.mjs';
import { book, choose, hideKeyboard, pay, tapMiddle } from './_steps.mjs';

const rooms = (me, ...people) =>
  me.db('SELECT b.cardno, b.bookedBy, b.roomno, b.nights, b.status, t.amount, t.status paid FROM room_booking b LEFT JOIN transactions t ON t.bookingid = b.bookingid AND t.category = ? WHERE b.cardno IN (?) AND b.checkin >= ? ORDER BY b.cardno, b.checkin', ['room', people, '2027-01-12']);

/** Types into the next empty phone field, then puts the number pad away by tapping the heading above it. */
async function enterPhone(me, placeholder, phone, heading) {
  await tapMiddle(me, { text: placeholder, below: heading }); // Android also finds the hint behind a filled field
  await me.wait(1500); // the form moves when the keyboard opens
  await me.steps({ inputText: phone });
  await (me.ios ? me.tap(heading) : hideKeyboard(me));
}
const mumukshu = (me, n, phone) => enterPhone(me, "Enter Mumukshu's Phone Number", phone, `Details for Mumukshu - ${n}`);
const guest = (me, n, phone) => enterPhone(me, 'Enter Guest Phone Number', phone, `Details for Guest - ${n}`);

/** Takes the second person off again. The icon is only found where it is when the page is scrolled to its end. */
async function removeSecond(me, heading) {
  await me.see(heading);
  await me.swipe('50%,75%', '50%,25%');
  await me.tapIcon(heading, 92);
  await me.gone(heading);
}

/** Replaces the number while the pad is still up. */
async function retype(me, placeholder, wrong, right, expected, heading) {
  await tapMiddle(me, { text: placeholder, below: heading });
  await me.wait(1500); // the form moves when the keyboard opens
  await me.steps({ inputText: wrong });
  await me.see(expected);
  await me.steps({ eraseText: 12 }, { inputText: right });
  await (me.ios ? me.tap(heading) : hideKeyboard(me));
}

/** Ticks names in a list of people that lets you pick several. */
async function tick(me, field, ...names) {
  await tapMiddle(me, field);
  for (const n of names) await me.tap(n);
  await me.tap(new RegExp(`Select \\(${names.length}\\)`));
}


flow('One-day visits for a Mumukshu and a guest, after taking a second person off', {}, async (me) => {
  const { asha, kishor, tara } = me.world.people;
  await book(me, 'Raj Sharan');
  await me.tap('One Day Visit');
  await me.pick(1);
  await me.press('Mumukshus');
  await mumukshu(me, 1, kishor.phone);
  await me.see(/Kishor Shah/);
  await me.press("Add More Mumukshu's");
  await removeSecond(me, 'Details for Mumukshu - 2');
  await me.press('Book Now');
  await me.see('Booking Successful');
  await me.tap('OK');

  // The page keeps its place, so bring the choice of who out from under the header.
  await me.swipe('50%,30%', '50%,90%');
  await me.press('Guest');
  await guest(me, 1, tara.phone);
  await me.see(/Tara Guest/);
  await me.press('Add More Guests');
  await removeSecond(me, 'Details for Guest - 2');
  await me.press('Book Now');
  await me.see('Booking Successful');
  const visits = await rooms(me, kishor.cardno, tara.cardno);
  assert.deepEqual(visits.filter((r) => r.nights === 0).map((r) => [r.cardno, r.bookedBy, r.status]).sort(), [
    [kishor.cardno, asha.cardno, 'pending checkin'],
    [tara.cardno, asha.cardno, 'pending checkin']
  ].sort());
});

flow('Books two other Mumukshus, with an Adhyayan, food and travel for both', {}, async (me) => {
  const { asha, dev, kishor } = me.world.people;
  await book(me, 'Raj Sharan');
  await me.pick(12);
  await me.pick(14);
  await me.press('Mumukshus');
  await retype(me, "Enter Mumukshu's Phone Number", '5999999999', dev.phone, 'User not found', 'Details for Mumukshu - 1');
  await me.see(/Dev Mehta/);
  await choose(me, 'Non AC', 'AC');
  await me.press("Add More Mumukshu's");
  await mumukshu(me, 2, kishor.phone);
  await me.see(/Kishor Shah/);
  await tapMiddle(me, { text: 'Any Floor', below: 'Details for Mumukshu - 2' });
  await me.tap('Only Ground Floor');
  await me.picture('two Mumukshus');
  await me.press('Book Now');

  await me.see('Booking Details', 'Dev Mehta', 'Kishor Shah');
  await me.tapIcon('Raj Adhyayan Booking');
  await tick(me, /Select Mumukshus, /, /Dev Mehta/, /Kishor Shah/);
  await tapMiddle(me, 'Register');
  await me.reach('Raj Prasad Booking', { up: true });
  await me.tapIcon('Raj Prasad Booking');
  await tick(me, /Select Mumukshus, /, /Dev Mehta/, /Kishor Shah/);
  await tapMiddle(me, 'Add More Mumukshus');
  await tapMiddle(me, 'Remove');
  await me.gone('Mumukshu group - 2');
  await me.reach('Raj Pravas Booking');
  await me.swipe('50%,75%', '50%,25%'); // to the end of the page, as for removing a person
  await me.tapIcon('Raj Pravas Booking');
  await tick(me, /Select Mumukshus, /, /Dev Mehta/, /Kishor Shah/);
  await tapMiddle(me, /Select Pickup Location/);
  await me.tap(/Dadar \(Swaminarayan Temple\)/);
  await tick(me, /Select any Luggage/, '1 Cabin Bag');
  await me.tap('Continue');

  await me.see('Review Booking');
  await me.tap('Remove Kishor Shah from booking');
  await me.see('Kishor Shah removed');
  await me.reach('Undo');
  await me.tap('Undo');
  await me.gone('Kishor Shah removed');
  await me.reach('₹4,600');
  await me.picture('group charges');
  await pay(me, 4600);

  const stays = await rooms(me, dev.cardno, kishor.cardno);
  const booked = stays.filter((r) => r.nights === 2);
  assert.deepEqual(booked.map((r) => [r.cardno, r.bookedBy, r.status, r.paid, Number(r.amount)]), [
    [dev.cardno, asha.cardno, 'pending checkin', 'completed', 2200],
    [kishor.cardno, asha.cardno, 'pending checkin', 'completed', 1400]
  ]);
  assert.ok(me.world.rooms.menAc.includes(booked[0].roomno), `Dev got ${booked[0].roomno}`);
  assert.ok(me.world.rooms.seniorMen.includes(booked[1].roomno), `Kishor got ${booked[1].roomno}`);
  const count = async (table) => (await me.db(`SELECT COUNT(*) n FROM ${table} WHERE cardno IN (?) AND updatedBy IN (?)`, [[dev.cardno, kishor.cardno], [asha.cardno, 'USER']]))[0].n;
  assert.equal(await count('food_db'), 6);
  const trips = await me.db("SELECT drop_point FROM travel_db WHERE cardno IN (?) AND date = ?", [[dev.cardno, kishor.cardno], me.day(12)]);
  assert.deepEqual(trips.map((t) => t.drop_point), ['Research Centre', 'Research Centre']);
  const seats = await me.db('SELECT status FROM shibir_booking_db WHERE cardno IN (?) AND shibir_id = ?', [[dev.cardno, kishor.cardno], me.world.events.adhyayan.id]);
  assert.deepEqual(seats.map((s) => s.status), ['confirmed', 'confirmed']);
});

flow('Books a known guest and a new one, after trying a member\'s number', {}, async (me) => {
  const { asha, dev, tara } = me.world.people;
  const nina = '5888888888';
  await book(me, 'Raj Sharan');
  await me.pick(2);
  await me.pick(4);
  await me.press('Guest');
  await retype(me, 'Enter Guest Phone Number', dev.phone, tara.phone, 'User is not a guest', 'Details for Guest - 1');
  await me.see(/Tara Guest/);
  await choose(me, 'Non AC', 'AC');
  await me.press('Add More Guests');
  await guest(me, 2, nina);
  await me.see(/Guest not found/);
  await tapMiddle(me, { text: 'Guest Name', below: 'Guest Name' }); // the box, not its label
  await me.steps({ inputText: 'Nina Visitor' });
  await me.done();
  await tapMiddle(me, /Select Gender/);
  await me.tap('Female');
  await tapMiddle(me, /Select Guest Type/);
  await me.tap('Friend');
  await tapMiddle(me, { text: 'Any Floor', below: 'Guest Type' }); // only the new guest has that field
  await me.tap('Only Ground Floor');
  await me.picture('known and new guest');
  await me.press('Book Now');

  await me.see('Guest Booking Details');
  await me.tapIcon('Raj Prasad Booking');
  await tick(me, /Select Guests, /, /Nina Visitor/);
  await me.tap('Continue');
  await me.see('Review Booking');
  await me.reach('₹4,500');
  await me.picture('guest charges');
  await pay(me, 4500);

  const [made] = await me.db('SELECT cardno, gender, res_status FROM card_db WHERE mobno = ?', [nina]);
  assert.deepEqual([made.gender, made.res_status], ['F', 'GUEST']);
  const [link] = await me.db('SELECT type FROM guest_relationship WHERE cardno = ? AND guest = ?', [asha.cardno, made.cardno]);
  assert.equal(link.type, 'friend');
  const stays = (await rooms(me, tara.cardno, made.cardno)).filter((r) => r.nights === 2);
  assert.deepEqual(stays.map((r) => [r.bookedBy, r.status, r.paid, Number(r.amount)]).sort((a, b) => a[3] - b[3]), [
    [asha.cardno, 'pending checkin', 'completed', 1400],
    [asha.cardno, 'pending checkin', 'completed', 2200]
  ]);
  assert.equal((await me.db('SELECT COUNT(*) n FROM food_db WHERE cardno = ?', [made.cardno]))[0].n, 3);
  await me.until('the new guest gets their card number', async () => (await me.sent()).whatsapp.some((m) => m.template === 'card_account_created' && m.to.endsWith(nina)));
});

flow('Leaves out a Mumukshu who already has a room on those days', {}, async (me) => {
  const { asha, dev, hetal, kishor } = me.world.people;
  await book(me, 'Raj Sharan');
  await me.pick(1);
  await me.pick(3);
  await me.press('Mumukshus');
  await mumukshu(me, 1, hetal.phone);
  await me.see(/Hetal Desai/);
  await me.press("Add More Mumukshu's");
  await mumukshu(me, 2, dev.phone);
  await me.see(/Dev Mehta/);
  await me.press('Book Now');
  await me.see('Room already booked', 'Continue without Hetal');
  await me.picture('one person refused');
  await me.tap('Continue without Hetal');
  await me.see('Hetal Desai removed');
  await me.gone('Room already booked');
  await me.tap('Undo');
  await me.see('Room already booked');
  await me.tap('Continue without Hetal');
  await me.tap('Continue');
  await me.see('Review Booking', 'Dev Mehta', '₹1,400');
  await me.tap('Pay Later');
  await me.tap('I Understand, Proceed');
  await me.see('Request Received');
  assert.deepEqual((await rooms(me, dev.cardno)).map((r) => [r.bookedBy, r.status, r.paid]), [[asha.cardno, 'pending', 'pending']]);
  assert.equal((await rooms(me, hetal.cardno)).length, 1, 'a second room for Hetal');

  // Nobody left: the only other person is taken off, so only the refused one remains.
  await me.tap('View Request Details');
  await book(me, 'Raj Sharan');
  await me.pick(1);
  await me.pick(3);
  await me.press('Mumukshus');
  await mumukshu(me, 1, hetal.phone);
  await me.see(/Hetal Desai/);
  await me.press("Add More Mumukshu's");
  await mumukshu(me, 2, kishor.phone);
  await me.see(/Kishor Shah/);
  await me.press('Book Now');
  await me.see('Continue without Hetal');
  await me.tap('Remove Kishor Shah from booking');
  await me.see('Change dates');
  await me.tap('Change dates');
  await me.see('Raj Sharan Booking');
  await me.reach(/Hetal Desai/);
  await me.gone(/Kishor Shah/);
  await me.press('Book Now');
  await me.see('Room already booked');
  await me.tap('Okay');
  await me.see('Raj Sharan Booking');
});

flow('A guest\'s own account books only for itself, with no travel', { as: 'tara' }, async (me) => {
  const { tara } = me.world.people;
  await book(me, 'Raj Sharan');
  await me.tap('One Day Visit');
  await me.see('Book for', 'Self');
  await me.gone('Guest', 'Mumukshus');
  await me.tap('Select Dates');
  await me.pick(2);
  await me.pick(4);
  await me.gone('Mumukshus');
  await me.picture('guest account form');
  await me.press('Book Now');
  await me.see('Booking Details', 'Raj Prasad Booking', 'Raj Adhyayan Booking');
  await me.gone('Raj Pravas Booking');
  await me.tap('Continue');
  await me.see('₹1,400');
  await me.tap('Pay Later');
  await me.tap('I Understand, Proceed');
  await me.see('Request Received');
  assert.deepEqual((await rooms(me, tara.cardno)).map((r) => [r.bookedBy, r.status, Number(r.amount)]), [[null, 'pending', 1400]]);
});
