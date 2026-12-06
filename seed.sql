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
-- Specialty cakes list after the bistro menu
UPDATE products SET sort_order = 500 WHERE category = 'Specialty Cakes';

-- The earlier sample Bistro food trays are replaced by the real menu
UPDATE products SET available = 0 WHERE name IN ('Pancit Canton Tray (10–12 pax)', 'Lechon Kawali Tray (10–12 pax)', 'Chicken Cordon Bleu Tray');

-- Jainin's Bistro menu (2026_1_bistro_menu.pdf), owned by the Bistro
INSERT INTO products (merchant_id, brand_shared, name, description, category, subcategory, price, image_url, options, badge, sort_order) VALUES
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Fiesta Set', 'Lumpia, sinuglaw, cajun shrimp, fried garlic chicken, sweet and sour fish, plain pancit guisado, fruit slices, bulalo and a 2L iced tea pitcher. Good for 10.', 'Set Meal', NULL, 3800, '/menu/bistro/set-meal.webp', NULL, NULL, 100),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Family Set', 'Lumpia, plain pancit guisado, kinilaw, chicken inasal, buttered shrimp, fruit slices and a 2L iced tea pitcher. Good for 6.', 'Set Meal', NULL, 2500, '/menu/bistro/set-meal.webp', NULL, NULL, 101),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Lechon Belly', 'Rolled, slow-roasted pork belly with crackling skin and a herb stuffing. Available from 11am on weekends.', 'Jainin''s Special', NULL, 195, '/menu/bistro/lechon-belly.webp', '[{"name": "Size", "type": "one", "choices": [{"label": "Solo meal: 100g, rice and iced tea", "add": 0}, {"label": "Quarter: 250g platter", "add": 45}, {"label": "Half: 500g platter", "add": 280}, {"label": "Whole: 1kg platter", "add": 755}]}]', NULL, 102),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Sinigang na Baboy', 'Tender pork in a savory tamarind-based sour soup with fresh vegetables.', 'Soup', NULL, 350, '/menu/bistro/p04-002.webp', NULL, NULL, 103),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Sinigang na Isda', 'Fresh tuna chunks in a savory tamarind-based sour soup with fresh vegetables.', 'Soup', NULL, 320, '/menu/bistro/p04-008.webp', NULL, NULL, 104),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Tinolang Isda', 'Fresh tuna in a traditional Filipino ginger broth with fresh vegetables and a dash of fish sauce.', 'Soup', NULL, 320, '/menu/bistro/p04-006.webp', NULL, NULL, 105),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Beef Bulalo', 'Slow-cooked beef shank in a rich, savory broth with corn and fresh vegetables.', 'Soup', NULL, 480, '/menu/bistro/p04-004.webp', NULL, 'Best seller', 106),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Sizzling Sisig', 'Chopped pork tossed with onions and spices, served sizzling on a hot plate and finished with an egg.', 'Platter', NULL, 360, '/menu/bistro/p05-012.webp', NULL, NULL, 107),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Bistek Tagalog', 'Tender beef slices marinated in soy sauce and calamansi, cooked with onions.', 'Platter', NULL, 420, '/menu/bistro/p05-016.webp', NULL, NULL, 108),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Sizzling Gambas', 'Juicy shrimp sautéed in garlic and chili sauce, served sizzling on a hot plate.', 'Platter', NULL, 420, '/menu/bistro/p05-014.webp', NULL, NULL, 109),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Pansit Guisado', 'Stir-fried noodles with vegetables.', 'Platter', NULL, 250, '/menu/bistro/p05-018.webp', '[{"name": "Choice", "type": "one", "choices": [{"label": "Plain", "add": 0}, {"label": "Pork", "add": 70}, {"label": "Chicken", "add": 30}]}]', NULL, 110),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Garlic Fried Chicken', 'Deep-fried chicken with kropek on the side.', 'Platter', NULL, 420, '/menu/bistro/p06-024.webp', NULL, NULL, 111),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Chicken Wings Trio', 'Crispy chicken wings in three sauces: BBQ, cheesy sauce and sriracha.', 'Platter', NULL, 550, '/menu/bistro/p06-026.webp', NULL, NULL, 112),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Crispy Pata', 'Deep-fried pork leg with crispy skin and tender meat, served with a soy and vinegar dip.', 'Platter', NULL, 880, '/menu/bistro/p06-020.webp', NULL, NULL, 113),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Lumpia Shanghai', 'Crispy fried spring rolls filled with seasoned ground pork and vegetables, with sweet chili sauce.', 'Platter', NULL, 290, '/menu/bistro/p06-022.webp', NULL, NULL, 114),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Chop Suey', 'Stir-fried mixed vegetables in a light savory sauce.', 'Platter', NULL, 320, '/menu/bistro/p07-028.webp', '[{"name": "Choice", "type": "one", "choices": [{"label": "Plain", "add": 0}, {"label": "Pork", "add": 0}, {"label": "Chicken", "add": 0}]}]', NULL, 115),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Rice Platter', 'Steamed rice, good for 4.', 'Platter', NULL, 150, '/menu/bistro/p07-032.webp', NULL, NULL, 116),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Jainin''s Sushi Bridge', 'A sharing bridge of 6 mixed nigiri, 24 mixed maki and 4 sashimi, with wasabi and gari.', 'Japanese', NULL, 1950, '/menu/bistro/p07-030.webp', NULL, NULL, 117),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Jainin''s Maki', 'Shrimp tempura, cream cheese and cucumber roll topped with tempura flakes, salmon, mango and spring onions, with sweet rib sauce and mayo.', 'Japanese', NULL, 310, '/menu/bistro/p08-040.webp', NULL, 'Best seller', 118),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Philadelphia Maki', 'Mango, cucumber and cream cheese roll topped with salmon, teriyaki sauce and sesame seeds.', 'Japanese', NULL, 350, '/menu/bistro/p08-038.webp', NULL, NULL, 119),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Rainbow Roll', 'Crabstick and cucumber roll topped with tuna, salmon and mango, with teriyaki sauce.', 'Japanese', NULL, 350, '/menu/bistro/p08-034.webp', NULL, NULL, 120),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Volcano Roll', 'Salmon, tuna and mozzarella roll, coated and deep-fried, topped with ebiko, scallions and crackers, with sesame dressing and spicy mayo.', 'Japanese', NULL, 350, '/menu/bistro/p08-036.webp', NULL, NULL, 121),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Sweet Crunchy Maki', 'Mango, cucumber and cream cheese roll topped with salmon and potato crisps, with teriyaki sauce.', 'Japanese', NULL, 350, '/menu/bistro/p09-046.webp', NULL, NULL, 122),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Dragon Roll', 'Shrimp, cucumber, cream cheese and mango roll topped with mango, sriracha and spicy mayo.', 'Japanese', NULL, 340, '/menu/bistro/p09-044.webp', NULL, NULL, 123),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Spicy Tuna Maki', 'Tuna, cucumber and scallion roll topped with sriracha and teriyaki sauce.', 'Japanese', NULL, 340, '/menu/bistro/p09-048.webp', NULL, NULL, 124);

