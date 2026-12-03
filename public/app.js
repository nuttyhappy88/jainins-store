import { $, $$, esc, peso, when, pill, label, api, toast, onSubmit, brandIcon } from './common.js';

const state = {
  user: null,
  catalog: { merchants: [], products: [] },
  search: '',
  cat: '',
  cart: loadCart(),
};

function loadCart() {
  try { return JSON.parse(localStorage.getItem('jn_cart') || '[]'); } catch { return []; }
}
function saveCart() {
  try { localStorage.setItem('jn_cart', JSON.stringify(state.cart)); } catch { /* storage unavailable */ }
  $('#cart-count').textContent = state.cart.reduce((s, l) => s + l.qty, 0);
}
const merchant = (id) => state.catalog.merchants.find((m) => m.id === id);
const product = (id) => state.catalog.products.find((p) => p.id === id);

// ---------------------------------------------------------------- boot
async function boot() {
  const [me, cat] = await Promise.all([api('/api/me').catch(() => ({ user: null })), api('/api/catalog')]);
  state.user = me.user;
  state.catalog = cat;
  // drop cart lines that are no longer sold
  state.cart = state.cart.filter((l) => product(l.product_id)?.merchant_ids.includes(l.merchant_id));
  saveCart();
  updateNav();
  window.addEventListener('hashchange', render);
  $('#cart-btn').addEventListener('click', openCart);
  $('#cart-bg').addEventListener('click', closeCart);
  render();
}

function updateNav() {
  $('#nav-account').textContent = state.user ? state.user.name.split(' ')[0] : 'Log in';
}

function render() {
  const hash = location.hash.slice(1) || '/';
  const [, page, arg] = hash.split('/');
  $$('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === (page || 'shop')));
  const view = $('#view');
  window.scrollTo(0, 0);
  switch (page) {
    case 'store': return renderStore(view, Number(arg));
    case 'reserve': return renderReserve(view);
    case 'orders': return guard(view, renderOrders);
    case 'messages': return guard(view, (v) => renderMessages(v, arg));
    case 'account': return renderAccount(view);
    case 'checkout': return guard(view, renderCheckout);
    default: return renderHome(view);
  }
}

function guard(view, fn) {
  if (!state.user) {
    sessionStorage.setItem('jn_after_login', location.hash);
    location.hash = '#/account';
    return;
  }
  return fn(view);
}

// ---------------------------------------------------------------- shop: shared bits
const THEMES = {
  cafe: ['#5b2e1f', '#b4573b'],
  cakes: ['#9d3c64', '#e58fac'],
  bistro: ['#24493f', '#5f9479'],
  flowers: ['#8e2c4c', '#e07a95'],
};
function themeOf(m) {
  if (m.kind === 'bistro') return THEMES.bistro;
  if (m.kind === 'flowers') return THEMES.flowers;
  return /(cake|pastr)/i.test(m.brand) ? THEMES.cakes : THEMES.cafe;
}
const coverStyle = (m) => {
  const [a, b] = themeOf(m);
  const grad = `linear-gradient(120deg, ${a}e6, ${b}cc)`;
  return m.cover_url ? `background-image:${grad},url('${encodeURI(m.cover_url).replace(/'/g, '%27').replace(/"/g, '%22')}')` : `background-image:linear-gradient(120deg, ${a}, ${b})`;
};
const logo = (m, cls = '') => `<div class="logo-badge ${cls}">${m.logo_url ? `<img src="${esc(m.logo_url)}" alt="">` : brandIcon(m)}</div>`;
const sisters = (m) => state.catalog.merchants.filter((x) => x.brand === m.brand);
const productsAt = (mid) => state.catalog.products.filter((p) => p.merchant_ids.includes(mid));
const matches = (p, q) => !q || `${p.name} ${p.category || ''} ${p.description || ''}`.toLowerCase().includes(q);
const openBadge = (m) => m.is_open
  ? '<span class="status open">● Open for orders</span>'
  : '<span class="status closed">● Not taking orders</span>';

function bindAddButtons(root) {
  $$('[data-add]', root).forEach((btn) => btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const pid = Number(btn.dataset.add);
    const sel = $(`select[data-branch="${pid}"]`, root);
    const mid = Number(sel ? sel.value : btn.dataset.merchant);
    const mm = merchant(mid);
    if (!mm.is_open) return toast(`${mm.name} is not taking orders right now`, true);
    addToCart(pid, mid);
  }));
  $$('[data-branch]', root).forEach((s) => s.addEventListener('click', (e) => e.stopPropagation()));
  $$('[data-view]', root).forEach((card) => card.addEventListener('click', () => {
    const sel = $(`select[data-branch="${card.dataset.view}"]`, root);
    openProduct(Number(card.dataset.view), Number(sel ? sel.value : card.dataset.merchant) || null);
  }));
}

