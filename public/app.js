import { $, $$, esc, peso, when, pill, statusPill, label, api, toast, onSubmit, brandIcon } from './common.js';
import { icon, themeOf } from './icons.js';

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
const cartCount = () => state.cart.reduce((s, l) => s + l.qty, 0);
const cartTotal = () => state.cart.reduce((s, l) => { const p = product(l.product_id); return s + (p ? priced(p, l.opts).price : 0) * l.qty; }, 0);
function saveCart() {
  try { localStorage.setItem('jn_cart', JSON.stringify(state.cart)); } catch { /* storage unavailable */ }
  const n = cartCount();
  $$('.count[data-cart]').forEach((c) => { c.textContent = n; c.dataset.n = n; });
  updateCartBar();
}
const merchant = (id) => state.catalog.merchants.find((m) => m.id === id);
// item options: price and label for a set of picks {groupIndex: choiceIndex | [choiceIndexes]}
function priced(p, opts = {}) {
  let price = p.price;
  const parts = [];
  (p.options || []).forEach((g, gi) => {
    if (g.type === 'one') { const c = g.choices[opts?.[gi] ?? 0] || g.choices[0]; price += c.add; parts.push(c.label); }
    else for (const i of opts?.[gi] || []) { const c = g.choices[i]; if (c) { price += c.add; parts.push(`+ ${c.label}`); } }
  });
  return { price, label: parts.join(', ') };
}
// lowest price across required choices, and whether it varies
function fromPrice(p) {
  let min = p.price; let varies = false;
  for (const g of p.options || []) if (g.type === 'one' && g.choices.length) {
    const adds = g.choices.map((c) => c.add);
    min += Math.min(...adds); if (new Set(adds).size > 1) varies = true;
  }
  return { min, varies };
}
const needsChoice = (p) => (p.options || []).some((g) => g.type === 'one' && g.choices.length > 1);
const sameOpts = (a, b) => JSON.stringify(a || {}) === JSON.stringify(b || {});
const product = (id) => state.catalog.products.find((p) => p.id === id);
const firstName = () => (state.user?.name || '').split(' ')[0];

// ---------------------------------------------------------------- chrome (top bar, bottom nav, cart bar)
function buildChrome() {
  $('#nav-msg').innerHTML = icon('message', 20);
  $('#cart-btn').innerHTML = `${icon('bag', 20)}<span class="count" data-cart data-n="0"></span>`;
  $('#nav-account').innerHTML = icon('user', 20);
  $('#bottom-nav').innerHTML = `
    <a href="#/" data-nav="shop">${icon('home', 22)}Home</a>
    <button type="button" data-open-cart>${icon('bag', 22)}Cart<span class="count" data-cart data-n="0"></span></button>
    <a href="#/orders" data-nav="orders">${icon('receipt', 22)}Orders</a>
    <a href="#/account" data-nav="account">${icon('user', 22)}Profile</a>`;
  $('#cart-btn').addEventListener('click', openCart);
  $('[data-open-cart]').addEventListener('click', openCart);
  $('#cart-bar').addEventListener('click', openCart);
}

function updateCartBar() {
  const bar = $('#cart-bar');
  const n = cartCount();
  const page = (location.hash.split('/')[1] || '');
  bar.classList.toggle('show', n > 0 && ['', 'store'].includes(page));
  bar.innerHTML = `<span>${n} item${n === 1 ? '' : 's'} · ${peso(cartTotal())}</span><span class="go">View cart ${icon('right', 18)}</span>`;
}

// ---------------------------------------------------------------- boot & routing
async function boot() {
  buildChrome();
  const [me, cat] = await Promise.all([api('/api/me').catch(() => ({ user: null })), api('/api/catalog')]);
  state.user = me.user;
  state.catalog = cat;
  state.cart = state.cart.filter((l) => product(l.product_id)?.merchant_ids.includes(l.merchant_id));
  saveCart();
  window.addEventListener('hashchange', render);
  render();
}

