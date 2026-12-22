ALTER TABLE promotions DROP CONSTRAINT IF EXISTS promotions_type_check;

ALTER TABLE promotions
  ADD CONSTRAINT promotions_type_check
  CHECK (type IN ('pin', 'pin-highlight', 'tip')) NOT VALID;