// storeId set → card is inside that store's page
function productCard(p, storeId) {
  const sellers = p.merchant_ids.map(merchant).filter(Boolean);
  const fixed = storeId || (sellers.length === 1 ? sellers[0].id : null);
  const seller = merchant(fixed || sellers[0].id);
  const onlyHere = storeId && !p.brand_shared && sisters(seller).length > 1;
  const pick = fixed ? '' : `<select data-branch="${p.id}" aria-label="Choose branch">
      ${sellers.map((s) => `<option value="${s.id}">${esc(s.location)} branch</option>`).join('')}</select>`;
  return `<article class="card product" data-view="${p.id}" data-merchant="${fixed || ''}" tabindex="0">
    <div class="img">${p.image_url ? `<img src="${esc(p.image_url)}" alt="" loading="lazy">` : brandIcon(seller)}
      ${onlyHere ? '<span class="tag">Only at this branch</span>' : ''}</div>
    <div class="body">
      ${storeId ? '' : `<div class="muted small">${esc(fixed ? seller.name : seller.brand)}</div>`}
      <h3>${esc(p.name)}</h3>
      ${p.description ? `<div class="muted small clamp">${esc(p.description)}</div>` : ''}
      ${pick}
      <div class="row between"><span class="price">${peso(p.price)}</span>
        <button class="btn small" data-add="${p.id}" data-merchant="${fixed || ''}" ${seller.is_open || !fixed ? '' : 'disabled'}>Add</button></div>
    </div></article>`;
}

