-- Link a scheduled payment to an existing ledger entry instead of posting twice.
create unique index finance_commitment_ledger_unique
on public.finance_commitments(household_id,direction,ledger_id) where ledger_id is not null;
grant update(title,amount,due_date,category) on public.finance_commitments to authenticated;
create function public.link_finance_commitment(p_id uuid,p_ledger_id uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
  item public.finance_commitments%rowtype;
  actual_date date;
  actual_amount numeric;
begin
  if nullif(auth.jwt()->>'sub','') is null or p_ledger_id is null then raise exception 'Invalid request' using errcode='22023';end if;
  select * into item from public.finance_commitments where id=p_id for update;
  if not found then raise exception 'Unavailable schedule' using errcode='42501';end if;
  if item.status<>'pending' then return item.status='settled' and item.ledger_id=p_ledger_id;end if;
  if item.direction='expense' then
    select entry_date,amount into actual_date,actual_amount from public.budget_entries where id=p_ledger_id and household_id=item.household_id;
  else
    select income_date,amount into actual_date,actual_amount from public.income_entries where id=p_ledger_id and household_id=item.household_id;
  end if;
  if actual_date is null or actual_amount<>item.amount then raise exception 'Ledger entry unavailable or amount changed' using errcode='22023';end if;
  update public.finance_commitments set status='settled',settled_date=actual_date,ledger_id=p_ledger_id where id=p_id;
  return true;
end; $$;
revoke all on function public.link_finance_commitment(uuid,uuid) from public,anon;
grant execute on function public.link_finance_commitment(uuid,uuid) to authenticated;
