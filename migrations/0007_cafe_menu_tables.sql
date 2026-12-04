-- Cafe menu 2026: Siquijor and the Bistro share one menu, drinks move to the Cafe,
-- group table reservations at the Bistro (10+ guests, 11 AM to 9 PM)

-- 1. Reservations: table (10+) or buffet (30+); add kind and event name
CREATE TABLE reservations_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL UNIQUE, customer_id INTEGER NOT NULL REFERENCES customers(id),
  merchant_id INTEGER NOT NULL REFERENCES merchants(id),
  kind TEXT NOT NULL DEFAULT 'table' CHECK (kind IN ('table','buffet')), event_name TEXT,
  event_date TEXT NOT NULL, event_time TEXT NOT NULL,
  pax INTEGER NOT NULL CHECK (pax >= 10), package TEXT NOT NULL DEFAULT 'table', price_per_pax REAL NOT NULL, total REAL NOT NULL,
  notes TEXT, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','downpayment_paid','completed','cancelled')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO reservations_new (id, code, customer_id, merchant_id, kind, event_date, event_time, pax, package, price_per_pax, total, notes, status, created_at)
  SELECT id, code, customer_id, merchant_id, 'buffet', event_date, event_time, pax, package, price_per_pax, total, notes, status, created_at FROM reservations;
DROP TABLE reservations;
ALTER TABLE reservations_new RENAME TO reservations;

-- 2. Bistro opening hours: daily 11:00 AM to 9:00 PM
UPDATE merchants SET hours_json = '{"0":["11:00","21:00"],"1":["11:00","21:00"],"2":["11:00","21:00"],"3":["11:00","21:00"],"4":["11:00","21:00"],"5":["11:00","21:00"],"6":["11:00","21:00"]}',
  hours = 'Daily 11:00 AM – 9:00 PM' WHERE slug = 'bistro';

-- 3. Drinks belong to the Cafe (all cafe branches) and stay on the Bistro menu
UPDATE products SET merchant_id = (SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), brand_shared = 1
  WHERE category = 'Drinks' AND merchant_id = (SELECT id FROM merchants WHERE slug = 'bistro');
DELETE FROM product_outlets WHERE merchant_id IN (SELECT id FROM merchants WHERE slug LIKE 'cafe-%')
  AND product_id IN (SELECT id FROM products WHERE category = 'Drinks' AND merchant_id = (SELECT id FROM merchants WHERE slug = 'cafe-siquijor'));
INSERT OR IGNORE INTO product_outlets (product_id, merchant_id)
  SELECT p.id, (SELECT id FROM merchants WHERE slug = 'bistro') FROM products p
  WHERE p.category = 'Drinks' AND p.merchant_id = (SELECT id FROM merchants WHERE slug = 'cafe-siquijor');

-- 4. The Bistro's food is also on the Cafe Siquijor menu
INSERT OR IGNORE INTO product_outlets (product_id, merchant_id)
  SELECT p.id, (SELECT id FROM merchants WHERE slug = 'cafe-siquijor') FROM products p
  WHERE p.merchant_id = (SELECT id FROM merchants WHERE slug = 'bistro') AND p.sort_order > 0;

