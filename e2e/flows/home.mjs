// The home page and what opens from it: WiFi, menu, maintenance, contact numbers, support, links and the QR code.
import { assert, flow } from '../lib/flow.mjs';
import { ready } from './_steps.mjs';

// The app reads a menu date as midnight in London, so a phone west of London shows it a day early.
const west = new Date().getTimezoneOffset() > 0;

async function open(me, tile) {
  await ready(me);
  await me.press(tile);
}

const permanent = ({ db }, cardno) => db('SELECT username, status FROM permanent_wifi_codes WHERE cardno = ? ORDER BY id', [cardno]);
// The round add button has no name. It sits in the bottom right corner.
const add = (me) => me.steps({ tapOn: { point: '89%,94%' } });
// The iPhone sees the box's title and its grey hint as the same words, so the box is the lower of the two.
const place = (me) => (me.ios ? { text: 'Place where work is needed', below: 'Place where work is needed' } : 'Place where work is needed');

const temporary = ({ db }, cardno) => db("SELECT password FROM wifi_pwd WHERE cardno = ?", [cardno]);

flow('Home: WiFi gives one temporary code, and a permanent one is asked for and approved', { as: 'chirag' }, async (me) => {
  const { chirag } = me.world.people;
  await open(me, 'Wifi');
  await me.see('WiFi Passwords', 'No Permanent Code Yet');
  await me.reach('No Temporary Codes Yet');
  await me.press('Generate New Code');
  await me.see('WIFI-1000', '1/1 codes generated');
  await me.picture('temporary code');
  // Only the copy mark beside the code copies it, and it has no name.
  await me.tapIcon('WIFI-1000', 88);
  await me.see('WiFi code copied to clipboard');
  // One is the limit, so this button does nothing now.
  await me.press('Generate WiFi Code');
  await me.see('1/1 codes generated');
  assert.equal((await temporary(me, chirag.cardno)).length, 1);
  await me.swipe('50%,35%', '50%,85%');
  await me.press('Request Permanent Code');
  await me.see('Pending Review', /being reviewed/);
  const [asked] = await permanent(me, chirag.cardno);
  assert.equal(asked.status, 'pending');
  assert.match(asked.username, /^chirag.*0117ph$/);
  // Staff approve it, and the member pulls to see the code.
  await me.db("UPDATE permanent_wifi_codes SET status = 'approved', code = 'PERM-77', ssid = 'Aashray', reviewed_at = NOW() WHERE cardno = ?", [chirag.cardno]);
  await me.pull();
  await me.see('PERM-77');
  await me.tap('PERM-77');
  await me.see('WiFi code copied to clipboard');
  await me.tap(new RegExp(asked.username));
  await me.see('Username copied to clipboard');
  await me.tap(/Aashray$/);
  await me.see('SSID copied to clipboard');
});

flow('Home: WiFi refuses a temporary code before check-in, and a rejected request can be sent again', { expected: /not checked in|404|wifi/i }, async (me) => {
  const { asha } = me.world.people;
  await open(me, 'Wifi');
  await me.reach('No Temporary Codes Yet');
  await me.press('Generate New Code');
  await me.see(/not checked in/i);
  await me.picture('not checked in');
  assert.equal((await temporary(me, asha.cardno)).length, 0);
  await me.swipe('50%,35%', '50%,85%');
  await me.press('Request Permanent Code');
  await me.see('Pending Review');
  await me.db("UPDATE permanent_wifi_codes SET status = 'rejected', admin_comments = 'Ask at the office', reviewed_at = NOW() WHERE cardno = ?", [asha.cardno]);
  await me.pull();
  await me.see('Rejected', /was rejected/, /Ask at the office/);
  await me.picture('rejected');
  await me.press('Request New Code');
  await me.until('the second request', async () => (await permanent(me, asha.cardno)).length === 2);
  assert.deepEqual((await permanent(me, asha.cardno)).map((x) => x.status), ['rejected', 'pending']);
});

flow('Home: a Seva Kutir member resets a WiFi code, adds a laptop and reads the guide', { as: 'mira' }, async (me) => {
  const { mira } = me.world.people;
  await open(me, 'Wifi');
  await me.see('PERM-1');
  await me.gone('Temporary WiFi Codes');
  // The help mark has no name.
  await me.tapIcon('Permanent WiFi Code', 92);
  await me.see('WiFi Instructions', 'Setup Guides', 'Mumukshus');
  await me.picture('guide');
  await me.tap('Permanent Residents');
  await me.reach(/Full Tutorial Playlist/);
  await me.see(/Request a new password/, /Troubleshooting/);
  await me.swipe('50%,35%', '50%,90%');
  await me.swipe('50%,35%', '50%,90%');
  await me.tapIcon('WiFi Instructions', 7);
  await me.gone('WiFi Instructions');
  await me.press('Reset');
  await me.see('Reset WiFi Code');
  await me.tap('Cancel');
  assert.deepEqual((await permanent(me, mira.cardno)).map((x) => x.status), ['approved']);
  await me.press('Reset');
  await me.tap({ text: 'Reset', below: /Are you sure/ });
  await me.see('Reset Processing', /being reset/);
  await me.picture('being reset');
  await me.press('Request New Code');
  await me.see('Which device will be using this code?');
  await me.tap('Laptop');
  await me.until('the laptop request', async () => (await permanent(me, mira.cardno)).length === 2);
  const rows = await permanent(me, mira.cardno);
  assert.deepEqual(rows.map((x) => x.status), ['reset', 'pending']);
  assert.match(rows[1].username, /pc$/);
});

