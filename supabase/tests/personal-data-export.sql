begin;
do $$
declare tool text; tables text[]; p uuid; owner uuid; guest uuid; a uuid; b uuid; body jsonb; ballot jsonb;
  result jsonb; guest_alias text; before_activity timestamptz; before_stats jsonb; owner_actor uuid:=gen_random_uuid(); guest_actor uuid:=gen_random_uuid();
begin
  assert not has_function_privilege('anon','public.amigo_export_participation(uuid,text,jsonb)','execute');
  assert has_function_privilege('authenticated','public.amigo_export_participation(uuid,text,jsonb)','execute');
  foreach tool in array array['planner','group-vote','bring'] loop
    tables:=amigo.tool_tables(tool);p:=gen_random_uuid();owner:=gen_random_uuid();guest:=gen_random_uuid();a:=gen_random_uuid();b:=gen_random_uuid();
    perform set_config('request.jwt.claim.sub',owner_actor::text,true);
    body:=jsonb_build_object('title','Shared context','description','My created description','organizerName','Event Owner',
      'proof',repeat('a',64),'voter',owner,'voterProof',repeat('b',64),'anonymous',true);
    if tool='planner' then body:=body||'{"dates":{"2027-01-01":{},"2027-01-02":{}}}'::jsonb;
    elsif tool='group-vote' then body:=body||jsonb_build_object('options',jsonb_build_array(jsonb_build_object('id',a,'label','First'),jsonb_build_object('id',b,'label','Second')));
    else body:=body||jsonb_build_object('items',jsonb_build_array(jsonb_build_object('id',a,'label','Cups','quantity',5),jsonb_build_object('id',b,'label','Bread','quantity',3))); end if;
    execute format('select public.%I($1,$2,''createPoll'',$3)',tables[5]||'_action') into result using p,gen_random_uuid(),body;
    perform set_config('request.jwt.claim.sub',guest_actor::text,true);
    execute format('select public.%I($1,$2,''signIn'',$3)',tables[5]||'_action') into result using p,gen_random_uuid(),
      jsonb_build_object('name','Other Participant Secret','voter',guest,'proof',repeat('c',64));
    guest_alias:=result#>>'{session,name}';
    ballot:=jsonb_build_object('voter',guest,'proof',repeat('c',64),'submissionMode','online','expectedVotingRevision',0);
    if tool='bring' then
      ballot:=ballot||jsonb_build_object('item',a,'quantity',2,'expectedAmount',0,'expectedRevision',1);
      execute format('select public.%I($1,$2,''claim'',$3)',tables[5]||'_action') using p,gen_random_uuid(),ballot;
    else
      ballot:=ballot||case when tool='planner' then '{"changes":{"2027-01-01":"no"}}'::jsonb else jsonb_build_object('changes',jsonb_build_object(a,'no'),'expectedRevisions',jsonb_build_object(a,1)) end;
      execute format('select public.%I($1,$2,$3)',tables[5]||'_submit_ballot') using p,gen_random_uuid(),ballot;
    end if;
    perform set_config('request.jwt.claim.sub',owner_actor::text,true);
    ballot:=ballot||jsonb_build_object('voter',owner,'proof',repeat('b',64));
    if tool='bring' then
      ballot:=ballot||'{"quantity":1}'::jsonb;
      execute format('select public.%I($1,$2,''claim'',$3)',tables[5]||'_action') using p,gen_random_uuid(),ballot;
    else
      ballot:=ballot||case when tool='planner' then '{"changes":{"2027-01-01":"yes"}}'::jsonb else jsonb_build_object('changes',jsonb_build_object(a,'yes')) end;
      execute format('select public.%I($1,$2,$3)',tables[5]||'_submit_ballot') using p,gen_random_uuid(),ballot;
    end if;
    execute format('select last_activity_at from amigo.%I where id=$1',tables[1]) into before_activity using p;
    before_stats:=public.amigo_statistics();
    result:=public.amigo_export_participation(p,tool,jsonb_build_object('voter',owner,'proof',repeat('b',64)));
    assert result->>'schemaVersion'='1';
    assert result#>>'{event,id}'=p::text and result#>>'{event,tool}'=tool;
    assert result#>>'{subject,signInName}'='Event Owner';
    assert result#>>'{subject,displayName}'<>'Event Owner';
    assert result#>'{subject,roles}'='["participant","organizer"]'::jsonb;
    assert result#>>'{event,createdContent,description}'='My created description';
    assert jsonb_array_length(result->'responses')=2;
    if tool='bring' then
      assert result#>>'{responses,0,quantityReserved}'='1' and result#>>'{responses,1,quantityReserved}'='0';
      assert not (result->'responses'->0 ? 'available');
    else assert result#>>'{responses,0,answer}'='yes' and result#>>'{responses,1,answer}' is null; end if;
    assert position('Other Participant Secret' in result::text)=0 and position(guest_alias in result::text)=0 and position(guest::text in result::text)=0;
    assert position(repeat('a',64) in result::text)=0 and position(repeat('b',64) in result::text)=0 and position(owner_actor::text in result::text)=0;
    assert not (result ? 'proof' or result ? 'verifier' or result ? 'votes' or result ? 'claims');
    -- Check read-only behaviour independently of the response shape.
    assert public.amigo_statistics()=before_stats;
    execute format('select to_jsonb(last_activity_at=$2) from amigo.%I where id=$1',tables[1]) into result using p,before_activity;
    assert result='true'::jsonb;
    begin
      perform public.amigo_export_participation(p,tool,jsonb_build_object('voter',guest,'proof',repeat('b',64),'organizer',true));
      raise exception using errcode='XX000',message='Organiser exported another participant';
    exception when raise_exception then assert sqlerrm='dataExport.signInRequired'; end;
    begin
      perform public.amigo_export_participation(p,tool,jsonb_build_object('voter',gen_random_uuid(),'proof',repeat('c',64)));
      raise exception using errcode='XX000',message='Unknown participant exported';
    exception when raise_exception then assert sqlerrm='dataExport.signInRequired'; end;
    -- Even an organiser actor exporting another verified profile only gets that profile.
    result:=public.amigo_export_participation(p,tool,jsonb_build_object('voter',guest,'proof',repeat('c',64)));
    assert result#>>'{subject,signInName}'='Other Participant Secret';
    assert result#>'{subject,roles}'='["participant"]'::jsonb and not (result->'event' ? 'createdContent');
    assert position('Event Owner' in result::text)=0;
    perform set_config('request.jwt.claim.sub',guest_actor::text,true);
    begin
      perform public.amigo_export_participation(p,tool,'{"organizer":true}');
      raise exception using errcode='XX000',message='Unverified organiser exported';
    exception when raise_exception then assert sqlerrm='dataExport.signInRequired'; end;
    perform set_config('request.jwt.claim.sub',owner_actor::text,true);
    execute format('select public.%I($1,$2,''close'',$3)',tables[5]||'_action') using p,gen_random_uuid(),case when tool='planner' then '{"day":"2027-01-01"}'::jsonb else jsonb_build_object('option',a,'expectedRevision',1) end;
    result:=public.amigo_export_participation(p,tool,jsonb_build_object('voter',owner,'proof',repeat('b',64)));
    assert result#>>'{event,status}'='closed';
    execute format('select public.%I($1,$2)',tables[5]||'_lock_organizer') using p,gen_random_uuid();
    begin
      perform public.amigo_export_participation(p,tool,'{}');
      raise exception using errcode='XX000',message='Signed-out organiser exported';
    exception when raise_exception then assert sqlerrm='dataExport.signInRequired'; end;
    execute format('delete from amigo.%I where id=$1',tables[1]) using p;
    begin
      perform public.amigo_export_participation(p,tool,jsonb_build_object('voter',owner,'proof',repeat('b',64)));
      raise exception using errcode='XX000',message='Deleted event exported';
    exception when raise_exception then assert sqlerrm='dataExport.missing'; end;
  end loop;
  -- An organiser without a voting row can still export their own created content.
  foreach tool in array array['planner','group-vote'] loop
    tables:=amigo.tool_tables(tool);p:=gen_random_uuid();a:=gen_random_uuid();b:=gen_random_uuid();
    body:=jsonb_build_object('title','No participation','description','My setup','organizerName','Non-voting Owner','proof',repeat('a',64));
    if tool='planner' then body:=body||'{"dates":{"2027-01-01":{}}}'::jsonb;
    else body:=body||jsonb_build_object('options',jsonb_build_array(jsonb_build_object('id',a,'label','First'),jsonb_build_object('id',b,'label','Second')));end if;
    execute format('select public.%I($1,$2,''createPoll'',$3)',tables[5]||'_action') using p,gen_random_uuid(),body;
    result:=public.amigo_export_participation(p,tool,'{}');
    assert result#>>'{subject,participantId}' is null and result#>>'{subject,signInName}'='Non-voting Owner';
    assert result#>'{subject,roles}'='["organizer"]'::jsonb;
    assert result#>>'{event,createdContent,description}'='My setup';
  end loop;
  perform set_config('request.jwt.claim.sub','',true);
  begin
    perform public.amigo_export_participation(p,'planner','{}');
    raise exception using errcode='XX000',message='Missing session exported';
  exception when raise_exception then assert sqlerrm='dataExport.signInRequired'; end;
end $$;
rollback;