-- 5. Drink descriptions and choices from the 2026 cafe menu
UPDATE products SET description = 'Coffee blended with milk, ice and caramel, finished with whipped cream and a caramel drizzle.' WHERE category = 'Drinks' AND name = 'Caramel Frappuccino';
UPDATE products SET description = 'Our caramel frappuccino with a pinch of salt for a sweet and salty balance.' WHERE category = 'Drinks' AND name = 'Salted Caramel Frappuccino';
UPDATE products SET description = 'Milk and ice blended with crushed chocolate cookies, topped with whipped cream and cookie crumbs.' WHERE category = 'Drinks' AND name = 'Cookies & Cream Frappuccino';
UPDATE products SET description = 'Milk and ice blended with chocolate chips, topped with whipped cream and more chips.' WHERE category = 'Drinks' AND name = 'Choco Chip Frappuccino';
UPDATE products SET description = 'Double espresso and cold milk with Lotus Biscoff cookie butter over ice, topped with a Biscoff cookie.' WHERE category = 'Drinks' AND name = 'Iced Biscoff Latte';
UPDATE products SET description = 'Double espresso and cold milk with chocolate sauce over ice, topped with peanuts.' WHERE category = 'Drinks' AND name = 'Iced Cloud 9 Overload Latte';
UPDATE products SET description = 'Matcha latte and matcha sauce over ice, crowned with vanilla ice cream.' WHERE category = 'Drinks' AND name = 'Iced Matcha Affogato Latte';
UPDATE products SET description = 'Double espresso and cold milk with chocolate sauce over ice, topped with crushed chocolate cookies.' WHERE category = 'Drinks' AND name = 'Iced Cookies & Cream Latte';
UPDATE products SET description = 'Your choice of black tea or jasmine green tea, by the cup or pot.' WHERE category = 'Drinks' AND name = 'Classic Tea';
UPDATE products SET description = 'Hibiscus, chamomile, lavender, dandelion root or butterfly pea. Please ask for availability.' WHERE category = 'Drinks' AND name = 'Premium Tea';
UPDATE products SET description = 'Fresh ginger slices with freshly squeezed lemon. Hot by the cup or pot, or iced.' WHERE category = 'Drinks' AND name = 'Fresh Ginger Lemon Tea';
UPDATE products SET description = 'Freshly squeezed calamansi. Hot by the cup or pot, or iced.' WHERE category = 'Drinks' AND name = 'Fresh Calamansi Tea';
UPDATE products SET description = 'Two fresh fruits of your choice blended with milk, sugar and ice.' WHERE category = 'Drinks' AND name = 'Fruit Fusion Shake';
UPDATE products SET description = 'Fresh fruit blended with milk, sugar and ice.' WHERE category = 'Drinks' AND name = 'Mango Shake';
UPDATE products SET description = 'Fresh fruit blended with milk, sugar and ice.' WHERE category = 'Drinks' AND name = 'Watermelon Shake';
UPDATE products SET description = 'Fresh fruit blended with milk, sugar and ice.' WHERE category = 'Drinks' AND name = 'Pineapple Shake';
UPDATE products SET description = 'Fresh fruit blended with milk, sugar and ice.' WHERE category = 'Drinks' AND name = 'Coconut Shake';
UPDATE products SET description = 'Ice cream blended with milk, sugar and ice.' WHERE category = 'Drinks' AND name = 'Chocolate Milkshake';
UPDATE products SET description = 'Ice cream blended with milk, sugar and ice.' WHERE category = 'Drinks' AND name = 'Vanilla Milkshake';
UPDATE products SET description = 'Ice cream blended with milk, sugar and ice.' WHERE category = 'Drinks' AND name = 'Strawberry Milkshake';
UPDATE products SET description = 'Ice cream blended with milk, sugar and ice.' WHERE category = 'Drinks' AND name = 'Blueberry Milkshake';
UPDATE products SET description = 'Ice cream blended with milk, sugar and ice.' WHERE category = 'Drinks' AND name = 'Very Berry Milkshake';
UPDATE products SET description = 'Creamy yogurt blended with ice.' WHERE category = 'Drinks' AND name = 'Fresh Mango Yogurt Shake';
UPDATE products SET description = 'Creamy yogurt blended with ice.' WHERE category = 'Drinks' AND name = 'Strawberry Yogurt Shake';
UPDATE products SET description = 'Creamy yogurt blended with ice.' WHERE category = 'Drinks' AND name = 'Blueberry Yogurt Shake';
UPDATE products SET description = 'Hot 8oz or iced 18oz.' WHERE category = 'Drinks' AND name = 'Americano';
UPDATE products SET description = 'Hot 8oz or iced 18oz.' WHERE category = 'Drinks' AND name = 'Cappuccino';
UPDATE products SET description = 'Hot 8oz or iced 18oz.' WHERE category = 'Drinks' AND name = 'Cafe Latte';
UPDATE products SET description = 'Hot 8oz or iced 18oz.' WHERE category = 'Drinks' AND name = 'Butterscotch Latte';
UPDATE products SET description = 'Hot 8oz or iced 18oz.' WHERE category = 'Drinks' AND name = 'Caramel Latte';
UPDATE products SET description = 'Hot 8oz or iced 18oz.' WHERE category = 'Drinks' AND name = 'Caramel Macchiato';
UPDATE products SET description = 'Hot 8oz or iced 18oz.' WHERE category = 'Drinks' AND name = 'Hazelnut Latte';
UPDATE products SET description = 'Hot 8oz or iced 18oz.' WHERE category = 'Drinks' AND name = 'Mocha Latte';
UPDATE products SET description = 'Hot 8oz or iced 18oz.' WHERE category = 'Drinks' AND name = 'White Mocha Latte';
UPDATE products SET description = 'Hot 8oz or iced 18oz.' WHERE category = 'Drinks' AND name = 'Spanish Latte';
UPDATE products SET description = 'Hot 8oz or iced 18oz.' WHERE category = 'Drinks' AND name = 'Vanilla Latte';
UPDATE products SET description = 'Hot 8oz or iced 18oz.' WHERE category = 'Drinks' AND name = 'Matcha Latte';
UPDATE products SET description = 'Hot 8oz or iced 18oz.' WHERE category = 'Drinks' AND name = 'Dirty Matcha Latte';
UPDATE products SET description = 'Iced, 18oz.' WHERE category = 'Drinks' AND name = 'Choco Hazelnut Latte';
UPDATE products SET description = 'Iced, 18oz.' WHERE category = 'Drinks' AND name = 'Matcha Strawberry Latte';
UPDATE products SET description = 'Iced, 18oz.' WHERE category = 'Drinks' AND name = 'Matcha Lava Latte';
UPDATE products SET options = '[{"name": "Tea", "type": "one", "choices": [{"label": "Black tea", "add": 0}, {"label": "Jasmine green tea", "add": 0}]}, {"name": "Serving", "type": "one", "choices": [{"label": "Cup", "add": 0}, {"label": "Pot", "add": 80}]}]' WHERE category = 'Drinks' AND name = 'Classic Tea';
UPDATE products SET options = '[{"name": "Tea", "type": "one", "choices": [{"label": "Hibiscus", "add": 0}, {"label": "Chamomile", "add": 0}, {"label": "Lavender", "add": 0}, {"label": "Dandelion root", "add": 0}, {"label": "Butterfly pea", "add": 0}]}, {"name": "Serving", "type": "one", "choices": [{"label": "Cup", "add": 0}, {"label": "Pot", "add": 100}]}]' WHERE category = 'Drinks' AND name = 'Premium Tea';
UPDATE products SET options = '[{"name": "Serving", "type": "one", "choices": [{"label": "Cup", "add": 0}, {"label": "Pot", "add": 70}, {"label": "Iced", "add": 15}]}]' WHERE category = 'Drinks' AND name = 'Fresh Ginger Lemon Tea';
UPDATE products SET options = '[{"name": "Serving", "type": "one", "choices": [{"label": "Cup", "add": 0}, {"label": "Pot", "add": 70}, {"label": "Iced", "add": 15}]}]' WHERE category = 'Drinks' AND name = 'Fresh Calamansi Tea';

