// Taking a person off again, on every form and review page that can add one. Each test then books, and checks who was booked.
import { assert, flow } from '../lib/flow.mjs';
import { book, choose, hideKeyboard, ready, slow, tapMiddle } from './_steps.mjs';

const MUMUKSHU = /Enter Mumukshu's Phone Number/;
const GUEST = /Enter Guest Phone Number/;

const count = async (me, table, who, column = 'cardno') => (await me.db(`SELECT 1 FROM ${table} WHERE ${column} = ?`, [who.cardno])).length;

/** Adds one more empty person and takes them off again with the cross next to their heading. */
async function addAndTakeOff(me, kind, x = 90, lift = false) {
  const second = `Details for ${kind} - 2`;
  if (lift) await me.swipe('50%,75%', '50%,30%');
  if (lift) await me.wait(1500);
  await me.press(kind === 'Guest' ? 'Add More Guests' : "Add More Mumukshu's");
  await me.wait(800);
  await me.reach(second);
  // A long page over the screen is not scrolled by reach(): the new person starts at its bottom edge.
  if (lift) await me.swipe('50%,75%', '50%,45%');
  if (lift) await me.wait(1500);
  await me.tapIcon(second, x);
  await me.gone(second);
}

/** Types a phone number, then taps plain words to put the number pad away. A box over the page is not scrolled from outside. */
async function number(me, field, value, inBox = false) {
  await (inBox ? me.tap(field) : tapMiddle(me, field));
  await me.wait(1500); // the box moves when the keyboard opens
  await me.steps({ inputText: value });
  await me.tap(/^Phone Number/);
  await me.wait(1000);
}

/** The "Book For" box scrolls inside itself, and the iPhone reports its button as seen while it is still cut off below. */
async function boxButton(me, text) {
  if (!me.ios) return me.press(text);
  await me.swipe('50%,75%', '50%,30%');
  await me.wait(1500);
  await me.tap(text);
}

/** Lifts the form's last button clear of the round QR button before pressing it. */
async function bookNow(me) {
  await me.reach('Book Now');
  await me.swipe('8%,75%', '8%,35%');
  await me.wait(1500);
  await me.tap('Book Now');
}

async function later(me) {
  await me.tap('Pay Later');
  await me.tap('I Understand, Proceed');
  await me.see('Request Received');
}

flow('Removing: a stay, one day and several nights, books only the people left', {}, async (me) => {
  const { dev, kishor, tara } = me.world.people;
  await book(me, 'Raj Sharan');
  await me.pick(2);
  for (const kind of ['Guest', 'Mumukshu']) {
    await me.press(kind === 'Guest' ? 'Guest' : 'Mumukshus');
    await addAndTakeOff(me, kind);
    await me.reach(kind === 'Guest' ? 'Guest' : 'Mumukshus', { up: true });
  }
  // Bring the whole month back into view: a day half under the tabs does not take the tap.
  await me.swipe('8%,35%', '8%,85%');
  await me.wait(1500);
  await me.pick(4);
  await me.picture('two nights');
  await me.press('Guest');
  await addAndTakeOff(me, 'Guest');
  await me.reach('Mumukshus', { up: true });
  await me.tap('Mumukshus');
  await number(me, MUMUKSHU, dev.phone);
  await me.see(/Dev Mehta/);
  await me.press("Add More Mumukshu's");
  await number(me, { text: MUMUKSHU, below: 'Details for Mumukshu - 2' }, kishor.phone);
  await me.see(/Kishor Shah/);
  await me.tapIcon('Details for Mumukshu - 2');
  await me.gone('Details for Mumukshu - 2', /Kishor Shah/);
  await me.picture('one left');
  await bookNow(me);
  await me.press('Continue');
  await me.see('Review Booking', '₹1,400');
  await later(me);
  assert.equal(await count(me, 'room_booking', dev), 1);
  assert.equal(await count(me, 'room_booking', kishor), 0, 'the person taken off was booked');
  assert.equal(await count(me, 'room_booking', tara), 0);
});

