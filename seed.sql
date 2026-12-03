-- Starter data. Product names and prices are SAMPLES — replace them from the staff dashboard.
INSERT INTO merchants (slug, name, brand, location, kind, delivery_fee, payment_info) VALUES
 ('cafe-siquijor',  'Jainin''s Cafe – Siquijor',             'Jainin''s Cafe',             'Siquijor', 'shop',    50, 'GCash: (set in dashboard)'),
 ('cafe-sanjuan',   'Jainin''s Cafe – San Juan',             'Jainin''s Cafe',             'San Juan', 'shop',    50, 'GCash: (set in dashboard)'),
 ('cakes-pangi',    'Jainin''s Cakes & Pastries – Pangi',    'Jainin''s Cakes & Pastries', 'Pangi',    'shop',    50, 'GCash: (set in dashboard)'),
 ('cakes-larena',   'Jainin''s Cakes & Pastries – Larena',   'Jainin''s Cakes & Pastries', 'Larena',   'shop',    50, 'GCash: (set in dashboard)'),
 ('bistro',         'Jainin''s Bistro',                      'Jainin''s Bistro',           'Siquijor', 'bistro',  80, 'GCash: (set in dashboard)'),
 ('belle-bloom',    'Belle & Bloom Flowershop',              'Belle & Bloom',              'Siquijor', 'flowers', 60, 'GCash: (set in dashboard)');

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
