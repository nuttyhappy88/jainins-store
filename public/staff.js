import { $, $$, esc, peso, when, pill, statusPill, statusText, label, api, toast, onSubmit, printChecklist } from './common.js';
import { icon } from './icons.js';

const S = { me: null, merchants: [], orderFilter: 'open', merchantFilter: '', q: '' };
const isAdmin = () => S.me?.role === 'admin';
const myShops = () => isAdmin() ? S.merchants : S.merchants.filter((m) => (S.me?.merchant_ids || []).includes(m.id));
const multiShop = () => !isAdmin() && (S.me?.merchant_ids || []).length > 1;
const merchantName = (id) => S.merchants.find((m) => m.id === id)?.name || '—';
// Shrinks a photo in the browser (max 1200px, WebP) and uploads it; returns the photo's link
// QR codes (kind 'qr') are kept sharp: lossless PNG, larger size, and checked that a QR can be read in them
async function uploadPhoto(file, kind = 'photo') {
  if (!file) return null;
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('That file is not a photo'); });
  if (kind === 'qr' && 'BarcodeDetector' in window) {
    const found = await new window.BarcodeDetector({ formats: ['qr_code'] }).detect(bmp).catch(() => null);
    if (found && !found.length) toast('No QR code could be read in that photo. Try a sharper, straight-on photo.', true);
  }
  const scale = Math.min(1, (kind === 'qr' ? 1600 : 1200) / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const qr = kind === 'qr';
  const blob = await new Promise((res) => c.toBlob(res, qr ? 'image/png' : 'image/webp', qr ? undefined : 0.82));
  const fd = new FormData(); fd.append('file', blob, qr ? 'qr.png' : 'photo.webp');
  const r = await fetch('/api/staff/upload', { method: 'POST', body: fd, credentials: 'same-origin' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Upload failed');
  return j.url;
}
// an <input> for a photo link plus an Upload button that fills it
const photoField = (name, label, value) => `<div><label>${label}</label><div class="row" style="flex-wrap:nowrap">
  ${value ? `<img src="${esc(value)}" alt="" data-prev="${name}" width="44" height="44" style="object-fit:cover;border-radius:10px;flex:none">` : `<img alt="" data-prev="${name}" width="44" height="44" style="display:none;object-fit:cover;border-radius:10px;flex:none">`}
  <input name="${name}" value="${esc(value || '')}" placeholder="Upload or paste a link">
  <label class="btn ghost small" style="margin:0;flex:none">Upload<input type="file" accept="image/*" data-up="${name}" hidden></label></div></div>`;
function bindUploads(root) {
  $$('[data-up]', root).forEach((inp) => inp.addEventListener('change', async () => {
    const field = $(`input[name="${inp.dataset.up}"]`, root);
    try {
      toast('Uploading photo…');
      const url = await uploadPhoto(inp.files[0], inp.dataset.up === 'qr_url' ? 'qr' : 'photo');
      field.value = url;
      const prev = $(`[data-prev="${inp.dataset.up}"]`, root); if (prev) { prev.src = url; prev.style.display = ''; }
      toast('Photo uploaded. Save to keep it.');
    } catch (e) { toast(e.message, true); }
    inp.value = '';
  }));
}

// ---------------------------------------------------------------- new-order alerts (sound + notification while this page is open)
const Alerts = {
  last: null, ctx: null, timer: null,
  on: () => localStorage.getItem('jn_alerts') === '1',
  async enable() {
    try { this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)(); await this.ctx.resume(); } catch { /* no audio */ }
    if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
    localStorage.setItem('jn_alerts', '1'); this.chime(); paintAlertBtn();
    toast('Order alerts are on for this device. Keep this page open.');
  },
  disable() { localStorage.setItem('jn_alerts', '0'); paintAlertBtn(); },
  chime() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [880, 1175, 1568].forEach((f, i) => {
      const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
      o.frequency.value = f; o.type = 'sine'; o.connect(g); g.connect(this.ctx.destination);
      g.gain.setValueAtTime(0.0001, t + i * 0.18); g.gain.exponentialRampToValueAtTime(0.3, t + i * 0.18 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.18 + 0.5);
      o.start(t + i * 0.18); o.stop(t + i * 0.18 + 0.55);
    });
  },
  async poll() {
    try {
      const r = await api('/api/staff/latest');
      document.title = r.pending ? `(${r.pending}) Jainin's — Staff` : "Jainin's — Staff";
      const badge = $('#pending-badge'); if (badge) { badge.textContent = r.pending; badge.classList.toggle('hidden', !r.pending); }
      if (this.last !== null && r.latest_id > this.last) {
        toast('New order received');
        if (this.on()) {
          this.chime();
          if ('Notification' in window && Notification.permission === 'granted') {
            const n = new Notification("New Jainin's order", { body: `${r.pending} order${r.pending === 1 ? '' : 's'} waiting to be confirmed`, tag: 'jn-order' });
            n.onclick = () => { window.focus(); location.hash = '#/'; };
          }
        }
        if ((location.hash || '#/') === '#/' || location.hash === '#') render();
      }
      this.last = r.latest_id;
    } catch { /* offline */ }
  },
  start() { this.poll(); this.timer = setInterval(() => this.poll(), 20000); },
};
function paintAlertBtn() {
  const b = $('#alerts-btn'); if (!b) return;
  b.textContent = Alerts.on() ? 'Alerts on' : 'Turn on alerts';
  b.classList.toggle('active', Alerts.on());
}

const NEXT = { pending: 'confirmed', confirmed: 'preparing', preparing: 'dispatched', dispatched: 'delivered', delivered: 'completed' };

async function boot() {
  S.me = (await api('/api/staff/me')).staff;
  if (!S.me) return renderLogin();
  S.merchants = (await api('/api/catalog')).merchants;
  $('#who').textContent = `${S.me.name} · ${S.me.role === 'merchant' ? (S.me.merchants || []).map((m) => m.name.replace("Jainin's ", '')).join(' + ') : S.me.is_owner ? 'super admin' : label(S.me.role)}`;
  $('#staff-nav').classList.remove('hidden');
  $$('[data-role]').forEach((a) => a.classList.toggle('hidden', !a.dataset.role.split(' ').includes(S.me.role)));
  $('#logout').onclick = async () => { await api('/api/staff/logout', { method: 'POST' }); location.reload(); };
  window.addEventListener('hashchange', render);
  if (S.me.must_change) toast('Please change your temporary password in Settings.');
  render();
  pollUnread(); setInterval(pollUnread, 30000);
  if (S.me.role !== 'assistant') {
    const b = document.createElement('button'); b.id = 'alerts-btn'; b.type = 'button';
    b.onclick = () => (Alerts.on() && Alerts.ctx ? Alerts.disable() : Alerts.enable());
    $('#staff-nav').prepend(b); paintAlertBtn();
    if (Alerts.on()) document.addEventListener('click', () => { if (!Alerts.ctx) { try { Alerts.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* */ } } }, { once: true });
    Alerts.start();
  }
}

async function pollUnread() {
  try {
    const { threads } = await api('/api/staff/threads');
    const n = threads.reduce((s, t) => s + (t.unread || 0), 0);
    const b = $('#unread'); b.textContent = n; b.classList.toggle('hidden', !n);
  } catch { /* ignore */ }
}

function render() {
  const [, page, a, b] = (location.hash.slice(1) || '/').split('/');
  $$('[data-nav]').forEach((x) => x.classList.toggle('active', x.dataset.nav === (page || '')));
  const view = $('#view');
  const run = {
    '': () => (S.me.role === 'assistant' ? renderInbox(view) : renderOrders(view)),
    order: () => renderOrder(view, a), new: () => renderNewOrder(view), products: () => renderProducts(view),
    inbox: () => renderInbox(view, a, b), reservations: () => renderReservations(view),
    users: () => renderUsers(view), settings: () => renderSettings(view, a), reports: () => renderReports(view),
  }[page || ''];
  Promise.resolve(run ? run() : renderOrders(view)).catch((e) => { view.innerHTML = `<div class="card">${esc(e.message)}</div>`; });
}

// ---------------------------------------------------------------- login / setup
function renderLogin() {
  $('#view').innerHTML = `
    <div class="grid wide" style="max-width:820px;margin:2rem auto">
      <form class="card" id="login"><h2>Staff log in</h2>
        <div class="field"><label>Username</label><input name="username" required autocomplete="username"></div>
        <div class="field"><label>Password</label><input type="password" name="password" required autocomplete="current-password"></div>
        <button class="btn" type="submit">Log in</button></form>
      <details class="card"><summary><b>First-time setup</b></summary>
        <form id="setup" style="margin-top:.75rem">
          <p class="muted small">Creates the owner/admin account. Works only once, with the setup key you saved in Cloudflare.</p>
          <div class="field"><label>Setup key</label><input name="key" required></div>
          <div class="field"><label>Your name</label><input name="name"></div>
          <div class="field"><label>Admin username</label><input name="username" required></div>
          <div class="field"><label>Password (8+)</label><input type="password" name="password" minlength="8" required></div>
          <button class="btn" type="submit">Create admin</button></form></details>
    </div>`;
  onSubmit($('#login'), async (d) => { await api('/api/staff/login', { body: d }); location.reload(); });
  onSubmit($('#setup'), async (d) => {
    await api('/api/setup', { body: d });
    await api('/api/staff/login', { body: { username: d.username, password: d.password } });
    location.reload();
  });
}

