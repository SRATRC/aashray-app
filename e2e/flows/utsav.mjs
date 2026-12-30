// Raj Utsav: registering with a package, the waiting list, the page a shared link opens, cancelling and feedback.
import { assert, flow } from '../lib/flow.mjs';
import { book, bookings, hideKeyboard, pay, ready, slow, tapMiddle } from './_steps.mjs';

const mumukshuPhone = /Enter Mumukshu's Phone Number/;
const guestPhone = /Enter Guest Phone Number/;

const joined = ({ db }, cardno, utsav) =>
  db('SELECT bookingid, status, bookedBy, arrival, carno, volunteer, other FROM utsav_booking WHERE cardno = ? AND utsavid = ?', [cardno, utsav]);
const owed = ({ db }, ...cardnos) =>
  db(
    "SELECT b.cardno, b.status, t.amount, t.status paid FROM utsav_booking b JOIN transactions t ON t.bookingid = b.bookingid WHERE t.category = 'utsav' AND b.cardno IN (?) ORDER BY t.amount",
    [cardnos]
  );
const amounts = (rows) => rows.map((x) => Number(x.amount));

/** Opens the "Book For" page of one Utsav in the list. */
async function register(me, name, far = false) {
  await ready(me);
  await book(me, 'Raj Utsav');
  if (far) await me.steps({ scrollUntilVisible: { element: { text: `(?s)(.*, )?${name}(, .*)?` }, direction: 'DOWN', speed: 60, timeout: 90000, centerElement: true } });
  await me.tap({ text: 'Register Now', below: name });
  await me.see('Book For');
}

async function choose(me, field, option) {
  await me.press(field);
  await me.tap(option);
  await me.wait(800);
}

/** Fills the questions every person is asked. */
async function fill(me, { pack = 'Whole Utsav', car, job = 'Unable to Volunteer' }) {
  await choose(me, 'Select Package', pack);
  await choose(me, { text: 'Select option', below: 'Will you be arriving in your own car?' }, car ? 'Yes' : 'No');
  if (car) {
    await me.press('XX-XXX-XXXX');
    await me.steps({ inputText: car });
    // Words that do nothing put the keyboard away. The back key would close the page.
    await me.tap('Would you like to volunteer?');
    await me.wait(800);
  }
  await choose(me, { text: 'Select option', below: 'Would you like to volunteer?' }, job);
}

async function phone(me, field, number) {
  await me.press(field);
  await me.wait(1500);
  await me.steps({ inputText: number });
  // A tap on plain words puts the number pad away.
  await me.tap(/^Phone Number/);
  await me.wait(1000);
}

flow('Raj Utsav: registers yourself with a car and a volunteer choice, and pays', {}, async (me) => {
  const { asha } = me.world.people;
  const { utsav } = me.world.events;
  await ready(me);
  await book(me, 'Raj Utsav');
  await me.see(utsav.name, /Research Centre/);
  await me.picture('list');
  await me.tap({ text: 'Register Now', below: utsav.name });
  await me.see('Book For');
  // The cross closes the page again.
  await me.tapIcon(utsav.name, 91);
  await me.gone('Book For');
  await me.tap({ text: 'Register Now', below: utsav.name });
  await fill(me, { car: 'MH01', job: 'Kitchen' });
  // Half a car number is not accepted.
  await me.press('Continue');
  await me.see('Book For');
  // The iPhone does not show a filled box's text to the test, so the box is found by its title.
  if (me.ios) await me.tap({ below: 'Enter Car Number', index: 0 });
  else await me.press('MH01');
  await me.steps({ inputText: 'AB1234' });
  await me.tap('Would you like to volunteer?');
  await me.wait(800);
  await me.press('Enter details here...');
  await me.steps({ inputText: 'Arriving by night' });
  await me.tap('Would you like to volunteer?');
  await me.wait(800);
  await me.press('Continue');
  await me.see('Add Ons', utsav.name, 'Whole Utsav', 'Kitchen');
  await me.picture('add-ons');
  await me.press('Continue');
  await me.see('Review Booking');
  await pay(me, 4000);
  const [row] = await joined(me, asha.cardno, utsav.id);
  assert.deepEqual([row.status, row.arrival, row.carno, row.volunteer, row.other], ['confirmed', 'yes', 'MH01AB1234', 'Kitchen', 'Arriving by night']);
  assert.deepEqual(amounts(await owed(me, asha.cardno)), [4000]);
  const meals = await me.db('SELECT date FROM food_db WHERE cardno = ? AND date BETWEEN ? AND ?', [asha.cardno, me.day(utsav.from), me.day(utsav.to)]);
  assert.equal(meals.length, 5);
  await me.tap('View Booking Details');
  await bookings(me, 'Raj Utsav');
  await me.see(new RegExp(utsav.name));
  await me.picture('in my bookings');
});

