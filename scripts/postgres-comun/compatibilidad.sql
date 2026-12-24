-- * Imita, en un Postgres común, lo que las migraciones usan de Supabase: así se sabe que la base no queda amarrada.
-- ! Solo para la prueba (scripts/postgres-comun/probar.sh). Para usarla de verdad faltan un programador que corra
-- ! cron.job, algo que envíe la cola de net y guardar cifrados los secretos (ver docs/aws-amplify.md).

create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; create role supabase_auth_admin nologin;
create schema extensions; create schema auth; create schema storage; create schema cron; create schema net; create schema vault;
grant usage on schema public, extensions, auth, storage to anon, authenticated, service_role;
create extension pgcrypto with schema extensions; create extension "uuid-ossp" with schema extensions;
-- * Identidad: la app pone request.jwt.claims en cada transacción.
create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), auth.jwt() ->> 'sub')::uuid $$;
create function auth.role() returns text language sql stable as $$ select auth.jwt() ->> 'role' $$;
create type auth.factor_type as enum ('totp','webauthn','phone'); create type auth.factor_status as enum ('unverified','verified');
create table auth.users (instance_id uuid, id uuid primary key, aud varchar, role varchar, email varchar unique, encrypted_password varchar, email_confirmed_at timestamptz, last_sign_in_at timestamptz, raw_app_meta_data jsonb, raw_user_meta_data jsonb, created_at timestamptz default now(), updated_at timestamptz default now(), confirmation_token varchar, recovery_token varchar, email_change_token_new varchar, email_change varchar);
create table auth.mfa_factors (id uuid primary key, user_id uuid not null references auth.users on delete cascade, friendly_name text, factor_type auth.factor_type not null, status auth.factor_status not null, created_at timestamptz not null, updated_at timestamptz not null, secret text);
create table auth.webauthn_credentials (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, credential_id bytea not null, public_key bytea not null, created_at timestamptz not null default now(), last_used_at timestamptz);
-- * Archivos: solo el registro y sus permisos; los bytes van en S3.
create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[], created_at timestamptz default now());
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets, name text, owner uuid, owner_id text, created_at timestamptz default now(), updated_at timestamptz default now(), last_accessed_at timestamptz default now(), metadata jsonb, unique (bucket_id, name));
alter table storage.objects enable row level security; alter table storage.buckets enable row level security;
grant all on storage.objects, storage.buckets to anon, authenticated, service_role;
create function storage.foldername(name text) returns text[] language sql immutable parallel safe as $$ select (string_to_array(name, '/'))[1 : array_length(string_to_array(name, '/'), 1) - 1] $$;
-- * Tareas: se anotan; quien las corre es un programador externo.
create table cron.job (jobid bigserial primary key, jobname text unique, schedule text not null, command text not null);
create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as $$ insert into cron.job (jobname, schedule, command) values ($1,$2,$3) on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid $$;
-- * Llamadas HTTP: a una cola.
create table net.http_request_queue (id bigserial, method text, url text, headers jsonb, body bytea, timeout_milliseconds integer);
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000) returns bigint language sql as $$ insert into net.http_request_queue (method, url, headers, body, timeout_milliseconds) values ('POST', url, headers, convert_to(body::text,'utf8'), timeout_milliseconds) returning id $$;
-- * Secretos: solo para la prueba, sin cifrar.
create table vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, secret text);
create view vault.decrypted_secrets as select id, name, secret as decrypted_secret from vault.secrets;
create function vault.create_secret(s text, n text) returns uuid language sql as $$ insert into vault.secrets (secret, name) values (s, n) returning id $$;
-- * Los mismos permisos de partida que da Supabase: las migraciones revocan lo que sobra.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