// ---------------------------------------------------------------- orders
async function renderOrders(view) {
  const qs = new URLSearchParams();
  if (S.orderFilter === 'verify') qs.set('payment', 'pending_verification');
  else if (S.orderFilter === 'refund') qs.set('payment', 'refund_due');
  else if (S.orderFilter) qs.set('status', S.orderFilter);
  if (S.merchantFilter) qs.set('merchant_id', S.merchantFilter);
  if (S.q) qs.set('q', S.q);
  const [{ orders }, { summary }] = await Promise.all([api('/api/staff/orders?' + qs), api('/api/staff/summary')]);
  const filters = [['open', 'Open'], ['pending', 'New'], ['verify', 'Payment to verify'], ['preparing', 'Preparing'], ['dispatched', 'Dispatched'],
    ...(summary.refunds_due ? [['refund', `Refunds due (${summary.refunds_due})`]] : []), ['cancelled', 'Cancelled'], ['', 'All']];
  view.innerHTML = `
    <div class="stats" style="margin-bottom:1rem">
      <div class="card stat"><span class="muted small">New orders</span><b>${summary.pending || 0}</b></div>
      <div class="card stat"><span class="muted small">In progress</span><b>${summary.in_progress || 0}</b></div>
      <div class="card stat"><span class="muted small">Out for delivery</span><b>${summary.dispatched || 0}</b></div>
      <div class="card stat"><span class="muted small">Payments to verify</span><b>${summary.to_verify || 0}</b></div>
      <div class="card stat"><span class="muted small">Sales today</span><b>${peso(summary.sales_today)}</b></div>
    </div>
    <div class="row between" style="margin-bottom:.75rem">
      <div class="chips">${filters.map(([k, t]) => `<button class="chip ${S.orderFilter === k ? 'on' : ''}" data-f="${k}">${t}</button>`).join('')}</div>
      <div class="row">
        ${isAdmin() || multiShop() ? `<select id="mf" style="width:auto"><option value="">${isAdmin() ? 'All branches' : 'All my shops'}</option>${myShops().map((m) => `<option value="${m.id}" ${String(m.id) === S.merchantFilter ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select>` : ''}
        <input id="q" placeholder="Search code / name" value="${esc(S.q)}" style="width:180px">
        <button class="btn ghost small" id="refresh">Refresh</button>
      </div>
    </div>
    <div class="card" style="padding:0;overflow-x:auto"><table>
      <thead><tr><th>Order</th>${isAdmin() || multiShop() ? '<th>Branch</th>' : ''}<th>Customer</th><th>Type</th><th>Total</th><th>Payment</th><th>Status</th></tr></thead>
      <tbody>${orders.map((o) => `<tr class="click" data-id="${o.id}">
        <td><b>${esc(o.code)}</b><div class="muted small">${when(o.created_at)}</div></td>
        ${isAdmin() || multiShop() ? `<td class="small">${esc(o.merchant_name)}</td>` : ''}
        <td>${esc(o.customer_name)}<div class="muted small">${esc(o.customer_contact)}</div></td>
        <td class="small">${esc(o.fulfillment)}${o.schedule_at ? `<div class="muted">${esc(o.schedule_at.replace('T', ' '))}</div>` : ''}</td>
        <td class="price">${peso(o.total)}</td>
        <td>${pill(o.payment_status)}<div class="muted small">${esc(o.payment_channel || label(o.payment_method))}</div></td>
        <td>${statusPill(o)}</td></tr>`).join('') || `<tr><td colspan="7" class="muted">No orders here.</td></tr>`}</tbody>
    </table></div>`;
  $$('[data-f]', view).forEach((b) => b.onclick = () => { S.orderFilter = b.dataset.f; renderOrders(view); });
  $$('tr[data-id]', view).forEach((tr) => tr.onclick = () => { location.hash = `#/order/${tr.dataset.id}`; });
  const mf = $('#mf'); if (mf) mf.onchange = () => { S.merchantFilter = mf.value; renderOrders(view); };
  $('#q').onchange = (e) => { S.q = e.target.value.trim(); renderOrders(view); };
  $('#refresh').onclick = () => renderOrders(view);
}

async function renderOrder(view, id) {
  const { order: o } = await api(`/api/staff/orders/${id}`);
  const st = (x) => statusText(x, o.fulfillment);
  const next = NEXT[o.status] && o.allowed.includes(NEXT[o.status]) ? NEXT[o.status] : null;
  const prev = FLOW_ORDER[FLOW_ORDER.indexOf(o.status) - 1];
  const back = o.status !== 'cancelled' && prev && o.allowed.includes(prev) ? prev : null;
  const others = o.allowed.filter((x) => x !== next && x !== back && x !== 'cancelled');
  const canCancel = o.allowed.includes('cancelled');
  const closed = ['delivered', 'completed', 'cancelled'].includes(o.status);
  const paidOnline = ['gcash', 'bank'].includes(o.payment_method);
  const payButtons = o.status === 'cancelled'
    ? (o.payment_status === 'refund_due' ? `<div class="panel warn small"><b>Refund due.</b> Send ${peso(o.total)} back to the customer${o.payment_ref ? ` (paid with ref ${esc(o.payment_ref)})` : ''}, then mark it refunded.</div>
        <button class="btn small" data-pay="refunded">Mark refunded</button>` : '')
    : `<div class="row">
        <button class="btn ok small" data-pay="verified" ${o.payment_status === 'verified' ? 'disabled' : ''}>${paidOnline ? 'Verify paid' : 'Mark paid'}</button>
        ${paidOnline ? `<button class="btn bad small" data-pay="rejected" ${o.payment_status === 'rejected' ? 'disabled' : ''}>Reject</button>` : ''}
        ${o.payment_status !== 'unpaid' ? `<button class="btn ghost small" data-pay="unpaid">Mark unpaid</button>` : ''}</div>`;
  view.innerHTML = `
    <a href="#/" class="small">← Orders</a>
    <div class="order-grid" style="margin-top:.5rem">
      <div class="card stack">
        <div class="row between"><h1>${esc(o.code)}</h1><div class="row">${statusPill(o)} ${pill(o.payment_status)}</div></div>
        <div class="muted small">${esc(o.merchant_name)} · placed ${when(o.created_at)}${o.placed_by_staff ? ' by admin' : ''}${o.dispatched_at ? ` · dispatched ${when(o.dispatched_at)}` : ''}</div>
        ${o.status === 'cancelled' && o.cancel_reason ? `<div class="panel bad small"><b>Cancelled${o.cancelled_by ? ` by ${esc(o.cancelled_by === 'shop' ? 'the shop' : o.cancelled_by === 'customer' ? 'the customer' : 'admin')}` : ''}:</b> ${esc(o.cancel_reason)}</div>` : ''}
        <div><b>${esc(o.customer_name)}</b> · ${esc(o.customer_contact)}</div>
        <div>${esc(label(o.fulfillment))}${o.delivery_area ? ` · <b>${esc(o.delivery_area)}</b>` : ''}${o.address ? ': ' + esc(o.address) : ''}${o.schedule_at ? `<br><span class="muted small">Wanted: ${esc(o.schedule_at.replace('T', ' '))}</span>` : ''}</div>
        ${o.notes ? `<div class="panel warn"><b>Note:</b> ${esc(o.notes)}</div>` : ''}
        <h3>Dispatch checklist</h3>
        <div>${o.items.map((i) => `<label class="line" style="font-weight:400;cursor:pointer">
            <span><input type="checkbox" data-item="${i.id}" ${i.checked ? 'checked' : ''} ${o.status === 'cancelled' ? 'disabled' : ''} style="width:auto;margin-right:.5rem">${i.qty} × ${esc(i.name)}</span><span></span><span class="right">${peso(i.price * i.qty)}</span></label>`).join('')}</div>
        <div class="row between small"><span>Subtotal</span><span>${peso(o.subtotal)}</span></div>
        ${o.delivery_fee ? `<div class="row between small"><span>Delivery</span><span>${peso(o.delivery_fee)}</span></div>` : ''}
        <div class="row between"><b>Total</b><b class="price">${peso(o.total)}</b></div>
        <button class="btn ghost" id="print">Print checklist (58mm thermal)</button>
        ${o.events?.length ? `<h3>History</h3><ol class="history small">${o.events.map((e) => `<li><span class="muted">${when(e.created_at)}</span> · <b>${esc(e.actor)}</b>: ${esc(e.text)}</li>`).join('')}</ol>` : ''}
      </div>
      <div class="stack">
        <div class="card stack"><h3>Order status</h3>
          ${next ? `<button class="btn" data-status="${next}">Mark as ${esc(st(next).toLowerCase())}</button>` : ''}
          ${back ? `<button class="btn ghost small" data-status="${back}">Undo: back to ${esc(st(back).toLowerCase())}</button>` : ''}
          ${others.length ? `<div class="row" style="gap:.5rem;flex-wrap:nowrap">
            <select id="other-status" aria-label="${o.status === 'cancelled' ? 'Reopen as' : 'Other status'}"><option value="">${o.status === 'cancelled' ? 'Reopen as…' : 'Other status…'}</option>${others.map((x) => `<option value="${x}">${esc(st(x))}</option>`).join('')}</select>
            <button class="btn ghost small" id="set-other">Set</button></div>` : ''}
          ${closed && !o.allowed.length ? `<p class="muted small">This order is closed. Ask the admin if it needs to be changed.</p>` : ''}
          ${canCancel ? `<details id="cancel-box"><summary class="small" style="cursor:pointer;color:var(--bad, #b42318)">Cancel this order…</summary>
            <form id="cancel-form" class="stack" style="margin-top:.5rem">
              <label for="cr" class="small">Reason (the customer will see this)</label>
              <input id="cr" name="reason" required minlength="3" maxlength="300" placeholder="e.g. Sold out of carrot cake today">
              ${PAID(o) ? `<p class="small muted">The customer has paid ${peso(o.total)}. The order will be marked <b>refund due</b>.</p>` : ''}
              <button class="btn bad small" type="submit">Cancel order</button></form></details>` : ''}
        </div>
        <div class="card stack"><h3>Payment</h3>
          <div>${esc(o.payment_channel || label(o.payment_method))}${o.payment_ref ? ` · Ref <b>${esc(o.payment_ref)}</b>` : ''}</div>
          ${o.status !== 'cancelled' && paidOnline ? `<p class="muted small">Check your GCash / bank app for this reference and amount (${peso(o.total)}) before verifying.</p>` : ''}
          ${payButtons}</div>
        ${isAdmin() && ['pending', 'confirmed'].includes(o.status) ? `<div class="card stack"><h3>Send to another branch</h3>
          <select id="reassign">${S.merchants.map((m) => `<option value="${m.id}" ${m.id === o.merchant_id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select>
          <button class="btn ghost small" id="do-reassign">Move order</button></div>` : ''}
        ${o.customer_id ? `<a class="btn ghost" href="#/inbox/${o.customer_id}/${o.merchant_id}">Message customer</a>` : ''}
      </div>
    </div>`;

  const act = async (path, bodyData, msg) => {
    try { await api(`/api/staff/orders/${o.id}/${path}`, { body: bodyData }); toast(msg); renderOrder(view, id); }
    catch (e) { toast(e.message, true); }
  };
  $$('[data-status]', view).forEach((b) => b.onclick = () => {
    const to = b.dataset.status;
    if (to === 'dispatched' && o.items.some((i) => !i.checked) && !confirm('Some items on the checklist are not ticked. Send it out anyway?')) return;
    act('status', { status: to }, `Marked ${st(to).toLowerCase()}`);
  });
  const so = $('#set-other');
  if (so) so.onclick = () => { const to = $('#other-status').value; if (to) act('status', { status: to }, `Marked ${st(to).toLowerCase()}`); };
  const cf = $('#cancel-form');
  if (cf) onSubmit(cf, (d) => act('status', { status: 'cancelled', reason: d.reason }, 'Order cancelled. The customer has been messaged.'));
  $$('[data-pay]', view).forEach((b) => b.onclick = () => act('payment', { payment_status: b.dataset.pay }, 'Payment updated'));
  const ra = $('#do-reassign'); if (ra) ra.onclick = () => act('reassign', { merchant_id: Number($('#reassign').value) }, 'Order moved');
  $$('[data-item]', view).forEach((cb) => cb.onchange = async () => {
    try { await api(`/api/staff/orders/${o.id}/items/${cb.dataset.item}/check`, { body: { checked: cb.checked } });
      o.items.find((i) => i.id === Number(cb.dataset.item)).checked = cb.checked ? 1 : 0; }
    catch (e) { toast(e.message, true); cb.checked = !cb.checked; }
  });
  $('#print').onclick = () => printChecklist(o);
}
const FLOW_ORDER = ['pending', 'confirmed', 'preparing', 'dispatched', 'delivered', 'completed', 'cancelled'];
const PAID = (o) => ['verified', 'pending_verification'].includes(o.payment_status) && ['gcash', 'bank'].includes(o.payment_method);

// ---------------------------------------------------------------- admin: new order to a branch
async function renderNewOrder(view) {
  const { products } = await api('/api/staff/products');
  const st = S.newOrder = S.newOrder || { mid: S.merchants[0]?.id, cart: [], q: '', cat: '' };
  const optPrice = (p, opts) => {
    let price = p.price; const parts = [];
    (p.options || []).forEach((g, gi) => {
      if (g.type === 'one') { const c = g.choices[opts?.[gi] ?? 0] || g.choices[0]; if (c) { price += c.add; parts.push(c.label); } }
      else for (const i of opts?.[gi] || []) { const c = g.choices[i]; if (c) { price += c.add; parts.push(`+ ${c.label}`); } }
    });
    return { price, label: parts.join(', ') };
  };
  const fromP = (p) => { let min = p.price, vary = false; for (const g of p.options || []) if (g.type === 'one' && g.choices.length) { const a = g.choices.map((c) => c.add); min += Math.min(...a); if (new Set(a).size > 1) vary = true; } return (vary ? 'from ' : '') + peso(min); };
  const hasOpts = (p) => (p.options || []).some((g) => g.choices.length > 1 || g.type === 'many');
  const soldHere = (p) => p.merchant_ids.includes(st.mid) && p.available && !p.paused_ids.includes(st.mid);
  const byId = (id) => products.find((x) => x.id === id);

  view.innerHTML = `
    <div class="row between" style="margin-bottom:.5rem"><h1>New order</h1><span class="muted small">Phone, Facebook or walk-in orders go straight to the branch's queue.</span></div>
    <div class="no-grid">
      <section class="card no-picker">
        <div class="row" style="gap:.5rem;flex-wrap:nowrap">
          <select id="nb" aria-label="Branch" style="width:auto;flex:0 0 auto">${S.merchants.map((m) => `<option value="${m.id}" ${m.id === st.mid ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select>
          <input id="nq" type="search" placeholder="Search items… (Enter adds the first match)" value="${esc(st.q)}" autocomplete="off" style="flex:1">
        </div>
        <div class="chips no-cats" id="ncats"></div>
        <div class="no-list" id="nlist"></div>
      </section>
      <form class="card no-cart stack" id="no">
        <h3>Order</h3>
        <div id="ncart"></div>
        <div class="row between"><b>Total</b><b class="price" id="nt">₱0</b></div>
        <div class="two"><div><label>Customer name</label><input name="customer_name" required></div>
          <div><label>Contact</label><input name="customer_contact" required inputmode="tel"></div></div>
        <div class="two">
          <div><label>Fulfillment</label><select name="fulfillment" id="nf"><option value="pickup">Pick up</option><option value="delivery">Delivery</option></select></div>
          <div><label>Payment</label><select name="payment_method"><option value="pay_at_branch">Pay at branch</option><option value="cod">Cash on delivery</option><option value="gcash">GCash</option><option value="maya">Maya</option><option value="bank">Bank</option></select></div></div>
        <div id="naddr" class="hidden"><label>Address</label><input name="address"></div>
        <div class="two"><div><label>When <span class="muted small">(blank = now)</span></label><input type="datetime-local" name="schedule_at"></div>
          <div><label>Payment ref <span class="muted small">(if paid)</span></label><input name="payment_ref"></div></div>
        <div><label>Notes</label><input name="notes"></div>
        <button class="btn block" type="submit">Send order to branch</button>
      </form>
    </div>`;

  const drawCats = () => {
    const cats = [...new Set(products.filter(soldHere).map((p) => p.category || 'Other'))];
    if (st.cat && !cats.includes(st.cat)) st.cat = '';
    $('#ncats').innerHTML = [['', 'All'], ...cats.map((c) => [c, c])].map(([k, t]) => `<button type="button" class="chip ${st.cat === k ? 'on' : ''}" data-cat="${esc(k)}">${esc(t)}</button>`).join('');
    $$('[data-cat]', view).forEach((b) => b.onclick = () => { st.cat = b.dataset.cat; drawCats(); drawList(); });
  };
  const matches = () => {
    const q = st.q.trim().toLowerCase();
    return products.filter((p) => soldHere(p) && (!st.cat || (p.category || 'Other') === st.cat)
      && (!q || `${p.name} ${p.category || ''} ${p.subcategory || ''}`.toLowerCase().includes(q)));
  };
  const inCart = (id) => st.cart.filter((l) => l.product_id === id).reduce((n, l) => n + l.qty, 0);
  const drawList = () => {
    const list = matches();
    $('#nlist').innerHTML = list.map((p) => `<div class="no-item" data-pid="${p.id}">
        <button type="button" class="no-row" data-add="${p.id}">
          <span class="no-name">${esc(p.name)}${p.subcategory ? ` <span class="muted small">· ${esc(p.subcategory)}</span>` : ''}</span>
          <span class="no-price">${fromP(p)}</span>
          ${inCart(p.id) ? `<span class="no-count">${inCart(p.id)}</span>` : `<span class="no-plus">+</span>`}
        </button>
        <div class="no-opts hidden" id="opt-${p.id}"></div></div>`).join('') || '<p class="muted small" style="padding:.75rem">No matching items at this branch.</p>';
    $$('[data-add]', view).forEach((b) => b.onclick = () => pick(byId(Number(b.dataset.add))));
  };
  const add = (p, opts) => {
    const key = JSON.stringify(opts || {});
    const line = st.cart.find((l) => l.product_id === p.id && l.key === key);
    if (line) line.qty += 1; else st.cart.push({ product_id: p.id, key, opts: opts || {}, qty: 1 });
    drawCart(); drawList();
  };
  const pick = (p) => {
    if (!hasOpts(p)) return add(p);
    const box = $(`#opt-${p.id}`);
    if (!box.classList.contains('hidden')) { box.classList.add('hidden'); return; }
    $$('.no-opts', view).forEach((x) => x.classList.add('hidden'));
    box.innerHTML = `${p.options.map((g, gi) => `<div class="no-og"><span class="small"><b>${esc(g.name)}</b>${g.type === 'many' ? ' <span class="muted">(optional)</span>' : ''}</span>
        <div class="no-choices">${g.choices.map((c, ci) => `<label class="no-choice"><input type="${g.type === 'one' ? 'radio' : 'checkbox'}" name="o${p.id}-${gi}" value="${ci}" ${g.type === 'one' && ci === 0 ? 'checked' : ''}>
          ${esc(c.label)}${c.add ? ` <span class="muted">+${peso(c.add)}</span>` : ''}</label>`).join('')}</div></div>`).join('')}
      <div class="row between"><b class="small" id="op-${p.id}">${peso(optPrice(p, {}).price)}</b><button type="button" class="btn small" id="oa-${p.id}">Add to order</button></div>`;
    box.classList.remove('hidden');
    const read = () => {
      const o = {};
      p.options.forEach((g, gi) => {
        const els = [...box.querySelectorAll(`input[name="o${p.id}-${gi}"]:checked`)].map((x) => Number(x.value));
        if (g.type === 'one') o[gi] = els[0] ?? 0; else if (els.length) o[gi] = els;
      });
      return o;
    };
    box.onchange = () => { $(`#op-${p.id}`).textContent = peso(optPrice(p, read()).price); };
    $(`#oa-${p.id}`).onclick = () => { add(p, read()); };
  };
  const drawCart = () => {
    const lines = st.cart.map((l, i) => {
      const p = byId(l.product_id); const { price, label: lab } = optPrice(p, l.opts);
      return `<div class="no-line"><div><b class="small">${esc(p.name)}</b>${lab ? `<div class="muted small">${esc(lab)}</div>` : ''}</div>
        <div class="stepper sm"><button type="button" data-dec="${i}" aria-label="Less">−</button><span>${l.qty}</span><button type="button" data-inc="${i}" aria-label="More">+</button></div>
        <span class="price small">${peso(price * l.qty)}</span></div>`;
    });
    $('#ncart').innerHTML = lines.join('') || '<p class="muted small">Tap items on the left to add them.</p>';
    $('#nt').textContent = peso(st.cart.reduce((s, l) => s + optPrice(byId(l.product_id), l.opts).price * l.qty, 0));
    $$('[data-inc]', view).forEach((b) => b.onclick = () => { st.cart[b.dataset.inc].qty++; drawCart(); drawList(); });
    $$('[data-dec]', view).forEach((b) => b.onclick = () => { const l = st.cart[b.dataset.dec]; if (--l.qty <= 0) st.cart.splice(b.dataset.dec, 1); drawCart(); drawList(); });
  };
  $('#nb').onchange = () => {
    st.mid = Number($('#nb').value);
    const dropped = st.cart.filter((l) => !soldHere(byId(l.product_id)));
    st.cart = st.cart.filter((l) => soldHere(byId(l.product_id)));
    if (dropped.length) toast(`${dropped.length} item(s) removed: not sold at this branch`, true);
    drawCats(); drawList(); drawCart();
  };
  const nq = $('#nq');
  nq.oninput = () => { st.q = nq.value; drawList(); };
  nq.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); const first = matches()[0]; if (first) pick(first); } };
  $('#nf').onchange = (e) => $('#naddr').classList.toggle('hidden', e.target.value !== 'delivery');
  drawCats(); drawList(); drawCart(); nq.focus();
  onSubmit($('#no'), async (d) => {
    if (!st.cart.length) throw new Error('Add at least one item');
    const r = await api('/api/staff/orders', { body: { ...d, merchant_id: st.mid, items: st.cart.map((l) => ({ product_id: l.product_id, qty: l.qty, opts: l.opts })) } });
    S.newOrder = null;
    toast(`Order ${r.order.code} sent to ${r.order.merchant}`);
    location.hash = `#/order/${r.order.id}`;
  });
}

// ---------------------------------------------------------------- products
// Menu: a grid of items (rows, grouped by category) × shops (columns). Tap a cell to switch the item on/off at that
// shop; tick items, a whole category, or use a shop column's menu to change many at once.
async function renderProducts(view) {
  const { products } = await api('/api/staff/products');
  const mine = (p) => isAdmin() || S.me.merchant_ids.includes(p.merchant_id);
  const shops = myShops();
  S.menuCat = S.menuCat ?? ''; S.menuQ = S.menuQ ?? ''; S.menuSel = S.menuSel || new Set(); S.menuShow = S.menuShow ?? 'all';
  S.menuOpen = S.menuOpen || {};
  const cats = [...new Set(products.map((p) => p.category || 'Other'))];
  const stateAt = (p, mid) => (!p.merchant_ids.includes(mid) ? 'not_sold' : p.paused_ids.includes(mid) ? 'paused' : 'available');
  const short = (m) => m.name.replace("Jainin's ", '').replace(' & Pastries', '').replace(' Flower Shop', '');
  const fromP = (p) => {
    let min = p.price; let vary = false;
    for (const g of p.options || []) if (g.type === 'one' && g.choices.length) { const a = g.choices.map((c) => c.add); min += Math.min(...a); if (new Set(a).size > 1) vary = true; }
    return (vary ? 'from ' : '') + peso(min);
  };
  const visible = () => {
    const q = S.menuQ.toLowerCase();
    return products.filter((p) => (!S.menuCat || (p.category || 'Other') === S.menuCat)
      && (!q || `${p.name} ${p.category || ''} ${p.subcategory || ''}`.toLowerCase().includes(q))
      && (isAdmin() || p.merchant_ids.some((id) => S.me.merchant_ids.includes(id)))
      && (S.menuShow === 'all' || (S.menuShow === 'off' ? shops.some((m) => stateAt(p, m.id) === 'paused') : !p.available)));
  };
  const STATE_LABEL = { available: 'For sale', paused: 'Paused', not_sold: 'Not sold' };
  const CELL = { available: ['on', 'For sale', '●'], paused: ['paused', 'Paused (sold out)', 'Paused'], not_sold: ['none', 'Not sold here', '—'] };

  view.innerHTML = `
    <div class="menu-head">
      <h1>Menu & items</h1>
      <div class="row" style="gap:8px;flex-wrap:nowrap">
        <input id="f-q" type="search" placeholder="Search items" value="${esc(S.menuQ)}" style="width:220px">
        <select id="f-cat" style="width:auto"><option value="">All categories</option>${cats.map((c) => `<option ${c === S.menuCat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
        <select id="f-show" style="width:auto">
          <option value="all" ${S.menuShow === 'all' ? 'selected' : ''}>All items</option>
          <option value="off" ${S.menuShow === 'off' ? 'selected' : ''}>Paused somewhere</option>
          <option value="unlisted" ${S.menuShow === 'unlisted' ? 'selected' : ''}>Hidden everywhere</option></select>
        <button class="btn" id="add">+ Add item</button>
      </div></div>
    <div class="menu-legend small muted">
      <span><span class="cell on">●</span> for sale</span><span><span class="cell paused">Paused</span> sold out / not today</span><span><span class="cell none">—</span> not sold at that shop</span>
      <span>· Click a cell to switch it. ${isAdmin() ? 'Use the ▾ under a shop name to change a whole category or everything at that shop.' : 'Only admin can add items to a shop.'}</span></div>
    <div id="form-slot"></div>
    <div class="card menu-grid-wrap" style="padding:0"><table class="menu-grid">
      <thead><tr><th class="c-sel"><input type="checkbox" id="sel-all" aria-label="Select all shown"></th><th class="c-item">Item</th>
        ${shops.map((m) => `<th class="c-shop" title="${esc(m.name)}"><div>${esc(short(m))}</div>
          <button type="button" class="shop-menu-btn" data-shopmenu="${m.id}" aria-label="Change items at ${esc(m.name)}">▾</button></th>`).join('')}
        <th class="c-listed" title="Shown on the online store at all">Listed</th><th class="c-edit"></th></tr></thead>
      <tbody id="rows"></tbody></table></div>
    <div class="bulk-bar" id="bulk" hidden>
      <b id="n-sel">0</b> selected
      <span class="muted small">at</span>
      <span class="bulk-shops">${shops.map((m) => `<label class="no-choice"><input type="checkbox" name="bulk-shop" value="${m.id}" checked> ${esc(short(m))}</label>`).join('')}</span>
      <span class="row" style="gap:6px;flex-wrap:nowrap;margin-left:auto">
        <button class="btn small ok" data-bulk="available">Sell</button>
        <button class="btn small ghost" data-bulk="paused">Pause</button>
        ${isAdmin() ? '<button class="btn small ghost" data-bulk="not_sold">Stop selling</button>' : ''}
        <button class="btn small ghost" id="bulk-clear">Clear</button></span></div>
    <div class="pop" id="pop" hidden></div>`;

  const sel = S.menuSel;
  const draw = () => {
    const list = visible();
    const groups = [];
    for (const p of list) { const c = p.category || 'Other'; let g = groups.find((x) => x.c === c); if (!g) groups.push(g = { c, items: [] }); g.items.push(p); }
    $('#rows').innerHTML = groups.map((g) => {
      const open = S.menuOpen[g.c] !== false;
      const allSel = g.items.every((p) => sel.has(p.id));
      return `<tr class="cat-row"><td class="c-sel"><input type="checkbox" data-catsel="${esc(g.c)}" ${allSel ? 'checked' : ''} aria-label="Select all in ${esc(g.c)}"></td>
        <td class="c-item"><button type="button" class="cat-toggle" data-cattoggle="${esc(g.c)}">${open ? '▾' : '▸'} <b>${esc(g.c)}</b> <span class="muted small">${g.items.length}</span></button></td>
        ${shops.map((m) => { const on = g.items.filter((p) => stateAt(p, m.id) === 'available').length;
          return `<td class="c-shop"><button type="button" class="cat-count ${on === g.items.length ? 'all' : on ? 'some' : 'zero'}" data-catshop="${m.id}" data-cat="${esc(g.c)}" title="${on} of ${g.items.length} for sale at ${esc(m.name)}. Click to switch the whole category.">${on}/${g.items.length}</button></td>`; }).join('')}
        <td></td><td></td></tr>` + (open ? g.items.map((p) => `<tr class="${sel.has(p.id) ? 'picked' : ''}">
        <td class="c-sel"><input type="checkbox" class="sel" value="${p.id}" ${sel.has(p.id) ? 'checked' : ''} aria-label="Select ${esc(p.name)}"></td>
        <td class="c-item"><div class="item-cell">
          ${p.image_url ? `<img src="${esc(p.image_url)}" alt="" loading="lazy">` : '<span class="noimg"></span>'}
          <span><b>${esc(p.name)}</b>${p.badge ? ` <span class="pill badge-tag">${esc(p.badge)}</span>` : ''}
            <span class="muted small">${fromP(p)}${p.subcategory ? ` · ${esc(p.subcategory)}` : ''} · ${esc(merchantName(p.merchant_id).replace("Jainin's ", ''))}</span></span></div></td>
        ${shops.map((m) => { const st = stateAt(p, m.id); const [cls, title, txt] = CELL[st];
          const locked = st === 'not_sold' && !isAdmin();
          return `<td class="c-shop"><button type="button" class="cell ${cls}" data-cell="${p.id}" data-shop="${m.id}" data-st="${st}" ${locked ? 'disabled' : ''} title="${title} at ${esc(m.name)}${locked ? '' : ' (click to change)'}">${txt}</button></td>`; }).join('')}
        <td class="c-listed">${mine(p) ? `<label class="switch"><input type="checkbox" data-avail="${p.id}" ${p.available ? 'checked' : ''} aria-label="Listed on the store"><span></span></label>` : (p.available ? 'Yes' : 'No')}</td>
        <td class="c-edit">${mine(p) ? `<button class="btn ghost small" data-edit="${p.id}">Edit</button>` : ''}</td></tr>`).join('') : '');
    }).join('') || `<tr><td colspan="${shops.length + 4}" class="muted" style="padding:1rem">No items match.</td></tr>`;
    const shown = list.map((p) => p.id);
    const all = $('#sel-all'); all.checked = shown.length > 0 && shown.every((id) => sel.has(id)); all.indeterminate = !all.checked && shown.some((id) => sel.has(id));
    $('#n-sel').textContent = sel.size; $('#bulk').hidden = !sel.size;
    wire(list);
  };
  const setState = async (ids, state, mids) => {
    try {
      const r = await api('/api/staff/products/availability', { body: { merchant_ids: mids, product_ids: ids, state } });
      const word = { available: 'for sale', paused: 'paused', not_sold: 'removed' }[state];
      toast(r.changed ? `${r.changed} change${r.changed === 1 ? '' : 's'}: ${word} at ${mids.length === 1 ? merchantName(mids[0]) : `${mids.length} shops`}` : 'Nothing to change');
      // update the local copy instead of reloading, so the page doesn't jump
      for (const id of ids) {
        const p = products.find((x) => x.id === id); if (!p) continue;
        for (const mid of mids) {
          const sold = p.merchant_ids.includes(mid);
          if (state === 'available' && (sold || isAdmin())) { if (!sold) p.merchant_ids.push(mid); p.paused_ids = p.paused_ids.filter((x) => x !== mid); }
          if (state === 'paused' && sold && !p.paused_ids.includes(mid)) p.paused_ids.push(mid);
          if (state === 'not_sold') { p.merchant_ids = p.merchant_ids.filter((x) => x !== mid); p.paused_ids = p.paused_ids.filter((x) => x !== mid); }
        }
      }
      draw();
    } catch (e) { toast(e.message, true); }
  };
  const pop = $('#pop');
  const closePop = () => { pop.hidden = true; };
  const openPop = (anchor, html, bind) => {
    pop.innerHTML = html; pop.hidden = false;
    const r = anchor.getBoundingClientRect();
    pop.style.top = `${window.scrollY + r.bottom + 4}px`;
    pop.style.left = `${Math.min(window.scrollX + r.left, window.scrollX + document.documentElement.clientWidth - pop.offsetWidth - 12)}px`;
    bind(pop);
  };
  if (!S.popBound) {
    S.popBound = true;
    document.addEventListener('click', (e) => { const pp = $('#pop'); if (pp && !pp.hidden && !pp.contains(e.target) && !e.target.closest('[data-shopmenu],[data-catshop]')) pp.hidden = true; });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const pp = $('#pop'); if (pp) pp.hidden = true; } });
  }

  function wire(list) {
    $$('[data-edit]', view).forEach((b) => b.onclick = () => form(products.find((p) => p.id === Number(b.dataset.edit))));
    $$('[data-avail]', view).forEach((cb) => cb.onchange = async () => {
      try { await api(`/api/staff/products/${cb.dataset.avail}`, { method: 'PUT', body: { available: cb.checked } });
        products.find((p) => p.id === Number(cb.dataset.avail)).available = cb.checked ? 1 : 0;
        toast(cb.checked ? 'Listed on the store' : 'Hidden at every shop'); }
      catch (e) { toast(e.message, true); cb.checked = !cb.checked; }
    });
    // one cell: for sale ⇄ paused; not sold → for sale (admin)
    $$('[data-cell]', view).forEach((b) => b.onclick = () => {
      const st = b.dataset.st;
      setState([Number(b.dataset.cell)], st === 'available' ? 'paused' : 'available', [Number(b.dataset.shop)]);
    });
    $$('.sel', view).forEach((c) => c.onchange = () => { c.checked ? sel.add(Number(c.value)) : sel.delete(Number(c.value)); draw(); });
    $$('[data-catsel]', view).forEach((c) => c.onchange = () => {
      list.filter((p) => (p.category || 'Other') === c.dataset.catsel).forEach((p) => (c.checked ? sel.add(p.id) : sel.delete(p.id))); draw();
    });
    $$('[data-cattoggle]', view).forEach((b) => b.onclick = () => { S.menuOpen[b.dataset.cattoggle] = S.menuOpen[b.dataset.cattoggle] === false; draw(); });
    $('#sel-all').onchange = (e) => { list.forEach((p) => (e.target.checked ? sel.add(p.id) : sel.delete(p.id))); draw(); };
    // category × shop: switch the whole category at that shop
    $$('[data-catshop]', view).forEach((b) => b.onclick = () => {
      const mid = Number(b.dataset.catshop); const ids = list.filter((p) => (p.category || 'Other') === b.dataset.cat).map((p) => p.id);
      openPop(b, `<div class="pop-h">${esc(b.dataset.cat)} at ${esc(merchantName(mid))}</div>
        <button data-act="available">Sell all ${ids.length}</button><button data-act="paused">Pause all</button>
        ${isAdmin() ? '<button data-act="not_sold">Stop selling all</button>' : ''}`, (el) => $$('[data-act]', el).forEach((x) => x.onclick = () => { closePop(); setState(ids, x.dataset.act, [mid]); }));
    });
  }
  // shop column menu: whole category or everything shown, at that shop
  $$('[data-shopmenu]', view).forEach((b) => b.onclick = () => {
    const mid = Number(b.dataset.shopmenu);
    const shownIds = visible().map((p) => p.id);
    const picked = [...sel];
    openPop(b, `<div class="pop-h">${esc(merchantName(mid))}</div>
      ${picked.length ? `<div class="pop-sub">${picked.length} selected item(s)</div><button data-act="available" data-scope="sel">Sell selected</button><button data-act="paused" data-scope="sel">Pause selected</button>${isAdmin() ? '<button data-act="not_sold" data-scope="sel">Stop selling selected</button>' : ''}` : ''}
      <div class="pop-sub">All ${shownIds.length} items shown</div>
      <button data-act="available" data-scope="shown">Sell all shown</button><button data-act="paused" data-scope="shown">Pause all shown</button>
      ${isAdmin() ? '<button data-act="not_sold" data-scope="shown">Stop selling all shown</button>' : ''}`, (el) => $$('[data-act]', el).forEach((x) => x.onclick = () => {
      const ids = x.dataset.scope === 'sel' ? picked : shownIds;
      if (x.dataset.act !== 'available' && ids.length > 20 && !confirm(`${x.textContent} (${ids.length} items) at ${merchantName(mid)}?`)) return;
      closePop(); setState(ids, x.dataset.act, [mid]);
    }));
  });
  $$('[data-bulk]', view).forEach((b) => b.onclick = () => {
    const mids = $$('input[name=bulk-shop]:checked', view).map((x) => Number(x.value));
    if (!mids.length) return toast('Tick at least one shop', true);
    const act = b.dataset.bulk;
    if (act === 'not_sold' && !confirm(`Stop selling ${sel.size} item(s) at ${mids.length} shop(s)?`)) return;
    setState([...sel], act, mids);
  });
  $('#bulk-clear').onclick = () => { sel.clear(); draw(); };
  $('#f-cat').onchange = (e) => { S.menuCat = e.target.value; draw(); };
  $('#f-show').onchange = (e) => { S.menuShow = e.target.value; draw(); };
  $('#f-q').oninput = (e) => { S.menuQ = e.target.value; draw(); };
  draw();

  // options <-> text, one group per line:  "Size: Plain = 0 | Pork = 70"   add-ons start with "+":  "+ Add-ons: Bacon = 80 | Ham = 70"
  const optsToText = (opts) => (opts || []).map((g) => `${g.type === 'many' ? '+ ' : ''}${g.name}: ${g.choices.map((c) => `${c.label} = ${c.add}`).join(' | ')}`).join('\n');
  const textToOpts = (t) => t.split('\n').map((l) => l.trim()).filter(Boolean).map((line) => {
    const many = line.startsWith('+');
    const body = line.replace(/^\+\s*/, '');
    const i = body.indexOf(':');
    if (i < 1) throw new Error(`Option line needs "Name: choice = price": ${line}`);
    const choices = body.slice(i + 1).split('|').map((c) => c.trim()).filter(Boolean).map((c) => {
      const m = c.match(/^(.*?)(?:\s*=\s*(-?[\d.]+))?$/);
      return { label: m[1].trim(), add: Number(m[2] || 0) };
    });
    return { name: body.slice(0, i).trim(), type: many ? 'many' : 'one', choices };
  });

  const form = (p = {}) => {
    const shopsFor = p.id ? S.merchants : [];
    $('#form-slot').innerHTML = `<form class="card stack" id="pf" style="margin-bottom:1rem">
      <h3>${p.id ? `Edit ${esc(p.name)}` : 'New item'}</h3>
      <div class="two">
        <div><label>Name</label><input name="name" value="${esc(p.name || '')}" required></div>
        <div><label>Base price (₱)</label><input type="number" step="0.01" min="0" name="price" value="${p.price ?? ''}" required></div>
        <div><label>Category</label><input name="category" list="cat-list" value="${esc(p.category || '')}"><datalist id="cat-list">${cats.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></div>
        <div><label>Sub-section <span class="muted small">(optional, e.g. Rice Bowls)</span></label><input name="subcategory" value="${esc(p.subcategory || '')}"></div>
        <div><label>Tag</label><select name="badge"><option value="">None</option>${['Best seller', 'New', "Chef's pick"].map((t) => `<option ${t === p.badge ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        ${(isAdmin() || multiShop()) && !p.id ? `<div><label>Owner shop</label><select name="merchant_id">${myShops().map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join('')}</select></div>` : '<div></div>'}
      </div>
      <div><label>Description</label><textarea name="description" rows="2">${esc(p.description || '')}</textarea></div>
      ${photoField('image_url', 'Photo', p.image_url)}
      <div><label>When it can be ordered <span class="muted small">(leave empty for any time the shop is open)</span></label>
        <div class="row" style="gap:.25rem .75rem">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((dn, i) => `<label style="font-weight:400;margin:0"><input type="checkbox" name="sch_day" value="${i}" ${p.schedule?.days?.includes(i) ? 'checked' : ''}> ${dn}</label>`).join('')}</div>
        <div class="row" style="margin-top:.4rem"><span class="small muted">From</span><input type="time" name="sch_from" value="${esc(p.schedule?.from || '')}" style="width:auto"><span class="small muted">until</span><input type="time" name="sch_to" value="${esc(p.schedule?.to || '')}" style="width:auto"></div></div>
      <div><label>Options</label><textarea name="options_text" rows="3" placeholder="Choice: Plain = 0 | Pork = 70 | Chicken = 30\n+ Add-ons: Bacon = 80 | Mushroom = 50">${esc(optsToText(p.options))}</textarea>
        <p class="muted small">One group per line: <code>Name: choice = extra price | choice = extra price</code>. Start a line with <code>+</code> for optional add-ons customers can tick several of. Prices are added to the base price.</p></div>
      <label style="font-weight:400"><input type="checkbox" name="brand_shared" ${p.brand_shared ? 'checked' : ''}> Sold at every branch of the owner's brand</label>
      ${isAdmin() && p.id ? `<div><label>At each shop</label><div class="stack" style="--gap:0">${shopsFor.map((m) => `<div class="row between" style="margin:0;padding:.35rem 0;border-bottom:1px solid var(--line)"><span class="small">${esc(m.name)}${m.id === p.merchant_id ? ' <span class="pill">owner</span>' : ''}</span>
        <select data-shop="${m.id}" data-was="${stateAt(p, m.id)}" style="width:auto;min-height:36px;padding:4px 10px">${['available', 'paused', 'not_sold'].map((k) => `<option value="${k}" ${k === stateAt(p, m.id) ? 'selected' : ''}>${STATE_LABEL[k]}</option>`).join('')}</select></div>`).join('')}</div></div>` : ''}
      <div class="row"><button class="btn" type="submit">Save</button><button class="btn ghost" type="button" id="pf-cancel">Cancel</button></div></form>`;
    $('#pf-cancel').onclick = () => { $('#form-slot').innerHTML = ''; };
    bindUploads($('#pf'));
    onSubmit($('#pf'), async (d) => {
      const days = $$('input[name=sch_day]:checked', $('#pf')).map((c) => Number(c.value));
      const schedule = days.length || d.sch_from || d.sch_to ? { days, from: d.sch_from || null, to: d.sch_to || null } : null;
      const bodyData = { schedule, name: d.name, price: Number(d.price), category: d.category, subcategory: d.subcategory, badge: d.badge,
        description: d.description, image_url: d.image_url, brand_shared: !!d.brand_shared, options: textToOpts(d.options_text || ''),
        merchant_id: Number(d.merchant_id) || undefined };
      let id = p.id;
      if (id) await api(`/api/staff/products/${id}`, { method: 'PUT', body: bodyData });
      else id = (await api('/api/staff/products', { body: bodyData })).id;
      for (const sel of $$('[data-shop]', $('#pf'))) {
        if (sel.value !== sel.dataset.was) await api('/api/staff/products/availability', { body: { merchant_id: Number(sel.dataset.shop), product_ids: [id], state: sel.value } });
      }
      toast('Saved'); renderProducts(view);
    });
    $('#pf').scrollIntoView({ behavior: 'smooth' });
  };
  $('#add').onclick = () => form();
}

// ---------------------------------------------------------------- inbox
async function renderInbox(view, customerId, key) {
  const { threads } = await api('/api/staff/threads');
  const active = customerId ? `${customerId}/${key}` : null;
  view.innerHTML = `
    <h1>Inbox</h1>
    <div class="grid wide">
      <div class="card" style="padding:0">${threads.map((t) => {
        const k = `${t.customer_id}/${t.merchant_id ?? 'assistant'}`;
        return `<a href="#/inbox/${k}" class="line" style="display:grid;padding:.7rem 1rem;text-decoration:none;color:inherit;${k === active ? 'background:#fbf3ec' : ''}">
          <span><b>${esc(t.customer_name)}</b><div class="muted small">${t.merchant_id ? esc(t.merchant_name) : 'Shop Assistant'} · ${when(t.last_at)}</div></span><span></span>
          <span>${t.unread ? `<span class="badge">${t.unread}</span>` : ''}</span></a>`;
      }).join('') || '<p class="muted" style="padding:1rem">No messages yet.</p>'}</div>
      <div id="thread">${active ? '' : '<p class="muted">Choose a conversation.</p>'}</div>
    </div>`;
  if (!active) return;
  const t = threads.find((x) => `${x.customer_id}/${x.merchant_id ?? 'assistant'}` === active);
  const isAssistantThread = key === 'assistant';
  $('#thread').innerHTML = `<div class="card stack">
    <div><b>${esc(t?.customer_name || 'Customer')}</b> <span class="muted small">${esc(t?.mobile || '')} ${esc(t?.email || '')}</span></div>
    <div class="chat" id="chat"></div>
    <form class="stack" id="reply">
      <textarea name="body" rows="2" placeholder="Reply…" required></textarea>
      ${isAssistantThread ? `<div class="row"><label style="font-weight:400;margin:0">Send as</label>
        <select name="relay_to_merchant_id" style="width:auto"><option value="">Shop Assistant reply</option>
        ${S.merchants.map((m) => `<option value="${m.id}">Forward into ${esc(m.name)} thread</option>`).join('')}</select></div>` : ''}
      <button class="btn" type="submit">Send</button></form></div>`;
  const draw = (msgs) => {
    $('#chat').innerHTML = msgs.map((x) => `<div class="bubble ${x.sender === 'staff' ? 'me' : ''}">${esc(x.body)}<small>${x.staff_name ? esc(x.staff_name) + ' · ' : ''}${when(x.created_at)}</small></div>`).join('');
    $('#chat').scrollTop = 1e9;
  };
  draw((await api(`/api/staff/threads/${active}`)).messages);
  pollUnread();
  onSubmit($('#reply'), async (d, f) => {
    if (d.relay_to_merchant_id) {
      await api(`/api/staff/threads/${active}`, { body: d });
      toast(`Forwarded to ${merchantName(Number(d.relay_to_merchant_id))}`);
    } else {
      draw((await api(`/api/staff/threads/${active}`, { body: { body: d.body } })).messages);
    }
    f.reset();
  });
}

// ---------------------------------------------------------------- reservations
async function renderReservations(view) {
  const { reservations } = await api('/api/staff/reservations');
  view.innerHTML = `<h1>Bistro reservations</h1>
    <div class="card" style="padding:0;overflow-x:auto"><table>
      <thead><tr><th>Code</th><th>Event</th><th>Guest</th><th>Pax</th><th>Total</th><th>Status</th></tr></thead>
      <tbody>${reservations.map((r) => `<tr>
        <td><b>${esc(r.code)}</b><div class="muted small">${when(r.created_at)}</div></td>
        <td><b>${esc(r.event_name || '')}</b> <span class="pill">${r.kind === 'buffet' ? 'Buffet' : 'Table'}</span><div>${esc(r.event_date)} ${esc(r.event_time)}</div>${r.notes ? `<div class="muted small">${esc(r.notes)}</div>` : ''}</td>
        <td>${esc(r.customer_name)}<div class="muted small">${esc(r.mobile || r.email || '')}</div></td>
        <td>${r.pax}</td><td class="price">${r.total ? peso(r.total) : '—'}</td>
        <td><select data-r="${r.id}" style="width:auto">${['pending', 'confirmed', 'downpayment_paid', 'completed', 'cancelled'].map((s) => `<option value="${s}" ${s === r.status ? 'selected' : ''}>${label(s)}</option>`).join('')}</select></td></tr>`).join('')
        || '<tr><td colspan="6" class="muted">No reservations yet.</td></tr>'}</tbody></table></div>`;
  $$('[data-r]', view).forEach((s) => s.onchange = async () => {
    try { await api(`/api/staff/reservations/${s.dataset.r}/status`, { body: { status: s.value } }); toast('Updated'); }
    catch (e) { toast(e.message, true); }
  });
}

// ---------------------------------------------------------------- staff accounts
async function renderUsers(view) {
  const { users } = await api('/api/staff/users');
  const owner = !!S.me.is_owner;
  const roleOf = (u) => u.is_owner ? 'owner' : u.role;
  const ROLE = { owner: 'Super admin', admin: 'Administrator', merchant: 'Shop staff', assistant: 'Shop assistant' };
  const canEdit = (u) => u.id === S.me.id || owner || (u.role !== 'admin' && !u.is_owner);
  const shopName = (id) => (S.merchants.find((m) => m.id === id)?.name || '').replace("Jainin's ", '');
  const roleOptions = (sel) => Object.entries(ROLE).filter(([k]) => owner || !['owner', 'admin'].includes(k))
    .map(([k, t]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${t}</option>`).join('');
  const shopBoxes = (ids, name) => `<div class="shop-boxes">${S.merchants.map((m) => `<label class="small" style="font-weight:400;display:flex;gap:.4rem;align-items:center">
      <input type="checkbox" name="${name}" value="${m.id}" ${ids.includes(m.id) ? 'checked' : ''} style="width:auto"> ${esc(m.name)}</label>`).join('')}</div>`;
  view.innerHTML = `<h1>Staff accounts</h1>
    <p class="muted small" style="margin:.25rem 0 1rem"><b>Super admin</b>: everything, including admin accounts. <b>Administrator</b>: all shops and orders; can add shop staff. <b>Shop staff</b>: only the shops ticked. <b>Shop assistant</b>: customer messages to the assistant.</p>
    <div class="grid wide" style="align-items:start">
      <div class="card" style="padding:0"><table><thead><tr><th>User</th><th>Access</th><th></th></tr></thead>
        <tbody>${users.map((u) => `<tr><td><b>${esc(u.username)}</b><div class="muted small">${esc(u.name)}${u.must_change ? ' · temporary password' : ''}</div></td>
          <td class="small"><b>${ROLE[roleOf(u)]}</b><div class="muted">${u.role === 'merchant' ? u.merchant_ids.map(shopName).map(esc).join(' + ') : u.role === 'assistant' ? 'Assistant inbox' : 'All shops'}</div></td>
          <td style="white-space:nowrap">${canEdit(u) && u.id !== S.me.id ? `<button class="btn ghost small" data-edit-user="${u.id}">Edit</button> <button class="btn ghost small" data-del="${u.id}">Remove</button>` : u.id === S.me.id ? '<span class="muted small">You</span>' : ''}</td></tr>
          <tr class="hidden" id="eu-${u.id}"><td colspan="3"><form class="stack" data-user-form="${u.id}" style="padding:.5rem 0">
            <div class="two"><div><label>Name</label><input name="name" value="${esc(u.name)}"></div>
              <div><label>Access</label><select name="role" data-role-sel>${roleOptions(roleOf(u))}</select></div></div>
            <div data-shops ${u.role === 'merchant' ? '' : 'class="hidden"'}><label>Shops</label>${shopBoxes(u.merchant_ids, 'merchant_ids')}</div>
            <div><label>New temporary password <span class="muted small">(leave blank to keep)</span></label><input name="password" minlength="8" autocomplete="new-password"></div>
            <div class="row"><button class="btn small" type="submit">Save</button></div></form></td></tr>`).join('')}</tbody></table></div>
      <form class="card stack" id="nu"><h3>Add account</h3>
        <div><label>Access</label><select name="role" data-role-sel>${roleOptions('merchant')}</select></div>
        <div data-shops><label>Shops <span class="muted small">(tick more than one if one login runs several shops)</span></label>${shopBoxes([], 'merchant_ids')}</div>
        <div><label>Name</label><input name="name" placeholder="e.g. Siquijor staff"></div>
        <div><label>Username <span class="muted small">(or email)</span></label><input name="username" required autocapitalize="none" autocomplete="off"></div>
        <div><label>Temporary password (8+)</label><input name="password" minlength="8" required autocomplete="new-password">
          <p class="muted small" style="margin-top:4px">They'll be asked to choose their own password the first time they log in.</p></div>
        <button class="btn" type="submit">Create account</button></form>
    </div>`;
  const wire = (form) => {
    const sel = form.querySelector('[data-role-sel]');
    const box = form.querySelector('[data-shops]');
    sel.onchange = () => box.classList.toggle('hidden', sel.value !== 'merchant');
  };
  const collect = (form) => {
    const fd = new FormData(form);
    return { name: fd.get('name'), role: fd.get('role'), username: fd.get('username') || undefined, password: fd.get('password') || undefined,
      merchant_ids: fd.getAll('merchant_ids').map(Number) };
  };
  const nu = $('#nu'); wire(nu);
  nu.onsubmit = async (e) => {
    e.preventDefault();
    try { await api('/api/staff/users', { body: collect(nu) }); toast('Account created'); renderUsers(view); } catch (err) { toast(err.message, true); }
  };
  $$('[data-user-form]', view).forEach((f) => {
    wire(f);
    f.onsubmit = async (e) => {
      e.preventDefault();
      try { await api(`/api/staff/users/${f.dataset.userForm}`, { method: 'PUT', body: collect(f) }); toast('Account updated'); renderUsers(view); } catch (err) { toast(err.message, true); }
    };
  });
  $$('[data-edit-user]', view).forEach((b) => b.onclick = () => $(`#eu-${b.dataset.editUser}`).classList.toggle('hidden'));
  $$('[data-del]', view).forEach((b) => b.onclick = async () => {
    if (!confirm('Remove this staff account?')) return;
    try { await api(`/api/staff/users/${b.dataset.del}`, { method: 'DELETE' }); renderUsers(view); } catch (e) { toast(e.message, true); }
  });
}

// ---------------------------------------------------------------- reports
async function renderReports(view) {
  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const back = (n) => new Date(Date.parse(today) - n * 86400e3).toISOString().slice(0, 10);
  S.rep = S.rep || { from: back(6), to: today, shop: '' };
  const qs = new URLSearchParams({ from: S.rep.from, to: S.rep.to, ...(S.rep.shop ? { merchant_id: S.rep.shop } : {}) });
  const r = await api('/api/staff/reports?' + qs);
  const max = Math.max(1, ...r.by_day.map((d) => d.sales));
  const table = (rows, cols) => rows.length ? `<table><thead><tr>${cols.map((c) => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>${rows.map((x) => `<tr>${cols.map((c) => `<td>${c[1](x)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<p class="muted small" style="padding:1rem">No sales in this period.</p>';
  view.innerHTML = `
    <div class="row between"><h1>Sales reports</h1>
      <div class="row">
        ${[['Today', 0, 0], ['7 days', 6, 0], ['30 days', 29, 0]].map(([t, a]) => `<button class="chip ${S.rep.from === back(a) && S.rep.to === today ? 'on' : ''}" data-range="${a}">${t}</button>`).join('')}
        <input type="date" id="r-from" value="${S.rep.from}" style="width:auto"> – <input type="date" id="r-to" value="${S.rep.to}" style="width:auto">
        ${isAdmin() || multiShop() ? `<select id="r-shop" style="width:auto"><option value="">${isAdmin() ? 'All shops' : 'All my shops'}</option>${myShops().map((m) => `<option value="${m.id}" ${String(m.id) === S.rep.shop ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select>` : ''}
      </div></div>
    <p class="muted small" style="margin:.25rem 0 1rem">${esc(r.from)} to ${esc(r.to)} · cancelled orders not counted · "collected" counts verified payments and delivered orders.</p>
    <div class="stats" style="margin-bottom:1rem">
      <div class="card stat"><span class="muted small">Sales</span><b>${peso(r.totals.sales)}</b></div>
      <div class="card stat"><span class="muted small">Orders</span><b>${r.totals.orders}</b></div>
      <div class="card stat"><span class="muted small">Average order</span><b>${peso(r.totals.average)}</b></div>
      <div class="card stat"><span class="muted small">Collected</span><b>${peso(r.totals.collected)}</b></div>
      <div class="card stat"><span class="muted small">Delivery fees</span><b>${peso(r.totals.delivery_fees)}</b></div>
    </div>
    <div class="card" style="margin-bottom:1rem"><h3>Sales by day</h3>
      <div class="bars">${r.by_day.map((d) => `<div class="bar" title="${esc(d.day)}: ${peso(d.sales)}, ${d.orders} orders"><span style="height:${Math.max(3, (d.sales / max) * 100)}%"></span><small>${esc(d.day.slice(5))}</small></div>`).join('') || '<p class="muted small">No sales yet.</p>'}</div></div>
    <div class="grid wide">
      <div class="card" style="padding:0"><h3 style="padding:1rem 1rem 0">Best sellers</h3>${table(r.top_items, [['Item', (x) => esc(x.item)], ['Qty', (x) => x.qty], ['Sales', (x) => peso(x.sales)]])}</div>
      <div class="card" style="padding:0"><h3 style="padding:1rem 1rem 0">Popular options</h3>${table(r.top_options, [['Option', (x) => esc(x.option)], ['Times ordered', (x) => x.qty]])}</div>
      ${isAdmin() ? `<div class="card" style="padding:0"><h3 style="padding:1rem 1rem 0">By shop</h3>${table(r.by_shop, [['Shop', (x) => esc(x.shop)], ['Orders', (x) => x.orders], ['Sales', (x) => peso(x.sales)]])}</div>` : ''}
      <div class="card" style="padding:0"><h3 style="padding:1rem 1rem 0">Payment</h3>${table(r.by_payment, [['Method', (x) => esc(label(x.method))], ['Orders', (x) => x.orders], ['Sales', (x) => peso(x.sales)]])}
        <p class="small muted" style="padding:0 1rem 1rem">${r.by_fulfillment.map((x) => `${esc(label(x.fulfillment))}: ${x.orders}`).join(' · ')}</p></div>
    </div>`;
  const go = () => renderReports(view);
  $$('[data-range]', view).forEach((b) => b.onclick = () => { S.rep.from = back(Number(b.dataset.range)); S.rep.to = today; go(); });
  $('#r-from').onchange = (e) => { S.rep.from = e.target.value; go(); };
  $('#r-to').onchange = (e) => { S.rep.to = e.target.value; go(); };
  const rs = $('#r-shop'); if (rs) rs.onchange = () => { S.rep.shop = rs.value; go(); };
}

// ---------------------------------------------------------------- settings
// Settings: a sidebar of sections (Payments, each shop, My password) and one panel at a time. Desktop-first.
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PAY_TYPES_UI = [['gcash', 'GCash', 'Number with a copy button'], ['qrph', 'QR Ph', 'Maya, any bank or e-wallet scans the QR'],
  ['bank', 'Bank transfer', 'Needs bank account details'], ['cod', 'Cash on delivery', 'Delivery orders only'], ['pay_at_branch', 'Pay at the branch', 'Pick-up orders only']];
async function renderSettings(view, tab) {
  S.merchants = (await api('/api/catalog')).merchants;
  const shops = myShops();
  const pay = isAdmin() ? (await api('/api/staff/payments')).payments : null;
  const tabs = [...(pay ? [['payments', 'Payments', 'All shops']] : []), ...shops.map((m) => [`shop-${m.id}`, m.name.replace("Jainin's ", ''), m]), ['account', 'My password', '']];
  const cur = tabs.find((t) => t[0] === tab) ? tab : tabs[0][0];
  const short = (m) => m.name.replace("Jainin's ", '').replace(' & Pastries', '').replace(' Flower Shop', '');
  const shopDot = (m) => `<span class="dot ${m.is_open ? 'on' : 'off'}" title="${m.is_open ? 'Accepting orders' : 'Paused'}"></span>`;
  view.innerHTML = `
    <div class="set-head"><h1>Settings</h1><span class="muted small" id="dirty" hidden>Unsaved changes</span></div>
    <div class="set-layout">
      <nav class="set-nav" aria-label="Settings sections">
        ${pay ? `<div class="set-nav-h">General</div><a href="#/settings/payments" class="${cur === 'payments' ? 'on' : ''}">${icon('wallet', 16)} Payments</a>` : ''}
        <div class="set-nav-h">Shops</div>
        ${shops.map((m) => `<a href="#/settings/shop-${m.id}" class="${cur === `shop-${m.id}` ? 'on' : ''}">${shopDot(m)}<span>${esc(short(m))}</span>${m.hours_week ? '' : `<span class="set-flag" title="Opening hours are not set, so orders are taken at any time">no hours</span>`}</a>`).join('')}
        <div class="set-nav-h">Account</div>
        <a href="#/settings/account" class="${cur === 'account' ? 'on' : ''}">${icon('user', 16)} My password</a>
      </nav>
      <section class="set-panel" id="set-panel"></section>
    </div>`;
  const panel = $('#set-panel');
  const markDirty = (f) => f.addEventListener('input', () => { $('#dirty').hidden = false; S.settingsDirty = true; });
  S.settingsDirty = false;
  $$('.set-nav a', view).forEach((a) => a.addEventListener('click', (e) => {
    if (S.settingsDirty && !confirm('You have unsaved changes. Leave without saving?')) e.preventDefault();
  }));

  if (cur === 'payments') {
    panel.innerHTML = `<form id="payset">
      <div class="set-bar"><div><h2>Payments</h2><p class="muted small">One account receives payments for every Jainin's shop. Customers only see options that are switched on.</p></div>
        <button class="btn" type="submit">Save payments</button></div>
      <div class="set-cols">
        <div class="card"><h3>Payment options</h3>
          <table class="set-table"><thead><tr><th>On</th><th>Option</th><th>Note</th></tr></thead><tbody>
          ${PAY_TYPES_UI.map(([k, t, hint]) => `<tr><td style="width:44px"><label class="switch"><input type="checkbox" name="en_${k}" ${pay.enabled[k] ? 'checked' : ''} aria-label="${t}"><span></span></label></td>
            <td><b>${t}</b></td><td class="muted small">${hint}</td></tr>`).join('')}</tbody></table></div>
        <div class="card stack"><h3>GCash</h3>
          <div class="two"><div><label>Number</label><input name="gcash_number" inputmode="tel" maxlength="30" value="${esc(pay.gcash_number)}" placeholder="09xx-xxx-xxxx"></div>
            <div><label>Account name</label><input name="gcash_name" maxlength="80" value="${esc(pay.gcash_name)}"></div></div>
          <h3 style="margin-top:.75rem">Bank transfer</h3>
          <div><label>Account details</label><textarea name="bank_info" rows="3" placeholder="BPI 1234-5678-90 · Jainin's Cafe">${esc(pay.bank_info)}</textarea></div></div>
        <div class="card stack"><h3>QR Ph</h3>
          <div class="qr-edit">
            <div class="qr-preview">${pay.qr_url ? `<img src="${esc(pay.qr_url)}" alt="QR Ph code" data-prev="qr_url">` : `<img alt="" data-prev="qr_url" style="display:none">`}<span>${esc(pay.qr_name || '')}</span></div>
            <div class="stack" style="flex:1">
              <div><label>QR image</label><div class="row" style="flex-wrap:nowrap"><input name="qr_url" value="${esc(pay.qr_url || '')}" placeholder="Upload or paste a link">
                <label class="btn ghost small" style="margin:0;flex:none">Upload<input type="file" accept="image/*" data-up="qr_url" hidden></label></div>
                <p class="muted small" style="margin-top:4px">Use a sharp, straight-on photo or the image from your Maya/GCash merchant app.</p></div>
              <div><label>Name on the QR</label><input name="qr_name" maxlength="80" value="${esc(pay.qr_name)}"></div>
              ${pay.qr_url ? `<a class="small" href="${esc(pay.qr_url)}" target="_blank" rel="noopener">Open full size ↗</a>` : ''}
            </div></div></div>
      </div></form>`;
    const ps = $('#payset'); bindUploads(ps); markDirty(ps);
    onSubmit(ps, async (d) => {
      await api('/api/staff/payments', { method: 'PUT', body: {
        enabled: Object.fromEntries(PAY_TYPES_UI.map(([k]) => [k, !!d[`en_${k}`]])),
        gcash_number: d.gcash_number, gcash_name: d.gcash_name, qr_url: d.qr_url, qr_name: d.qr_name, bank_info: d.bank_info } });
      S.settingsDirty = false; toast('Payment settings saved'); renderSettings(view, 'payments');
    });
    return;
  }

  if (cur === 'account') {
    panel.innerHTML = `<form class="card" id="pw" style="max-width:520px"><h2>My password</h2>
      <p class="muted small">Logged in as <b>${esc(S.me.username)}</b>.</p>
      <div class="field"><label>Current password</label><input type="password" name="current" required autocomplete="current-password"></div>
      <div class="field"><label>New password (8+)</label><input type="password" name="password" minlength="8" required autocomplete="new-password"></div>
      <button class="btn" type="submit">Change password</button></form>`;
    onSubmit($('#pw'), async (d, f) => { await api('/api/staff/password', { body: d }); toast('Password changed'); f.reset(); });
    return;
  }

  const m = shops.find((x) => `shop-${x.id}` === cur);
  const zones = m.delivery_zones || [];
  const zoneRow = (z = { area: '', fee: '' }) => `<tr><td><input name="zone_area" value="${esc(z.area)}" placeholder="e.g. Poblacion"></td>
    <td style="width:120px"><input name="zone_fee" type="number" min="0" step="1" value="${esc(z.fee)}" placeholder="₱"></td>
    <td style="width:40px"><button type="button" class="btn ghost small" data-zone-del aria-label="Remove area">✕</button></td></tr>`;
  panel.innerHTML = `<form id="shopset" data-m="${m.id}">
    <div class="set-bar">
      <div class="row" style="gap:12px;flex-wrap:nowrap">${m.logo_url ? `<img src="${esc(m.logo_url)}" alt="" class="set-logo">` : ''}
        <div><h2>${esc(m.name)}</h2><a class="small" href="/#/store/${m.id}" target="_blank" rel="noopener">See this store as customers do ↗</a></div></div>
      <div class="row" style="gap:16px;flex-wrap:nowrap">
        <label class="switch-row"><label class="switch"><input type="checkbox" name="is_open" ${m.is_open ? 'checked' : ''}><span></span></label> Accepting online orders</label>
        <button class="btn" type="submit">Save ${esc(m.name.replace("Jainin's ", ''))}</button></div></div>
    <div class="set-cols">
      <div class="card stack"><h3>Store profile</h3>
        <div><label>Tagline <span class="muted small">(under the store name)</span></label><input name="tagline" maxlength="140" value="${esc(m.tagline || '')}"></div>
        <div><label>Address</label><input name="address" maxlength="200" value="${esc(m.address || '')}"></div>
        <div><label>Hours shown to customers <button type="button" class="linklike small" id="hours-fill">fill from opening hours</button></label><input name="hours" maxlength="120" value="${esc(m.hours || '')}" placeholder="Daily 7:00 AM – 9:00 PM"></div>
        <div style="max-width:260px"><label>Phone</label><input name="phone" inputmode="tel" value="${esc(m.phone || '')}"></div>
        <h3 style="margin-top:.5rem">Photos</h3>
        <div class="photo-pair">
          <div class="ph cover">${m.cover_url ? `<img src="${esc(m.cover_url)}" alt="" data-prev="cover_url">` : `<img alt="" data-prev="cover_url" style="display:none"><span class="muted small">No cover photo</span>`}</div>
          <div class="ph logo">${m.logo_url ? `<img src="${esc(m.logo_url)}" alt="" data-prev="logo_url">` : `<img alt="" data-prev="logo_url" style="display:none">`}</div></div>
        <div class="photo-fields">
          <div><label>Cover photo</label><div class="row" style="flex-wrap:nowrap"><input name="cover_url" value="${esc(m.cover_url || '')}" placeholder="Upload or paste a link"><label class="btn ghost small" style="margin:0;flex:none">Upload<input type="file" accept="image/*" data-up="cover_url" hidden></label></div></div>
          <div><label>Logo</label><div class="row" style="flex-wrap:nowrap"><input name="logo_url" value="${esc(m.logo_url || '')}" placeholder="Upload or paste a link"><label class="btn ghost small" style="margin:0;flex:none">Upload<input type="file" accept="image/*" data-up="logo_url" hidden></label></div></div></div>
      </div>
      <div class="card stack"><div class="row between"><h3>Opening hours</h3>
          <label class="switch-row small"><label class="switch"><input type="checkbox" name="hours_on" ${m.hours_week ? 'checked' : ''}><span></span></label> Only take orders in these hours</label></div>
        <p class="muted small">Outside these hours customers can still pre-order for a later time.</p>
        <table class="set-table hours-table ${m.hours_week ? '' : 'off'}"><thead><tr><th>Day</th><th>Open</th><th>From</th><th>To</th></tr></thead><tbody>
        ${DAYS.map((dn, i) => { const h = m.hours_week?.[i]; return `<tr><td><b>${dn}</b></td>
          <td><label class="switch"><input type="checkbox" name="open_${i}" ${!m.hours_week || h ? 'checked' : ''} aria-label="Open on ${dn}"><span></span></label></td>
          <td><input type="time" name="from_${i}" value="${h?.[0] || '07:00'}"></td><td><input type="time" name="to_${i}" value="${h?.[1] || '21:00'}"></td></tr>`; }).join('')}
        </tbody></table>
        <button type="button" class="btn ghost small" id="copy-mon" style="align-self:flex-start">Copy Monday to every day</button>
      </div>
      <div class="card stack"><h3>Delivery</h3>
        <div style="max-width:220px"><label>Standard delivery fee (₱)</label><input type="number" min="0" step="1" name="delivery_fee" value="${m.delivery_fee}"></div>
        <label style="margin-top:.5rem">Delivery areas <span class="muted small">(optional: customers pick an area and pay its fee; leave empty to deliver anywhere at the standard fee)</span></label>
        <table class="set-table"><thead><tr><th>Area</th><th>Fee (₱)</th><th></th></tr></thead><tbody id="zones">${zones.map(zoneRow).join('')}</tbody></table>
        <button type="button" class="btn ghost small" id="zone-add" style="align-self:flex-start">+ Add area</button>
      </div>
    </div></form>`;
  const f = $('#shopset');
  bindUploads(f); markDirty(f);
  const syncHours = () => $('.hours-table', f).classList.toggle('off', !$('input[name=hours_on]', f).checked);
  $('input[name=hours_on]', f).addEventListener('change', syncHours);
  // write the customer-facing hours text from the table, e.g. "Mon–Sat 7:00 AM – 9:00 PM · Sun closed"
  $('#hours-fill').onclick = () => {
    const t12 = (hm) => { const [h, mm] = hm.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
    const days = [1, 2, 3, 4, 5, 6, 0].map((i) => ({ i, v: $(`input[name=open_${i}]`, f).checked ? `${t12($(`input[name=from_${i}]`, f).value)} – ${t12($(`input[name=to_${i}]`, f).value)}` : 'closed' }));
    const runs = [];
    for (const d of days) { const last = runs[runs.length - 1]; if (last && last.v === d.v) last.to = d.i; else runs.push({ from: d.i, to: d.i, v: d.v }); }
    const text = runs.length === 1 ? `Daily ${runs[0].v}` : runs.map((r) => `${DAYS[r.from]}${r.to !== r.from ? `–${DAYS[r.to]}` : ''} ${r.v}`).join(' · ');
    $('input[name=hours]', f).value = text; f.dispatchEvent(new Event('input'));
  };
  $('#copy-mon').onclick = () => {
    for (let i = 0; i < 7; i++) {
      if (i === 1) continue;
      $(`input[name=open_${i}]`, f).checked = $('input[name=open_1]', f).checked;
      $(`input[name=from_${i}]`, f).value = $('input[name=from_1]', f).value;
      $(`input[name=to_${i}]`, f).value = $('input[name=to_1]', f).value;
    }
    f.dispatchEvent(new Event('input'));
  };
  const bindZoneDel = () => $$('[data-zone-del]', f).forEach((b) => b.onclick = () => { b.closest('tr').remove(); f.dispatchEvent(new Event('input')); });
  $('#zone-add').onclick = () => { $('#zones').insertAdjacentHTML('beforeend', zoneRow()); bindZoneDel(); $('#zones tr:last-child input').focus(); };
  bindZoneDel();
  onSubmit(f, async (d) => {
    const hours_week = d.hours_on ? Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((i) => [i, d[`open_${i}`] ? [d[`from_${i}`], d[`to_${i}`]] : null])) : null;
    if (hours_week) for (const [i, h] of Object.entries(hours_week)) if (h && h[0] >= h[1]) throw new Error(`${DAYS[i]}: closing time must be after opening time`);
    const areas = $$('input[name=zone_area]', f).map((x) => x.value.trim());
    const fees = $$('input[name=zone_fee]', f).map((x) => x.value);
    const delivery_zones = areas.map((area, i) => ({ area, fee: Number(fees[i]) })).filter((z) => z.area);
    if (delivery_zones.some((z) => !Number.isFinite(z.fee) || z.fee < 0)) throw new Error('Each delivery area needs a fee');
    await api(`/api/staff/merchants/${m.id}`, { method: 'PUT', body: {
      is_open: !!d.is_open, delivery_fee: Number(d.delivery_fee), tagline: d.tagline, hours: d.hours, address: d.address,
      cover_url: d.cover_url, logo_url: d.logo_url, phone: d.phone, hours_week, delivery_zones } });
    S.settingsDirty = false; toast(`${m.name} saved`); renderSettings(view, cur);
  });
}

boot().catch((e) => { $('#view').innerHTML = `<div class="card">${esc(e.message)}</div>`; });
