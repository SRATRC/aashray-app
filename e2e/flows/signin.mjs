// Signing in and out, a new member's first day, links, and the notices about new versions.
import { assert, flow } from '../lib/flow.mjs';

/** The iPhone's number pad has no key that closes it. */
const closeKeys = (me) => (me.ios ? me.tap(/Sign in to continue/) : me.done());

/** Replaces what is in the field under this label. */
async function fill(me, label, text) {
  await me.tap({ below: label, index: 0 });
  await me.steps({ eraseText: 40 }, { inputText: text });
}

async function signIn(me, phone, password) {
  await fill(me, 'Phone Number', phone);
  await closeKeys(me);
  await fill(me, 'Password', password);
  await me.done();
  await me.tap('Sign In');
}

/** The test server's request recorder swallows uploaded files. A fresh world has no recorder. */
const stopRecording = (me) => fetch(`http://127.0.0.1:${me.ios ? 9001 : 9041}/reset`, { method: 'POST' });

const card = async (me, who) => (await me.db('SELECT * FROM card_db WHERE cardno = ?', [me.world.people[who].cardno]))[0];
const tempPassword = async (me) => (await me.sent()).whatsapp.find((m) => m.template === 'password_reset_app')?.text[0];

flow('Signing in: wrong entries, a forgotten password, then the temporary one', { as: null }, async (me) => {
  const { asha } = me.world.people;
  await me.see('Jai Sadgurudev\nVandan!');
  await me.picture('sign in');
  await me.tap('Forgot password?');
  await me.see('Please enter a valid phone number first');
  await me.tap('OK');

  await signIn(me, '5999999999', 'anything');
  await me.see('user not found');
  await me.tap('Forgot password?');
  await me.tap('Continue');
  await me.see('user not found');

  await signIn(me, asha.phone, 'wrong-password');
  await me.see('Incorrect Password', 'Sign In');

  await me.tap('Forgot password?');
  await me.see('Are you sure?');
  await me.tap('Cancel');
  await me.gone('Are you sure?');
  assert.equal(await tempPassword(me), undefined, 'Cancel still reset the password');
  await me.tap('Forgot password?');
  await me.tap('Continue');
  await me.see('Check Your Inbox', 'asha@example.invalid');
  await me.picture('temporary password sent');
  await me.tap('Got It');
  await me.gone('Check Your Inbox');
  const temporary = await me.until('the temporary password on WhatsApp', () => tempPassword(me));
  assert.ok((await me.sent()).email.some((e) => e.subject === 'Temporary Password'));

  await signIn(me, asha.phone, me.world.password);
  await me.see('Incorrect Password');
  await signIn(me, asha.phone, temporary);
  await me.see(/JSDV, Asha/);
});

flow('Stays signed in, survives a bad address, and logs out from Profile', {}, async (me) => {
  await me.restart();
  await me.see(/JSDV, Asha/);

  await me.restart('/no-such-page');
  await me.see('Oops! Page Not Found');
  await me.picture('page not found');
  await me.tap('Go to Home');
  await me.see(/JSDV, Asha/);
  await me.restart('/no-such-page');
  await me.tapIcon('Error', 10);
  await me.see(/JSDV, Asha/);

  await me.tab('Profile');
  await me.press('Logout');
  await me.see('Sign In');
  await me.restart('/wifi');
  await me.see('Sign In');
  await me.gone(/Temporary Code/);
  await signIn(me, me.world.people.asha.phone, me.world.password);
  await me.see(/JSDV, Asha|Wifi/);
});

