-- Date planners support optional/complete yes-no and yes-maybe-no ballots.
-- Existing planners keep their current format and answers.
begin;
alter table amigo.polls add column voting_mode text not null default 'standard'
  check(voting_mode in ('standard','yes-no')),
  add column require_all boolean not null default false,
  add column voting_revision integer not null default 0;

alter function public.amigo_read(uuid) rename to planner_read_before_modes;
alter function public.planner_read_before_modes(uuid) set schema amigo;
revoke all on function amigo.planner_read_before_modes(uuid) from public,anon,authenticated;
create function public.amigo_read(p uuid) returns jsonb
language sql security definer set search_path='' as $$
  select amigo.planner_read_before_modes(p)||(select jsonb_build_object('votingMode',voting_mode,'requireAll',require_all,'votingRevision',voting_revision) from amigo.polls where id=p);
$$;

alter function public.amigo_action(uuid,uuid,text,jsonb) rename to planner_action_before_modes;
alter function public.planner_action_before_modes(uuid,uuid,text,jsonb) set schema amigo;
revoke all on function amigo.planner_action_before_modes(uuid,uuid,text,jsonb) from public,anon,authenticated;
create function public.amigo_action(p uuid,operation uuid,kind text,body jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare current_poll amigo.polls; mode text; required boolean; changed boolean:=false; result jsonb;
begin
  if auth.uid() is null then raise exception 'Sessie ontbreekt.'; end if;
  -- Use the same operation lock as the underlying dispatcher to cover retries.
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||operation::text,0));
  result:=public.amigo_action_status(p,operation);
  if (result->>'accepted')::boolean then return amigo.planner_action_before_modes(p,operation,kind,body); end if;
  if kind in ('createPoll','edit') then
    if kind='edit' then
      select * into current_poll from amigo.polls where id=p for update;
      if not exists(select from amigo.members where poll_id=p and actor=auth.uid() and organizer) then raise exception 'Ontgrendel eerst de bewerkmodus.'; end if;
    end if;
    mode:=coalesce(body->>'votingMode',current_poll.voting_mode,'standard');
    required:=coalesce((body->>'requireAll')::boolean,current_poll.require_all,false);
    if mode not in ('standard','yes-no') or (body ? 'votingMode' and body->>'votingMode' is null)
      or (body ? 'requireAll' and body->>'requireAll' is null) then raise exception 'group.modeInvalid'; end if;
    if kind='edit' and (body ? 'votingMode' or body ? 'requireAll') then
      if coalesce((body->>'expectedVotingRevision')::integer,0) is distinct from current_poll.voting_revision then raise exception 'group.modeChanged'; end if;
      changed:=(mode,required) is distinct from (current_poll.voting_mode,current_poll.require_all);
      if changed and current_poll.final_date is not null then raise exception 'Heropen de poll om datums aan te passen.'; end if;
      if changed and (body->>'confirmVotingReset')::boolean is distinct from true then raise exception 'group.modeConfirmRequired'; end if;
    end if;
  end if;
  result:=amigo.planner_action_before_modes(p,operation,kind,body);
  if kind='createPoll' then
    update amigo.polls set voting_mode=mode,require_all=required where id=p;
  elsif changed then
    delete from amigo.votes where poll_id=p;
    update amigo.polls set voting_mode=mode,require_all=required,voting_revision=voting_revision+1,last_activity_at=clock_timestamp() where id=p;
  end if;
  -- A newly added date or changed time must not leave a partial required ballot
  -- in the shared overview. Removing a date preserves complete remaining votes.
  if kind='edit' and exists(select from amigo.polls where id=p and require_all) then
    delete from amigo.votes v where v.poll_id=p and exists(
      select from amigo.dates d where d.poll_id=p and not exists(
        select from amigo.votes answer where answer.poll_id=p and answer.voter=v.voter and answer.day=d.day and answer.value in ('yes','maybe','no')));
  end if;
  return public.amigo_action_status(p,operation);
end $$;

alter function public.amigo_submit_ballot(uuid,uuid,jsonb) rename to planner_ballot_before_modes;
alter function public.planner_ballot_before_modes(uuid,uuid,jsonb) set schema amigo;
revoke all on function amigo.planner_ballot_before_modes(uuid,uuid,jsonb) from public,anon,authenticated;
create function public.amigo_submit_ballot(p uuid,operation uuid,body jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare current_poll amigo.polls;
begin
  if auth.uid() is null then raise exception 'Sessie ontbreekt.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||operation::text,0));
  if exists(select from amigo.receipts r where r.actor=auth.uid() and r.operation=amigo_submit_ballot.operation) then return; end if;
  select * into current_poll from amigo.polls where id=p for update;
  if coalesce((body->>'expectedVotingRevision')::integer,0) is distinct from current_poll.voting_revision
    or ((current_poll.voting_mode<>'standard' or current_poll.require_all) and not body ? 'expectedVotingRevision') then raise exception 'group.modeChanged'; end if;
  if jsonb_typeof(body->'changes') is distinct from 'object' then raise exception 'Vul je beschikbaarheid in.'; end if;
  if current_poll.require_all then
    if exists(select from amigo.dates where poll_id=p and coalesce(body->'changes'->>day::text,'none') not in ('yes','maybe','no'))
      or exists(select from jsonb_each_text(body->'changes') where value='none' or value is null) then raise exception 'planner.allRequired'; end if;
    -- Check every proposed time, even if an old/custom client omits the map.
    if jsonb_typeof(body->'expectedTimes') is distinct from 'object' then raise exception 'Het tijdstip is gewijzigd. Controleer de datum opnieuw.'; end if;
  end if;
  if current_poll.voting_mode='yes-no' and exists(select from jsonb_each_text(body->'changes') where value not in ('yes','no','none') or value is null) then raise exception 'group.modeInvalid'; end if;
  perform amigo.planner_ballot_before_modes(p,operation,body);
end $$;

-- Extend verified own-data exports with the new planner settings.
alter function public.amigo_export_participation(uuid,text,jsonb) rename to export_before_planner_modes;
alter function public.export_before_planner_modes(uuid,text,jsonb) set schema amigo;
do $$ declare source text; begin
  select pg_get_functiondef('amigo.export_before_planner_modes(uuid,text,jsonb)'::regprocedure) into source;
  execute replace(source,'amigo_export_participation.','export_before_planner_modes.');
end $$;
revoke all on function amigo.export_before_planner_modes(uuid,text,jsonb) from public,anon,authenticated;
create function public.amigo_export_participation(p uuid,tool text,body jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; settings jsonb;
begin
  result:=amigo.export_before_planner_modes(p,tool,body);
  if tool='planner' then
    select jsonb_build_object('votingMode',voting_mode,'requireAll',require_all) into settings from amigo.polls where id=p;
    result:=jsonb_set(result,'{event}',(result->'event')||settings);
    if result#>'{event,createdContent}' is not null then
      result:=jsonb_set(result,'{event,createdContent,settings}',(result#>'{event,createdContent,settings}')||settings);
    end if;
  end if;
  return result;
end $$;

revoke all on function public.amigo_read(uuid),public.amigo_action(uuid,uuid,text,jsonb),public.amigo_submit_ballot(uuid,uuid,jsonb),public.amigo_export_participation(uuid,text,jsonb) from public,anon;
grant execute on function public.amigo_read(uuid),public.amigo_action(uuid,uuid,text,jsonb),public.amigo_submit_ballot(uuid,uuid,jsonb),public.amigo_export_participation(uuid,text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
