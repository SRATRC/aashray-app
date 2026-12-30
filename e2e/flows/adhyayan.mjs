// Raj Adhyayan: registering, paying, the waiting list, the page a shared link opens, cancelling and feedback.
import { assert, flow } from '../lib/flow.mjs';
import { bookings, hideKeyboard, ready, slow, tapMiddle } from './_steps.mjs';

const mumukshuPhone = /Enter Mumukshu's Phone Number/;
const guestPhone = /Enter Guest Phone Number/;

const seats = ({ db }, cardno, shibir) => db('SELECT bookingid, status, bookedBy FROM shibir_booking_db WHERE cardno = ? AND shibir_id = ?', [cardno, shibir]);
const charges = ({ db }, cardno) =>
  db('SELECT category, amount, status FROM transactions WHERE cardno = ? AND bookingid NOT LIKE \'e2e%\' ORDER BY category', [cardno]);
const total = (rows) => rows.reduce((sum, x) => sum + Number(x.amount), 0);

/** Opens the small "Book For" box of one Adhyayan in the list. */
async function register(me, name, button = 'Register Now', far = false) {
  // The home page, or the list itself when the test is on it already.
  await me.steps({ extendedWaitUntil: { visible: { text: 'Quick Access|Raj Adhyayan Booking' }, timeout: 60000 } });
  await me.tab('Book Now');
  await me.see('Raj Adhyayan Booking');
  // A card further down is brought to the middle, so that its button clears the bar.
  if (far) await me.steps({ scrollUntilVisible: { element: { text: `(?s)(.*, )?${name}(, .*)?` }, direction: 'DOWN', speed: 60, timeout: 90000, centerElement: true } });
  if (far) await me.steps({ runFlow: { when: { notVisible: { text: button, below: { text: name } } }, commands: [{ swipe: { start: '8%,70%', end: '8%,50%', duration: 900 } }] } });
  // On the iPhone a button low on a far card sits under the round QR button, so it is lifted first.
  if (far && me.ios) await tapMiddle(me, { text: button, below: name });
  else await me.tap({ text: button, below: name });
  await me.see('Book For');
}

async function phone(me, field, number) {
  // The box moves when the keyboard opens, so the typing waits for it to settle.
  await me.tap(field);
  await me.wait(1500);
  await me.steps({ inputText: number });
  // A tap on plain words in the box puts the number pad away. Enter does not, and it would cover the next field.
  await me.tap(/^Phone Number/);
  await me.wait(1000);
}

/** Pays on the review page. */
async function payNow(me, amount) {
  await me.press('Pay Now');
  await me.see(`Rs ${amount}`);
}

flow('Raj Adhyayan: registers and pays for yourself, with a room and meals added', {}, async (me) => {
  const { asha } = me.world.people;
  const { adhyayan } = me.world.events;
  await ready(me);
  await me.tab('Book Now');
  await me.see(adhyayan.name, 'Research Centre');
  await me.picture('list');
  await register(me, adhyayan.name);
  // The cross closes the box again.
  await me.tapIcon(adhyayan.name, 80);
  await me.gone('Book For');
  await register(me, adhyayan.name);
  await me.tap('Confirm');
  await me.see('Add Ons', adhyayan.name);
  await me.reach('Raj Sharan Booking');
  await me.tapIcon('Raj Sharan Booking');
  // The meal card opens out of sight, under the Continue bar, while the room card is still growing.
  if (me.ios) await me.swipe('8%,75%', '8%,35%');
  if (me.ios) await me.wait(1500);
  await me.reach('Raj Prasad Booking');
  await me.tapIcon('Raj Prasad Booking');
  await me.press('Continue');
  await me.see('Review Booking');
  await payNow(me, 1900);
  await me.tap('Pay now');
  await me.see('Booking Confirmed');
  assert.deepEqual((await seats(me, asha.cardno, adhyayan.id)).map((x) => x.status), ['confirmed']);
  const paid = await charges(me, asha.cardno);
  assert.equal(total(paid), 1900);
  assert.ok(paid.every((x) => x.status === 'completed'), JSON.stringify(paid));
  const meals = await me.db('SELECT date FROM food_db WHERE cardno = ? AND date BETWEEN ? AND ?', [asha.cardno, me.day(adhyayan.from), me.day(adhyayan.to)]);
  assert.equal(meals.length, 3);

  await me.tap('View Booking Details');
  await me.see(adhyayan.name);
  await me.picture('in my bookings');
});

