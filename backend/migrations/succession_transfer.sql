-- The FastAPI service is the only caller. One RPC commits a whole workflow transition.
create table if not exists public.succession_handovers (
    id text primary key references public.succession_roles(id),
    revision integer not null check (revision > 0),
    payload text not null
);
alter table public.succession_handovers enable row level security;
revoke all on public.succession_handovers from public, anon, authenticated;
grant select, insert, update on public.succession_handovers to service_role;

create or replace function public.commit_succession_handover(
    role_key text, expected_revision integer, state_text text, change jsonb
) returns void language plpgsql security invoker set search_path = public, pg_catalog as $$
declare
    state jsonb := state_text::jsonb;
    op text := change->>'action';
    stamp text := change->>'now';
    recipient text := state->>'successor_id';
    plan_key text := change->>'plan_id';
    count_steps integer;
    checked_steps integer;
    earned integer;
    current_level integer;
begin
    if op not in ('confirm','step','sign','complete') then raise exception 'Invalid operation'; end if;
    perform 1 from succession_roles where id=role_key for update;
    if expected_revision=0 then
        insert into succession_handovers values(role_key,1,state_text) on conflict do nothing;
    else
        update succession_handovers set revision=revision+1,payload=state_text where id=role_key
          and revision=expected_revision and payload::jsonb->>'completed_at' is null;
    end if;
    if not found then raise exception 'Transfer revision conflict' using errcode='40001'; end if;
    if op='confirm' then
        update succession_records set pairing_status='Withdrawn',updated_at=stamp where id=change->>'record_id' and role_id=role_key;
        insert into succession_records select * from jsonb_populate_record(null::succession_records,change->'record');
        insert into succession_candidates select * from jsonb_populate_recordset(null::succession_candidates,change->'slate');
        insert into kt_plans select * from jsonb_populate_record(null::kt_plans,change->'plan');
        insert into kt_tasks select * from jsonb_populate_recordset(null::kt_tasks,change->'tasks');
    else
        perform 1 from kt_plans p join succession_records r on p.succession_record_id=r.id
          where p.id=plan_key and r.role_id=role_key and r.pairing_status='Confirmed'
          and r.nominee_employee_id=recipient for update;
        if not found then raise exception 'Transfer revision conflict' using errcode='40001'; end if;
    end if;
    if op='step' then
        update kt_tasks set status=change->>'status', updated_at=stamp,
          completed_at=case when change->>'status'='Complete' then stamp end
          where id=change->>'task_id' and plan_id=plan_key and cancelled_at is null;
        if not found then raise exception 'Unknown transfer task'; end if;
        update kt_plans set overall_progress_pct=(change->>'pct')::real,updated_at=stamp,
          status=case when (change->>'pct')::real=100 then 'Complete' when (change->>'pct')::real=0 then 'Open' else 'In Progress' end where id=plan_key;
    elsif op='complete' then
        select count(*),count(*) filter(where status='Complete') into count_steps,checked_steps
          from kt_tasks where plan_id=plan_key and cancelled_at is null;
        if count_steps=0 or checked_steps*5<count_steps*4 or
          round((state->>'base')::numeric + (99-(state->>'base')::numeric)*checked_steps/count_steps)<90 then
            raise exception 'Transfer revision conflict' using errcode='40001';
        end if;
        update kt_plans set assurance_status='Verified',validated_by=change->>'actor',validated_at=stamp,updated_at=stamp where id=plan_key;
        insert into xp_transactions(id,employee_id,amount,reason,category,emoji)
          values(gen_random_uuid()::text,recipient,500,'Succession transfer completed','succession','✓');
        insert into gamification_profiles(id,employee_id,xp,total_xp_earned,level,next_level_xp,updated_at)
          values(gen_random_uuid()::text,recipient,500,500,1,1150,now())
          on conflict(employee_id) do update set xp=coalesce(gamification_profiles.xp,0)+500,
          total_xp_earned=coalesce(gamification_profiles.total_xp_earned,0)+500,updated_at=now()
          returning xp,level into earned,current_level;
        current_level := coalesce(current_level,1);
        while earned >= floor(1000*power(1.15,current_level)) loop current_level:=current_level+1; end loop;
        update gamification_profiles set level=current_level,next_level_xp=floor(1000*power(1.15,current_level)),
          title=case when current_level>=20 then 'Legend' when current_level>=15 then 'AI Pioneer' when current_level>=10 then 'Expert'
            when current_level>=5 then 'Rising Star' else 'Newcomer' end where employee_id=recipient;
    end if;
    insert into succession_audit(id,record_id,entity_type,entity_id,action,actor,detail,created_at)
      values(gen_random_uuid()::text,state->>'record_id','handover',role_key,op,change->>'actor',change->>'detail',stamp);
end $$;
revoke all on function public.commit_succession_handover(text,integer,text,jsonb) from public,anon,authenticated;
grant execute on function public.commit_succession_handover(text,integer,text,jsonb) to service_role;

-- Keep the older register/task endpoints from reopening an attested handover.
create or replace function public.guard_signed_handover() returns trigger
language plpgsql security invoker set search_path=public,pg_catalog as $$
declare record_key text;
begin
  if tg_table_name='kt_tasks' then
    select succession_record_id into record_key from kt_plans where id=
      case when tg_op='DELETE' then old.plan_id else new.plan_id end;
  else
    record_key := old.id;
  end if;
  if exists (select 1 from succession_handovers where payload::jsonb->>'record_id'=record_key
               and payload::jsonb->>'completed_at' is not null) then
    raise exception 'This handover is already signed off' using errcode='23514';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
revoke all on function public.guard_signed_handover() from public, anon, authenticated;
create or replace trigger guard_completed_transfer_tasks before insert or update or delete on public.kt_tasks
  for each row execute function public.guard_signed_handover();
create or replace trigger guard_completed_transfer_pairing before update of pairing_status,nominee_employee_id or delete on public.succession_records
  for each row execute function public.guard_signed_handover();
