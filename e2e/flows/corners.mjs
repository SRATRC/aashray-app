// The corners: every date and time inside an add-on, past events, filters taken off, pages pulled down, and real links.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { assert, flow } from '../lib/flow.mjs';
import { APP_ID } from '../lib/phones.mjs';
import { adhyayanFor, dateBox, number, one, who } from './_addons.mjs';
import { bookings, hideKeyboard, ready, slow, tapMiddle } from './_steps.mjs';

/** An empty box shows its title again, so the box is the lower of the two. */
const box = (title) => ({ text: title, below: title });

/** Opens the add-on in this row. */
async function add(me, row) {
  await me.reach(row);
  await me.tapIcon(row);
}

/** One of a list of places. */
async function place(me, field, name) {
  await tapMiddle(me, field);
  await me.wait(600); // the list is still sliding up
  await me.press(name);
  await me.wait(800);
}

/** Opens both dates, leaves them once, and then keeps what they offer. A new first day clears the last day. */
async function dates(me, first, last, from, to) {
  await dateBox(me, { text: from, below: first }, 'leave');
  await me.see(from);
  await dateBox(me, { text: from, below: first }, 'keep');
  await dateBox(me, box(last), 'leave');
  await dateBox(me, box(last), 'keep');
  await me.see(to);
}

/** A whole car from the airport, for three. */
async function fullCar(me, under) {
  await tapMiddle(me, { text: 'Regular', below: under });
  await me.tap('Full Car');
  await tapMiddle(me, /please specify total people/);
  await me.type(/please specify total people/, '3');
  await (me.ios ? me.tap('Total People') : hideKeyboard(me));
  await place(me, 'Select Drop Location', 'Research Centre');
  await place(me, 'Select Pickup Location', 'Airport Terminal 1');
  await dateBox(me, box('Flight/Train Time'), 'leave');
  await dateBox(me, box('Flight/Train Time'), 'keep');
  await tapMiddle(me, 'Select any Luggage');
  await me.wait(600);
  await me.press('NONE');
  await me.wait(600);
  await me.tap(/^Select \(1\)/);
  await me.wait(800);
}

async function payLater(me) {
  await me.press('Continue');
  await me.see('Review Booking');
  await me.tap('Pay Later');
  await me.tap('I Understand, Proceed');
  await me.see('Request Received');
}

const booked = async ({ db }, cardno) => ({
  rooms: (await db("SELECT roomtype, nights, DATE_FORMAT(checkin, '%Y-%m-%d') day FROM room_booking WHERE cardno = ? AND checkin > '2027-01-20'", [cardno])).map((r) => [r.roomtype, r.nights, r.day]),
  meals: (await db("SELECT DATE_FORMAT(date, '%Y-%m-%d') day, spicy, hightea FROM food_db WHERE cardno = ? AND date > '2027-01-20' ORDER BY date", [cardno])).map((m) => [m.day, Number(m.spicy), m.hightea]),
  rides: (await db("SELECT DATE_FORMAT(date, '%Y-%m-%d') day, type, total_people, pickup_point, arrival_time FROM travel_db WHERE cardno = ? AND date > '2027-01-20'", [cardno])).map((t) => [t.day, t.type, Number(t.total_people), t.pickup_point, Boolean(t.arrival_time)])
});

flow('Add-ons: your own dates, floor and ride are changed, and the changed ones are booked', {}, async (me) => {
  const { asha } = me.world.people;
  await adhyayanFor(me, 'Self');
  await me.tap('Confirm');
  await me.see('Add Ons');

  await add(me, 'Raj Sharan Booking');
  await dates(me, 'Checkin Date', 'Checkout Date', '24th January 2027', '25th January 2027');
  await one(me, 'Checkout Date', /^Non AC/, 'AC');
  await one(me, 'Room Type', 'Any Floor', 'Only Ground Floor');
  await me.picture('room changed');

  await add(me, 'Raj Prasad Booking');
  await dates(me, 'Start Date', 'End Date', '24th January 2027', '24th January 2027');

  await add(me, 'Raj Pravas Booking');
  await dateBox(me, { text: '24th January 2027', below: 'Raj Pravas Booking' }, 'leave');
  await dateBox(me, { text: '24th January 2027', below: 'Raj Pravas Booking' }, 'keep');
  await fullCar(me, 'Raj Pravas Booking');
  await me.picture('ride changed');
  await payLater(me);

  const made = await booked(me, asha.cardno);
  assert.deepEqual(made.rooms, [['ac', 1, me.day(12)]]);
  assert.deepEqual(made.meals.map(([day]) => day), [me.day(12)]);
  assert.deepEqual(made.rides, [[me.day(12), 'Full Car', 3, 'Airport Terminal 1', true]]);
});

