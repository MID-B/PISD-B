BEGIN;

SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';

ALTER TABLE public.b2_register
  ADD COLUMN neon_auth_user_id uuid,
  ADD CONSTRAINT b2_register_neon_auth_user_id_key UNIQUE (neon_auth_user_id),
  ADD CONSTRAINT b2_register_neon_auth_user_id_fkey
    FOREIGN KEY (neon_auth_user_id) REFERENCES neon_auth."user" (id)
    ON DELETE SET NULL;

COMMIT;
