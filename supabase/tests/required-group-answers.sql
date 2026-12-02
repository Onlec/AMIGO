begin;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
do $$
declare mode text; p uuid; voter uuid; a uuid; b uuid; c uuid; ballot jsonb; complete jsonb; result jsonb; edit_op uuid;
begin
  foreach mode in array array['standard','yes-no'] loop
    p:=gen_random_uuid();voter:=gen_random_uuid();a:=gen_random_uuid();b:=gen_random_uuid();c:=gen_random_uuid();edit_op:=gen_random_uuid();
    result:=public.amigo_choice_action(p,gen_random_uuid(),'createPoll',jsonb_build_object('title','Required ratings','organizerName','Maker',
      'proof',repeat('a',64),'voter',voter,'voterProof',repeat('b',64),'anonymous',true,'votingMode',mode,'requireAll',true,
      'options',jsonb_build_array(jsonb_build_object('id',a,'label','First'),jsonb_build_object('id',b,'label','Second'))));
    assert result#>>'{poll,requireAll}'='true' and result#>>'{poll,votingMode}'=mode;
    ballot:=jsonb_build_object('voter',voter,'proof',repeat('b',64),'submissionMode','online','expectedVotingRevision',0,
      'expectedRevisions',jsonb_build_object(a,1,b,1));
    begin
      perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('changes',jsonb_build_object(a,'yes')));
      raise exception using errcode='XX000',message='Partial ballot accepted';
    exception when raise_exception then assert sqlerrm='group.allRequired'; end;
    begin
      perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('changes',jsonb_build_object(a,'yes',b,'none')));
      raise exception using errcode='XX000',message='Blank answer accepted';
    exception when raise_exception then assert sqlerrm='group.allRequired'; end;
    assert not exists(select from amigo.choice_votes where poll_id=p);
    if mode='yes-no' then
      begin
        perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('changes',jsonb_build_object(a,'yes',b,'maybe')));
        raise exception using errcode='XX000',message='Maybe accepted for yes/no';
      exception when raise_exception then assert sqlerrm='group.modeInvalid'; end;
    end if;
    complete:=jsonb_build_object(a,'yes',b,case when mode='standard' then 'maybe' else 'no' end);
    perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('changes',complete));
    assert (select count(*) from amigo.choice_votes where poll_id=p)=2;
    begin
      perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('proof',repeat('c',64),'changes',jsonb_build_object(a,'no',b,'no')));
      raise exception using errcode='XX000',message='Bad proof accepted';
    exception when raise_exception then assert sqlerrm='Deze aanmelding is niet geldig. Probeer opnieuw.'; end;
    assert exists(select from amigo.choice_votes where poll_id=p and option_id=a and value='yes');
    perform public.amigo_choice_action(p,gen_random_uuid(),'edit',jsonb_build_object('title','Keep my complete ballot','votingMode',mode,'requireAll',true,'expectedVotingRevision',0));
    assert (select count(*) from amigo.choice_votes where poll_id=p)=2;
    -- Adding an option invalidates the entire old required ballot, not just one cell.
    result:=public.amigo_choice_action(p,edit_op,'edit',jsonb_build_object('options',jsonb_build_array(jsonb_build_object('id',a,'label','First'),
      jsonb_build_object('id',b,'label','Second'),jsonb_build_object('id',c,'label','Third'))));
    assert not exists(select from amigo.choice_votes where poll_id=p);
    assert (select count(*) from amigo.choice_voters where poll_id=p)=1;
    ballot:=ballot||jsonb_build_object('expectedRevisions',jsonb_build_object(a,1,b,1,c,1));
    complete:=complete||jsonb_build_object(c,'no');
    perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('changes',complete));
    perform public.amigo_choice_action(p,edit_op,'edit','{}');
    assert (select count(*) from amigo.choice_votes where poll_id=p)=3;
    -- Removing an option preserves the now-complete remaining answers.
    perform public.amigo_choice_action(p,gen_random_uuid(),'edit',jsonb_build_object('options',jsonb_build_array(jsonb_build_object('id',a,'label','First'),jsonb_build_object('id',b,'label','Second'))));
    assert (select count(*) from amigo.choice_votes where poll_id=p)=2;
    -- A renamed option invalidates its answer, which invalidates the full ballot.
    perform public.amigo_choice_action(p,gen_random_uuid(),'edit',jsonb_build_object('options',jsonb_build_array(jsonb_build_object('id',a,'label','New first'),jsonb_build_object('id',b,'label','Second'))));
    assert not exists(select from amigo.choice_votes where poll_id=p);
    begin
      perform public.amigo_choice_action(p,gen_random_uuid(),'edit','{"requireAll":false,"expectedVotingRevision":0}');
      raise exception using errcode='XX000',message='Unconfirmed requirement edit';
    exception when raise_exception then assert sqlerrm='group.modeConfirmRequired'; end;
    result:=public.amigo_choice_action(p,gen_random_uuid(),'edit','{"requireAll":false,"expectedVotingRevision":0,"confirmVotingReset":true}');
    assert result#>>'{poll,requireAll}'='false' and result#>>'{poll,votingRevision}'='1';
    begin
      perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('changes',jsonb_build_object(a,'yes')));
      raise exception using errcode='XX000',message='Stale required settings accepted';
    exception when raise_exception then assert sqlerrm='group.modeChanged'; end;
    ballot:=ballot||jsonb_build_object('expectedVotingRevision',1,'expectedRevisions',jsonb_build_object(a,2,b,1));
    perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('changes',jsonb_build_object(a,'no')));
    assert (select count(*) from amigo.choice_votes where poll_id=p)=1;
    perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('changes',jsonb_build_object(a,'none')));
    if mode='yes-no' then
      begin
        perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('changes',jsonb_build_object(a,'maybe')));
        raise exception using errcode='XX000',message='Maybe accepted for optional yes/no';
      exception when raise_exception then assert sqlerrm='group.modeInvalid'; end;
    end if;
    begin
      perform public.amigo_choice_action(p,gen_random_uuid(),'edit','{"votingMode":"multiple","requireAll":true,"expectedVotingRevision":1,"confirmVotingReset":true}');
      raise exception using errcode='XX000',message='Required rating flag accepted on selection ballot';
    exception when raise_exception then assert sqlerrm='group.modeInvalid'; end;
  end loop;
end $$;
rollback;
