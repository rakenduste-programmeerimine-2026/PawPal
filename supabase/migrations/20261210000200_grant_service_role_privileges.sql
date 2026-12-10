-- The project was created with "grant API access to new tables
-- automatically" turned off. That setting turned out to affect not only
-- anon/authenticated (handled in 20261205000300_grant_base_table_privileges)
-- but also service_role: it never received any privileges at all on most
-- tables (only the Postgres defaults REFERENCES/TRIGGER/TRUNCATE).
--
-- service_role is the backend's own trusted client (supabase.admin in
-- server/src/lib/supabase.js) and bypasses RLS by design (bypassrls role
-- attribute) — business rules are enforced in application code or in
-- SECURITY DEFINER functions, not by restricting service_role's grants. It
-- should simply have full access to every table.
--
-- This was invisible in the local PGlite test suite, whose stub grants
-- service_role ALL on tables by default (see server/tests/sql/harness.js),
-- and invisible in RPC-based flows (create_booking, search_providers, ...)
-- because SECURITY DEFINER functions run with the function owner's
-- privileges, not the caller's — only found by actually exercising a route
-- that queries a table directly with the admin client (GET /me).

grant select, insert, update, delete on
  profiles,
  pets,
  provider_profiles,
  animal_categories,
  services,
  service_animal_categories,
  availability,
  bookings,
  booking_pets,
  reviews,
  messages
to service_role;

-- Keeps this true for any table added later, without a repeat of this bug.
alter default privileges in schema public
  grant select, insert, update, delete on tables to service_role;