function render() {
  const hash = location.hash.slice(1) || '/';
  const [, page, arg] = hash.split('/');
  $$('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === (page || 'shop')));
  // the merchant's accent applies to the whole page on its storefront (design system: Merchants)
  document.body.dataset.theme = page === 'store' ? themeOf(merchant(Number(arg))) : page === 'reserve' ? 'bistro' : 'cafe';
  const view = $('#view');
  window.scrollTo(0, 0);
  updateCartBar();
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

// ---------------------------------------------------------------- shared shop bits
const sisters = (m) => state.catalog.merchants.filter((x) => x.brand === m.brand);
const productsAt = (mid) => state.catalog.products.filter((p) => p.merchant_ids.includes(mid));
const matches = (p, q) => !q || `${p.name} ${p.category || ''} ${p.description || ''}`.toLowerCase().includes(q);
const cssUrl = (u) => `url('${encodeURI(u).replace(/'/g, '%27').replace(/"/g, '%22')}')`;
const logo = (m, cls = '') => (m.logo_url
  ? `<div class="logo-badge img ${cls}"><img src="${esc(m.logo_url)}" alt="${esc(m.brand)} logo"></div>`
  : `<div class="logo-badge ${cls}">${brandIcon(m, cls ? 38 : 28)}</div>`);
// small round mark used in cart, checkout and messages
const mark = (m, size = 32) => (m?.logo_url
  ? `<img class="mark" src="${esc(m.logo_url)}" alt="" width="${size}" height="${size}">`
  : `<span class="logo-badge" style="width:${size}px;height:${size}px;border-radius:${Math.round(size / 3)}px;box-shadow:none;background:var(--accent-soft)">${brandIcon(m, Math.round(size * .55))}</span>`);
const openPill = (m) => (!m.is_open ? '<span class="pill wait">Not taking orders</span>'
  : m.open_now ? '<span class="pill ok">Open now</span>'
  : `<span class="pill wait">Closed${m.next_open ? ` · ${esc(m.next_open)}` : ''} · pre-order</span>`);
const deliveryText = (m) => (m.delivery_fee ? `Delivery ${peso(m.delivery_fee)}` : 'Free delivery');

function greeting() {
  const h = new Date(Date.now() + 8 * 3600e3).getUTCHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

// storeId set → card sits inside that store's page
function productCard(p, storeId) {
  const sellers = p.merchant_ids.map(merchant).filter(Boolean);
  const fixed = storeId || (sellers.length === 1 ? sellers[0].id : null);
  const seller = merchant(fixed || p.merchant_id) || sellers[0];
  const onlyHere = !p.brand_shared && !p.outlet_ids?.length && sisters(seller).length > 1;
  const manyBrands = new Set(sellers.map((s) => s.brand)).size > 1;
  const from = storeId ? '' : fixed ? seller.name
    : manyBrands ? `At ${sellers.length} Jainin's shops` : `${seller.brand} · ${sellers.map((s) => s.location).join(', ')}`;
  const canAdd = !fixed || seller.is_open;
  const fp = fromPrice(p);
  const tag = p.badge ? `<span class="pill badge-tag">${esc(p.badge)}</span>` : onlyHere ? `<span class="pill dark">Only at ${esc(seller.location)}</span>` : '';
  return `<article class="product" data-theme="${themeOf(seller)}" data-view="${p.id}" data-merchant="${fixed || ''}" tabindex="0" aria-label="${esc(p.name)}, ${fp.varies ? 'from ' : ''}${peso(fp.min)}">
    ${tag}
    <div class="well">${p.image_url ? `<img src="${esc(p.image_url)}" alt="" loading="lazy">` : brandIcon(seller, 44)}</div>
    <p class="name">${esc(p.name)}</p>
    ${from ? `<p class="from">${esc(from)}</p>` : p.description ? `<p class="desc">${esc(p.description)}</p>` : ''}
    ${p.schedule_text ? `<p class="from" style="color:var(--amber)">${icon('clock', 12)} ${esc(p.schedule_text)}</p>` : ''}
    <div class="buy"><span class="price">${fp.varies ? '<small class="muted" style="font-weight:500;font-size:12px">from </small>' : ''}${peso(fp.min)}</span>
      ${canAdd ? `<button class="round-add" data-add="${p.id}" data-merchant="${fixed || ''}" aria-label="Add ${esc(p.name)}">${icon('plus', 20)}</button>`
        : '<span class="na">Closed now</span>'}</div>
  </article>`;
}

function bindProducts(root) {
  $$('[data-add]', root).forEach((btn) => btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const pid = Number(btn.dataset.add);
    const mid = Number(btn.dataset.merchant);
    if (!mid || needsChoice(product(pid))) return openProduct(pid, mid || null); // choose branch or option first
    const mm = merchant(mid);
    if (!mm.is_open) return toast(`${mm.name} is not taking orders right now`, true);
    addToCart(pid, mid);
  }));
  $$('[data-view]', root).forEach((card) => {
    const open = () => openProduct(Number(card.dataset.view), Number(card.dataset.merchant) || null);
    card.addEventListener('click', open);
    card.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
  });
}

// ---------------------------------------------------------------- home
function renderHome(view) {
  const { merchants, products } = state.catalog;
  const cats = [...new Set(products.map((p) => p.category).filter(Boolean))];
  const bistro = merchants.find((m) => m.kind === 'bistro');
  view.innerHTML = `
    <section class="greet">
      <div>
        <p>${greeting()}${state.user ? `, ${esc(firstName())}` : ''}</p>
        <h1 class="t-display">What are we having today?</h1>
      </div>
      ${state.user ? `<span class="loc">${icon('pin', 18)} Delivering to ${esc(state.user.location)}</span>` : ''}
    </section>
    <label class="search" aria-label="Search">${icon('search', 20)}
      <input id="search" type="search" placeholder="Search coffee, cakes, trays, bouquets" value="${esc(state.search)}"></label>

    <section class="section">
      <div class="section-head"><h2>Shops</h2><span class="muted small">${merchants.length} places, one account</span></div>
      <div class="stores">
        ${merchants.map((m) => `
          <a class="store-card" href="#/store/${m.id}" data-theme="${themeOf(m)}">
            <div class="store-cover ${m.cover_url ? 'photo' : ''}" ${m.cover_url ? `style="background-image:${cssUrl(m.cover_url)}"` : ''}>${logo(m)}</div>
            <div class="store-body">
              <h3>${esc(m.name)}</h3>
              <p class="muted small">${esc(m.tagline || m.brand)}</p>
              <div class="meta">
                <span>${icon('pin', 15)}${esc(m.location)}</span>
                <span>${icon('bike', 15)}${deliveryText(m)}</span>
              </div>
              ${openPill(m)}
            </div>
          </a>`).join('')}
      </div>
    </section>

    ${bistro ? `<section class="promo" data-theme="bistro">
      <div><h2>Celebrating with a group?</h2><p>Reserve a table at Jainin's Bistro for 10 or more guests. Open daily, 11:00 AM to 9:00 PM.</p></div>
      <a class="btn alt" href="#/reserve">${icon('calendar', 18)} Reserve a table</a>
    </section>` : ''}

    <section class="section">
      <div class="section-head"><h2>Categories</h2></div>
      <div class="chips" id="cats">
        <button class="chip ${!state.cat ? 'on' : ''}" data-cat="" aria-pressed="${!state.cat}">All</button>
        ${cats.map((c) => `<button class="chip ${state.cat === c ? 'on' : ''}" data-cat="${esc(c)}" aria-pressed="${state.cat === c}">${esc(c)}</button>`).join('')}
      </div>
      <div class="grid" id="products" style="margin-top:var(--space-4)"></div>
    </section>`;

  const draw = () => {
    const q = state.search.toLowerCase();
    const list = products.filter((p) => matches(p, q) && (!state.cat || p.category === state.cat))
      .sort((a, b) => (b.image_url ? 1 : 0) - (a.image_url ? 1 : 0)); // items with photos first
    const box = $('#products');
    box.innerHTML = list.length ? list.map((p) => productCard(p, null)).join('')
      : `<div class="empty" style="grid-column:1/-1">${icon('search', 32)}<p>Nothing matches “${esc(state.search)}”.</p></div>`;
    bindProducts(box);
  };
  $('#search').addEventListener('input', (e) => { state.search = e.target.value; draw(); });
  $$('[data-cat]', view).forEach((c) => c.addEventListener('click', () => {
    state.cat = c.dataset.cat;
    $$('[data-cat]', view).forEach((x) => { x.classList.toggle('on', x === c); x.setAttribute('aria-pressed', x === c); });
    draw();
  }));
  draw();
}

// ---------------------------------------------------------------- one store's page
function renderStore(view, id) {
  const m = merchant(id);
  if (!m) { view.innerHTML = `<div class="empty">${icon('store', 32)}<p>Store not found.</p><a class="btn" href="#/">See all shops</a></div>`; return; }
  const items = productsAt(m.id);
  const cats = [...new Set(items.map((p) => p.category || 'Other'))];
  const sis = sisters(m);
  let q = '';

  view.innerHTML = `
    <section class="store-hero ${m.cover_url ? 'photo' : ''}" ${m.cover_url ? `style="background-image:${cssUrl(m.cover_url)}"` : ''}>
      <a class="back" href="#/" aria-label="All shops">${icon('left', 20)}</a>
      ${logo(m, 'big')}
      <div>
        <h1 class="t-display">${esc(m.name)}</h1>
        ${m.tagline ? `<p>${esc(m.tagline)}</p>` : ''}
        <div class="meta">
          <span>${icon('pin', 16)}${esc(m.address || m.location)}</span>
          ${m.hours ? `<span>${icon('clock', 16)}${esc(m.hours)}</span>` : ''}
          <span>${icon('bike', 16)}${deliveryText(m)}</span>
        </div>
        ${openPill(m)}
      </div>
    </section>

    <div class="store-actions">
      <button class="branch" id="branch" type="button" ${sis.length > 1 ? '' : 'disabled'} aria-haspopup="dialog">
        <span class="pin">${icon('pin', 18)}</span>
        <span><small>Order from</small><b>${esc(m.name)}</b></span>
        ${sis.length > 1 ? icon('down', 16) : ''}
      </button>
      <span class="spacer"></span>
      <a class="btn quiet small" href="#/messages/${m.id}">${icon('message', 18)} Message</a>
      ${m.phone ? `<a class="btn quiet small" href="tel:${esc(m.phone.replace(/[^\d+]/g, ''))}">${icon('phone', 18)} Call</a>` : ''}
    </div>

    ${m.is_open ? '' : `<div class="panel warn" style="margin-bottom:var(--space-4)"><b>Not taking online orders right now.</b> You can still browse the menu or send ${esc(m.name)} a message.</div>`}
    ${m.kind === 'bistro' ? `<div class="panel row between" style="margin-bottom:var(--space-4)">
      <div><b>Reserve a table for your group</b><p class="muted small">10 or more guests · 11:00 AM to 9:00 PM · buffet setups for 30+</p></div>
      <a class="btn alt" href="#/reserve">${icon('calendar', 18)} Reserve</a></div>` : ''}

    <div class="menu-bar">
      <label class="search" aria-label="Search this shop">${icon('search', 20)}<input id="store-search" type="search" placeholder="Search ${esc(m.name)}"></label>
      <div class="chips" id="cat-nav">${cats.map((c, i) => `<a class="chip ${i === 0 ? 'on' : ''}" href="#cat-${i}" data-jump="${i}">${esc(c)}</a>`).join('')}</div>
    </div>
    <div id="menu"></div>`;

  const draw = () => {
    const lq = q.toLowerCase();
    const html = cats.map((c, i) => {
      const list = items.filter((p) => (p.category || 'Other') === c && matches(p, lq));
      if (!list.length) return '';
      const subs = [...new Set(list.map((p) => p.subcategory || ''))];
      return `<section class="menu-section" id="cat-${i}" data-sec="${i}">
        <h2>${esc(c)} <span class="muted small">${list.length}</span></h2>
        ${subs.map((sub) => `${sub ? `<h3 class="sub-head">${esc(sub)}</h3>` : ''}
          <div class="grid">${list.filter((p) => (p.subcategory || '') === sub).map((p) => productCard(p, m.id)).join('')}</div>`).join('')}
        </section>`;
    }).join('');
    $('#menu').innerHTML = html || `<div class="empty">${icon('search', 32)}<p>${items.length ? 'No items match your search.' : 'This shop has no items online yet.'}</p></div>`;
    bindProducts($('#menu'));
  };
  draw();
  $('#store-search').addEventListener('input', (e) => { q = e.target.value; draw(); });
  if (sis.length > 1) $('#branch').addEventListener('click', () => openBranchPicker(m));

  $$('[data-jump]', view).forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    $(`#cat-${a.dataset.jump}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) if (en.isIntersecting) {
        $$('[data-jump]', view).forEach((a) => a.classList.toggle('on', a.dataset.jump === en.target.dataset.sec));
      }
    }, { rootMargin: '-190px 0px -55% 0px' });
    $$('.menu-section', view).forEach((s) => io.observe(s));
  }
}

// ---------------------------------------------------------------- sheets
function openSheet(html, { side = false, theme } = {}) {
  const scrim = document.createElement('div');
  scrim.className = 'scrim';
  if (theme) scrim.dataset.theme = theme;
  scrim.innerHTML = `<div class="sheet ${side ? 'side' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  document.body.append(scrim);
  document.body.style.overflow = 'hidden';
  const close = () => { scrim.remove(); document.body.style.overflow = ''; document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  scrim.addEventListener('click', (e) => { if (e.target === scrim) close(); });
  $$('[data-close]', scrim).forEach((b) => b.addEventListener('click', close));
  setTimeout(() => $('[data-close]', scrim)?.focus(), 0);
  return { el: $('.sheet', scrim), close };
}

function openBranchPicker(m) {
  const { el, close } = openSheet(`
    <div class="sheet-head"><h2>Choose a branch</h2><button class="close-btn" data-close aria-label="Close">${icon('x', 20)}</button></div>
    <div class="sheet-body"><div class="branch-list">
      ${sisters(m).map((s) => `<a class="branch-item ${s.id === m.id ? 'on' : ''}" href="#/store/${s.id}">
        ${mark(s, 44)}
        <span class="grow"><b>${esc(s.location)}</b><span class="meta">${s.hours ? `<span>${icon('clock', 14)}${esc(s.hours)}</span>` : ''}<span>${icon('bike', 14)}${deliveryText(s)}</span></span></span>
        ${openPill(s)}</a>`).join('')}
    </div></div>`, { theme: themeOf(m) });
  $$('a', el).forEach((a) => a.addEventListener('click', close));
}

function openProduct(pid, mid) {
  const p = product(pid);
  if (!p) return;
  const sellers = p.merchant_ids.map(merchant).filter(Boolean);
  let chosen = mid || (sellers.find((s) => s.is_open) || sellers[0]).id;
  let qty = 1;
  const seller = merchant(chosen);
  const { el, close } = openSheet(`
    <button class="close-btn" data-close aria-label="Close">${icon('x', 20)}</button>
    <div class="well">${p.image_url ? `<img src="${esc(p.image_url)}" alt="">` : brandIcon(seller, 72)}</div>
    <div class="sheet-body stack" style="padding-top:var(--space-5)">
      ${p.category ? `<span class="caption muted">${esc(p.category)}</span>` : ''}
      <h2 style="font-size:22px;line-height:28px">${esc(p.name)}</h2>
      ${p.badge ? `<span class="pill badge-tag" style="align-self:flex-start">${esc(p.badge)}</span>` : ''}
      ${p.description ? `<p class="muted">${esc(p.description)}</p>` : ''}
      ${p.schedule_text ? `<div class="panel warn small">${icon('clock', 16)} ${esc(p.schedule_text)}${p.available_now ? '' : '. Choose a time in that window at checkout.'}</div>` : ''}
      ${(p.options || []).map((g, gi) => `<div class="opt-group"><label>${esc(g.name)}${g.type === 'many' ? ' <span class="muted small">(optional)</span>' : ''}</label>
        <div class="opts">${g.choices.map((c, ci) => `<label class="opt"><input type="${g.type === 'one' ? 'radio' : 'checkbox'}" name="pv-o${gi}" value="${ci}" ${g.type === 'one' && ci === 0 ? 'checked' : ''}>
          <span>${esc(c.label)}${c.add ? ` <small>${c.add > 0 ? '+' : '−'}${peso(Math.abs(c.add))}</small>` : ''}</span></label>`).join('')}</div></div>`).join('')}
      <div><label>Order from</label>
        <div class="opts">${sellers.map((s) => `<label class="opt"><input type="radio" name="pv-branch" value="${s.id}" ${s.id === chosen ? 'checked' : ''} ${s.is_open ? '' : 'disabled'}>
          <span>${esc(sellers.length > 1 && new Set(sellers.map((x) => x.brand)).size === 1 ? s.location : s.name)}${s.is_open ? '' : ' <small>closed</small>'}</span></label>`).join('')}</div></div>
      <div class="row between"><span class="muted">Quantity</span>
        <div class="stepper"><button type="button" id="pv-dec" aria-label="One less">${icon('minus', 18)}</button><span id="pv-q" aria-live="polite">1</span><button type="button" class="plus" id="pv-inc" aria-label="One more">${icon('plus', 18)}</button></div></div>
      <a class="small" href="#/store/${chosen}" id="pv-store">Visit ${esc(seller.name)} ${icon('right', 14)}</a>
    </div>
    <div class="sheet-foot">
      <div class="total"><small>Total</small><b id="pv-total">${peso(p.price)}</b></div>
      <button class="btn lg" id="pv-add">Add to cart</button>
    </div>`, { theme: themeOf(seller) });
  const picks = () => {
    const o = {};
    (p.options || []).forEach((g, gi) => {
      const sel = $$(`input[name=pv-o${gi}]:checked`, el).map((x) => Number(x.value));
      o[gi] = g.type === 'one' ? (sel[0] ?? 0) : sel;
    });
    return o;
  };
  const upd = () => { $('#pv-q', el).textContent = qty; $('#pv-total', el).textContent = peso(priced(p, picks()).price * qty); };
  $$('input[name^=pv-o]', el).forEach((x) => x.addEventListener('change', upd));
  upd();
  $('#pv-dec', el).onclick = () => { qty = Math.max(1, qty - 1); upd(); };
  $('#pv-inc', el).onclick = () => { qty += 1; upd(); };
  $$('input[name=pv-branch]', el).forEach((r) => r.addEventListener('change', () => {
    chosen = Number(r.value);
    const s = merchant(chosen);
    $('#pv-store', el).href = `#/store/${chosen}`;
    $('#pv-store', el).innerHTML = `Visit ${esc(s.name)} ${icon('right', 14)}`;
  }));
  $('#pv-store', el).addEventListener('click', close);
  $('#pv-add', el).onclick = () => {
    const mm = merchant(chosen);
    if (!mm.is_open) return toast(`${mm.name} is not taking orders right now`, true);
    addToCart(p.id, chosen, qty, picks());
    close();
  };
}

// ---------------------------------------------------------------- cart
function addToCart(pid, mid, qty = 1, opts = {}) {
  const line = state.cart.find((l) => l.product_id === pid && l.merchant_id === mid && sameOpts(l.opts, opts));
  if (line) line.qty += qty; else state.cart.push({ product_id: pid, merchant_id: mid, qty, opts });
  saveCart();
  toast(`Added ${product(pid).name} from ${merchant(mid).location}`);
}

function cartGroups() {
  const groups = new Map();
  for (const l of state.cart) {
    const p = product(l.product_id);
    if (!p) continue;
    if (!groups.has(l.merchant_id)) groups.set(l.merchant_id, { m: merchant(l.merchant_id), lines: [], subtotal: 0 });
    const g = groups.get(l.merchant_id);
    const pr = priced(p, l.opts);
    g.lines.push({ ...l, p, unit: pr.price, label: pr.label, idx: state.cart.indexOf(l) });
    g.subtotal += pr.price * l.qty;
  }
  return [...groups.values()];
}

function openCart() {
  const { el, close } = openSheet('<div id="cart-sheet" style="display:contents"></div>', { side: true });
  const draw = () => {
    const groups = cartGroups();
    const total = groups.reduce((s, g) => s + g.subtotal, 0);
    el.innerHTML = `
      <div class="sheet-head"><h2>Your cart</h2><button class="close-btn" data-x aria-label="Close">${icon('x', 20)}</button></div>
      <div class="sheet-body">
        ${groups.length ? groups.map((g) => `
          <div class="card cart-group" data-theme="${themeOf(g.m)}">
            <h3>${mark(g.m)}${esc(g.m.name)}</h3>
            ${g.lines.map((l) => `<div class="line">
              <div><div class="name">${esc(l.p.name)}</div>${l.label ? `<div class="muted small">${esc(l.label)}</div>` : ''}<div class="muted small">${peso(l.unit)}</div></div>
              <div class="stepper"><button data-dec="${l.idx}" aria-label="One less">${icon('minus', 16)}</button><span>${l.qty}</span><button class="plus" data-inc="${l.idx}" aria-label="One more">${icon('plus', 16)}</button></div>
              <div class="price right">${peso(l.unit * l.qty)}</div></div>`).join('')}
          </div>`).join('') + `<p class="muted small">Items from different shops become separate orders, each prepared and delivered by that shop.</p>`
        : `<div class="empty">${icon('bag', 40)}<p>Your cart is empty.</p></div>`}
      </div>
      ${groups.length ? `<div class="sheet-foot">
        <div class="total"><small>Total before delivery</small><b>${peso(total)}</b></div>
        <a class="btn lg" href="#/checkout" id="go-checkout">Checkout</a></div>` : ''}`;
    $('[data-x]', el).onclick = close;
    const go = $('#go-checkout', el); if (go) go.onclick = close;
    $$('[data-inc],[data-dec]', el).forEach((b) => b.addEventListener('click', () => {
      const line = state.cart[Number(b.dataset.inc || b.dataset.dec)];
      line.qty += b.dataset.inc ? 1 : -1;
      if (line.qty <= 0) state.cart = state.cart.filter((l) => l !== line);
      saveCart(); draw();
    }));
  };
  draw();
}

// ---------------------------------------------------------------- checkout
const PAY = [
  ['gcash', 'GCash', 'send the reference number'],
  ['qrph', 'QR Ph · Maya, banks, e-wallets', 'send the reference number'],
  ['bank', 'Bank transfer', 'send the reference number'],
  ['cod', 'Cash on delivery', ''],
  ['pay_at_branch', 'Pay at the branch', ''],
];

const ONLINE_PAY = ['gcash', 'qrph', 'maya', 'bank'];
const payOptions = () => PAY.filter(([v]) => PAYS().enabled?.[v]);
const digits = (n) => String(n || '').replace(/\D/g, '');
// Where to send the money (one central account for all Jainin's shops): GCash number with a copy button, or the QR Ph code
const PAYS = () => state.catalog.payments || { enabled: {} };
function payDetails(method, total, note = '') {
  const pay = PAYS();
  const amount = total ? ` <b>${peso(total)}</b>` : '';
  if (method === 'gcash' && pay.gcash_number) {
    return `<div class="pay-card"><div class="pay-line"><span class="small muted">Send${amount} to GCash</span>
        <b class="pay-num">${esc(pay.gcash_number)}</b>${pay.gcash_name ? `<span class="small">${esc(pay.gcash_name)}</span>` : ''}${note}</div>
      <button type="button" class="btn small" data-copy="${esc(digits(pay.gcash_number))}">${icon('copy', 16)} Copy number</button></div>`;
  }
  if ((method === 'qrph' || method === 'maya') && pay.qr_url) {
    return `<div class="pay-card qr"><a href="${esc(pay.qr_url)}" target="_blank" rel="noopener" class="qr-img" aria-label="Open QR code full size">
        <img src="${esc(pay.qr_url)}" alt="QR Ph code${pay.qr_name ? ` for ${esc(pay.qr_name)}` : ''}" loading="lazy">
        <span class="qr-cap">${pay.qr_name ? `${esc(pay.qr_name)} · ` : ''}QR Ph</span></a>
      <div class="pay-line"><span class="small">Scan to pay${amount} with GCash, Maya or any bank app. No fees.</span>${note}
        <a class="btn small ghost" href="${esc(pay.qr_url)}" download="Jainins-QR-Ph.png">${icon('download', 16)} Save QR</a></div></div>`;
  }
  if (method === 'bank' && pay.bank_info) {
    return `<div class="pay-card"><div class="pay-line"><span class="small muted">Send${amount} by bank transfer to</span><b>${esc(pay.bank_info)}</b>${note}</div></div>`;
  }
  return '';
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); }
  catch { const ta = Object.assign(document.createElement('textarea'), { value: t }); document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-copy]'); if (!b) return;
  e.preventDefault(); await copyText(b.dataset.copy); toast(`Copied ${b.dataset.copy}`);
});

