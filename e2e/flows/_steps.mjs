// Steps several tests share.
import { fileURLToPath } from 'node:url';

/** Waits until the home page has drawn. A busy machine can take longer than me.tab() waits. */
export const ready = (me) => me.steps({ extendedWaitUntil: { visible: { text: 'Quick Access' }, timeout: 60000 } });

/** Waits longer than me.see() does, for the first screen after a start or a link on a busy machine. */
export const slow = (me, text) => me.steps({ extendedWaitUntil: { visible: { text: `(?s)(.*, )?${text}(, .*)?` }, timeout: 60000 } });

/** Opens Book Now on one of its pages: Raj Adhyayan, Raj Sharan, Raj Prasad, Raj Pravas, Raj Utsav or Flat. */
export async function book(me, page) {
  await me.tab('Book Now');
  await me.see(/(Raj \w+|Flat) Booking/);
  if (page === 'Raj Adhyayan') return me.see('Raj Adhyayan Booking');
  if (/Utsav|Flat|Pravas/.test(page)) await me.swipe('90%,16%', '20%,16%');
  await me.tap(page);
  await me.see(`${page} Booking`);
}

/** Opens Bookings on one of its pages. */
export async function bookings(me, page) {
  await me.tab('Bookings');
  if (page === 'Raj Adhyayan') return me.see('Raj Adhyayan Booking');
  if (/Utsav|Pravas/.test(page)) await me.swipe('90%,16%', '20%,16%');
  await me.tap(page);
  await me.see(`${page} Booking`);
}

/** Chooses from a list that slides up. `field` is what the field shows now. */
export async function choose(me, field, ...options) {
  await tapMiddle(me, field);
  for (const o of options) await me.tap(o);
  if (options.length > 1) await me.tap(/^(Done|Confirm|Apply|Select \()/);
}

/** Puts the keyboard away. */
export const hideKeyboard = (me) => me.done();

const pattern = (t) => (t instanceof RegExp ? `(?s).*(${t.source}).*` : `(?s)(.*, )?${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(, .*)?`);

/**
 * Brings this to the middle of the screen and taps it. Use it instead of me.press() for anything that can end up low in
 * the middle: the round QR button stands above the bottom bar and takes the tap. Takes a text or { text, below }.
 */
export async function tapMiddle(me, target) {
  const { text, below } = typeof target === 'string' || target instanceof RegExp ? { text: target } : target;
  const element = { text: pattern(text), ...(below && { below: { text: pattern(below) } }) };
  const find = (direction) => ({ scrollUntilVisible: { element, direction, visibilityPercentage: 100, speed: 60, timeout: 25000 } });
  // Find it, lift it, and go back up for it if that pushed it off the top.
  await me.steps(find('DOWN'), { swipe: { start: '8%,65%', end: '8%,45%', duration: 900 } }, find('UP'));
  await me.tap(target);
}

/** Pays on the payment screen, which must ask for this amount. */
export async function pay(me, amount, button = 'Pay Now') {
  await me.tap(button);
  await me.see(`Rs ${amount}`);
  await me.tap('Pay now');
  await me.see('Booking Confirmed');
}

/** The Android test phone starts with no photos. */
export const givePhotos = (me) => (me.ios ? undefined : me.steps({ addMedia: [fileURLToPath(new URL('../../src/assets/images/icon.png', import.meta.url))] }));

/** Picks a photo with the phone's own picker, which has its own buttons on each phone. `open` is what brings the picker up. */
export async function choosePhoto(me, open) {
  await open();
  await me.wait(5000); // the picker draws late
  if (me.ios) {
    await me.steps({ tapOn: { point: '16%,40%' } });
    await me.wait(2000);
    return me.steps({ tapOn: { point: '90%,92%' } });
  }
  await me.steps({ tapOn: { text: 'Photo taken on.*', index: 0 } });
  await me.wait(1500);
  await me.steps({ runFlow: { when: { visible: 'Done' }, commands: [{ tapOn: 'Done' }] } });
  await me.tap('CROP');
}
