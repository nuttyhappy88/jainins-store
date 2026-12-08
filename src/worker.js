// Jainin's Online Store — Cloudflare Worker API
// Static files in /public are served by Workers Static Assets; everything under /api/* lands here.

const SESSION_DAYS = 30;
const BISTRO_PRICE_PER_PAX = 450;   // buffet setup
const BISTRO_MIN_PAX = 30;          // buffet setup
const BISTRO_MIN_DAYS_AHEAD = 3;    // buffet setup
const TABLE_MIN_PAX = 10;           // group table reservation
const BISTRO_DEFAULT_HOURS = ['11:00', '21:00'];

const ORDER_STATUSES = ['pending', 'confirmed', 'preparing', 'dispatched', 'delivered', 'completed', 'cancelled'];
const PAYMENT_STATUSES = ['unpaid', 'pending_verification', 'verified', 'rejected', 'refund_due', 'refunded'];
// Which status a shop may move an order to: any later step (skipping is fine), one step back to undo a mis-tap,
// and cancel before delivery. Delivered orders can only be completed (or undone one step); completed and cancelled
// orders are closed, and only admin can reopen them.
const FLOW = ['pending', 'confirmed', 'preparing', 'dispatched', 'delivered', 'completed'];
function allowedMoves(role, status) {
  if (role === 'admin') return ORDER_STATUSES.filter((x) => x !== status);
  const i = FLOW.indexOf(status);
  if (i < 0 || status === 'completed') return [];
  const moves = FLOW.slice(i + 1);
  if (i > 0) moves.push(FLOW[i - 1]);
  if (i < FLOW.indexOf('delivered')) moves.push('cancelled');
  return moves;
}
const PAID_STATES = ['verified', 'pending_verification'];
async function logEvent(env, orderId, actor, text) {
  await env.DB.prepare('INSERT INTO order_events (order_id, actor, text) VALUES (?,?,?)').bind(orderId, actor, text).run();
}
const STATUS_WORDS = { pending: 'waiting for store', confirmed: 'confirmed', preparing: 'preparing', dispatched: 'out for delivery', delivered: 'delivered', completed: 'completed', cancelled: 'cancelled' };
const statusWord = (st, fulfillment) => fulfillment === 'pickup' && st === 'dispatched' ? 'ready for pickup' : fulfillment === 'pickup' && st === 'delivered' ? 'picked up' : STATUS_WORDS[st] || st;
const PAY_WORDS = { unpaid: 'unpaid', pending_verification: 'pending verification', verified: 'verified (paid)', rejected: 'rejected', refund_due: 'refund due', refunded: 'refunded' };
const staffActor = (s) => s.role === 'admin' ? `Admin (${s.username})` : `${s.name || s.username}`;
// Cancel an order: record who and why, flag a refund if money was sent, and tell the customer in the shop chat
async function cancelOrder(env, o, { by, actor, reason, staffId }) {
  const refund = PAID_STATES.includes(o.payment_status) && ['gcash', 'bank'].includes(o.payment_method);
  await env.DB.prepare(`UPDATE orders SET status = 'cancelled', cancel_reason = ?, cancelled_by = ?,
      payment_status = CASE WHEN ? THEN 'refund_due' ELSE payment_status END, updated_at = datetime('now') WHERE id = ?`)
    .bind(reason, by, refund ? 1 : 0, o.id).run();
  await logEvent(env, o.id, actor, `Cancelled: ${reason}${refund ? ' · refund due' : ''}`);
  if (o.customer_id && by !== 'customer') {
    const paidVia = o.payment_channel || (o.payment_method === 'bank' ? 'bank transfer' : 'GCash');
    await env.DB.prepare('INSERT INTO messages (customer_id, merchant_id, sender, staff_id, body) VALUES (?,?,?,?,?)').bind(
      o.customer_id, o.merchant_id, 'staff', staffId ?? null,
      `Sorry, we had to cancel your order ${o.code}. Reason: ${reason}.${refund ? ` We'll refund your ${paidVia} payment of ₱${o.total} and message you once it's sent.` : ''}`
    ).run();
  }
  return refund;
}
const PAYMENT_METHODS = ['gcash', 'qrph', 'maya', 'bank', 'cod', 'pay_at_branch'];
// stored method (DB constraint) and the channel shown to people
const PAY_CHANNEL = { gcash: ['gcash', 'GCash'], qrph: ['gcash', 'QR Ph'], maya: ['gcash', 'Maya'], bank: ['bank', 'Bank transfer'], cod: ['cod', 'Cash on delivery'], pay_at_branch: ['pay_at_branch', 'Pay at branch'] };
const RESERVATION_STATUSES = ['pending', 'confirmed', 'downpayment_paid', 'completed', 'cancelled'];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/media/') && request.method === 'GET') return serveMedia(env, url);
    if (!url.pathname.startsWith('/api/')) {
      return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not found', { status: 404 });
    }
    try {
      return await route(request, env, url);
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status);
      console.error(err);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  },
};

