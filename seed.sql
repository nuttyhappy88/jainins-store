-- Starter data. Product names and prices are SAMPLES — replace them from the staff dashboard.
INSERT INTO merchants (slug, name, brand, location, kind, delivery_fee, payment_info) VALUES
 ('cafe-siquijor',  'Jainin''s Cafe – Siquijor',             'Jainin''s Cafe',             'Siquijor', 'shop',    50, 'GCash: (set in dashboard)'),
 ('cafe-sanjuan',   'Jainin''s Cafe – San Juan',             'Jainin''s Cafe',             'San Juan', 'shop',    50, 'GCash: (set in dashboard)'),
 ('cakes-pangi',    'Jainin''s Cakes & Pastries – Pangi',    'Jainin''s Cakes & Pastries', 'Pangi',    'shop',    50, 'GCash: (set in dashboard)'),
 ('cakes-larena',   'Jainin''s Cakes & Pastries – Larena',   'Jainin''s Cakes & Pastries', 'Larena',   'shop',    50, 'GCash: (set in dashboard)'),
 ('bistro',         'Jainin''s Bistro',                      'Jainin''s Bistro',           'Siquijor', 'bistro',  80, 'GCash: (set in dashboard)'),
 ('belle-bloom',    'Belle & Blooms Flower Shop',            'Belle & Blooms',              'Siquijor', 'flowers', 60, 'GCash: (set in dashboard)');

-- Shared cafe menu (shows at both cafe branches) — attached to merchant 1, brand_shared = 1
INSERT INTO products (merchant_id, brand_shared, name, category, price, description) VALUES
 (1, 1, 'Iced Americano',        'Coffee',   110, 'Double shot over ice'),
 (1, 1, 'Spanish Latte',         'Coffee',   145, 'Espresso, milk, condensed milk'),
 (1, 1, 'Clubhouse Sandwich',    'Food',     180, 'Triple-decker with fries'),
-- Branch-only items
 (1, 0, 'Siquijor Sunset Frappe','Specials', 165, 'Only at the Siquijor branch'),
 (2, 0, 'San Juan Beach Cooler', 'Specials', 150, 'Only at the San Juan branch'),
-- Shared cakes & pastries menu
 (3, 1, 'Chocolate Moist Cake (8")', 'Cakes',    650, 'Order 1 day ahead'),
 (3, 1, 'Ensaymada (box of 6)',      'Pastries', 210, NULL),
 (3, 1, 'Ube Cheese Pandesal (10)',  'Bread',    120, NULL),
 (4, 0, 'Larena Mango Float',        'Specials', 380, 'Only at the Larena branch'),
-- Bistro food trays
 (5, 0, 'Pancit Canton Tray (10–12 pax)', 'Food Trays', 950,  NULL),
 (5, 0, 'Lechon Kawali Tray (10–12 pax)', 'Food Trays', 1450, NULL),
 (5, 0, 'Chicken Cordon Bleu Tray',       'Food Trays', 1350, NULL),
-- Flowers
 (6, 0, 'Dozen Red Roses Bouquet', 'Bouquets', 1200, NULL),
 (6, 0, 'Sunflower Trio',          'Bouquets', 750,  NULL),
 (6, 0, 'Funeral Standee',         'Arrangements', 2500, 'Order 1 day ahead');
UPDATE merchants SET tagline = 'Coffee, comfort food and island sunsets', hours = 'Daily 7:00 AM – 9:00 PM' WHERE slug IN ('cafe-siquijor', 'cafe-sanjuan');
UPDATE merchants SET tagline = 'Freshly baked cakes, breads and pastries', hours = 'Daily 6:00 AM – 8:00 PM' WHERE slug IN ('cakes-pangi', 'cakes-larena');
UPDATE merchants SET tagline = 'Food trays, catering and events', hours = 'Daily 10:00 AM – 9:00 PM' WHERE slug = 'bistro';
UPDATE merchants SET tagline = 'Bouquets and arrangements for every occasion', hours = 'Mon–Sat 8:00 AM – 6:00 PM' WHERE slug = 'belle-bloom';