INSERT INTO products (merchant_id, brand_shared, name, description, category, subcategory, price, image_url, options, badge, sort_order) VALUES
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Fried California Maki', 'Deep-fried cucumber and kani roll topped with ebiko and sweet rib sauce mayo.', 'Japanese', NULL, 300, '/menu/bistro/p09-050.webp', NULL, NULL, 125),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'California Maki', 'Mango, cucumber and kani roll with ebiko and mayo.', 'Japanese', NULL, 290, '/menu/bistro/p09-052.webp', NULL, NULL, 126),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Mixed Nigiri', 'Tamago, ebi, sake, kanikama and maguro nigiri.', 'Japanese', NULL, 310, '/menu/bistro/p10-054.webp', NULL, NULL, 127),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Tuna Tataki', 'Lightly seared tuna slices with a sesame crust, served with wasabi.', 'Japanese', NULL, 450, '/menu/bistro/p10-056.webp', NULL, NULL, 128),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Sashimi', 'Thinly sliced raw fish on shaved ice with soy sauce and wasabi.', 'Japanese', NULL, 430, '/menu/bistro/p10-060.webp', '[{"name": "Fish", "type": "one", "choices": [{"label": "Tuna", "add": 0}, {"label": "Salmon", "add": 0}]}]', NULL, 129),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Sashimi Platter', 'Raw salmon and tuna slices on shaved ice with soy sauce and wasabi.', 'Japanese', NULL, 850, '/menu/bistro/p10-058.webp', NULL, NULL, 130),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Gyoza', 'Pan-fried dumplings with spicy la-yu sauce.', 'Japanese', NULL, 250, '/menu/bistro/p11-068.webp', '[{"name": "Filling", "type": "one", "choices": [{"label": "Vegetable", "add": 0}, {"label": "Pork", "add": 20}]}]', NULL, 131),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Jainin''s Poke Bowl', 'Raw tuna and salmon with mango, carrots, cucumber, watermelon, radish, fish roe, nori, Japanese mayo, gari, spring onions and black sesame.', 'Japanese', NULL, 385, '/menu/bistro/p11-064.webp', NULL, 'Best seller', 132),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Spicy Salmon Poke Bowl', 'Raw salmon in spicy sauce with mango, carrots, cucumber, watermelon, radish, fish roe, nori, Japanese mayo, gari, spring onions and black sesame.', 'Japanese', NULL, 375, '/menu/bistro/p11-066.webp', NULL, NULL, 133),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Tuna Poke Bowl', 'Raw tuna with mango, carrots, watermelon, radish, cucumber, cabbage, fish roe, nori, Japanese mayo, gari, spring onions and black sesame.', 'Japanese', NULL, 375, '/menu/bistro/p11-070.webp', NULL, NULL, 134),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Jainin''s Pizza', 'Neapolitan pizza with pomodoro sauce and mozzarella, topped with Jainin''s sisig and drizzled with mayo.', 'Pizza', NULL, 420, '/menu/bistro/p12-078.webp', '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Mozzarella", "add": 50}, {"label": "Pepperoni", "add": 70}, {"label": "Bacon", "add": 80}, {"label": "Sisig", "add": 100}, {"label": "Ham", "add": 70}, {"label": "Pineapple", "add": 50}, {"label": "Mushroom", "add": 50}, {"label": "Sliced olives", "add": 50}]}]', 'Best seller', 135),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'All Meat', 'Pomodoro sauce and mozzarella with ham, bacon, pepperoni, ground beef and mushrooms.', 'Pizza', NULL, 420, '/menu/bistro/p12-080.webp', '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Mozzarella", "add": 50}, {"label": "Pepperoni", "add": 70}, {"label": "Bacon", "add": 80}, {"label": "Sisig", "add": 100}, {"label": "Ham", "add": 70}, {"label": "Pineapple", "add": 50}, {"label": "Mushroom", "add": 50}, {"label": "Sliced olives", "add": 50}]}]', NULL, 136),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Quattro Formaggi', 'Gorgonzola, goat cheese, mozzarella and blue cheese with a dash of parmesan.', 'Pizza', NULL, 570, '/menu/bistro/p12-076.webp', '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Mozzarella", "add": 50}, {"label": "Pepperoni", "add": 70}, {"label": "Bacon", "add": 80}, {"label": "Sisig", "add": 100}, {"label": "Ham", "add": 70}, {"label": "Pineapple", "add": 50}, {"label": "Mushroom", "add": 50}, {"label": "Sliced olives", "add": 50}]}]', 'Best seller', 137),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Creamy Salmon', 'Cream cheese sauce and mozzarella with salmon and white onions.', 'Pizza', NULL, 390, '/menu/bistro/p12-074.webp', '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Mozzarella", "add": 50}, {"label": "Pepperoni", "add": 70}, {"label": "Bacon", "add": 80}, {"label": "Sisig", "add": 100}, {"label": "Ham", "add": 70}, {"label": "Pineapple", "add": 50}, {"label": "Mushroom", "add": 50}, {"label": "Sliced olives", "add": 50}]}]', NULL, 138),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Hawaiian', 'Pomodoro sauce and mozzarella topped with onions, bell pepper, pork ham and pineapple chunks.', 'Pizza', NULL, 365, '/menu/bistro/p13-092.webp', '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Mozzarella", "add": 50}, {"label": "Pepperoni", "add": 70}, {"label": "Bacon", "add": 80}, {"label": "Sisig", "add": 100}, {"label": "Ham", "add": 70}, {"label": "Pineapple", "add": 50}, {"label": "Mushroom", "add": 50}, {"label": "Sliced olives", "add": 50}]}]', 'Best seller', 139),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Pepperoni', 'Pomodoro sauce and mozzarella with pepperoni slices.', 'Pizza', NULL, 365, '/menu/bistro/p13-086.webp', '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Mozzarella", "add": 50}, {"label": "Pepperoni", "add": 70}, {"label": "Bacon", "add": 80}, {"label": "Sisig", "add": 100}, {"label": "Ham", "add": 70}, {"label": "Pineapple", "add": 50}, {"label": "Mushroom", "add": 50}, {"label": "Sliced olives", "add": 50}]}]', NULL, 140),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Vegan', 'Pomodoro sauce topped with onions, bell pepper, eggplant, mushroom, black and green olives and basil.', 'Pizza', NULL, 355, '/menu/bistro/p13-094.webp', '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Mozzarella", "add": 50}, {"label": "Pepperoni", "add": 70}, {"label": "Bacon", "add": 80}, {"label": "Sisig", "add": 100}, {"label": "Ham", "add": 70}, {"label": "Pineapple", "add": 50}, {"label": "Mushroom", "add": 50}, {"label": "Sliced olives", "add": 50}]}]', NULL, 141),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Margherita', 'Pomodoro sauce and mozzarella.', 'Pizza', NULL, 355, '/menu/bistro/p13-096.webp', '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Mozzarella", "add": 50}, {"label": "Pepperoni", "add": 70}, {"label": "Bacon", "add": 80}, {"label": "Sisig", "add": 100}, {"label": "Ham", "add": 70}, {"label": "Pineapple", "add": 50}, {"label": "Mushroom", "add": 50}, {"label": "Sliced olives", "add": 50}]}]', NULL, 142),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Beef Spaghetti', 'Filipino-style beef spaghetti with cheese, basil and toasted bread.', 'Pasta', NULL, 220, '/menu/bistro/p14-100.webp', NULL, NULL, 143),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Carbonara', 'Creamy mushroom sauce with pork ham bits, cheese, basil and toasted bread.', 'Pasta', NULL, 260, '/menu/bistro/p14-104.webp', NULL, NULL, 144),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Mac n'' Cheese', 'Macaroni, mozzarella, cheese sauce and basil, with toasted bread.', 'Pasta', NULL, 260, '/menu/bistro/p14-108.webp', NULL, NULL, 145),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Lasagna', 'Layered beef meat sauce and creamy cheese topped with basil, with toasted bread.', 'Pasta', NULL, 275, '/menu/bistro/p14-106.webp', NULL, NULL, 146),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Chicken Pesto', 'Fettuccine in pesto sautéed in olive oil with grilled chicken breast, topped with parmesan and basil.', 'Pasta', NULL, 320, '/menu/bistro/p14-102.webp', NULL, 'Best seller', 147),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Jainin''s Burger', 'Double beef patties with crispy bacon, melted cheese, caramelized onions, lettuce and fresh tomatoes, served with fries.', 'Burgers & Sandwiches', 'Burgers', 380, '/menu/bistro/p15-112.webp', NULL, 'Best seller', 148),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Burger Sliders', 'Bite-sized burgers with melted cheese, lettuce and tomatoes, served with fries.', 'Burgers & Sandwiches', 'Burgers', 320, '/menu/bistro/p15-114.webp', NULL, NULL, 149);

