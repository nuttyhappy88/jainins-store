-- Jainin's Online Store — Cloudflare D1 schema
PRAGMA foreign_keys = ON;

DROP TABLE IF EXISTS reservations;
DROP TABLE IF EXISTS messages;
DROP TABLE IF EXISTS order_events;
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS checkouts;
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS staff_shops;
DROP TABLE IF EXISTS staff;
DROP TABLE IF EXISTS customers;
DROP TABLE IF EXISTS product_hidden;
DROP TABLE IF EXISTS product_outlets;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS settings;
DROP TABLE IF EXISTS merchants;

-- One row per store/branch (merchant)
CREATE TABLE merchants (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  slug          TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  brand         TEXT NOT NULL,            -- e.g. "Jainin's Cafe" (shared menu per brand)
  location      TEXT NOT NULL,
  kind          TEXT NOT NULL DEFAULT 'shop', -- shop | bistro | flowers
  phone         TEXT,
  payment_info  TEXT,                     -- GCash / bank details shown at checkout
  is_open       INTEGER NOT NULL DEFAULT 1,
  delivery_fee  REAL NOT NULL DEFAULT 0,
  tagline       TEXT,
  hours         TEXT,                     -- free text, e.g. "Daily 7:00 AM – 9:00 PM"
  cover_url     TEXT,
  logo_url      TEXT,
  address       TEXT,
  hours_json    TEXT,                     -- {"0":["07:00","21:00"] | null, ... "6": ...}; empty = not enforced
  gcash_number  TEXT,
  gcash_name    TEXT,
  qr_url        TEXT,
  delivery_zones TEXT                     -- [{area, fee}]; empty = flat delivery_fee
);

-- brand_shared = 1 → item shows at every branch of the same brand
-- brand_shared = 0 → unique to merchant_id
CREATE TABLE products (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  merchant_id   INTEGER NOT NULL REFERENCES merchants(id),
  brand_shared  INTEGER NOT NULL DEFAULT 0,
  name          TEXT NOT NULL,
  description   TEXT,
  category      TEXT,
  price         REAL NOT NULL,
  image_url     TEXT,
  available     INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  subcategory   TEXT,                      -- e.g. "Rice Bowls" under "Going Solo"
  options       TEXT,                      -- JSON [{name, type: one|many, choices: [{label, add}]}]
  badge         TEXT,                      -- e.g. "Best seller"
  sort_order    INTEGER NOT NULL DEFAULT 0, -- menu order (categories appear in this order)
  schedule      TEXT                       -- {days:[0..6], from:"HH:MM", to:"HH:MM"} when an item can be ordered
);
CREATE INDEX idx_products_merchant ON products(merchant_id);

-- Extra shops (any brand) that also sell a product, e.g. specialty cakes at every shop but the flower shop
CREATE TABLE product_outlets (
  product_id  INTEGER NOT NULL REFERENCES products(id),
  merchant_id INTEGER NOT NULL REFERENCES merchants(id),
  PRIMARY KEY (product_id, merchant_id)
);

-- A shop that normally sells an item but has switched it off (sold out, not offered there)
CREATE TABLE product_hidden (
  product_id  INTEGER NOT NULL REFERENCES products(id),
  merchant_id INTEGER NOT NULL REFERENCES merchants(id),
  PRIMARY KEY (product_id, merchant_id)
);

-- One account works across all merchants
CREATE TABLE customers (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  email         TEXT UNIQUE,
  mobile        TEXT UNIQUE,
  location      TEXT NOT NULL,
  address       TEXT,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Staff: role admin (all stores) | merchant (own branch only) | assistant (shop assistant inbox)
CREATE TABLE staff (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('admin','merchant','assistant')),
  merchant_id   INTEGER REFERENCES merchants(id),
  password_hash TEXT NOT NULL,
  must_change   INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  is_owner      INTEGER NOT NULL DEFAULT 0      -- super admin: manages admin accounts
);

-- extra shops for a shop staff account (main shop is staff.merchant_id)
CREATE TABLE staff_shops (
  staff_id    INTEGER NOT NULL REFERENCES staff(id),
  merchant_id INTEGER NOT NULL REFERENCES merchants(id),
  PRIMARY KEY (staff_id, merchant_id)
);