// ---------------------------------------------------------------- home: store directory + everything
function renderHome(view) {
  const { merchants, products } = state.catalog;
  const brands = [...new Set(merchants.map((m) => m.brand))];
  const cats = [...new Set(products.map((p) => p.category).filter(Boolean))].sort();
  view.innerHTML = `
    <section class="hero">
      <h1>One store for all of Jainin's</h1>
      <p>Coffee, cakes, food trays, catering and flowers — one account, one cart, every branch.</p>
    </section>
    <h2 class="section-title">Our stores</h2>
    <div class="stores">
      ${brands.map((b) => merchants.filter((m) => m.brand === b).map((m) => `
        <a class="store-card" href="#/store/${m.id}">
          <div class="store-cover" style="${coverStyle(m)}">${logo(m)}</div>
          <div class="store-body">
            <h3>${esc(m.name)}</h3>
            <div class="muted small">${esc(m.tagline || m.brand)}</div>
            <div class="store-meta small">
              <span>📍 ${esc(m.location)}</span>
              <span>🛍️ ${productsAt(m.id).length} items</span>
              ${m.delivery_fee ? `<span>🛵 ${peso(m.delivery_fee)}</span>` : '<span>🛵 Free delivery</span>'}
            </div>
            ${openBadge(m)}
          </div>
        </a>`).join('')).join('')}
    </div>
    <h2 class="section-title">Browse everything</h2>
    <div class="field"><input id="search" type="search" placeholder="Search coffee, cakes, trays, bouquets…" value="${esc(state.search)}"></div>
    <div class="chips" id="cats" style="margin-bottom:.75rem">
      <button class="chip ${!state.cat ? 'on' : ''}" data-cat="">All</button>
      ${cats.map((c) => `<button class="chip ${state.cat === c ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}
    </div>
    <div class="grid" id="products"></div>`;

  const draw = () => {
    const q = state.search.toLowerCase();
    const list = products.filter((p) => matches(p, q) && (!state.cat || p.category === state.cat));
    const box = $('#products');
    box.innerHTML = list.length ? list.map((p) => productCard(p, null)).join('') : '<p class="muted">No items found.</p>';
    bindAddButtons(box);
  };
  $('#search').addEventListener('input', (e) => { state.search = e.target.value; draw(); });
  $$('[data-cat]', view).forEach((c) => c.addEventListener('click', () => {
    state.cat = c.dataset.cat;
    $$('[data-cat]', view).forEach((x) => x.classList.toggle('on', x === c));
    draw();
  }));
  draw();
}

// ---------------------------------------------------------------- one store's page
function renderStore(view, id) {
  const m = merchant(id);
  if (!m) { view.innerHTML = '<div class="card">Store not found. <a href="#/">See all stores</a></div>'; return; }
  const items = productsAt(m.id);
  const cats = [...new Set(items.map((p) => p.category || 'Other'))];
  const sis = sisters(m);
  let q = '';

  view.innerHTML = `
    <a href="#/" class="small">← All stores</a>
    <section class="store-banner" style="${coverStyle(m)}">
      ${logo(m, 'big')}
      <div>
        <h1>${esc(m.name)}</h1>
        ${m.tagline ? `<p>${esc(m.tagline)}</p>` : ''}
        <div class="banner-meta">
          <span>📍 ${esc(m.location)}</span>
          ${m.hours ? `<span>🕒 ${esc(m.hours)}</span>` : ''}
          <span>🛵 ${m.delivery_fee ? 'Delivery ' + peso(m.delivery_fee) : 'Free delivery'}</span>
          ${openBadge(m)}
        </div>
      </div>
    </section>
    <div class="row" style="margin:.75rem 0">
      <a class="btn" href="#/messages/${m.id}">💬 Message store</a>
      ${m.phone ? `<a class="btn ghost" href="tel:${esc(m.phone.replace(/[^\d+]/g, ''))}">📞 ${esc(m.phone)}</a>` : ''}
      ${m.kind === 'bistro' ? '<a class="btn ghost" href="#/reserve">📅 Reserve the venue</a>' : ''}
      ${sis.length > 1 ? `<div class="branch-switch"><span class="muted small">Branch:</span>
        ${sis.map((s) => `<a class="chip ${s.id === m.id ? 'on' : ''}" href="#/store/${s.id}">${esc(s.location)}</a>`).join('')}</div>` : ''}
    </div>
    ${m.is_open ? '' : `<div class="card notice">This store isn't taking online orders right now. You can still browse the menu or send them a message.</div>`}
    ${m.kind === 'bistro' ? `<div class="card row between notice-soft">
      <div><b>Planning an event?</b><div class="muted small">Buffet setup ₱450/person · minimum 30 guests · book at least 3 days ahead</div></div>
      <a class="btn" href="#/reserve">Reserve</a></div>` : ''}
    <div class="menu-bar">
      <input id="store-search" type="search" placeholder="Search ${esc(m.name)}…">
      <div class="chips" id="cat-nav">${cats.map((c, i) => `<a class="chip ${i === 0 ? 'on' : ''}" href="#cat-${i}" data-jump="${i}">${esc(c)}</a>`).join('')}</div>
    </div>
    <div id="menu"></div>`;

  const draw = () => {
    const lq = q.toLowerCase();
    const html = cats.map((c, i) => {
      const list = items.filter((p) => (p.category || 'Other') === c && matches(p, lq));
      if (!list.length) return '';
      return `<section class="menu-section" id="cat-${i}" data-sec="${i}">
        <h2>${esc(c)} <span class="muted small">${list.length}</span></h2>
        <div class="grid">${list.map((p) => productCard(p, m.id)).join('')}</div></section>`;
    }).join('');
    $('#menu').innerHTML = html || `<p class="muted">${items.length ? 'No items match your search.' : 'This store has no items online yet.'}</p>`;
    bindAddButtons($('#menu'));
  };
  draw();
  $('#store-search').addEventListener('input', (e) => { q = e.target.value; draw(); });

  // category chips jump to sections without touching the #/ route
  $$('[data-jump]', view).forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    const sec = $(`#cat-${a.dataset.jump}`);
    if (sec) window.scrollTo({ top: sec.getBoundingClientRect().top + window.scrollY - 130, behavior: 'smooth' });
  }));
  // highlight the category currently on screen
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) if (en.isIntersecting) {
        $$('[data-jump]', view).forEach((a) => a.classList.toggle('on', a.dataset.jump === en.target.dataset.sec));
      }
    }, { rootMargin: '-140px 0px -60% 0px' });
    $$('.menu-section', view).forEach((s) => io.observe(s));
  }
}

