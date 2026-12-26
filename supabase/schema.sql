-- 2027: run this once in the Supabase SQL editor. Safe to run again.

create sequence if not exists public.records_seq;

create table if not exists public.records (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null,
  type text not null,
  data jsonb not null default '{}'::jsonb,
  stamps jsonb not null default '{}'::jsonb,
  seq bigint not null default nextval('public.records_seq'),
  primary key (user_id, id)
);
create index if not exists records_seq_idx on public.records (user_id, seq);

create table if not exists public.secrets (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  ciphertext text not null,
  primary key (user_id, name)
);

create table if not exists public.app_config (
  id boolean primary key default true check (id),
  owner uuid,
  invites_on boolean not null default false
);
insert into public.app_config (id) values (true) on conflict do nothing;

create table if not exists public.invites (email text primary key);

alter table public.records enable row level security;
alter table public.secrets enable row level security;
alter table public.app_config enable row level security;
alter table public.invites enable row level security;

drop policy if exists "own records" on public.records;
create policy "own records" on public.records for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "own secrets" on public.secrets;
create policy "own secrets" on public.secrets for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- app_config and invites have no policies: only the functions below can touch them.

grant usage on sequence public.records_seq to authenticated;
grant select, insert, update, delete on public.records, public.secrets to authenticated;
revoke all on public.app_config, public.invites from anon, authenticated;

-- Merge changes field by field: the newest edit of each field wins. Idempotent.
create or replace function public.push_records(changes jsonb) returns bigint
language plpgsql security invoker set search_path = public as $$
declare
  c jsonb; cur public.records%rowtype; k text; d jsonb; s jsonb; changed boolean; n bigint := 0;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  -- one push at a time per user, so seq order equals commit order
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  for c in select * from jsonb_array_elements(changes) loop
    select * into cur from public.records where user_id = auth.uid() and id = c->>'id';
    if not found then
      insert into public.records (id, type, data, stamps)
      values (c->>'id', c->>'type', c->'data', c->'stamps');
      n := n + 1;
    else
      d := cur.data; s := cur.stamps; changed := false;
      for k in select jsonb_object_keys(c->'stamps') loop
        if (c->'stamps'->>k)::numeric > coalesce((s->>k)::numeric, 0) then
          d := jsonb_set(d, array[k], coalesce(c->'data'->k, 'null'::jsonb), true);
          s := jsonb_set(s, array[k], c->'stamps'->k, true);
          changed := true;
        end if;
      end loop;
      if changed then
        update public.records set data = d, stamps = s, seq = nextval('public.records_seq')
        where user_id = auth.uid() and id = cur.id;
        n := n + 1;
      end if;
    end if;
  end loop;
  return n;
end $$;

create or replace function public.pull_records(after bigint, page int default 200) returns setof public.records
language sql stable security invoker set search_path = public as $$
  select * from public.records where user_id = auth.uid() and seq > after order by seq limit least(page, 500);
$$;

create or replace function public.set_secret(secret_name text, secret_value text) returns void
language plpgsql security invoker set search_path = public as $$
begin
  if secret_value is null or secret_value = '' then
    delete from public.secrets where user_id = auth.uid() and name = secret_name;
  else
    insert into public.secrets (name, ciphertext) values (secret_name, secret_value)
    on conflict (user_id, name) do update set ciphertext = excluded.ciphertext;
  end if;
end $$;

create or replace function public.get_secret(secret_name text) returns text
language sql stable security invoker set search_path = public as $$
  select ciphertext from public.secrets where user_id = auth.uid() and name = secret_name;
$$;

-- Sign-ups: the first account becomes the owner. After that only invited emails, and only while invites are on.
create or replace function public.guard_signup() returns trigger
language plpgsql security definer set search_path = public as $$
declare cfg public.app_config%rowtype;
begin
  select * into cfg from public.app_config where id for update;
  if cfg.owner is null or not exists (select 1 from auth.users where id = cfg.owner) then
    update public.app_config set owner = new.id where id;
    return new;
  end if;
  if cfg.invites_on and exists (select 1 from public.invites where email = lower(new.email)) then
    return new;
  end if;
  raise exception 'Sign-ups are off.';
end $$;

drop trigger if exists guard_signup on auth.users;
create trigger guard_signup after insert on auth.users for each row execute function public.guard_signup();

create or replace function public.get_invites() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when c.owner = auth.uid() then jsonb_build_object(
    'owner', true, 'on', c.invites_on,
    'emails', coalesce((select jsonb_agg(email order by email) from public.invites), '[]'::jsonb))
  else jsonb_build_object('owner', false) end
  from public.app_config c where c.id;
$$;

create or replace function public.set_invites(enabled boolean, emails jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.app_config where owner = auth.uid()) then raise exception 'Owner only.'; end if;
  update public.app_config set invites_on = enabled where id;
  delete from public.invites where true;
  insert into public.invites (email) select distinct lower(trim(e)) from jsonb_array_elements_text(emails) e where trim(e) <> '';
end $$;

revoke execute on function public.push_records(jsonb), public.pull_records(bigint, int), public.set_secret(text, text),
  public.get_secret(text), public.get_invites(), public.set_invites(boolean, jsonb) from public, anon;
grant execute on function public.push_records(jsonb), public.pull_records(bigint, int), public.set_secret(text, text),
  public.get_secret(text), public.get_invites(), public.set_invites(boolean, jsonb) to authenticated;
