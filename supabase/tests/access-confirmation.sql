begin;
do $$
declare tool text;tables text[];p uuid;owner uuid;guest uuid;a uuid;b uuid;body jsonb;result jsonb;before_row jsonb;after_row jsonb;anon_mode boolean;created_person boolean;
 actor_a uuid:=gen_random_uuid();actor_b uuid:=gen_random_uuid();
begin
 assert not has_function_privilege('anon','public.amigo_access_preview(uuid,text,jsonb)','execute');
 foreach tool in array array['planner','group-vote','bring','draw'] loop
  foreach anon_mode in array array[false,true] loop
   if tool='draw' and anon_mode then continue;end if;
   tables:=amigo.tool_tables(tool);p:=gen_random_uuid();owner:=gen_random_uuid();guest:=gen_random_uuid();a:=gen_random_uuid();b:=gen_random_uuid();
   perform set_config('request.jwt.claim.sub',actor_a::text,true);
   body:=jsonb_build_object('title','Access review','organizerName','Owner','proof',repeat('a',64),'voter',owner,'voterProof',repeat('b',64),'anonymous',anon_mode);
   if tool='planner' then body:=body||'{"dates":{"2027-01-01":{}}}'::jsonb;
   elsif tool='group-vote' then body:=body||jsonb_build_object('options',jsonb_build_array(jsonb_build_object('id',a,'label','First'),jsonb_build_object('id',b,'label','Second')));
   elsif tool='bring' then body:=body||jsonb_build_object('items',jsonb_build_array(jsonb_build_object('id',a,'label','Cups','quantity',5)));
   else body:=body||'{"mode":"open"}'::jsonb;end if;
   execute format('select public.%I($1,$2,''createPoll'',$3)',tables[5]||'_action') into result using p,gen_random_uuid(),body;
   execute format('select to_jsonb(e) from amigo.%I e where id=$1',tables[1]) into before_row using p;
   perform set_config('request.jwt.claim.sub',actor_b::text,true);
   body:=jsonb_build_object('name','Guest','voter',guest,'proof',repeat('c',64),'organizerProof',repeat('d',64));
   result:=public.amigo_access_preview(p,tool,body);
   assert result='{"newAccess":true,"name":"Guest"}'::jsonb;
   execute format('select exists(select from amigo.%I where poll_id=$1 and id=$2)',tables[2]) into created_person using p,guest;
   assert not created_person,'Preview never creates participant credentials';
   execute format('select to_jsonb(e) from amigo.%I e where id=$1',tables[1]) into after_row using p;
   assert after_row=before_row,'Preview does not change content, revision or activity';
   execute format('select public.%I($1,$2,''signIn'',$3)',tables[5]||'_action') into result using p,gen_random_uuid(),body;
   result:=public.amigo_access_preview(p,tool,body);assert result='{"newAccess":false,"name":"Guest"}'::jsonb;
   begin perform public.amigo_access_preview(p,tool,body||jsonb_build_object('proof',repeat('f',64)));raise exception using errcode='XX000',message='Existing wrong password looked new';exception when raise_exception then assert sqlerrm='Wachtwoord klopt niet.';end;
   result:=public.amigo_access_preview(p,tool,jsonb_build_object('name','Owner','voter',owner,'proof',repeat('b',64),'organizerProof',repeat('a',64)));assert result='{"newAccess":false,"name":"Owner"}'::jsonb;
  end loop;
 end loop;
end $$;

do $$
declare p uuid:=gen_random_uuid();owner uuid:=gen_random_uuid();guest uuid:=gen_random_uuid();other uuid:=gen_random_uuid();op uuid;result jsonb;pairs jsonb;
begin
 perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 perform public.amigo_draw_action(p,gen_random_uuid(),'createPoll',jsonb_build_object('title','Claim once','organizerName','Owner','proof',repeat('a',64),'voter',owner,'voterProof',repeat('b',64),'mode','roster','names',jsonb_build_array(jsonb_build_object('id',guest,'label','Placeholder'),jsonb_build_object('id',other,'label','Other'))));
 select jsonb_agg(jsonb_build_array(giver,recipient) order by giver) into pairs from amigo.draw_pairs where poll_id=p;
 result:=public.amigo_access_preview(p,'draw',jsonb_build_object('name','Placeholder','newName','Final name','voter',guest,'proof',repeat('c',64)));assert result='{"newAccess":true,"name":"Final name"}'::jsonb;
 assert (select name='Placeholder' and verifier is null from amigo.draw_people where poll_id=p and id=guest),'Preview does not claim or rename a reserved identity';
 begin perform public.amigo_access_preview(p,'draw',jsonb_build_object('name','Placeholder','newName','Other','voter',guest,'proof',repeat('c',64)));raise exception using errcode='XX000',message='Duplicate claim name accepted';exception when raise_exception then assert sqlerrm='draw.nameTaken';end;
 op:=gen_random_uuid();result:=public.amigo_draw_action(p,op,'signIn',jsonb_build_object('name','Placeholder','newName','Final name','voter',guest,'proof',repeat('c',64)));
 assert result#>>'{session,name}'='Final name' and result#>>'{session,signInName}'='Final name';
 assert pairs=(select jsonb_agg(jsonb_build_array(giver,recipient) order by giver) from amigo.draw_pairs where poll_id=p),'Claim correction preserves every private assignment';
 assert public.amigo_participant_salt(p,'draw','Final name')=guest;
 result:=public.amigo_access_preview(p,'draw',jsonb_build_object('name','Final name','voter',guest,'proof',repeat('c',64)));assert result->>'newAccess'='false';
 begin perform public.amigo_draw_action(p,gen_random_uuid(),'savePersonal',jsonb_build_object('voter',guest,'proof',repeat('c',64),'expectedPersonalRevision',1,'displayName','Another name','wishlist',''));raise exception using errcode='XX000',message='Claimed name changed later';exception when raise_exception then assert sqlerrm='draw.namesLocked';end;
 begin perform public.amigo_draw_action(p,gen_random_uuid(),'signIn',jsonb_build_object('name','Other','newName','Final name','voter',other,'proof',repeat('d',64)));raise exception using errcode='XX000',message='Direct claim bypassed duplicate check';exception when raise_exception then assert sqlerrm='draw.nameTaken';end;
 assert (select name='Other' and verifier is null from amigo.draw_people where poll_id=p and id=other);
end $$;
rollback;
