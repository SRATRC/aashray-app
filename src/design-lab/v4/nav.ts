// One guard for every lab navigation (push, replace, back). A fast double tap sends two
// presses; without a guard the second one pushes the same page again, or lands on the next
// page's button as it slides in (Choose dates, then Continue).
//
// Rule: once a navigation goes through, every other one is ignored until WINDOW ms have passed.
// The lock is one module-level timestamp, shared by every caller, so it also catches the
// second tap that falls through to the new page. It is time-based, not event-based, on purpose:
// focus and transitionEnd events differ between the iOS and Android stacks, native sheets and
// tabs, and a missed event would leave every button dead. A timestamp cannot get stuck.
// Always call these, never `router.push` directly, in lab screens.
import { router, type Href } from 'expo-router';

export const NAV_WINDOW = 600;
let lockedUntil = 0;

/** True for the first call; false for calls inside the window. Taking it locks the others. */
function take(): boolean {
  const t = Date.now();
  if (t < lockedUntil) return false;
  lockedUntil = t + NAV_WINDOW;
  return true;
}

export const nav = {
  push: (href: Href) => {
    if (take()) router.push(href);
  },
  replace: (href: Href) => {
    if (take()) router.replace(href);
  },
  back: () => {
    if (take()) router.back();
  },
  /**
   * Takes the lock with no navigation, for a press that puts another button under the finger
   * (Book's Next turns into Review in the same place). True when the press may go ahead.
   */
  hold: () => take(),
  /**
   * A navigation no tap started (a payment that ends): it always goes, and it takes the lock,
   * so a tap that lands on the next page in the same moment is ignored.
   */
  land: (href: Href) => {
    lockedUntil = Date.now() + NAV_WINDOW;
    router.replace(href);
  },
  /**
   * Closes the sheet on top, then replaces the page under it (Pay later → the result). One
   * lock for both, so the page under the sheet is never shown on its own. True when it went.
   */
  finish: (href: Href) => {
    if (!take()) return false;
    router.dismiss();
    router.replace(href);
    return true;
  },
  /**
   * S7: a redirect no tap started (book/flat → the Book tab): like `land`, it always goes and
   * takes the lock, but it pops back to `href` when it is under this page, so the stack never
   * holds the tabs twice.
   */
  landTo: (href: Href) => {
    lockedUntil = Date.now() + NAV_WINDOW;
    router.dismissTo(href);
  },
  /** S7: a push for a press that already took the lock with `hold()`. */
  pushHeld: (href: Href) => router.push(href),
  /** Pops back to `href` if it is in the stack (a tab under a result), else replaces with it. */
  dismissTo: (href: Href) => {
    if (take()) router.dismissTo(href);
  },
  /** S10a-2: switches to a sibling tab from inside the tabs (dismissTo does nothing there). */
  tab: (href: Href) => {
    if (take()) router.navigate(href);
  },
  /** Not guarded: it only asks. */
  canGoBack: () => router.canGoBack(),
};

/** The same guard as a hook, for components. The object never changes. */
export const useNav = () => nav;
