// Steps several tests share.

/** Opens Book Now on one of its pages: Raj Adhyayan, Raj Sharan, Raj Prasad, Raj Pravas, Raj Utsav or Flat. */
export async function book(me, page) {
  await me.tab('Book Now');
  if (page === 'Raj Adhyayan') return me.see('Raj Adhyayan Booking');
  if (/Utsav|Flat/.test(page) || (!me.ios && /Pravas/.test(page))) await me.swipe('90%,16%', '20%,16%');
  await me.tap(page);
  await me.see(`${page} Booking`);
}

/** Opens Bookings on one of its pages. */
export async function bookings(me, page) {
  await me.tab('Bookings');
  if (page === 'Raj Adhyayan') return me.see('Raj Adhyayan Booking');
  if (/Utsav/.test(page) || (!me.ios && /Pravas/.test(page))) await me.swipe('90%,16%', '20%,16%');
  await me.tap(page);
  await me.see(`${page} Booking`);
}

/** Chooses from a list that slides up. `field` is what the field shows now. */
export async function choose(me, field, ...options) {
  await me.press(field);
  for (const o of options) await me.tap(o);
  if (options.length > 1) await me.tap(/^(Done|Confirm|Apply|Select \()/);
}

/** Puts the keyboard away. On Android me.done() can fail, when what adb prints about the keyboard is too long for it. */
export const hideKeyboard = (me) => (me.ios ? me.done() : me.steps({ pressKey: 'Enter' }));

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