-- 6. Retire the sample cafe items from the first setup
UPDATE products SET available = 0 WHERE sort_order = 0 AND category IN ('Coffee', 'Food', 'Specials')
  AND merchant_id IN (SELECT id FROM merchants WHERE slug LIKE 'cafe-%');

-- 7. New items from the 2026 cafe menu (Cafe branches; the Bistro too, except breakfast)
INSERT INTO products (merchant_id, brand_shared, name, description, category, subcategory, price, image_url, options, badge, sort_order, schedule) VALUES
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Jainin''s Big Breakfast', 'Toasted wheat bread, bacon, pork ham, sunny side up eggs, sweet baked beans, grilled tomato and fresh cucumber. Comes with a free drink.', 'Breakfast', 'Big Breakfast', 290, '/menu/cafe/big-breakfast.webp', '[{"name": "Free drink", "type": "one", "choices": [{"label": "Kape barako", "add": 0}, {"label": "Orange juice", "add": 0}]}, {"name": "Add-ons", "type": "many", "choices": [{"label": "Extra tapa", "add": 120}, {"label": "Extra tocino", "add": 120}, {"label": "Longganisa", "add": 120}, {"label": "Bangus", "add": 120}, {"label": "Rice", "add": 40}]}]', 'Best seller', 50, '{"days": [0, 1, 2, 3, 4, 5, 6], "from": "06:00", "to": "10:00"}'),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Tocilog', 'Caramelized pork strips, sunny side up egg and rice. Comes with a free drink.', 'Breakfast', 'Silog Meals', 195, '/menu/cafe/tocilog.webp', '[{"name": "Free drink", "type": "one", "choices": [{"label": "Kape barako", "add": 0}, {"label": "Orange juice", "add": 0}]}, {"name": "Add-ons", "type": "many", "choices": [{"label": "Extra tapa", "add": 120}, {"label": "Extra tocino", "add": 120}, {"label": "Longganisa", "add": 120}, {"label": "Bangus", "add": 120}, {"label": "Rice", "add": 40}]}]', NULL, 51, '{"days": [0, 1, 2, 3, 4, 5, 6], "from": "06:00", "to": "10:00"}'),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Tapsilog', 'Beef tapa marinated in soy sauce, sunny side up egg, garlic rice and onions. Comes with a free drink.', 'Breakfast', 'Silog Meals', 195, '/menu/cafe/tapsilog.webp', '[{"name": "Free drink", "type": "one", "choices": [{"label": "Kape barako", "add": 0}, {"label": "Orange juice", "add": 0}]}, {"name": "Add-ons", "type": "many", "choices": [{"label": "Extra tapa", "add": 120}, {"label": "Extra tocino", "add": 120}, {"label": "Longganisa", "add": 120}, {"label": "Bangus", "add": 120}, {"label": "Rice", "add": 40}]}]', NULL, 52, '{"days": [0, 1, 2, 3, 4, 5, 6], "from": "06:00", "to": "10:00"}'),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Bangsilog', 'Deep-fried marinated bangus, sunny side up egg and rice. Comes with a free drink.', 'Breakfast', 'Silog Meals', 195, '/menu/cafe/bangsilog.webp', '[{"name": "Free drink", "type": "one", "choices": [{"label": "Kape barako", "add": 0}, {"label": "Orange juice", "add": 0}]}, {"name": "Add-ons", "type": "many", "choices": [{"label": "Extra tapa", "add": 120}, {"label": "Extra tocino", "add": 120}, {"label": "Longganisa", "add": 120}, {"label": "Bangus", "add": 120}, {"label": "Rice", "add": 40}]}]', NULL, 53, '{"days": [0, 1, 2, 3, 4, 5, 6], "from": "06:00", "to": "10:00"}'),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Longsilog', 'Pork hamonada longganisa, sunny side up egg and rice. Comes with a free drink.', 'Breakfast', 'Silog Meals', 195, '/menu/cafe/longsilog.webp', '[{"name": "Free drink", "type": "one", "choices": [{"label": "Kape barako", "add": 0}, {"label": "Orange juice", "add": 0}]}, {"name": "Add-ons", "type": "many", "choices": [{"label": "Extra tapa", "add": 120}, {"label": "Extra tocino", "add": 120}, {"label": "Longganisa", "add": 120}, {"label": "Bangus", "add": 120}, {"label": "Rice", "add": 40}]}]', NULL, 54, '{"days": [0, 1, 2, 3, 4, 5, 6], "from": "06:00", "to": "10:00"}'),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Bacon & Cheese', 'Bacon strips with toasted bread. Comes with a free drink.', 'Breakfast', 'Bread & Breakfast', 195, NULL, '[{"name": "Free drink", "type": "one", "choices": [{"label": "Kape barako", "add": 0}, {"label": "Orange juice", "add": 0}]}, {"name": "Add-ons", "type": "many", "choices": [{"label": "Extra tapa", "add": 120}, {"label": "Extra tocino", "add": 120}, {"label": "Longganisa", "add": 120}, {"label": "Bangus", "add": 120}, {"label": "Rice", "add": 40}]}]', NULL, 55, '{"days": [0, 1, 2, 3, 4, 5, 6], "from": "06:00", "to": "10:00"}'),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Spam & Cheese', 'Spam with toasted bread. Comes with a free drink.', 'Breakfast', 'Bread & Breakfast', 180, NULL, '[{"name": "Free drink", "type": "one", "choices": [{"label": "Kape barako", "add": 0}, {"label": "Orange juice", "add": 0}]}, {"name": "Add-ons", "type": "many", "choices": [{"label": "Extra tapa", "add": 120}, {"label": "Extra tocino", "add": 120}, {"label": "Longganisa", "add": 120}, {"label": "Bangus", "add": 120}, {"label": "Rice", "add": 40}]}]', NULL, 56, '{"days": [0, 1, 2, 3, 4, 5, 6], "from": "06:00", "to": "10:00"}'),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Classic Omelette', 'Scrambled eggs with toasted bread. Comes with a free drink.', 'Breakfast', 'Bread & Breakfast', 150, '/menu/cafe/classic-omelette.webp', '[{"name": "Free drink", "type": "one", "choices": [{"label": "Kape barako", "add": 0}, {"label": "Orange juice", "add": 0}]}, {"name": "Add-ons", "type": "many", "choices": [{"label": "Extra tapa", "add": 120}, {"label": "Extra tocino", "add": 120}, {"label": "Longganisa", "add": 120}, {"label": "Bangus", "add": 120}, {"label": "Rice", "add": 40}]}]', NULL, 57, '{"days": [0, 1, 2, 3, 4, 5, 6], "from": "06:00", "to": "10:00"}'),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Halo-Halo', 'Shaved ice layered with coconut, mango, banana, munggo, kaong and nata de coco, topped with ube halaya, 3 scoops of ice cream, corn flakes and leche flan.', 'Jainin''s Special', NULL, 200, '/menu/cafe/halo-halo.webp', NULL, 'Must try', 99, NULL),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Pour Over Coffee', 'Hand-poured coffee that brings out the distinct flavor notes of the beans. Ask about today''s beans.', 'Drinks', 'Pour Over', 170, '/menu/cafe/pour-over.webp', NULL, NULL, 168, NULL),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Iced Lemon Tea', 'Chilled lemon tea.', 'Drinks', 'Refreshers', 75, NULL, NULL, NULL, 222, NULL),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Leche Flan', 'Silky caramel custard.', 'Desserts', NULL, 150, '/menu/cafe/leche-flan.webp', NULL, NULL, 460, NULL),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Mango Float', 'Layers of graham, cream and sweet mango.', 'Desserts', NULL, 150, '/menu/cafe/mango-float.webp', NULL, NULL, 461, NULL),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Cassava Cake', 'Soft baked cassava with a creamy custard top.', 'Desserts', NULL, 50, '/menu/cafe/cassava-cake.webp', '[{"name": "Size", "type": "one", "choices": [{"label": "Slice", "add": 0}, {"label": "Whole", "add": 300}]}]', NULL, 462, NULL),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Egg Pie', 'Classic Filipino egg custard pie.', 'Desserts', NULL, 50, '/menu/cafe/egg-pie.webp', '[{"name": "Size", "type": "one", "choices": [{"label": "Slice", "add": 0}, {"label": "Whole", "add": 300}]}]', NULL, 463, NULL),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Chocolate Mousse', 'Light, rich chocolate mousse.', 'Desserts', NULL, 170, '/menu/cafe/chocolate-mousse.webp', NULL, NULL, 464, NULL);
INSERT INTO products (merchant_id, brand_shared, name, description, category, subcategory, price, image_url, options, badge, sort_order, schedule) VALUES
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Classic Tiramisu', 'Coffee-soaked sponge layered with mascarpone cream and cocoa.', 'Desserts', NULL, 200, '/menu/cafe/tiramisu.webp', NULL, NULL, 465, NULL),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Biscoff Cheesecake (slice)', 'Creamy cheesecake with Lotus Biscoff.', 'Desserts', 'Cheesecake', 285, '/menu/cafe/biscoff-cheesecake.webp', NULL, NULL, 470, NULL),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Oreo Cheesecake (slice)', 'Creamy cheesecake with Oreo cookies.', 'Desserts', 'Cheesecake', 190, '/menu/cafe/oreo-cheesecake.webp', NULL, NULL, 471, NULL),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Matcha Cheesecake (slice)', 'Creamy matcha cheesecake.', 'Desserts', 'Cheesecake', 195, '/menu/cafe/matcha-cheesecake.webp', NULL, NULL, 472, NULL),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Strawberry Cheesecake (slice)', 'Creamy cheesecake with strawberry topping.', 'Desserts', 'Cheesecake', 190, '/menu/cafe/strawberry-cheesecake.webp', NULL, NULL, 473, NULL),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Mango Cheesecake (slice)', 'Creamy cheesecake with mango topping.', 'Desserts', 'Cheesecake', 190, '/menu/cafe/mango-cheesecake.webp', NULL, NULL, 474, NULL),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Blueberry Cheesecake (slice)', 'Creamy cheesecake with blueberry topping.', 'Desserts', 'Cheesecake', 190, '/menu/cafe/blueberry-cheesecake.webp', NULL, NULL, 475, NULL),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Coke Regular Can', NULL, 'Drinks', 'Beverages', 80, NULL, NULL, NULL, 230, NULL),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Coke Zero Can', NULL, 'Drinks', 'Beverages', 80, NULL, NULL, NULL, 231, NULL),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Sprite Can', NULL, 'Drinks', 'Beverages', 80, NULL, NULL, NULL, 232, NULL),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Royal Can', NULL, 'Drinks', 'Beverages', 80, NULL, NULL, NULL, 233, NULL),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'San Mig Light', NULL, 'Drinks', 'Beverages', 80, NULL, NULL, NULL, 234, NULL),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Sparkling Water', NULL, 'Drinks', 'Beverages', 80, NULL, NULL, NULL, 235, NULL),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Nature''s Spring 400ml', NULL, 'Drinks', 'Beverages', 80, NULL, NULL, NULL, 236, NULL),
  ((SELECT id FROM merchants WHERE slug = 'cafe-siquijor'), 1, 'Nature''s Spring 1L', NULL, 'Drinks', 'Beverages', 80, NULL, NULL, NULL, 237, NULL);
INSERT OR IGNORE INTO product_outlets (product_id, merchant_id)
  SELECT p.id, (SELECT id FROM merchants WHERE slug = 'bistro') FROM products p
  WHERE p.merchant_id = (SELECT id FROM merchants WHERE slug = 'cafe-siquijor') AND p.name IN ('Halo-Halo', 'Pour Over Coffee', 'Iced Lemon Tea', 'Leche Flan', 'Mango Float', 'Cassava Cake', 'Egg Pie', 'Chocolate Mousse', 'Classic Tiramisu', 'Biscoff Cheesecake (slice)', 'Oreo Cheesecake (slice)', 'Matcha Cheesecake (slice)', 'Strawberry Cheesecake (slice)', 'Mango Cheesecake (slice)', 'Blueberry Cheesecake (slice)', 'Coke Regular Can', 'Coke Zero Can', 'Sprite Can', 'Royal Can', 'San Mig Light', 'Sparkling Water', 'Nature''s Spring 400ml', 'Nature''s Spring 1L');
