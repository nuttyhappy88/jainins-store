import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { makeD1 } from './d1shim.mjs';
import worker from '../src/worker.js';

const root = new URL('../', import.meta.url);
const DB = makeD1(readFileSync(new URL('schema.sql', root), 'utf8'), readFileSync(new URL('seed.sql', root), 'utf8'));
const kv = new Map();
const MEDIA_KV = { put: async (k, v, o) => kv.set(k, { v: new Uint8Array(v), m: o?.metadata }), getWithMetadata: async (k) => { const e = kv.get(k); return e ? { value: new Blob([e.v]).stream(), metadata: e.m } : { value: null, metadata: null }; } };
// opening hours depend on the clock; tests that need them set their own
await DB.prepare("UPDATE merchants SET hours_json = NULL").run();
const env = { DB, SETUP_KEY: 'test-key', MEDIA_KV };

let lastJar = null;
const jars = [];
function client() {
  const jar = {}; jars.push(jar);
  return async (method, path, body) => {
    const headers = { 'content-type': 'application/json' };
    const c = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
    if (c) headers.cookie = c;
    const res = await worker.fetch(new Request('https://x.test' + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env);
    const sc = res.headers.get('set-cookie');
    if (sc) { const [kv] = sc.split(';'); const [k, v] = kv.split('='); jar[k] = v; }
    const data = await res.json();
    return { status: res.status, ...data };
  };
}

const cust = client(), admin = client(), cafe2 = client(), bistroStaff = client(), asst = client(), cust2 = client();
let r;
const adminCookie = () => Object.entries(jars[1]).map(([k, v]) => `${k}=${v}`).join('; ');

r = await cust('GET', '/api/catalog');
assert.equal(r.merchants.length, 7);
const americano = r.products.find((p) => p.name === 'Iced Americano');
assert.deepEqual(americano.merchant_ids, [1, 2, 7], 'shared cafe item at every cafe branch');
const special = r.products.find((p) => p.name === 'San Juan Beach Cooler');
assert.deepEqual(special.merchant_ids, [2]);
const roses = r.products.find((p) => p.name.startsWith('Dozen Red'));

// setup
assert.equal((await admin('POST', '/api/setup', { key: 'bad', username: 'a', password: '12345678' })).status, 403);
assert.equal((await admin('POST', '/api/setup', { key: 'test-key', username: 'owner', password: 'ownerpass1' })).ok, true);
assert.equal((await admin('POST', '/api/setup', { key: 'test-key', username: 'x', password: 'ownerpass1' })).status, 409);
assert.equal((await admin('POST', '/api/staff/login', { username: 'owner', password: 'ownerpass1' })).ok, true);
assert.equal((await admin('POST', '/api/staff/users', { username: 'cafe-sanjuan', role: 'merchant', merchant_id: 2, password: 'branchpass1' })).ok, true);
assert.equal((await admin('POST', '/api/staff/users', { username: 'bistro', role: 'merchant', merchant_id: 5, password: 'branchpass1' })).ok, true);
assert.equal((await admin('POST', '/api/staff/users', { username: 'assistant', role: 'assistant', password: 'branchpass1' })).ok, true);
await cafe2('POST', '/api/staff/login', { username: 'cafe-sanjuan', password: 'branchpass1' });
await bistroStaff('POST', '/api/staff/login', { username: 'bistro', password: 'branchpass1' });
await asst('POST', '/api/staff/login', { username: 'assistant', password: 'branchpass1' });

// customer register with mobile, login with 09 format
assert.equal((await cust('POST', '/api/auth/register', { name: 'Ana', mobile: '0917 123 4567', location: 'Siquijor', password: 'anapass12' })).ok, true);
assert.equal((await cust2('POST', '/api/auth/login', { login: '09171234567', password: 'anapass12' })).ok, true);
assert.equal((await cust2('POST', '/api/auth/register', { name: 'Dup', mobile: '+639171234567', location: 'X', password: 'anapass12' })).status, 409);
r = await cust('GET', '/api/me'); assert.equal(r.user.mobile, '+639171234567'); assert.equal(r.user.password_hash, undefined);

// checkout across 2 merchants + wrong branch
r = await cust('POST', '/api/checkout', { items: [{ product_id: special.id, merchant_id: 1, qty: 1 }], fulfillment: 'pickup', payment_method: 'pay_at_branch' });
assert.equal(r.status, 400);
r = await cust('POST', '/api/checkout', {
  items: [{ product_id: americano.id, merchant_id: 2, qty: 2 }, { product_id: special.id, merchant_id: 2, qty: 1 }, { product_id: roses.id, merchant_id: 6, qty: 1, price: 1 }],
  fulfillment: 'delivery', address: 'Brgy. Poblacion', payment_method: 'gcash', payment_ref: 'GC123',
});
assert.equal(r.ok, true, JSON.stringify(r));
assert.equal(r.orders.length, 2);
assert.equal(r.orders[0].total, 110 * 2 + 150 + 50);
assert.equal(r.orders[1].total, 1200 + 60, 'server price, not client');
const cafeOrder = r.orders[0];

// merchant scoping
r = await cafe2('GET', '/api/staff/orders?status=open');
assert.equal(r.orders.length, 1);
assert.equal(r.orders[0].payment_status, 'pending_verification');
const oid = r.orders[0].id;
const flowerId = (await admin('GET', '/api/staff/orders')).orders.find((o) => o.merchant_id === 6).id;
assert.equal((await cafe2('GET', `/api/staff/orders/${flowerId}`)).status, 404, 'cannot see other branch');
assert.equal((await cafe2('POST', `/api/staff/orders/${oid}/payment`, { payment_status: 'verified' })).ok, true);
r = await cafe2('GET', `/api/staff/orders/${oid}`);
assert.equal(r.order.items.length, 2);
await cafe2('POST', `/api/staff/orders/${oid}/items/${r.order.items[0].id}/check`, { checked: true });
r = await cafe2('POST', `/api/staff/orders/${oid}/status`, { status: 'dispatched' });
assert.ok(r.order.dispatched_at); assert.equal(r.order.items[0].checked, 1);
assert.equal((await cafe2('POST', `/api/staff/orders/${oid}/reassign`, { merchant_id: 1 })).status, 403);

// admin reassign: special item not sold at branch 1 → refuse
assert.equal((await admin('POST', `/api/staff/orders/${oid}/reassign`, { merchant_id: 1 })).status, 400);
// admin places order to San Juan for phone customer
r = await admin('POST', '/api/staff/orders', { merchant_id: 2, customer_name: 'Walk-in Ben', customer_contact: '0918', items: [{ product_id: americano.id, qty: 3 }], fulfillment: 'pickup', payment_method: 'pay_at_branch' });
assert.equal(r.ok, true, JSON.stringify(r));
assert.equal((await cafe2('GET', '/api/staff/orders')).orders.length, 2);
// admin can move shared-item order to Siquijor branch
assert.equal((await admin('POST', `/api/staff/orders/${r.order.id}/reassign`, { merchant_id: 1 })).ok, true);
assert.equal((await cafe2('GET', '/api/staff/orders')).orders.length, 1);

// customer orders + payment ref + cancel rules
r = await cust('GET', '/api/my/orders'); assert.equal(r.orders.length, 2); assert.ok(r.orders[0].items.length);
const flowerCode = r.orders.find((o) => o.merchant_id === 6).code;
assert.equal((await cust('POST', `/api/my/orders/${cafeOrder.code}/cancel`)).status, 400);
assert.equal((await cust('POST', `/api/my/orders/${flowerCode}/cancel`)).ok, true);

// messages: direct to merchant + via assistant with relay
await cust('POST', '/api/my/messages/2', { body: 'Is the cooler available?' });
await cust('POST', '/api/my/messages/assistant', { body: 'Hello, can you help me?' });
r = await cafe2('GET', '/api/staff/threads'); assert.equal(r.threads.length, 1); assert.equal(r.threads[0].unread, 1);
r = await asst('GET', '/api/staff/threads'); assert.equal(r.threads.length, 1); assert.equal(r.threads[0].merchant_id, null);
const custId = r.threads[0].customer_id;
await asst('POST', `/api/staff/threads/${custId}/assistant`, { body: 'Sure! Forwarding to San Juan.' });
assert.equal((await cafe2('GET', `/api/staff/threads/${custId}/assistant`)).status, 403);
await cafe2('POST', `/api/staff/threads/${custId}/2`, { body: 'Yes it is!' });
r = await cust('GET', '/api/my/messages/2'); assert.equal(r.messages.length, 2);
r = await cust('GET', '/api/my/messages/assistant'); assert.equal(r.messages[1].sender, 'staff');

// reservations
const fmt = (d) => new Date(Date.now() + 8 * 3600e3 + d * 86400e3).toISOString().slice(0, 10);
const ev = { event_name: 'Team dinner' };
assert.equal((await cust('POST', '/api/reservations', { ...ev, pax: 9, event_date: fmt(2), event_time: '18:00' })).status, 400, 'table min 10');
assert.equal((await cust('POST', '/api/reservations', { pax: 12, event_date: fmt(2), event_time: '18:00' })).status, 400, 'event name required');
assert.equal((await cust('POST', '/api/reservations', { ...ev, pax: 12, event_date: fmt(2), event_time: '10:30' })).status, 400, 'before 11 AM');
assert.equal((await cust('POST', '/api/reservations', { ...ev, pax: 12, event_date: fmt(2), event_time: '21:00' })).status, 400, 'after closing');
assert.equal((await cust('POST', '/api/reservations', { ...ev, pax: 12, event_date: fmt(-1), event_time: '18:00' })).status, 400, 'past');
r = await cust('POST', '/api/reservations', { ...ev, pax: 12, event_date: fmt(1), event_time: '19:30' });
assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.kind, 'table'); assert.equal(r.total, 0);
assert.equal((await cust('POST', '/api/reservations', { ...ev, kind: 'buffet', pax: 29, event_date: fmt(10), event_time: '18:00' })).status, 400);
assert.equal((await cust('POST', '/api/reservations', { ...ev, kind: 'buffet', pax: 40, event_date: fmt(2), event_time: '18:00' })).status, 400);
r = await cust('POST', '/api/reservations', { ...ev, kind: 'buffet', pax: 40, event_date: fmt(3), event_time: '18:00' });
assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.total, 18000);
r = await bistroStaff('GET', '/api/staff/reservations'); assert.equal(r.reservations.length, 2); assert.ok(r.reservations.every((x) => x.event_name === 'Team dinner'));
assert.equal((await cafe2('GET', '/api/staff/reservations')).reservations.length, 0);
assert.equal((await bistroStaff('POST', `/api/staff/reservations/${r.reservations[0].id}/status`, { status: 'downpayment_paid' })).ok, true);

