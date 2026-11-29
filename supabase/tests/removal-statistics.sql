begin;
do $$
declare tool text; p uuid; own uuid; guest uuid; blank uuid; a uuid; b uuid; c uuid; op uuid;
  result jsonb; before_stats jsonb; counted jsonb; current_stats jsonb; key_a text; key_b text; key_c text;
begin
  assert not has_function_privilege('authenticated','amigo.amigo_apply(uuid,uuid,text,jsonb)','execute');
  assert not has_function_privilege('authenticated','amigo.amigo_choice_action(uuid,uuid,text,jsonb)','execute');
  assert not has_table_privilege('authenticated','amigo.statistics','select');
  assert not has_function_privilege('authenticated','amigo.statistics_before_removals()','execute');
  assert has_function_privilege('anon','public.amigo_statistics()','execute');
  assert public.amigo_statistics()->>'removalsStartedAt' is not null;
  for tool in select unnest(array['planner','group']) loop
    p:=gen_random_uuid();own:=gen_random_uuid();guest:=gen_random_uuid();blank:=gen_random_uuid();
    a:=gen_random_uuid();b:=gen_random_uuid();c:=gen_random_uuid();
    perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
    before_stats:=public.amigo_statistics();
    if tool='planner' then
      key_a:='2027-01-04';key_b:='2027-01-05';key_c:='2027-01-06';
      perform public.amigo_action(p,gen_random_uuid(),'createPoll',jsonb_build_object('title','Removal counts','organizerName','Owner','proof',repeat('a',64),
        'voter',own,'voterProof',repeat('b',64),'dates',jsonb_build_object(key_a,'{}'::jsonb,key_b,'{}'::jsonb,key_c,'{}'::jsonb)));
    else
      key_a:=a::text;key_b:=b::text;key_c:=c::text;
      perform public.amigo_choice_action(p,gen_random_uuid(),'createPoll',jsonb_build_object('title','Removal counts','organizerName','Owner','proof',repeat('a',64),
        'voter',own,'voterProof',repeat('b',64),'options',jsonb_build_array(jsonb_build_object('id',a,'label','A'),jsonb_build_object('id',b,'label','B'),jsonb_build_object('id',c,'label','C'))));
    end if;
    perform set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
    if tool='planner' then
      perform public.amigo_action(p,gen_random_uuid(),'signIn',jsonb_build_object('name','Guest','voter',guest,'proof',repeat('c',64)));
      perform public.amigo_action(p,gen_random_uuid(),'signIn',jsonb_build_object('name','No answers','voter',blank,'proof',repeat('d',64)));
      perform public.amigo_submit_ballot(p,gen_random_uuid(),jsonb_build_object('voter',guest,'proof',repeat('c',64),'submissionMode','online','changes',jsonb_build_object(key_a,'yes',key_b,'no',key_c,'none')));
    else
      perform public.amigo_choice_action(p,gen_random_uuid(),'signIn',jsonb_build_object('name','Guest','voter',guest,'proof',repeat('c',64)));
      perform public.amigo_choice_action(p,gen_random_uuid(),'signIn',jsonb_build_object('name','No answers','voter',blank,'proof',repeat('d',64)));
      perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),jsonb_build_object('voter',guest,'proof',repeat('c',64),'submissionMode','online',
        'changes',jsonb_build_object(key_a,'yes',key_b,'no',key_c,'none'),'expectedRevisions',jsonb_build_object(key_a,1,key_b,1,key_c,1)));
    end if;
    counted:=public.amigo_statistics();
    begin
      if tool='planner' then perform public.amigo_action(p,gen_random_uuid(),'removeVoter',jsonb_build_object('voter',guest));
      else perform public.amigo_choice_action(p,gen_random_uuid(),'removeVoter',jsonb_build_object('voter',guest)); end if;
      assert false,'A guest cannot remove participants';
    exception when raise_exception then assert sqlerrm='Ontgrendel eerst de bewerkmodus.'; end;
    assert public.amigo_statistics()=counted,'Rejected actions never count';
    perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
    op:=gen_random_uuid();
    if tool='planner' then perform public.amigo_action(p,op,'removeVoter',jsonb_build_object('voter',guest));
    else perform public.amigo_choice_action(p,op,'removeVoter',jsonb_build_object('voter',guest)); end if;
    counted:=public.amigo_statistics();
    assert (counted->>'removedParticipants')::bigint=(before_stats->>'removedParticipants')::bigint+1;
    assert (counted->>'removedAnswers')::bigint=(before_stats->>'removedAnswers')::bigint+2,'Unanswered rows are excluded';
    -- A retry, a new command for an absent person, and own participation never inflate totals.
    if tool='planner' then
      perform public.amigo_action(p,op,'removeVoter',jsonb_build_object('voter',guest));
      perform public.amigo_apply(p,gen_random_uuid(),'removeVoter',jsonb_build_object('voter',guest));
      perform public.amigo_submit_ballot(p,gen_random_uuid(),jsonb_build_object('voter',own,'proof',repeat('b',64),'submissionMode','online','changes',jsonb_build_object(key_a,'yes')));
      perform public.amigo_action(p,gen_random_uuid(),'edit',jsonb_build_object('organizerParticipation',jsonb_build_object('enabled',false)));
    else
      perform public.amigo_choice_action(p,op,'removeVoter',jsonb_build_object('voter',guest));
      perform public.amigo_choice_action(p,gen_random_uuid(),'removeVoter',jsonb_build_object('voter',guest));
      perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),jsonb_build_object('voter',own,'proof',repeat('b',64),'submissionMode','online','changes',jsonb_build_object(key_a,'yes'),'expectedRevisions',jsonb_build_object(key_a,1)));
      perform public.amigo_choice_action(p,gen_random_uuid(),'edit',jsonb_build_object('organizerParticipation',jsonb_build_object('enabled',false)));
    end if;
    current_stats:=public.amigo_statistics();
    assert current_stats->'removedParticipants'=counted->'removedParticipants' and current_stats->'removedAnswers'=counted->'removedAnswers';
    -- Explicit own-row removal is also excluded, including previously submitted answers.
    if tool='planner' then
      perform public.amigo_action(p,gen_random_uuid(),'edit',jsonb_build_object('organizerParticipation',jsonb_build_object('enabled',true,'voter',own,'proof',repeat('b',64))));
      perform public.amigo_action(p,gen_random_uuid(),'removeVoter',jsonb_build_object('voter',own));
    else
      perform public.amigo_choice_action(p,gen_random_uuid(),'edit',jsonb_build_object('organizerParticipation',jsonb_build_object('enabled',true,'voter',own,'proof',repeat('b',64))));
      perform public.amigo_choice_action(p,gen_random_uuid(),'removeVoter',jsonb_build_object('voter',own));
    end if;
    assert public.amigo_statistics()->'removedParticipants'=counted->'removedParticipants';
    -- A later rollback restores the participant, receipt and counters together.
    begin
      if tool='planner' then perform public.amigo_action(p,gen_random_uuid(),'removeVoter',jsonb_build_object('voter',blank));
      else perform public.amigo_choice_action(p,gen_random_uuid(),'removeVoter',jsonb_build_object('voter',blank)); end if;
      raise exception 'Rollback test';
    exception when raise_exception then assert sqlerrm='Rollback test'; end;
    assert public.amigo_statistics()->'removedParticipants'=counted->'removedParticipants';
    op:=gen_random_uuid();
    if tool='planner' then
      -- The direct command endpoint is counted too, not just the action wrapper.
      perform public.amigo_apply(p,op,'removeVoter',jsonb_build_object('voter',blank));
      perform public.amigo_apply(p,op,'removeVoter',jsonb_build_object('voter',blank));
    else
      perform public.amigo_choice_action(p,op,'removeVoter',jsonb_build_object('voter',blank));
      perform public.amigo_choice_action(p,op,'removeVoter',jsonb_build_object('voter',blank));
    end if;
    current_stats:=public.amigo_statistics();
    assert (current_stats->>'removedParticipants')::bigint=(before_stats->>'removedParticipants')::bigint+2;
    assert (current_stats->>'removedAnswers')::bigint=(before_stats->>'removedAnswers')::bigint+2;
    -- Leave a real participant and answer for cascading automatic cleanup.
    perform set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
    if tool='planner' then
      perform public.amigo_action(p,gen_random_uuid(),'signIn',jsonb_build_object('name','Survivor','voter',guest,'proof',repeat('c',64)));
      perform public.amigo_submit_ballot(p,gen_random_uuid(),jsonb_build_object('voter',guest,'proof',repeat('c',64),'submissionMode','online','changes',jsonb_build_object(key_a,'maybe')));
    else
      perform public.amigo_choice_action(p,gen_random_uuid(),'signIn',jsonb_build_object('name','Survivor','voter',guest,'proof',repeat('c',64)));
      perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),jsonb_build_object('voter',guest,'proof',repeat('c',64),'submissionMode','online','changes',jsonb_build_object(key_a,'maybe'),'expectedRevisions',jsonb_build_object(key_a,1)));
    end if;
    current_stats:=public.amigo_statistics();
    if tool='planner' then update amigo.polls set last_activity_at=now()-interval '91 days' where id=p;
    else update amigo.choice_polls set last_activity_at=now()-interval '91 days' where id=p; end if;
    perform amigo.delete_inactive_polls();
    assert public.amigo_statistics()=current_stats,'Expiry preserves totals and never counts as manual removal';
  end loop;
end $$;
rollback;