function renderCheckout(view) {
  const groups = cartGroups();
  if (!groups.length) { view.innerHTML = `<div class="empty">${icon('bag', 40)}<p>Your cart is empty.</p><a class="btn" href="#/">Start shopping</a></div>`; return; }
  const u = state.user;
  const closed = groups.filter((g) => !g.m.open_now);
  const timed = groups.flatMap((g) => g.lines.filter((l) => l.p.schedule && !l.p.available_now));
  const needTime = closed.length > 0 || timed.length > 0;
  const zoned = groups.filter((g) => g.m.delivery_zones?.length);
  const areas = [...new Set(zoned.flatMap((g) => g.m.delivery_zones.map((z) => z.area)))];
  const feeFor = (g, area) => (g.m.delivery_zones?.length ? (g.m.delivery_zones.find((z) => z.area === area)?.fee ?? null) : g.m.delivery_fee);
  const minTime = new Date(Date.now() + 8 * 3600e3 + 30 * 60e3).toISOString().slice(0, 16);
  view.innerHTML = `
    <div class="page-title"><h1 class="t-display">Checkout</h1><p>${groups.length > 1 ? `${groups.length} shops, ${groups.length} separate orders` : `From ${esc(groups[0].m.name)}`}</p></div>
    <div class="grid wide" style="align-items:start">
      <form class="card stack" id="co">
        <div><label>How do you want it?</label>
          <div class="opts">
            <label class="opt"><input type="radio" name="fulfillment" value="delivery" checked><span>${icon('bike', 16)} Delivery</span></label>
            <label class="opt"><input type="radio" name="fulfillment" value="pickup"><span>${icon('store', 16)} Pick up at the branch</span></label>
          </div></div>
        <div id="addr-f"><label for="addr">Delivery address</label><textarea id="addr" name="address" rows="2" required placeholder="Barangay, street, landmark">${esc(u.address || '')}</textarea></div>
        ${areas.length ? `<div id="area-f"><label for="area">Delivery area</label><select id="area" name="delivery_area"><option value="">Choose your area</option>${areas.map((a) => `<option>${esc(a)}</option>`).join('')}</select></div>` : ''}
        ${needTime ? `<div class="panel warn small">${icon('clock', 16)} ${closed.length ? `${closed.map((g) => esc(g.m.name)).join(', ')} ${closed.length > 1 ? 'are' : 'is'} closed right now${closed[0].m.next_open ? ` (${esc(closed[0].m.next_open.toLowerCase())})` : ''}.` : ''}
          ${timed.length ? `${timed.map((l) => `${esc(l.p.name)}: ${esc(l.p.schedule_text.toLowerCase())}`).join('; ')}.` : ''} Pick a time below to pre-order.</div>` : ''}
        <div><label for="when">${needTime ? 'When do you want it?' : 'Preferred date and time <span class="muted small">(optional, to pre-order)</span>'}</label>
          <input id="when" type="datetime-local" name="schedule_at" min="${minTime}" ${needTime ? 'required' : ''}></div>
        <div><label>Payment</label>
          <div class="opts">${payOptions().map(([v, t], i) => `<label class="opt"><input type="radio" name="payment_method" value="${v}" ${i === 0 ? 'checked' : ''}><span>${t}</span></label>`).join('') || '<p class="muted small">Online ordering is paused: no payment option is available right now.</p>'}</div></div>
        <div id="pay-box"></div>
        <div id="ref-f"><label for="ref">Payment reference number <span class="muted small">(you can add it later in Orders)</span></label><input id="ref" name="payment_ref" maxlength="80" inputmode="numeric"></div>
        <div><label for="notes">Notes for the shop <span class="muted small">(optional)</span></label><textarea id="notes" name="notes" rows="2" maxlength="500"></textarea></div>
        <button class="btn lg block" type="submit">Place order · <span id="co-btn-total"></span></button>
        <p class="muted small">GCash, QR Ph and bank payments are checked by each shop before your order is prepared.</p>
      </form>
      <div class="stack">
        ${groups.map((g) => `<div class="card stack" data-theme="${themeOf(g.m)}">
          <h3 class="row" style="gap:var(--space-2)">${mark(g.m)}${esc(g.m.name)}</h3>
          <div>${g.lines.map((l) => `<div class="row between small"><span>${l.qty} × ${esc(l.p.name)}${l.label ? ` <span class="muted">(${esc(l.label)})</span>` : ''}</span><span>${peso(l.unit * l.qty)}</span></div>`).join('')}</div>
          <div class="row between small muted fee"><span>Delivery fee</span><span data-fee="${g.m.id}">${g.m.delivery_zones?.length ? 'choose area' : peso(g.m.delivery_fee)}</span></div>
        </div>`).join('')}
        <div class="card row between"><b>Total</b><b class="price" style="font-size:20px" id="co-total"></b></div>
      </div>
    </div>`;

  const form = $('#co');
  const val = (n) => $(`input[name=${n}]:checked`, form).value;
  const sync = () => {
    const pickup = val('fulfillment') === 'pickup';
    $('#addr-f').classList.toggle('hidden', pickup);
    $('#addr').required = !pickup;
    $$('.fee').forEach((e) => e.classList.toggle('hidden', pickup));
    const cod = $('input[value=cod]', form);
    if (cod) {
      cod.disabled = pickup;
      if (pickup && cod.checked) { const alt = $('input[name=payment_method]:not([value=cod])', form); if (alt) alt.checked = true; }
    }
    const method = $('input[name=payment_method]:checked', form)?.value || '';
    const online = ONLINE_PAY.includes(method);
    const area = $('#area')?.value || '';
    const af = $('#area-f'); if (af) { af.classList.toggle('hidden', pickup); $('#area').required = !pickup; }
    for (const g of groups) { const el = $(`[data-fee="${g.m.id}"]`); if (el && g.m.delivery_zones?.length) el.textContent = area ? (feeFor(g, area) === null ? 'not delivered here' : peso(feeFor(g, area))) : 'choose area'; }
    $('#ref-f').classList.toggle('hidden', !online);
    const payTotal = groups.reduce((t, g) => t + g.subtotal + (pickup ? 0 : feeFor(g, area) || 0), 0);
    const payHtml = ONLINE_PAY.includes(method) ? payDetails(method, payTotal, groups.length > 1 ? `<span class="small muted">One payment covers all ${groups.length} orders.</span>` : '') : '';
    const pb = $('#pay-box'); if (pb.dataset.html !== payHtml) { pb.innerHTML = payHtml; pb.dataset.html = payHtml; }
    const total = groups.reduce((s, g) => s + g.subtotal + (pickup ? 0 : feeFor(g, area) || 0), 0);
    $('#co-total').textContent = peso(total);
    $('#co-btn-total').textContent = peso(total);
  };
  $$('input[type=radio]', form).forEach((r) => r.addEventListener('change', sync));
  $('#area')?.addEventListener('change', sync);
  sync();

  onSubmit(form, async (data) => {
    if (data.fulfillment === 'delivery' && data.delivery_area) {
      const no = groups.filter((g) => feeFor(g, data.delivery_area) === null);
      if (no.length) throw new Error(`${no.map((g) => g.m.name).join(', ')} doesn't deliver to ${data.delivery_area}. Choose pick-up or another area.`);
    }
    const res = await api('/api/checkout', { body: { ...data, items: state.cart } });
    state.cart = []; saveCart();
    toast(`Order placed: ${res.orders.map((o) => o.code).join(', ')}`);
    location.hash = '#/orders';
  });
}

