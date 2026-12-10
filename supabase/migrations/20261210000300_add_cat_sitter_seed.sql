-- Adds a second, cat-focused provider to the dev seed data, so the demo
-- search results show more than one kind of caretaker (dog walker +
-- cat sitter). Additive and idempotent (on conflict do nothing), same
-- pattern as 20261210000100_fix_seed_uuids.sql.

create extension if not exists pgcrypto;

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token
)
select
  coalesce((select instance_id from auth.users limit 1), '00000000-0000-0000-0000-000000000000'),
  u.id, 'authenticated', 'authenticated', u.email,
  crypt('Password123!', gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb, u.meta, now(), now(), '', ''
from (values
  ('55555555-5555-4555-8555-555555555555'::uuid, 'provider.liisa@example.test',
    '{"first_name":"Liisa","last_name":"Mets","role":"caretaker"}'::jsonb)
) as u(id, email, meta)
on conflict (id) do nothing;

insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
select u.id, u.id, jsonb_build_object('sub', u.id::text, 'email', u.email), 'email', u.id::text, now(), now(), now()
from (values
  ('55555555-5555-4555-8555-555555555555'::uuid, 'provider.liisa@example.test')
) as u(id, email)
on conflict (id) do nothing;

insert into provider_profiles (user_id, bio, latitude, longitude, location_label, service_radius_km) values
  ('55555555-5555-4555-8555-555555555555',
    'Cat sitter — calm, quiet visits for shy and indoor-only cats. 3 years experience in Tallinn.',
    59.4297, 24.7458, 'Tallinn', 8)
on conflict (user_id) do nothing;

insert into services (id, provider_id, service_type, description, price, duration_minutes, max_animals) values
  ('bbbbbbbb-0000-4000-8000-000000000004', '55555555-5555-4555-8555-555555555555',
    'pet_sitting', 'In-home cat sitting visit: feeding, litter box, playtime.', 18, 60, 2)
on conflict (id) do nothing;

insert into service_animal_categories (service_id, category_id)
select 'bbbbbbbb-0000-4000-8000-000000000004'::uuid, id from animal_categories where name = 'cat'
on conflict do nothing;

insert into availability (id, provider_id, start_time, end_time) values
  ('cccccccc-0000-4000-8000-000000000004', '55555555-5555-4555-8555-555555555555',
    now() + interval '1 day', now() + interval '1 day 3 hours'),
  ('cccccccc-0000-4000-8000-000000000005', '55555555-5555-4555-8555-555555555555',
    now() + interval '2 days', now() + interval '2 days 3 hours')
on conflict (id) do nothing;