// products: merchant edits own, not others
const prods = (await cafe2('GET', '/api/staff/products')).products;
assert.ok(prods.some((p) => p.id === americano.id));
assert.equal((await cafe2('PUT', `/api/staff/products/${americano.id}`, { price: 1 })).status, 403, 'shared item owned by branch 1');
assert.equal((await cafe2('PUT', `/api/staff/products/${special.id}`, { price: 155, available: false })).ok, true);
assert.equal((await cafe2('POST', '/api/staff/products', { name: 'Halo-halo', price: 120, merchant_id: 6 })).ok, true);
assert.equal(DB.raw.prepare("SELECT merchant_id FROM products WHERE name='Halo-halo'").get().merchant_id, 2, 'forced to own branch');
r = await cust('GET', '/api/catalog'); assert.ok(!r.products.some((p) => p.id === special.id), 'unavailable hidden');

r = await admin('GET', '/api/staff/summary'); assert.ok(r.summary.sales_today > 0);
assert.equal((await cust('GET', '/api/staff/orders')).status, 401);
assert.equal((await cust('GET', '/api/nope')).status, 404);

// store profile fields
assert.equal((await cafe2('PUT', '/api/staff/merchants/2', { tagline: 'Beachside coffee', hours: 'Daily 7–9', cover_url: 'http://x.test/a.jpg' })).status, 400);
assert.equal((await cafe2('PUT', '/api/staff/merchants/1', { tagline: 'nope' })).status, 403);
assert.equal((await cafe2('PUT', '/api/staff/merchants/2', { tagline: 'Beachside coffee', hours: 'Daily 7–9', cover_url: 'https://x.test/a.jpg' })).ok, true);
r = await cust('GET', '/api/catalog');
const sj = r.merchants.find((m) => m.id === 2);
assert.equal(sj.tagline, 'Beachside coffee'); assert.equal(sj.cover_url, 'https://x.test/a.jpg'); assert.equal(sj.delivery_fee, 50);
assert.equal((await cafe2('PUT', '/api/staff/merchants/2', { logo_url: '//evil.test/x.png' })).status, 400);
assert.equal((await cafe2('PUT', '/api/staff/merchants/2', { logo_url: '/brand/jainins-cafe-256.png' })).ok, true);

