begin;
do $$
declare
  tool text; tables text[]; p uuid; owner uuid; voter uuid; first_option uuid; second_option uuid;
  actor uuid:=gen_random_uuid(); visitor uuid:=gen_random_uuid(); create_op uuid; toggle_op uuid; login_op uuid;
  body jsonb; edit_body jsonb; ballot jsonb; result jsonb; snapshot jsonb; identity jsonb; alias_id uuid; alias_name text; revision integer;
begin
  assert not has_function_privilege('anon','public.amigo_participant_salt(uuid,text,text)','execute');
  assert not has_function_privilege('authenticated','amigo.participant_identity(text,uuid,jsonb)','execute');
  assert not has_function_privilege('authenticated','public.amigo_apply(uuid,uuid,text,jsonb)','execute');
  assert not has_table_privilege('authenticated','amigo.participant_aliases','select');
  foreach tool in array array['planner','group-vote','bring'] loop
    tables:=amigo.tool_tables(tool);p:=gen_random_uuid();owner:=gen_random_uuid();voter:=gen_random_uuid();
    first_option:=gen_random_uuid();second_option:=gen_random_uuid();create_op:=gen_random_uuid();toggle_op:=gen_random_uuid();login_op:=gen_random_uuid();
    perform set_config('request.jwt.claim.sub',actor::text,true);
    body:=jsonb_build_object('title','Private participants','organizerName','Secret Owner','proof',repeat('a',64),'voter',owner,'voterProof',repeat('b',64));
    if tool='planner' then body:=body||'{"dates":{"2027-01-01":{},"2027-01-02":{}}}'::jsonb;
    elsif tool='group-vote' then body:=body||jsonb_build_object('options',jsonb_build_array(jsonb_build_object('id',first_option,'label','First'),jsonb_build_object('id',second_option,'label','Second')));
    else body:=body||jsonb_build_object('items',jsonb_build_array(jsonb_build_object('id',first_option,'label','Cups','quantity',4))); end if;
    execute format('select public.%I($1,$2,''createPoll'',$3)',tables[5]||'_action') into result using p,create_op,body;
    assert result->'poll'->>'anonymous'='false';
    execute format('select public.%I($1,$2,''signIn'',$3)',tables[5]||'_action') into result using p,login_op,
      jsonb_build_object('name','Secret Guest','voter',voter,'proof',repeat('c',64));
    -- Restore organiser access after signing in as someone else on this actor.
    execute format('select public.%I($1,$2,''signIn'',$3)',tables[5]||'_action') into result using p,gen_random_uuid(),
      jsonb_build_object('name','Secret Owner','organizerProof',repeat('a',64),'voter',owner,'proof',repeat('b',64));
    ballot:=jsonb_build_object('voter',owner,'proof',repeat('b',64),'submissionMode','online');
    if tool='bring' then
      ballot:=ballot||jsonb_build_object('item',first_option,'quantity',2,'expectedAmount',0,'expectedRevision',1);
      execute format('select public.%I($1,$2,''claim'',$3)',tables[5]||'_action') into result using p,gen_random_uuid(),ballot;
      edit_body:=jsonb_build_object('title','Private participants','description','','expectedRevision',1,'items',body->'items');
    else
      ballot:=ballot||case when tool='planner' then '{"changes":{"2027-01-01":"yes"}}'::jsonb else jsonb_build_object('changes',jsonb_build_object(first_option,'yes'),'expectedRevisions',jsonb_build_object(first_option,1)) end;
      execute format('select public.%I($1,$2,$3)',tables[5]||'_submit_ballot') using p,gen_random_uuid(),ballot;
      edit_body:='{}';
    end if;
    edit_body:=edit_body||'{"anonymous":true,"expectedAnonymityRevision":0}'::jsonb;
    begin
      execute format('select public.%I($1,$2,''edit'',$3)',tables[5]||'_action') using p,gen_random_uuid(),edit_body;
      raise exception using errcode='XX000',message='Unconfirmed mode change';
    exception when raise_exception then assert sqlerrm='anonymous.confirmRequired'; end;
    edit_body:=edit_body||'{"confirmAnonymityReset":true}'::jsonb;
    execute format('select public.%I($1,$2,''edit'',$3)',tables[5]||'_action') into result using p,toggle_op,edit_body;
    snapshot:=result->'poll';
    assert snapshot->>'anonymous'='true' and snapshot->>'anonymityRevision'='1';
    assert position('Secret Guest' in snapshot::text)=0 and position('Secret Owner' in snapshot::text)=0;
    assert not (snapshot->'votes' ? owner::text) and not (snapshot->'votes' ? voter::text);
    execute format('select count(*) from amigo.%I where poll_id=$1',tables[4]) into revision using p;
    assert revision=0;
    assert (select count(*) from jsonb_each(snapshot->'votes'))=2;
    if tool='planner' then assert (select count(*) from jsonb_each(snapshot->'dates'))=2;
    elsif tool='group-vote' then assert snapshot->'options' ? first_option::text and snapshot->'options' ? second_option::text;
    else assert snapshot->'items' ? first_option::text; end if;
    -- Retries must not toggle again or delete a later answer.
    execute format('select public.%I($1,$2,''edit'',$3)',tables[5]||'_action') into result using p,toggle_op,edit_body;
    assert result->'poll'->>'anonymityRevision'='1';
    begin
      if tool='bring' then execute format('select public.%I($1,$2,''claim'',$3)',tables[5]||'_action') using p,gen_random_uuid(),ballot;
      else execute format('select public.%I($1,$2,$3)',tables[5]||'_submit_ballot') using p,gen_random_uuid(),ballot; end if;
      raise exception using errcode='XX000',message='Stale answer after reset';
    exception when raise_exception then assert sqlerrm='anonymous.changed'; end;
    perform set_config('request.jwt.claim.sub',visitor::text,true);
    execute format('select public.%I($1)',tables[5]||'_read') into snapshot using p;
    assert snapshot->>'organizerVoter' is null and snapshot->>'organizerName'='';
    assert public.amigo_participant_salt(p,tool,'secret guest')=voter;
    assert position(voter::text in snapshot::text)=0;
    assert public.amigo_participant_identity(p,tool,voter,repeat('d',64)) is null;
    identity:=public.amigo_participant_identity(p,tool,voter,repeat('c',64));
    assert identity->>'signInName'='Secret Guest';
    assert position('signInName' in snapshot::text)=0;
    alias_id:=(identity->>'publicVoter')::uuid;alias_name:=identity->>'name';
    assert alias_id<>voter and alias_name<>'Secret Guest' and alias_name ~ '^[A-Z][a-z]+ [A-Z][a-z]+';
    assert snapshot#>>array['votes',alias_id::text,'name']=alias_name;
    execute format('select public.%I($1,$2,''signIn'',$3)',tables[5]||'_action') into result using p,gen_random_uuid(),
      jsonb_build_object('name','Secret Guest','voter',voter,'proof',repeat('c',64),'alias','Chosen name');
    assert result->'session'->>'name'=alias_name and result->'session'->>'publicVoter'=alias_id::text;
    assert result->'session'->>'voter'=voter::text;
    -- Old actor-bound receipts are sanitised with the current alias too.
    perform set_config('request.jwt.claim.sub',actor::text,true);
    execute format('select public.%I($1,$2)',tables[5]||'_action_status') into result using p,login_op;
    assert result->'session'->>'name'=alias_name and result->'session'->>'signInName'='Secret Guest';
    assert position('Secret Guest' in (result->'poll')::text)=0;
    ballot:=ballot||'{"expectedAnonymityRevision":1}'::jsonb;
    if tool='bring' then execute format('select public.%I($1,$2,''claim'',$3)',tables[5]||'_action') using p,gen_random_uuid(),ballot;
    else execute format('select public.%I($1,$2,$3)',tables[5]||'_submit_ballot') using p,gen_random_uuid(),ballot; end if;
    execute format('select public.%I($1,$2,''edit'',$3)',tables[5]||'_action') into result using p,toggle_op,edit_body;
    execute format('select count(*) from amigo.%I where poll_id=$1',tables[4]) into revision using p;
    assert revision=1;
    edit_body:=edit_body||'{"anonymous":false,"expectedAnonymityRevision":1}'::jsonb;
    if tool='bring' then edit_body:=edit_body||jsonb_build_object('expectedRevision',2); end if;
    execute format('select public.%I($1,$2,''edit'',$3)',tables[5]||'_action') into result using p,gen_random_uuid(),edit_body;
    assert result->'poll'->>'anonymous'='false' and result->'poll'->>'anonymityRevision'='2';
    assert result->'poll'#>>array['votes',voter::text,'name']='Secret Guest';
    execute format('select count(*) from amigo.%I where poll_id=$1',tables[4]) into revision using p;
    assert revision=0;
    execute format('delete from amigo.%I where id=$1',tables[1]) using p;
    assert not exists(select from amigo.participant_aliases a where a.poll_id=p);
  end loop;
  -- Anonymous creation also works without organiser participation. Large groups
  -- receive unique names, and a public alias can be removed without knowing a name.
  foreach tool in array array['planner','group-vote','bring'] loop
    tables:=amigo.tool_tables(tool);p:=gen_random_uuid();owner:=gen_random_uuid();first_option:=gen_random_uuid();second_option:=gen_random_uuid();
    perform set_config('request.jwt.claim.sub',actor::text,true);
    body:=jsonb_build_object('title','Anonymous from the start','anonymous',true,'organizerName','Secret Owner','proof',repeat('a',64));
    if tool='planner' then body:=body||'{"dates":{"2027-01-01":{}}}'::jsonb;
    elsif tool='group-vote' then body:=body||jsonb_build_object('options',jsonb_build_array(jsonb_build_object('id',first_option,'label','First'),jsonb_build_object('id',second_option,'label','Second')));
    else body:=body||jsonb_build_object('voter',owner,'voterProof',repeat('b',64),'items',jsonb_build_array(jsonb_build_object('id',first_option,'label','Cups','quantity',4))); end if;
    execute format('select public.%I($1,$2,''createPoll'',$3)',tables[5]||'_action') into result using p,gen_random_uuid(),body;
    assert result->'poll'->>'anonymous'='true';
    assert position('Secret Owner' in (result->'poll')::text)=0;
    for revision in 1..120 loop
      execute format('insert into amigo.%I(poll_id,id,name,verifier) values($1,$2,$3,$4)',tables[2]) using p,gen_random_uuid(),'Private Participant '||revision,repeat('c',64);
    end loop;
    assert (select count(distinct alias) from amigo.participant_aliases a where a.poll_id=p)>=120;
    execute format('select public.%I($1)',tables[5]||'_read') into snapshot using p;
    assert position('Private Participant' in snapshot::text)=0;
    select a.public_id,a.alias,a.voter into alias_id,alias_name,voter from amigo.participant_aliases a where a.poll_id=p and a.voter<>owner limit 1;
    execute format('select public.%I($1,$2,''removeVoter'',$3)',tables[5]||'_action') using p,gen_random_uuid(),jsonb_build_object('voter',alias_id);
    assert public.amigo_participant_identity(p,tool,voter,repeat('c',64)) is null;
    -- Closing followed by a confirmed mode change must reopen for fresh answers.
    execute format('select public.%I($1,$2,''close'',$3)',tables[5]||'_action') using p,gen_random_uuid(),
      case when tool='planner' then '{"day":"2027-01-01"}'::jsonb else jsonb_build_object('option',first_option,'expectedRevision',1) end;
    edit_body:='{"anonymous":false,"expectedAnonymityRevision":0,"confirmAnonymityReset":true}';
    if tool='bring' then edit_body:=edit_body||jsonb_build_object('title','Anonymous from the start','description','','expectedRevision',2,'items',body->'items'); end if;
    execute format('select public.%I($1,$2,''edit'',$3)',tables[5]||'_action') into result using p,gen_random_uuid(),edit_body;
    assert result->'poll'->>'status'='open' and result->'poll'->>'anonymityRevision'='1';
    execute format('delete from amigo.%I where id=$1',tables[1]) using p;
  end loop;
end $$;
rollback;