flow('Raj Adhyayan: two Mumukshus for an out of town one skip the add-ons, and the payment fails', {}, async (me) => {
  const { hetal, mira } = me.world.people;
  const { adhyayanKolkata } = me.world.events;
  await register(me, adhyayanKolkata.name, 'Register Now', true);
  await me.tap('Mumukshus');
  await phone(me, mumukshuPhone, hetal.phone);
  await me.see(new RegExp(hetal.name));
  await me.press("Add More Mumukshu's");
  await me.reach('Details for Mumukshu - 2');
  await phone(me, { text: mumukshuPhone, below: 'Details for Mumukshu - 2' }, mira.phone);
  await me.see(new RegExp(mira.name));
  await me.press('Confirm');
  await me.see('Review Booking');
  await me.gone('Add Ons');
  await payNow(me, 600);
  await me.tap('Fail payment');
  await me.see(/Payment Failed/i);
  await me.picture('payment failed');
  for (const who of [hetal, mira]) assert.deepEqual((await seats(me, who.cardno, adhyayanKolkata.id)).map((x) => x.status), ['pending']);
  const owed = await me.db("SELECT t.status, t.amount FROM transactions t JOIN shibir_booking_db b ON b.bookingid = t.bookingid WHERE b.shibir_id = ? AND b.cardno IN (?, ?)", [adhyayanKolkata.id, hetal.cardno, mira.cardno]);
  assert.equal(total(owed), 600);
  assert.ok(owed.every((x) => x.status !== 'completed'));
  await me.press('Try Again');
  await me.see(/Pending Payments/, /600/);
});

flow('Raj Adhyayan: registers two guests, one of them new, and pays for both', {}, async (me) => {
  const { tara } = me.world.people;
  const { adhyayan } = me.world.events;
  await register(me, adhyayan.name);
  await me.tap('Guest');
  await phone(me, guestPhone, tara.phone);
  await me.see(new RegExp(tara.name));
  await me.press('Add More Guests');
  await me.reach('Details for Guest - 2');
  await phone(me, { text: guestPhone, below: 'Details for Guest - 2' }, '5000009999');
  await me.see(/Guest not found/);
  await me.reach({ text: 'Guest Name', below: 'Guest Name' });
  await me.type({ text: 'Guest Name', below: 'Guest Name' }, 'Kavi Test');
  await hideKeyboard(me);
  await me.press('Select Gender');
  await me.tap('Female');
  await me.press('Select Guest Type');
  await me.tap('Friend');
  // The box scrolls inside itself, and the iPhone reports Confirm as seen while it is still cut off below.
  if (me.ios) await me.swipe('50%,75%', '50%,30%');
  if (me.ios) await me.wait(1500);
  await me.tap('Confirm');
  await me.see('Add Ons');
  await me.press('Continue');
  await me.see('Review Booking');
  await payNow(me, 1000);
  await me.tap('Pay now');
  await me.see('Booking Confirmed');
  const made = await me.db("SELECT c.issuedto, b.status, t.amount, t.status paid FROM shibir_booking_db b JOIN card_db c ON c.cardno = b.cardno JOIN transactions t ON t.bookingid = b.bookingid WHERE b.shibir_id = ? AND b.bookedBy = ? ORDER BY c.issuedto", [adhyayan.id, me.world.people.asha.cardno]);
  assert.deepEqual(made.map((x) => [x.issuedto, x.status, Number(x.amount), x.paid]), [['Kavi Test', 'confirmed', 500, 'completed'], [tara.name, 'confirmed', 500, 'completed']]);
});

flow('Raj Adhyayan: a free one is confirmed without paying, and a full one goes on the waiting list', {}, async (me) => {
  const { asha } = me.world.people;
  const { adhyayanFree, adhyayanFull } = me.world.events;
  const confirm = async () => {
    await me.tap('Confirm');
    await me.see('Add Ons');
    await me.press('Continue');
    await me.see('Review Booking');
    await me.press(/^Confirm( Booking)?$/);
  };
  await register(me, adhyayanFree.name, 'Register Now', true);
  await confirm();
  // Nothing to pay, so the app says the request is in.
  await me.see(/Booking Confirmed|Request Received/);
  assert.deepEqual((await seats(me, asha.cardno, adhyayanFree.id)).map((x) => x.status), ['confirmed']);
  await me.tap('Return to Home');

  await register(me, adhyayanFull.name, 'Join Waitlist', true);
  await me.picture('waiting list box');
  await confirm();
  await me.see(/Booking Confirmed|Request Received/);
  assert.deepEqual((await seats(me, asha.cardno, adhyayanFull.id)).map((x) => x.status), ['waiting']);
  assert.equal((await charges(me, asha.cardno)).length, 0, 'a free or waiting booking was charged');
});

flow('Raj Adhyayan: cancels a paid one, and no money or credit comes back', { as: 'hetal' }, async (me) => {
  const { hetal } = me.world.people;
  const { adhyayan } = me.world.events;
  await ready(me);
  await bookings(me, 'Raj Adhyayan');
  await me.tap(new RegExp(adhyayan.name));
  await me.see(/Swadhyay Karta/, /₹ 500/);
  await me.picture('booking opened');
  await me.press('Cancel Booking');
  await me.see(/Are you sure you want to cancel this/);
  await me.tap('Yes, Cancel');
  await me.until('the seat to be given up', async () => (await seats(me, hetal.cardno, adhyayan.id))[0].status === 'cancelled');
  await me.see(/cancelled/i);
  // A member who cancels a paid one gets no money and no credit back. The payment stays on record.
  const [{ credits }] = await me.db('SELECT credits FROM card_db WHERE cardno = ?', [hetal.cardno]);
  assert.equal(Number((typeof credits === 'string' ? JSON.parse(credits) : credits)?.adhyayan || 0), 0);
  const [payment] = await me.db("SELECT status FROM transactions WHERE cardno = ? AND category = 'adhyayan'", [hetal.cardno]);
  assert.equal(payment.status, 'completed');
  await me.gone('Cancel Booking');
});

