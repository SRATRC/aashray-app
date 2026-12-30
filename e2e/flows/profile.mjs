// The Profile tab: details, credits, transactions, password and the QR page.
import { assert, flow } from '../lib/flow.mjs';
import { choosePhoto, givePhotos, hideKeyboard, ready } from './_steps.mjs';

const card = async ({ db, world }, who) => (await db('SELECT * FROM card_db WHERE cardno = ?', [world.people[who].cardno]))[0];

async function profile(me) {
  await ready(me);
  await me.tab('Profile');
}

async function choose(me, field, option) {
  await me.press(field);
  await me.tap(option);
  await me.wait(800);
}

/**
 * Goes into a filled box. Android finds it by what it shows. The iPhone does not show a box's text to the test,
 * so it is found by its title; there the database check at the end is what proves the words.
 */
async function box(me, title, now) {
  if (!me.ios) return me.press(now);
  await me.steps({ scrollUntilVisible: { element: { text: title }, direction: 'DOWN', centerElement: true, timeout: 25000 } });
  await me.tap({ below: title, index: 0 });
  await me.wait(1500); // letters erased before the keyboard is up are not erased
}

// The iPhone's keyboard has no close button that the test can use: a tap on the box's title puts it away.
const away = (me, title) => (me.ios ? me.tap(title) : me.steps('hideKeyboard'));

/** Replaces what a filled field shows. */
async function retype(me, title, now, next) {
  await box(me, title, now);
  await me.steps({ eraseText: 60 }, { inputText: next });
  await away(me, title);
}

flow('Profile: changes the details and saves them, after an empty name is refused', {}, async (me) => {
  await profile(me);
  await me.press('Profile Details');
  await me.see('Profile Details', ...(me.ios ? ['Name', 'Phone Number'] : ['Asha Mehta']));
  await me.picture('details');
  await box(me, 'Name', 'Asha Mehta');
  await me.steps({ eraseText: 60 });
  await away(me, 'Name');
  await me.reach('Name is required');
  await me.press('Update Profile');
  await me.see('Update Profile');
  assert.equal((await card(me, 'asha')).issuedto, 'Asha Mehta');
  await me.reach('Enter Your Name', { up: true });
  await me.tap('Enter Your Name');
  await me.steps({ inputText: 'Asha K Mehta' });
  await away(me, 'Name');
  await retype(me, 'Email', 'asha@example.invalid', 'asha.new@example.invalid');
  await choose(me, 'PAN Number', 'Passport Number');
  await retype(me, 'Enter ID Number', 'ABCDE1234F', 'Z1234567');
  await retype(me, 'Address', '1 Test Lane', '2 New Lane');
  await choose(me, 'Maharashtra', 'Gujarat');
  await choose(me, 'Select City', 'Ahmedabad');
  await retype(me, 'Pin Code', '400001', '380001');
  await me.press('Update Profile');
  await me.until('the new details', async () => (await card(me, 'asha')).pin === '380001');
  const saved = await card(me, 'asha');
  assert.deepEqual(
    [saved.issuedto, saved.email, saved.idType, saved.idNo, saved.address, saved.state, saved.city],
    ['Asha K Mehta', 'asha.new@example.invalid', 'PASSPORT', 'Z1234567', '2 New Lane', 'Gujarat', 'Ahmedabad']
  );
  // Saving goes back to the Profile tab, which shows the new name.
  await me.see(/Asha K Mehta/, 'Transaction History');
});

flow('Profile: shows the credits, explains them, and has a QR page', { as: 'pooja' }, async (me) => {
  await profile(me);
  await me.see('Available Credits', /5,?000/, /600/, /900/, /1,?500/);
  await me.picture('credits');
  // The information mark has no name.
  await me.tapIcon('Available Credits', 88);
  await me.see('About Credits', 'Credit Value', 'How to get Credits?');
  await me.picture('about credits');
  await me.press('Got it');
  await me.gone('About Credits');
  // No button in the app leads here; only a link does.
  await me.restart('/profile/qr');
  // The heading is drawn under the phone's clock, where it cannot be read, so this looks for the old page to leave.
  await me.gone('Available Credits');
  await me.wait(3000);
  await me.picture('qr page');
});