flow('Raj Utsav: two Mumukshus with different packages, and the payment fails', {}, async (me) => {
  const { mira } = me.world.people;
  const { utsav } = me.world.events;
  const { dev } = me.world.people;
  await register(me, utsav.name);
  await me.tap('Mumukshus');
  await phone(me, mumukshuPhone, dev.phone);
  await me.see(new RegExp(dev.name));
  await fill(me, { pack: 'Last Two Days' });
  await me.press("Add More Mumukshu's");
  await me.reach('Details for Mumukshu - 2');
  await phone(me, { text: mumukshuPhone, below: 'Details for Mumukshu - 2' }, mira.phone);
  await me.see(new RegExp(mira.name));
  await fill(me, { car: 'GJ05CD5678', job: 'Samadhi Sthal' });
  await me.press('Continue');
  await me.see('Add Ons');
  await me.press('Continue');
  await me.see('Review Booking');
  await me.tap('Pay Now');
  await me.see('Rs 5800');
  await me.tap('Fail payment');
  await me.see(/Payment Failed/i);
  const rows = await owed(me, dev.cardno, mira.cardno);
  assert.deepEqual(rows.map((x) => [x.cardno, x.status, Number(x.amount)]), [[dev.cardno, 'pending', 1800], [mira.cardno, 'pending', 4000]]);
  assert.ok(rows.every((x) => x.paid !== 'completed'));
  await me.press('Try Again');
  await me.see(/Pending Payments/, /5,?800/);
});

flow('Raj Utsav: registers a known guest and a new one, and pays for both', {}, async (me) => {
  const { asha, tara } = me.world.people;
  const { utsav } = me.world.events;
  await register(me, utsav.name);
  await me.tap('Guest');
  await phone(me, guestPhone, tara.phone);
  await me.see(new RegExp(tara.name));
  await fill(me, {});
  await me.press('Add More Guests');
  await me.reach('Details for Guest - 2');
  await phone(me, { text: guestPhone, below: 'Details for Guest - 2' }, '5000009999');
  await me.see(/Guest not found/);
  await me.reach({ text: 'Guest Name', below: 'Guest Name' });
  await me.type({ text: 'Guest Name', below: 'Guest Name' }, 'Kavi Test');
  await hideKeyboard(me);
  await choose(me, 'Select Gender', 'Male');
  await choose(me, 'Select Guest Type', 'Friend');
  await fill(me, { pack: 'Last Two Days' });
  await me.press('Continue');
  await me.see('Add Ons');
  await me.press('Continue');
  await me.see('Review Booking');
  await pay(me, 5800);
  const made = await me.db(
    'SELECT c.issuedto, b.status, t.amount, t.status paid FROM utsav_booking b JOIN card_db c ON c.cardno = b.cardno JOIN transactions t ON t.bookingid = b.bookingid WHERE b.utsavid = ? AND b.bookedBy = ? ORDER BY c.issuedto',
    [utsav.id, asha.cardno]
  );
  assert.deepEqual(made.map((x) => [x.issuedto, x.status, Number(x.amount), x.paid]), [['Kavi Test', 'confirmed', 1800, 'completed'], [tara.name, 'confirmed', 4000, 'completed']]);
});

