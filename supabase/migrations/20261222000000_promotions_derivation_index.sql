-- Allow promotions to exist before their token is created.
ALTER TABLE promotions
  ALTER COLUMN token_id DROP NOT NULL;

-- Reserve a derivation index for each promotion from the token index sequence.
ALTER TABLE promotions
  ADD COLUMN index INTEGER;

UPDATE promotions p
SET index = t.index
FROM tokens t
WHERE p.token_id = t.id
  AND p.index IS NULL;

UPDATE promotions
SET index = NEXTVAL('tokens_derivation_index_seq')
WHERE index IS NULL;

ALTER TABLE promotions
  ALTER COLUMN index SET DEFAULT NEXTVAL('tokens_derivation_index_seq'),
  ALTER COLUMN index SET NOT NULL,
  ADD CONSTRAINT promotions_index_check CHECK (index >= 1);

CREATE INDEX idx_promotions_index ON promotions(index);
