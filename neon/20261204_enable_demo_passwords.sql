BEGIN;

SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';

ALTER TABLE public.b2_register
  ADD COLUMN neon_demo_password_enabled boolean NOT NULL DEFAULT false;

COMMIT;
