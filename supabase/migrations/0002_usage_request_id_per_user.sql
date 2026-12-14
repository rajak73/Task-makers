-- Request ids are chosen by the browser, so they only need to be unique per
-- user. The global unique constraint from 0001 let one user's id collide with
-- another user's and get a spurious 'duplicate'. Replace it with a per-user
-- constraint and scope reserve_credits' duplicate check to the same user.
-- Safe to run more than once.

alter table public.usage_events drop constraint if exists usage_events_request_id_key;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'usage_events_user_request_key' and conrelid = 'public.usage_events'::regclass
  ) then
    alter table public.usage_events
      add constraint usage_events_user_request_key unique (user_id, request_id);
  end if;
end;
$$;

-- Same as 0001 except the duplicate check is per user.
create or replace function public.reserve_credits(
  p_user_id uuid, p_request_id text, p_action text, p_cost integer)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_balance integer;
  v_usage_id uuid;
  v_stale record;
begin
  if p_cost < 0 then
    raise exception 'cost must be non-negative';
  end if;

  -- Lock the profile row so concurrent reservations are serialized.
  select credits into v_balance from public.profiles where id = p_user_id for update;
  if not found then
    return 'insufficient';
  end if;

  for v_stale in
    select id from public.usage_events
    where user_id = p_user_id and status = 'pending' and created_at < now() - interval '15 minutes'
  loop
    perform public.settle_usage_by_id(v_stale.id, false);
  end loop;
  select credits into v_balance from public.profiles where id = p_user_id;

  if exists (select 1 from public.usage_events where user_id = p_user_id and request_id = p_request_id) then
    return 'duplicate';
  end if;
  if v_balance < p_cost then
    return 'insufficient';
  end if;

  insert into public.usage_events (user_id, request_id, action, credits)
  values (p_user_id, p_request_id, p_action, p_cost)
  returning id into v_usage_id;

  update public.profiles set credits = credits - p_cost, updated_at = now() where id = p_user_id;
  insert into public.credit_ledger (user_id, delta, reason, usage_id, idempotency_key)
  values (p_user_id, -p_cost, 'usage_hold', v_usage_id, 'hold:' || v_usage_id);

  return 'reserved';
end;
$$;

revoke all on function public.reserve_credits(uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.reserve_credits(uuid, text, text, integer) to service_role;
