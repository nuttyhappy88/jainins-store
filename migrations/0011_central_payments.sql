-- Central payments: one GCash / QR Ph / bank account for every shop, and payment types the admin can switch on or off
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
INSERT INTO settings (key, value) VALUES ('payments', '{"enabled": {"gcash": true, "qrph": true, "bank": false, "cod": true, "pay_at_branch": true}, "gcash_number": "0906-562-6018", "gcash_name": "Josephine Chan", "qr_url": "/pay/qrph-jainins.png", "qr_name": "JAININS CAKES SIQUIJOR Q1", "bank_info": ""}');