// ---------------------------------------------------------------- product quick view
function openProduct(pid, mid) {
  const p = product(pid);
  if (!p) return;
  const sellers = p.merchant_ids.map(merchant).filter(Boolean);
  let chosen = mid || sellers[0].id;
  let qty = 1;
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(p.name)}">
    <button class="modal-x" aria-label="Close">×</button>
    <div class="img big">${p.image_url ? `<img src="${esc(p.image_url)}" alt="">` : brandIcon(merchant(chosen))}</div>
    <div class="stack" style="padding:1rem">
      <div class="muted small">${p.category ? esc(p.category) : ''}</div>
      <h2>${esc(p.name)}</h2>
      ${p.description ? `<p style="margin:0">${esc(p.description)}</p>` : ''}
      <div class="field"><label>From</label>
        ${sellers.length > 1 ? `<select id="pv-branch">${sellers.map((s) => `<option value="${s.id}" ${s.id === chosen ? 'selected' : ''}>${esc(s.name)}${s.is_open ? '' : ' (closed)'}</option>`).join('')}</select>`
          : `<div>${esc(sellers[0].name)}</div>`}</div>
      <div class="row between">
        <div class="qty"><button id="pv-dec" aria-label="Less">−</button><span id="pv-q">1</span><button id="pv-inc" aria-label="More">+</button></div>
        <button class="btn" id="pv-add">Add · <span id="pv-total">${peso(p.price)}</span></button>
      </div>
      <a class="small" href="#/store/${chosen}" id="pv-store">Visit store →</a>
    </div></div>`;
  document.body.append(bg);
  document.body.style.overflow = 'hidden';
  const close = () => { bg.remove(); document.body.style.overflow = ''; document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
  $('.modal-x', bg).onclick = close;
  $('#pv-store', bg).onclick = close;
  const upd = () => { $('#pv-q', bg).textContent = qty; $('#pv-total', bg).textContent = peso(p.price * qty); };
  $('#pv-dec', bg).onclick = () => { qty = Math.max(1, qty - 1); upd(); };
  $('#pv-inc', bg).onclick = () => { qty += 1; upd(); };
  const br = $('#pv-branch', bg);
  if (br) br.onchange = () => { chosen = Number(br.value); $('#pv-store', bg).href = `#/store/${chosen}`; };
  $('#pv-add', bg).onclick = () => {
    const mm = merchant(chosen);
    if (!mm.is_open) return toast(`${mm.name} is not taking orders right now`, true);
    addToCart(p.id, chosen, qty);
    close();
  };
  $('.modal-x', bg).focus();
}

// ---------------------------------------------------------------- cart
function addToCart(pid, mid, qty = 1) {
  const line = state.cart.find((l) => l.product_id === pid && l.merchant_id === mid);
  if (line) line.qty += qty; else state.cart.push({ product_id: pid, merchant_id: mid, qty });
  saveCart();
  toast(`Added ${product(pid).name}`);
}

function cartGroups() {
  const groups = new Map();
  for (const l of state.cart) {
    const p = product(l.product_id);
    if (!p) continue;
    if (!groups.has(l.merchant_id)) groups.set(l.merchant_id, { m: merchant(l.merchant_id), lines: [], subtotal: 0 });
    const g = groups.get(l.merchant_id);
    g.lines.push({ ...l, p });
    g.subtotal += p.price * l.qty;
  }
  return [...groups.values()];
}