// ---------------------------------------------------------------- orders
const STEPS = ['pending', 'confirmed', 'preparing', 'dispatched', 'delivered'];
const STEP_LABEL = ['Placed', 'Confirmed', 'Preparing', 'On the way', 'Delivered'];
function tracker(o) {
  if (o.status === 'cancelled') return '';
  const idx = o.status === 'completed' ? 4 : STEPS.indexOf(o.status);
  const labels = o.fulfillment === 'pickup' ? [...STEP_LABEL.slice(0, 3), 'Ready', 'Picked up'] : STEP_LABEL;
  return `<div><div class="track">${STEPS.map((_, i) => `<div class="${i <= idx ? 'done' : ''}"></div>`).join('')}</div>
    <div class="track-labels" style="margin-top:6px">${labels.map((t, i) => `<span class="${i === idx ? 'cur' : ''}">${t}</span>`).join('')}</div></div>`;
}

async function renderOrders(view) {
  view.innerHTML = '<p class="muted">Loading…</p>';
  const [{ orders }, { reservations }] = await Promise.all([api('/api/my/orders'), api('/api/my/reservations')]);
  view.innerHTML = `
    <div class="page-title"><h1 class="t-display">Your orders</h1></div>
    ${orders.length ? '' : `<div class="empty">${icon('receipt', 40)}<p>No orders yet.</p><a class="btn" href="#/">Start shopping</a></div>`}
    <div class="stack">${orders.map((o) => {
      const m = merchant(o.merchant_id);
      const needsRef = ['unpaid', 'rejected'].includes(o.payment_status) && ['gcash', 'bank'].includes(o.payment_method) && o.status !== 'cancelled';
      const payKey = o.payment_channel === 'QR Ph' ? 'qrph' : o.payment_channel === 'Maya' ? 'maya' : o.payment_method;
      const unpaidGroup = needsRef && o.checkout_id ? orders.filter((x) => x.checkout_id === o.checkout_id && x.status !== 'cancelled'
        && ['unpaid', 'rejected'].includes(x.payment_status) && ['gcash', 'bank'].includes(x.payment_method)) : [o];
      const leader = unpaidGroup[unpaidGroup.length - 1] || o; // oldest order of the checkout shows the payment box
      const groupTotal = unpaidGroup.reduce((t, x) => t + x.total, 0);
      return `<article class="card order-card" data-theme="${themeOf(m)}">
        <div class="order-head">
          <div class="row" style="gap:var(--space-3);flex-wrap:nowrap">
            ${m ? logo(m) : ''}
            <div><b>${esc(o.merchant_name)}</b><div class="muted small">${esc(o.code)} · ${when(o.created_at)} · ${esc(label(o.fulfillment))}${o.delivery_area ? ` to ${esc(o.delivery_area)}` : ''}${o.schedule_at ? ` · for ${esc(o.schedule_at.replace('T', ' '))}` : ''}</div></div>
          </div>
          <div class="row" style="gap:var(--space-2)">${statusPill(o)} ${pill(o.payment_status)}</div>
        </div>
        ${tracker(o)}
        ${o.status === 'cancelled' && o.cancelled_by && o.cancelled_by !== 'customer' && o.cancel_reason ? `<div class="panel bad small"><b>The shop cancelled this order:</b> ${esc(o.cancel_reason)}</div>` : ''}
        ${o.payment_status === 'refund_due' ? `<p class="small muted">Your refund of ${peso(o.total)} is being processed. The shop will message you once it's sent.</p>` : ''}
        <div class="small">${o.items.map((i) => `${i.qty} × ${esc(i.name)}`).join(' · ')}</div>
        ${needsRef && leader.id !== o.id ? `<p class="small muted">${icon('wallet', 14)} Pay together with order ${esc(leader.code)} below: one payment covers both.</p>` : ''}
        ${needsRef && leader.id === o.id ? `<form class="pay-box" data-pay="${esc(o.code)}">
            <b class="small">${o.payment_status === 'rejected' ? 'Your payment was not confirmed. Send a new reference number.' : `Pay ${peso(groupTotal)} with ${esc(o.payment_channel || label(o.payment_method))}, then send the reference number.`}</b>
            ${unpaidGroup.length > 1 ? `<span class="small muted">Covers ${unpaidGroup.length} orders: ${unpaidGroup.map((x) => esc(x.code)).join(', ')}</span>` : ''}
            ${payDetails(payKey, groupTotal)}
            <div class="send"><input name="payment_ref" placeholder="Reference number" required inputmode="numeric">
              <input type="hidden" name="payment_method" value="${esc(payKey)}">
              <button class="btn small" type="submit">Send</button></div></form>` : ''}
        <div class="row between">
          <div class="row" style="gap:var(--space-2)">
            <a class="btn quiet small" href="#/messages/${o.merchant_id}">${icon('message', 16)} Message shop</a>
            ${o.status === 'pending' ? `<button class="btn quiet small" data-cancel="${esc(o.code)}">Cancel order</button>` : ''}
          </div>
          <b class="price">${peso(o.total)}</b>
        </div>
      </article>`;
    }).join('')}</div>
    ${reservations.length ? `<section class="section" data-theme="bistro"><div class="section-head"><h2>Bistro reservations</h2></div>
      <div class="stack">${reservations.map((r) => `
        <div class="card row between"><div class="row" style="gap:var(--space-3)"><span class="logo-badge" style="width:44px;height:44px;border-radius:14px">${icon('calendar', 22)}</span>
          <div><b>${esc(r.event_name || (r.kind === 'buffet' ? 'Buffet' : 'Table'))}</b><div class="muted small">${r.kind === 'buffet' ? 'Buffet' : 'Table'} for ${r.pax} · ${esc(r.event_date)} at ${esc(time12(r.event_time))} · ${esc(r.code)}</div></div></div>
          <div class="row" style="gap:var(--space-2)">${pill(r.status)}${r.total ? ` <b class="price">${peso(r.total)}</b>` : ''}
            ${['pending', 'confirmed'].includes(r.status) && `${r.event_date}T${r.event_time}` > new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 16) ? `<button class="btn quiet small" data-rcancel="${r.id}">Cancel</button>` : ''}</div></div>`).join('')}</div></section>` : ''}`;

  $$('[data-pay]', view).forEach((f) => onSubmit(f, async (d) => {
    await api(`/api/my/orders/${encodeURIComponent(f.dataset.pay)}/payment`, { body: d });
    toast('Reference sent. The shop will verify it shortly.');
    renderOrders(view);
  }));
  $$('[data-cancel]', view).forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('Cancel this order?')) return;
    try {
      const r = await api(`/api/my/orders/${encodeURIComponent(b.dataset.cancel)}/cancel`, { method: 'POST' });
      toast(r.refund_due ? 'Order cancelled. The shop will refund your payment.' : 'Order cancelled'); renderOrders(view);
    } catch (e) { toast(e.message, true); }
  }));
  $$('[data-rcancel]', view).forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('Cancel this reservation? The Bistro will be told.')) return;
    try { await api(`/api/my/reservations/${b.dataset.rcancel}/cancel`, { method: 'POST' }); toast('Reservation cancelled'); renderOrders(view); }
    catch (e) { toast(e.message, true); }
  }));
}