flow('Home: WiFi says when it cannot load, and a pull brings it back', { expected: /network|wifi/i }, async (me) => {
  await ready(me);
  await me.network('down', { match: 'wifi' });
  await me.press('Wifi');
  await me.see(/Failed to load|An Error Occurred/);
  await me.picture('did not load');
  await me.network('up');
  await me.pull();
  await me.see('No Permanent Code Yet');
});

flow('Home: the menu shows each day under its own name', { time: '23:00', known: west ? 'on a phone west of London (a member in America) every menu date is shown one day early, so tomorrow is headed Today' : undefined }, async (me) => {
  await me.db("UPDATE menu SET lunch = 'Undhiyu for today' WHERE date = ?", [me.day(0)]);
  await open(me, 'Menu');
  await me.see('Today', 'Tomorrow');
  await me.see({ text: 'Undhiyu for today', below: 'Today' });
  await me.see({ text: 'Tomorrow', below: 'Undhiyu for today' });
});

flow('Home: the menu fails to load, tries again, moves through days, and says when there is none', { expected: /network|menu/i }, async (me) => {
  await ready(me);
  await me.network('down', { match: 'menu' });
  await me.press('Menu');
  await me.see('Unable to load menu');
  await me.picture('did not load');
  await me.network('up');
  await me.tap('Try Again');
  await me.see('Today', /Poha, Chai/);
  await me.reach(/Friday|Saturday/);
  await me.db('DELETE FROM menu');
  await me.restart('/menu');
  await me.see('No menu available');
  await me.picture('no menu');
});

flow('Home: a new maintenance request for every department, from a member who has none', { as: 'vikram' }, async (me) => {
  const { vikram } = me.world.people;
  await me.db('DELETE FROM maintenance_db WHERE requested_by = ?', [vikram.cardno]);
  await open(me, 'Maintenance');
  await me.see('You dont have any maintenance requests yet');
  await me.picture('none yet');
  for (const [n, department] of ['Electrical', 'House Keeping', 'Maintenance'].entries()) {
    await add(me);
    await me.see('Maintenance Request', new RegExp(vikram.name));
    // With a field empty the button does nothing.
    await me.press('Submit');
    await me.see('Maintenance Request');
    await me.press('Select Department');
    await me.tap({ text: department, below: /Select|Department/ });
    await me.wait(800);
    await me.type('Work Description', `Job ${n + 1}`);
    await me.tap('Detail of Work');
    await me.type(place(me), 'Room 21A');
    await me.tap('Detail of Work');
    await me.press('Submit');
    await me.until('the request', async () => (await me.db('SELECT 1 FROM maintenance_db WHERE requested_by = ?', [vikram.cardno])).length === n + 1);
    await me.gone('Place where work is needed');
  }
  const made = await me.db('SELECT department, work_detail, area_of_work, status FROM maintenance_db WHERE requested_by = ? ORDER BY work_detail', [vikram.cardno]);
  assert.deepEqual(
    made.map((x) => [x.department.toLowerCase(), x.work_detail, x.area_of_work, x.status]),
    [['electrical', 'Job 1', 'Room 21A', 'open'], ['housekeeping', 'Job 2', 'Room 21A', 'open'], ['maintenance', 'Job 3', 'Room 21A', 'open']]
  );
  await me.see('No more bookings at the moment');
});

flow('Home: maintenance requests are filtered, and opened to read', { as: 'vikram' }, async (me) => {
  const { vikram } = me.world.people;
  await me.db("UPDATE maintenance_db SET status = 'closed' WHERE requested_by = ? AND department = 'Electrical'", [vikram.cardno]);
  await open(me, 'Maintenance');
  // The chips and the cards use the same words, so these look for the chips' words with their capitals only.
  await me.see('Maintenance History', 'in progress');
  await me.tap('Closed');
  await me.gone('in progress');
  await me.tap(/Maintenance ID/);
  await me.see(/Fan is not working/, /Electrical/);
  await me.picture('closed one opened');
  await me.tap('Open');
  await me.gone('in progress', /Fan is not working/);
  await me.tap(/Maintenance ID/);
  await me.see(/Please clean the room/);
  await me.tap('All');
  await me.see('in progress');
});

