-- Meals and shopping are household records. All other planner entries are personal.
create table public.planner_items (
  id uuid primary key,
  org_id text not null check (length(btrim(org_id)) > 0),
  owner_id text not null,
  kind text not null check (kind in ('Task','Event','Work','Habit','Care','Supplement','Workout','Meal','Grocery','Note','Vision')),
  title text not null check (length(btrim(title)) between 1 and 160),
  detail text not null default '' check (length(detail)<=8000),
  day date not null,
  clock text not null default '' check (clock = '' or clock ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  cadence text not null check (cadence in ('Once','Daily','Weekdays','Weekly')),
  checks date[] not null default '{}',
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now()
);
create index planner_org_idx on public.planner_items(org_id, created_at, id);
alter table public.planner_items enable row level security;
revoke all on public.planner_items from public, anon, authenticated;
grant select, insert, delete on public.planner_items to authenticated;
grant update(title, detail, day, clock, cadence, checks, version) on public.planner_items to authenticated;

create policy planner_scope on public.planner_items as restrictive for all to authenticated
  using (org_id = coalesce(auth.jwt()->>'org_id',auth.jwt()->'o'->>'id')
    and nullif(auth.jwt()->>'sub','') is not null
    and (owner_id = auth.jwt()->>'sub' or kind in ('Meal','Grocery')));
create policy planner_read on public.planner_items for select to authenticated using (true);
create policy planner_create on public.planner_items for insert to authenticated
  with check (owner_id = auth.jwt()->>'sub' and version = 1);
create policy planner_edit on public.planner_items for update to authenticated using (true);
create policy planner_remove on public.planner_items for delete to authenticated using (true);
