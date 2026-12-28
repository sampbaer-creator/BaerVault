-- Additive planner properties preserve the original entry schema and RLS.
alter table public.planner_items add column metadata jsonb not null default '{}'::jsonb
  check (jsonb_typeof(metadata)='object' and length(metadata::text)<=32000);
grant update(metadata) on public.planner_items to authenticated;
create index planner_org_day_idx on public.planner_items(org_id, day, kind);
-- A create-only category command preserves any existing plan.
create or replace function public.commit_assistant_batch(p_batch uuid,p_rows jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
  org text:=public.current_clerk_org_id();
  actor text:=auth.jwt()->>'sub';
  household uuid;
  row_data jsonb;
  kind text;
  title text;
  category text;
  money numeric;
  entry_day date;
  month_id uuid;
  category_id uuid;
  accepted uuid;
  fingerprint text:=md5(p_rows::text);
begin
  if nullif(org,'') is null or nullif(actor,'') is null or p_batch is null
     or jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 12
     or length(p_rows::text)>110000 then raise exception 'Invalid batch' using errcode='22023'; end if;
  select id into household from public.households where clerk_org_id=org;
  if household is null then raise exception 'Missing household' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(household::text,0));
  insert into public.assistant_receipts(org_id,owner_id,batch_id,payload_hash) values(org,actor,p_batch,fingerprint)
    on conflict do nothing returning batch_id into accepted;
  if accepted is null then
    if exists(select 1 from public.assistant_receipts where org_id=org and owner_id=actor and batch_id=p_batch and payload_hash=fingerprint) then return true; end if;
    raise exception 'Batch already used' using errcode='22023';
  end if;
  for row_data in select value from jsonb_array_elements(p_rows) loop
    kind:=row_data->>'kind'; title:=btrim(row_data->>'title'); category:=btrim(row_data->>'category');
    entry_day:=(row_data->>'day')::date; money:=(row_data->>'amount')::numeric;
    if title is null or length(title) not between 1 and 160 or entry_day is null or entry_day not between date '2000-01-01' and date '2200-12-31'
       or money is null or money not between 0 and 999999999 or money<>round(money,2) then raise exception 'Invalid entry' using errcode='22023'; end if;
    if row_data->>'operation' in ('move','complete','archive','restore') then
      update public.planner_items p set
        day=case when row_data->>'operation'='move' then entry_day else p.day end,
        checks=case when row_data->>'operation'='complete' and not entry_day=any(p.checks) then array_append(p.checks,entry_day) else p.checks end,
        metadata=case when row_data->>'operation' in ('archive','restore') then jsonb_set(p.metadata,'{archived}',to_jsonb(row_data->>'operation'='archive')) else p.metadata end,
        version=p.version+1
      where p.org_id=org and p.id=(row_data->>'targetId')::uuid and p.version=(row_data->>'targetVersion')::integer
        and p.kind=(row_data->>'kind') and (row_data->>'operation'<>'move' or p.cadence='Once');
      if not found then raise exception 'Entry changed or unavailable' using errcode='40001'; end if;
    elsif kind in ('Expense','Budget','Category') then
      if category is null or length(category) not between 1 and 80 then raise exception 'Missing category' using errcode='22023'; end if;
      select budget_month_id into month_id from public.get_or_create_budget_month(household,extract(year from entry_day)::integer,extract(month from entry_day)::integer);
      select id into category_id from public.budget_categories where household_id=household and budget_month_id=month_id and lower(name)=lower(category) order by sort_order,id limit 1;
      if category_id is null then
        insert into public.budget_categories(household_id,budget_month_id,name,planned_amount,sort_order) values(household,month_id,category,0,999) returning id into category_id;
      end if;
      if kind='Budget' then update public.budget_categories set planned_amount=money where id=category_id and household_id=household;
      elsif kind='Expense' then
        if money<=0 then raise exception 'Invalid expense' using errcode='22023'; end if;
        insert into public.budget_entries(household_id,budget_category_id,description,amount,entry_date,created_by_clerk_user_id)
          values(household,category_id,title,money,entry_day,actor);
      end if;
    elsif kind='Income' then
      if money<=0 then raise exception 'Invalid income' using errcode='22023'; end if;
      insert into public.income_entries(household_id,description,amount,income_date,owner_label)
        values(household,title,money,entry_day,'Household');
    elsif kind in ('Task','Event','Work','Habit','Care','Supplement','Workout','Meal','Grocery','Note','Vision') then
      insert into public.planner_items(id,org_id,owner_id,kind,title,detail,day,clock,cadence)
        values(gen_random_uuid(),org,actor,kind,title,row_data->>'detail',entry_day,row_data->>'clock',row_data->>'cadence');
    else raise exception 'Unknown entry kind' using errcode='22023'; end if;
  end loop;
  return true;
end; $$;
revoke all on function public.commit_assistant_batch(uuid,jsonb) from public,anon;
grant execute on function public.commit_assistant_batch(uuid,jsonb) to authenticated;
