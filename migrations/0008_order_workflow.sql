-- Order workflow: refunds, cancel reasons, order history.
-- Live orders table is empty when this runs; the copy below keeps any rows anyway.
PRAGMA defer_foreign_keys = true;
CREATE TABLE orders_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL UNIQUE, checkout_id INTEGER REFERENCES checkouts(id),
  customer_id INTEGER REFERENCES customers(id), merchant_id INTEGER NOT NULL REFERENCES merchants(id),
  placed_by_staff INTEGER REFERENCES staff(id), customer_name TEXT NOT NULL, customer_contact TEXT NOT NULL,
  fulfillment TEXT NOT NULL CHECK (fulfillment IN ('delivery','pickup')), address TEXT, schedule_at TEXT, notes TEXT,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('gcash','bank','cod','pay_at_branch')), payment_ref TEXT,
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid','pending_verification','verified','rejected','refund_due','refunded')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','preparing','dispatched','delivered','completed','cancelled')),
  subtotal REAL NOT NULL, delivery_fee REAL NOT NULL DEFAULT 0, total REAL NOT NULL, dispatched_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  delivery_area TEXT, payment_channel TEXT, cancel_reason TEXT, cancelled_by TEXT
);
INSERT INTO orders_new (id, code, checkout_id, customer_id, merchant_id, placed_by_staff, customer_name, customer_contact, fulfillment, address,
  schedule_at, notes, payment_method, payment_ref, payment_status, status, subtotal, delivery_fee, total, dispatched_at, created_at, updated_at,
  delivery_area, payment_channel)
  SELECT id, code, checkout_id, customer_id, merchant_id, placed_by_staff, customer_name, customer_contact, fulfillment, address,
  schedule_at, notes, payment_method, payment_ref, payment_status, status, subtotal, delivery_fee, total, dispatched_at, created_at, updated_at,
  delivery_area, payment_channel FROM orders;
DROP TABLE orders;
ALTER TABLE orders_new RENAME TO orders;
CREATE INDEX idx_orders_merchant ON orders(merchant_id, status);
CREATE INDEX idx_orders_customer ON orders(customer_id);
CREATE TABLE order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL REFERENCES orders(id),
  actor TEXT NOT NULL, text TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_order_events ON order_events(order_id);
