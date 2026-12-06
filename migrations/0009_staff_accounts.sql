-- Super admin flag and multi-shop staff logins
ALTER TABLE staff ADD COLUMN is_owner INTEGER NOT NULL DEFAULT 0;
CREATE TABLE staff_shops (
  staff_id INTEGER NOT NULL REFERENCES staff(id),
  merchant_id INTEGER NOT NULL REFERENCES merchants(id),
  PRIMARY KEY (staff_id, merchant_id)
);
-- the account made at first-run setup is the super admin
UPDATE staff SET is_owner = 1 WHERE id = (SELECT MIN(id) FROM staff WHERE role = 'admin');