function openCart() { $('#cart').classList.remove('hidden'); $('#cart-bg').classList.remove('hidden'); renderCart(); }
function closeCart() { $('#cart').classList.add('hidden'); $('#cart-bg').classList.add('hidden'); }

function renderCart() {
  const el = $('#cart');
  const groups = cartGroups();
  const total = groups.reduce((s, g) => s + g.subtotal, 0);
  el.innerHTML = `
    <div class="row between"><h2>Your cart</h2><button class="btn ghost small" id="cart-close">Close</button></div>
    ${groups.length ? groups.map((g) => `
      <div class="card" style="margin:.75rem 0">
        <h3>${brandIcon(g.m)} ${esc(g.m.name)}</h3>
        ${g.lines.map((l) => `<div class="line">
          <div>${esc(l.p.name)}<div class="muted small">${peso(l.p.price)}</div></div>
          <div class="qty"><button data-dec="${l.product_id}:${l.merchant_id}">−</button><span>${l.qty}</span><button data-inc="${l.product_id}:${l.merchant_id}">+</button></div>
          <div class="price right">${peso(l.p.price * l.qty)}</div></div>`).join('')}
        <div class="row between small" style="margin-top:.5rem"><span class="muted">Subtotal</span><b>${peso(g.subtotal)}</b></div>
      </div>`).join('') + `
      <p class="muted small">Items from different stores become separate orders, each prepared and delivered by that store.</p>
      <div class="row between"><b>Total (before delivery)</b><b class="price">${peso(total)}</b></div>
      <a class="btn" style="width:100%;margin-top:.75rem" href="#/checkout" id="go-checkout">Checkout</a>`
    : '<p class="muted">Your cart is empty.</p>'}`;
  $('#cart-close').onclick = closeCart;
  const go = $('#go-checkout'); if (go) go.onclick = closeCart;
  $$('[data-inc],[data-dec]', el).forEach((b) => b.addEventListener('click', () => {
    const [pid, mid] = (b.dataset.inc || b.dataset.dec).split(':').map(Number);
    const line = state.cart.find((l) => l.product_id === pid && l.merchant_id === mid);
    line.qty += b.dataset.inc ? 1 : -1;
    if (line.qty <= 0) state.cart = state.cart.filter((l) => l !== line);
    saveCart(); renderCart();
  }));
}