// specialty cakes: every shop but the flower shop
r = await cust('GET', '/api/catalog');
const sc = r.products.filter((p) => p.category === 'Specialty Cakes');
assert.equal(sc.length, 17);
assert.ok(sc.every((p) => p.image_url && p.image_url.startsWith('/menu/')));
assert.deepEqual(sc[0].merchant_ids, [1, 2, 3, 4, 5, 7]);
assert.ok(!r.products.some((p) => p.name === 'Chocolate Moist Cake (8")'), 'sample cake hidden');
const ube = sc.find((p) => p.name === 'Ube Cake');
assert.equal(ube.price, 700);
r = await cust('POST', '/api/checkout', { items: [{ product_id: ube.id, merchant_id: 5, qty: 1 }], fulfillment: 'pickup', payment_method: 'pay_at_branch' });
assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.orders[0].total, 700);
assert.equal((await cust('POST', '/api/checkout', { items: [{ product_id: ube.id, merchant_id: 6, qty: 1 }], fulfillment: 'pickup', payment_method: 'pay_at_branch' })).status, 400);
assert.equal((await cafe2('PUT', `/api/staff/products/${ube.id}`, { price: 1 })).status, 403, 'cafe cannot edit cake');
assert.ok((await cafe2('GET', '/api/staff/products')).products.some((p) => p.id === ube.id), 'cafe sees cake in its menu');
assert.equal((await admin('PUT', `/api/staff/products/${ube.id}`, { outlet_ids: [1] })).ok, true);
r = await cust('GET', '/api/catalog');
assert.deepEqual(r.products.find((p) => p.id === ube.id).merchant_ids, [1, 3, 4]);

