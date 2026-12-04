begin;
do $$
declare tool text; tables text[]; p uuid; owner uuid; guest uuid; a uuid; b uuid; result jsonb; before_export jsonb;
  actor_a uuid:=gen_random_uuid(); actor_b uuid:=gen_random_uuid(); actor_c uuid:=gen_random_uuid(); op uuid; body jsonb; alias_name text; stats jsonb;
begin
  assert not has_table_privilege('authenticated','amigo.recovery_credentials','select');
  assert not has_table_privilege('authenticated','amigo.recovery_receipts','select');
  assert not has_function_privilege('anon','public.amigo_recovery(uuid,text,uuid,text,jsonb)','execute');
  foreach tool in array array['planner','group-vote','bring'] loop
    tables:=amigo.tool_tables(tool);p:=gen_random_uuid();owner:=gen_random_uuid();guest:=gen_random_uuid();a:=gen_random_uuid();b:=gen_random_uuid();
    perform set_config('request.jwt.claim.sub',actor_a::text,true);
    body:=jsonb_build_object('title','Recover without changing content','organizerName','Owner','proof',repeat('a',64),'voter',owner,'voterProof',repeat('b',64),'anonymous',true);
    if tool='planner' then body:=body||'{"dates":{"2027-01-01":{}}}'::jsonb;
    elsif tool='group-vote' then body:=body||jsonb_build_object('options',jsonb_build_array(jsonb_build_object('id',a,'label','First'),jsonb_build_object('id',b,'label','Second')));
    else body:=body||jsonb_build_object('items',jsonb_build_array(jsonb_build_object('id',a,'label','Cups','quantity',5))); end if;
    execute format('select public.%I($1,$2,''createPoll'',$3)',tables[5]||'_action') into result using p,gen_random_uuid(),body;
    perform set_config('request.jwt.claim.sub',actor_b::text,true);
    execute format('select public.%I($1,$2,''signIn'',$3)',tables[5]||'_action') into result using p,gen_random_uuid(),jsonb_build_object('name','Guest','voter',guest,'proof',repeat('c',64));
    alias_name:=result#>>'{session,name}';
    body:=jsonb_build_object('voter',guest,'proof',repeat('c',64),'submissionMode','online');
    if tool='bring' then
      execute format('select public.%I($1,$2,''claim'',$3)',tables[5]||'_action') using p,gen_random_uuid(),body||jsonb_build_object('item',a,'quantity',2,'expectedAmount',0,'expectedRevision',1);
    else
      execute format('select public.%I($1,$2,$3)',tables[5]||'_submit_ballot') using p,gen_random_uuid(),body||case when tool='planner' then '{"changes":{"2027-01-01":"yes"}}'::jsonb else jsonb_build_object('changes',jsonb_build_object(a,'yes'),'expectedRevisions',jsonb_build_object(a,1)) end;
    end if;
    before_export:=public.amigo_export_participation(p,tool,body);stats:=public.amigo_statistics();
    op:=gen_random_uuid();body:=body||jsonb_build_object('name','Guest','nextRecoveryProof',repeat('d',64));
    result:=public.amigo_recovery(p,tool,op,'issue',body);
    assert result->>'accepted'='true' and result->'session'='null'::jsonb;
    assert public.amigo_recovery(p,tool,op,'issue',body)=result,'Issue retry does not rotate code';
    assert not exists(select from amigo.recovery_credentials where code_hash=repeat('d',64));
    perform set_config('request.jwt.claim.sub',actor_a::text,true);
    assert public.amigo_recovery_status(p,tool,op)='{"accepted":false}'::jsonb,'Another actor cannot recover a receipt';
    begin
      perform public.amigo_recovery(p,tool,gen_random_uuid(),'issue',jsonb_build_object('name','Guest','voter',owner,'proof',repeat('b',64),'nextRecoveryProof',repeat('e',64)));
      raise exception using errcode='XX000',message='Organiser took over another identity';
    exception when raise_exception then assert sqlerrm='recovery.invalid'; end;
    perform set_config('request.jwt.claim.sub',actor_c::text,true);
    begin
      perform public.amigo_recovery(p,tool,gen_random_uuid(),'reset',jsonb_build_object('name','Guest','voter',guest,'recoveryProof',repeat('e',64),'newProof',repeat('f',64),'nextRecoveryProof',repeat('e',64)));
      raise exception using errcode='XX000',message='Wrong code accepted';
    exception when raise_exception then assert sqlerrm='recovery.invalid'; end;
    op:=gen_random_uuid();body:=jsonb_build_object('name','Guest','voter',guest,'recoveryProof',repeat('d',64),'newProof',repeat('f',64),'nextRecoveryProof',repeat('e',64));
    result:=public.amigo_recovery(p,tool,op,'reset',body);
    assert result#>>'{session,signInName}'='Guest' and result#>>'{session,name}'=alias_name and result#>>'{session,proof}'=repeat('f',64);
    assert result#>>'{session,organizer}'='false';
    assert public.amigo_recovery(p,tool,op,'reset',body)=result,'Reset retry is idempotent';
    assert public.amigo_recovery_status(p,tool,op)=result,'Lost response can be checked';
    result:=public.amigo_export_participation(p,tool,jsonb_build_object('voter',guest,'proof',repeat('f',64)));
    assert result->'responses'=before_export->'responses' and result->'subject'=before_export->'subject';
    begin
      perform public.amigo_export_participation(p,tool,jsonb_build_object('voter',guest,'proof',repeat('c',64)));
      raise exception using errcode='XX000',message='Old proof still valid';
    exception when raise_exception then assert sqlerrm='dataExport.signInRequired'; end;
    begin
      perform public.amigo_recovery(p,tool,gen_random_uuid(),'reset',body);
      raise exception using errcode='XX000',message='Spent code reusable';
    exception when raise_exception then assert sqlerrm='recovery.invalid'; end;
    assert public.amigo_statistics()=stats,'Recovery does not alter aggregate activity statistics';
    -- Password change from an owner session revokes every other owner actor.
    perform set_config('request.jwt.claim.sub',actor_b::text,true);
    execute format('select public.%I($1,$2,''signIn'',$3)',tables[5]||'_action') using p,gen_random_uuid(),jsonb_build_object('name','Owner','voter',owner,'proof',repeat('b',64),'organizerProof',repeat('a',64));
    perform set_config('request.jwt.claim.sub',actor_a::text,true);
    result:=public.amigo_recovery(p,tool,gen_random_uuid(),'password',jsonb_build_object('name','Owner','voter',owner,'newProof',repeat('1',64),'newOrganizerProof',repeat('2',64),'nextRecoveryProof',repeat('3',64)));
    assert result#>>'{session,organizer}'='true';
    execute format('select to_jsonb(organizer) from amigo.%I where poll_id=$1 and actor=$2',tables[3]) into result using p,actor_b;
    assert result='false'::jsonb,'Other owner actors lose management rights';
    perform set_config('request.jwt.claim.sub',actor_b::text,true);
    begin
      perform public.amigo_recovery(p,tool,gen_random_uuid(),'password',jsonb_build_object('name','Owner','voter',owner,'newProof',repeat('4',64),'newOrganizerProof',repeat('5',64),'nextRecoveryProof',repeat('6',64)));
      raise exception using errcode='XX000',message='Revoked owner regained access';
    exception when raise_exception then assert sqlerrm='recovery.invalid'; end;
    execute format('delete from amigo.%I where poll_id=$1 and id=$2',tables[2]) using p,guest;
    assert not exists(select from amigo.recovery_credentials c where c.poll_id=p and subject='voter:'||guest::text);
    if tool<>'bring' then
      -- An organiser without a voting row retains their own independent recovery.
      execute format('update amigo.%I set %I=null where id=$1',tables[1],case tool when 'planner' then 'organizer_voter_id' else 'organizer_voter' end) using p;
      execute format('delete from amigo.%I where poll_id=$1 and id=$2',tables[2]) using p,owner;
      perform set_config('request.jwt.claim.sub',actor_a::text,true);
      result:=public.amigo_recovery(p,tool,gen_random_uuid(),'password',jsonb_build_object('name','Owner','newOrganizerProof',repeat('7',64),'nextRecoveryProof',repeat('8',64)));
      assert result#>>'{session,organizer}'='true' and result#>>'{session,voter}' is null and result#>>'{session,signInName}'='Owner';
      perform set_config('request.jwt.claim.sub',actor_c::text,true);
      result:=public.amigo_recovery(p,tool,gen_random_uuid(),'reset',jsonb_build_object('name','Owner','recoveryProof',repeat('8',64),'newOrganizerProof',repeat('9',64),'nextRecoveryProof',repeat('a',64)));
      assert result#>>'{session,organizer}'='true' and result#>>'{session,voter}' is null;
    end if;
    execute format('delete from amigo.%I where id=$1',tables[1]) using p;
    assert not exists(select from amigo.recovery_credentials c where c.poll_id=p);
    assert not exists(select from amigo.recovery_receipts r where r.poll_id=p);
  end loop;
end $$;
rollback;