// ---------------------------------------------------------------- checkout
function renderCheckout(view) {
  const groups = cartGroups();
  if (!groups.length) { view.innerHTML = '<div class="card">Your cart is empty. <a href="#/">Go shopping</a></div>'; return; }
  const u = state.user;
  view.innerHTML = `
    <h1>Checkout</h1>
    <div class="grid wide">
      <form class="card" id="co">
        <div class="field"><label>How do you want to get it?</label>
          <select name="fulfillment" id="ful"><option value="delivery">Delivery</option><option value="pickup">Pick up at the branch</option></select></div>
        <div class="field" id="addr-f"><label>Delivery address</label><textarea name="address" rows="2" required>${esc(u.address || '')}</textarea></div>
        <div class="field"><label>Preferred date & time (optional)</label><input type="datetime-local" name="schedule_at"></div>
        <div class="field"><label>Payment</label>
          <select name="payment_method" id="pm">
            <option value="gcash">GCash (send reference number)</option>
            <option value="bank">Bank transfer (send reference number)</option>
            <option value="cod">Cash on delivery</option>
            <option value="pay_at_branch">Pay at the branch</option>
          </select></div>
        <div class="field" id="ref-f"><label>Payment reference no. <span class="muted small">(you can also add this later in My orders)</span></label><input name="payment_ref" maxlength="80"></div>
        <div class="field"><label>Notes for the store (optional)</label><textarea name="notes" rows="2" maxlength="500"></textarea></div>
        <button class="btn" type="submit" style="width:100%">Place order</button>
        <p class="muted small">Online payments are checked manually by each store before your order is prepared.</p>
      </form>
      <div class="card stack">
        <h2>Summary</h2>
        ${groups.map((g) => `<div><b>${esc(g.m.name)}</b>
          ${g.lines.map((l) => `<div class="row between small"><span>${l.qty} × ${esc(l.p.name)}</span><span>${peso(l.p.price * l.qty)}</span></div>`).join('')}
          <div class="row between small muted fee"><span>Delivery fee</span><span data-fee="${g.m.id}">${peso(g.m.delivery_fee)}</span></div>
          ${g.m.payment_info ? `<div class="small muted">Pay to: ${esc(g.m.payment_info)}</div>` : ''}</div>`).join('<hr>')}
        <hr><div class="row between"><b>Total</b><b class="price" id="co-total"></b></div>
      </div>
    </div>`;

  const ful = $('#ful'), pm = $('#pm');
  const sync = () => {
    const pickup = ful.value === 'pickup';
    $('#addr-f').classList.toggle('hidden', pickup);
    $('#addr-f textarea').required = !pickup;
    $$('.fee').forEach((e) => e.classList.toggle('hidden', pickup));
    $('option[value=cod]', pm).disabled = pickup;
    if (pickup && pm.value === 'cod') pm.value = 'pay_at_branch';
    $('#ref-f').classList.toggle('hidden', !['gcash', 'bank'].includes(pm.value));
    const total = groups.reduce((s, g) => s + g.subtotal + (pickup ? 0 : g.m.delivery_fee), 0);
    $('#co-total').textContent = peso(total);
  };
  ful.onchange = sync; pm.onchange = sync; sync();

  onSubmit($('#co'), async (data) => {
    const res = await api('/api/checkout', { body: { ...data, items: state.cart } });
    state.cart = []; saveCart();
    toast(`Order placed! ${res.orders.map((o) => o.code).join(', ')}`);
    location.hash = '#/orders';
  });
}

// ---------------------------------------------------------------- orders
async function renderOrders(view) {
  view.innerHTML = '<p class="muted">Loading…</p>';
  const [{ orders }, { reservations }] = await Promise.all([api('/api/my/orders'), api('/api/my/reservations')]);
  view.innerHTML = `
    <h1>My orders</h1>
    ${orders.length ? '' : '<div class="card">No orders yet. <a href="#/">Start shopping</a></div>'}
    <div class="stack">${orders.map((o) => `
      <div class="card stack">
        <div class="row between"><div><b>${esc(o.code)}</b> · ${esc(o.merchant_name)}<div class="muted small">${when(o.created_at)} · ${esc(label(o.fulfillment))}</div></div>
          <div class="row">${pill(o.status)} ${pill(o.payment_status)}</div></div>
        <div class="small">${o.items.map((i) => `${i.qty} × ${esc(i.name)}`).join(', ')}</div>
        <div class="row between"><span class="muted small">${esc(label(o.payment_method))}${o.payment_ref ? ' · Ref ' + esc(o.payment_ref) : ''}</span><b>${peso(o.total)}</b></div>
        ${['unpaid', 'rejected'].includes(o.payment_status) && ['gcash', 'bank'].includes(o.payment_method) && o.status !== 'cancelled' ? `
          <form class="row" data-pay="${esc(o.code)}">
            <input name="payment_ref" placeholder="${o.payment_status === 'rejected' ? 'Payment was rejected — enter a new reference' : 'Enter payment reference no.'}" style="flex:1" required>
            <input type="hidden" name="payment_method" value="${esc(o.payment_method)}">
            <button class="btn small" type="submit">Submit</button></form>
          ${o.payment_info ? `<div class="muted small">Pay to: ${esc(o.payment_info)}</div>` : ''}` : ''}
        <div class="row">
          <a class="btn ghost small" href="#/messages/${o.merchant_id}">Message store</a>
          ${o.status === 'pending' ? `<button class="btn ghost small" data-cancel="${esc(o.code)}">Cancel</button>` : ''}
        </div>
      </div>`).join('')}</div>
    ${reservations.length ? `<h2 style="margin-top:1.5rem">My reservations</h2><div class="stack">${reservations.map((r) => `
      <div class="card row between"><div><b>${esc(r.code)}</b> · Bistro buffet for ${r.pax}<div class="muted small">${esc(r.event_date)} ${esc(r.event_time)}</div></div>
        <div class="row">${pill(r.status)} <b>${peso(r.total)}</b></div></div>`).join('')}</div>` : ''}`;

  $$('[data-pay]', view).forEach((f) => onSubmit(f, async (d) => {
    await api(`/api/my/orders/${encodeURIComponent(f.dataset.pay)}/payment`, { body: d });
    toast('Reference sent. The store will verify it shortly.');
    renderOrders(view);
  }));
  $$('[data-cancel]', view).forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('Cancel this order?')) return;
    try { await api(`/api/my/orders/${encodeURIComponent(b.dataset.cancel)}/cancel`, { method: 'POST' }); toast('Order cancelled'); renderOrders(view); }
    catch (e) { toast(e.message, true); }
  }));
}

