-- Batches are atomic and retry safe. Financial rows use the existing ledger and RLS.
create table public.assistant_receipts(
  org_id text not null, owner_id text not null, batch_id uuid not null,
  payload_hash text not null, created_at timestamptz not null default now(),
  primary key(org_id,owner_id,batch_id)
);
alter table public.assistant_receipts enable row level security;
revoke all on public.assistant_receipts from public, anon, authenticated;
grant select, insert on public.assistant_receipts to authenticated;
create policy assistant_receipt_owner on public.assistant_receipts for all to authenticated
  using (org_id=public.current_clerk_org_id() and owner_id=auth.jwt()->>'sub')
  with check (org_id=public.current_clerk_org_id() and owner_id=auth.jwt()->>'sub');

create function public.commit_assistant_batch(p_batch uuid,p_rows jsonb)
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
    if kind in ('Expense','Budget') then
      if category is null or length(category) not between 1 and 80 then raise exception 'Missing category' using errcode='22023'; end if;
      select budget_month_id into month_id from public.get_or_create_budget_month(household,extract(year from entry_day)::integer,extract(month from entry_day)::integer);
      select id into category_id from public.budget_categories where household_id=household and budget_month_id=month_id and lower(name)=lower(category) order by sort_order,id limit 1;
      if category_id is null then
        insert into public.budget_categories(household_id,budget_month_id,name,planned_amount,sort_order) values(household,month_id,category,0,999) returning id into category_id;
      end if;
      if kind='Budget' then update public.budget_categories set planned_amount=money where id=category_id and household_id=household;
      else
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

-- Separate quota for conversational capture. Permits normal follow-ups and prevents unbounded model calls.
create table public.assistant_quota(household_id uuid primary key references public.households(id) on delete cascade, last_request timestamptz not null, day_start date not null, request_count integer not null);
alter table public.assistant_quota enable row level security;
revoke all on public.assistant_quota from public,anon,authenticated;
create function public.consume_assistant_quota() returns boolean language plpgsql security definer set search_path='' as $$
declare h uuid; allowed boolean;
begin
  if nullif(auth.jwt()->>'sub','') is null then return false; end if;
  select id into h from public.households where clerk_org_id=coalesce(auth.jwt()->>'org_id',auth.jwt()->'o'->>'id');
  if h is null then return false; end if;
  insert into public.assistant_quota as q values(h,now(),current_date,1)
  on conflict(household_id) do update set last_request=now(),day_start=current_date,request_count=case when q.day_start=current_date then q.request_count+1 else 1 end
  where q.last_request<=now()-interval '3 seconds' and (q.day_start<current_date or q.request_count<60)
  returning true into allowed;
  return allowed is true;
end; $$;
revoke all on function public.consume_assistant_quota() from public,anon;
grant execute on function public.consume_assistant_quota() to authenticated;

-- Aggregate the complete ledger in the database, without initializing or modifying any budget month.
create function public.assistant_budget_summary(p_year integer,p_month integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare h uuid; result jsonb; total_income numeric; start_day date; end_day date;
begin
 if nullif(auth.jwt()->>'sub','') is null or p_year not between 2000 and 2200 or p_month not between 1 and 12 then return null; end if;
 select id into h from public.households where clerk_org_id=public.current_clerk_org_id();
 if h is null then return null; end if;
 start_day:=make_date(p_year,p_month,1); end_day:=(start_day+interval '1 month')::date;
 select coalesce(sum(amount),0) into total_income from public.income_entries where household_id=h and income_date>=start_day and income_date<end_day;
 with aggregates as (
   select c.name,c.planned_amount planned,c.sort_order,c.id,coalesce(sum(e.amount),0) spent
   from public.budget_months m join public.budget_categories c on c.budget_month_id=m.id and c.household_id=h
   left join public.budget_entries e on e.budget_category_id=c.id and e.household_id=h
   where m.household_id=h and m.year=p_year and m.month=p_month
   group by c.id,c.name,c.planned_amount,c.sort_order
 )
 select jsonb_build_object('planned',coalesce(sum(planned),0),'spent',coalesce(sum(spent),0),'income',total_income,'remaining',coalesce(sum(planned-spent),0),
 'categories',coalesce(jsonb_agg(jsonb_build_object('name',name,'planned',planned,'spent',spent,'remaining',planned-spent) order by sort_order,id),'[]'::jsonb))
 into result from aggregates;
 return result;
end; $$;
revoke all on function public.assistant_budget_summary(integer,integer) from public,anon;
grant execute on function public.assistant_budget_summary(integer,integer) to authenticated;