// ---------------------------------------------------------------- messages
async function renderMessages(view, key) {
  const { merchants } = state.catalog;
  const active = key || 'assistant';
  const m = active === 'assistant' ? null : merchant(Number(active));
  if (m) document.body.dataset.theme = themeOf(m);
  view.innerHTML = `
    <div class="page-title"><h1 class="t-display">Messages</h1></div>
    <div class="chips" style="margin-bottom:var(--space-4)">
      <a class="chip ${active === 'assistant' ? 'on' : ''}" href="#/messages/assistant">Shop assistant</a>
      ${merchants.map((x) => `<a class="chip ${String(x.id) === active ? 'on' : ''}" href="#/messages/${x.id}">${esc(x.name)}</a>`).join('')}
    </div>
    <div class="card stack">
      <div class="row" style="gap:var(--space-3)">
        ${m ? mark(m, 44) : `<span class="logo-badge" style="width:44px;height:44px;border-radius:14px">${icon('users', 24)}</span>`}
        <div><b>${m ? esc(m.name) : 'Shop assistant'}</b><div class="muted small">${m ? 'Messages go straight to this shop.' : 'Not sure which shop? We’ll pass your message to the right branch.'}</div></div>
      </div>
      <div class="chat" id="chat" aria-live="polite"><p class="muted">Loading…</p></div>
      <form class="send" id="send"><input name="body" placeholder="Write a message" required maxlength="2000" aria-label="Message">
        <button class="round-add" type="submit" aria-label="Send">${icon('send', 20)}</button></form>
    </div>`;
  const draw = (msgs) => {
    const chat = $('#chat');
    if (!chat) return;
    chat.innerHTML = msgs.length ? msgs.map((x) => `<div class="bubble ${x.sender === 'customer' ? 'me' : ''}">${esc(x.body)}<small>${when(x.created_at)}</small></div>`).join('')
      : '<p class="muted small" style="margin:auto">No messages yet. Say hello.</p>';
    chat.scrollTop = chat.scrollHeight;
  };
  draw((await api(`/api/my/messages/${active}`)).messages);
  onSubmit($('#send'), async (d, f) => {
    draw((await api(`/api/my/messages/${active}`, { body: d })).messages);
    f.reset();
  });
  const timer = setInterval(async () => {
    if (!location.hash.startsWith('#/messages')) return clearInterval(timer);
    try { draw((await api(`/api/my/messages/${active}`)).messages); } catch { clearInterval(timer); }
  }, 15000);
}

