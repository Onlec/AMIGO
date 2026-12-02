begin;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
do $$
declare p uuid:=gen_random_uuid(); voter uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
  create_op uuid:=gen_random_uuid(); edit_op uuid:=gen_random_uuid(); vote_op uuid:=gen_random_uuid();
  result jsonb; ballot jsonb; reset jsonb; alias_name text;
begin
  assert not has_function_privilege('authenticated','amigo.choice_ballot_before_modes(uuid,uuid,jsonb)','execute');
  result:=public.amigo_choice_action(p,create_op,'createPoll',jsonb_build_object('title','Formats','organizerName','Maker',
    'proof',repeat('a',64),'voter',voter,'voterProof',repeat('b',64),'anonymous',true,'votingMode','multiple',
    'options',jsonb_build_array(jsonb_build_object('id',a,'label','First'),jsonb_build_object('id',b,'label','Second'))));
  assert result#>>'{poll,votingMode}'='multiple' and result#>>'{poll,votingRevision}'='0';
  alias_name:=result#>>'{session,name}'; assert alias_name<>'Maker';
  ballot:=jsonb_build_object('voter',voter,'proof',repeat('b',64),'submissionMode','online','expectedVotingRevision',0,
    'expectedRevisions',jsonb_build_object(a,1,b,1));
  perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('changes',jsonb_build_object(a,'yes')));
  perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('changes',jsonb_build_object(b,'yes')));
  assert (select count(*) from amigo.choice_votes where poll_id=p and value='yes')=2;
  begin
    perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('changes',jsonb_build_object(a,'maybe')));
    raise exception using errcode='XX000',message='Maybe accepted for checkbox ballot';
  exception when raise_exception then assert sqlerrm='group.modeInvalid'; end;
  begin
    perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),(ballot-'expectedVotingRevision')||jsonb_build_object('changes',jsonb_build_object(a,'yes')));
    raise exception using errcode='XX000',message='Old client accepted for checkbox ballot';
  exception when raise_exception then assert sqlerrm='group.modeChanged'; end;
  reset:='{"votingMode":"single","expectedVotingRevision":0}'::jsonb;
  begin
    perform public.amigo_choice_action(p,gen_random_uuid(),'edit',reset);
    raise exception using errcode='XX000',message='Unconfirmed voting reset';
  exception when raise_exception then assert sqlerrm='group.modeConfirmRequired'; end;
  assert (select count(*) from amigo.choice_votes where poll_id=p)=2;
  result:=public.amigo_choice_action(p,edit_op,'edit',reset||'{"confirmVotingReset":true}');
  assert result#>>'{poll,votingMode}'='single' and result#>>'{poll,votingRevision}'='1';
  assert (select count(*) from amigo.choice_votes where poll_id=p)=0;
  assert (select count(*) from amigo.choice_options where poll_id=p)=2;
  assert public.amigo_participant_identity(p,'group-vote',voter,repeat('b',64))->>'name'=alias_name;
  begin
    perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('changes',jsonb_build_object(a,'yes')));
    raise exception using errcode='XX000',message='Stale checkbox vote accepted';
  exception when raise_exception then assert sqlerrm='group.modeChanged'; end;
  ballot:=ballot||'{"expectedVotingRevision":1}';
  perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('changes',jsonb_build_object(a,'yes')));
  perform public.amigo_choice_submit_ballot(p,vote_op,ballot||jsonb_build_object('changes',jsonb_build_object(b,'yes')));
  assert (select count(*) from amigo.choice_votes where poll_id=p)=1;
  assert exists(select from amigo.choice_votes where poll_id=p and option_id=b and value='yes');
  perform public.amigo_choice_action(p,edit_op,'edit',reset||'{"confirmVotingReset":true}');
  assert exists(select from amigo.choice_votes where poll_id=p and option_id=b and value='yes');
  begin
    perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('proof',repeat('c',64),'changes',jsonb_build_object(a,'yes')));
    raise exception using errcode='XX000',message='Bad proof accepted';
  exception when raise_exception then assert sqlerrm='Deze aanmelding is niet geldig. Probeer opnieuw.'; end;
  assert exists(select from amigo.choice_votes where poll_id=p and option_id=b and value='yes');
  begin
    perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('expectedRevisions',jsonb_build_object(a,99),'changes',jsonb_build_object(a,'yes')));
    raise exception using errcode='XX000',message='Stale option accepted';
  exception when raise_exception then assert sqlerrm='group.optionChanged'; end;
  assert exists(select from amigo.choice_votes where poll_id=p and option_id=b and value='yes');
  begin
    perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('changes',jsonb_build_object(a,'yes',b,'yes')));
    raise exception using errcode='XX000',message='Two single selections accepted';
  exception when raise_exception then assert sqlerrm='group.modeInvalid'; end;
  perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('changes',jsonb_build_object(b,'none')));
  assert not exists(select from amigo.choice_votes where poll_id=p);
  perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('changes',jsonb_build_object(a,'yes')));
  perform public.amigo_choice_submit_ballot(p,vote_op,ballot||jsonb_build_object('changes',jsonb_build_object(b,'yes')));
  assert exists(select from amigo.choice_votes where poll_id=p and option_id=a and value='yes');
  perform public.amigo_choice_action(p,gen_random_uuid(),'edit','{"title":"Keep selections","votingMode":"single","expectedVotingRevision":1}');
  assert exists(select from amigo.choice_votes where poll_id=p and option_id=a and value='yes');
  perform public.amigo_choice_action(p,gen_random_uuid(),'close',jsonb_build_object('option',a,'expectedRevision',1));
  result:=public.amigo_choice_action(p,gen_random_uuid(),'edit','{"votingMode":"standard","expectedVotingRevision":1,"confirmVotingReset":true}');
  assert result#>>'{poll,status}'='open' and result#>>'{poll,finalOptionId}' is null and result#>>'{poll,votingRevision}'='2';
  assert not exists(select from amigo.choice_votes where poll_id=p);
  begin
    perform public.amigo_choice_action(p,gen_random_uuid(),'edit','{"votingMode":"single","expectedVotingRevision":1,"confirmVotingReset":true}');
    raise exception using errcode='XX000',message='Stale mode edit accepted';
  exception when raise_exception then assert sqlerrm='group.modeChanged'; end;
  begin
    perform public.amigo_choice_action(p,gen_random_uuid(),'edit','{"votingMode":"bogus"}');
    raise exception using errcode='XX000',message='Invalid mode accepted';
  exception when raise_exception then assert sqlerrm='group.modeInvalid'; end;
  perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),ballot||jsonb_build_object('expectedVotingRevision',2,'changes',jsonb_build_object(a,'maybe',b,'no')));
  assert (select count(*) from amigo.choice_votes where poll_id=p)=2;
end $$;
rollback;