INSERT INTO products (merchant_id, brand_shared, name, description, category, subcategory, price, image_url, options, badge, sort_order) VALUES
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Cheesy Burger', 'Homemade pure beef patty with melted cheese, lettuce and fresh tomatoes, served with fries.', 'Burgers & Sandwiches', 'Burgers', 280, '/menu/bistro/p15-116.webp', NULL, NULL, 150),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Egg Drop', 'Fluffy eggs and melted cheese in toasted bread.', 'Burgers & Sandwiches', 'Sandwiches', 220, '/menu/bistro/p15-122.webp', '[{"name": "Choice", "type": "one", "choices": [{"label": "Ham", "add": 0}, {"label": "Bacon", "add": 0}, {"label": "Spam", "add": 0}]}]', NULL, 151),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Roll Wraps', 'Grilled pita with lettuce, tomato, cucumber and cheese sauce, with tortilla chips on the side.', 'Burgers & Sandwiches', 'Sandwiches', 230, '/menu/bistro/p15-120.webp', '[{"name": "Filling", "type": "one", "choices": [{"label": "Veggies", "add": 0}, {"label": "Beef", "add": 0}, {"label": "Chicken", "add": 0}]}]', NULL, 152),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Clubhouse', 'Triple-decker with bacon, lettuce, cucumber, cheese and tomato, with tortilla chips on the side.', 'Burgers & Sandwiches', 'Sandwiches', 250, '/menu/bistro/p15-124.webp', NULL, NULL, 153),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Tuna Sandwich', 'Creamy tuna with fresh veggies on toasted bread, with tortilla chips drizzled with cheese sauce.', 'Burgers & Sandwiches', 'Sandwiches', 220, '/menu/bistro/p15-126.webp', NULL, NULL, 154),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Fries', 'Deep-fried potato strings with your choice of flavor.', 'Fried Teasers', NULL, 150, '/menu/bistro/p16-128.webp', '[{"name": "Flavor", "type": "one", "choices": [{"label": "Spicy BBQ", "add": 0}, {"label": "Cheese", "add": 0}, {"label": "Sour cream", "add": 0}]}]', NULL, 155),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Fries Overload', 'Deep-fried potato strings with bacon bits, ketchup and cheese sauce.', 'Fried Teasers', NULL, 220, '/menu/bistro/p16-130.webp', NULL, NULL, 156),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Fish & Chips', 'Crispy golden-battered fish fillet with fries and tangy tartar sauce.', 'Fried Teasers', NULL, 350, '/menu/bistro/p16-133.webp', NULL, 'Best seller', 157),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Nacho Grande', 'Crispy nacho chips layered with seasoned taco beef, cucumber, tomatoes and onions, topped with grated cheese and cheese sauce.', 'Fried Teasers', NULL, 320, '/menu/bistro/p16-137.webp', NULL, 'Best seller', 158),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Sisig Bowl', 'Chopped pork seasoned with ginger and spices, served over rice with an egg.', 'Going Solo', 'Rice Bowls', 270, '/menu/bistro/p17-141.webp', NULL, NULL, 159),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Chicken a la King Bowl', 'Golden fried breaded chicken and vegetables in a rich, creamy sauce, served over rice.', 'Going Solo', 'Rice Bowls', 230, '/menu/bistro/p17-143.webp', NULL, NULL, 160),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Beef Steak Bowl', 'Tender slices of seasoned beef steak over warm rice, topped with a savory sauce.', 'Going Solo', 'Rice Bowls', 230, '/menu/bistro/p17-144.webp', NULL, NULL, 161),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Humba Bowl', 'Sweet-savory pork in a rich soy-vinegar sauce with garlic and spices, served over rice.', 'Going Solo', 'Rice Bowls', 270, '/menu/bistro/p17-146.webp', NULL, NULL, 162),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Chicken Wings', 'Deep-fried chicken wings with rice.', 'Going Solo', 'Solo Meals', 250, '/menu/bistro/p17-150.webp', '[{"name": "Sauce", "type": "one", "choices": [{"label": "BBQ", "add": 0}, {"label": "Cheese", "add": 0}, {"label": "Sriracha", "add": 0}]}]', NULL, 163),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Fried Chicken', 'Deep-fried chicken leg with rice.', 'Going Solo', 'Solo Meals', 280, '/menu/bistro/p17-152.webp', NULL, NULL, 164),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Sweet & Sour Fish', 'Crispy fried fish in a tangy-sweet sauce with bell peppers and onions, with rice.', 'Going Solo', 'Solo Meals', 280, '/menu/bistro/p17-148.webp', NULL, NULL, 165),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Chicken Inasal', 'Grilled marinated chicken with a smoky, savory-sweet flavor, with rice.', 'Going Solo', 'Grilled', 290, '/menu/bistro/p17-158.webp', NULL, NULL, 166),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Grilled Tuna', 'Fresh tuna, grilled, with rice.', 'Going Solo', 'Grilled', 280, '/menu/bistro/p17-154.webp', NULL, NULL, 167),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Grilled Pork Belly', 'Juicy, smoky grilled pork belly with rice.', 'Going Solo', 'Grilled', 310, '/menu/bistro/p17-156.webp', NULL, NULL, 168),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Kani Salad', 'Crab sticks with fresh mango, lettuce, carrots and cabbage in creamy mayo with a touch of hot sauce and seaweed strips.', 'Going Solo', 'Salad', 280, '/menu/bistro/p17-160.webp', NULL, NULL, 169),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Lemon Parmesan', 'Crisp mixed greens tossed in zesty lemon dressing with shaved parmesan.', 'Going Solo', 'Salad', 280, '/menu/bistro/p17-162.webp', NULL, NULL, 170),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Espresso', 'Hot', 'Drinks', 'Classic Coffee', 110, NULL, '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 171),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Double Espresso', 'Hot', 'Drinks', 'Classic Coffee', 130, NULL, '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 172),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Americano', NULL, 'Drinks', 'Classic Coffee', 130, NULL, '[{"name": "Serve", "type": "one", "choices": [{"label": "Hot", "add": 0}, {"label": "Iced", "add": 10}]}, {"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 173),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Espresso Macchiato', 'Hot', 'Drinks', 'Classic Coffee', 130, NULL, '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 174);

