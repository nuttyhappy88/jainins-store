import { icon, merchantIcon } from './icons.js';
// Shared helpers for storefront and staff pages
export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const peso = (n) => '₱' + Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

export function when(iso) {
  if (!iso) return '';
  const d = new Date(iso.replace(' ', 'T') + (iso.endsWith('Z') ? '' : 'Z'));
  return d.toLocaleString('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export const label = (s) => String(s || '').replace(/_/g, ' ');

// Status badges: always a word (design system), colour only reinforces it
const STATUS = {
  pending: ['wait', 'Waiting for store'], confirmed: ['go', 'Confirmed'], preparing: ['go', 'Preparing'],
  dispatched: ['go', 'On the way'], delivered: ['ok', 'Delivered'], completed: ['ok', 'Completed'], cancelled: ['', 'Cancelled'],
  unpaid: ['', 'Unpaid'], pending_verification: ['wait', 'Pending verification'], verified: ['ok', 'Payment verified'], rejected: ['bad', 'Payment rejected'],
  downpayment_paid: ['ok', 'Down payment paid'], refund_due: ['bad', 'Refund due'], refunded: ['', 'Refunded'],
};
export const pill = (s) => { const [c, t] = STATUS[s] || ['', label(s)]; return `<span class="pill ${c}">${esc(t)}</span>`; };
// Order status words depend on pickup vs delivery
export const statusText = (st, fulfillment) => fulfillment === 'pickup' && st === 'dispatched' ? 'Ready for pickup'
  : fulfillment === 'pickup' && st === 'delivered' ? 'Picked up' : (STATUS[st] || ['', label(st)])[1];
export const statusPill = (o) => `<span class="pill ${(STATUS[o.status] || [''])[0]}">${esc(statusText(o.status, o.fulfillment))}</span>`;

export async function api(path, opts = {}) {
  const res = await fetch(path, {
    method: opts.method || (opts.body ? 'POST' : 'GET'),
    headers: opts.body ? { 'content-type': 'application/json' } : {},
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin',
  });
  let data = {};
  try { data = await res.json(); } catch { /* empty */ }
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

let toastTimer;
export function toast(msg, isError = false) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.append(el); }
  el.textContent = msg;
  el.className = 'show' + (isError ? ' err' : '');
  el.setAttribute('role', isError ? 'alert' : 'status');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ''; }, 3500);
}

// Wraps a form submit: collects fields, disables button, shows errors
export function onSubmit(form, handler) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('[type=submit]');
    if (btn) btn.disabled = true;
    try {
      const data = Object.fromEntries(new FormData(form).entries());
      await handler(data, form);
    } catch (err) {
      toast(err.message, true);
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}

export const brandIcon = (m, size = 40) => icon(merchantIcon(m), size, 'ph');

// 58mm thermal checklist for an order
export function printChecklist(order) {
  let area = document.getElementById('print-area');
  if (!area) { area = document.createElement('div'); area.id = 'print-area'; document.body.append(area); }
  area.innerHTML = `
    <h4>${esc(order.merchant_name)}</h4>
    <div class="c">DISPATCH CHECKLIST</div>
    <hr>
    <div>Order: <b>${esc(order.code)}</b></div>
    <div>Date: ${esc(when(order.created_at))}</div>
    <div>${esc(order.fulfillment.toUpperCase())}${order.schedule_at ? ' · ' + esc(order.schedule_at) : ''}</div>
    <hr>
    <div>${esc(order.customer_name)}</div>
    <div>${esc(order.customer_contact)}</div>
    ${order.delivery_area ? `<div>Area: ${esc(order.delivery_area)}</div>` : ''}
    ${order.address ? `<div>${esc(order.address)}</div>` : ''}
    <hr>
    ${order.items.map((i) => `<div class="it"><span>[${i.checked ? 'x' : ' '}]</span><span>${i.qty} x ${esc(i.name)}</span><span>${peso(i.price * i.qty)}</span></div>`).join('')}
    <hr>
    <div class="it"><span>Subtotal</span><span>${peso(order.subtotal)}</span></div>
    ${order.delivery_fee ? `<div class="it"><span>Delivery</span><span>${peso(order.delivery_fee)}</span></div>` : ''}
    <div class="it"><b>TOTAL</b><span><b>${peso(order.total)}</b></span></div>
    <div>Pay: ${esc(order.payment_channel || label(order.payment_method))} (${esc(label(order.payment_status))})</div>
    ${order.payment_ref ? `<div>Ref: ${esc(order.payment_ref)}</div>` : ''}
    ${order.notes ? `<hr><div>Note: ${esc(order.notes)}</div>` : ''}
    <hr>
    <div>Packed by: ____________</div>
    <div>Rider: ________________</div>
    <div>Received: _____________</div>
    <hr><div class="c">Printed ${esc(new Date().toLocaleString('en-PH', { timeZone: 'Asia/Manila' }))}</div>`;
  window.print();
}
