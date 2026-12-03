-- Opening hours, delivery areas, addresses, item schedules, payment channel
ALTER TABLE merchants ADD COLUMN address TEXT;
ALTER TABLE merchants ADD COLUMN hours_json TEXT;
ALTER TABLE merchants ADD COLUMN delivery_zones TEXT;
ALTER TABLE products ADD COLUMN schedule TEXT;
ALTER TABLE orders ADD COLUMN delivery_area TEXT;
ALTER TABLE orders ADD COLUMN payment_channel TEXT;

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
