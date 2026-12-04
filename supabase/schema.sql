-- ShuffleX room persistence.
-- The entire Room object (players, engine state, version) lives in `data`;
-- `code` is duplicated as a column so lookups and uniqueness are simple.

create table if not exists public.rooms (
  code text primary key,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Keep the column in sync with the timestamp stored inside `data`.
create or replace function public.set_rooms_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists rooms_set_updated_at on public.rooms;
create trigger rooms_set_updated_at
  before update on public.rooms
  for each row execute function public.set_rooms_updated_at();

alter table public.rooms enable row level security;

-- Permissive policies for this mini-project (no auth accounts yet).
drop policy if exists "rooms read" on public.rooms;
create policy "rooms read" on public.rooms
  for select to anon, authenticated using (true);

drop policy if exists "rooms create" on public.rooms;
create policy "rooms create" on public.rooms
  for insert to anon, authenticated with check (true);

drop policy if exists "rooms update" on public.rooms;
create policy "rooms update" on public.rooms
  for update to anon, authenticated using (true) with check (true);

drop policy if exists "rooms delete" on public.rooms;
create policy "rooms delete" on public.rooms
  for delete to anon, authenticated using (true);

-- Realtime Postgres changes are optional; gameplay itself does NOT rely on
-- table changes. Moves and state are pushed over Realtime Broadcast channels
-- named `room:<code>` using the event `room_event`. Subscribe with
-- supabase.channel('room:' + code).on('broadcast', { event: 'room_event' }, ...).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'rooms'
  ) then
    alter publication supabase_realtime add table public.rooms;
  end if;
end $$;