// bistro menu: options priced on the server, categories in menu order, best sellers
r = await cust('GET', '/api/catalog');
const bistroItems = r.products.filter((p) => p.merchant_id === 5 && p.sort_order >= 100 && p.sort_order < 500);
assert.equal(bistroItems.length, 71, 'bistro food (drinks now belong to the cafe)');
assert.ok(bistroItems.every((p) => p.merchant_ids.includes(1)), 'Cafe Siquijor has the same menu');
const drinks = r.products.filter((p) => p.category === 'Drinks');
assert.ok(drinks.length > 59 && drinks.every((p) => p.merchant_id === 1 && [1, 2, 5, 7].every((m) => p.merchant_ids.includes(m))), 'drinks at every cafe and the Bistro');
const bf = r.products.find((p) => p.name === 'Tapsilog');
assert.deepEqual(bf.merchant_ids, [1, 2, 7], 'breakfast not at the Bistro');
assert.equal(bf.schedule_text, 'Available daily 6:00 AM–10:00 AM');
assert.ok(r.products.find((p) => p.name === 'Leche Flan').merchant_ids.includes(5));
assert.equal(r.products.find((p) => p.name === 'Classic Tea').options[0].choices.length, 2);
assert.equal(bistroItems[0].category, 'Set Meal');
const pansit = r.products.find((p) => p.name === 'Pansit Guisado');
assert.deepEqual(pansit.options[0].choices.map((c) => c.label), ['Plain', 'Pork', 'Chicken']);
const pizza = r.products.find((p) => p.name === 'Hawaiian');
assert.equal(pizza.badge, 'Best seller');
const latte = r.products.find((p) => p.name === 'Caramel Latte');
r = await cust('POST', '/api/checkout', { items: [
  { product_id: pansit.id, merchant_id: 5, qty: 2, opts: { 0: 1 } },                 // pork 320
  { product_id: pizza.id, merchant_id: 5, qty: 1, opts: { 0: [2, 6] } },              // 365 + bacon 80 + mushroom 50
  { product_id: latte.id, merchant_id: 5, qty: 1, opts: { 0: 1, 1: [0] } },           // iced 170 + shot 50
], fulfillment: 'pickup', payment_method: 'pay_at_branch' });
assert.equal(r.ok, true, JSON.stringify(r));
assert.equal(r.orders[0].total, 640 + 495 + 220);
const bo = (await admin('GET', `/api/staff/orders/${r.orders[0].id}`)).order;
assert.ok(bo.items.some((i) => i.name === 'Pansit Guisado (Pork)' && i.price === 320));
assert.ok(bo.items.some((i) => i.name === 'Hawaiian (+ Bacon, + Mushroom)' && i.price === 495));
assert.ok(bo.items.some((i) => i.name === 'Caramel Latte (Iced, + Extra shot of espresso)'));
assert.equal((await cust('POST', '/api/checkout', { items: [{ product_id: pansit.id, merchant_id: 5, qty: 1, opts: { 0: 9 } }], fulfillment: 'pickup', payment_method: 'pay_at_branch' })).status, 400);
assert.equal((await cust('POST', '/api/checkout', { items: [{ product_id: pansit.id, merchant_id: 2, qty: 1 }], fulfillment: 'pickup', payment_method: 'pay_at_branch' })).status, 400, 'bistro only by default');

// per-shop availability
assert.equal((await cafe2('POST', '/api/staff/products/availability', { merchant_id: 2, product_ids: [pansit.id], state: 'available' })).changed, 0, 'shop cannot add items it does not sell');
assert.equal((await admin('POST', '/api/staff/products/availability', { merchant_id: 2, product_ids: [pansit.id, latte.id], state: 'available' })).changed, 1, 'latte was already for sale there');
r = await cust('GET', '/api/catalog');
assert.deepEqual(r.products.find((p) => p.id === latte.id).merchant_ids, [1, 2, 5, 7]);
assert.equal((await cafe2('POST', '/api/staff/products/availability', { merchant_id: 2, product_ids: [latte.id], state: 'paused' })).changed, 1);
r = await cust('GET', '/api/catalog');
assert.deepEqual(r.products.find((p) => p.id === latte.id).merchant_ids, [1, 5, 7], 'paused hidden from customers');
assert.deepEqual((await cafe2('GET', '/api/staff/products')).products.find((p) => p.id === latte.id).paused_ids, [2]);
assert.equal((await cafe2('POST', '/api/staff/products/availability', { merchant_id: 5, product_ids: [latte.id], state: 'paused' })).status, 403, 'not their shop');
assert.equal((await cafe2('POST', '/api/staff/products/availability', { merchant_id: 2, product_ids: [latte.id], state: 'not_sold' })).status, 403);
await cafe2('POST', '/api/staff/products/availability', { merchant_id: 2, product_ids: [latte.id], state: 'available' });
assert.equal((await admin('POST', '/api/staff/products/availability', { merchant_id: 2, product_ids: [pansit.id], state: 'not_sold' })).changed, 1);
r = await cust('GET', '/api/catalog');
assert.deepEqual(r.products.find((p) => p.id === pansit.id).merchant_ids, [1, 5]);
assert.deepEqual(r.products.find((p) => p.id === latte.id).merchant_ids, [1, 2, 5, 7]);
// cakes: stop selling at Pangi (own brand) hides it there only
const cake = r.products.find((p) => p.name === 'Carrot Cake');
await admin('POST', '/api/staff/products/availability', { merchant_id: 4, product_ids: [cake.id], state: 'not_sold' });
assert.deepEqual((await cust('GET', '/api/catalog')).products.find((p) => p.id === cake.id).merchant_ids, [1, 2, 3, 5, 7]);
// options editing validated
assert.equal((await admin('PUT', `/api/staff/products/${pansit.id}`, { options: [{ name: '', choices: [] }] })).status, 400);
assert.equal((await admin('PUT', `/api/staff/products/${pansit.id}`, { options: [{ name: 'Choice', type: 'one', choices: [{ label: 'Plain', add: 0 }, { label: 'Seafood', add: 120 }] }] })).ok, true);

