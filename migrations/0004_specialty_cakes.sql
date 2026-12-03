-- Items sold at shops outside their own brand
CREATE TABLE IF NOT EXISTS product_outlets (
  product_id  INTEGER NOT NULL REFERENCES products(id),
  merchant_id INTEGER NOT NULL REFERENCES merchants(id),
  PRIMARY KEY (product_id, merchant_id)
);

-- Specialty cakes (from the "Specialty Cakes · All Occasions" menu).
-- Owned by Jainin's Cakes & Pastries (shared by Pangi and Larena), also sold at both cafes and the Bistro.
-- (applied once; D1 limits compound selects, so this is a plain multi-row insert)
INSERT INTO products (merchant_id, brand_shared, name, description, category, price, image_url)
VALUES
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
  ((SELECT id FROM merchants WHERE slug = 'cakes-pangi'), 1, 'Blueberry Cheesecake', 'Cheesecake topped with blueberry', 'Specialty Cakes', 1400, '/menu/cake-cheesecake.jpg');

INSERT OR IGNORE INTO product_outlets (product_id, merchant_id)
SELECT p.id, m.id FROM products p, merchants m
WHERE p.category = 'Specialty Cakes' AND m.slug IN ('cafe-siquijor', 'cafe-sanjuan', 'bistro');

-- the earlier sample cake is replaced by the real menu
UPDATE products SET available = 0 WHERE name = 'Chocolate Moist Cake (8")';
