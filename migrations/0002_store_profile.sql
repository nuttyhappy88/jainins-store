-- Store profile fields shown on each merchant's storefront
ALTER TABLE merchants ADD COLUMN tagline TEXT;
ALTER TABLE merchants ADD COLUMN hours TEXT;
ALTER TABLE merchants ADD COLUMN cover_url TEXT;
ALTER TABLE merchants ADD COLUMN logo_url TEXT;

UPDATE merchants SET tagline = 'Coffee, comfort food and island sunsets', hours = 'Daily 7:00 AM – 9:00 PM' WHERE slug IN ('cafe-siquijor', 'cafe-sanjuan');
UPDATE merchants SET tagline = 'Freshly baked cakes, breads and pastries', hours = 'Daily 6:00 AM – 8:00 PM' WHERE slug IN ('cakes-pangi', 'cakes-larena');
UPDATE merchants SET tagline = 'Food trays, catering and events', hours = 'Daily 10:00 AM – 9:00 PM' WHERE slug = 'bistro';
UPDATE merchants SET tagline = 'Bouquets and arrangements for every occasion', hours = 'Mon–Sat 8:00 AM – 6:00 PM' WHERE slug = 'belle-bloom';