flow('Raj Utsav: a full one goes on the waiting list without asking for money', { known: 'the review page asks for the full price with Pay Now; tapping it books a waiting list place, takes no money, and the page just stays there with no message' }, async (me) => {
  const { asha } = me.world.people;
  const { utsavFull } = me.world.events;
  await register(me, utsavFull.name, true);
  await fill(me, {});
  await me.press('Continue');
  await me.see('Add Ons');
  await me.press('Continue');
  await me.see('Review Booking');
  await me.gone('Pay Now');
  await me.press(/^Confirm( Booking)?$/);
  await me.see(/Booking Confirmed|Request Received/);
  assert.deepEqual((await joined(me, asha.cardno, utsavFull.id)).map((x) => x.status), ['waiting']);
  assert.equal((await owed(me, asha.cardno)).length, 0, 'the waiting list was charged');
});

flow('Raj Utsav: someone on the waiting list can leave it', { as: 'jinal' }, async (me) => {
  const { jinal } = me.world.people;
  const { utsavFull } = me.world.events;
  await ready(me);
  await bookings(me, 'Raj Utsav');
  await me.tap(new RegExp(utsavFull.name));
  await me.see(/waiting/i);
  await me.picture('waiting booking');
  await me.press('Cancel Booking');
  await me.see('Are you sure you want to cancel this event booking?');
  await me.tap('Yes, Cancel');
  await me.until('the place to be given up', async () => (await joined(me, jinal.cardno, utsavFull.id))[0].status === 'cancelled');
  await me.gone('Cancel Booking');
});

flow('Raj Utsav: cancels a paid one, and no money or credit comes back', { as: 'hetal' }, async (me) => {
  const { hetal } = me.world.people;
  const { utsav } = me.world.events;
  await ready(me);
  await bookings(me, 'Raj Utsav');
  await me.tap(new RegExp(utsav.name));
  await me.see(/4000/);
  await me.picture('booking opened');
  await me.press('Cancel Booking');
  await me.tap('Yes, Cancel');
  await me.until('the place to be given up', async () => (await joined(me, hetal.cardno, utsav.id))[0].status === 'cancelled');
  await me.see(/cancelled/i);
  // A member who cancels a paid one gets no money and no credit back. The payment stays on record.
  const [{ credits }] = await me.db('SELECT credits FROM card_db WHERE cardno = ?', [hetal.cardno]);
  assert.equal(Number((typeof credits === 'string' ? JSON.parse(credits) : credits)?.utsav || 0), 0);
  const [payment] = await me.db("SELECT status FROM transactions WHERE cardno = ? AND category = 'utsav'", [hetal.cardno]);
  assert.equal(payment.status, 'completed');
});

flow('Raj Utsav: the page from a shared link, its schedule, guidelines, contact and share', { at: '/utsav/1' }, async (me) => {
  const { utsav } = me.world.events;
  await slow(me, utsav.name);
  await me.see(utsav.name, 'Accommodation available at venue', 'Spots available');
  await me.picture('detail page');
  // The share button has no name: it sits at the top right, level with the back arrow.
  await me.steps({ tapOn: { point: '91%,9%' } });
  await me.wait(1500);
  if (!me.ios) await me.back();
  // The iPhone's share sheet has no close button: a tap outside it puts it away.
  else await me.tap('dismiss popup');
  await me.reach('Last Two Days');
  await me.see('Whole Utsav', '₹4000', '₹1800');
  await tapMiddle(me, /Timings will be shared/);
  await me.see('Daily Schedule', 'Morning Prayers', 'Cultural Program');
  await me.picture('daily schedule');
  await me.tapIcon('Daily Schedule', 91);
  await tapMiddle(me, /Discipline and conduct rules/);
  await me.see('Utsav Guidelines', /Maintain silence/);
  await me.picture('guidelines');
  await me.tapIcon('Utsav Guidelines', 91);
  await tapMiddle(me, /Get help with your booking/);
  await me.see(/Contact/);
  await me.back();
  await me.see(utsav.name);
  await me.tap('Register now');
  await me.see('Book For');
  await fill(me, {});
  // This page's own form has Confirm where the list's form has Continue.
  await me.press('Confirm');
  await me.see('Add Ons', utsav.name);
});