flow('A new member logs out, comes back and adds a photo', { as: 'nisha' }, async (me) => {
  const { nisha } = me.world.people;
  await me.see('Step 1', 'Upload My Picture');
  await me.picture('photo step');
  await me.tap('Logout');
  await me.see('Sign In');
  await signIn(me, nisha.phone, me.world.password);
  await me.see('Upload My Picture');
  // The iPhone's photo picker shows nothing to the tests, so it is tapped by place. The Android test phone has no photos.
  if (!me.ios) return;

  const at = (point) => me.steps({ tapOn: { point } });
  const choosePhoto = async () => {
    await me.tap('Upload My Picture');
    await me.wait(5000); // the picker draws late
    await at('16%,40%');
    await me.wait(2000);
    await at('90%,92%');
  };
  await me.tap('Upload My Picture');
  await me.wait(5000); // the picker draws late
  await at('9%,11%');
  await me.see('Upload My Picture', 'Step 1');

  await stopRecording(me);
  await me.network('down', { match: 'profile/upload' });
  await choosePhoto();
  await me.see(/Upload failed/);
  assert.equal((await card(me, 'nisha')).pfp, null);
  await me.network('up');
  await choosePhoto();
  await me.see('Complete Your Profile');
  assert.match((await card(me, 'nisha')).pfp, /\.jpe?g$/);
  assert.equal((await me.sent()).uploads.length, 1);

  await me.press('Logout');
  await me.see('Sign In');
});

const withPhoto = ({ db, world }) => db('UPDATE card_db SET pfp = ? WHERE cardno = ?', ['http://localhost:9005/face.png', world.people.nisha.cardno]);

const list = (me, shows) => me.press(new RegExp(`${shows}, `));
const toTop = async (me) => {
  for (let i = 0; i < 2; i++) await me.swipe('97%,30%', '97%,90%');
};

flow('A new member sends an empty profile, then goes through every list', { as: 'nisha', before: withPhoto }, async (me) => {
  await me.press('Submit Profile Details');
  await me.see('Please enter a valid Pin / Postal Code', 'Country is required');
  await me.reach('Email is required', { up: true });
  await me.picture('profile with nothing filled');

  await toTop(me);
  await list(me, 'Female');
  await me.tap('Male');
  await list(me, 'Male');
  await me.tap('Female');
  await list(me, 'Select Government ID Type');
  await me.tap('Passport Number');
  await list(me, 'Passport Number');
  await me.tap('PAN Number');

  await list(me, 'Select Centre');
  await me.tap('Search Centres...');
  await me.steps({ inputText: 'zz' });
  await me.see('No Centres Found');
  await me.tap('Clear Search');
  await me.tap('Pune');

  // Changing the country must forget the state and city of the old one.
  await list(me, 'Select Country');
  await me.tap('United States of America');
  await list(me, 'Select State');
  await me.tap('Massachusetts');
  await list(me, 'Select City');
  await me.tap('Boston');
  await list(me, 'United States of America');
  await me.tap('India');
  await me.gone(/Boston/, /Massachusetts/);
  await list(me, 'Select State');
  await me.see('Gujarat');
  await me.tap('Maharashtra');
  await list(me, 'Select City');
  await me.see('Mumbai');
  await me.tap('Pune');
  assert.equal((await card(me, 'nisha')).city, null, 'saved without Submit');
});

const nearlyFilled = async (me) => {
  await withPhoto(me);
  await me.db("UPDATE card_db SET idType = 'PAN', center = 'Pune', country = 'India', state = 'Maharashtra', city = 'Pune' WHERE cardno = ?", [me.world.people.nisha.cardno]);
};