INSERT INTO products (merchant_id, brand_shared, name, description, category, subcategory, price, image_url, options, badge, sort_order) VALUES
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Cortado', 'Hot', 'Drinks', 'Classic Coffee', 140, NULL, '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 175),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Flat White', 'Hot', 'Drinks', 'Classic Coffee', 140, NULL, '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 176),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Cappuccino', NULL, 'Drinks', 'Classic Coffee', 140, NULL, '[{"name": "Serve", "type": "one", "choices": [{"label": "Hot", "add": 0}, {"label": "Iced", "add": 10}]}, {"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 177),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Cafe Latte', NULL, 'Drinks', 'Classic Coffee', 140, NULL, '[{"name": "Serve", "type": "one", "choices": [{"label": "Hot", "add": 0}, {"label": "Iced", "add": 10}]}, {"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 178),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Butterscotch Latte', NULL, 'Drinks', 'Flavored Coffee', 150, NULL, '[{"name": "Serve", "type": "one", "choices": [{"label": "Hot", "add": 0}, {"label": "Iced", "add": 20}]}, {"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 179),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Caramel Latte', NULL, 'Drinks', 'Flavored Coffee', 150, NULL, '[{"name": "Serve", "type": "one", "choices": [{"label": "Hot", "add": 0}, {"label": "Iced", "add": 20}]}, {"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 180),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Caramel Macchiato', NULL, 'Drinks', 'Flavored Coffee', 150, NULL, '[{"name": "Serve", "type": "one", "choices": [{"label": "Hot", "add": 0}, {"label": "Iced", "add": 20}]}, {"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 181),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Hazelnut Latte', NULL, 'Drinks', 'Flavored Coffee', 150, NULL, '[{"name": "Serve", "type": "one", "choices": [{"label": "Hot", "add": 0}, {"label": "Iced", "add": 20}]}, {"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 182),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Mocha Latte', NULL, 'Drinks', 'Flavored Coffee', 150, NULL, '[{"name": "Serve", "type": "one", "choices": [{"label": "Hot", "add": 0}, {"label": "Iced", "add": 20}]}, {"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 183),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'White Mocha Latte', NULL, 'Drinks', 'Flavored Coffee', 150, NULL, '[{"name": "Serve", "type": "one", "choices": [{"label": "Hot", "add": 0}, {"label": "Iced", "add": 20}]}, {"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 184),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Spanish Latte', NULL, 'Drinks', 'Flavored Coffee', 150, NULL, '[{"name": "Serve", "type": "one", "choices": [{"label": "Hot", "add": 0}, {"label": "Iced", "add": 20}]}, {"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 185),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Vanilla Latte', NULL, 'Drinks', 'Flavored Coffee', 150, NULL, '[{"name": "Serve", "type": "one", "choices": [{"label": "Hot", "add": 0}, {"label": "Iced", "add": 20}]}, {"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 186),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Choco Hazelnut Latte', 'Iced', 'Drinks', 'Flavored Coffee', 170, NULL, '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 187),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Caramel Frappuccino', NULL, 'Drinks', 'Frappuccino', 210, NULL, '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 188),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Salted Caramel Frappuccino', NULL, 'Drinks', 'Frappuccino', 210, NULL, '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 189),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Cookies & Cream Frappuccino', NULL, 'Drinks', 'Frappuccino', 210, NULL, '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 190),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Choco Chip Frappuccino', NULL, 'Drinks', 'Frappuccino', 210, NULL, '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 191),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Mocha Frappuccino', NULL, 'Drinks', 'Frappuccino', 210, NULL, '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 192),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Iced Biscoff Latte', NULL, 'Drinks', 'House Special', 230, NULL, '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 193),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Iced Cloud 9 Overload Latte', NULL, 'Drinks', 'House Special', 200, NULL, '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 194),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Iced Matcha Affogato Latte', NULL, 'Drinks', 'House Special', 270, NULL, '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 195),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Iced Cookies & Cream Latte', NULL, 'Drinks', 'House Special', 200, NULL, '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 196),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Classic Tea', NULL, 'Drinks', 'Brewed Tea', 70, NULL, '[{"name": "Serving", "type": "one", "choices": [{"label": "Cup", "add": 0}, {"label": "Pot", "add": 80}]}]', NULL, 197),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Premium Tea', NULL, 'Drinks', 'Brewed Tea', 150, NULL, '[{"name": "Serving", "type": "one", "choices": [{"label": "Cup", "add": 0}, {"label": "Pot", "add": 100}]}]', NULL, 198),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Fresh Ginger Lemon Tea', NULL, 'Drinks', 'Brewed Tea', 80, NULL, '[{"name": "Serving", "type": "one", "choices": [{"label": "Cup", "add": 0}, {"label": "Pot", "add": 70}]}]', NULL, 199);

