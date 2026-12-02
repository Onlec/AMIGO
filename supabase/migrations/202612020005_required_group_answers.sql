-- Optional complete ballots and a yes/no rating format. Existing votes are kept.
begin;
alter table amigo.choice_polls drop constraint choice_polls_voting_mode_check;
alter table amigo.choice_polls add constraint choice_polls_voting_mode_check check(voting_mode in ('standard','yes-no','multiple','single'));
alter table amigo.choice_polls add column require_all boolean not null default false,
  add constraint choice_required_rating check(not require_all or voting_mode in ('standard','yes-no'));

create or replace function public.amigo_choice_read(p uuid) returns jsonb
language sql security definer set search_path='' as $$
  select amigo.choice_read_before_modes(p)||(select jsonb_build_object('votingMode',voting_mode,'votingRevision',voting_revision,'requireAll',require_all) from amigo.choice_polls where id=p);
$$;

create or replace function public.amigo_choice_action(p uuid,operation uuid,kind text,body jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare current_poll amigo.choice_polls; mode text; required boolean; changed boolean:=false; result jsonb;
begin
  if auth.uid() is null then raise exception 'Sessie ontbreekt.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('choice:'||auth.uid()::text||operation::text,0));
  result:=public.amigo_choice_action_status(p,operation);
  if (result->>'accepted')::boolean then return amigo.choice_action_before_modes(p,operation,kind,body); end if;
  if kind in ('createPoll','edit') then
    if kind='edit' then
      select * into current_poll from amigo.choice_polls where id=p for update;
      if not exists(select from amigo.choice_members where poll_id=p and actor=auth.uid() and organizer) then raise exception 'Ontgrendel eerst de bewerkmodus.'; end if;
    end if;
    mode:=coalesce(body->>'votingMode',current_poll.voting_mode,'standard');
    required:=coalesce((body->>'requireAll')::boolean,current_poll.require_all,false);
    if mode not in ('standard','yes-no','multiple','single') or (body ? 'votingMode' and body->>'votingMode' is null)
      or (required and mode not in ('standard','yes-no')) then raise exception 'group.modeInvalid'; end if;
    if kind='edit' and (body ? 'votingMode' or body ? 'requireAll') then
      if coalesce((body->>'expectedVotingRevision')::integer,0) is distinct from current_poll.voting_revision then raise exception 'group.modeChanged'; end if;
      changed:=(mode,required) is distinct from (current_poll.voting_mode,current_poll.require_all);
      if changed and (body->>'confirmVotingReset')::boolean is distinct from true then raise exception 'group.modeConfirmRequired'; end if;
    end if;
  end if;
  result:=amigo.choice_action_before_modes(p,operation,kind,body);
  if kind='createPoll' then
    update amigo.choice_polls set voting_mode=mode,require_all=required where id=p;
  elsif changed then
    delete from amigo.choice_votes where poll_id=p;
    update amigo.choice_polls set voting_mode=mode,require_all=required,voting_revision=voting_revision+1,final_option=null,last_activity_at=clock_timestamp() where id=p;
  end if;
  -- Adding or changing an option can invalidate a previously complete ballot.
  -- Never publish/count only the surviving half of a required ballot.
  if kind='edit' and exists(select from amigo.choice_polls where id=p and require_all) then
    delete from amigo.choice_votes v where v.poll_id=p and exists(
      select from amigo.choice_options o where o.poll_id=p and not exists(
        select from amigo.choice_votes answer where answer.poll_id=p and answer.voter=v.voter and answer.option_id=o.id and answer.value in ('yes','maybe','no')));
  end if;
  return public.amigo_choice_action_status(p,operation);
end $$;

create or replace function public.amigo_choice_submit_ballot(p uuid,operation uuid,body jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare current_poll amigo.choice_polls; selected text;
begin
  if auth.uid() is null then raise exception 'Sessie ontbreekt.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('choice:'||auth.uid()::text||operation::text,0));
  if exists(select from amigo.choice_receipts r where r.actor=auth.uid() and r.operation=amigo_choice_submit_ballot.operation and r.poll_id=p and r.kind='ballot') then return; end if;
  select * into current_poll from amigo.choice_polls where id=p for update;
  if coalesce((body->>'expectedVotingRevision')::integer,0) is distinct from current_poll.voting_revision
    or ((current_poll.voting_mode<>'standard' or current_poll.require_all) and not body ? 'expectedVotingRevision') then raise exception 'group.modeChanged'; end if;
  if jsonb_typeof(body->'changes') is distinct from 'object' then raise exception 'Deze opdracht is niet geldig.'; end if;
  if current_poll.require_all then
    if exists(select from amigo.choice_options where poll_id=p and coalesce(body->'changes'->>id::text,'none') not in ('yes','maybe','no')) then raise exception 'group.allRequired'; end if;
    if exists(select from jsonb_each_text(body->'changes') where value='none' or value is null) then raise exception 'group.allRequired'; end if;
  end if;
  if current_poll.voting_mode='yes-no' then
    if exists(select from jsonb_each_text(body->'changes') where value not in ('yes','no','none') or value is null) then raise exception 'group.modeInvalid'; end if;
  elsif current_poll.voting_mode in ('multiple','single') then
    if exists(select from jsonb_each_text(body->'changes') where value not in ('yes','none') or value is null) then raise exception 'group.modeInvalid'; end if;
    if current_poll.voting_mode='single' then
      if (select count(*) from jsonb_each(body->'changes'))<>1 then raise exception 'group.modeInvalid'; end if;
      select key into selected from jsonb_each_text(body->'changes') where value='yes';
      if selected is not null then delete from amigo.choice_votes where poll_id=p and voter=(body->>'voter')::uuid and option_id<>selected::uuid; end if;
    end if;
  end if;
  perform amigo.choice_ballot_before_modes(p,operation,body);
  if current_poll.voting_mode in ('multiple','single') then delete from amigo.choice_votes where poll_id=p and voter=(body->>'voter')::uuid and value='none'; end if;
end $$;

notify pgrst,'reload schema';
commit;
