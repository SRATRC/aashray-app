// Second thoughts: pop-ups closed with their cross, filters taken off, choices made and then changed, and what is typed kept when sending fails.
import { assert, flow } from '../lib/flow.mjs';
import { dateBox, number } from './_addons.mjs';
import { book, bookings, hideKeyboard, ready, slow, tapMiddle } from './_steps.mjs';

const RC = 'Research Centre';
const MUMUKSHU = /Enter Mumukshu's Phone Number/;
const GUEST = /Enter Guest Phone Number/;

/** One line of a list that slides up. */
async function pickFrom(me, field, option) {
  await tapMiddle(me, field);
  await me.wait(600); // the list is still sliding up
  await me.press(option);
  await me.wait(800);
}

/** Types a phone number into a form that can be scrolled: the box is first brought clear of the round QR button. */
async function phone(me, field, value) {
  await tapMiddle(me, field);
  await me.wait(1500); // the box moves when the keyboard opens
  await me.steps({ inputText: value });
  await me.tap(/^Phone Number/); // plain words, to put the number pad away
  await me.wait(1000);
}

/** Lifts the form's last button clear of the round QR button before pressing it. */
async function bookNow(me) {
  await me.reach('Book Now');
  await me.swipe('8%,75%', '8%,35%');
  await me.wait(1500);
  await me.tap('Book Now');
}

/** Types in the "Book For" box, then taps the field's title: plain words put the keyboard away. */
async function write(me, field, text, title, { last } = {}) {
  await tapMiddle(me, field);
  await me.wait(1200);
  await me.steps({ inputText: text });
  // The keyboard covers the last field of the box, so it is pushed up to be seen again.
  for (let i = 0; last && i < 2; i++) await me.swipe('50%,50%', '50%,20%');
  if (last) await me.wait(1000);
  await me.tap(title);
  await me.wait(1000);
}

/** The box scrolls inside itself, and the iPhone reports its button as seen while it is still cut off below. */
async function confirm(me) {
  await me.swipe('50%,75%', '50%,30%');
  await me.wait(1200);
  await me.tap('Confirm');
}

/** Opens the price, and closes it with its button. The iPhone cannot read what is inside this sheet, so there only the picture shows the words. */
async function openPrice(me, picture, ...words) {
  await me.press('Room Charge');
  if (me.ios) await me.see('Bottom sheet handle');
  else await me.see('Room Charge Breakdown', ...words);
  await me.wait(1000);
  await me.picture(picture);
  await (me.ios ? me.steps({ tapOn: { point: '50%,94%' } }) : me.tap('Close'));
  await me.gone(me.ios ? 'Bottom sheet handle' : 'Room Charge Breakdown');
}

async function payLater(me) {
  await me.tap('Pay Later');
  await me.tap('I Understand, Proceed');
  await me.see('Request Received');
}

flow('Cancelling: closing the question with its cross cancels nothing', { as: 'hetal' }, async (me) => {
  const { cardno } = me.world.people.hetal;
  const now = async () => {
    const answers = await Promise.all(['shibir_booking_db', 'utsav_booking', 'travel_db'].map((t) => me.db(`SELECT bookingid, status FROM ${t} WHERE cardno = ? ORDER BY bookingid`, [cardno])));
    return JSON.stringify(answers);
  };
  const before = await now();
  await ready(me);
  for (const [page, card] of [['Raj Adhyayan', me.world.events.adhyayan.name], ['Raj Utsav', me.world.events.utsav.name], ['Raj Pravas', /13th January, 2027/]]) {
    await bookings(me, page);
    await me.tap(card instanceof RegExp ? card : new RegExp(card));
    await me.press('Cancel Booking');
    await me.see('Yes, Cancel');
    await me.steps({ waitForAnimationToEnd: { timeout: 2000 } });
    // The question's title has the same words as the button under it. Only the question can be read while it is open.
    await me.tapIcon('Cancel Booking', 81);
    await me.gone('Yes, Cancel');
    await me.tab('Home');
  }
  assert.equal(await now(), before);
});