flow('Raj Utsav: a full one says so on its own page', { at: '/utsav/2', known: 'a full Utsav that is still open shows "Spots available" and "Register now", because the server does not tell the page how many places are left' }, async (me) => {
  const { utsavFull } = me.world.events;
  await slow(me, utsavFull.name);
  await me.see('Waitlist only', 'Join waitlist');
});

flow('Raj Utsav: one that does not exist says so, and can be tried again', { at: '/utsav/999', expected: /404|400|Failed to fetch|Utsav not found|API call failed/i }, async (me) => {
  await slow(me, 'Try again');
  await me.picture('not found');
  await me.tap('Try again');
  await me.see('Try again');
});

flow('Raj Utsav: feedback is not offered once its 8 days are over', { as: 'sonal', known: 'on the ninth day the booking still shows "Give Feedback", and the form then answers "Access Denied"', expected: /400|feedback/i }, async (me) => {
  await ready(me);
  await bookings(me, 'Raj Utsav');
  await me.tap(new RegExp(me.world.events.utsavPast.name));
  await me.see('Package:');
  await me.gone('Give Feedback');
});

flow('Raj Utsav: feedback for a past one, leaving early and then answering', { as: 'sonal' }, async (me) => {
  const { sonal } = me.world.people;
  const { utsavPast } = me.world.events;
  // Six days ago, so that the 8 days for feedback are still running.
  await me.db('UPDATE utsav_db SET start_date = ? WHERE id = ?', [me.day(-6), utsavPast.id]);
  const openForm = async () => {
    await me.press('Give Feedback');
    await me.see('1 / 6');
  };
  await ready(me);
  await bookings(me, 'Raj Utsav');
  await me.tap(new RegExp(utsavPast.name));
  await openForm();
  await me.picture('first question');
  // The cross asks before it throws the answers away. It has no name.
  const cross = { tapOn: { point: '92%,9%' } };
  await me.steps(cross);
  await me.see('Exit Feedback?');
  await me.tap('Cancel');
  await me.see('1 / 6');
  await me.steps(cross);
  await me.tap('Exit');
  await openForm();
  for (const [n, stars] of ['5', '4', '3', '2'].entries()) {
    await me.see(`${n + 1} / 6`);
    await me.tap(stars);
    await me.tap('Continue');
  }
  await me.see('5 / 6');
  await me.type('Write freely…', 'The music');
  await hideKeyboard(me);
  await me.tap('Continue');
  await me.see('6 / 6');
  await me.type('Every thought counts…', 'More shade');
  await hideKeyboard(me);
  await me.tap('Submit');
  await me.see('Thank you.');
  const said = await me.db(
    'SELECT a.question_id, a.answer FROM utsav_feedback_answers a JOIN utsav_feedback f ON f.id = a.feedback_id WHERE f.cardno = ? ORDER BY a.id',
    [sonal.cardno]
  );
  assert.deepEqual(
    said.slice(0, 5).map((x) => String(x.answer).replace(/"/g, '').trim()),
    ['5', '4', '3', '2', 'The music']
  );
  await me.tap('Tap to continue');
  await me.gone('Give Feedback');
});

flow('Raj Utsav: the list fails to load, tries again, and nothing booked is said plainly', { expected: /network|utsav|Event/i }, async (me) => {
  await ready(me);
  await me.network('down', { match: 'utsav' });
  await me.tab('Book Now');
  await me.swipe('90%,16%', '20%,16%');
  await me.tap('Raj Utsav');
  await me.see('Try Again');
  await me.picture('list did not load');
  await me.tab('Bookings');
  await me.swipe('90%,16%', '20%,16%');
  await me.tap('Raj Utsav');
  await me.see(/Unable to load Event Bookings/);
  await me.picture('bookings did not load');
  await me.network('up');
  await me.tap('Try Again');
  await me.see(/RSVP is missing/);
  await me.picture('nothing booked');
  await me.tab('Book Now');
  await me.tap('Try Again');
  await me.see(me.world.events.utsav.name);
});