INSERT INTO products (merchant_id, brand_shared, name, description, category, subcategory, price, image_url, options, badge, sort_order) VALUES
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Fresh Calamansi Tea', NULL, 'Drinks', 'Brewed Tea', 80, NULL, '[{"name": "Serving", "type": "one", "choices": [{"label": "Cup", "add": 0}, {"label": "Pot", "add": 70}]}]', NULL, 200),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Traditional Hot Chocolate (Sikwate)', NULL, 'Drinks', 'Chocolate', 90, NULL, NULL, NULL, 201),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Steamed Milk Chocolate', NULL, 'Drinks', 'Chocolate', 120, NULL, '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 202),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Iced Milk Chocolate', NULL, 'Drinks', 'Chocolate', 130, NULL, '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 203),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Matcha Latte', NULL, 'Drinks', 'Matcha Madness', 160, NULL, '[{"name": "Serve", "type": "one", "choices": [{"label": "Hot", "add": 0}, {"label": "Iced", "add": 20}]}, {"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 204),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Dirty Matcha Latte', NULL, 'Drinks', 'Matcha Madness', 210, NULL, '[{"name": "Serve", "type": "one", "choices": [{"label": "Hot", "add": 0}, {"label": "Iced", "add": 25}]}, {"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 205),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Matcha Strawberry Latte', 'Iced', 'Drinks', 'Matcha Madness', 185, NULL, '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 206),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Matcha Lava Latte', 'Iced', 'Drinks', 'Matcha Madness', 195, NULL, '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 207),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Matcha Frappuccino', NULL, 'Drinks', 'Matcha Madness', 220, NULL, '[{"name": "Add-ons", "type": "many", "choices": [{"label": "Extra shot of espresso", "add": 50}, {"label": "Soy milk", "add": 40}, {"label": "Almond milk", "add": 60}, {"label": "Oat milk", "add": 60}, {"label": "Flavored syrup", "add": 20}, {"label": "Flavored sauce", "add": 20}, {"label": "Whipped cream", "add": 20}]}]', NULL, 208),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Mango Shake', NULL, 'Drinks', 'Fresh Fruit Shake', 180, NULL, NULL, NULL, 209),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Watermelon Shake', NULL, 'Drinks', 'Fresh Fruit Shake', 180, NULL, NULL, NULL, 210),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Pineapple Shake', NULL, 'Drinks', 'Fresh Fruit Shake', 180, NULL, NULL, NULL, 211),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Coconut Shake', NULL, 'Drinks', 'Fresh Fruit Shake', 180, NULL, NULL, NULL, 212),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Fruit Fusion Shake', NULL, 'Drinks', 'Fresh Fruit Shake', 210, NULL, NULL, NULL, 213),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Chocolate Milkshake', NULL, 'Drinks', 'Milkshake', 180, NULL, NULL, NULL, 214),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Vanilla Milkshake', NULL, 'Drinks', 'Milkshake', 180, NULL, NULL, NULL, 215),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Strawberry Milkshake', NULL, 'Drinks', 'Milkshake', 180, NULL, NULL, NULL, 216),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Blueberry Milkshake', NULL, 'Drinks', 'Milkshake', 180, NULL, NULL, NULL, 217),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Very Berry Milkshake', NULL, 'Drinks', 'Milkshake', 180, NULL, NULL, NULL, 218),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Fresh Mango Yogurt Shake', NULL, 'Drinks', 'Yogurt Shake', 210, NULL, NULL, NULL, 219),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Strawberry Yogurt Shake', NULL, 'Drinks', 'Yogurt Shake', 190, NULL, NULL, NULL, 220),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Blueberry Yogurt Shake', NULL, 'Drinks', 'Yogurt Shake', 190, NULL, NULL, NULL, 221),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Affogato al Caffe', NULL, 'Drinks', 'Affogato', 170, NULL, NULL, NULL, 222),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Affogato Matcha', NULL, 'Drinks', 'Affogato', 170, NULL, NULL, NULL, 223),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Lemonade', NULL, 'Drinks', 'Refreshers', 85, NULL, NULL, NULL, 224);

