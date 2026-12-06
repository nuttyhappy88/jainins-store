-- Structured payment details per shop: GCash number/name (with a copy button) and a QR Ph code image
ALTER TABLE merchants ADD COLUMN gcash_number TEXT;
ALTER TABLE merchants ADD COLUMN gcash_name TEXT;
ALTER TABLE merchants ADD COLUMN qr_url TEXT;
UPDATE merchants SET gcash_number = '0906-562-6018', gcash_name = 'Josephine Chan', qr_url = '/pay/qrph-jainins.webp';
UPDATE merchants SET payment_info = NULL WHERE payment_info LIKE '%(set in dashboard)%';
