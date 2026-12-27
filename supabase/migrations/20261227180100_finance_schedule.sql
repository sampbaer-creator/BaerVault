-- Explicit commitments are separate from actual ledger entries until confirmed.
create table public.finance_commitments (
  id uuid primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  direction text not null check(direction in ('expense','income')),
  title text not null check(length(btrim(title)) between 1 and 160),
  amount numeric(12,2) not null check(amount>0),
  due_date date not null check(due_date between date '2000-01-01' and date '2200-12-31'),
  category text not null check(length(category)<=80),
  status text not null default 'pending' check(status in ('pending','settled','skipped')),
  settled_date date,
  ledger_id uuid,
  check((status='settled')=(settled_date is not null and ledger_id is not null))
);
create index finance_commitments_period on public.finance_commitments(household_id,due_date,status);
alter table public.finance_commitments enable row level security;
create policy commitments_household on public.finance_commitments for all to authenticated
using (nullif(auth.jwt()->>'sub','') is not null and exists(select 1 from public.households h where h.id=household_id and h.clerk_org_id=public.current_clerk_org_id()))
with check (nullif(auth.jwt()->>'sub','') is not null and exists(select 1 from public.households h where h.id=household_id and h.clerk_org_id=public.current_clerk_org_id()));
revoke all on public.finance_commitments from public,anon,authenticated;
grant select,insert on public.finance_commitments to authenticated;
grant update(status,settled_date,ledger_id) on public.finance_commitments to authenticated;

create function public.settle_finance_commitment(p_id uuid,p_date date,p_skip boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
  item public.finance_commitments%rowtype;
  month_id uuid;
  category_id uuid;
  posted uuid;
begin
  if nullif(auth.jwt()->>'sub','') is null or p_date is null or p_date not between date '2000-01-01' and date '2200-12-31' then
    raise exception 'Invalid settlement' using errcode='22023';
  end if;
  select * into item from public.finance_commitments where id=p_id for update;
  if not found then raise exception 'Unavailable commitment' using errcode='42501';end if;
  if item.status<>'pending' then return item.status=case when p_skip then 'skipped' else 'settled' end;end if;
  if p_skip then
    update public.finance_commitments set status='skipped' where id=p_id;return true;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(item.household_id::text,0));
  if item.direction='expense' then
    select budget_month_id into month_id from public.get_or_create_budget_month(item.household_id,extract(year from p_date)::integer,extract(month from p_date)::integer);
    select id into category_id from public.budget_categories where household_id=item.household_id and budget_month_id=month_id and lower(name)=lower(item.category) order by sort_order,id limit 1;
    if category_id is null then
      insert into public.budget_categories(household_id,budget_month_id,name,planned_amount,sort_order)
      values(item.household_id,month_id,item.category,0,999) returning id into category_id;
    end if;
    insert into public.budget_entries(household_id,budget_category_id,description,amount,entry_date,created_by_clerk_user_id)
    values(item.household_id,category_id,item.title,item.amount,p_date,auth.jwt()->>'sub') returning id into posted;
  else
    insert into public.income_entries(household_id,description,amount,income_date,owner_label)
    values(item.household_id,item.title,item.amount,p_date,'Household') returning id into posted;
  end if;
  update public.finance_commitments set status='settled',settled_date=p_date,ledger_id=posted where id=p_id;
  return true;
end; $$;
revoke all on function public.settle_finance_commitment(uuid,date,boolean) from public,anon;
grant execute on function public.settle_finance_commitment(uuid,date,boolean) to authenticated;
