/**
 * End-to-end smoke test: drives the real app (frontend + backend + database) in headless Chrome
 * through the user and admin journeys, checks the business rules from the UI, and saves
 * screenshots to docs/screenshots.
 *
 * Needs: backend on :4000 (seeded with `npm run seed`), frontend on :5173, and Chrome installed.
 *   cd e2e && npm install && CHROME_PATH=/usr/bin/google-chrome npm test
 */
const path = require('node:path');
const puppeteer = require('puppeteer-core');
const OUT = path.join(__dirname, '..', 'docs', 'screenshots');
const BASE = 'http://localhost:5173';
const CODE = `THR-E2E-${Date.now() % 100000}`;
const log = (...a) => console.log('✔', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const API = 'http://localhost:4000/api';
  const { token } = await (await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@example.com', password: 'Admin@123' }) })).json();
  const leftovers = await (await fetch(`${API}/events/search?name=E2E`, { headers: { Authorization: `Bearer ${token}` } })).json();
  for (const e of leftovers) await fetch(`${API}/events/${e.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  if (leftovers.length) console.log(`(cleaned up ${leftovers.length} leftover E2E events)`);
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 900 });
  const consoleErrors = [];
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
  page.on('pageerror', (e) => consoleErrors.push(e.message));
  const shot = async (name) => { await sleep(400); await page.screenshot({ path: `${OUT}/${name}.png` }); };
  const click = (sel) => page.locator(sel).click();
  const text = () => page.evaluate(() => document.body.innerText);
  const expectText = async (t) => {
    await page.waitForFunction((t) => document.body.innerText.includes(t), { timeout: 5000 }, t).catch(async () => {
      throw new Error(`Expected text not found: ${t}\n---\n${(await text()).slice(0, 1500)}`);
    });
  };

  // 1. Protected route redirects to login
  await page.goto(`${BASE}/bookings`, { waitUntil: 'networkidle0' });
  await expectText('Welcome back');
  await shot('01-login');
  log('signed-out visitor redirected to login');

  // 2. Register
  await click('::-p-text(Create an account)');
  await expectText('Create your account');
  const email = `e2e${Date.now()}@example.com`;
  await page.locator('input[autocomplete=name]').fill('Priya Sharma');
  await page.locator('input[type=email]').fill(email);
  await page.locator('input[type=password]').fill('secret123');
  await shot('02-register');
  await click('button[type=submit]');
  await expectText('Upcoming events');
  await expectText('Arijit Singh Live');
  await shot('03-events-dashboard');
  log('registered and landed on dashboard');
  const t = await text();
  if (t.includes('Rock Night (past event)')) throw new Error('Past event is listed!');
  log('past event is not listed');

  // 3. Sold-out event has disabled Book button
  const soldOut = await page.$eval('button[aria-label="Book ISL Football Final"]', (b) => ({ disabled: b.disabled, text: b.innerText }));
  if (!soldOut.disabled || soldOut.text !== 'Sold out') throw new Error('Sold-out button not disabled: ' + JSON.stringify(soldOut));
  log('sold-out event shows disabled "Sold out" button');

  // 4. Search & filters
  await page.locator('input[aria-label="Event name"]').fill('jazz');
  await click('button[type=submit]');
  await expectText('1 event');
  if ((await text()).includes('Arijit')) throw new Error('search did not filter');
  log('name search works');
  await page.click('input[aria-label="Event name"]', { count: 3 });
  await page.keyboard.press('Backspace');
  await click('::-p-text(Filters)');
  await page.locator('::-p-aria(Category)').fill('SPORTS');
  await page.locator('input[placeholder="Any"]').fill('1000');
  await shot('04-search-filters');
  await click('button[type=submit]');
  await expectText('1 event');
  await expectText('ISL Football Final');
  log('category + max price filter works');
  await click('::-p-text(Clear all filters)');
  await expectText('Arijit Singh Live');

  // 5. Book tickets
  const seatsBefore = await page.$eval('button[aria-label="Book Hamlet"]', (b) => b.closest('article').innerText.match(/(\d+) seats left/)[1]);
  await click('button[aria-label="Book Hamlet"]');
  await expectText('Book tickets');
  await click('button[aria-label="More tickets"]');
  await click('button[aria-label="More tickets"]');
  await expectText('₹1,800');
  await shot('05-booking-modal');
  await click('::-p-text(Confirm 3 tickets)');
  await expectText('Booked!');
  await sleep(500);
  const seatsAfter = await page.$eval('button[aria-label="Book Hamlet"]', (b) => b.closest('article').innerText.match(/(\d+) seats left/)[1]);
  if (Number(seatsBefore) - Number(seatsAfter) !== 3) throw new Error(`seats ${seatsBefore} -> ${seatsAfter}`);
  log(`booked 3 tickets; seats ${seatsBefore} -> ${seatsAfter}`);

  // 6. My bookings + cancel
  await click('a[href="/bookings"]');
  await expectText('My bookings');
  await expectText('3 tickets');
  await expectText('₹1,800');
  await shot('06-my-bookings');
  await click('button[aria-label="Cancel booking for Hamlet"]');
  await expectText('Cancel this booking?');
  await click('::-p-text(Yes, cancel)');
  await expectText('Booking cancelled');
  await expectText('Cancelled');
  if (await page.$('button[aria-label="Cancel booking for Hamlet"]')) throw new Error('Cancel still shown after cancelling');
  await shot('07-booking-cancelled');
  log('cancelled booking; Cancel button gone');
  await click('a[href="/"]');
  await expectText('Hamlet');
  await sleep(300);
  const seatsRestored = await page.$eval('button[aria-label="Book Hamlet"]', (b) => b.closest('article').innerText.match(/(\d+) seats left/)[1]);
  if (seatsRestored !== seatsBefore) throw new Error(`seats not restored: ${seatsRestored}`);
  log('seats restored after cancel');
  if (await page.$('a[href="/admin"]')) throw new Error('Admin link visible to regular user');
  log('regular user sees no Admin link');

  // 7. Admin
  await click('::-p-text(Log out)');
  await expectText('Welcome back');
  await page.locator('input[type=email]').fill('admin@example.com');
  await page.locator('input[type=password]').fill('Admin@123');
  await click('button[type=submit]');
  await expectText('Upcoming events');
  await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle0' }); // fresh page load: clears toasts from the user session
  await expectText('Manage events');
  await shot('08-admin-console');
  log('admin console');

  // duplicate code
  await click('::-p-text(+ New event)');
  await expectText('New event');
  const dialog = '[role=dialog]';
  const fillForm = async (code) => {
    const inputs = await page.$$(`${dialog} input`);
    const values = [code, `E2E Comedy ${CODE}`, 'Canvas Laugh Club, Mumbai'];
    for (let i = 0; i < 3; i++) { await inputs[i].click({ count: 3 }); await inputs[i].type(values[i]); }
    await page.select(`${dialog} select`, 'THEATRE');
    await page.$eval(`${dialog} input[type=datetime-local]`, (el) => {
      const d = new Date(Date.now() + 40 * 864e5);
      const p = (n) => String(n).padStart(2, '0');
      const v = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T20:00`;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const nums = await page.$$(`${dialog} input[type=number]`);
    await nums[0].click({ count: 3 }); await nums[0].type('799.50');
    await nums[1].click({ count: 3 }); await nums[1].type('60');
  };
  await fillForm('thr-hamlet');
  await click(`${dialog} button[type=submit]`);
  await expectText("Event code 'THR-HAMLET' already exists");
  await shot('09-admin-duplicate-code');
  log('duplicate code rejected with clear error in UI');
  const codeInput = (await page.$$(`${dialog} input`))[0];
  await codeInput.click({ count: 3 }); await codeInput.type(CODE);
  await click(`${dialog} button[type=submit]`);
  await expectText('Event created');
  await expectText(CODE);
  log('event created');

  // add seats
  await page.evaluate((CODE) => {
    const li = [...document.querySelectorAll('li')].find((l) => l.innerText.includes(CODE));
    li.querySelector('button').click(); // "+ Seats"
  }, CODE);
  await expectText('currently has 60 seats');
  await click(`${dialog} button[type=submit]`);
  await expectText('Added 50 seats');
  await sleep(300);
  const seatsNow = await page.evaluate((CODE) => [...document.querySelectorAll('li')].find((l) => l.innerText.includes(CODE)).innerText, CODE);
  if (!seatsNow.includes('110')) throw new Error('seats not added: ' + seatsNow);
  log('added 50 seats (60 -> 110)');

  // edit
  await page.evaluate((CODE) => {
    const li = [...document.querySelectorAll('li')].find((l) => l.innerText.includes(CODE));
    [...li.querySelectorAll('button')].find((b) => b.innerText === 'Edit').click();
  }, CODE);
  await expectText('Edit event');
  const nameInput = (await page.$$(`${dialog} input`))[1];
  await nameInput.click({ count: 3 }); await nameInput.type(`E2E Comedy ${CODE} (Edited)`);
  await shot('10-admin-edit');
  await click(`${dialog} button[type=submit]`);
  await expectText('Event updated');
  await expectText(`E2E Comedy ${CODE} (Edited)`);
  log('event edited');

  // delete
  await click(`button[aria-label="Delete E2E Comedy ${CODE} (Edited)"]`);
  await expectText('Delete event?');
  await page.evaluate(() => [...document.querySelectorAll('[role=dialog] button')].find((b) => b.innerText === 'Delete event').click());
  await expectText('Event deleted');
  await sleep(300);
  if ((await text()).includes(CODE)) throw new Error('event not deleted');
  log('event deleted');

  // 8. Mobile layout
  await page.setViewport({ width: 390, height: 844, isMobile: true });
  await click('a[href="/"]');
  await expectText('Upcoming events');
  await shot('11-mobile-events');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  if (overflow) throw new Error('horizontal overflow on mobile');
  log('mobile layout has no horizontal overflow');

  console.log('\nConsole errors:', consoleErrors.length ? consoleErrors : 'none');
  await browser.close();
})().catch(async (e) => { console.error('✘ FAILED:', e.message.split('\n')[0]); process.exit(1); });
