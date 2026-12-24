create table public.doorway_venues (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid()
);
create index doorway_owner on public.doorway_venues(owner_id);
create table public.doorway_tickets (
  venue_id uuid primary key references public.doorway_venues(id),
  token_hash bytea unique not null check (octet_length(token_hash) = 32),
  revision integer not null check (revision > 0),
  snapshot jsonb check (snapshot is null or (jsonb_typeof(snapshot) = 'object' and pg_column_size(snapshot) <= 65536)),
  updated_at timestamptz not null default statement_timestamp()
);
create table public.doorway_publications (
  venue_id uuid not null references public.doorway_venues(id),
  revision integer not null,
  snapshot jsonb,
  updated_at timestamptz not null,
  primary key (venue_id, revision)
);

alter table public.doorway_venues enable row level security;
alter table public.doorway_tickets enable row level security;
alter table public.doorway_publications enable row level security;
revoke all on public.doorway_venues, public.doorway_tickets, public.doorway_publications from public, anon, authenticated;

create policy venue_owner on public.doorway_venues for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy ticket_owner on public.doorway_tickets for all to authenticated
  using (venue_id in (select id from public.doorway_venues))
  with check (venue_id in (select id from public.doorway_venues));
create policy publication_owner on public.doorway_publications for all to authenticated
  using (venue_id in (select id from public.doorway_venues))
  with check (venue_id in (select id from public.doorway_venues));
create policy ticket_capability on public.doorway_tickets for select to anon, authenticated
  using (token_hash = decode(nullif(current_setting('doorway.ticket_hash', true), ''), 'hex'));
grant select, insert on public.doorway_venues to authenticated;
grant select, insert, update on public.doorway_tickets to authenticated;
grant select, insert on public.doorway_publications to authenticated;
grant select (token_hash, revision, snapshot, updated_at) on public.doorway_tickets to anon;

-- SECURITY INVOKER: RLS checks the current caller on both functions.
-- The capability is passed in a POST body, not a REST filter or URL.
create function public.doorway_guest(p_token text)
returns table (revision integer, snapshot jsonb, updated_at timestamptz)
language plpgsql volatile security invoker set search_path = '' as $$
declare h bytea;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return; end if;
  h := sha256(convert_to(p_token, 'UTF8'));
  perform set_config('doorway.ticket_hash', encode(h, 'hex'), true);
  return query select t.revision, t.snapshot, t.updated_at
    from public.doorway_tickets t where t.token_hash = h;
  perform set_config('doorway.ticket_hash', '', true);
end;
$$;
revoke all on function public.doorway_guest(text) from public, anon, authenticated;
grant execute on function public.doorway_guest(text) to anon, authenticated;

create function public.doorway_apply(p_venue uuid, p_token text, p_expected integer, p_snapshot jsonb)
returns table (venue uuid, revision integer, updated_at timestamptz)
language plpgsql volatile security invoker set search_path = '' as $$
declare v uuid := p_venue;
t public.doorway_tickets;
begin
  if auth.uid() is null or p_expected is null then
    raise insufficient_privilege;
  end if;
  if v is null then
    if p_expected <> 0 or p_snapshot is null or p_token is null or p_token !~ '^[0-9a-f]{64}$' then
      raise invalid_parameter_value;
    end if;
    insert into public.doorway_venues default values returning id into v;
    insert into public.doorway_tickets (venue_id, token_hash, revision, snapshot)
      values (v, sha256(convert_to(p_token, 'UTF8')), 1, p_snapshot) returning * into t;
  else
    update public.doorway_tickets as existing
      set revision = existing.revision + 1, snapshot = p_snapshot, updated_at = statement_timestamp()
      where existing.venue_id = v and existing.revision = p_expected and existing.snapshot is not null
      returning * into t;
    if not found then raise serialization_failure using message = 'No matching current publication'; end if;
  end if;
  insert into public.doorway_publications values (v, t.revision, t.snapshot, t.updated_at);
  return query select v, t.revision, t.updated_at;
end;
$$;
revoke all on function public.doorway_apply(uuid,text,integer,jsonb) from public, anon, authenticated;
grant execute on function public.doorway_apply(uuid,text,integer,jsonb) to authenticated;