// ---------------------------------------------------------------- messages
async function renderMessages(view, key) {
  const { merchants } = state.catalog;
  const options = [{ key: 'assistant', name: 'Shop Assistant (all stores)' }, ...merchants.map((m) => ({ key: String(m.id), name: m.name }))];
  const active = key || 'assistant';
  view.innerHTML = `
    <h1>Messages</h1>
    <div class="chips" style="margin-bottom:.75rem">${options.map((o) => `<a class="chip ${o.key === active ? 'on' : ''}" href="#/messages/${o.key}">${esc(o.name)}</a>`).join('')}</div>
    <div class="card stack">
      <div class="muted small">${active === 'assistant' ? 'Not sure which store? Message our shop assistant and we\'ll pass it to the right branch.' : 'Message this store directly.'}</div>
      <div class="chat" id="chat"><p class="muted">Loading…</p></div>
      <form class="row" id="send"><input name="body" placeholder="Type a message…" style="flex:1" required maxlength="2000"><button class="btn" type="submit">Send</button></form>
    </div>`;
  const draw = (msgs) => {
    const chat = $('#chat');
    chat.innerHTML = msgs.length ? msgs.map((x) => `<div class="bubble ${x.sender === 'customer' ? 'me' : ''}">${esc(x.body)}<small>${when(x.created_at)}</small></div>`).join('')
      : '<p class="muted small">No messages yet — say hi!</p>';
    chat.scrollTop = chat.scrollHeight;
  };
  draw((await api(`/api/my/messages/${active}`)).messages);
  onSubmit($('#send'), async (d, f) => {
    draw((await api(`/api/my/messages/${active}`, { body: d })).messages);
    f.reset();
  });
  // light refresh while the thread is open
  const timer = setInterval(async () => {
    if (!location.hash.startsWith('#/messages')) return clearInterval(timer);
    try { draw((await api(`/api/my/messages/${active}`)).messages); } catch { clearInterval(timer); }
  }, 15000);
}

// ---------------------------------------------------------------- reservation
function renderReserve(view) {
  const bistro = state.catalog.merchants.find((m) => m.kind === 'bistro');
  const min = new Date(Date.now() + 8 * 3600e3 + 3 * 86400e3).toISOString().slice(0, 10);
  view.innerHTML = `
    <section class="hero"><h1>Jainin's Bistro — events & catering</h1>
      <p>Buffet setup at ₱450 per person · minimum 30 guests · reserve at least 3 days ahead. Down payment can be made at any branch.</p></section>
    <form class="card" id="rs" style="max-width:560px">
      <div class="two">
        <div class="field"><label>Event date</label><input type="date" name="event_date" min="${min}" required></div>
        <div class="field"><label>Start time</label><input type="time" name="event_time" required></div>
      </div>
      <div class="field"><label>Number of guests</label><input type="number" name="pax" min="30" value="30" required id="pax"></div>
      <div class="field"><label>Occasion & requests</label><textarea name="notes" rows="3" placeholder="Birthday, wedding, menu preferences…"></textarea></div>
      <div class="row between"><span class="muted">Estimated total</span><b class="price" id="est">${peso(30 * 450)}</b></div>
      <button class="btn" type="submit" style="width:100%;margin-top:.75rem">${state.user ? 'Send reservation request' : 'Log in to reserve'}</button>
    </form>`;
  $('#pax').addEventListener('input', (e) => { $('#est').textContent = peso(Math.max(0, Number(e.target.value) || 0) * 450); });
  onSubmit($('#rs'), async (d) => {
    if (!state.user) { sessionStorage.setItem('jn_after_login', '#/reserve'); location.hash = '#/account'; return; }
    const r = await api('/api/reservations', { body: { ...d, merchant_id: bistro?.id } });
    toast(`Reservation ${r.code} sent! The Bistro will confirm with you.`);
    location.hash = '#/orders';
  });
}

