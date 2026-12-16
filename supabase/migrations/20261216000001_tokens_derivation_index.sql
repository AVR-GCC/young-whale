CREATE SEQUENCE tokens_derivation_index_seq
  AS INTEGER
  MINVALUE 1
  MAXVALUE 2147483647
  START WITH 1
  NO CYCLE;

ALTER TABLE tokens
  ADD COLUMN index INTEGER;

UPDATE tokens
SET index = NEXTVAL('tokens_derivation_index_seq')
WHERE index IS NULL;

ALTER TABLE tokens
  ALTER COLUMN index SET DEFAULT NEXTVAL('tokens_derivation_index_seq'),
  ALTER COLUMN index SET NOT NULL,
  ADD CONSTRAINT tokens_index_check CHECK (index >= 1),
  ADD CONSTRAINT tokens_index_unique UNIQUE (index);

ALTER SEQUENCE tokens_derivation_index_seq OWNED BY tokens.index;