flow('Removing: a flat, then one more person on the review page, books only the one left', { as: 'nitin' }, async (me) => {
  const { nitin, dev } = me.world.people;
  await book(me, 'Flat');
  await me.pick(15);
  await me.pick(17);
  await me.tap('Guest');
  await addAndTakeOff(me, 'Guest');
  await me.reach('Mumukshus', { up: true });
  await me.tap('Mumukshus');
  await addAndTakeOff(me, 'Mumukshu');
  await number(me, MUMUKSHU, dev.phone);
  await me.see(/Dev Mehta/);
  await me.press("Add More Mumukshu's");
  await number(me, { text: MUMUKSHU, below: 'Details for Mumukshu - 2' }, nitin.phone);
  await me.see(/Nitin Parekh/);
  await bookNow(me);
  await me.press('Continue');
  await me.see('Review Booking');
  await me.press('Remove Nitin Parekh from booking');
  await me.see('Nitin Parekh removed');
  await me.picture('removed on review');
  await later(me);
  assert.equal(await count(me, 'flat_booking', dev), 1);
  assert.equal(await count(me, 'flat_booking', nitin), 0, 'the person taken off was booked');
});

flow('Removing: a guest taken off the review page can be put back, or left off', {}, async (me) => {
  const { tara } = me.world.people;
  const kavi = '5000009999';
  await book(me, 'Raj Sharan');
  await me.pick(2);
  await me.pick(4);
  await me.press('Guest');
  await number(me, GUEST, tara.phone);
  await me.see(/Tara Guest/);
  await me.press('Add More Guests');
  await number(me, { text: GUEST, below: 'Details for Guest - 2' }, kavi);
  await me.see(/Guest not found/);
  await tapMiddle(me, { text: 'Guest Name', below: 'Guest Name' });
  await me.steps({ inputText: 'Kavi Test' });
  await me.done();
  await tapMiddle(me, /Select Gender/);
  await me.tap('Female');
  await tapMiddle(me, /Select Guest Type/);
  await me.tap('Friend');
  await bookNow(me);
  await me.press('Continue');
  await me.see('Review Booking', '₹2,800');
  await me.press('Remove Kavi Test from booking');
  await me.see('Kavi Test removed');
  await me.reach('Undo');
  await me.tap('Undo');
  await me.gone('Kavi Test removed');
  await me.reach('Remove Tara Guest from booking', { up: true });
  await me.tap('Remove Tara Guest from booking');
  await me.see('Tara Guest removed');
  await me.see('₹1,400');
  await later(me);
  assert.equal(await count(me, 'room_booking', tara), 0, 'the guest taken off was booked');
  const made = await me.db('SELECT c.issuedto FROM room_booking b JOIN card_db c ON c.cardno = b.cardno WHERE b.bookedBy = ?', [me.world.people.asha.cardno]);
  assert.deepEqual(made.map((r) => r.issuedto), ['Kavi Test']);
});

flow('Removing: a ride for two becomes a ride for one', {}, async (me) => {
  const { asha, dev } = me.world.people;
  await book(me, 'Raj Pravas');
  await me.pick(5);
  await me.press('Mumukshus');
  await addAndTakeOff(me, 'Mumukshu');
  await me.reach('Mumukshus', { up: true });
  await tapMiddle(me, MUMUKSHU);
  await me.type(MUMUKSHU, dev.phone);
  await hideKeyboard(me);
  await me.see(/Dev Mehta/);
  await tapMiddle(me, 'Select Pickup Location');
  await me.wait(800);
  await me.press('Amar Mahal');
  await tapMiddle(me, /Select any luggage/i);
  await me.wait(600);
  await me.press('NONE');
  await me.wait(600);
  await me.tap(/^Select \(1\)/);
  await me.wait(800);
  await bookNow(me);
  await me.press('Continue');
  await me.see('Review Booking', '1 mumukshus');
  await me.press(/^Confirm( Booking)?$/); // a ride has no price until staff set one
  await me.see('Request Received');
  const rides = await me.db('SELECT cardno, bookedBy FROM travel_db WHERE date = ? AND bookedBy = ?', [me.day(5), asha.cardno]);
  assert.deepEqual(rides.map((r) => r.cardno), [dev.cardno]);
});

