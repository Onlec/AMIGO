begin;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
do $$
declare p uuid; voter uuid; mode text; result jsonb; ballot jsonb; complete jsonb; edit_op uuid; vote_op uuid;
begin
  foreach mode in array array['standard','yes-no'] loop
    p:=gen_random_uuid();voter:=gen_random_uuid();edit_op:=gen_random_uuid();vote_op:=gen_random_uuid();
    result:=public.amigo_action(p,gen_random_uuid(),'createPoll',jsonb_build_object('title','Required dates','organizerName','Maker',
      'proof',repeat('a',64),'voter',voter,'voterProof',repeat('b',64),'anonymous',true,'votingMode',mode,'requireAll',true,
      'dates','{"2027-01-01":{},"2027-01-02":{}}'::jsonb));
    assert result#>>'{poll,votingMode}'=mode and result#>>'{poll,requireAll}'='true';
    assert result#>>'{poll,votingRevision}'='0';
    ballot:=jsonb_build_object('voter',voter,'proof',repeat('b',64),'submissionMode','online','expectedVotingRevision',0,
      'expectedTimes','{"2027-01-01":"","2027-01-02":""}'::jsonb);
    begin
      perform public.amigo_submit_ballot(p,gen_random_uuid(),ballot||'{"changes":{"2027-01-01":"yes"}}');
      raise exception using errcode='XX000',message='Partial dates accepted';
    exception when raise_exception then assert sqlerrm='planner.allRequired'; end;
    begin
      perform public.amigo_submit_ballot(p,gen_random_uuid(),ballot||'{"changes":{"2027-01-01":"yes","2027-01-02":"none"}}');
      raise exception using errcode='XX000',message='Blank required date accepted';
    exception when raise_exception then assert sqlerrm='planner.allRequired'; end;
    assert not exists(select from amigo.votes where poll_id=p);
    complete:=jsonb_build_object('2027-01-01','yes','2027-01-02',case when mode='standard' then 'maybe' else 'no' end);
    if mode='yes-no' then
      begin
        perform public.amigo_submit_ballot(p,gen_random_uuid(),ballot||'{"changes":{"2027-01-01":"yes","2027-01-02":"maybe"}}');
        raise exception using errcode='XX000',message='Maybe accepted for yes/no';
      exception when raise_exception then assert sqlerrm='group.modeInvalid'; end;
    end if;
    begin
      perform public.amigo_submit_ballot(p,gen_random_uuid(),(ballot-'expectedTimes')||jsonb_build_object('changes',complete));
      raise exception using errcode='XX000',message='Unchecked times accepted';
    exception when raise_exception then assert sqlerrm='Het tijdstip is gewijzigd. Controleer de datum opnieuw.'; end;
    perform public.amigo_submit_ballot(p,vote_op,ballot||jsonb_build_object('changes',complete));
    perform public.amigo_submit_ballot(p,vote_op,ballot||'{"changes":{"2027-01-01":"no"}}');
    assert (select count(*) from amigo.votes where poll_id=p)=2;
    assert exists(select from amigo.votes where poll_id=p and day='2027-01-01' and value='yes');
    begin
      perform public.amigo_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('proof',repeat('c',64),'changes',complete));
      raise exception using errcode='XX000',message='Incorrect proof accepted';
    exception when raise_exception then assert sqlerrm='Wachtwoord klopt niet.'; end;
    perform public.amigo_action(p,gen_random_uuid(),'edit',jsonb_build_object('title','Keep answers','votingMode',mode,'requireAll',true,'expectedVotingRevision',0));
    assert (select count(*) from amigo.votes where poll_id=p)=2;
    result:=public.amigo_export_participation(p,'planner',jsonb_build_object('voter',voter,'proof',repeat('b',64)));
    assert result#>>'{event,votingMode}'=mode and result#>>'{event,requireAll}'='true';
    assert result#>>'{event,createdContent,settings,votingMode}'=mode;
    perform set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
    begin
      perform public.amigo_action(p,gen_random_uuid(),'edit','{"requireAll":false,"confirmVotingReset":true}');
      raise exception using errcode='XX000',message='Unauthorised settings edit';
    exception when raise_exception then assert sqlerrm='Ontgrendel eerst de bewerkmodus.'; end;
    perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
    -- Date additions invalidate all of a previously complete required ballot.
    perform public.amigo_action(p,edit_op,'edit','{"added":["2027-01-03"]}');
    assert not exists(select from amigo.votes where poll_id=p);
    ballot:=jsonb_set(ballot,'{expectedTimes,2027-01-03}','""');
    complete:=complete||'{"2027-01-03":"no"}';
    perform public.amigo_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('changes',complete));
    perform public.amigo_action(p,edit_op,'edit','{}');
    assert (select count(*) from amigo.votes where poll_id=p)=3;
    perform public.amigo_action(p,gen_random_uuid(),'edit','{"removed":["2027-01-03"]}');
    assert (select count(*) from amigo.votes where poll_id=p)=2;
    -- Changing one time invalidates the whole required ballot.
    perform public.amigo_action(p,gen_random_uuid(),'edit','{"timesEnabled":true,"times":{"2027-01-01":"18:00","2027-01-02":"19:00"}}');
    assert not exists(select from amigo.votes where poll_id=p);
    begin
      perform public.amigo_action(p,gen_random_uuid(),'edit','{"requireAll":false,"expectedVotingRevision":0}');
      raise exception using errcode='XX000',message='Unconfirmed mode edit';
    exception when raise_exception then assert sqlerrm='group.modeConfirmRequired'; end;
    edit_op:=gen_random_uuid();
    result:=public.amigo_action(p,edit_op,'edit','{"requireAll":false,"expectedVotingRevision":0,"confirmVotingReset":true}');
    assert result#>>'{poll,requireAll}'='false' and result#>>'{poll,votingRevision}'='1';
    ballot:=ballot||'{"expectedTimes":{"2027-01-01":"18:00","2027-01-02":"19:00"},"changes":{"2027-01-01":"yes"}}';
    begin
      perform public.amigo_submit_ballot(p,gen_random_uuid(),ballot);
      raise exception using errcode='XX000',message='Stale mode ballot accepted';
    exception when raise_exception then assert sqlerrm='group.modeChanged'; end;
    begin
      perform public.amigo_action(p,gen_random_uuid(),'edit','{"requireAll":true,"expectedVotingRevision":0,"confirmVotingReset":true}');
      raise exception using errcode='XX000',message='Stale mode edit accepted';
    exception when raise_exception then assert sqlerrm='group.modeChanged'; end;
    ballot:=ballot||'{"expectedVotingRevision":1}';
    perform public.amigo_submit_ballot(p,gen_random_uuid(),ballot);
    perform public.amigo_action(p,edit_op,'edit','{}');
    assert (select count(*) from amigo.votes where poll_id=p)=1;
    perform public.amigo_submit_ballot(p,gen_random_uuid(),ballot||'{"changes":{"2027-01-01":"none"}}');
    assert not exists(select from amigo.votes where poll_id=p);
    perform public.amigo_action(p,gen_random_uuid(),'close','{"day":"2027-01-01"}');
    begin
      perform public.amigo_action(p,gen_random_uuid(),'edit','{"requireAll":true,"expectedVotingRevision":1,"confirmVotingReset":true}');
      raise exception using errcode='XX000',message='Closed voting settings changed';
    exception when raise_exception then assert sqlerrm='Heropen de poll om datums aan te passen.'; end;
    perform public.amigo_action(p,gen_random_uuid(),'edit','{"title":"Metadata still editable"}');
    assert (select final_date from amigo.polls where id=p)='2027-01-01';
    perform public.amigo_action(p,gen_random_uuid(),'reopen','{}');
    perform public.amigo_action(p,gen_random_uuid(),'edit','{"requireAll":true,"expectedVotingRevision":1,"confirmVotingReset":true}');
    assert (select require_all and voting_revision=2 from amigo.polls where id=p);
    assert not has_function_privilege('authenticated','amigo.planner_action_before_modes(uuid,uuid,text,jsonb)','execute');
    assert not has_function_privilege('authenticated','amigo.planner_ballot_before_modes(uuid,uuid,jsonb)','execute');
    assert not has_function_privilege('anon','public.amigo_submit_ballot(uuid,uuid,jsonb)','execute');
  end loop;
  p:=gen_random_uuid();
  result:=public.amigo_action(p,gen_random_uuid(),'createPoll',jsonb_build_object('title','Default single date','organizerName','Maker','proof',repeat('a',64),'dates','{"2027-01-01":{}}'::jsonb));
  assert result#>>'{poll,votingMode}'='standard' and result#>>'{poll,requireAll}'='false';
  begin
    perform public.amigo_action(p,gen_random_uuid(),'edit','{"votingMode":"single","expectedVotingRevision":0,"confirmVotingReset":true}');
    raise exception using errcode='XX000',message='Single-choice date planner accepted';
  exception when raise_exception then assert sqlerrm='group.modeInvalid'; end;
end $$;
rollback;