flow('Lists: Book Now, the transactions and the maintenance requests show what staff changed when pulled down', { as: 'vikram' }, async (me) => {
  const { vikram } = me.world.people;
  const { adhyayan, utsav } = me.world.events;
  await ready(me);
  await me.tab('Book Now');
  await me.see(adhyayan.name, 'Pujya Test Speaker');
  await me.db("UPDATE shibir_db SET speaker = 'Pujya Second Speaker' WHERE id = ?", [adhyayan.id]);
  await me.wait(1000);
  await me.pull();
  await me.see(/Pujya Second Speaker/);
  await book(me, 'Raj Utsav');
  await me.see(utsav.name);
  await me.db("UPDATE utsav_db SET name = 'Guru Purnima Mahotsav' WHERE id = ?", [utsav.id]);
  await me.wait(1000);
  await me.pull();
  await me.see('Guru Purnima Mahotsav');

  await me.tab('Home');
  await me.press('Maintenance');
  await me.see('Maintenance History', 'in progress');
  await me.db("UPDATE maintenance_db SET status = 'closed' WHERE requested_by = ?", [vikram.cardno]);
  await me.wait(1000);
  await me.pull();
  await me.gone('in progress');
  await me.see('closed');
  await me.tapIcon('Maintenance History', 7);

  await me.tab('Profile');
  await me.press('Transaction History');
  await me.see(/No more transactions|No transactions at this moment/);
  await me.gone(/987/);
  await me.db("INSERT INTO transactions (cardno, bookingid, category, amount, discount, description, status, updatedBy, createdAt, updatedAt) VALUES (?, 'e2e-new-one', 'other', 987, 0, '', 'completed', 'USER', NOW(), NOW())", [vikram.cardno]);
  await me.wait(1000);
  await me.pull();
  await me.see(/987/);
});

flow('Raj Pravas: a full car for yourself after an Adhyayan, with a time and a bag taken back', {}, async (me) => {
  const { asha } = me.world.people;
  await book(me, 'Raj Pravas');
  await me.pick(5);
  await pickFrom(me, 'Regular', 'Full Car');
  await tapMiddle(me, /please specify total people/);
  await me.type(/please specify total people/, '5');
  await hideKeyboard(me);
  // The Research Centre is always one end: taking it for the drop asks for another pickup.
  await pickFrom(me, 'Select Drop Location', 'Airport Terminal 1');
  await dateBox(me, { text: 'Flight/Train Time', below: 'Flight/Train Time' }, 'leave');
  await dateBox(me, { text: 'Flight/Train Time', below: 'Flight/Train Time' }, 'keep');
  await tapMiddle(me, 'Select any Luggage');
  await me.wait(600);
  await me.press('1 Suitcase');
  await me.press('1 Cabin Bag');
  await me.wait(800);
  await me.tap(/^Select \(2\)/);
  await me.wait(800);
  await pickFrom(me, { text: 'No', below: /Leaving post adhyayan/ }, 'Yes');
  await me.picture('filled');
  await bookNow(me);
  await me.press('Continue');
  await me.see('Review Booking');
  await me.press(/^Confirm( Booking)?$/);
  await me.see('Request Received');
  const [ride] = await me.db('SELECT type, total_people, pickup_point, drop_point, luggage, leaving_post_adhyayan, arrival_time FROM travel_db WHERE cardno = ? AND date = ?', [asha.cardno, me.day(5)]);
  assert.deepEqual(
    [ride.type, Number(ride.total_people), ride.pickup_point, ride.drop_point, ride.luggage, Number(ride.leaving_post_adhyayan), Boolean(ride.arrival_time)],
    ['Full Car', 5, RC, 'Airport Terminal 1', '1 Suitcase, 1 Cabin Bag', 1, true]
  );
});

