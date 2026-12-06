// End-to-end workflow run against a copy of the live store (live settings, real Manila clock)
import { readFileSync } from 'node:fs';
import { makeD1 } from '../d1shim.mjs';
import worker from '../../src/worker.js';

const root = new URL('../../', import.meta.url);
const DB = makeD1(readFileSync(new URL('schema.sql', root), 'utf8'), readFileSync(new URL('seed.sql', root), 'utf8'));
// mirror the live store: hours/settings exactly as on the live database, sample items retired
await DB.prepare(`UPDATE merchants SET hours_json = NULL, delivery_zones = NULL`).run();
await DB.prepare(`UPDATE merchants SET hours_json = ? WHERE slug = 'bistro'`).bind(JSON.stringify(Object.fromEntries([0,1,2,3,4,5,6].map((d) => [d, ['11:00', '21:00']])))).run();
await DB.prepare(`UPDATE products SET available = 0 WHERE sort_order = 0 AND category IN ('Coffee','Food','Specials') AND merchant_id IN (1,2,7)`).run();
await DB.prepare(`DELETE FROM staff`).run();
const env = { DB, SETUP_KEY: 'k' };

const log = []; const issues = [];
const step = (who, what, r) => { log.push(`${r.status && r.status >= 400 ? '✗' : '✓'} [${who}] ${what}${r.status >= 400 ? ` → ${r.status} ${r.error}` : ''}`); return r; };
const issue = (sev, text) => issues.push(`${sev}: ${text}`);
function client(name) {
  const jar = {};
  const f = async (method, path, body) => {
    const headers = { 'content-type': 'application/json' };
    const c = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; '); if (c) headers.cookie = c;
    const res = await worker.fetch(new Request('https://x.test' + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env);
    const sc = res.headers.get('set-cookie'); if (sc) { const [kv] = sc.split(';'); const [k, v] = kv.split('='); jar[k] = v; }
    const data = await res.json().catch(() => ({})); return { status: res.status, ...data };
  };
  f.who = name; return f;
}
const S = (c, what, ...a) => c(...a).then((r) => step(c.who, what, r));

const cat = (await worker.fetch(new Request('https://x.test/api/catalog'), env).then((r) => r.json()));
const P = (n) => cat.products.find((p) => p.name === n) || (() => { throw new Error('no product ' + n); })();
const now = new Date(Date.now() + 8 * 3600e3);
const ymd = (d) => new Date(now.getTime() + d * 86400e3).toISOString().slice(0, 10);
log.push(`Manila time now: ${now.toISOString().slice(0, 16).replace('T', ' ')}`);

// ---- owner sets up staff for every shop
const admin = client('Admin');
await S(admin, 'first-run setup', 'POST', '/api/setup', { key: 'k', username: 'owner', password: 'ownerpass1' });
await S(admin, 'log in', 'POST', '/api/staff/login', { username: 'owner', password: 'ownerpass1' });
const staff = {};
for (const m of cat.merchants) {
  await S(admin, `create staff login for ${m.name}`, 'POST', '/api/staff/users', { username: m.slug, name: m.name + ' staff', role: 'merchant', merchant_id: m.id, password: 'branchpass1' });
  staff[m.slug] = client(m.name.replace("Jainin's ", ''));
  const r = await S(staff[m.slug], 'log in', 'POST', '/api/staff/login', { username: m.slug, password: 'branchpass1' });
  if (r.must_change) log.push(`  (asked to change password on first login)`);
}
const me = await staff['cafe-siquijor']('GET', '/api/staff/me');
if (me.staff?.must_change) log.push('  staff are asked to change the temporary password');

// ---- customers
const ana = client('Ana'), ben = client('Ben'), carla = client('Carla');
await S(ana, 'register', 'POST', '/api/auth/register', { name: 'Ana Cruz', mobile: '09171234567', location: 'Siquijor', password: 'anapass123' });
await S(ben, 'register', 'POST', '/api/auth/register', { name: 'Ben Reyes', email: 'ben@example.com', location: 'Larena', password: 'benpass123' });
await S(carla, 'register', 'POST', '/api/auth/register', { name: 'Carla Uy', mobile: '09998887777', location: 'San Juan', password: 'carlapass1' });
let r = await S(ben, 'register again with same email (should fail)', 'POST', '/api/auth/register', { name: 'B', email: 'ben@example.com', location: 'x', password: 'benpass123' });

// 1. Ana: one cart across 3 shops, delivery, GCash with reference
const latte = P('Cafe Latte'), cake = P('Carrot Cake'), roses = P('Dozen Red Roses Bouquet');
r = await S(ana, 'checkout: latte (Siquijor) + carrot cake (Pangi) + roses (Belle & Blooms), GCash ref', 'POST', '/api/checkout', {
  items: [
    { product_id: latte.id, merchant_id: 1, qty: 2, opts: { 0: 1 } },
    { product_id: cake.id, merchant_id: 3, qty: 1, opts: cake.options?.length ? { 0: 0 } : undefined },
    { product_id: roses.id, merchant_id: 6, qty: 1 },
  ], fulfillment: 'delivery', address: 'Purok 3, Poblacion, Siquijor', payment_method: 'gcash', payment_ref: 'GC-1001', notes: 'Birthday surprise' });
const anaOrders = r.orders || [];
log.push(`  → ${anaOrders.length} orders: ${anaOrders.map((o) => `${o.merchant} ₱${o.total}`).join(', ')}; grand total ₱${r.grand_total}`);
if (anaOrders.length) {
  log.push(`  Belle & Blooms is listed as "${cat.merchants.find((m) => m.id === 6).hours}" but accepted an order on ${now.toUTCString().slice(0, 3)} at ${now.toISOString().slice(11, 16)}`);
}

// 2. Ben: Bistro pickup now (Bistro closed after 9 PM) → should require a pre-order time
const pansit = P('Pansit Guisado');
r = await S(ben, 'Bistro order for now (closed) — expect "pick a later time"', 'POST', '/api/checkout', { items: [{ product_id: pansit.id, merchant_id: 5, qty: 1, opts: { 0: 1 } }], fulfillment: 'pickup', payment_method: 'pay_at_branch' });
r = await S(ben, 'Bistro pre-order for tomorrow 12:30, pay at branch', 'POST', '/api/checkout', { items: [{ product_id: pansit.id, merchant_id: 5, qty: 1, opts: { 0: 1 } }, { product_id: P('Halo-Halo').id, merchant_id: 5, qty: 2 }], fulfillment: 'pickup', payment_method: 'pay_at_branch', schedule_at: `${ymd(1)}T12:30` });
const benOrder = r.orders?.[0];
r = await S(ben, 'Bistro pre-order at 22:00 (after closing) — expect refusal', 'POST', '/api/checkout', { items: [{ product_id: pansit.id, merchant_id: 5, qty: 1, opts: { 0: 1 } }], fulfillment: 'pickup', payment_method: 'pay_at_branch', schedule_at: `${ymd(1)}T22:00` });
r = await S(ben, 'Tapsilog now (breakfast is 6–10 AM) — expect refusal', 'POST', '/api/checkout', { items: [{ product_id: P('Tapsilog').id, merchant_id: 1, qty: 1, opts: { 0: 0 } }], fulfillment: 'pickup', payment_method: 'pay_at_branch' });
r = await S(ben, 'Tapsilog pre-order tomorrow 7:30 AM at Cafe Siquijor', 'POST', '/api/checkout', { items: [{ product_id: P('Tapsilog').id, merchant_id: 1, qty: 1, opts: { 0: 0, 1: [4] } }], fulfillment: 'pickup', payment_method: 'pay_at_branch', schedule_at: `${ymd(1)}T07:30` });
const benBreakfast = r.orders?.[0];
r = await S(ben, 'Tapsilog at the Bistro (not sold there) — expect refusal', 'POST', '/api/checkout', { items: [{ product_id: P('Tapsilog').id, merchant_id: 5, qty: 1 }], fulfillment: 'pickup', payment_method: 'pay_at_branch', schedule_at: `${ymd(1)}T12:00` });
r = await S(ben, 'COD with pickup — expect refusal', 'POST', '/api/checkout', { items: [{ product_id: latte.id, merchant_id: 1, qty: 1, opts: { 0: 0 } }], fulfillment: 'pickup', payment_method: 'cod' });

// 3. Carla: San Juan order, COD, then cancels it herself
r = await S(carla, 'checkout at Cafe San Juan: Spanish Latte + Leche Flan, COD', 'POST', '/api/checkout', { items: [{ product_id: P('Spanish Latte').id, merchant_id: 2, qty: 1, opts: { 0: 1 } }, { product_id: P('Leche Flan').id, merchant_id: 2, qty: 1 }], fulfillment: 'delivery', address: 'Solangon, San Juan', payment_method: 'cod' });
const carlaOrder = r.orders?.[0];
r = await S(carla, 'cancel own pending order', 'POST', `/api/my/orders/${carlaOrder.code}/cancel`);
r = await S(carla, 'send a GCash reference for the cancelled order', 'POST', `/api/my/orders/${carlaOrder.code}/payment`, { payment_ref: 'GC-9999', payment_method: 'gcash' });
if (r.ok) issue('Medium', 'A customer can send a payment reference for an order that is already cancelled; staff would then see a cancelled order waiting for payment verification.');
r = await S(carla, 'second order at San Juan, Maya ref', 'POST', '/api/checkout', { items: [{ product_id: P('Caramel Macchiato').id, merchant_id: 2, qty: 2, opts: { 0: 0 } }], fulfillment: 'delivery', address: 'Solangon, San Juan', payment_method: 'maya', payment_ref: 'MY-555' });
const carlaOrder2 = r.orders?.[0];

// ---- access rules
const sq = staff['cafe-siquijor'], sj = staff['cafe-sanjuan'], pg = staff['cakes-pangi'], bb = staff['belle-bloom'], bi = staff['bistro'];
r = await sq('GET', '/api/staff/orders?status=open'); step(sq.who, `sees open orders: ${r.orders.map((o) => o.code + ' ' + o.merchant_name.replace("Jainin's ", '')).join(', ')}`, r);
if (r.orders.some((o) => o.merchant_id !== 1)) issue('High', 'Cafe Siquijor staff can see other shops\' orders.');
const anaSq = anaOrders.find((o) => o.merchant.includes('Siquijor'));
r = await S(sj, 'open Cafe Siquijor\'s order (should be refused)', 'GET', `/api/staff/orders/${anaSq.id}`);
r = await S(sj, 'change status of Cafe Siquijor\'s order (should be refused)', 'POST', `/api/staff/orders/${anaSq.id}/status`, { status: 'cancelled' });
r = await S(ana, 'open Carla\'s order cancel endpoint (should be refused)', 'POST', `/api/my/orders/${carlaOrder2.code}/cancel`);

// ---- Cafe Siquijor works Ana's order through every step
r = await S(sq, 'verify GCash payment GC-1001', 'POST', `/api/staff/orders/${anaSq.id}/payment`, { payment_status: 'verified' });
r = await S(sq, 'confirm order', 'POST', `/api/staff/orders/${anaSq.id}/status`, { status: 'confirmed' });
r = await S(ana, 'try to cancel after the shop confirmed (should be refused)', 'POST', `/api/my/orders/${anaSq.code}/cancel`);
r = await S(sq, 'preparing', 'POST', `/api/staff/orders/${anaSq.id}/status`, { status: 'preparing' });
const det = await sq('GET', `/api/staff/orders/${anaSq.id}`);
for (const it of det.order.items) await S(sq, `tick checklist: ${it.qty} × ${it.name}`, 'POST', `/api/staff/orders/${anaSq.id}/items/${it.id}/check`, { checked: true });
r = await S(sq, 'dispatched (out for delivery)', 'POST', `/api/staff/orders/${anaSq.id}/status`, { status: 'dispatched' });
r = await S(sq, 'delivered', 'POST', `/api/staff/orders/${anaSq.id}/status`, { status: 'delivered' });
r = await S(sq, 'delivered → completed', 'POST', `/api/staff/orders/${anaSq.id}/status`, { status: 'completed' });
r = await sq('GET', `/api/staff/orders/${anaSq.id}`); log.push('  history: ' + r.order.events.map((e) => `${e.actor}: ${e.text}`).join(' → '));
r = await S(sq, 'move a delivered order back to "pending"', 'POST', `/api/staff/orders/${anaSq.id}/status`, { status: 'pending' });
if (r.ok) issue('High', 'Order status can jump anywhere: a delivered order can be set back to "pending" (which also lets the customer cancel it again), a cancelled order can be set to "delivered", and steps can be skipped. One mis-tap changes the record and the sales report.');
await sq('POST', `/api/staff/orders/${anaSq.id}/status`, { status: 'delivered' });

// ---- Pangi rejects the cake order (out of stock); payment was already sent
const anaPg = anaOrders.find((o) => o.merchant.includes('Pangi'));
r = await S(pg, 'reject Ana\'s GCash payment? no — cancel the order (cake sold out)', 'POST', `/api/staff/orders/${anaPg.id}/status`, { status: 'cancelled', reason: 'Sorry, carrot cake is sold out today' });
const anaView = await ana('GET', '/api/my/orders');
const pgView = anaView.orders.find((o) => o.code === anaPg.code);
log.push(`  Ana sees Pangi order as status=${pgView.status}, payment=${pgView.payment_status} (she paid by GCash)`);
r = await ana('GET', '/api/my/messages/3'); log.push(`  Ana's chat with Pangi: ${r.messages?.map((m) => m.body).join(' / ')}`);
r = await S(pg, 'try to verify payment on the cancelled order (should be refused)', 'POST', `/api/staff/orders/${anaPg.id}/payment`, { payment_status: 'verified' });
r = await S(pg, 'refund sent → mark refunded', 'POST', `/api/staff/orders/${anaPg.id}/payment`, { payment_status: 'refunded' });
if (pgView.payment_status === 'pending_verification') issue('High', 'When a shop cancels an order that the customer already paid by GCash/Maya, nothing records that a refund is due and the customer is not told why. Payment stays "pending verification" on a cancelled order.');
r = await ana('GET', '/api/my/threads').catch(() => ({}));

// ---- Belle & Blooms: verifies payment, but the shop is closed today (Sunday)
const anaBb = anaOrders.find((o) => o.merchant.includes('Belle'));
r = await S(bb, 'verify payment and confirm', 'POST', `/api/staff/orders/${anaBb.id}/payment`, { payment_status: 'verified' });
await bb('POST', `/api/staff/orders/${anaBb.id}/status`, { status: 'confirmed' });

// ---- Admin moves Carla's San Juan order to Cafe Port, then sends a phone order to the Bistro
r = await S(admin, 'reassign Carla\'s 2nd order from San Juan to Cafe Port', 'POST', `/api/staff/orders/${carlaOrder2.id}/reassign`, { merchant_id: 7 });
r = await S(sj, 'San Juan can no longer open the moved order', 'GET', `/api/staff/orders/${carlaOrder2.id}`);
r = await S(staff['cafe-port'], 'Cafe Port sees and confirms the moved order', 'POST', `/api/staff/orders/${carlaOrder2.id}/status`, { status: 'confirmed' });
r = await S(admin, 'reassign the cancelled order to Port (should be refused)', 'POST', `/api/staff/orders/${carlaOrder.id}/reassign`, { merchant_id: 7 });
if (r.ok) issue('Low', 'Admin can move a cancelled or delivered order to another branch.');
r = await S(admin, 'reassign Ben\'s Bistro order to Cakes Larena (items not sold there — refused)', 'POST', `/api/staff/orders/${benOrder.id}/reassign`, { merchant_id: 4 });
r = await S(admin, 'phone order for the Bistro tomorrow 1 PM, paid (ref)', 'POST', '/api/staff/orders', { merchant_id: 5, customer_name: 'Dina (phone)', customer_contact: '09180001111', items: [{ product_id: P('Sinigang na Baboy').id, qty: 2 }], fulfillment: 'pickup', payment_method: 'gcash', payment_ref: 'GC-PHONE', schedule_at: `${ymd(1)}T13:00` });
const phone = r.order;
r = await bi('GET', '/api/staff/orders?status=open'); step(bi.who, `open orders: ${r.orders.map((o) => `${o.code} ${o.customer_name} ${o.schedule_at || 'ASAP'} ${o.payment_status}`).join(' | ')}`, r);

// ---- Bistro: pay-at-branch order completed
r = await S(bi, 'confirm Ben\'s pre-order', 'POST', `/api/staff/orders/${benOrder.id}/status`, { status: 'confirmed' });
r = await S(bi, 'mark paid at branch', 'POST', `/api/staff/orders/${benOrder.id}/payment`, { payment_status: 'verified' });
r = await S(bi, 'complete (picked up)', 'POST', `/api/staff/orders/${benOrder.id}/status`, { status: 'completed' });

// ---- reservations
r = await S(ana, 'reserve a table: 12 pax, "Ana\'s birthday", tomorrow 18:00', 'POST', '/api/reservations', { event_name: "Ana's birthday", pax: 12, event_date: ymd(1), event_time: '18:00' });
r = await S(ben, 'reserve 8 pax (below 10) — refused', 'POST', '/api/reservations', { event_name: 'Small dinner', pax: 8, event_date: ymd(1), event_time: '18:00' });
r = await S(ben, 'reserve at 21:30 (closed) — refused', 'POST', '/api/reservations', { event_name: 'Late', pax: 15, event_date: ymd(1), event_time: '21:30' });
r = await S(ben, 'reserve tonight (already past/closing) — refused', 'POST', '/api/reservations', { event_name: 'Tonight', pax: 15, event_date: ymd(0), event_time: '20:30' });
r = await S(ben, 'same table again? double booking same slot, 40 pax', 'POST', '/api/reservations', { event_name: 'Company dinner', pax: 40, event_date: ymd(1), event_time: '18:00' });
r = await bi('GET', '/api/staff/reservations'); step(bi.who, `reservations: ${r.reservations.map((x) => `${x.code} ${x.event_name} ${x.pax}pax ${x.event_date} ${x.event_time} ${x.status}`).join(' | ')}`, r);
const res1 = r.reservations.find((x) => x.event_name === "Ana's birthday");
r = await S(bi, 'confirm Ana\'s table', 'POST', `/api/staff/reservations/${res1.id}/status`, { status: 'confirmed' });
r = await S(sq, 'Cafe Siquijor staff tries to see Bistro reservations', 'GET', '/api/staff/reservations');
r = await ana('GET', '/api/my/reservations'); step('Ana', `my reservations: ${r.reservations.map((x) => `${x.event_name} ${x.status}`).join(', ')}`, r);
r = await S(ana, 'cancel my reservation', 'POST', `/api/my/reservations/${res1.id}/cancel`);
if (r.status === 404 || r.status === 405) issue('Medium', 'Customers cannot cancel a table reservation online; they have to message the Bistro.');

// ---- messages
r = await S(ana, 'message Cafe Siquijor about her order', 'POST', '/api/my/messages/1', { body: 'Hi! Can you add extra sugar to the lattes?' });
r = await sq('GET', '/api/staff/threads'); step(sq.who, `inbox threads: ${r.threads?.length}`, r);
const th = r.threads?.[0];
if (th) r = await S(sq, 'reply to Ana', 'POST', `/api/staff/threads/${th.customer_id}/1`, { body: 'Sure, noted!' });
r = await ana('GET', '/api/my/messages/1'); step('Ana', `sees conversation: ${r.messages?.map((x) => x.body).join(' / ')}`, r);
r = await S(ben, 'message the shop assistant', 'POST', '/api/my/messages/assistant', { body: 'Do you deliver to Lazi?' });
r = await sj('GET', '/api/staff/threads'); step(sj.who, `inbox threads (should not include Ana's Siquijor chat): ${r.threads?.length}`, r);

// ---- alerts and reports
r = await sq('GET', '/api/staff/latest'); step(sq.who, `new-order alert feed: ${JSON.stringify(r).slice(0, 120)}`, r);
r = await admin('GET', `/api/staff/reports?from=${ymd(-1)}&to=${ymd(1)}`); step('Admin', `report: ${JSON.stringify(r).slice(0, 400)}`, r);
r = await sq('GET', `/api/staff/reports?from=${ymd(-1)}&to=${ymd(1)}`); step(sq.who, `own report: ${JSON.stringify(r).slice(0, 300)}`, r);
r = await admin('GET', '/api/staff/summary'); step('Admin', `summary: ${JSON.stringify(r).slice(0, 300)}`, r);

console.log(log.join('\n'));
console.log('\nISSUES SEEN BY THE SCRIPT:\n' + issues.join('\n'));