CREATE TABLE sessions (
  token         TEXT PRIMARY KEY,
  kind          TEXT NOT NULL CHECK (kind IN ('customer','staff')),
  user_id       INTEGER NOT NULL,
  expires_at    TEXT NOT NULL
);

-- One checkout can span several merchants; it is split into one order per merchant
CREATE TABLE checkouts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id   INTEGER REFERENCES customers(id),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE orders (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  code            TEXT NOT NULL UNIQUE,
  checkout_id     INTEGER REFERENCES checkouts(id),
  customer_id     INTEGER REFERENCES customers(id),
  merchant_id     INTEGER NOT NULL REFERENCES merchants(id),
  placed_by_staff INTEGER REFERENCES staff(id),   -- set when admin places/routes an order
  customer_name   TEXT NOT NULL,
  customer_contact TEXT NOT NULL,
  fulfillment     TEXT NOT NULL CHECK (fulfillment IN ('delivery','pickup')),
  address         TEXT,
  schedule_at     TEXT,
  notes           TEXT,
  payment_method  TEXT NOT NULL CHECK (payment_method IN ('gcash','bank','cod','pay_at_branch')),
  payment_ref     TEXT,
  payment_status  TEXT NOT NULL DEFAULT 'unpaid'
                  CHECK (payment_status IN ('unpaid','pending_verification','verified','rejected','refund_due','refunded')),
  status          TEXT NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending','confirmed','preparing','dispatched','delivered','completed','cancelled')),
  subtotal        REAL NOT NULL,
  delivery_fee    REAL NOT NULL DEFAULT 0,
  total           REAL NOT NULL,
  dispatched_at   TEXT,
  delivery_area   TEXT,
  payment_channel TEXT,                      -- e.g. GCash, Maya (payment_method stays within the CHECK list)
  cancel_reason   TEXT,
  cancelled_by    TEXT,                      -- customer | shop | admin
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_orders_merchant ON orders(merchant_id, status);
CREATE INDEX idx_orders_customer ON orders(customer_id);

CREATE TABLE order_events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id   INTEGER NOT NULL REFERENCES orders(id),
  actor      TEXT NOT NULL,
  text       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_order_events ON order_events(order_id);

CREATE TABLE order_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id    INTEGER NOT NULL REFERENCES orders(id),
  product_id  INTEGER REFERENCES products(id),
  name        TEXT NOT NULL,
  price       REAL NOT NULL,
  qty         INTEGER NOT NULL CHECK (qty > 0),
  checked     INTEGER NOT NULL DEFAULT 0      -- ticked on the dispatch checklist
);

-- Threads: customer ↔ merchant (merchant_id set) or customer ↔ shop assistant (merchant_id NULL)
CREATE TABLE messages (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id  INTEGER NOT NULL REFERENCES customers(id),
  merchant_id  INTEGER REFERENCES merchants(id),
  sender       TEXT NOT NULL CHECK (sender IN ('customer','staff')),
  staff_id     INTEGER REFERENCES staff(id),
  body         TEXT NOT NULL,
  read_by_staff INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_messages_thread ON messages(customer_id, merchant_id);

-- Jainin's Bistro venue / buffet reservations
CREATE TABLE reservations (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  code          TEXT NOT NULL UNIQUE,
  customer_id   INTEGER NOT NULL REFERENCES customers(id),
  merchant_id   INTEGER NOT NULL REFERENCES merchants(id),
  event_date    TEXT NOT NULL,
  event_time    TEXT NOT NULL,
  kind          TEXT NOT NULL DEFAULT 'table' CHECK (kind IN ('table','buffet')),
  event_name    TEXT,
  pax           INTEGER NOT NULL CHECK (pax >= 10),
  package       TEXT NOT NULL DEFAULT 'table',
  price_per_pax REAL NOT NULL,
  total         REAL NOT NULL,
  notes         TEXT,
  status        TEXT NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending','confirmed','downpayment_paid','completed','cancelled')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- site-wide settings (JSON values), e.g. 'payments'
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