// ---------------------------------------------------------------- Bistro reservation
const RES_KINDS = {
  table: { label: 'Table for a group', min: 10, step: 1, perPax: 0, daysAhead: 0 },
  buffet: { label: 'Buffet setup', min: 30, step: 5, perPax: 450, daysAhead: 3 },
};
const time12 = (hm) => { if (!/^\d{2}:\d{2}$/.test(hm || '')) return hm || ''; const [h, m] = hm.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };

function renderReserve(view) {
  const bistro = state.catalog.merchants.find((m) => m.kind === 'bistro');
  const week = bistro?.hours_week || null;
  const hoursFor = (dateStr) => {
    if (!week) return ['11:00', '21:00'];
    const day = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
    return week[day] || null;
  };
  const dayStr = (plus) => new Date(Date.now() + 8 * 3600e3 + plus * 86400e3).toISOString().slice(0, 10);
  let kind = 'table';
  view.innerHTML = `
    <section class="store-hero" style="min-height:200px">
      <a class="back" href="#/" aria-label="Home">${icon('left', 20)}</a>
      <div><h1 class="t-display">Reserve at Jainin's Bistro</h1><p>Tables for groups, and buffet setups for events</p></div>
    </section>
    <div class="grid wide" style="margin-top:var(--space-5);align-items:start">
      <div class="panel stack" id="rs-info"></div>
      <form class="card stack" id="rs">
        <div><label>Type of reservation</label>
          <div class="chips" role="radiogroup">${Object.entries(RES_KINDS).map(([k, v]) => `<button type="button" class="chip ${k === kind ? 'on' : ''}" data-kind="${k}" role="radio" aria-checked="${k === kind}">${v.label}</button>`).join('')}</div></div>
        <div><label for="ev">Event name</label><input id="ev" name="event_name" maxlength="120" required placeholder="e.g. Ana's 30th birthday dinner"></div>
        <div class="two">
          <div><label for="d">Date</label><input id="d" type="date" name="event_date" required>
            <p class="muted small" style="margin-top:4px" id="d-help"></p></div>
          <div><label for="t">Time</label><input id="t" type="time" name="event_time" min="11:00" max="20:59" step="900" required>
            <p class="muted small" style="margin-top:4px" id="t-help">Between 11:00 AM and 9:00 PM</p></div>
        </div>
        <div><label>Guests</label>
          <div class="row between">
            <div class="stepper"><button type="button" id="px-dec" aria-label="Fewer guests">${icon('minus', 18)}</button><span id="px-v">10</span><button type="button" class="plus" id="px-inc" aria-label="More guests">${icon('plus', 18)}</button></div>
            <input type="number" name="pax" id="pax" min="10" value="10" required style="width:110px" aria-label="Number of guests">
          </div></div>
        <div><label for="n">Requests</label><textarea id="n" name="notes" rows="3" placeholder="Seating, cake, decorations, menu preferences"></textarea></div>
        <div class="row between" id="est-row"><span class="muted">Estimated total</span><b class="price" style="font-size:20px" id="est"></b></div>
        <button class="btn lg block" type="submit">${state.user ? 'Request reservation' : 'Sign in to reserve'}</button>
      </form>
    </div>`;
  const pax = $('#pax'), date = $('#d'), time = $('#t');
  const cfg = () => RES_KINDS[kind];
  const sync = () => {
    const c = cfg();
    const n = Math.max(0, Number(pax.value) || 0);
    $('#px-v').textContent = n;
    $('#est-row').hidden = !c.perPax;
    $('#est').textContent = peso(n * c.perPax);
    const h = date.value ? hoursFor(date.value) : (week ? null : ['11:00', '21:00']);
    if (date.value && !h) { $('#t-help').textContent = 'The Bistro is closed on that day'; }
    else if (h) { time.min = h[0]; const [hh, mm] = h[1].split(':').map(Number); const last = hh * 60 + mm - 1; time.max = `${String(Math.floor(last / 60)).padStart(2, '0')}:${String(last % 60).padStart(2, '0')}`; $('#t-help').textContent = `Between ${time12(h[0])} and ${time12(h[1])}`; }
  };
  const setKind = (k) => {
    kind = k;
    const c = cfg();
    $$('[data-kind]', view).forEach((b) => { const on = b.dataset.kind === k; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    pax.min = c.min;
    if ((Number(pax.value) || 0) < c.min) pax.value = c.min;
    date.min = dayStr(c.daysAhead);
    if (date.value && date.value < date.min) date.value = '';
    $('#d-help').textContent = c.daysAhead ? `Book at least ${c.daysAhead} days ahead (earliest ${date.min})` : '';
    $('#rs-info').innerHTML = `<b>Before you book</b>
      ${k === 'table' ? `
        <div class="row" style="gap:var(--space-2)">${icon('users', 18)} For groups of 10 or more</div>
        <div class="row" style="gap:var(--space-2)">${icon('clock', 18)} Open daily, 11:00 AM to 9:00 PM</div>
        <div class="row" style="gap:var(--space-2)">${icon('wallet', 18)} <span>No reservation fee. Order from the menu on the day.</span></div>
        <p class="muted small">The Bistro will message you to confirm your table.</p>` : `
        <div class="row" style="gap:var(--space-2)">${icon('wallet', 18)} Buffet setup ₱450 per person</div>
        <div class="row" style="gap:var(--space-2)">${icon('users', 18)} Minimum of 30 guests</div>
        <div class="row" style="gap:var(--space-2)">${icon('calendar', 18)} Book at least 3 days ahead</div>
        <p class="muted small">The down payment can be made at any Jainin's branch.</p>`}`;
    sync();
  };
  $$('[data-kind]', view).forEach((b) => { b.onclick = () => setKind(b.dataset.kind); });
  pax.addEventListener('input', sync);
  date.addEventListener('input', sync);
  $('#px-dec').onclick = () => { pax.value = Math.max(cfg().min, (Number(pax.value) || cfg().min) - cfg().step); sync(); };
  $('#px-inc').onclick = () => { pax.value = (Number(pax.value) || cfg().min) + cfg().step; sync(); };
  setKind('table');
  onSubmit($('#rs'), async (d) => {
    if (!state.user) { sessionStorage.setItem('jn_after_login', '#/reserve'); location.hash = '#/account'; return; }
    const r = await api('/api/reservations', { body: { ...d, kind, merchant_id: bistro?.id } });
    toast(`Reservation ${r.code} sent. The Bistro will confirm with you.`);
    location.hash = '#/orders';
  });
}

// ---------------------------------------------------------------- account
const TOWNS = ['Siquijor', 'San Juan', 'Larena', 'Lazi', 'Maria', 'Enrique Villanueva', 'Other'];

function renderAccount(view) {
  if (state.user) {
    const u = state.user;
    view.innerHTML = `
      <div class="page-title"><h1 class="t-display">Hi, ${esc(firstName())}</h1><p>Signed in with your Jainin's account · ${esc(u.mobile || u.email || '')}</p></div>
      <div class="grid wide" style="align-items:start">
        <form class="card stack" id="prof">
          <h2>Profile</h2>
          <div><label for="pn">Name</label><input id="pn" name="name" value="${esc(u.name)}" required></div>
          <div><label for="pl">Town</label><select id="pl" name="location" required>${TOWNS.map((t) => `<option ${t === u.location ? 'selected' : ''}>${t}</option>`).join('')}${TOWNS.includes(u.location) ? '' : `<option selected>${esc(u.location)}</option>`}</select></div>
          <div><label for="pa">Default delivery address</label><textarea id="pa" name="address" rows="2" placeholder="Barangay, street, landmark">${esc(u.address || '')}</textarea></div>
          <button class="btn block" type="submit">Save</button>
        </form>
        <div class="stack">
          <a class="card row between" href="#/orders" style="color:inherit"><span class="row" style="gap:var(--space-3)">${icon('receipt', 22)} Your orders</span>${icon('right', 18)}</a>
          <a class="card row between" href="#/messages" style="color:inherit"><span class="row" style="gap:var(--space-3)">${icon('message', 22)} Messages</span>${icon('right', 18)}</a>
          <a class="card row between" href="#/reserve" style="color:inherit"><span class="row" style="gap:var(--space-3)">${icon('calendar', 22)} Book the Bistro</span>${icon('right', 18)}</a>
          <button class="btn quiet block" type="button" id="logout">${icon('logout', 18)} Sign out</button>
        </div>
      </div>`;
    onSubmit($('#prof'), async (d) => { await api('/api/me', { method: 'PUT', body: d }); state.user = (await api('/api/me')).user; toast('Saved'); });
    $('#logout').onclick = async () => { await api('/api/auth/logout', { method: 'POST' }); state.user = null; location.hash = '#/'; };
    return;
  }
  view.innerHTML = `
    <div class="page-title"><h1 class="t-display">Your Jainin's account</h1><p>One account for every shop: the cafes, cakes and pastries, the Bistro and Belle & Blooms.</p></div>
    <div class="grid wide" style="align-items:start">
      <form class="card stack" id="login">
        <h2>Sign in</h2>
        <div><label for="li">Mobile number or email</label><input id="li" name="login" required autocomplete="username" placeholder="09xx xxx xxxx"></div>
        <div><label for="lp">Password</label><input id="lp" type="password" name="password" required autocomplete="current-password"></div>
        <button class="btn lg block" type="submit">Sign in</button>
      </form>
      <form class="card stack" id="reg">
        <h2>Create an account</h2>
        <div><label for="rn">Full name</label><input id="rn" name="name" required autocomplete="name"></div>
        <div class="two">
          <div><label for="rm">Mobile</label><input id="rm" name="mobile" placeholder="09xx xxx xxxx" autocomplete="tel" inputmode="tel"></div>
          <div><label for="re">Email</label><input id="re" type="email" name="email" autocomplete="email"></div>
        </div>
        <div><label for="rl">Town</label><select id="rl" name="location" required><option value="">Choose your town</option>${TOWNS.map((t) => `<option>${t}</option>`).join('')}</select></div>
        <div><label for="rp">Password <span class="muted small">(8 or more characters)</span></label><input id="rp" type="password" name="password" minlength="8" required autocomplete="new-password"></div>
        <button class="btn lg block" type="submit">Create account</button>
      </form>
    </div>`;
  const after = async () => {
    state.user = (await api('/api/me')).user;
    const next = sessionStorage.getItem('jn_after_login'); sessionStorage.removeItem('jn_after_login');
    location.hash = next || '#/';
    if (!next) toast(`Welcome, ${firstName()}`);
  };
  onSubmit($('#login'), async (d) => { await api('/api/auth/login', { body: d }); await after(); });
  onSubmit($('#reg'), async (d) => {
    if (!d.email && !d.mobile) throw new Error('Enter a mobile number or an email');
    await api('/api/auth/register', { body: d }); await after();
  });
}

boot().catch((e) => { $('#view').innerHTML = `<div class="empty">${icon('info', 32)}<p>Couldn't load the store: ${esc(e.message)}</p></div>`; });