const REFUSED = { expected: /not checked in|400|maintenance/i };
async function fillAndSend(me) {
  await me.press('Select Department');
  await me.tap('Electrical');
  await me.wait(800);
  await me.type('Work Description', 'Fan');
  await me.tap('Detail of Work');
  await me.type(place(me), 'Hall');
  await me.tap('Detail of Work');
  await me.press('Submit');
}

flow('Home: maintenance refuses someone who is not checked in, and the form can be closed', REFUSED, async (me) => {
  const rows = async () => (await me.db('SELECT 1 FROM maintenance_db WHERE requested_by = ?', [me.world.people.asha.cardno])).length;
  const before = await rows();
  await open(me, 'Maintenance');
  await add(me);
  await me.see('Maintenance Request');
  // The cross closes the form and forgets it.
  await me.tapIcon('Maintenance Request', 7);
  await me.gone('Maintenance Request');
  await add(me);
  await fillAndSend(me);
  // The iPhone never shows the reason: that is the next test.
  if (!me.ios) await me.see('You are not checked in');
  await me.wait(2000);
  assert.equal(await rows(), before);
  await me.picture('not checked in');
});

flow(
  'Home: the maintenance form on the iPhone says why it refused',
  { ...REFUSED, only: 'ios', known: 'on an iPhone, when the server refuses a maintenance request, no message appears: the form just stays as it was' },
  async (me) => {
    await open(me, 'Maintenance');
    await add(me);
    await fillAndSend(me);
    await me.see('You are not checked in');
  }
);

flow('Home: a support ticket for every service, after the empty and too short ones are refused', {}, async (me) => {
  const { asha } = me.world.people;
  await open(me, 'Support');
  await me.press('Submit Ticket');
  await me.see('Please fill all fields');
  await me.tap(/^OK$/);
  await me.press('Select Service');
  await me.tap('Booking Related Issues');
  await me.wait(800);
  await me.type(/Please provide detailed information/, 'Help');
  await me.tap('Describe the issue');
  await me.press('Submit Ticket');
  await me.see('Please provide more details about your issue');
  await me.tap(/^OK$/);
  // Leaving with something written asks first.
  await me.tapIcon('Support Ticket', 7);
  await me.see('Discard');
  await me.tap('Cancel');
  await me.see('Support Ticket');
  await me.tapIcon('Support Ticket', 7);
  await me.tap('Discard');
  const services = ['Booking Related Issues', 'Payment Related Issues', 'WiFi Related Issues', 'Other'];
  for (const [n, service] of services.entries()) {
    await me.press('Support');
    await me.press('Select Service');
    await me.tap(service);
    await me.wait(800);
    await me.type(/Please provide detailed information/, `Something is wrong ${n + 1}`);
    await me.tap('Describe the issue');
    await me.press('Submit Ticket');
    await me.see(/submitted successfully/);
    await me.tap(/^OK$/);
  }
  const rows = await me.db("SELECT service, issue FROM support_tickets WHERE issued_by = ? AND issue LIKE 'Something is wrong%' ORDER BY issue", [asha.cardno]);
  assert.deepEqual(rows.map((x) => [x.service, x.issue]), ['booking', 'payment', 'wifi', 'other'].map((s, n) => [s, `Something is wrong ${n + 1}`]));
});

flow('Home: a contact number is copied by holding it, and the other links are there', {}, async (me) => {
  await ready(me);
  await me.reach('Sparsh');
  await me.see('Satshrut', 'Smilestones', 'Youtube', 'VV Insta', 'RC Global', 'LinkedIn', 'Sparsh');
  await me.restart('/contactInfo');
  await me.see('Contact Information', /Research Centre Office/);
  await me.picture('contact numbers');
  // One run: the message lasts four seconds and can be gone before a second look.
  await me.steps(
    // Maestro holds for three seconds on Android, and the message is nearly gone by then: a swipe that goes nowhere holds for one.
    me.ios ? { longPressOn: { text: '(?s)Call Research Centre Office.*' } } : { swipe: { start: '50%,35%', end: '50%,35%', duration: 900 } },
    { extendedWaitUntil: { visible: '(?s).*Phone number copied to clipboard.*', timeout: 10000 } },
  );
});

flow('Home: the round button shows your QR code and card number', {}, async (me) => {
  const { asha } = me.world.people;
  await ready(me);
  // The round button has no name. It stands above the middle of the bottom bar.
  const button = { tapOn: { point: me.ios ? '50%,90%' : '50%,91%' } };
  await me.steps(button);
  await me.see(asha.name, new RegExp(`Card ID: ${asha.cardno}`));
  await me.picture('qr code');
  if (me.ios) await me.steps({ tapOn: { point: '50%,92%' } }); // the cross under the code
  else await me.back();
  await me.gone(/Card ID:/);
});