INSERT INTO products (merchant_id, brand_shared, name, description, category, subcategory, price, image_url, options, badge, sort_order) VALUES
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Cucumber Lemonade', NULL, 'Drinks', 'Refreshers', 75, NULL, NULL, NULL, 225),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Lemon Yakult', NULL, 'Drinks', 'Refreshers', 95, NULL, NULL, NULL, 226),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Iced Lemon Tea Pitcher', 'A pitcher to share.', 'Drinks', 'Pitcher', 250, NULL, NULL, NULL, 227),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Lemonade Pitcher', 'A pitcher to share.', 'Drinks', 'Pitcher', 250, NULL, NULL, NULL, 228),
  ((SELECT id FROM merchants WHERE slug = 'bistro'), 0, 'Cucumber Lemonade Pitcher', 'A pitcher to share.', 'Drinks', 'Pitcher', 250, NULL, NULL, NULL, 229);
-- Jainin's Cafe Port branch (from the back page of the 2026 Bistro menu)
INSERT INTO merchants (slug, name, brand, location, kind, delivery_fee, payment_info, tagline, logo_url)
SELECT 'cafe-port', 'Jainin''s Cafe – Port', 'Jainin''s Cafe', 'Port of Siquijor', 'shop', 50, 'GCash: (set in dashboard)',
       'Coffee, comfort food and island sunsets', '/brand/jainins-cafe-256.png'