flow('Raj Adhyayan: the page from a shared link shows the details, shares, and registers', { at: '/adhyayan/1' }, async (me) => {
  const { adhyayan } = me.world.events;
  await slow(me, adhyayan.name);
  await me.see(adhyayan.name, 'Pujya Test Speaker', 'Accommodation available at venue', 'Spots available', '₹500');
  await me.picture('detail page');
  // The share button has no name: it sits at the top right, level with the back arrow.
  await me.steps({ tapOn: { point: '91%,9%' } });
  await me.wait(1500);
  if (!me.ios) await me.back();
  // The iPhone's share sheet has no close button: a tap outside it puts it away.
  else await me.tap('dismiss popup');
  await me.see(adhyayan.name);
  await me.reach(/Contact support/);
  await me.tap('Register now');
  await me.tap('Confirm');
  await me.see('Add Ons', adhyayan.name);
});

flow('Raj Adhyayan: a shared link does not show the details to someone signed out', { as: null }, async (me) => {
  await slow(me, 'Sign In');
  // Not openLink: the phone may have a second app that takes the same links, and then it asks which one.
  await me.restart('/adhyayan/1');
  await me.wait(1500);
  await me.see('Sign In');
  await me.gone(me.world.events.adhyayan.name);
});

flow('Raj Adhyayan: full one and missing one on their own pages', { at: '/adhyayan/3', expected: /404|400|Failed to fetch/i }, async (me) => {
  await slow(me, me.world.events.adhyayanFull.name);
  await me.see(me.world.events.adhyayanFull.name, 'Waitlist only', 'Join waitlist');
  await me.picture('full detail page');
  await me.restart('/adhyayan/999');
  await me.see('Try again');
  await me.picture('not found');
  await me.tap('Try again');
  await me.see('Try again');
});

flow('Raj Adhyayan: feedback for a past one, with empty questions and one step back', { as: 'sonal' }, async (me) => {
  const { sonal } = me.world.people;
  const { adhyayanPast } = me.world.events;
  await ready(me);
  await bookings(me, 'Raj Adhyayan');
  await me.tap(new RegExp(adhyayanPast.name));
  await me.press('Give Feedback');
  await me.see('1 / 8');
  await me.picture('first question');
  await me.tap('5');
  await me.tap('Continue');
  await me.see('2 / 8');
  await me.tap('4');
  await me.tap('Continue');
  await me.see('3 / 8');
  await me.tap('Skip');
  await me.see('4 / 8');
  await me.tap('Not Now');
  // One step back and forward again keeps what was chosen.
  // The back arrow has no name, and the phone's own back key leaves the whole form.
  await me.steps({ tapOn: { point: '8%,9%' } });
  await me.see('3 / 8');
  await me.tap('Skip');
  await me.see('4 / 8');
  await me.tap(/I.m In!/);
  await me.tap('Continue');
  await me.see('5 / 8');
  await me.type('Write freely…', 'The silence');
  await hideKeyboard(me);
  await me.tap('Continue');
  await me.see('6 / 8');
  await me.tap('Skip');
  await me.see('7 / 8');
  await me.tap('3');
  await me.tap('Continue');
  await me.see('8 / 8');
  await me.tap('2');
  await me.tap('Submit');
  await me.see('Thank you.');
  const [said] = await me.db('SELECT * FROM adhyayan_feedback WHERE cardno = ?', [sonal.cardno]);
  assert.deepEqual(
    [said.swadhay_karta_rating, said.personal_interaction_rating, said.food_rating, said.stay_rating, said.raj_adhyayan_interest, said.loved_most.trim()],
    [5, 4, 3, 2, 1, 'The silence']
  );
  await me.tap('Tap to continue');
  await me.gone('Thank you.');
});

flow('Raj Adhyayan: the list fails to load, tries again, and nothing booked is said plainly', { expected: /network|adhyayan/i }, async (me) => {
  await ready(me);
  await me.network('down', { match: 'adhyayan' });
  await me.tab('Book Now');
  await me.see(/Unable to load Adhyayans/);
  await me.picture('list did not load');
  await me.network('up');
  await me.tap('Try Again');
  await me.see(me.world.events.adhyayan.name);
  await me.tab('Bookings');
  await me.see(/Zero adhyayans/);
  await me.picture('nothing booked');
});
