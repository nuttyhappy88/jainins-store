
-- Jainin's Cafe logo (served from /brand)
UPDATE merchants SET logo_url = '/brand/jainins-cafe-256.png' WHERE slug IN ('cafe-siquijor', 'cafe-sanjuan');
UPDATE merchants SET logo_url = '/brand/jainins-cakes-256.png' WHERE slug IN ('cakes-pangi', 'cakes-larena');
UPDATE merchants SET logo_url = '/brand/jainins-bistro-256.png' WHERE slug = 'bistro';
UPDATE merchants SET logo_url = '/brand/belle-blooms-256.png', name = 'Belle & Blooms Flower Shop', brand = 'Belle & Blooms' WHERE slug = 'belle-bloom';
