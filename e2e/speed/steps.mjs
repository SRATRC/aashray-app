// What the speed check does in the app: every main screen, with a member who has a lot in every list.
// go = press without measuring, fill = type without measuring; everything else is measured. See e2e/app/meter.tsx.
// Each section starts by itself, so one of them can be measured again without the others.
const book = (chip) => [['tab', '/'], ['tab', '/book-now'], ['go', chip, 0, 1500]];
const mine = (chip) => [['tab', '/'], ['tab', '/bookings', 2000], ['tap', chip, 0, 1500]];

export const sections = (day) => ({
  Home: [['tab', '/'], ['still', 2000], ['scroll', 300, 6]],
  WiFi: [['open', '/wifi'], ['scroll', 300, 8], ['back']],
  Menu: [['open', '/menu'], ['scroll', 300, 10], ['back']],
  Repairs: [['open', '/maintenanceRequestList'], ['scroll', 400, 12], ['tap', 'Closed'], ['tap', 'All'], ['back']],
  Contacts: [['open', '/contactInfo'], ['scroll', 400, 10], ['back']],
  Support: [['open', '/support'], ['type', 'detailed information', 'The app is slow'], ['blur'], ['back']],
  'Unpaid bookings': [['open', '/pendingPayments', 2500], ['scroll', 400, 12], ['back']],
  Payments: [['open', '/profile/transactions', 2500], ['scroll', 400, 16], ['scroll', 1200, 12], ['back']],
  'Room form': [
    ...book('Raj Sharan'), ['until', 'One Day Visit'], ['tapId', `day_${day(6)}$`], ['tapId', `day_${day(8)}$`], ['scroll', 250, 4],
    ['tap', 'Mumukshus'], ['scroll', 250, 6], ['type', 'Phone', '5000000102'], ['tap', 'Add More.*'], ['tap', 'Add More.*'], ['type', 'Phone', '5000000113', 1], ['scroll', 250, 8],
    ['tap', 'Guest'], ['type', 'Guest Phone', '5000009999'], ['until', 'Guest Name'], ['type', 'Guest Name', 'Meera Shah'], ['blur']
  ],
  'Flat form': [...book('Flat'), ['go', 'Mumukshus'], ['scroll', 250, 8]],
  'Meals form': [...book('Raj Prasad'), ['go', 'Mumukshus'], ['go', 'Add More.*'], ['type', 'Phone', '5000000102'], ['scroll', 250, 8]],
  'Travel form': [...book('Raj Pravas'), ['go', 'Mumukshus'], ['type', 'Phone', '5000000102'], ['scroll', 250, 8]],
  'Adhyayan list': [...book('Raj Adhyayan'), ['scroll', 400, 12]],
  'Adhyayan page': [['open', '/adhyayan/1', 2500], ['scroll', 250, 8], ['tap', 'Register Now', 0, 1200], ['tap', 'Mumukshus'], ['tap', 'Add More.*'], ['type', 'Phone', '5000000102'], ['scroll', 250, 8], ['back']],
  'Utsav page': [['open', '/utsav/1', 2500], ['scroll', 300, 8], ['tap', 'Register Now', 0, 1200], ['tap', 'Mumukshus'], ['type', 'Phone', '5000000102'], ['scroll', 250, 8], ['back']],
  'My stays': [...mine('Raj Sharan'), ['scroll', 400, 16]],
  'My meals': [...mine('Raj Prasad'), ['scroll', 500, 16], ['tap', 'Lunch'], ['tap', 'Dinner', 1]],
  'My travel': [...mine('Raj Pravas'), ['scroll', 400, 16]],
  'My Adhyayan': [...mine('Raj Adhyayan'), ['scroll', 400, 10]],
  Profile: [['tab', '/profile'], ['scroll', 250, 6], ['open', '/profile/profileDetails', 2000], ['scroll', 300, 10], ['type', 'Address', '12 Main Street'], ['back']]
});

/** Asha with years of use behind her: 90 days of meals, 40 stays, 40 trips, 40 repairs, 30 Adhyayans, a flat, and everything they cost. */
export async function busyMember({ db, world, day }) {
  const { asha } = world.people;
  const rows = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const add = (table, columns, list) =>
    db(`INSERT INTO ${table} (${columns}, updatedBy, createdAt, updatedAt) VALUES ${list.map((r) => `(${r.map((x) => (x === null ? 'NULL' : typeof x === 'number' ? x : `'${x}'`)).join(',')}, 'USER', NOW(), NOW())`).join(',')}`);
  const id = (kind, i) => `e2e0${kind}000-0000-4000-8000-${String(i).padStart(12, '0')}`;
  await db("INSERT INTO flatdb (flatno, owner, updatedBy) VALUES (103, ?, 'USER')", [asha.cardno]);
  await add('food_db', 'id, cardno, date, breakfast, lunch, dinner, spicy', rows(90, (i) => [id(1, i), asha.cardno, day(i + 60), 1, 1, 1, 0]));
  await add('room_booking', 'bookingid, cardno, roomno, checkin, checkout, nights, roomtype, status, gender', rows(40, (i) => [id(2, i), asha.cardno, '19A', day(60 + i * 3), day(62 + i * 3), 2, 'nac', i % 5 ? 'pending checkin' : 'pending', 'F']));
  await add('travel_db', 'bookingid, cardno, date, pickup_point, drop_point, type, luggage, status', rows(40, (i) => [id(3, i), asha.cardno, day(60 + i * 3), 'Dadar', 'Research Centre', 'regular', '1 Suitcase', 'waiting']));
  await add('maintenance_db', 'bookingid, requested_by, department, work_detail, area_of_work, status', rows(40, (i) => [id(4, i), asha.cardno, 'Electrical', `Light ${i + 1} is not working`, 'Room 19A', i % 2 ? 'open' : 'closed']));
  await add('shibir_db', 'id, name, speaker, month, start_date, end_date, total_seats, available_seats, food_allowed, amount', rows(30, (i) => [500 + i, `Study ${i + 1} Adhyayan`, 'Pujya Test Speaker', 'April', day(80 + i * 4), day(82 + i * 4), 40, 30, 1, 500]));
  await add('shibir_booking_db', 'bookingid, cardno, shibir_id, status', rows(30, (i) => [id(5, i), asha.cardno, 500 + i, 'confirmed']));
  await add('transactions', 'cardno, bookingid, category, amount, discount, status', rows(120, (i) => [asha.cardno, id(2, i % 40), 'room', 1400, 0, i % 4 ? 'completed' : 'pending']));
}
