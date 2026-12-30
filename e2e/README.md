# Checks for the member app

Before you push, run one command:

```
npm run check
```

It looks at what you changed and runs only what that can affect:

| You changed | What runs |
| --- | --- |
| Text files or docs | Nothing on the phones |
| One button or function | Every test that uses it, on an iPhone and an Android phone |
| A shared part, such as the calendar | Every test that uses that part |
| Packages, settings, colours for the whole app | The app is built again, then every test |

`git push` is refused until that has passed for the code you push. The first run builds both apps (about 15 minutes). After that only the JavaScript is swapped, which takes about a minute.

| Command | What it does |
| --- | --- |
| `npm run check -- --plan` | Says what would run, and why |
| `npm run check -- wifi` | Runs the tests with this word in their name |
| `npm run check -- --looks-right` | Accepts screens that look different on purpose |
| `npm run check -- --untested` | Lists the buttons and functions no test has ever used |
| `npm run check:lint` | Lint and types only |
| `npm run check:addresses` | Checks that every address the app calls exists in the backend |
| `npm run check:push` | Says whether the last commit may be pushed. `git push` asks this by itself |
| `npm run speed` | Races this code against the version in the stores, on phones slowed down to cheap ones |

Every picture is compared with the same screen on the main branch, or from the last time the test passed. When a card moved or a colour changed, both pictures are put next to each other with a red frame, and the push waits until someone says that is right (`--looks-right`). Clocks, countdowns and where a scroll happened to stop do not count. A screen that is drawn far more often than before is reported the same way.

After a failure, `e2e/.out/failures` has a picture of the screen, every step with its time, what was on the screen in words, and the backend's log.

A push also tells GitHub that the phones passed. Without that, GitHub does not let the pull request be merged, so `git push --no-verify` is fine for unfinished work and useless for skipping the tests.

A test that passes also saves what the app asked the server, in `e2e/requests`. The backend's own checks send those requests again, for this version and for older ones that members still have. So a backend change cannot break an app that is already on people's phones.

## Speed

`npm run speed` is needed when the version number in `app.config.js` changes, which means a new version goes to the stores. It takes 25 to 45 minutes. It opens every main screen as a member with years of bookings, and measures from inside the app how long each tap takes to answer and how much each scroll stutters. What may have become slower is measured again, many times, so a busy moment of the Mac is not blamed on the code. It fails when something you can feel got slower. The steps are in `e2e/speed/steps.mjs`, the numbers of the last run in `e2e/.out/speed`.

It cannot say how the app feels in a hand. Before a release, try the TestFlight version on a real phone: pay once with a real card, and see that a notification arrives.

## What you need

A Mac with Xcode and one iPhone simulator, Android Studio with one emulator, [Maestro](https://maestro.dev), MySQL (`brew install mysql`), and `aashray-backend` next to this folder (or `AASHRAY_BACKEND=/path`). The checks use a private copy of the backend with made-up people. They never touch a real server, real payments or real messages.

## Writing a test

Tests are in `e2e/flows`. A test does what a member does, then checks the database and the messages.

```js
flow('Pays for a stay', { as: 'asha' }, async (me) => {
  await book(me, 'Raj Sharan');
  await me.pick(2);                 // the day after tomorrow
  await me.pick(4);
  await me.press('Book Now');
  await me.tap('Continue');
  await pay(me, 1400);
  const [stay] = await me.db('SELECT status FROM room_booking WHERE …');
  assert.equal(stay.status, 'pending checkin');
});
```

People, rooms and events are in the backend's `e2e/world.mjs`. Every test starts with that world as new, on 12 January 2027 at 10:00 in India.

| Word | What it does |
| --- | --- |
| `tap(x)`, `tapTwice(x)`, `press(x)` | Taps; `press` scrolls to it first |
| `see(a, b)`, `gone(a)` | Waits until these are on the screen, or are not |
| `reach(x)` | Scrolls to it |
| `type(field, text)`, `clear(field)`, `done()` | Types, empties, puts the keyboard away |
| `tab('Bookings')`, `pick(3)`, `tapIcon('Raj Prasad Booking')` | A page of the bottom bar, a day in the calendar, the nameless icon at the end of a row |
| `back()`, `swipe(from, to)`, `pull()`, `restart()` | Goes back, swipes, refreshes, closes and starts the app |
| `picture('review')` | Keeps a picture. It is compared with the one from before |
| `db(sql, values)`, `sent()`, `until(what, check)` | The database, the messages sent, waiting for either |
| `network('down' / 'slow' / 'hang' / 'up')`, `later({ hours: 25 })`, `jobs()` | A bad connection, a later time, the scheduled jobs |
| `api(method, path, body)` | Someone else's app, or a staff member |

What to look for: `'Paid'` is exactly that text, `/paid/` is any text with it in, `{ id: /day_2027/ }` is a test id, `{ text: 'Cancel', below: 'Food' }` narrows it.

To try steps on a phone while you write, use `node e2e/play.mjs ios` or `android`. The first lines of that file say how.