WHERE NOT EXISTS (SELECT 1 FROM merchants WHERE slug = 'cafe-port');

-- Addresses as printed on the menu
UPDATE merchants SET address = 'Poblacion, Siquijor, Siquijor' WHERE slug = 'cafe-siquijor';
UPDATE merchants SET address = 'Solangon, San Juan, Siquijor' WHERE slug = 'cafe-sanjuan';
UPDATE merchants SET address = 'Port of Siquijor, Siquijor' WHERE slug = 'cafe-port';
UPDATE merchants SET address = 'Pangi, Siquijor, Siquijor' WHERE slug = 'cakes-pangi';
UPDATE merchants SET address = 'Prince Hypermart, Upper Poblacion, Larena' WHERE slug = 'cakes-larena';
UPDATE merchants SET address = 'Poblacion, Siquijor, Siquijor' WHERE slug = 'bistro';

-- Lechon belly: weekends from 11am (as printed)
UPDATE products SET schedule = '{"days":[0,6],"from":"11:00","to":null}' WHERE name = 'Lechon Belly' AND category = 'Jainin''s Special';

-- Bistro drinks are also sold at all three cafes
INSERT OR IGNORE INTO product_outlets (product_id, merchant_id)
SELECT p.id, m.id FROM products p, merchants m
WHERE p.category = 'Drinks' AND p.merchant_id = (SELECT id FROM merchants WHERE slug = 'bistro')
  AND m.slug IN ('cafe-siquijor', 'cafe-sanjuan', 'cafe-port');

-- Specialty cakes: every shop except the flower shop, now including Port
INSERT OR IGNORE INTO product_outlets (product_id, merchant_id)
SELECT p.id, m.id FROM products p, merchants m
WHERE p.category = 'Specialty Cakes' AND m.slug = 'cafe-port';

-- Cafe menu 2026: Siquijor and the Bistro share one menu, drinks move to the Cafe,
-- group table reservations at the Bistro (10+ guests, 11 AM to 9 PM)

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

-- 0010 payment details
UPDATE merchants SET gcash_number = '0906-562-6018', gcash_name = 'Josephine Chan', qr_url = '/pay/qrph-jainins.webp';
UPDATE merchants SET payment_info = NULL WHERE payment_info LIKE '%(set in dashboard)%';

-- 0011 central payments
INSERT INTO settings (key, value) VALUES ('payments', '{"enabled": {"gcash": true, "qrph": true, "bank": false, "cod": true, "pay_at_branch": true}, "gcash_number": "0906-562-6018", "gcash_name": "Josephine Chan", "qr_url": "/pay/qrph-jainins.png", "qr_name": "JAININS CAKES SIQUIJOR Q1", "bank_info": ""}');