flow('Profile: no transactions, a list that does not load, then every kind of status and a second page', { expected: /network|transaction/i }, async (me) => {
  const { asha } = me.world.people;
  await me.db('DELETE FROM transactions WHERE cardno = ?', [asha.cardno]);
  await profile(me);
  await me.press('Transaction History');
  await me.see('No transactions at this moment!');
  await me.picture('none');
  await me.tapIcon('Transaction History', 7);
  const statuses = ['completed', 'captured', 'pending', 'cash pending', 'cash completed', 'cancelled', 'failed', 'authorized', 'credited'];
  const categories = ['room', 'flat', 'travel', 'adhyayan', 'utsav', 'breakfast', 'lunch', 'dinner', 'other'];
  // Newest first: the nine kinds, then nine older ones that only the second page holds.
  for (let i = 0; i < 18; i++) {
    await me.db(
      "INSERT INTO transactions (cardno, bookingid, category, amount, discount, description, status, updatedBy, createdAt, updatedAt) VALUES (?, ?, ?, ?, 0, '', ?, 'USER', ? - INTERVAL ? MINUTE, NOW())",
      [asha.cardno, `t${i}`, categories[i % 9], 100 + i, statuses[i % 9], `${me.day(0)} 04:30:00`, i + 1] // the page shows the time, so it is the same every run
    );
  }
  await me.network('down', { match: 'transactions' });
  await me.restart('/profile/transactions');
  await me.see(/Unable to load transactions/);
  await me.picture('did not load');
  await me.network('up');
  await me.press('Try Again');
  await me.see('Room', '₹100', 'Completed', 'Flat', 'Travel', 'Pending');
  await me.picture('list');
  for (const shown of ['cash pending', 'Cancelled', 'Failed', 'Authorized', 'Credited', '+₹108', '+₹117']) await me.reach(shown);
});

flow('Profile: the password is changed after the wrong tries, and the new one signs in', { expected: /incorrect|404|400/i }, async (me) => {
  const { asha } = me.world.people;
  const before = (await card(me, 'asha')).password;
  await profile(me);
  await me.press('Reset Password');
  await me.see('Current Password', 'Update');
  await me.tap('Cancel');
  await me.gone('Current Password');
  await me.press('Reset Password');
  await me.tap('Update');
  await me.see('All fields are required');
  const type = async (field, text) => {
    await me.tap(field);
    await me.wait(800);
    await me.steps({ inputText: text });
    // Words that do nothing put the keyboard away. The back key would close the box.
    await me.tap(/Choose a new, strong password/);
    await me.wait(800);
  };
  await type('Enter current password', 'wrong-one');
  await type('Enter new password', 'Newpass@123');
  await type('Confirm new password', 'Newpass@124');
  await me.tap('Update');
  await me.see('Passwords do not match');
  await me.tap('Cancel');
  await me.press('Reset Password');
  await type('Enter current password', 'wrong-one');
  await type('Enter new password', 'Newpass@123');
  await type('Confirm new password', 'Newpass@123');
  await me.tap('Update');
  await me.see(/incorrect password/i);
  assert.equal((await card(me, 'asha')).password, before);
  await me.tap('Cancel');
  await me.press('Reset Password');
  await type('Enter current password', me.world.password);
  await type('Enter new password', 'Newpass@123');
  await type('Confirm new password', 'Newpass@123');
  await me.tap('Update');
  // The box closes by itself. Its short notice is gone before a slow phone can read it.
  await me.until('the new password', async () => (await card(me, 'asha')).password !== before);
  await me.gone('Current Password');

  await me.press('Logout');
  await me.see('Sign In');
  const sign = async (label, text) => {
    await me.tap({ below: label, index: 0 });
    await me.steps({ eraseText: 40 }, { inputText: text });
  };
  await sign('Phone Number', asha.phone);
  if (me.ios) await me.tap(/Sign in to continue/);
  else await me.steps('hideKeyboard');
  await sign('Password', 'Newpass@123');
  await hideKeyboard(me);
  await me.tap('Sign In');
  await me.see('Quick Access');
});

/** The pencil on the picture has no name. */
const pencil = (me) => me.steps({ tapOn: { point: '63%,22%' } });

flow('Profile: a new picture that fails to upload is said, and the next try saves it', {}, async (me) => {
  const before = (await card(me, 'asha')).pfp;
  await givePhotos(me);
  await profile(me);
  await me.see('Available Credits');
  await me.network('down', { match: 'profile/upload' });
  await choosePhoto(me, () => pencil(me));
  await me.see(/Upload failed/);
  assert.equal((await card(me, 'asha')).pfp, before);
  await me.network('up');
  await choosePhoto(me, () => pencil(me));
  await me.until('the new picture', async () => (await card(me, 'asha')).pfp !== before);
  assert.match((await card(me, 'asha')).pfp, /\.(jpe?g|png)$/);
  assert.equal((await me.sent()).uploads.length, 1);
});