flow('A new member makes mistakes in the profile, fixes them and saves', { as: 'nisha', before: nearlyFilled }, async (me) => {
  await me.press('Enter Your Email ID');
  await me.steps({ inputText: 'nisha@' });
  await me.done();
  await me.see('Email is required');
  await me.press('Enter Your ID Number');
  await me.steps({ inputText: 'ABC' });
  await me.done();
  await me.see('Valid Government ID is required');
  await me.press('Enter Your Address');
  await me.steps({ inputText: '2 Test Lane' });
  await me.tap('Address & Centre');

  await me.press('Enter Your Pin Code');
  await me.steps({ inputText: '12' });
  await me.see('Please enter a valid Pin / Postal Code');
  await me.tap('City');
  await me.press('Submit Profile Details');
  await me.see('Submit Profile Details');
  assert.equal((await card(me, 'nisha')).email, null, 'a form with mistakes was saved');

  await me.press({ below: 'Pin Code', index: 0 });
  await me.steps({ eraseText: 8 }, { inputText: '411001' });
  await me.tap('City');
  await me.reach('Enter ID Number', { up: true });
  await fill(me, 'Enter ID Number', 'ABCDE1234F');
  await me.tap('Address & Centre');
  await me.reach('Email', { up: true });
  await fill(me, 'Email', 'nisha@example.invalid');
  await me.done();

  // The iPhone's date wheel stays open and takes swipes over it, so the date is chosen last.
  await toTop(me);
  await me.tap('Select Date of Birth');
  if (me.ios) await me.swipe('64%,69%', '64%,77%', 600);
  else await me.tap('OK');
  await me.gone('Select Date of Birth');
  for (let i = 0; i < 2; i++) await me.swipe('97%,85%', '97%,20%');
  await me.press('Submit Profile Details');
  await me.see(/JSDV, Nisha/);

  const saved = await card(me, 'nisha');
  assert.deepEqual(
    [saved.gender, saved.email, saved.idType, saved.idNo, saved.center, saved.address.trim(), saved.country, saved.state, saved.city, saved.pin],
    ['F', 'nisha@example.invalid', 'PAN', 'ABCDE1234F', 'Pune', '2 Test Lane', 'India', 'Maharashtra', 'Pune', '411001']
  );
  assert.ok(saved.dob && String(saved.dob) <= me.day(0), `birth date ${saved.dob}`);
  await me.until('the message about the changed profile', async () => (await me.sent()).whatsapp.some((m) => m.template === 'profile_updated'));
});

flow('A new member can load the list of centres again after a bad connection', {
  as: 'nisha',
  before: async (me) => {
    await withPhoto(me);
    await me.network('down', { match: 'location/centres' });
  },
  known: 'When the list of centres (or states, cities, countries) fails to load, the field says "No options available" and does nothing when tapped. The profile cannot be finished until the app is closed.'
}, async (me) => {
  await me.wait(10000); // the app tries four times before it gives up
  await me.reach(/No options available, /);
  await me.network('up');
  await me.tap(/No options available, /);
  await me.see('Retry');
  await me.tap('Retry');
  await me.see('Pune');
});

const release = (db, version, mandatory, minOs = null, notes = null) =>
  db('INSERT INTO updates (os, version, min_os, mandatory, releaseNotes, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, NOW(), NOW()), (?, ?, ?, ?, ?, NOW(), NOW())',
    ['ios', version, minOs, mandatory, notes, 'android', version, minOs, mandatory, notes]);

flow('A new version: offered, put off, then required, then out of reach of this phone', {
  before: ({ db }) => release(db, '90.0.0', 0, null, 'Faster booking')
}, async (me) => {
  await me.see('Update Available', 'Version 90.0.0', 'Faster booking', 'Update Now');
  await me.picture('optional update');
  await me.tap('Remind Me Later');
  await me.gone('Update Available');
  await me.restart();
  await me.see(/JSDV, Asha/);
  await me.wait(2000);
  await me.gone('Update Available');

  await me.db('UPDATE updates SET mandatory = 1 WHERE version = ?', ['90.0.0']);
  await me.restart();
  await me.see('A new version is required to continue using the app.');
  await me.gone('Remind Me Later');
  await me.picture('required update');
  if (me.ios) await me.swipe('50%,20%', '50%,90%');
  else await me.back();
  await me.wait(1000);
  await me.see('Update Now');

  await me.db('UPDATE updates SET min_os = ? WHERE version = ?', ['99', '90.0.0']);
  await me.restart();
  await me.see(/JSDV, Asha/);
  await me.tab('Profile');
  await me.see('Your phone can\'t get the newest version', /You can keep using this version\..*update your phone/);
  await me.gone('Update Now');
  await me.picture('phone too old');

  await release(me.db, '50.0.0', 0);
  await me.restart();
  await me.tab('Profile');
  await me.see(/Version 50\.0\.0 is the newest one your phone can install/, 'Update to 50.0.0');
});