// opening hours, scheduled orders, item schedules, delivery areas, Maya, reports, uploads
const allDay = Object.fromEntries([0,1,2,3,4,5,6].map((d) => [d, ['00:00', '23:59']]));
const closedNow = (() => { const t = new Date(Date.now() + 8 * 3600e3); const hm = t.toISOString().slice(11, 16); const day = t.getUTCDay();
  const h = Object.fromEntries([0,1,2,3,4,5,6].map((d) => [d, null])); h[(day + 1) % 7] = ['08:00', '20:00']; return { h, day }; })();
assert.equal((await admin('PUT', '/api/staff/merchants/1', { hours_week: closedNow.h })).ok, true);
r = await cust('GET', '/api/catalog');
const m1 = r.merchants.find((m) => m.id === 1);
assert.equal(m1.open_now, false); assert.ok(m1.next_open.startsWith('Opens tomorrow'), m1.next_open);
r = await cust('POST', '/api/checkout', { items: [{ product_id: americano.id, merchant_id: 1, qty: 1 }], fulfillment: 'pickup', payment_method: 'pay_at_branch' });
assert.equal(r.status, 400); assert.match(r.error, /closed right now/);
const tomorrow = new Date(Date.now() + 8 * 3600e3 + 86400e3).toISOString().slice(0, 10);
r = await cust('POST', '/api/checkout', { items: [{ product_id: americano.id, merchant_id: 1, qty: 1 }], fulfillment: 'pickup', payment_method: 'pay_at_branch', schedule_at: `${tomorrow}T10:00` });
assert.equal(r.ok, true, JSON.stringify(r));
assert.equal((await cust('POST', '/api/checkout', { items: [{ product_id: americano.id, merchant_id: 1, qty: 1 }], fulfillment: 'pickup', payment_method: 'pay_at_branch', schedule_at: `${tomorrow}T21:00` })).status, 400);
assert.equal((await admin('PUT', '/api/staff/merchants/1', { hours_week: { 0: ['25:00', '10:00'] } })).status, 400);
await admin('PUT', '/api/staff/merchants/1', { hours_week: null });
assert.equal((await cust('GET', '/api/catalog')).merchants.find((m) => m.id === 1).open_now, true);
// lechon: weekends from 11
const lechon = (await cust('GET', '/api/catalog')).products.find((p) => p.name === 'Lechon Belly');
assert.equal(lechon.schedule_text, 'Available weekends from 11:00 AM');
const nextDay = (dow) => { for (let i = 1; i < 9; i++) { const d = new Date(Date.now() + 8 * 3600e3 + i * 86400e3); if (d.getUTCDay() === dow) return d.toISOString().slice(0, 10); } };
assert.equal((await cust('POST', '/api/checkout', { items: [{ product_id: lechon.id, merchant_id: 5, qty: 1 }], fulfillment: 'pickup', payment_method: 'pay_at_branch', schedule_at: `${nextDay(3)}T12:00` })).status, 400, 'not on a Wednesday');
assert.equal((await cust('POST', '/api/checkout', { items: [{ product_id: lechon.id, merchant_id: 5, qty: 1 }], fulfillment: 'pickup', payment_method: 'pay_at_branch', schedule_at: `${nextDay(6)}T10:30` })).status, 400, 'not before 11');
r = await cust('POST', '/api/checkout', { items: [{ product_id: lechon.id, merchant_id: 5, qty: 1, opts: { 0: 2 } }], fulfillment: 'pickup', payment_method: 'pay_at_branch', schedule_at: `${nextDay(6)}T12:00` });
assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.orders[0].total, 475);
// delivery areas
assert.equal((await admin('PUT', '/api/staff/merchants/5', { delivery_zones: [{ area: 'Poblacion', fee: 40 }, { area: 'Larena', fee: 120 }] })).ok, true);
assert.equal((await cust('POST', '/api/checkout', { items: [{ product_id: pansit.id, merchant_id: 5, qty: 1 }], fulfillment: 'delivery', address: 'x', delivery_area: 'Lazi', payment_method: 'cod' })).status, 400);
r = await cust('POST', '/api/checkout', { items: [{ product_id: pansit.id, merchant_id: 5, qty: 1 }], fulfillment: 'delivery', address: 'x', delivery_area: 'Larena', payment_method: 'maya', payment_ref: 'MY1' });
assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.orders[0].total, 250 + 120);
const mo = (await admin('GET', `/api/staff/orders/${r.orders[0].id}`)).order;
assert.equal(mo.payment_channel, 'Maya'); assert.equal(mo.payment_status, 'pending_verification'); assert.equal(mo.delivery_area, 'Larena');
// reports
r = await admin('GET', '/api/staff/reports');
assert.ok(r.totals.orders > 3 && r.totals.sales > 0); assert.ok(r.top_items.length); assert.ok(r.top_options.some((o) => o.option === 'Pork'));
assert.ok(r.by_payment.some((x) => x.method === 'Maya'));
const cr = await cafe2('GET', '/api/staff/reports'); assert.ok(cr.by_shop.every((x) => x.shop.includes('San Juan')));
assert.ok((await admin('GET', '/api/staff/latest')).latest_id > 0);
// uploads (KV)
const fd = new FormData(); fd.append('file', new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }), 'a.png');
const up = await worker.fetch(new Request('https://x.test/api/staff/upload', { method: 'POST', body: fd, headers: { cookie: adminCookie() } }), env);
const upj = await up.json(); assert.equal(up.status, 200, JSON.stringify(upj));
const got = await worker.fetch(new Request('https://x.test' + upj.url), env);
assert.equal(got.status, 200); assert.equal(got.headers.get('content-type'), 'image/png');
assert.equal((await worker.fetch(new Request('https://x.test/media/../secret'), env)).status, 404);