// ---------------------------------------------------------------- uploaded photos (R2)
async function serveMedia(env, url) {
  const key = decodeURIComponent(url.pathname.slice('/media/'.length));
  if (!/^uploads\/[\w/.-]+$/.test(key) || key.includes('..')) return new Response('Not found', { status: 404 });
  const headers = new Headers({ 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=31536000, immutable' });
  if (env.MEDIA) { // R2, if it has been enabled
    const obj = await env.MEDIA.get(key);
    if (obj) { obj.writeHttpMetadata(headers); headers.set('etag', obj.httpEtag); return new Response(obj.body, { headers }); }
  }
  if (env.MEDIA_KV) { // KV
    const { value, metadata } = await env.MEDIA_KV.getWithMetadata(key, { type: 'stream', cacheTtl: 86400 });
    if (value) { headers.set('content-type', metadata?.type || 'application/octet-stream'); return new Response(value, { headers }); }
  }
  return new Response('Not found', { status: 404 });
}

// ---------------------------------------------------------------- helpers

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

async function body(request) {
  try { return await request.json(); } catch { fail(400, 'Invalid JSON body'); }
}

const str = (v, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const int = (v) => { const n = Number.parseInt(v, 10); return Number.isFinite(n) ? n : null; };
const money = (n) => Math.round(n * 100) / 100;

function getCookie(request, name) {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

function cookie(name, value, maxAgeSeconds) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

function randomToken(bytes = 32) {
  const arr = crypto.getRandomValues(new Uint8Array(bytes));
  return [...arr].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function randomCode(prefix) {
  const d = new Date(Date.now() + 8 * 3600e3); // Asia/Manila date in the code
  const ymd = d.toISOString().slice(2, 10).replace(/-/g, '');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rnd = crypto.getRandomValues(new Uint8Array(5));
  return `${prefix}-${ymd}-${[...rnd].map((b) => alphabet[b % alphabet.length]).join('')}`;
}

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function hashPassword(password, saltB64) {
  const salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const iterations = 100000;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return `pbkdf2$${iterations}$${b64(salt)}$${b64(bits)}`;
}

async function verifyPassword(password, stored) {
  if (!stored) return false;
  const [, , salt, expected] = stored.split('$');
  const actual = (await hashPassword(password, salt)).split('$')[3];
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

function checkPassword(pw) {
  if (typeof pw !== 'string' || pw.length < 8) fail(400, 'Password must be at least 8 characters');
}

function normalizeMobile(m) {
  const digits = str(m, 30).replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (/^09\d{9}$/.test(digits)) return '+63' + digits.slice(1);
  if (/^639\d{9}$/.test(digits)) return '+' + digits;
  return digits;
}

async function createSession(env, kind, userId) {
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86400e3).toISOString();
  await env.DB.prepare('INSERT INTO sessions (token, kind, user_id, expires_at) VALUES (?, ?, ?, ?)')
    .bind(token, kind, userId, expires).run();
  return token;
}

async function sessionUser(request, env, kind) {
  const token = getCookie(request, kind === 'staff' ? 'ssid' : 'sid');
  if (!token) return null;
  const s = await env.DB.prepare('SELECT * FROM sessions WHERE token = ? AND kind = ?').bind(token, kind).first();
  if (!s || s.expires_at < new Date().toISOString()) return null;
  const table = kind === 'staff' ? 'staff' : 'customers';
  const user = await env.DB.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(s.user_id).first();
  if (user) delete user.password_hash;
  if (user && kind === 'staff') user.merchant_ids = await staffShops(env, user);
  return user;
}

async function requireCustomer(request, env) {
  const u = await sessionUser(request, env, 'customer');
  if (!u) fail(401, 'Please log in first');
  return u;
}

async function requireStaff(request, env, roles) {
  const u = await sessionUser(request, env, 'staff');
  if (!u) fail(401, 'Staff login required');
  if (roles && !roles.includes(u.role)) fail(403, 'Not allowed for your account');
  return u;
}

// Which merchant(s) a staff member may act on
function canActOnMerchant(staff, merchantId) {
  return staff.role === 'admin' || (staff.role === 'merchant' && (staff.merchant_ids || [staff.merchant_id]).includes(merchantId));
}
// Shops a staff account works for: its main shop plus any extra shops (one login can run e.g. Cafe Siquijor + Bistro)
async function staffShops(env, st) {
  if (st.role !== 'merchant' || !st.merchant_id) return [];
  const extra = (await env.DB.prepare('SELECT merchant_id FROM staff_shops WHERE staff_id = ? ORDER BY merchant_id').bind(st.id).all()).results.map((r) => r.merchant_id);
  return [st.merchant_id, ...extra.filter((x) => x !== st.merchant_id)];
}
// SQL filter for a shop staff account's shops; null for admin
function shopScope(st, col) {
  if (st.role !== 'merchant') return null;
  const ids = st.merchant_ids?.length ? st.merchant_ids : [st.merchant_id];
  return { sql: `${col} IN (${ids.map(() => '?').join(',')})`, args: ids };
}

// ---------------------------------------------------------------- time, hours, schedules (Asia/Manila)
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function manilaNow() {
  const t = new Date(Date.now() + 8 * 3600e3);
  return { day: t.getUTCDay(), hm: t.toISOString().slice(11, 16), date: t.toISOString().slice(0, 10), ts: Date.now() };
}
// "YYYY-MM-DDTHH:MM" typed by a customer in Manila time
function manilaAt(local) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(local || '');
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
  return { day: d.getUTCDay(), hm: `${m[4]}:${m[5]}`, date: `${m[1]}-${m[2]}-${m[3]}`, ts: d.getTime() - 8 * 3600e3 };
}
const parseJson = (raw, fallback) => { if (!raw) return fallback; try { return typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return fallback; } };
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const to12 = (hm) => { const [h, mi] = hm.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(mi).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
// hours: {"0": ["07:00","21:00"] | null, ... "6": ...}; no hours set = not enforced
function withinHours(hours, at) {
  if (!hours) return true;
  const h = hours[at.day];
  if (!h) return false;
  const [o, c] = h;
  return c > o ? at.hm >= o && at.hm < c : at.hm >= o || at.hm < c;
}
function nextOpening(hours, at) {
  if (!hours) return null;
  for (let i = 0; i < 7; i++) {
    const day = (at.day + i) % 7;
    const h = hours[day];
    if (!h) continue;
    if (i === 0 && at.hm >= h[0]) continue;
    return `Opens ${i === 0 ? 'today' : i === 1 ? 'tomorrow' : DAY_NAMES[day]} ${to12(h[0])}`;
  }
  return null;
}
function cleanHours(v) {
  if (v === null || v === '') return null;
  if (typeof v !== 'object') fail(400, 'Invalid opening hours');
  const out = {};
  for (let d = 0; d < 7; d++) {
    const h = v[d] ?? v[String(d)];
    if (!h) { out[d] = null; continue; }
    if (!Array.isArray(h) || !HM.test(h[0]) || !HM.test(h[1]) || h[0] === h[1]) fail(400, `Check the hours for ${DAY_NAMES[d]} (use HH:MM)`);
    out[d] = [h[0], h[1]];
  }
  return out;
}
// item schedule: {days:[0..6], from:"11:00", to:"21:00"}; missing parts = no limit
function scheduleOk(sch, at) {
  if (!sch) return true;
  if (Array.isArray(sch.days) && sch.days.length && !sch.days.includes(at.day)) return false;
  if (sch.from && at.hm < sch.from) return false;
  if (sch.to && at.hm >= sch.to) return false;
  return true;
}
function describeSchedule(sch) {
  if (!sch) return '';
  const days = Array.isArray(sch.days) && sch.days.length && sch.days.length < 7
    ? (sch.days.length === 2 && sch.days.includes(0) && sch.days.includes(6) ? 'weekends' : sch.days.map((d) => DAY_NAMES[d]).join(', ')) : 'daily';
  const time = sch.from && sch.to ? `${to12(sch.from)}–${to12(sch.to)}` : sch.from ? `from ${to12(sch.from)}` : sch.to ? `until ${to12(sch.to)}` : '';
  return `Available ${days}${time ? ' ' + time : ''}`;
}
function cleanSchedule(v) {
  if (!v || (typeof v === 'object' && !v.days?.length && !v.from && !v.to)) return null;
  const days = [...new Set((Array.isArray(v.days) ? v.days : []).map(int).filter((d) => d >= 0 && d <= 6))].sort();
  const from = v.from ? str(v.from, 5) : null;
  const to = v.to ? str(v.to, 5) : null;
  if ((from && !HM.test(from)) || (to && !HM.test(to))) fail(400, 'Use HH:MM for item times');
  return { days, from, to };
}
// delivery areas: [{area, fee}]
function cleanZones(v) {
  if (!v) return [];
  if (!Array.isArray(v)) fail(400, 'Invalid delivery areas');
  return v.slice(0, 60).map((z) => ({ area: str(z.area, 60), fee: money(Math.max(0, Number(z.fee) || 0)) })).filter((z) => z.area);
}

// ---------------------------------------------------------------- catalog

async function loadCatalog(env, includeUnavailable = false) {
  const merchants = (await env.DB.prepare('SELECT * FROM merchants ORDER BY id').all()).results;
  const products = (await env.DB.prepare(
    `SELECT * FROM products ${includeUnavailable ? '' : 'WHERE available = 1'} ORDER BY sort_order, category, name`
  ).all()).results;
  // shops that paused an item they normally sell (sold out, not today)
  const paused = new Map();
  for (const h of (await env.DB.prepare('SELECT product_id, merchant_id FROM product_hidden').all()).results) {
    if (!paused.has(h.product_id)) paused.set(h.product_id, new Set());
    paused.get(h.product_id).add(h.merchant_id);
  }
  const now = manilaNow();
  for (const m of merchants) {
    m.hours_week = parseJson(m.hours_json, null);
    delete m.hours_json;
    m.delivery_zones = parseJson(m.delivery_zones, []);
    m.open_now = !!m.is_open && withinHours(m.hours_week, now);
    m.next_open = m.is_open && !m.open_now ? nextOpening(m.hours_week, now) : null;
  }
  const byId = new Map(merchants.map((m) => [m.id, m]));
  // extra shops an item is sold at, across brands (e.g. specialty cakes at every shop but the flower shop)
  const outlets = new Map();
  for (const o of (await env.DB.prepare('SELECT product_id, merchant_id FROM product_outlets').all()).results) {
    if (!outlets.has(o.product_id)) outlets.set(o.product_id, []);
    outlets.get(o.product_id).push(o.merchant_id);
  }
  for (const p of products) {
    const owner = byId.get(p.merchant_id);
    const ids = new Set(p.brand_shared && owner
      ? merchants.filter((m) => m.brand === owner.brand).map((m) => m.id)
      : [p.merchant_id]);
    for (const mid of outlets.get(p.id) || []) if (byId.has(mid)) ids.add(mid);
    const off = paused.get(p.id) || new Set();
    p.merchant_ids = merchants.map((m) => m.id).filter((id) => ids.has(id) && (includeUnavailable || !off.has(id)));
    p.paused_ids = [...off].filter((id) => ids.has(id));
    p.outlet_ids = outlets.get(p.id) || [];
    p.options = parseOptions(p.options);
    p.schedule = parseJson(p.schedule, null);
    p.schedule_text = describeSchedule(p.schedule);
    p.available_now = scheduleOk(p.schedule, now);
  }
  return { merchants, products };
}

// Item options: [{name, type: 'one'|'many', choices: [{label, add}]}]
function parseOptions(raw) {
  if (!raw) return [];
  try { const v = typeof raw === 'string' ? JSON.parse(raw) : raw; return Array.isArray(v) ? v : []; } catch { return []; }
}
function cleanOptions(v) {
  const groups = parseOptions(v);
  if (groups.length > 8) fail(400, 'Too many option groups');
  return groups.map((g) => {
    const name = str(g.name, 40);
    const choices = (Array.isArray(g.choices) ? g.choices : []).slice(0, 30)
      .map((c) => ({ label: str(c.label, 80), add: money(Math.max(-100000, Math.min(100000, Number(c.add) || 0))) }))
      .filter((c) => c.label);
    if (!name || !choices.length) fail(400, 'Each option group needs a name and at least one choice');
    return { name, type: g.type === 'many' ? 'many' : 'one', choices };
  });
}
// Turns a cart line's picks into a unit price and a label like "Pork · Iced · + Bacon"
function applyOptions(p, picks) {
  let price = p.price;
  const parts = [];
  const sel = picks && typeof picks === 'object' ? picks : {};
  p.options.forEach((g, gi) => {
    const raw = sel[gi];
    if (g.type === 'one') {
      const idx = raw === undefined || raw === null ? 0 : int(raw);
      const c = g.choices[idx];
      if (!c) fail(400, `Choose a ${g.name.toLowerCase()} for ${p.name}`);
      price += c.add; parts.push(c.label);
    } else {
      const list = [...new Set((Array.isArray(raw) ? raw : []).map(int))];
      for (const idx of list) {
        const c = g.choices[idx];
        if (!c) fail(400, `Invalid ${g.name.toLowerCase()} for ${p.name}`);
        price += c.add; parts.push(`+ ${c.label}`);
      }
    }
  });
  return { price: money(price), label: parts.length ? `${p.name} (${parts.join(', ')})` : p.name };
}

async function saveOutlets(env, productId, ownerId, list) {
  const ids = [...new Set((Array.isArray(list) ? list : []).map(int).filter((x) => x && x !== ownerId))];
  const stmts = [env.DB.prepare('DELETE FROM product_outlets WHERE product_id = ?').bind(productId)];
  for (const mid of ids) stmts.push(env.DB.prepare('INSERT INTO product_outlets (product_id, merchant_id) SELECT ?, id FROM merchants WHERE id = ?').bind(productId, mid));
  await env.DB.batch(stmts);
}

// Validates items and groups them per merchant with server-side prices
async function priceItems(env, items, at = null) {
  const when = at || manilaNow();
  if (!Array.isArray(items) || items.length === 0) fail(400, 'Your cart is empty');
  if (items.length > 100) fail(400, 'Too many items');
  const { merchants, products } = await loadCatalog(env);
  const mById = new Map(merchants.map((m) => [m.id, m]));
  const pById = new Map(products.map((p) => [p.id, p]));
  const groups = new Map();
  for (const it of items) {
    const p = pById.get(int(it.product_id));
    const mid = int(it.merchant_id);
    const qty = int(it.qty);
    if (!p) fail(400, 'An item in your cart is no longer available');
    if (!p.merchant_ids.includes(mid)) fail(400, `${p.name} is not sold at that branch`);
    if (!qty || qty < 1 || qty > 999) fail(400, `Invalid quantity for ${p.name}`);
    const m = mById.get(mid);
    if (!m.is_open) fail(400, `${m.name} is not accepting orders right now`);
    if (!withinHours(m.hours_week, when)) {
      fail(400, at ? `${m.name} is closed at the time you picked` : `${m.name} is closed right now${m.next_open ? ` (${m.next_open.toLowerCase()})` : ''}. Pick a later time to pre-order.`);
    }
    if (!scheduleOk(p.schedule, when)) fail(400, `${p.name}: ${p.schedule_text.toLowerCase()}`);
    if (!groups.has(mid)) groups.set(mid, { merchant: m, lines: [], subtotal: 0 });
    const g = groups.get(mid);
    const { price, label } = applyOptions(p, it.opts);
    g.lines.push({ product_id: p.id, name: label, price, qty });
    g.subtotal = money(g.subtotal + price * qty);
  }
  return [...groups.values()];
}

async function insertOrder(env, g, o) {
  let fee = 0;
  if (o.fulfillment === 'delivery') {
    const zones = g.merchant.delivery_zones || [];
    if (zones.length) {
      const z = zones.find((x) => x.area.toLowerCase() === (o.delivery_area || '').toLowerCase());
      if (!z) fail(400, `${g.merchant.name} doesn't deliver to ${o.delivery_area || 'that area'}. Choose an area from the list or pick up.`);
      fee = z.fee;
    } else fee = g.merchant.delivery_fee;
  }
  const code = randomCode('JN');
  const paymentStatus = (o.payment_method === 'gcash' || o.payment_method === 'bank') && o.payment_ref
    ? 'pending_verification' : 'unpaid';
  const res = await env.DB.prepare(
    `INSERT INTO orders (code, checkout_id, customer_id, merchant_id, placed_by_staff, customer_name, customer_contact,
       fulfillment, address, schedule_at, notes, payment_method, payment_ref, payment_status, subtotal, delivery_fee, total,
       delivery_area, payment_channel)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id`
  ).bind(code, o.checkout_id ?? null, o.customer_id ?? null, g.merchant.id, o.staff_id ?? null,
    o.customer_name, o.customer_contact, o.fulfillment, o.address || null, o.schedule_at || null, o.notes || null,
    o.payment_method, o.payment_ref || null, paymentStatus, g.subtotal, fee, money(g.subtotal + fee),
    o.delivery_area || null, o.payment_channel || null).first();
  await env.DB.batch(g.lines.map((l) =>
    env.DB.prepare('INSERT INTO order_items (order_id, product_id, name, price, qty) VALUES (?,?,?,?,?)')
      .bind(res.id, l.product_id, l.name, l.price, l.qty)));
  await logEvent(env, res.id, o.staff_id ? (o.actor || 'Admin') : o.customer_name, o.staff_id ? 'Order placed for the customer' : `Order placed${o.payment_ref ? ` · payment ref ${o.payment_ref}` : ''}`);
  return { id: res.id, code, merchant: g.merchant.name, total: money(g.subtotal + fee), payment_info: g.merchant.payment_info };
}

// ---------------------------------------------------------------- central payments (one account for all shops)
const PAY_TYPES = ['gcash', 'qrph', 'bank', 'cod', 'pay_at_branch'];
const PAYMENT_DEFAULTS = {
  enabled: { gcash: true, qrph: true, bank: false, cod: true, pay_at_branch: true },
  gcash_number: '', gcash_name: '', qr_url: '', qr_name: '', bank_info: '',
};
async function getPayments(env) {
  const row = await env.DB.prepare(`SELECT value FROM settings WHERE key = 'payments'`).first().catch(() => null);
  const v = row ? parseJson(row.value, {}) : {};
  return { ...PAYMENT_DEFAULTS, ...v, enabled: { ...PAYMENT_DEFAULTS.enabled, ...(v.enabled || {}) } };
}
// a method customers can pick: switched on, and its details are filled in
function payReady(pay, method) {
  if (method === 'maya') method = 'qrph';
  if (!pay.enabled[method]) return false;
  if (method === 'gcash') return !!pay.gcash_number;
  if (method === 'qrph') return !!pay.qr_url;
  if (method === 'bank') return !!pay.bank_info;
  return true;
}

function readOrderOptions(b, pay = null) {
  const fulfillment = b.fulfillment === 'pickup' ? 'pickup' : 'delivery';
  const payment_method = PAYMENT_METHODS.includes(b.payment_method) ? b.payment_method : null;
  if (!payment_method) fail(400, 'Choose a payment method');
  // customers can only use payment types the admin has switched on (admin's own orders may record any)
  if (pay && !payReady(pay, payment_method)) fail(400, 'That payment option is not available right now. Please choose another.');
  if (fulfillment === 'pickup' && payment_method === 'cod') fail(400, 'Cash on delivery is only for delivery orders');
  const address = str(b.address, 300);
  if (fulfillment === 'delivery' && !address) fail(400, 'Delivery address is required');
  const schedule_at = str(b.schedule_at, 40);
  let at = null;
  if (schedule_at) {
    at = manilaAt(schedule_at);
    if (!at) fail(400, 'Invalid date and time');
    if (at.ts < Date.now() - 10 * 60e3) fail(400, 'The time you picked has already passed');
    if (at.ts > Date.now() + 30 * 86400e3) fail(400, 'Orders can be scheduled up to 30 days ahead');
  }
  const [method, channel] = PAY_CHANNEL[payment_method];
  return {
    fulfillment, payment_method: method, payment_channel: channel, address, at,
    schedule_at,
    delivery_area: fulfillment === 'delivery' ? str(b.delivery_area, 60) : '',
    notes: str(b.notes, 500),
    payment_ref: str(b.payment_ref, 80),
  };
}

async function orderWithItems(env, id) {
  const order = await env.DB.prepare(
    `SELECT o.*, m.name AS merchant_name, m.location AS merchant_location, m.phone AS merchant_phone
       FROM orders o JOIN merchants m ON m.id = o.merchant_id WHERE o.id = ?`).bind(id).first();
  if (!order) return null;
  order.items = (await env.DB.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id').bind(id).all()).results;
  order.events = (await env.DB.prepare('SELECT actor, text, created_at FROM order_events WHERE order_id = ? ORDER BY id').bind(id).all()).results;
  return order;
}

// ---------------------------------------------------------------- staff accounts
const USERNAME_RE = /^[a-z0-9._@+-][a-z0-9 ._@+-]{1,78}[a-z0-9._@+-]$/;
const cleanUsername = (u) => String(u || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 80);
// role from the form: owner (super admin) | admin | merchant (shop staff) | assistant
function readStaffAccount(b, me) {
  const role = b.role === 'owner' ? 'owner' : ['admin', 'merchant', 'assistant'].includes(b.role) ? b.role : fail(400, 'Invalid role');
  if ((role === 'owner' || role === 'admin') && !me.is_owner) fail(403, 'Only a super admin can create or change admin accounts');
  const ids = role === 'merchant'
    ? [...new Set((Array.isArray(b.merchant_ids) ? b.merchant_ids : [b.merchant_id]).map(int).filter(Boolean))]
    : [];
  if (role === 'merchant' && !ids.length) fail(400, 'Choose the shop(s) for this account');
  return { role: role === 'owner' ? 'admin' : role, is_owner: role === 'owner' ? 1 : 0, merchant_ids: ids };
}
async function validShopIds(env, acct) {
  if (!acct.merchant_ids.length) return [];
  const found = (await env.DB.prepare(`SELECT id FROM merchants WHERE id IN (${acct.merchant_ids.map(() => '?').join(',')})`).bind(...acct.merchant_ids).all()).results.map((r) => r.id);
  if (found.length !== acct.merchant_ids.length) fail(400, 'Shop not found');
  return acct.merchant_ids;
}
async function setExtraShops(env, staffId, merchants) {
  await env.DB.prepare('DELETE FROM staff_shops WHERE staff_id = ?').bind(staffId).run();
  if (merchants.length > 1) {
    await env.DB.batch(merchants.slice(1).map((mid) => env.DB.prepare('INSERT INTO staff_shops (staff_id, merchant_id) VALUES (?,?)').bind(staffId, mid)));
  }
}

// ---------------------------------------------------------------- router

async function route(request, env, url) {
  const p = url.pathname.replace(/\/+$/, '');
  const m = request.method;
  let match;

  // ---------- public
  if (p === '/api/catalog' && m === 'GET') {
    const pay = await getPayments(env);
    return json({ ...(await loadCatalog(env)), payments: { ...pay, enabled: Object.fromEntries(PAY_TYPES.map((k) => [k, payReady(pay, k)])) } });
  }

  // First-run: create the first admin. Needs SETUP_KEY secret and an empty staff table.
  if (p === '/api/setup' && m === 'POST') {
    const b = await body(request);
    if (!env.SETUP_KEY || b.key !== env.SETUP_KEY) fail(403, 'Invalid setup key');
    const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM staff').first();
    if (count.n > 0) fail(409, 'Setup already done');
    checkPassword(b.password);
    const username = cleanUsername(b.username);
    if (!username) fail(400, 'Username required');
    await env.DB.prepare('INSERT INTO staff (username, name, role, password_hash, must_change, is_owner) VALUES (?,?,?,?,0,1)')
      .bind(username, str(b.name, 80) || 'Administrator', 'admin', await hashPassword(b.password)).run();
    return json({ ok: true });
  }

  // ---------- customer auth
  if (p === '/api/auth/register' && m === 'POST') {
    const b = await body(request);
    const name = str(b.name, 80);
    const email = str(b.email, 120).toLowerCase();
    const mobile = normalizeMobile(b.mobile);
    const location = str(b.location, 80);
    if (!name) fail(400, 'Name is required');
    if (!email && !mobile) fail(400, 'Enter an email or a mobile number');
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail(400, 'Invalid email');
    if (!location) fail(400, 'Location is required');
    checkPassword(b.password);
    const dupe = await env.DB.prepare('SELECT id FROM customers WHERE (email = ? AND ? <> \'\') OR (mobile = ? AND ? <> \'\')')
      .bind(email, email, mobile, mobile).first();
    if (dupe) fail(409, 'An account with that email or mobile already exists. Please log in.');
    const row = await env.DB.prepare(
      'INSERT INTO customers (name, email, mobile, location, address, password_hash) VALUES (?,?,?,?,?,?) RETURNING id'
    ).bind(name, email || null, mobile || null, location, str(b.address, 300) || null, await hashPassword(b.password)).first();
    const token = await createSession(env, 'customer', row.id);
    return json({ ok: true }, 200, { 'set-cookie': cookie('sid', token, SESSION_DAYS * 86400) });
  }

  if (p === '/api/auth/login' && m === 'POST') {
    const b = await body(request);
    const login = str(b.login, 120).toLowerCase();
    const user = await env.DB.prepare('SELECT * FROM customers WHERE email = ? OR mobile = ?')
      .bind(login, normalizeMobile(login) || login).first();
    if (!user || !(await verifyPassword(String(b.password || ''), user.password_hash))) fail(401, 'Wrong login or password');
    const token = await createSession(env, 'customer', user.id);
    return json({ ok: true }, 200, { 'set-cookie': cookie('sid', token, SESSION_DAYS * 86400) });
  }

  if (p === '/api/auth/logout' && m === 'POST') {
    const token = getCookie(request, 'sid');
    if (token) await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
    return json({ ok: true }, 200, { 'set-cookie': cookie('sid', '', 0) });
  }

  if (p === '/api/me' && m === 'GET') {
    return json({ user: await sessionUser(request, env, 'customer') });
  }

  if (p === '/api/me' && m === 'PUT') {
    const u = await requireCustomer(request, env);
    const b = await body(request);
    await env.DB.prepare('UPDATE customers SET name = ?, location = ?, address = ? WHERE id = ?')
      .bind(str(b.name, 80) || u.name, str(b.location, 80) || u.location, str(b.address, 300) || null, u.id).run();
    return json({ ok: true });
  }

  // ---------- customer orders
  if (p === '/api/checkout' && m === 'POST') {
    const u = await requireCustomer(request, env);
    const b = await body(request);
    const opts = readOrderOptions(b, await getPayments(env));
    const groups = await priceItems(env, b.items, opts.at);
    const checkout = await env.DB.prepare('INSERT INTO checkouts (customer_id) VALUES (?) RETURNING id').bind(u.id).first();
    const orders = [];
    for (const g of groups) {
      orders.push(await insertOrder(env, g, {
        ...opts, checkout_id: checkout.id, customer_id: u.id,
        customer_name: u.name, customer_contact: u.mobile || u.email,
      }));
    }
    return json({ ok: true, orders, grand_total: money(orders.reduce((s, o) => s + o.total, 0)) });
  }

  if (p === '/api/my/orders' && m === 'GET') {
    const u = await requireCustomer(request, env);
    const rows = (await env.DB.prepare(
      `SELECT o.*, m.name AS merchant_name, m.payment_info FROM orders o JOIN merchants m ON m.id = o.merchant_id
        WHERE o.customer_id = ? ORDER BY o.id DESC LIMIT 100`).bind(u.id).all()).results;
    const items = rows.length ? (await env.DB.prepare(
      `SELECT * FROM order_items WHERE order_id IN (${rows.map(() => '?').join(',')})`).bind(...rows.map((r) => r.id)).all()).results : [];
    for (const r of rows) r.items = items.filter((i) => i.order_id === r.id);
    return json({ orders: rows });
  }

  if ((match = p.match(/^\/api\/my\/orders\/([\w-]+)\/payment$/)) && m === 'POST') {
    const u = await requireCustomer(request, env);
    const b = await body(request);
    const ref = str(b.payment_ref, 80);
    if (!ref) fail(400, 'Enter the payment reference number');
    const [method, channel] = PAY_CHANNEL[['bank', 'maya', 'qrph'].includes(b.payment_method) ? b.payment_method : 'gcash'];
    const o = await env.DB.prepare('SELECT * FROM orders WHERE code = ? AND customer_id = ?').bind(match[1], u.id).first();
    if (!o) fail(404, 'Order not found');
    if (o.status === 'cancelled') fail(400, 'This order was cancelled, so no payment is needed');
    if (!['unpaid', 'rejected', 'pending_verification'].includes(o.payment_status)) fail(400, 'Payment already verified');
    // payments are central: one transfer covers every unpaid order from the same checkout
    const group = o.checkout_id ? (await env.DB.prepare(`SELECT * FROM orders WHERE checkout_id = ? AND customer_id = ? AND status <> 'cancelled'
        AND payment_status IN ('unpaid','rejected','pending_verification') AND payment_method IN ('gcash','bank')`).bind(o.checkout_id, u.id).all()).results : [o];
    for (const g of group.length ? group : [o]) {
      await env.DB.prepare(`UPDATE orders SET payment_method = ?, payment_channel = ?, payment_ref = ?, payment_status = 'pending_verification',
        updated_at = datetime('now') WHERE id = ?`).bind(method, channel, ref, g.id).run();
      await logEvent(env, g.id, u.name, `Sent ${channel || method} reference ${ref}${group.length > 1 ? ` (covers ${group.length} orders)` : ''}`);
    }
    return json({ ok: true });
  }

  if ((match = p.match(/^\/api\/my\/orders\/([\w-]+)\/cancel$/)) && m === 'POST') {
    const u = await requireCustomer(request, env);
    const o = await env.DB.prepare('SELECT * FROM orders WHERE code = ? AND customer_id = ?').bind(match[1], u.id).first();
    if (!o) fail(404, 'Order not found');
    if (o.status !== 'pending') fail(400, 'This order is already being processed. Please message the store.');
    const refund = await cancelOrder(env, o, { by: 'customer', actor: u.name, reason: 'Cancelled by the customer' });
    return json({ ok: true, refund_due: refund });
  }

  // ---------- customer messages (merchant id or "assistant")
  if (p === '/api/my/threads' && m === 'GET') {
    const u = await requireCustomer(request, env);
    const rows = (await env.DB.prepare(
      `SELECT merchant_id, MAX(id) AS last_id, COUNT(*) AS n FROM messages WHERE customer_id = ? GROUP BY merchant_id`
    ).bind(u.id).all()).results;
    return json({ threads: rows });
  }

  if ((match = p.match(/^\/api\/my\/messages\/(assistant|\d+)$/))) {
    const u = await requireCustomer(request, env);
    const merchantId = match[1] === 'assistant' ? null : int(match[1]);
    if (merchantId && !(await env.DB.prepare('SELECT id FROM merchants WHERE id = ?').bind(merchantId).first())) fail(404, 'Store not found');
    if (m === 'POST') {
      const text = str((await body(request)).body, 2000);
      if (!text) fail(400, 'Message is empty');
      await env.DB.prepare('INSERT INTO messages (customer_id, merchant_id, sender, body) VALUES (?,?,?,?)')
        .bind(u.id, merchantId, 'customer', text).run();
    }
    const rows = (await env.DB.prepare(
      `SELECT id, sender, body, created_at FROM messages WHERE customer_id = ? AND merchant_id IS ? ORDER BY id LIMIT 500`
    ).bind(u.id, merchantId).all()).results;
    return json({ messages: rows });
  }

  // ---------- Bistro reservations
  // Bistro reservations: a table for a group (10+), or a buffet setup (30+, ₱450 per person, 3 days ahead)
  if (p === '/api/reservations' && m === 'POST') {
    const u = await requireCustomer(request, env);
    const b = await body(request);
    const bistro = await env.DB.prepare(`SELECT * FROM merchants WHERE kind = 'bistro' AND id = ?`).bind(int(b.merchant_id)).first()
      || await env.DB.prepare(`SELECT * FROM merchants WHERE kind = 'bistro' ORDER BY id LIMIT 1`).first();
    if (!bistro) fail(400, 'Reservations are not available');
    const kind = b.kind === 'buffet' ? 'buffet' : 'table';
    const minPax = kind === 'buffet' ? BISTRO_MIN_PAX : TABLE_MIN_PAX;
    const eventName = str(b.event_name, 120);
    if (!eventName) fail(400, 'Give your event a name, e.g. "Ana\'s birthday dinner"');
    const pax = int(b.pax);
    if (!pax || pax < minPax) fail(400, `${kind === 'buffet' ? 'Buffet setups' : 'Group reservations'} are for at least ${minPax} guests`);
    if (pax > 1000) fail(400, 'Please message the Bistro for very large events');
    const date = str(b.event_date, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail(400, 'Choose a date');
    const time = str(b.event_time, 5);
    if (!HM.test(time)) fail(400, 'Choose a time');
    const at = manilaAt(`${date}T${time}`);
    if (!at || at.ts < Date.now() + 60 * 60e3) fail(400, 'Choose a date and time at least 1 hour from now');
    if (at.ts > Date.now() + 365 * 86400e3) fail(400, 'Reservations can be made up to a year ahead');
    const hours = parseJson(bistro.hours_json, null);
    const day = hours ? hours[at.day] : BISTRO_DEFAULT_HOURS;
    if (!day || time < day[0] || time >= day[1]) {
      fail(400, day ? `The Bistro is open ${to12(day[0])} to ${to12(day[1])} on that day. Choose a time in those hours.` : 'The Bistro is closed on that day');
    }
    if (kind === 'buffet') {
      const today = manilaNow().date;
      const minDate = new Date(Date.parse(today) + BISTRO_MIN_DAYS_AHEAD * 86400e3).toISOString().slice(0, 10);
      if (date < minDate) fail(400, `Buffet setups must be booked at least ${BISTRO_MIN_DAYS_AHEAD} days ahead (earliest: ${minDate})`);
    }
    const perPax = kind === 'buffet' ? BISTRO_PRICE_PER_PAX : 0;
    const code = randomCode('RS');
    await env.DB.prepare(
      `INSERT INTO reservations (code, customer_id, merchant_id, kind, event_name, event_date, event_time, pax, package, price_per_pax, total, notes)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
    ).bind(code, u.id, bistro.id, kind, eventName, date, time, pax, kind === 'buffet' ? 'buffet' : 'table', perPax, pax * perPax, str(b.notes, 1000) || null).run();
    return json({ ok: true, code, kind, total: pax * perPax });
  }

  if (p === '/api/my/reservations' && m === 'GET') {
    const u = await requireCustomer(request, env);
    const rows = (await env.DB.prepare('SELECT * FROM reservations WHERE customer_id = ? ORDER BY id DESC').bind(u.id).all()).results;
    return json({ reservations: rows });
  }

  if ((match = p.match(/^\/api\/my\/reservations\/(\d+)\/cancel$/)) && m === 'POST') {
    const u = await requireCustomer(request, env);
    const r = await env.DB.prepare('SELECT * FROM reservations WHERE id = ? AND customer_id = ?').bind(int(match[1]), u.id).first();
    if (!r) fail(404, 'Reservation not found');
    if (!['pending', 'confirmed'].includes(r.status)) {
      fail(400, r.status === 'cancelled' ? 'This reservation is already cancelled' : 'Please message the Bistro to change this reservation');
    }
    const at = manilaAt(`${r.event_date}T${r.event_time}`);
    if (at && at.ts < Date.now()) fail(400, 'This reservation has already passed');
    await env.DB.prepare(`UPDATE reservations SET status = 'cancelled' WHERE id = ?`).bind(r.id).run();
    await env.DB.prepare('INSERT INTO messages (customer_id, merchant_id, sender, body) VALUES (?,?,?,?)')
      .bind(u.id, r.merchant_id, 'customer', `I cancelled my reservation ${r.code} (${r.event_name || 'event'}, ${r.event_date} ${r.event_time}, ${r.pax} guests).`).run();
    return json({ ok: true });
  }

  // ================================================================ STAFF
  if (p === '/api/staff/login' && m === 'POST') {
    const b = await body(request);
    const s = await env.DB.prepare('SELECT * FROM staff WHERE username = ?').bind(cleanUsername(b.username)).first();
    if (!s || !(await verifyPassword(String(b.password || ''), s.password_hash))) fail(401, 'Wrong username or password');
    const token = await createSession(env, 'staff', s.id);
    return json({ ok: true }, 200, { 'set-cookie': cookie('ssid', token, 7 * 86400) });
  }

  if (p === '/api/staff/logout' && m === 'POST') {
    const token = getCookie(request, 'ssid');
    if (token) await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
    return json({ ok: true }, 200, { 'set-cookie': cookie('ssid', '', 0) });
  }

  if (p === '/api/staff/me' && m === 'GET') {
    const s = await sessionUser(request, env, 'staff');
    if (s && s.merchant_id && s.merchant_ids?.length) {
      s.merchant = await env.DB.prepare('SELECT * FROM merchants WHERE id = ?').bind(s.merchant_id).first();
      s.merchants = (await env.DB.prepare(`SELECT id, name FROM merchants WHERE id IN (${s.merchant_ids.map(() => '?').join(',')})`).bind(...s.merchant_ids).all()).results;
    }
    return json({ staff: s });
  }

  if (p === '/api/staff/password' && m === 'POST') {
    const s = await requireStaff(request, env);
    const b = await body(request);
    const full = await env.DB.prepare('SELECT password_hash FROM staff WHERE id = ?').bind(s.id).first();
    if (!(await verifyPassword(String(b.current || ''), full.password_hash))) fail(400, 'Current password is wrong');
    checkPassword(b.password);
    await env.DB.prepare('UPDATE staff SET password_hash = ?, must_change = 0 WHERE id = ?').bind(await hashPassword(b.password), s.id).run();
    return json({ ok: true });
  }

  // ---------- staff: orders
  if (p === '/api/staff/orders' && m === 'GET') {
    const s = await requireStaff(request, env, ['admin', 'merchant']);
    const where = [];
    const args = [];
    { const sc = shopScope(s, 'o.merchant_id'); if (sc) { where.push(sc.sql); args.push(...sc.args); } }
    if (url.searchParams.get('merchant_id') && (s.role === 'admin' || canActOnMerchant(s, int(url.searchParams.get('merchant_id'))))) { where.push('o.merchant_id = ?'); args.push(int(url.searchParams.get('merchant_id'))); }
    const status = url.searchParams.get('status');
    if (status === 'open') where.push(`o.status NOT IN ('delivered','completed','cancelled')`);
    else if (ORDER_STATUSES.includes(status)) { where.push('o.status = ?'); args.push(status); }
    if (url.searchParams.get('payment') === 'pending_verification') where.push(`o.payment_status = 'pending_verification' AND o.status <> 'cancelled'`);
    if (url.searchParams.get('payment') === 'refund_due') where.push(`o.payment_status = 'refund_due'`);
    const q = str(url.searchParams.get('q'), 60);
    if (q) { where.push('(o.code LIKE ? OR o.customer_name LIKE ?)'); args.push(`%${q}%`, `%${q}%`); }
    const rows = (await env.DB.prepare(
      `SELECT o.*, m.name AS merchant_name FROM orders o JOIN merchants m ON m.id = o.merchant_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY o.id DESC LIMIT 200`
    ).bind(...args).all()).results;
    return json({ orders: rows });
  }

  // Admin places an order and sends it to a branch (phone / walk-in / FB orders)
  if (p === '/api/staff/orders' && m === 'POST') {
    const s = await requireStaff(request, env, ['admin']);
    const b = await body(request);
    const opts = readOrderOptions(b);
    const customer_name = str(b.customer_name, 80);
    const customer_contact = str(b.customer_contact, 80);
    if (!customer_name || !customer_contact) fail(400, 'Customer name and contact are required');
    const targetMerchant = int(b.merchant_id);
    const items = (b.items || []).map((i) => ({ ...i, merchant_id: targetMerchant }));
    const groups = await priceItems(env, items, opts.at);
    const created = await insertOrder(env, groups[0], { ...opts, staff_id: s.id, actor: staffActor(s), customer_name, customer_contact });
    if (opts.payment_ref) {
      await env.DB.prepare(`UPDATE orders SET payment_status = 'verified' WHERE id = ?`).bind(created.id).run();
    }
    return json({ ok: true, order: created });
  }

  if ((match = p.match(/^\/api\/staff\/orders\/(\d+)$/)) && m === 'GET') {
    const s = await requireStaff(request, env, ['admin', 'merchant']);
    const o = await orderWithItems(env, int(match[1]));
    if (!o || !canActOnMerchant(s, o.merchant_id)) fail(404, 'Order not found');
    o.allowed = allowedMoves(s.role, o.status);
    return json({ order: o });
  }

  if ((match = p.match(/^\/api\/staff\/orders\/(\d+)\/(status|payment|reassign)$/)) && m === 'POST') {
    const s = await requireStaff(request, env, ['admin', 'merchant']);
    const o = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(int(match[1])).first();
    if (!o || !canActOnMerchant(s, o.merchant_id)) fail(404, 'Order not found');
    const b = await body(request);
    const actor = staffActor(s);
    if (match[2] === 'status') {
      if (!ORDER_STATUSES.includes(b.status)) fail(400, 'Invalid status');
      if (b.status === o.status) fail(400, `The order is already ${statusWord(o.status, o.fulfillment)}`);
      if (!allowedMoves(s.role, o.status).includes(b.status)) {
        fail(400, ['delivered', 'completed', 'cancelled'].includes(o.status)
          ? `This order is already ${statusWord(o.status, o.fulfillment)} and closed. Ask the admin if it needs to be reopened.`
          : `Can't change from ${statusWord(o.status, o.fulfillment)} to ${statusWord(b.status, o.fulfillment)}`);
      }
      if (b.status === 'cancelled') {
        const reason = str(b.reason, 300);
        if (reason.length < 3) fail(400, 'Give a reason for cancelling. The customer will see it.');
        await cancelOrder(env, o, { by: s.role === 'admin' ? 'admin' : 'shop', actor, reason, staffId: s.id });
      } else {
        await env.DB.prepare(`UPDATE orders SET status = ?, updated_at = datetime('now'),
          cancel_reason = CASE WHEN ? = 'cancelled' THEN NULL ELSE cancel_reason END,
          dispatched_at = CASE WHEN ? = 'dispatched' THEN datetime('now') ELSE dispatched_at END WHERE id = ?`)
          .bind(b.status, o.status, b.status, o.id).run();
        await logEvent(env, o.id, actor, o.status === 'cancelled' ? `Reopened as ${statusWord(b.status, o.fulfillment)}` : `Marked ${statusWord(b.status, o.fulfillment)}`);
      }
    } else if (match[2] === 'payment') {
      if (!PAYMENT_STATUSES.includes(b.payment_status)) fail(400, 'Invalid payment status');
      if (b.payment_status === o.payment_status) fail(400, `Payment is already ${PAY_WORDS[o.payment_status]}`);
      if (s.role !== 'admin') {
        if (o.status === 'cancelled' && !(o.payment_status === 'refund_due' && b.payment_status === 'refunded')) {
          fail(400, o.payment_status === 'refund_due' ? 'This order was cancelled. Send the refund, then mark it refunded.' : 'This order was cancelled');
        }
        if (['refund_due', 'refunded'].includes(b.payment_status) && o.status !== 'cancelled') fail(400, 'Refunds are for cancelled orders');
      }
      // one central transfer can cover several orders from the same checkout: verifying or rejecting it updates them all
      const siblings = ['verified', 'rejected'].includes(b.payment_status) && o.checkout_id && o.payment_ref && o.payment_status === 'pending_verification'
        ? (await env.DB.prepare(`SELECT id FROM orders WHERE checkout_id = ? AND payment_ref = ? AND payment_status = 'pending_verification' AND status <> 'cancelled' AND id <> ?`)
          .bind(o.checkout_id, o.payment_ref, o.id).all()).results : [];
      for (const id of [o.id, ...siblings.map((x) => x.id)]) {
        await env.DB.prepare(`UPDATE orders SET payment_status = ?, updated_at = datetime('now') WHERE id = ?`).bind(b.payment_status, id).run();
        await logEvent(env, id, actor, `Payment ${PAY_WORDS[b.payment_status]}${siblings.length ? ` (ref ${o.payment_ref}, ${siblings.length + 1} orders)` : ''}`);
      }
    } else {
      if (s.role !== 'admin') fail(403, 'Only admin can move orders between branches');
      if (!['pending', 'confirmed'].includes(o.status)) fail(400, 'Only orders that are waiting or confirmed can be moved to another branch');
      const target = await env.DB.prepare('SELECT * FROM merchants WHERE id = ?').bind(int(b.merchant_id)).first();
      if (!target) fail(400, 'Branch not found');
      if (target.id === o.merchant_id) fail(400, 'The order is already at that branch');
      // every item must also be sold at the target branch
      const { products } = await loadCatalog(env, true);
      const items = (await env.DB.prepare('SELECT product_id, name FROM order_items WHERE order_id = ?').bind(o.id).all()).results;
      for (const it of items) {
        const pr = products.find((x) => x.id === it.product_id);
        if (!pr || !pr.merchant_ids.includes(target.id)) fail(400, `${it.name} is not sold at ${target.name}`);
      }
      const from = await env.DB.prepare('SELECT name FROM merchants WHERE id = ?').bind(o.merchant_id).first();
      await env.DB.prepare(`UPDATE orders SET merchant_id = ?, updated_at = datetime('now') WHERE id = ?`).bind(target.id, o.id).run();
      await logEvent(env, o.id, actor, `Moved from ${from?.name} to ${target.name}`);
    }
    return json({ ok: true, order: await orderWithItems(env, o.id) });
  }

  if ((match = p.match(/^\/api\/staff\/orders\/(\d+)\/items\/(\d+)\/check$/)) && m === 'POST') {
    const s = await requireStaff(request, env, ['admin', 'merchant']);
    const o = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(int(match[1])).first();
    if (!o || !canActOnMerchant(s, o.merchant_id)) fail(404, 'Order not found');
    const b = await body(request);
    await env.DB.prepare('UPDATE order_items SET checked = ? WHERE id = ? AND order_id = ?')
      .bind(b.checked ? 1 : 0, int(match[2]), o.id).run();
    return json({ ok: true });
  }

  // ---------- staff: products
  if (p === '/api/staff/products' && m === 'GET') {
    const s = await requireStaff(request, env, ['admin', 'merchant']);
    const { merchants, products } = await loadCatalog(env, true);
    const visible = s.role === 'admin' ? products : products.filter((x) => x.merchant_ids.some((id) => s.merchant_ids.includes(id)));
    return json({ merchants, products: visible });
  }

  if (p === '/api/staff/products' && m === 'POST') {
    const s = await requireStaff(request, env, ['admin', 'merchant']);
    const b = await body(request);
    const merchantId = s.role === 'admin' || canActOnMerchant(s, int(b.merchant_id)) ? int(b.merchant_id) || s.merchant_id : s.merchant_id;
    if (!merchantId) fail(400, 'Choose a store');
    const name = str(b.name, 120);
    const price = Number(b.price);
    if (!name || !(price >= 0)) fail(400, 'Name and price are required');
    const row = await env.DB.prepare(
      `INSERT INTO products (merchant_id, brand_shared, name, description, category, subcategory, price, image_url, available, options, badge, sort_order)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id`
    ).bind(merchantId, b.brand_shared ? 1 : 0, name, str(b.description, 500) || null, str(b.category, 60) || null,
      str(b.subcategory, 60) || null, money(price), str(b.image_url, 500) || null, b.available === false ? 0 : 1,
      JSON.stringify(cleanOptions(b.options)), str(b.badge, 30) || null, int(b.sort_order) || 0).first();
    if (b.schedule !== undefined) await env.DB.prepare('UPDATE products SET schedule = ? WHERE id = ?').bind(JSON.stringify(cleanSchedule(b.schedule)), row.id).run();
    if (s.role === 'admin' && b.outlet_ids !== undefined) await saveOutlets(env, row.id, merchantId, b.outlet_ids);
    return json({ ok: true, id: row.id });
  }

  if ((match = p.match(/^\/api\/staff\/products\/(\d+)$/)) && m === 'PUT') {
    const s = await requireStaff(request, env, ['admin', 'merchant']);
    const pr = await env.DB.prepare('SELECT * FROM products WHERE id = ?').bind(int(match[1])).first();
    if (!pr || !canActOnMerchant(s, pr.merchant_id)) fail(403, 'You can only edit your own store’s items');
    const b = await body(request);
    const price = b.price === undefined ? pr.price : Number(b.price);
    if (!(price >= 0)) fail(400, 'Invalid price');
    const keep = (k, max) => (b[k] !== undefined ? str(b[k], max) || null : pr[k]);
    await env.DB.prepare(
      `UPDATE products SET name = ?, description = ?, category = ?, subcategory = ?, price = ?, image_url = ?, available = ?,
         brand_shared = ?, options = ?, badge = ?, sort_order = ? WHERE id = ?`
    ).bind(str(b.name, 120) || pr.name, keep('description', 500), keep('category', 60), keep('subcategory', 60), money(price),
      keep('image_url', 500),
      b.available === undefined ? pr.available : (b.available ? 1 : 0),
      b.brand_shared === undefined ? pr.brand_shared : (b.brand_shared ? 1 : 0),
      b.options === undefined ? pr.options : JSON.stringify(cleanOptions(b.options)),
      keep('badge', 30), b.sort_order === undefined ? pr.sort_order : int(b.sort_order) || 0, pr.id).run();
    if (b.schedule !== undefined) await env.DB.prepare('UPDATE products SET schedule = ? WHERE id = ?').bind(JSON.stringify(cleanSchedule(b.schedule)), pr.id).run();
    if (b.outlet_ids !== undefined) {
      if (s.role !== 'admin') fail(403, 'Only admin can choose which other shops sell an item');
      await saveOutlets(env, pr.id, pr.merchant_id, b.outlet_ids);
    }
    return json({ ok: true });
  }

  // Per-shop availability for one or many items:
  // available = sold and orderable there; paused = sold there but switched off (e.g. sold out); not_sold = admin removes it
  // Switch items on/off at one or more shops in one go:
  //   available = for sale there, paused = temporarily off (sold out), not_sold = off that shop's menu (admin)
  if (p === '/api/staff/products/availability' && m === 'POST') {
    const s = await requireStaff(request, env, ['admin', 'merchant']);
    const b = await body(request);
    const state = ['available', 'paused', 'not_sold'].includes(b.state) ? b.state : fail(400, 'Invalid state');
    const mids = [...new Set((Array.isArray(b.merchant_ids) ? b.merchant_ids : [b.merchant_id]).map(int).filter(Boolean))];
    if (!mids.length) fail(400, 'Choose at least one shop');
    for (const mid of mids) if (!canActOnMerchant(s, mid)) fail(403, 'You can only change items for your own shop');
    if (state === 'not_sold' && s.role !== 'admin') fail(403, 'Only admin can stop a shop from selling an item');
    const ids = [...new Set((Array.isArray(b.product_ids) ? b.product_ids : []).map(int).filter(Boolean))].slice(0, 1000);
    if (!ids.length) fail(400, 'Choose at least one item');
    const { merchants, products } = await loadCatalog(env, true);
    const byId = new Map(products.map((x) => [x.id, x]));
    const stmts = [];
    let changed = 0;
    for (const mid of mids) {
      const mm = merchants.find((x) => x.id === mid);
      if (!mm) fail(404, 'Shop not found');
      for (const id of ids) {
        const pr = byId.get(id);
        if (!pr) continue;
        const soldThere = pr.merchant_ids.includes(mid);
        const paused = pr.paused_ids.includes(mid);
        const viaOwnBrand = pr.merchant_id === mid || (pr.brand_shared && merchants.find((x) => x.id === pr.merchant_id)?.brand === mm.brand);
        if (state === 'available') {
          if (soldThere && !paused) continue;
          if (!soldThere && s.role !== 'admin') continue; // shops can only switch on what they already sell
          if (!soldThere) stmts.push(env.DB.prepare('INSERT OR IGNORE INTO product_outlets (product_id, merchant_id) VALUES (?, ?)').bind(id, mid));
          stmts.push(env.DB.prepare('DELETE FROM product_hidden WHERE product_id = ? AND merchant_id = ?').bind(id, mid));
        } else if (state === 'paused') {
          if (!soldThere || paused) continue;
          stmts.push(env.DB.prepare('INSERT OR IGNORE INTO product_hidden (product_id, merchant_id) VALUES (?, ?)').bind(id, mid));
        } else {
          if (!soldThere && !viaOwnBrand) continue;
          stmts.push(env.DB.prepare('DELETE FROM product_outlets WHERE product_id = ? AND merchant_id = ?').bind(id, mid));
          if (viaOwnBrand) stmts.push(env.DB.prepare('INSERT OR IGNORE INTO product_hidden (product_id, merchant_id) VALUES (?, ?)').bind(id, mid));
          else stmts.push(env.DB.prepare('DELETE FROM product_hidden WHERE product_id = ? AND merchant_id = ?').bind(id, mid));
        }
        changed++;
      }
    }
    for (let i = 0; i < stmts.length; i += 90) await env.DB.batch(stmts.slice(i, i + 90));
    return json({ ok: true, changed });
  }

  // ---------- staff: store settings
  if ((match = p.match(/^\/api\/staff\/merchants\/(\d+)$/)) && m === 'PUT') {
    const s = await requireStaff(request, env, ['admin', 'merchant']);
    const mid = int(match[1]);
    if (!canActOnMerchant(s, mid)) fail(403, 'Not your store');
    const cur = await env.DB.prepare('SELECT * FROM merchants WHERE id = ?').bind(mid).first();
    if (!cur) fail(404, 'Store not found');
    const b = await body(request);
    const keep = (k, max) => (b[k] !== undefined ? str(b[k], max) || null : cur[k]);
    const url = (k) => {
      const v = keep(k, 500);
      if (v && !/^(https:\/\/|\/(?!\/))/i.test(v)) fail(400, 'Photo links must start with https:// (or / for images hosted on this site)');
      return v;
    };
    await env.DB.prepare(`UPDATE merchants SET phone = ?, payment_info = ?, is_open = ?, delivery_fee = ?,
        tagline = ?, hours = ?, cover_url = ?, logo_url = ?, address = ?, hours_json = ?, delivery_zones = ?,
        gcash_number = ?, gcash_name = ?, qr_url = ? WHERE id = ?`)
      .bind(keep('phone', 40), keep('payment_info', 500),
        b.is_open === undefined ? cur.is_open : (b.is_open ? 1 : 0),
        b.delivery_fee === undefined ? cur.delivery_fee : money(Math.max(0, Number(b.delivery_fee) || 0)),
        keep('tagline', 140), keep('hours', 120), url('cover_url'), url('logo_url'), keep('address', 200),
        b.hours_week === undefined ? cur.hours_json : JSON.stringify(cleanHours(b.hours_week)),
        b.delivery_zones === undefined ? cur.delivery_zones : JSON.stringify(cleanZones(b.delivery_zones)),
        keep('gcash_number', 30), keep('gcash_name', 80), url('qr_url'), mid).run();
    return json({ ok: true });
  }

  // ---------- central payment settings (admin)
  if (p === '/api/staff/payments' && m === 'GET') {
    await requireStaff(request, env, ['admin']);
    return json({ payments: await getPayments(env) });
  }
  if (p === '/api/staff/payments' && m === 'PUT') {
    await requireStaff(request, env, ['admin']);
    const b = await body(request);
    const cur = await getPayments(env);
    const qr = b.qr_url === undefined ? cur.qr_url : str(b.qr_url, 500);
    if (qr && !/^(https:\/\/|\/(?!\/))/i.test(qr)) fail(400, 'QR image link must start with https:// (or / for images hosted on this site)');
    const next = {
      enabled: Object.fromEntries(PAY_TYPES.map((k) => [k, b.enabled && k in b.enabled ? !!b.enabled[k] : cur.enabled[k]])),
      gcash_number: b.gcash_number === undefined ? cur.gcash_number : str(b.gcash_number, 30),
      gcash_name: b.gcash_name === undefined ? cur.gcash_name : str(b.gcash_name, 80),
      qr_url: qr,
      qr_name: b.qr_name === undefined ? cur.qr_name : str(b.qr_name, 80),
      bank_info: b.bank_info === undefined ? cur.bank_info : str(b.bank_info, 500),
    };
    if (!PAY_TYPES.some((k) => payReady(next, k))) fail(400, 'Keep at least one payment option on');
    for (const k of PAY_TYPES) {
      if (next.enabled[k] && !payReady(next, k)) fail(400, `${{ gcash: 'GCash needs a number', qrph: 'QR Ph needs a QR image', bank: 'Bank transfer needs account details' }[k]} before it can be switched on`);
    }
    await env.DB.prepare(`INSERT INTO settings (key, value) VALUES ('payments', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).bind(JSON.stringify(next)).run();
    return json({ ok: true, payments: next });
  }

  // ---------- staff: accounts (admin only)
  // Staff accounts. Admins manage shop staff and assistants; only a super admin (is_owner) can add, change or
  // remove admin and super admin accounts.
  if (p === '/api/staff/users' && m === 'GET') {
    await requireStaff(request, env, ['admin']);
    const rows = (await env.DB.prepare(
      `SELECT s.id, s.username, s.name, s.role, s.is_owner, s.merchant_id, s.must_change, m.name AS merchant_name FROM staff s
       LEFT JOIN merchants m ON m.id = s.merchant_id ORDER BY s.is_owner DESC, s.role, s.username`).all()).results;
    const extra = (await env.DB.prepare('SELECT staff_id, merchant_id FROM staff_shops').all()).results;
    for (const r of rows) {
      r.merchant_ids = r.merchant_id ? [r.merchant_id, ...extra.filter((e) => e.staff_id === r.id && e.merchant_id !== r.merchant_id).map((e) => e.merchant_id)] : [];
    }
    return json({ users: rows });
  }

  if (p === '/api/staff/users' && m === 'POST') {
    const me = await requireStaff(request, env, ['admin']);
    const b = await body(request);
    const acct = readStaffAccount(b, me);
    const username = cleanUsername(b.username);
    if (!USERNAME_RE.test(username)) fail(400, 'Username: 3–80 characters (letters, numbers, spaces, . _ - @ +)');
    checkPassword(b.password);
    if (await env.DB.prepare('SELECT id FROM staff WHERE username = ?').bind(username).first()) fail(409, 'Username taken');
    const merchants = await validShopIds(env, acct);
    const row = await env.DB.prepare('INSERT INTO staff (username, name, role, merchant_id, password_hash, is_owner) VALUES (?,?,?,?,?,?) RETURNING id')
      .bind(username, str(b.name, 80) || username, acct.role, merchants[0] ?? null, await hashPassword(b.password), acct.is_owner).first();
    await setExtraShops(env, row.id, merchants);
    return json({ ok: true, id: row.id });
  }

  if ((match = p.match(/^\/api\/staff\/users\/(\d+)$/)) && m === 'PUT') {
    const me = await requireStaff(request, env, ['admin']);
    const target = await env.DB.prepare('SELECT * FROM staff WHERE id = ?').bind(int(match[1])).first();
    if (!target) fail(404, 'Account not found');
    if ((target.role === 'admin' || target.is_owner) && !me.is_owner && target.id !== me.id) fail(403, 'Only a super admin can change admin accounts');
    const b = await body(request);
    const acct = target.id === me.id ? { role: target.role, is_owner: target.is_owner, merchant_ids: [] } : readStaffAccount({ ...target, ...b, role: b.role ?? (target.is_owner ? 'owner' : target.role) }, me);
    if (target.is_owner && !acct.is_owner) {
      const owners = await env.DB.prepare('SELECT COUNT(*) AS n FROM staff WHERE is_owner = 1').first();
      if (owners.n <= 1) fail(400, 'Keep at least one super admin');
    }
    const merchants = target.id === me.id ? (target.merchant_id ? [target.merchant_id] : []) : await validShopIds(env, acct);
    const name = str(b.name, 80) || target.name;
    await env.DB.prepare('UPDATE staff SET name = ?, role = ?, is_owner = ?, merchant_id = ? WHERE id = ?')
      .bind(name, acct.role, acct.is_owner, merchants[0] ?? null, target.id).run();
    if (target.id !== me.id) await setExtraShops(env, target.id, merchants);
    if (b.password) {
      checkPassword(b.password);
      // a reset password is temporary: the person is asked to choose their own on next login
      await env.DB.prepare('UPDATE staff SET password_hash = ?, must_change = 1 WHERE id = ?').bind(await hashPassword(b.password), target.id).run();
      if (target.id !== me.id) await env.DB.prepare(`DELETE FROM sessions WHERE kind = 'staff' AND user_id = ?`).bind(target.id).run();
    }
    return json({ ok: true });
  }

  if ((match = p.match(/^\/api\/staff\/users\/(\d+)$/)) && m === 'DELETE') {
    const s = await requireStaff(request, env, ['admin']);
    if (int(match[1]) === s.id) fail(400, 'You cannot remove your own account');
    const target = await env.DB.prepare('SELECT * FROM staff WHERE id = ?').bind(int(match[1])).first();
    if (!target) fail(404, 'Account not found');
    if ((target.role === 'admin' || target.is_owner) && !s.is_owner) fail(403, 'Only a super admin can remove admin accounts');
    await env.DB.batch([
      env.DB.prepare(`DELETE FROM sessions WHERE kind = 'staff' AND user_id = ?`).bind(target.id),
      env.DB.prepare('DELETE FROM staff_shops WHERE staff_id = ?').bind(target.id),
      env.DB.prepare('UPDATE orders SET placed_by_staff = NULL WHERE placed_by_staff = ?').bind(target.id),
      env.DB.prepare('UPDATE messages SET staff_id = NULL WHERE staff_id = ?').bind(target.id),
      env.DB.prepare('DELETE FROM staff WHERE id = ?').bind(target.id),
    ]);
    return json({ ok: true });
  }

  // ---------- staff: messages
  if (p === '/api/staff/threads' && m === 'GET') {
    const s = await requireStaff(request, env);
    let filter = '';
    const args = [];
    if (s.role === 'merchant') { const sc = shopScope(s, 'msg.merchant_id'); filter = 'WHERE ' + sc.sql; args.push(...sc.args); }
    else if (s.role === 'assistant') filter = 'WHERE msg.merchant_id IS NULL';
    const rows = (await env.DB.prepare(
      `SELECT msg.customer_id, msg.merchant_id, c.name AS customer_name, c.mobile, c.email, mer.name AS merchant_name,
              MAX(msg.id) AS last_id, MAX(msg.created_at) AS last_at,
              SUM(CASE WHEN msg.sender = 'customer' AND msg.read_by_staff = 0 THEN 1 ELSE 0 END) AS unread
         FROM messages msg JOIN customers c ON c.id = msg.customer_id LEFT JOIN merchants mer ON mer.id = msg.merchant_id
         ${filter} GROUP BY msg.customer_id, msg.merchant_id ORDER BY last_id DESC LIMIT 200`
    ).bind(...args).all()).results;
    return json({ threads: rows });
  }

  if ((match = p.match(/^\/api\/staff\/threads\/(\d+)\/(assistant|\d+)$/))) {
    const s = await requireStaff(request, env);
    const customerId = int(match[1]);
    const merchantId = match[2] === 'assistant' ? null : int(match[2]);
    if (merchantId === null && s.role === 'merchant') fail(403, 'Shop assistant inbox only');
    if (merchantId !== null && s.role === 'merchant' && !canActOnMerchant(s, merchantId)) fail(403, 'Not your store');
    if (merchantId !== null && s.role === 'assistant') fail(403, 'Store inboxes are for store staff');
    if (m === 'POST') {
      const b = await body(request);
      const text = str(b.body, 2000);
      if (!text) fail(400, 'Message is empty');
      // Shop assistant can relay a message into a store's thread with this customer
      const target = b.relay_to_merchant_id && merchantId === null ? int(b.relay_to_merchant_id) : merchantId;
      await env.DB.prepare('INSERT INTO messages (customer_id, merchant_id, sender, staff_id, body) VALUES (?,?,?,?,?)')
        .bind(customerId, target, 'staff', s.id, text).run();
    }
    await env.DB.prepare(`UPDATE messages SET read_by_staff = 1 WHERE customer_id = ? AND merchant_id IS ? AND sender = 'customer'`)
      .bind(customerId, merchantId).run();
    const rows = (await env.DB.prepare(
      `SELECT msg.id, msg.sender, msg.body, msg.created_at, st.name AS staff_name FROM messages msg
       LEFT JOIN staff st ON st.id = msg.staff_id WHERE msg.customer_id = ? AND msg.merchant_id IS ? ORDER BY msg.id LIMIT 500`
    ).bind(customerId, merchantId).all()).results;
    return json({ messages: rows });
  }

  // ---------- staff: reservations
  if (p === '/api/staff/reservations' && m === 'GET') {
    const s = await requireStaff(request, env, ['admin', 'merchant']);
    const args = [];
    let filter = '';
    if (s.role === 'merchant') { const sc = shopScope(s, 'r.merchant_id'); filter = 'WHERE ' + sc.sql; args.push(...sc.args); }
    const rows = (await env.DB.prepare(
      `SELECT r.*, c.name AS customer_name, c.mobile, c.email FROM reservations r JOIN customers c ON c.id = r.customer_id
       ${filter} ORDER BY r.event_date, r.event_time LIMIT 300`).bind(...args).all()).results;
    return json({ reservations: rows });
  }

  if ((match = p.match(/^\/api\/staff\/reservations\/(\d+)\/status$/)) && m === 'POST') {
    const s = await requireStaff(request, env, ['admin', 'merchant']);
    const r = await env.DB.prepare('SELECT * FROM reservations WHERE id = ?').bind(int(match[1])).first();
    if (!r || !canActOnMerchant(s, r.merchant_id)) fail(404, 'Reservation not found');
    const b = await body(request);
    if (!RESERVATION_STATUSES.includes(b.status)) fail(400, 'Invalid status');
    await env.DB.prepare('UPDATE reservations SET status = ? WHERE id = ?').bind(b.status, r.id).run();
    return json({ ok: true });
  }

  // ---------- staff: newest order id (for alerts)
  if (p === '/api/staff/latest' && m === 'GET') {
    const s = await requireStaff(request, env, ['admin', 'merchant']);
    const sc = shopScope(s, 'merchant_id');
    const row = await env.DB.prepare(`SELECT MAX(id) AS id, SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending FROM orders ${sc ? 'WHERE ' + sc.sql : ''}`)
      .bind(...(sc ? sc.args : [])).first();
    const res = await env.DB.prepare(`SELECT COUNT(*) AS n FROM reservations WHERE status = 'pending' ${sc ? 'AND ' + sc.sql : ''}`)
      .bind(...(sc ? sc.args : [])).first();
    return json({ latest_id: row.id || 0, pending: row.pending || 0, pending_reservations: res.n || 0 });
  }

  // ---------- staff: sales reports (Manila dates, cancelled orders excluded)
  if (p === '/api/staff/reports' && m === 'GET') {
    const s = await requireStaff(request, env, ['admin', 'merchant']);
    const today = manilaNow().date;
    const from = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('from') || '') ? url.searchParams.get('from') : new Date(Date.parse(today) - 6 * 86400e3).toISOString().slice(0, 10);
    const to = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : today;
    const where = [`o.status <> 'cancelled'`, `date(o.created_at, '+8 hours') BETWEEN ? AND ?`];
    const args = [from, to];
    { const sc = shopScope(s, 'o.merchant_id'); if (sc) { where.push(sc.sql); args.push(...sc.args); } }
    if (int(url.searchParams.get('merchant_id')) && canActOnMerchant(s, int(url.searchParams.get('merchant_id')))) { where.push('o.merchant_id = ?'); args.push(int(url.searchParams.get('merchant_id'))); }
    const W = 'WHERE ' + where.join(' AND ');
    const q = (sql) => env.DB.prepare(sql).bind(...args);
    const [totals, byDay, byShop, topItems, lines, byPay, byFul] = await env.DB.batch([
      q(`SELECT COUNT(*) AS orders, COALESCE(SUM(o.total),0) AS sales, COALESCE(SUM(o.delivery_fee),0) AS delivery_fees,
          SUM(CASE WHEN o.payment_status = 'verified' OR o.status IN ('delivered','completed') THEN o.total ELSE 0 END) AS collected
          FROM orders o ${W}`),
      q(`SELECT date(o.created_at, '+8 hours') AS day, COUNT(*) AS orders, SUM(o.total) AS sales FROM orders o ${W} GROUP BY day ORDER BY day`),
      q(`SELECT m.name AS shop, COUNT(*) AS orders, SUM(o.total) AS sales FROM orders o JOIN merchants m ON m.id = o.merchant_id ${W} GROUP BY o.merchant_id ORDER BY sales DESC`),
      q(`SELECT COALESCE(p.name, i.name) AS item, SUM(i.qty) AS qty, SUM(i.qty * i.price) AS sales FROM order_items i JOIN orders o ON o.id = i.order_id
          LEFT JOIN products p ON p.id = i.product_id ${W} GROUP BY COALESCE(p.name, i.name) ORDER BY qty DESC LIMIT 15`),
      q(`SELECT i.name, i.qty FROM order_items i JOIN orders o ON o.id = i.order_id ${W} AND i.name LIKE '%(%' LIMIT 5000`),
      q(`SELECT COALESCE(o.payment_channel, o.payment_method) AS method, COUNT(*) AS orders, SUM(o.total) AS sales FROM orders o ${W} GROUP BY method ORDER BY sales DESC`),
      q(`SELECT o.fulfillment, COUNT(*) AS orders FROM orders o ${W} GROUP BY o.fulfillment`),
    ]);
    const optCount = new Map();
    for (const l of lines.results) {
      const inside = l.name.slice(l.name.indexOf('(') + 1, l.name.lastIndexOf(')'));
      for (const part of inside.split(', ')) optCount.set(part, (optCount.get(part) || 0) + l.qty);
    }
    const t = totals.results[0];
    return json({ from, to, totals: { ...t, average: t.orders ? money(t.sales / t.orders) : 0 }, by_day: byDay.results, by_shop: byShop.results,
      top_items: topItems.results, top_options: [...optCount].map(([option, qty]) => ({ option, qty })).sort((a, b) => b.qty - a.qty).slice(0, 12),
      by_payment: byPay.results, by_fulfillment: byFul.results });
  }

  // ---------- staff: photo upload (R2)
  if (p === '/api/staff/upload' && m === 'POST') {
    await requireStaff(request, env, ['admin', 'merchant']);
    if (!env.MEDIA && !env.MEDIA_KV) fail(503, 'Photo storage is not set up');
    const form = await request.formData().catch(() => fail(400, 'Send the photo as a file'));
    const file = form.get('file');
    if (!file || typeof file === 'string') fail(400, 'Choose a photo');
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[file.type];
    if (!ext) fail(400, 'Use a JPG, PNG or WebP photo');
    if (file.size > 5 * 1024 * 1024) fail(400, 'Photo must be 5 MB or smaller');
    const key = `uploads/${new Date().toISOString().slice(0, 7)}/${randomToken(10)}.${ext}`;
    if (env.MEDIA) await env.MEDIA.put(key, file.stream(), { httpMetadata: { contentType: file.type, cacheControl: 'public, max-age=31536000, immutable' } });
    else await env.MEDIA_KV.put(key, await file.arrayBuffer(), { metadata: { type: file.type } });
    return json({ ok: true, url: `/media/${key}` });
  }

  // ---------- staff: dashboard counts
  if (p === '/api/staff/summary' && m === 'GET') {
    const s = await requireStaff(request, env, ['admin', 'merchant']);
    const sc = shopScope(s, 'merchant_id');
    const scope = sc ? 'WHERE ' + sc.sql : '';
    const args = sc ? sc.args : [];
    const row = await env.DB.prepare(
      `SELECT SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
              SUM(CASE WHEN status IN ('confirmed','preparing') THEN 1 ELSE 0 END) AS in_progress,
              SUM(CASE WHEN status = 'dispatched' THEN 1 ELSE 0 END) AS dispatched,
              SUM(CASE WHEN payment_status = 'pending_verification' AND status <> 'cancelled' THEN 1 ELSE 0 END) AS to_verify,
              SUM(CASE WHEN payment_status = 'refund_due' THEN 1 ELSE 0 END) AS refunds_due,
              SUM(CASE WHEN date(created_at, '+8 hours') = date('now', '+8 hours') AND status <> 'cancelled' THEN total ELSE 0 END) AS sales_today
         FROM orders ${scope}`).bind(...args).first();
    return json({ summary: row });
  }

  fail(404, 'Not found');
}
