-- Group-vote formats share the existing participants, options and receipts.
begin;
alter table amigo.choice_polls add column voting_mode text not null default 'standard'
  check(voting_mode in ('standard','multiple','single')),
  add column voting_revision integer not null default 0;

alter function public.amigo_choice_read(uuid) rename to choice_read_before_modes;
alter function public.choice_read_before_modes(uuid) set schema amigo;
revoke all on function amigo.choice_read_before_modes(uuid) from public,anon,authenticated;
create function public.amigo_choice_read(p uuid) returns jsonb
language sql security definer set search_path='' as $$
  select amigo.choice_read_before_modes(p)||(select jsonb_build_object('votingMode',voting_mode,'votingRevision',voting_revision) from amigo.choice_polls where id=p);
$$;

alter function public.amigo_choice_action(uuid,uuid,text,jsonb) rename to choice_action_before_modes;
alter function public.choice_action_before_modes(uuid,uuid,text,jsonb) set schema amigo;
revoke all on function amigo.choice_action_before_modes(uuid,uuid,text,jsonb) from public,anon,authenticated;
create function public.amigo_choice_action(p uuid,operation uuid,kind text,body jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare current_poll amigo.choice_polls; mode text; changed boolean:=false; result jsonb;
begin
  if auth.uid() is null then raise exception 'Sessie ontbreekt.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('choice:'||auth.uid()::text||operation::text,0));
  result:=public.amigo_choice_action_status(p,operation);
  if (result->>'accepted')::boolean then
    -- Original dispatch validates kind reuse; a recovered edit never clears again.
    return amigo.choice_action_before_modes(p,operation,kind,body);
  end if;
  if kind in ('createPoll','edit') and body ? 'votingMode' then
    mode:=body->>'votingMode';
    if mode is null or mode not in ('standard','multiple','single') then raise exception 'group.modeInvalid'; end if;
    if kind='edit' then
      select * into current_poll from amigo.choice_polls where id=p for update;
      if not exists(select from amigo.choice_members where poll_id=p and actor=auth.uid() and organizer) then raise exception 'Ontgrendel eerst de bewerkmodus.'; end if;
      if coalesce((body->>'expectedVotingRevision')::integer,0) is distinct from current_poll.voting_revision then raise exception 'group.modeChanged'; end if;
      changed:=mode<>current_poll.voting_mode;
      if changed and (body->>'confirmVotingReset')::boolean is distinct from true then raise exception 'group.modeConfirmRequired'; end if;
    end if;
  end if;
  result:=amigo.choice_action_before_modes(p,operation,kind,body);
  if kind='createPoll' then
    update amigo.choice_polls set voting_mode=coalesce(mode,'standard') where id=p;
  elsif changed then
    delete from amigo.choice_votes where poll_id=p;
    update amigo.choice_polls set voting_mode=mode,voting_revision=voting_revision+1,final_option=null,last_activity_at=clock_timestamp() where id=p;
  end if;
  return public.amigo_choice_action_status(p,operation);
end $$;

alter function public.amigo_choice_submit_ballot(uuid,uuid,jsonb) rename to choice_ballot_before_modes;
alter function public.choice_ballot_before_modes(uuid,uuid,jsonb) set schema amigo;
revoke all on function amigo.choice_ballot_before_modes(uuid,uuid,jsonb) from public,anon,authenticated;
create function public.amigo_choice_submit_ballot(p uuid,operation uuid,body jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare current_poll amigo.choice_polls; selected text;
begin
  if auth.uid() is null then raise exception 'Sessie ontbreekt.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('choice:'||auth.uid()::text||operation::text,0));
  if exists(select from amigo.choice_receipts r where r.actor=auth.uid() and r.operation=amigo_choice_submit_ballot.operation and r.poll_id=p and r.kind='ballot') then return; end if;
  select * into current_poll from amigo.choice_polls where id=p for update;
  if coalesce((body->>'expectedVotingRevision')::integer,0) is distinct from current_poll.voting_revision
    or (current_poll.voting_mode<>'standard' and not body ? 'expectedVotingRevision') then raise exception 'group.modeChanged'; end if;
  if current_poll.voting_mode<>'standard' then
    if jsonb_typeof(body->'changes') is distinct from 'object' then raise exception 'Deze opdracht is niet geldig.'; end if;
    if exists(select from jsonb_each_text(body->'changes') where value not in ('yes','none') or value is null) then raise exception 'group.modeInvalid'; end if;
    if current_poll.voting_mode='single' then
      if (select count(*) from jsonb_each(body->'changes'))<>1 then raise exception 'group.modeInvalid'; end if;
      select key into selected from jsonb_each_text(body->'changes') where value='yes';
      if selected is not null then
        -- The original verifier/revision checks run in this transaction too.
        -- A rejected password or option rolls this deletion back completely.
        delete from amigo.choice_votes where poll_id=p and voter=(body->>'voter')::uuid and option_id<>selected::uuid;
      end if;
    end if;
  end if;
  perform amigo.choice_ballot_before_modes(p,operation,body);
  if current_poll.voting_mode<>'standard' then delete from amigo.choice_votes where poll_id=p and voter=(body->>'voter')::uuid and value='none'; end if;
end $$;

revoke all on function public.amigo_choice_read(uuid),public.amigo_choice_action(uuid,uuid,text,jsonb),public.amigo_choice_submit_ballot(uuid,uuid,jsonb) from public,anon;
grant execute on function public.amigo_choice_read(uuid),public.amigo_choice_action(uuid,uuid,text,jsonb),public.amigo_choice_submit_ballot(uuid,uuid,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