// ---- order workflow rules
{
  const latte = (await cust('GET', '/api/catalog')).products.find((p) => p.name === 'Cafe Latte');
  const place = async (extra = {}) => (await cust('POST', '/api/checkout', { items: [{ product_id: latte.id, merchant_id: 2, qty: 1, opts: { 0: 0 } }], fulfillment: 'delivery', address: 'x', payment_method: 'gcash', payment_ref: 'GC-1', ...extra })).orders[0];
  // shop cancels a paid order: reason required, refund flagged, customer told
  let o = await place();
  await cafe2('POST', `/api/staff/orders/${o.id}/payment`, { payment_status: 'verified' });
  assert.equal((await cafe2('POST', `/api/staff/orders/${o.id}/status`, { status: 'cancelled' })).status, 400, 'reason required');
  r = await cafe2('POST', `/api/staff/orders/${o.id}/status`, { status: 'cancelled', reason: 'Out of milk' });
  assert.equal(r.order.status, 'cancelled'); assert.equal(r.order.payment_status, 'refund_due'); assert.equal(r.order.cancel_reason, 'Out of milk');
  const msgs = (await cust('GET', '/api/my/messages/2')).messages;
  assert.ok(msgs.some((m) => m.body.includes('Out of milk') && m.body.includes('refund')), 'customer told why and about the refund');
  assert.equal((await cafe2('POST', `/api/staff/orders/${o.id}/status`, { status: 'delivered' })).status, 400, 'cancelled is closed');
  assert.equal((await cafe2('POST', `/api/staff/orders/${o.id}/payment`, { payment_status: 'verified' })).status, 400);
  assert.equal((await cafe2('POST', `/api/staff/orders/${o.id}/payment`, { payment_status: 'refunded' })).order.payment_status, 'refunded');
  assert.equal((await cust('POST', `/api/my/orders/${o.code}/payment`, { payment_ref: 'X' })).status, 400, 'no payment on cancelled');
  assert.equal((await admin('POST', `/api/staff/orders/${o.id}/reassign`, { merchant_id: 1 })).status, 400, 'no moving cancelled orders');
  r = await cafe2('GET', `/api/staff/orders/${o.id}`);
  assert.deepEqual(r.order.events.map((e) => e.text.split(' ')[0]), ['Order', 'Payment', 'Cancelled:', 'Payment']);
  assert.deepEqual(r.order.allowed, []);
  // delivered can't go back to pending; admin can reopen a cancelled order
  o = await place({ payment_method: 'cod', payment_ref: '' });
  await cafe2('POST', `/api/staff/orders/${o.id}/status`, { status: 'delivered' });
  assert.equal((await cafe2('POST', `/api/staff/orders/${o.id}/status`, { status: 'pending' })).status, 400);
  assert.equal((await cafe2('POST', `/api/staff/orders/${o.id}/status`, { status: 'cancelled', reason: 'oops' })).status, 400);
  assert.equal((await cafe2('POST', `/api/staff/orders/${o.id}/status`, { status: 'completed' })).ok, true);
  assert.equal((await admin('POST', `/api/staff/orders/${o.id}/status`, { status: 'delivered' })).ok, true, 'admin can correct');
  // customer cancels a pending GCash order → refund due, summary excludes it from "to verify"
  o = await place();
  r = await cust('POST', `/api/my/orders/${o.code}/cancel`); assert.equal(r.refund_due, true);
  r = await cafe2('GET', '/api/staff/orders?payment=pending_verification'); assert.ok(!r.orders.some((x) => x.id === o.id));
  r = await cafe2('GET', '/api/staff/summary'); assert.ok(r.summary.refunds_due >= 1);
}
// ---- customers can cancel their own upcoming reservation
{
  const fmt2 = (d) => new Date(Date.now() + 8 * 3600e3 + d * 86400e3).toISOString().slice(0, 10);
  r = await cust('POST', '/api/reservations', { event_name: 'Cancel me', pax: 10, event_date: fmt2(2), event_time: '12:00' });
  const id = (await cust('GET', '/api/my/reservations')).reservations.find((x) => x.code === r.code).id;
  const other = client(); await other('POST', '/api/auth/register', { name: 'Other', mobile: '09175550000', location: 'X', password: 'otherpass1' });
  assert.equal((await other('POST', `/api/my/reservations/${id}/cancel`)).status, 404, 'not their reservation');
  assert.equal((await cust('POST', `/api/my/reservations/${id}/cancel`)).ok, true);
  assert.equal((await cust('POST', `/api/my/reservations/${id}/cancel`)).status, 400);
}