flow('Raj Prasad: a guest and a Mumukshu get the spice and the drink chosen for them', {}, async (me) => {
  const { hetal, tara } = me.world.people;
  const drinks = async (who) => (await me.db('SELECT spicy, hightea FROM food_db WHERE cardno = ? AND date = ?', [who.cardno, me.day(2)])).map((m) => [Number(m.spicy), m.hightea]);
  await book(me, 'Raj Prasad');
  await me.pick(2);
  await me.press('Mumukshus');
  await phone(me, MUMUKSHU, hetal.phone);
  await me.see(new RegExp(hetal.name));
  await pickFrom(me, 'Regular', 'Non Spicy');
  await pickFrom(me, { text: 'None', below: 'Hightea' }, 'Coffee');
  await bookNow(me);
  await me.see('Booking Successful');
  await me.tap('OK');
  assert.deepEqual(await drinks(hetal), [[0, 'COFFEE']]);

  // The day stays chosen for the next person.
  await me.reach('Guest', { up: true });
  await me.tap('Guest');
  await phone(me, GUEST, tara.phone);
  await me.see(/Tara Guest/);
  await pickFrom(me, 'Regular', 'Non Spicy');
  await pickFrom(me, { text: 'None', below: 'Hightea' }, 'Tea');
  await bookNow(me);
  await me.see('Rs 300');
  await me.tap('Pay now');
  await me.until('the meals to be booked', async () => (await drinks(tara)).length === 1);
  assert.deepEqual(await drinks(tara), [[0, 'TEA']]);
});

/** A line of a meal filter. The iPhone cannot read this list, so there the line is tapped by its place, counted from the last one. */
async function filter(me, name, fromLast, title, line) {
  // Taking a filter off makes the iPhone's list jump down, past the row of filters, so it is brought back first.
  await me.swipe('50%,40%', '50%,75%');
  await me.wait(1500);
  await me.tap(name);
  await me.wait(1200); // the list is still sliding up
  if (me.ios) await me.steps({ tapOn: { point: `8%,${Math.round(93.3 - 3.2 * fromLast)}%` } });
  else {
    await me.see(title);
    await me.steps({ tapOn: { text: `(?-i)${line}` } }); // with its capital: the cards behind the list say "dinner"
  }
  await me.wait(800);
}

flow('Raj Prasad: each filter is taken off again with its cross', {
  as: 'mira',
  before: async ({ db, world, day }) => {
    for (const n of [1, 2])
      await db("INSERT INTO food_db (id, cardno, date, breakfast, lunch, dinner, spicy, hightea, updatedBy, createdAt, updatedAt) VALUES (?, ?, ?, 1, 1, 1, ?, 'TEA', 'USER', NOW(), NOW())",
        [`e2e-meal-${n}`, world.people.mira.cardno, day(n), n === 2 ? 0 : 1]);
  }
}, async (me) => {
  await bookings(me, 'Raj Prasad');
  await me.see(/JAN 13.*breakfast/, /JAN 14.*breakfast/);
  await me.tap('Date');
  await me.tap(me.ios ? 'Cancel' : /cancel/i);
  await me.see('Date', /JAN 14.*breakfast/);
  await me.tap('Date');
  // The iPhone has a wheel that stands on the 11th: a tap two lines down turns it to the 13th.
  if (me.ios) await me.steps({ tapOn: { point: '45%,80%' } });
  else await me.tap({ text: /^13$/ });
  if (me.ios) await me.wait(1500);
  await me.tap(me.ios ? 'Confirm' : 'OK');
  await me.see(/JAN 13.*breakfast/);
  await me.gone(/JAN 14/);
  await me.picture('one day');
  await me.tapIcon('13th January 2027', me.ios ? 37 : 39);
  await me.see('Date', /JAN 14.*breakfast/);

  await filter(me, 'Meal Type', 0, /Filter meal/, 'Dinner');
  await me.gone(/JAN 13.*lunch/);
  await me.tapIcon('Dinner', me.ios ? 32 : 33);
  await me.see('Meal Type', /JAN 13.*lunch/);

  await filter(me, 'Spice Level', 0, /Filter spice/, 'Non Spicy');
  await me.see(/JAN 14/);
  await me.gone(/JAN 13/);
  await me.tapIcon('Non Spicy', me.ios ? 58 : 62);
  await me.see('Spice Level', /JAN 13/);

  await filter(me, 'Booked For', 0, /Filter/, 'Self');
  await me.see('Self', /JAN 13/);
  await me.tapIcon('Self', me.ios ? 71 : 76);
  await me.see('Booked For', /JAN 13/, /JAN 14/);
});