// ---------------------------------------------------------------- account
function renderAccount(view) {
  if (state.user) {
    const u = state.user;
    view.innerHTML = `
      <h1>My account</h1>
      <form class="card" id="prof" style="max-width:560px">
        <p class="muted small">${esc(u.email || '')}${u.email && u.mobile ? ' · ' : ''}${esc(u.mobile || '')}</p>
        <div class="field"><label>Name</label><input name="name" value="${esc(u.name)}" required></div>
        <div class="field"><label>Town / location</label><input name="location" value="${esc(u.location)}" required></div>
        <div class="field"><label>Default delivery address</label><textarea name="address" rows="2">${esc(u.address || '')}</textarea></div>
        <div class="row"><button class="btn" type="submit">Save</button><button class="btn ghost" type="button" id="logout">Log out</button></div>
      </form>`;
    onSubmit($('#prof'), async (d) => { await api('/api/me', { method: 'PUT', body: d }); state.user = (await api('/api/me')).user; updateNav(); toast('Saved'); });
    $('#logout').onclick = async () => { await api('/api/auth/logout', { method: 'POST' }); state.user = null; updateNav(); location.hash = '#/'; };
    return;
  }
  view.innerHTML = `
    <div class="grid wide">
      <form class="card" id="login">
        <h2>Log in</h2>
        <div class="field"><label>Email or mobile number</label><input name="login" required autocomplete="username"></div>
        <div class="field"><label>Password</label><input type="password" name="password" required autocomplete="current-password"></div>
        <button class="btn" type="submit">Log in</button>
      </form>
      <form class="card" id="reg">
        <h2>Create an account</h2>
        <p class="muted small">One account works for every Jainin's store.</p>
        <div class="field"><label>Full name</label><input name="name" required></div>
        <div class="two">
          <div class="field"><label>Email</label><input type="email" name="email" autocomplete="email"></div>
          <div class="field"><label>Mobile</label><input name="mobile" placeholder="09xx xxx xxxx" autocomplete="tel"></div>
        </div>
        <div class="field"><label>Town / location</label>
          <select name="location" required><option value="">Choose…</option>
          ${['Siquijor', 'San Juan', 'Larena', 'Lazi', 'Maria', 'Enrique Villanueva', 'Other'].map((t) => `<option>${t}</option>`).join('')}</select></div>
        <div class="field"><label>Password <span class="muted small">(8+ characters)</span></label><input type="password" name="password" minlength="8" required autocomplete="new-password"></div>
        <button class="btn" type="submit">Create account</button>
      </form>
    </div>`;
  const after = async () => {
    state.user = (await api('/api/me')).user; updateNav();
    const next = sessionStorage.getItem('jn_after_login'); sessionStorage.removeItem('jn_after_login');
    location.hash = next || '#/';
    if (!next) toast(`Welcome, ${state.user.name.split(' ')[0]}!`);
  };
  onSubmit($('#login'), async (d) => { await api('/api/auth/login', { body: d }); await after(); });
  onSubmit($('#reg'), async (d) => {
    if (!d.email && !d.mobile) throw new Error('Enter an email or a mobile number');
    await api('/api/auth/register', { body: d }); await after();
  });
}

boot().catch((e) => { $('#view').innerHTML = `<div class="card">Couldn't load the store: ${esc(e.message)}</div>`; });
