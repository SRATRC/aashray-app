// Words for the page of an Adhyayan booking where a room, meals and a ride can be added.
import { ready, tapMiddle } from './_steps.mjs';

/** Opens the "Book For" box of the first Adhyayan and chooses who it is for. */
export async function adhyayanFor(me, who) {
  const { name } = me.world.events.adhyayan;
  await ready(me);
  await me.tab('Book Now');
  await me.see('Raj Adhyayan Booking', name);
  await me.tap({ text: 'Register Now', below: name });
  await me.see('Book For');
  await me.tap(who);
}

/** Types a phone number, then taps plain words to put the number pad away. */
export async function number(me, field, value) {
  await me.tap(field);
  await me.wait(1500); // the box moves when the keyboard opens
  await me.steps({ inputText: value });
  await me.tap(/^Phone Number/);
  await me.wait(1000);
}

// An empty floor box has the same words as its title, and a comma after them.
export const FLOOR = /^Select Floor Type, /;

/** Picks one line from the list that slides up, for the field showing these words under this heading. */
export async function one(me, group, field, option) {
  await tapMiddle(me, { text: field, below: group });
  await me.tap(option);
  await me.wait(800);
}

/** Ticks one person in a row's list of people. */
export async function who(me, group, name) {
  await tapMiddle(me, { text: /Select (Mumukshus|Guests)/, below: group });
  await me.wait(600);
  await me.tap(name);
  await me.wait(600);
  await me.tap(/^Select \(1\)/);
  await me.wait(800);
}

/** A meal row starts with all three meals: takes these out. */
export async function without(me, group, ...names) {
  await tapMiddle(me, { text: /^Breakfast, Lunch, Dinner/, below: group });
  await me.wait(600);
  for (const n of names) await me.tap(me.ios ? { text: new RegExp(`^${n}, `) } : { text: new RegExp(`^${n}$`), index: 1 });
  await me.wait(600);
  await me.tap(new RegExp(`Select \\(${3 - names.length}\\)`));
  await me.wait(800);
}

/** The phone's own date box: keeps the date it opens with, or leaves it. */
export async function dateBox(me, field, answer) {
  await tapMiddle(me, field);
  const keep = me.ios ? 'Confirm' : 'OK';
  const leave = me.ios ? 'Cancel' : /cancel/i;
  await me.tap(answer === 'keep' ? keep : leave);
  await me.gone(keep);
}

export const remove = async (me, gone) => {
  await tapMiddle(me, 'Remove');
  await me.gone(gone);
};
