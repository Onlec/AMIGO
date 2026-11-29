-- Cumulative, anonymous organizer removals across both event tools.
-- Earlier removals cannot be reconstructed; start these counters at zero.
begin;
alter table amigo.statistics add column removals_started_at timestamptz not null default now();
alter table amigo.statistics add column removed_participants bigint not null default 0;
alter table amigo.statistics add column removed_answers bigint not null default 0;

-- Count at the confirmed command boundary, never on cascading deletion/expiry.
-- Retain function names when moving them so existing PL/pgSQL block labels work.
alter function public.amigo_apply(uuid,uuid,text,jsonb) set schema amigo;
revoke all on function amigo.amigo_apply(uuid,uuid,text,jsonb) from public,anon,authenticated;
create function public.amigo_apply(p uuid, operation uuid, kind text, body jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare participant_count bigint:=0; answer_count bigint:=0; target uuid;
begin
  if auth.uid() is null then raise exception 'Sessie ontbreekt.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||operation::text,0));
  if kind='removeVoter' and not exists(select from amigo.receipts r where r.actor=auth.uid() and r.operation=amigo_apply.operation) then
    perform 1 from amigo.polls where id=p for update;
    target:=(body->>'voter')::uuid;
    select count(*) into participant_count from amigo.voters v join amigo.polls q on q.id=v.poll_id
      where v.poll_id=p and v.id=target and v.id is distinct from q.organizer_voter_id;
    if participant_count>0 then
      select count(*) into answer_count from amigo.votes where poll_id=p and voter=target and value in ('yes','maybe','no');
    end if;
  end if;
  -- Authorization, deletion and the counters succeed or roll back together.
  perform amigo.amigo_apply(p,operation,kind,body);
  if participant_count>0 and not exists(select from amigo.voters where poll_id=p and id=target) then
    update amigo.statistics set removed_participants=removed_participants+participant_count,
      removed_answers=removed_answers+answer_count where singleton;
  end if;
end $$;
revoke all on function public.amigo_apply(uuid,uuid,text,jsonb) from public,anon;
grant execute on function public.amigo_apply(uuid,uuid,text,jsonb) to authenticated;

alter function public.amigo_choice_action(uuid,uuid,text,jsonb) set schema amigo;
revoke all on function amigo.amigo_choice_action(uuid,uuid,text,jsonb) from public,anon,authenticated;
create function public.amigo_choice_action(p uuid, operation uuid, kind text, body jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare participant_count bigint:=0; answer_count bigint:=0; target uuid; result jsonb;
begin
  if auth.uid() is null then raise exception 'Sessie ontbreekt.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('choice:'||auth.uid()::text||operation::text,0));
  if kind='removeVoter' and not exists(select from amigo.choice_receipts r where r.actor=auth.uid() and r.operation=amigo_choice_action.operation) then
    perform 1 from amigo.choice_polls where id=p for update;
    target:=(body->>'voter')::uuid;
    select count(*) into participant_count from amigo.choice_voters v join amigo.choice_polls q on q.id=v.poll_id
      where v.poll_id=p and v.id=target and v.id is distinct from q.organizer_voter;
    if participant_count>0 then
      select count(*) into answer_count from amigo.choice_votes where poll_id=p and voter=target and value in ('yes','maybe','no');
    end if;
  end if;
  result:=amigo.amigo_choice_action(p,operation,kind,body);
  if participant_count>0 and not exists(select from amigo.choice_voters where poll_id=p and id=target) then
    update amigo.statistics set removed_participants=removed_participants+participant_count,
      removed_answers=removed_answers+answer_count where singleton;
  end if;
  return result;
end $$;
revoke all on function public.amigo_choice_action(uuid,uuid,text,jsonb) from public,anon;
grant execute on function public.amigo_choice_action(uuid,uuid,text,jsonb) to authenticated;

alter function public.amigo_statistics() set schema amigo;
alter function amigo.amigo_statistics() rename to statistics_before_removals;
revoke all on function amigo.statistics_before_removals() from public,anon,authenticated;
create function public.amigo_statistics() returns jsonb
language sql stable security definer set search_path='' as $$
  select amigo.statistics_before_removals() || jsonb_build_object('removalsStartedAt',removals_started_at,
    'removedParticipants',removed_participants,'removedAnswers',removed_answers)
  from amigo.statistics where singleton;
$$;
revoke all on function public.amigo_statistics() from public;
grant execute on function public.amigo_statistics() to anon,authenticated;
notify pgrst, 'reload schema';
commit;
