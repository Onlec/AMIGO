begin;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
do $$
declare prefix text; p uuid; rejected uuid; owner uuid; first_item uuid; second_item uuid;
  body jsonb; changed jsonb; result jsonb; field_name text; reason text; long_value text;
  table_name text; trigger_name text; snapshot jsonb; old_title text:=repeat('old',50); stored text;
begin
  assert amigo.text_units('')=0;
  assert amigo.text_units('é')=1;
  assert amigo.text_units('😀')=2,'Database matches HTML maxlength for supplementary Unicode';
  foreach prefix in array array['amigo','amigo_choice','amigo_bring'] loop
    p:=gen_random_uuid();owner:=gen_random_uuid();first_item:=gen_random_uuid();second_item:=gen_random_uuid();
    body:=jsonb_build_object('title',repeat('t',120),'description',repeat('d',1000),'organizerName',repeat('n',60),
      'proof',repeat('a',64),'voter',owner,'voterProof',repeat('b',64));
    if prefix='amigo' then body:=body||'{"dates":{"2027-01-01":{}}}';
    elsif prefix='amigo_choice' then body:=body||jsonb_build_object('options',jsonb_build_array(
      jsonb_build_object('id',first_item,'label',repeat('😀',60),'description',repeat('e',500)),jsonb_build_object('id',second_item,'label','Other','description','')));
    else body:=body||jsonb_build_object('items',jsonb_build_array(jsonb_build_object('id',first_item,'label',repeat('😀',60),'description',repeat('e',500),'quantity',2)));
    end if;
    execute format('select public.%I($1,$2,''createPoll'',$3)',prefix||'_action') into result using p,gen_random_uuid(),body;
    assert (result->>'accepted')::boolean,'Exact boundaries must be accepted';
    foreach field_name in array array['title','description','organizerName'] loop
      reason:=case field_name when 'organizerName' then 'limits.name' else 'limits.'||field_name end;
      long_value:=repeat('x',case field_name when 'title' then 121 when 'description' then 1001 else 61 end);
      rejected:=gen_random_uuid();snapshot:=public.amigo_statistics();
      begin
        execute format('select public.%I($1,$2,''createPoll'',$3)',prefix||'_action') using rejected,gen_random_uuid(),jsonb_set(body,array[field_name],to_jsonb(long_value));
        assert false,'Oversized creation must fail';
      exception when raise_exception then assert sqlerrm=reason,sqlerrm;end;
      execute format('select public.%I($1)',prefix||'_read') into result using rejected;
      assert result is null,'Rejected creation leaves no poll';
      assert public.amigo_statistics()=snapshot,'Rejected text must not affect statistics';
    end loop;
    begin
      execute format('select public.%I($1,$2,''signIn'',$3)',prefix||'_action') using p,gen_random_uuid(),
        jsonb_build_object('name',repeat('g',61),'voter',gen_random_uuid(),'proof',repeat('c',64));
      assert false,'New participant name is limited';
    exception when raise_exception then assert sqlerrm='limits.name',sqlerrm;end;
    changed:=body||jsonb_build_object('title',repeat('t',121),'expectedRevision',1,'added','[]'::jsonb,'removed','[]'::jsonb);
    begin
      execute format('select public.%I($1,$2,''edit'',$3)',prefix||'_action') using p,gen_random_uuid(),changed;
      assert false,'Oversized title edits must fail';
    exception when raise_exception then assert sqlerrm='limits.title',sqlerrm;end;
    if prefix<>'amigo' then
      foreach field_name in array array['label','description'] loop
        reason:=case field_name when 'label' then 'limits.item' else 'limits.note' end;
        long_value:=case field_name when 'label' then repeat('😀',61) else repeat('e',501) end;
        changed:=jsonb_set(body,array[case prefix when 'amigo_choice' then 'options' else 'items' end,'0',field_name],to_jsonb(long_value));
        begin
          execute format('select public.%I($1,$2,''createPoll'',$3)',prefix||'_action') using gen_random_uuid(),gen_random_uuid(),changed;
          assert false,'Oversized item text must fail';
        exception when raise_exception then assert sqlerrm=reason,sqlerrm;end;
      end loop;
    end if;
    table_name:=case prefix when 'amigo' then 'polls' when 'amigo_choice' then 'choice_polls' else 'bring_lists' end;
    trigger_name:=case prefix when 'amigo' then 'poll_text_limits' when 'amigo_choice' then 'choice_poll_text_limits' else 'bring_list_text_limits' end;
    -- Simulate text saved before this migration, without weakening its public APIs.
    execute format('alter table amigo.%I disable trigger %I',table_name,trigger_name);
    execute format('update amigo.%I set title=$1 where id=$2',table_name) using old_title,p;
    execute format('alter table amigo.%I enable trigger %I',table_name,trigger_name);
    changed:=body||jsonb_build_object('title',old_title,'description','Updated description','expectedRevision',1,'added','[]'::jsonb,'removed','[]'::jsonb);
    execute format('select public.%I($1,$2,''edit'',$3)',prefix||'_action') into result using p,gen_random_uuid(),changed;
    assert result#>>'{poll,title}'=old_title,'Unrelated edits preserve the complete existing title';
    changed:=changed||jsonb_build_object('title',left(old_title,140),'expectedRevision',2);
    execute format('select public.%I($1,$2,''edit'',$3)',prefix||'_action') into result using p,gen_random_uuid(),changed;
    assert length(result#>>'{poll,title}')=140,'Long existing titles may be shortened without truncation';
    begin
      execute format('select public.%I($1,$2,''edit'',$3)',prefix||'_action') using p,gen_random_uuid(),changed||jsonb_build_object('title',old_title,'expectedRevision',3);
      assert false,'An old title cannot grow again';
    exception when raise_exception then assert sqlerrm='limits.title',sqlerrm;end;
    if prefix='amigo_choice' then
      perform public.amigo_choice_submit_ballot(p,gen_random_uuid(),jsonb_build_object('voter',owner,'proof',repeat('b',64),'submissionMode','online',
        'changes',jsonb_build_object(first_item,'yes'),'expectedRevisions',jsonb_build_object(first_item,1)));
      changed:=jsonb_set(body,array['options','0','label'],to_jsonb(repeat('x',121)))||jsonb_build_object('title',left(old_title,140));
      begin
        perform public.amigo_choice_action(p,gen_random_uuid(),'edit',changed);assert false,'Invalid option must fail atomically';
      exception when raise_exception then assert sqlerrm='limits.item';end;
      assert exists(select from amigo.choice_votes where poll_id=p and voter=owner and option_id=first_item and value='yes'),'Text rejection rolls back answer invalidation';
    end if;
    if prefix<>'amigo' then
      table_name:=case prefix when 'amigo_choice' then 'choice_options' else 'bring_items' end;
      trigger_name:=case prefix when 'amigo_choice' then 'choice_option_text_limits' else 'bring_item_text_limits' end;
      execute format('alter table amigo.%I disable trigger %I',table_name,trigger_name);
      execute format('update amigo.%I set label=$1,description=$2 where poll_id=$3 and id=$4',table_name) using repeat('i',130),repeat('o',550),p,first_item;
      execute format('alter table amigo.%I enable trigger %I',table_name,trigger_name);
      field_name:=case prefix when 'amigo_choice' then 'options' else 'items' end;
      changed:=jsonb_set(jsonb_set(body,array[field_name,'0','label'],to_jsonb(repeat('i',130))),array[field_name,'0','description'],to_jsonb(repeat('o',550)))||jsonb_build_object('title',left(old_title,140),'expectedRevision',3);
      execute format('select public.%I($1,$2,''edit'',$3)',prefix||'_action') into result using p,gen_random_uuid(),changed;
      assert result->'poll'->field_name->first_item::text->>'label'=repeat('i',130),'Existing item names stay complete';
      assert result->'poll'->field_name->first_item::text->>'description'=repeat('o',550),'Existing notes stay complete';
    end if;
    table_name:=case prefix when 'amigo' then 'polls' when 'amigo_choice' then 'choice_polls' else 'bring_lists' end;
    trigger_name:=case prefix when 'amigo' then 'poll_text_limits' when 'amigo_choice' then 'choice_poll_text_limits' else 'bring_list_text_limits' end;
    execute format('alter table amigo.%I disable trigger %I',table_name,trigger_name);
    execute format('update amigo.%I set organizer_name=$1 where id=$2',table_name) using repeat('n',70),p;
    execute format('alter table amigo.%I enable trigger %I',table_name,trigger_name);
    table_name:=case prefix when 'amigo' then 'voters' when 'amigo_choice' then 'choice_voters' else 'bring_people' end;
    trigger_name:=case prefix when 'amigo' then 'voter_text_limits' when 'amigo_choice' then 'choice_voter_text_limits' else 'bring_person_text_limits' end;
    execute format('alter table amigo.%I disable trigger %I',table_name,trigger_name);
    execute format('update amigo.%I set name=$1 where poll_id=$2 and id=$3',table_name) using repeat('n',70),p,owner;
    execute format('alter table amigo.%I enable trigger %I',table_name,trigger_name);
    execute format('select public.%I($1,$2,''signIn'',$3)',prefix||'_action') into result using p,gen_random_uuid(),jsonb_build_object('name',repeat('n',70),'voter',owner,'proof',repeat('b',64),'organizerProof',repeat('a',64));
    assert result#>>'{session,name}'=repeat('n',70),'Existing long names can still sign in';
  end loop;
end $$;
rollback;
