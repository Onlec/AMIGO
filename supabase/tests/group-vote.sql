begin;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
do $$
declare p uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); guest uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
  op uuid:=gen_random_uuid(); result jsonb; options jsonb; before_stats jsonb:=public.amigo_statistics(); baseline timestamptz;
begin
  assert not has_table_privilege('authenticated','amigo.choice_polls','select');
  assert not has_table_privilege('authenticated','amigo.choice_receipts','select');
  assert not has_function_privilege('anon','public.amigo_choice_action(uuid,uuid,text,jsonb)','execute');
  options:=jsonb_build_array(jsonb_build_object('id',a,'label','Restaurant A','description','Terrace'),jsonb_build_object('id',b,'label','Restaurant B'));
  begin
    perform public.amigo_choice_action(p,gen_random_uuid(),'createPoll',jsonb_build_object('title','Bad','organizerName','Mark','proof',repeat('a',64),'options',jsonb_build_array(options->0)));
    assert false,'At least two options';
  exception when raise_exception then assert sqlerrm='group.twoOptions'; end;
  assert not exists(select from amigo.choice_polls where id=p);
  result:=public.amigo_choice_action(p,op,'createPoll',jsonb_build_object('title','Dinner','organizerName','Mark','proof',repeat('a',64),'voter',v,'voterProof',repeat('b',64),'options',options));
  assert (result->>'accepted')::boolean;
  assert result#>>'{session,proof}'=repeat('b',64);
  assert jsonb_array_length(jsonb_path_query_array(result,'$.poll.options.*'))=2;
  assert public.amigo_choice_action(p,op,'createPoll','{}')=result;
  assert not (result->'poll'?'verifier');
  assert public.amigo_choice_can_listen('amigo-choice:'||p::text);
  perform set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
  assert not public.amigo_choice_can_listen('amigo-choice:'||p::text);
  assert not (public.amigo_choice_action_status(p,op)->>'accepted')::boolean;
  perform public.amigo_choice_read(p);
  assert public.amigo_choice_can_listen('amigo-choice:'||p::text);
  begin
    perform public.amigo_choice_action(p,gen_random_uuid(),'edit','{"title":"Forbidden"}');assert false,'Role required';
  exception when raise_exception then assert sqlerrm='Ontgrendel eerst de bewerkmodus.'; end;
  result:=public.amigo_choice_action(p,gen_random_uuid(),'signIn',jsonb_build_object('voter',guest,'name','Guest','proof',repeat('c',64)));
  assert result#>>'{session,voter}'=guest::text;
  begin
    perform public.amigo_choice_action(p,gen_random_uuid(),'signIn',jsonb_build_object('voter',guest,'name','Guest','proof',repeat('d',64)));assert false,'Wrong password';
  exception when raise_exception then assert sqlerrm='Wachtwoord klopt niet.'; end;
  perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),jsonb_build_object('voter',guest,'proof',repeat('c',64),'submissionMode','online',
    'changes',jsonb_build_object(a,'yes',b,'no'),'expectedRevisions',jsonb_build_object(a,1,b,1)));
  perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
  perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),jsonb_build_object('voter',v,'proof',repeat('b',64),'submissionMode','online',
    'changes',jsonb_build_object(a,'maybe',b,'yes'),'expectedRevisions',jsonb_build_object(a,1,b,1)));
  options:=jsonb_set(options,'{0,label}','"Restaurant C"');
  result:=public.amigo_choice_action(p,gen_random_uuid(),'edit',jsonb_build_object('options',options));
  assert not exists(select from amigo.choice_votes where poll_id=p and option_id=a);
  assert (select count(*) from amigo.choice_votes where poll_id=p and option_id=b)=2;
  assert (select revision from amigo.choice_options where poll_id=p and id=a)=2;
  begin
    perform public.amigo_choice_action(p,gen_random_uuid(),'edit',jsonb_build_object('options',jsonb_build_array(options->0,options->0)));assert false,'Duplicate option IDs rejected';
  exception when raise_exception then assert sqlerrm='Deze opdracht is niet geldig.'; end;
  begin
    perform public.amigo_choice_action(p,gen_random_uuid(),'close',jsonb_build_object('option',a,'expectedRevision',1));assert false,'Stale outcome rejected';
  exception when raise_exception then assert sqlerrm='group.optionChanged'; end;
  begin
    perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),jsonb_build_object('voter',v,'proof',repeat('b',64),'submissionMode','online',
      'changes',jsonb_build_object(a,'yes'),'expectedRevisions',jsonb_build_object(a,1)));assert false,'Old revision rejected';
  exception when raise_exception then assert sqlerrm='group.optionChanged'; end;
  begin
    perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),jsonb_build_object('voter',v,'proof',repeat('d',64),'submissionMode','online',
      'changes',jsonb_build_object(a,'yes'),'expectedRevisions',jsonb_build_object(a,2)));assert false,'Wrong voter proof rejected';
  exception when raise_exception then assert sqlerrm='Deze aanmelding is niet geldig. Probeer opnieuw.'; end;
  op:=gen_random_uuid();
  perform public.amigo_choice_submit_ballot(p,op,jsonb_build_object('voter',v,'proof',repeat('b',64),'submissionMode','online',
    'changes',jsonb_build_object(a,'yes'),'expectedRevisions',jsonb_build_object(a,2)));
  perform public.amigo_choice_submit_ballot(p,op,'{}');
  perform public.amigo_choice_action(p,gen_random_uuid(),'close',jsonb_build_object('option',b,'expectedRevision',1));
  begin
    perform public.amigo_choice_action(p,gen_random_uuid(),'edit',jsonb_build_object('options',jsonb_set(options,'{0,label}','"No"')));assert false,'Closed options locked';
  exception when raise_exception then assert sqlerrm='group.reopenFirst'; end;
  begin
    perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),jsonb_build_object('voter',v,'proof',repeat('b',64),'submissionMode','online',
      'changes',jsonb_build_object(a,'no'),'expectedRevisions',jsonb_build_object(a,2)));assert false,'Closed voting blocked';
  exception when raise_exception then assert sqlerrm='group.closed'; end;
  perform public.amigo_choice_action(p,gen_random_uuid(),'edit','{"title":"New title"}');
  perform public.amigo_choice_action(p,gen_random_uuid(),'close',jsonb_build_object('option',a,'expectedRevision',2));
  assert (select final_option from amigo.choice_polls where id=p)=a;
  perform public.amigo_choice_action(p,gen_random_uuid(),'reopen','{}');
  perform public.amigo_choice_action(p,gen_random_uuid(),'edit',jsonb_build_object('organizerParticipation',jsonb_build_object('enabled',false)));
  assert not exists(select from amigo.choice_voters where poll_id=p and id=v);
  op:=gen_random_uuid();
  perform public.amigo_choice_action(p,op,'edit',jsonb_build_object('organizerParticipation',jsonb_build_object('enabled',true,'voter',v,'proof',repeat('b',64))));
  assert public.amigo_choice_action_status(p,op)#>>'{session,proof}'=repeat('b',64),'Participation recovery uses the verified receipt';
  assert exists(select from amigo.choice_voters where poll_id=p and id=v);
  perform public.amigo_choice_lock_organizer(p,gen_random_uuid());
  begin
    perform public.amigo_choice_action(p,gen_random_uuid(),'close',jsonb_build_object('option',a,'expectedRevision',2));assert false,'Logout revokes role';
  exception when raise_exception then assert sqlerrm='Ontgrendel eerst de bewerkmodus.'; end;
  result:=public.amigo_choice_action(p,gen_random_uuid(),'signIn',jsonb_build_object('name','mark','organizerProof',repeat('a',64)));
  assert (result#>>'{session,organizer}')::boolean;
  baseline:=now()-interval '89 days';update amigo.choice_polls set last_activity_at=baseline where id=p;
  perform public.amigo_choice_read(p);
  perform public.amigo_choice_action(p,gen_random_uuid(),'signIn',jsonb_build_object('name','mark','organizerProof',repeat('a',64)));
  perform public.amigo_choice_action(p,gen_random_uuid(),'edit','{"title":"New title"}');
  assert (select last_activity_at from amigo.choice_polls where id=p)=baseline;
  perform amigo.delete_inactive_polls();assert exists(select from amigo.choice_polls where id=p);
  update amigo.choice_polls set last_activity_at=now()-interval '90 days' where id=p;
  perform amigo.delete_inactive_polls();assert not exists(select from amigo.choice_polls where id=p);
  assert not exists(select from amigo.choice_receipts where poll_id=p);
  assert public.amigo_statistics()=before_stats,'Choice activity must not change date statistics';
end $$;
rollback;