/** The "Book For" box of an Adhyayan, opened from the list or from its shared link. */
async function adhyayanRemovals(me, cross) {
  const { asha, dev } = me.world.people;
  const { adhyayan } = me.world.events;
  const mine = async () => (await me.db('SELECT 1 FROM shibir_booking_db WHERE bookedBy = ? AND shibir_id = ?', [asha.cardno, adhyayan.id])).length;
  const before = await mine();
  await me.see('Book For');
  await me.tap('Guest');
  await addAndTakeOff(me, 'Guest', cross);
  await me.tap('Mumukshus');
  await addAndTakeOff(me, 'Mumukshu', cross);
  await number(me, MUMUKSHU, dev.phone, true);
  await me.see(/Dev Mehta/);
  await boxButton(me, 'Confirm');
  await me.see('Add Ons');
  await me.press('Continue');
  await me.see('Review Booking');
  await later(me);
  assert.equal((await me.db('SELECT 1 FROM shibir_booking_db WHERE cardno = ? AND shibir_id = ?', [dev.cardno, adhyayan.id])).length, 1);
  assert.equal(await mine(), before + 1);
}

flow('Removing: an Adhyayan booked from the list', {}, async (me) => {
  const { name } = me.world.events.adhyayan;
  await ready(me);
  await me.tab('Book Now');
  await me.see('Raj Adhyayan Booking', name);
  await me.tap({ text: 'Register Now', below: name });
  await adhyayanRemovals(me, 76);
});

flow('Removing: an Adhyayan booked from its shared link', { at: '/adhyayan/1' }, async (me) => {
  await slow(me, me.world.events.adhyayan.name);
  await me.reach(/Contact support/);
  await me.tap('Register now');
  await adhyayanRemovals(me, 87);
});

/** The "Book For" page of an Utsav, opened from the list or from its shared link. */
async function utsavRemovals(me, cross, button) {
  const { dev } = me.world.people;
  const { utsav } = me.world.events;
  const mine = async () => (await me.db('SELECT 1 FROM utsav_booking WHERE bookedBy = ? AND utsavid = ?', [me.world.people.asha.cardno, utsav.id])).length;
  const before = await mine();
  await me.see('Book For');
  await me.tap('Guest');
  await addAndTakeOff(me, 'Guest', cross, true);
  await me.swipe('50%,30%', '50%,85%', 200);
  await me.wait(1500);
  await me.tap('Mumukshus');
  await addAndTakeOff(me, 'Mumukshu', cross, true);
  await me.swipe('50%,30%', '50%,80%');
  await me.wait(1500);
  await number(me, MUMUKSHU, dev.phone, true);
  await me.see(/Dev Mehta/);
  await choose(me, 'Select Package', 'Whole Utsav');
  await choose(me, { text: 'Select option', below: 'Will you be arriving in your own car?' }, 'No');
  await choose(me, { text: 'Select option', below: 'Would you like to volunteer?' }, 'Unable to Volunteer');
  await boxButton(me, button);
  await me.see('Add Ons');
  await me.press('Continue');
  await me.see('Review Booking');
  await later(me);
  assert.equal((await me.db('SELECT 1 FROM utsav_booking WHERE cardno = ? AND utsavid = ?', [dev.cardno, utsav.id])).length, 1);
  assert.equal(await mine(), before + 1);
}

flow('Removing: an Utsav booked from the list', {}, async (me) => {
  await ready(me);
  await book(me, 'Raj Utsav');
  await me.tap({ text: 'Register Now', below: me.world.events.utsav.name });
  await utsavRemovals(me, 93, 'Continue');
});

flow('Removing: an Utsav booked from its shared link', { at: '/utsav/1' }, async (me) => {
  await slow(me, me.world.events.utsav.name);
  await me.press(/Register now/i);
  await utsavRemovals(me, 87, 'Confirm');
});