flow('Add-ons: a Mumukshu\'s dates and ride are changed, and the changed ones are booked', {}, async (me) => {
  const { dev } = me.world.people;
  await adhyayanFor(me, 'Mumukshus');
  await number(me, /Enter Mumukshu's Phone Number/, dev.phone);
  await me.see(/Dev Mehta/);
  await me.press('Confirm');
  await me.see('Add Ons');

  await add(me, 'Raj Sharan Booking');
  await dates(me, 'Checkin Date', 'Checkout Date', '24th January 2027', '25th January 2027');
  await who(me, 'Checkout Date', /Dev Mehta/);
  await one(me, 'Room Type', 'Any Floor', 'Only Ground Floor');

  await add(me, 'Raj Prasad Booking');
  await dates(me, 'Start Date', 'End Date', '24th January 2027', '24th January 2027');
  await who(me, 'End Date', /Dev Mehta/);
  await one(me, 'Spice Level', /^Regular/, 'Non Spicy');
  await one(me, 'Hightea', /^Tea/, 'Coffee');
  await me.picture('meals changed');

  await add(me, 'Raj Pravas Booking');
  await dateBox(me, { text: '24th January 2027', below: 'Raj Pravas Booking' }, 'leave');
  await who(me, 'Raj Pravas Booking', /Dev Mehta/);
  await fullCar(me, 'Raj Pravas Booking');
  await payLater(me);

  const made = await booked(me, dev.cardno);
  assert.deepEqual(made.rooms, [['nac', 1, me.day(12)]]);
  assert.deepEqual(made.meals, [[me.day(12), 0, 'COFFEE']]);
  assert.deepEqual(made.rides, [[me.day(12), 'Full Car', 3, 'Airport Terminal 1', true]]);
});

flow('Add-ons: a guest\'s dates are changed, and the changed ones are booked', {}, async (me) => {
  const { tara } = me.world.people;
  await adhyayanFor(me, 'Guest');
  await number(me, /Enter Guest Phone Number/, tara.phone);
  await me.see(/Tara Guest/);
  await me.press('Confirm');
  await me.see('Guest Booking Details', 'Add Ons');

  await add(me, 'Raj Sharan Booking');
  await dates(me, 'Checkin Date', 'Checkout Date', '24th January 2027', '25th January 2027');
  await who(me, 'Checkout Date', /Tara Guest/);
  await one(me, 'Room Type', 'Any Floor', 'Only Ground Floor');

  await add(me, 'Raj Prasad Booking');
  // A guest's last day cannot be the first day again, as it can for a member. The iPhone's date box allows it all the same.
  const last = me.ios ? 12 : 13;
  await dates(me, 'Start Date', 'End Date', '24th January 2027', me.ios ? '24th January 2027' : '25th January 2027');
  await who(me, 'End Date', /Tara Guest/);
  await one(me, 'Spice Level', /^Regular/, 'Non Spicy');
  await one(me, 'Hightea', /^Tea/, 'Coffee');
  await payLater(me);

  const made = await booked(me, tara.cardno);
  assert.deepEqual(made.rooms, [['nac', 1, me.day(12)]]);
  assert.deepEqual(made.meals, [12, 13].filter((n) => n <= last).map((n) => [me.day(n), 0, 'COFFEE']));
});

flow('Past Adhyayans and Utsavs are folded away, open with a tap and fold again', {
  as: 'sonal',
  before: async ({ db, world }) => {
    const { adhyayanPast, utsavPast } = world.events;
    await db('UPDATE shibir_db SET start_date = start_date - INTERVAL 30 DAY, end_date = end_date - INTERVAL 30 DAY WHERE id = ?', [adhyayanPast.id]);
    await db('UPDATE utsav_db SET start_date = start_date - INTERVAL 30 DAY, end_date = end_date - INTERVAL 30 DAY WHERE id = ?', [utsavPast.id]);
    await db('UPDATE utsav_packages_db SET start_date = start_date - INTERVAL 30 DAY, end_date = end_date - INTERVAL 30 DAY WHERE utsavid = ?', [utsavPast.id]);
  }
}, async (me) => {
  for (const [page, name] of [['Raj Adhyayan', me.world.events.adhyayanPast.name], ['Raj Utsav', me.world.events.utsavPast.name]]) {
    await bookings(me, page);
    await me.see(/View past bookings/);
    await me.gone(new RegExp(name));
    await me.tap(/View past bookings/);
    await me.see('Past Bookings', new RegExp(name));
    await me.picture(`${page} opened`);
    await me.tap('Hide old bookings');
    await me.gone(new RegExp(name));
    await me.tab('Home');
  }
});

flow('The pages of an Adhyayan and an Utsav show what staff changed when pulled down', { at: '/adhyayan/1' }, async (me) => {
  const { adhyayan, utsav } = me.world.events;
  await slow(me, adhyayan.name);
  await me.see('Pujya Test Speaker');
  await me.db("UPDATE shibir_db SET speaker = 'Pujya Second Speaker' WHERE id = ?", [adhyayan.id]);
  await me.wait(1000);
  await me.pull();
  await me.see('Pujya Second Speaker');
  await me.restart(`/utsav/${utsav.id}`);
  await slow(me, utsav.name);
  await me.db("UPDATE utsav_db SET name = 'Guru Purnima Mahotsav' WHERE id = ?", [utsav.id]);
  await me.wait(1000);
  await me.pull();
  await me.see('Guru Purnima Mahotsav');
});

/** Opens a link the way a message does. The phone may have the real app too, so on Android the link names this one. */
function open(me, url) {
  const adb = path.join(process.env.ANDROID_HOME || path.join(process.env.HOME, 'Library/Android/sdk'), 'platform-tools/adb');
  execFileSync(adb, ['-e', 'shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', url, '-p', APP_ID]);
}

// An iPhone gives a link to whichever of the two apps it likes, so only Android can be asked this.
flow('A link in a message opens its page, and a wrong one says so', { only: 'android' }, async (me) => {
  const { adhyayan, utsav } = me.world.events;
  await ready(me);
  open(me, `https://aashray.vitraagvigyaan.org/adhyayan/${adhyayan.id}`);
  await me.see(adhyayan.name, 'Pujya Test Speaker');
  await me.wait(1500);
  open(me, `aashray://utsav/${utsav.id}`);
  await me.see(utsav.name);
  await me.wait(1500);
  open(me, 'aashray://pendingPayments');
  await me.see('Pending Payments');
  await me.wait(1500);
  open(me, 'aashray://nowhere/at/all');
  await me.see(/Page Not Found/);
  await me.picture('wrong link');
  await me.tap(/Home/);
  await ready(me);
});