// ---- staff accounts: super admin, admin, multi-shop staff
{
  const users = (await admin('GET', '/api/staff/users')).users;
  assert.equal(users.find((u) => u.username === 'owner').is_owner, 1, 'setup account is super admin');
  r = await admin('POST', '/api/staff/users', { username: 'Jainins.Store1@gmail.com', role: 'owner', password: 'superpass1' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal((await admin('POST', '/api/staff/users', { username: 'janica', role: 'admin', password: 'janicapass1' })).ok, true);
  assert.equal((await admin('POST', '/api/staff/users', { username: 'San Juan', role: 'merchant', merchant_id: 2, password: 'sanjuanpass1' })).ok, true, 'spaces allowed');
  r = await admin('POST', '/api/staff/users', { username: 'siquijor', role: 'merchant', merchant_ids: [1, 5], password: 'siqpass123' });
  assert.equal(r.ok, true, JSON.stringify(r));
  const sup = client(), jan = client(), siq = client(), sj = client();
  assert.equal((await sup('POST', '/api/staff/login', { username: 'jainins.store1@gmail.com', password: 'superpass1' })).ok, true);
  assert.equal((await jan('POST', '/api/staff/login', { username: 'janica', password: 'janicapass1' })).ok, true);
  assert.equal((await sj('POST', '/api/staff/login', { username: ' san  juan ', password: 'sanjuanpass1' })).ok, true, 'login is forgiving about case/spaces');
  assert.equal((await siq('POST', '/api/staff/login', { username: 'Siquijor', password: 'siqpass123' })).ok, true);
  // admin (not super) can manage shop staff but not admins
  assert.equal((await jan('POST', '/api/staff/users', { username: 'x-admin', role: 'admin', password: 'xadminpass1' })).status, 403);
  assert.equal((await jan('POST', '/api/staff/users', { username: 'helper', role: 'assistant', password: 'helperpass1' })).ok, true);
  const list = (await jan('GET', '/api/staff/users')).users;
  const supId = list.find((u) => u.username === 'jainins.store1@gmail.com').id;
  assert.equal((await jan('DELETE', `/api/staff/users/${supId}`)).status, 403);
  assert.equal((await jan('PUT', `/api/staff/users/${supId}`, { password: 'hackedpass1' })).status, 403);
  // multi-shop staff sees both shops' orders, nobody else's
  const me = (await siq('GET', '/api/staff/me')).staff;
  assert.deepEqual(me.merchant_ids, [1, 5]); assert.equal(me.merchants.length, 2);
  const all = (await admin('GET', '/api/staff/orders')).orders;
  const seen = (await siq('GET', '/api/staff/orders')).orders;
  assert.ok(seen.length > 0 && seen.every((o) => [1, 5].includes(o.merchant_id)));
  assert.equal(seen.length, all.filter((o) => [1, 5].includes(o.merchant_id)).length);
  const bistroOrder = seen.find((o) => o.merchant_id === 5);
  if (bistroOrder) assert.equal((await siq('GET', `/api/staff/orders/${bistroOrder.id}`)).order.merchant_id, 5);
  assert.ok((await siq('GET', '/api/staff/reservations')).reservations.every((x) => x.merchant_id === 5));
  const sjOrder = all.find((o) => o.merchant_id === 2);
  assert.equal((await siq('GET', `/api/staff/orders/${sjOrder.id}`)).status, 404);
  // reset password → temporary, must change; super admin can't be demoted if last... (two exist here)
  const siqId = list.find((u) => u.username === 'siquijor').id;
  assert.equal((await jan('PUT', `/api/staff/users/${siqId}`, { password: 'newtemp1234', role: 'merchant', merchant_ids: [1, 5] })).ok, true);
  assert.equal((await siq('GET', '/api/staff/me')).staff, null, 'old session ended after reset');
  const ownerId = list.find((u) => u.username === 'owner').id;
  assert.equal((await sup('PUT', `/api/staff/users/${ownerId}`, { role: 'admin' })).ok, true, 'one of two super admins can be demoted');
  const supSelfDemote = await admin('PUT', `/api/staff/users/${supId}`, { role: 'admin' });
  assert.equal(supSelfDemote.status, 403, 'owner was demoted, so can no longer change admins');
}

// ---- QR Ph payments and shop payment details
{
  const cat = await cust('GET', '/api/catalog');
  const m1 = cat.merchants.find((m) => m.id === 1);
  const latte = cat.products.find((p) => p.name === 'Cafe Latte');
  r = await cust('POST', '/api/checkout', { items: [{ product_id: latte.id, merchant_id: 1, qty: 1, opts: { 0: 0 } }], fulfillment: 'pickup', payment_method: 'qrph' });
  assert.equal(r.ok, true, JSON.stringify(r));
  const mine = (await cust('GET', '/api/my/orders')).orders.find((o) => o.code === r.orders[0].code);
  assert.equal(mine.payment_channel, 'QR Ph'); assert.equal(mine.payment_status, 'unpaid');
  assert.equal((await cust('POST', `/api/my/orders/${mine.code}/payment`, { payment_method: 'qrph', payment_ref: 'QR-7788' })).ok, true);
  const after = (await cust('GET', '/api/my/orders')).orders.find((o) => o.code === mine.code);
  assert.equal(after.payment_channel, 'QR Ph'); assert.equal(after.payment_status, 'pending_verification');
  assert.equal((await admin('PUT', '/api/staff/merchants/3', { gcash_number: '0917-000-1111', gcash_name: 'Pangi Shop', qr_url: 'javascript:alert(1)' })).status, 400, 'unsafe QR link refused');
  assert.equal((await admin('PUT', '/api/staff/merchants/3', { gcash_number: '0917-000-1111', gcash_name: 'Pangi Shop' })).ok, true);
  assert.equal((await cust('GET', '/api/catalog')).merchants.find((m) => m.id === 3).gcash_number, '0917-000-1111');
}

// ---- central payments: admin switches payment types; one transfer covers a multi-shop checkout
{
  let cat = await cust('GET', '/api/catalog');
  assert.equal(cat.payments.gcash_number, '0906-562-6018'); assert.equal(cat.payments.qr_url, '/pay/qrph-jainins.png');
  assert.equal(cat.payments.enabled.gcash, true); assert.equal(cat.payments.enabled.bank, false);
  const latte = cat.products.find((p) => p.name === 'Cafe Latte'), roses = cat.products.find((p) => p.name.startsWith('Dozen Red'));
  assert.equal((await cafe2('PUT', '/api/staff/payments', { enabled: { gcash: false } })).status, 403, 'shop staff cannot change payments');
  assert.equal((await admin('PUT', '/api/staff/payments', { enabled: { bank: true } })).status, 400, 'bank needs details first');
  assert.equal((await admin('PUT', '/api/staff/payments', { enabled: { gcash: false } })).ok, true);
  cat = await cust('GET', '/api/catalog'); assert.equal(cat.payments.enabled.gcash, false);
  const items = [{ product_id: latte.id, merchant_id: 1, qty: 1, opts: { 0: 0 } }, { product_id: roses.id, merchant_id: 6, qty: 1 }];
  assert.equal((await cust('POST', '/api/checkout', { items, fulfillment: 'delivery', address: 'x', payment_method: 'gcash' })).status, 400, 'disabled method refused');
  // admin phone orders may still record GCash
  assert.equal((await admin('POST', '/api/staff/orders', { merchant_id: 1, customer_name: 'Walk-in', customer_contact: '0918', items: [{ product_id: latte.id, qty: 1, opts: { 0: 0 } }], fulfillment: 'pickup', payment_method: 'gcash', payment_ref: 'G1' })).ok, true);
  assert.equal((await admin('PUT', '/api/staff/payments', { enabled: { gcash: true } })).ok, true);
  assert.equal((await admin('PUT', '/api/staff/payments', { enabled: { gcash: false, qrph: false, cod: false, pay_at_branch: false } })).status, 400, 'at least one on');
  r = await cust('POST', '/api/checkout', { items, fulfillment: 'delivery', address: 'x', payment_method: 'qrph' });
  assert.equal(r.orders.length, 2);
  const [a, b] = r.orders;
  assert.equal((await cust('POST', `/api/my/orders/${a.code}/payment`, { payment_method: 'qrph', payment_ref: 'QR-ONE' })).ok, true);
  let mine = (await cust('GET', '/api/my/orders')).orders.filter((o) => [a.code, b.code].includes(o.code));
  assert.ok(mine.every((o) => o.payment_ref === 'QR-ONE' && o.payment_status === 'pending_verification'), 'one ref covers both orders');
  r = await admin('POST', `/api/staff/orders/${a.id}/payment`, { payment_status: 'verified' });
  mine = (await cust('GET', '/api/my/orders')).orders.filter((o) => [a.code, b.code].includes(o.code));
  assert.ok(mine.every((o) => o.payment_status === 'verified'), 'verifying the transfer verifies all its orders');
}
console.log('ALL TESTS PASSED');