-- Jainin's Cafe logo (served from /brand)
UPDATE merchants SET logo_url = '/brand/jainins-cafe-256.png' WHERE slug IN ('cafe-siquijor', 'cafe-sanjuan');
UPDATE merchants SET logo_url = '/brand/jainins-cakes-256.png' WHERE slug IN ('cakes-pangi', 'cakes-larena');
UPDATE merchants SET logo_url = '/brand/jainins-bistro-256.png' WHERE slug = 'bistro';
UPDATE merchants SET logo_url = '/brand/belle-blooms-256.png', name = 'Belle & Blooms Flower Shop', brand = 'Belle & Blooms' WHERE slug = 'belle-bloom';
-- Specialty cakes (from the "Specialty Cakes · All Occasions" menu).
-- Owned by Jainin's Cakes & Pastries (shared by Pangi and Larena), also sold at both cafes and the Bistro.
INSERT INTO products (merchant_id, brand_shared, name, description, category, price, image_url)
SELECT * FROM (VALUES
  ((SELECT id FROM merchants WHERE slug = 'cakes-pangi'), 1, 'Classic Cake', 'Our signature chocolate cake', 'Specialty Cakes', 980, '/menu/cake-classic.jpg'),
  ((SELECT id FROM merchants WHERE slug = 'cakes-pangi'), 1, 'Cookie Monster Cake', NULL, 'Specialty Cakes', 780, '/menu/cake-cookie-monster.jpg'),
  ((SELECT id FROM merchants WHERE slug = 'cakes-pangi'), 1, 'Black Forest Cake', NULL, 'Specialty Cakes', 780, '/menu/cake-black-forest.jpg'),
  ((SELECT id FROM merchants WHERE slug = 'cakes-pangi'), 1, 'Choco Drip Cake', NULL, 'Specialty Cakes', 780, '/menu/cake-choco-drip.jpg'),
  ((SELECT id FROM merchants WHERE slug = 'cakes-pangi'), 1, 'Red Velvet Cake', NULL, 'Specialty Cakes', 850, '/menu/cake-red-velvet.jpg'),
  ((SELECT id FROM merchants WHERE slug = 'cakes-pangi'), 1, 'Ube Cake', NULL, 'Specialty Cakes', 700, '/menu/cake-ube.jpg'),
  ((SELECT id FROM merchants WHERE slug = 'cakes-pangi'), 1, 'Carrot Cake', NULL, 'Specialty Cakes', 1200, '/menu/cake-carrot.jpg'),
  ((SELECT id FROM merchants WHERE slug = 'cakes-pangi'), 1, 'Caramel Cake', NULL, 'Specialty Cakes', 780, '/menu/cake-caramel.jpg'),
  ((SELECT id FROM merchants WHERE slug = 'cakes-pangi'), 1, 'Mango Cake (Round)', 'Round', 'Specialty Cakes', 650, '/menu/cake-mango-round.jpg'),
  ((SELECT id FROM merchants WHERE slug = 'cakes-pangi'), 1, 'Mango Cake (Rectangle)', 'Rectangle', 'Specialty Cakes', 850, '/menu/cake-mango-rectangle.jpg'),
  ((SELECT id FROM merchants WHERE slug = 'cakes-pangi'), 1, 'Mocha Moist Cake (Round)', 'Round', 'Specialty Cakes', 680, '/menu/cake-mocha-moist-round.jpg'),
  ((SELECT id FROM merchants WHERE slug = 'cakes-pangi'), 1, 'Mocha Moist Cake (Rectangle)', 'Rectangle', 'Specialty Cakes', 880, '/menu/cake-mocha-moist-rectangle.jpg'),
  ((SELECT id FROM merchants WHERE slug = 'cakes-pangi'), 1, 'Choco Crunch Cake', NULL, 'Specialty Cakes', 780, '/menu/cake-choco-crunch.jpg'),
  ((SELECT id FROM merchants WHERE slug = 'cakes-pangi'), 1, 'Sansrival', NULL, 'Specialty Cakes', 1880, '/menu/cake-sansrival.jpg'),
  ((SELECT id FROM merchants WHERE slug = 'cakes-pangi'), 1, 'Mango Cheesecake', 'Cheesecake topped with mango', 'Specialty Cakes', 1400, '/menu/cake-cheesecake.jpg'),
  ((SELECT id FROM merchants WHERE slug = 'cakes-pangi'), 1, 'Strawberry Cheesecake', 'Cheesecake topped with strawberry', 'Specialty Cakes', 1400, '/menu/cake-cheesecake.jpg'),
  ((SELECT id FROM merchants WHERE slug = 'cakes-pangi'), 1, 'Blueberry Cheesecake', 'Cheesecake topped with blueberry', 'Specialty Cakes', 1400, '/menu/cake-cheesecake.jpg')
) WHERE NOT EXISTS (SELECT 1 FROM products WHERE category = 'Specialty Cakes');

INSERT OR IGNORE INTO product_outlets (product_id, merchant_id)
SELECT p.id, m.id FROM products p, merchants m
WHERE p.category = 'Specialty Cakes' AND m.slug IN ('cafe-siquijor', 'cafe-sanjuan', 'bistro');

-- the earlier sample cake is replaced by the real menu
UPDATE products SET available = 0 WHERE name = 'Chocolate Moist Cake (8")';