flow('A guest\'s stay takes an Adhyayan along, and the price opens to show what each guest pays', {}, async (me) => {
  const { tara } = me.world.people;
  const { adhyayan } = me.world.events;
  await book(me, 'Raj Sharan');
  await me.pick(12);
  await me.pick(14);
  await me.press('Guest');
  await phone(me, GUEST, tara.phone);
  await me.see(/Tara Guest/);
  await bookNow(me);
  await me.see('Add Ons');
  await me.reach('Raj Adhyayan Booking');
  await me.tapIcon('Raj Adhyayan Booking');
  await tapMiddle(me, 'Register');
  await me.tap('Unregister');
  await me.tap('Register');
  await me.see('Unregister');
  // An Adhyayan for nobody is not accepted.
  await me.press('Continue');
  await me.see('Please fill all the adhyayan booking fields');
  await me.tap(/^OK$/);
  await tapMiddle(me, { text: /^Select Guests, /, below: 'Raj Adhyayan Booking' });
  await me.wait(600);
  await me.tap(/Tara Guest/);
  await me.wait(600);
  await me.tap(/^Select \(1\)/);
  await me.wait(800);
  await me.press('Continue');
  await me.see('Review Booking');
  await openPrice(me, 'price per guest', 'Charges per Guest:', /Tara Guest/, /2 nights/);
  await payLater(me);
  const seat = await me.db('SELECT status FROM shibir_booking_db WHERE cardno = ? AND shibir_id = ?', [tara.cardno, adhyayan.id]);
  assert.equal(seat.length, 1);
  assert.equal((await me.db('SELECT 1 FROM room_booking WHERE cardno = ? AND checkin = ?', [tara.cardno, me.day(12)])).length, 1);
});

flow('Two Mumukshus\' stay: an Adhyayan is taken and left again, and the price opens to show each one', {}, async (me) => {
  const { dev, kishor } = me.world.people;
  const { adhyayan } = me.world.events;
  await book(me, 'Raj Sharan');
  await me.pick(12);
  await me.pick(14);
  await me.press('Mumukshus');
  await phone(me, MUMUKSHU, dev.phone);
  await me.see(/Dev Mehta/);
  await me.press("Add More Mumukshu's");
  await phone(me, { text: MUMUKSHU, below: 'Details for Mumukshu - 2' }, kishor.phone);
  await me.see(/Kishor Shah/);
  await bookNow(me);
  await me.see('Add Ons');
  await me.reach('Raj Adhyayan Booking');
  await me.tapIcon('Raj Adhyayan Booking');
  await tapMiddle(me, 'Register');
  await me.tap('Unregister');
  await me.see('Register');
  await me.press('Continue');
  await me.see('Review Booking');
  await openPrice(me, 'price per Mumukshu', 'Charges per Mumukshu:', /Dev Mehta/, /Kishor Shah/, /2 nights/);
  await payLater(me);
  assert.equal((await me.db('SELECT 1 FROM shibir_booking_db WHERE cardno IN (?) AND shibir_id = ?', [[dev.cardno, kishor.cardno], adhyayan.id])).length, 0);
  assert.equal((await me.db('SELECT 1 FROM room_booking WHERE cardno IN (?) AND checkin = ?', [[dev.cardno, kishor.cardno], me.day(12)])).length, 2);
});

flow('A shared Utsav link: a new guest with a car and a note is registered with all of it', { at: '/utsav/1' }, async (me) => {
  const { asha } = me.world.people;
  const { utsav } = me.world.events;
  await slow(me, utsav.name);
  await me.tap('Register now');
  await me.see('Book For');
  await me.tap('Guest');
  await number(me, GUEST, '5000009998');
  await me.see(/Guest not found/);
  await me.reach({ text: 'Guest Name', below: 'Guest Name' });
  await me.type({ text: 'Guest Name', below: 'Guest Name' }, 'Lata Test');
  await hideKeyboard(me);
  await pickFrom(me, 'Select Gender', 'Female');
  await pickFrom(me, 'Select Guest Type', 'Friend');
  await pickFrom(me, 'Select Package', 'Last Two Days');
  await pickFrom(me, { text: 'Select option', below: 'Will you be arriving in your own car?' }, 'Yes');
  await write(me, 'XX-XXX-XXXX', 'MH01AB1234', 'Enter Car Number');
  await pickFrom(me, { text: 'Select option', below: 'Would you like to volunteer?' }, 'Kitchen');
  await write(me, 'Enter details here...', 'Needs a lower berth', 'Any other details?', { last: true });
  await confirm(me);
  await me.see('Add Ons', utsav.name);
  await me.press('Continue');
  await me.see('Review Booking');
  await payLater(me);
  const made = await me.db('SELECT c.issuedto, b.arrival, b.carno, b.volunteer, b.other FROM utsav_booking b JOIN card_db c ON c.cardno = b.cardno WHERE b.utsavid = ? AND b.bookedBy = ?', [utsav.id, asha.cardno]);
  assert.deepEqual(made.map((x) => [x.issuedto, x.arrival, x.carno, x.volunteer, x.other]), [['Lata Test', 'yes', 'MH01AB1234', 'Kitchen', 'Needs a lower berth']]);
});

