ALTER TABLE promotions
  ADD COLUMN contact_email TEXT,
  ALTER COLUMN invoice_id DROP NOT NULL,
  ALTER COLUMN currency SET DEFAULT 'USDT';

UPDATE promotions
SET currency = 'USDT'
WHERE payment_status = 'pending';

ALTER TABLE promotions DROP CONSTRAINT IF EXISTS promotions_type_check;

ALTER TABLE promotions
  ADD CONSTRAINT promotions_type_check
  CHECK (type IN ('pin', 'pin-highlight')) NOT VALID;

ALTER TABLE promotions DROP CONSTRAINT IF EXISTS promotions_payment_status_check;

ALTER TABLE promotions
  ADD CONSTRAINT promotions_payment_status_check
  CHECK (payment_status IN ('pending', 'confirmed', 'failed', 'collected'));

DROP POLICY IF EXISTS "public can read active promotions" ON promotions;

CREATE POLICY "public can read active promotions"
ON promotions FOR SELECT
USING (
  is_active = true
  AND payment_status IN ('confirmed', 'collected')
);