flow('A shared Utsav link: a Mumukshu\'s car, volunteering and note are kept', { at: '/utsav/1' }, async (me) => {
  const { dev } = me.world.people;
  const { utsav } = me.world.events;
  await slow(me, utsav.name);
  await me.tap('Register now');
  await me.see('Book For');
  await me.tap('Mumukshus');
  await number(me, MUMUKSHU, dev.phone);
  await me.see(/Dev Mehta/);
  await pickFrom(me, 'Select Package', 'Whole Utsav');
  await pickFrom(me, { text: 'Select option', below: 'Will you be arriving in your own car?' }, 'Yes');
  await write(me, 'XX-XXX-XXXX', 'GJ05CD5678', 'Enter Car Number');
  await pickFrom(me, { text: 'Select option', below: 'Would you like to volunteer?' }, 'Kitchen');
  await write(me, 'Enter details here...', 'Comes on the second day', 'Any other details?', { last: true });
  await confirm(me);
  await me.see('Add Ons', utsav.name);
  await me.press('Continue');
  await me.see('Review Booking');
  await payLater(me);
  const made = await me.db('SELECT arrival, carno, volunteer, other FROM utsav_booking WHERE utsavid = ? AND cardno = ?', [utsav.id, dev.cardno]);
  assert.deepEqual(made.map((x) => [x.arrival, x.carno, x.volunteer, x.other]), [['yes', 'GJ05CD5678', 'Kitchen', 'Comes on the second day']]);
});

flow('A shared Adhyayan link: a new guest is registered by name', { at: '/adhyayan/1' }, async (me) => {
  const { asha } = me.world.people;
  const { adhyayan } = me.world.events;
  await slow(me, adhyayan.name);
  await me.tap('Register now');
  await me.see('Book For');
  await me.tap('Guest');
  await number(me, GUEST, '5000009997');
  await me.see(/Guest not found/);
  await me.reach({ text: 'Guest Name', below: 'Guest Name' });
  await me.type({ text: 'Guest Name', below: 'Guest Name' }, 'Om Test');
  await hideKeyboard(me);
  await pickFrom(me, 'Select Gender', 'Male');
  await pickFrom(me, 'Select Guest Type', 'Family');
  await confirm(me);
  await me.see('Add Ons', adhyayan.name);
  await me.press('Continue');
  await me.see('Review Booking');
  await payLater(me);
  const made = await me.db('SELECT c.issuedto, c.gender FROM shibir_booking_db b JOIN card_db c ON c.cardno = b.cardno WHERE b.shibir_id = ? AND b.bookedBy = ?', [adhyayan.id, asha.cardno]);
  assert.ok(made.some((x) => x.issuedto === 'Om Test' && x.gender === 'M'), JSON.stringify(made));
});

flow('A support ticket that could not be sent stays written, and goes the second time', { expected: /network|support|Failed/i }, async (me) => {
  const { asha } = me.world.people;
  await ready(me);
  await me.press('Support');
  await me.press('Select Service');
  await me.tap('Other');
  await me.wait(800);
  await me.type(/Please provide detailed information/, 'The lift is stuck');
  await me.tap('Describe the issue');
  await me.network('down', { match: 'support' });
  await me.press('Submit Ticket');
  await me.see('Error');
  await me.picture('not sent');
  await me.tap(/^OK$/);
  await me.network('up');
  await me.press('Submit Ticket');
  await me.see(/submitted successfully/);
  await me.tap(/^OK$/);
  const rows = await me.db("SELECT 1 FROM support_tickets WHERE issued_by = ? AND issue = 'The lift is stuck'", [asha.cardno]);
  assert.equal(rows.length, 1);
});
