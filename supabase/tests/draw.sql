begin;
do $$
declare p uuid;owner uuid;ids uuid[];mode text;result jsonb;body jsonb;rev integer;op uuid;receiver uuid;counts bigint;before_stats jsonb;
 actor_a uuid:=gen_random_uuid();actor_b uuid:=gen_random_uuid();i integer;failure boolean;
begin
 assert not has_table_privilege('authenticated','amigo.draw_pairs','select');
 assert not has_table_privilege('authenticated','amigo.draw_wishes','select');
 assert not has_function_privilege('anon','public.amigo_draw_personal(uuid,uuid,text)','execute');
 foreach mode in array array['open','roster'] loop
  p:=gen_random_uuid();owner:=gen_random_uuid();ids:=array[gen_random_uuid(),gen_random_uuid(),gen_random_uuid()];
  perform set_config('request.jwt.claim.sub',actor_a::text,true);before_stats:=public.amigo_statistics();
  body:=jsonb_build_object('title','Gifts','description','A secret exchange','organizerName','Owner','proof',repeat('a',64),'voter',owner,'voterProof',repeat('b',64),'mode',mode,'budget','25','giftDate','2026-12-25');
  if mode='roster' then body:=body||jsonb_build_object('names',jsonb_build_array(jsonb_build_object('id',ids[1],'label','Guest1'),jsonb_build_object('id',ids[2],'label','Guest2'),jsonb_build_object('id',ids[3],'label','Guest3')));end if;
  op:=gen_random_uuid();result:=public.amigo_draw_action(p,op,'createPoll',body);
  assert public.amigo_draw_action(p,op,'createPoll',body)=result;
  assert (result#>>'{session,organizer}')::boolean;
  if mode='roster' then
   begin perform public.amigo_draw_action(p,gen_random_uuid(),'close',jsonb_build_object('expectedRevision',2));raise exception using errcode='XX000',message='Unclaimed slots closed';exception when raise_exception then assert sqlerrm='draw.notReady';end;
  end if;
  perform set_config('request.jwt.claim.sub',actor_b::text,true);
  for i in 1..3 loop
   result:=public.amigo_draw_action(p,gen_random_uuid(),'signIn',jsonb_build_object('name','Guest'||i,'voter',ids[i],'proof',repeat('c',64)));
   assert result#>>'{session,voter}'=ids[i]::text;
   perform public.amigo_draw_action(p,gen_random_uuid(),'savePersonal',jsonb_build_object('voter',ids[i],'proof',repeat('c',64),'expectedPersonalRevision',1,'displayName','Guest'||i,'wishlist','PRIVATE WISH '||i));
  end loop;
  begin perform public.amigo_draw_personal(p,ids[1],repeat('b',64));raise exception using errcode='XX000',message='Wrong participant proof accepted';exception when raise_exception then assert sqlerrm='draw.private';end;
  perform public.amigo_draw_action(p,gen_random_uuid(),'savePersonal',jsonb_build_object('voter',ids[1],'proof',repeat('c',64),'expectedPersonalRevision',2,'displayName','Guest1 Display','wishlist','PRIVATE WISH 1'));
  perform set_config('request.jwt.claim.sub',actor_a::text,true);
  result:=public.amigo_draw_personal(p,owner,repeat('b',64));assert result->'recipient'='null'::jsonb;
  result:=public.amigo_draw_read(p);assert position('PRIVATE WISH' in result::text)=0 and not(result?'pairs' or result?'recipient');
  select revision into rev from amigo.draw_events where id=p;
  perform public.amigo_draw_action(p,gen_random_uuid(),'close',jsonb_build_object('expectedRevision',rev));
  select revision into rev from amigo.draw_events where id=p;
  begin perform public.amigo_draw_action(p,gen_random_uuid(),'draw',jsonb_build_object('expectedRevision',rev-1,'confirm',true));raise exception using errcode='XX000',message='Stale draw accepted';exception when raise_exception then assert sqlerrm='draw.changed';end;
  -- Exclude everyone from the owner: matching must fail atomically.
  for i in 1..3 loop
   select revision into rev from amigo.draw_events where id=p;
   perform public.amigo_draw_action(p,gen_random_uuid(),'exclusion',jsonb_build_object('expectedRevision',rev,'a',owner,'b',ids[i],'enabled',true));
  end loop;
  select revision into rev from amigo.draw_events where id=p;
  begin perform public.amigo_draw_action(p,gen_random_uuid(),'draw',jsonb_build_object('expectedRevision',rev,'confirm',true));raise exception using errcode='XX000',message='Impossible draw accepted';exception when raise_exception then assert sqlerrm='draw.impossible';end;
  assert not exists(select from amigo.draw_pairs where poll_id=p);
  assert (select phase='closed' from amigo.draw_events where id=p);
  -- Keep only the couple exclusion, in both directions.
  for i in 2..3 loop
   select revision into rev from amigo.draw_events where id=p;
   perform public.amigo_draw_action(p,gen_random_uuid(),'exclusion',jsonb_build_object('expectedRevision',rev,'a',owner,'b',ids[i],'enabled',false));
  end loop;
  select revision into rev from amigo.draw_events where id=p;op:=gen_random_uuid();body:=jsonb_build_object('expectedRevision',rev,'confirm',true);
  result:=public.amigo_draw_action(p,op,'draw',body);
  assert (select count(*)=4 and count(distinct recipient)=4 from amigo.draw_pairs where poll_id=p);
  assert not exists(select from amigo.draw_pairs where poll_id=p and (giver=recipient or (giver=owner and recipient=ids[1]) or (giver=ids[1] and recipient=owner)));
  assert result=public.amigo_draw_action(p,op,'draw',body),'Recovered draw never rerolls';
  assert not(result->'poll'?'recipient' or result->'poll'?'pairs');
  assert not exists(select from amigo.draw_receipts where poll_id=p and identity::text like '%recipient%');
  result:=public.amigo_draw_personal(p,owner,repeat('b',64));assert result#>>'{recipient,name}' is not null;
  result:=public.amigo_export_participation(p,'draw',jsonb_build_object('voter',owner,'proof',repeat('b',64)));
  assert position('recipient' in result::text)=0 and position('PRIVATE WISH' in result::text)=0;
  begin perform public.amigo_draw_personal(p,ids[1],repeat('b',64));raise exception using errcode='XX000',message='Organiser read someone elses draw';exception when raise_exception then assert sqlerrm='draw.private';end;
  begin perform public.amigo_export_participation(p,'draw',jsonb_build_object('voter',ids[1],'proof',repeat('b',64)));raise exception using errcode='XX000',message='Organiser exported someone elses data';exception when raise_exception then assert sqlerrm='dataExport.signInRequired';end;
  begin perform public.amigo_recovery(p,'draw',gen_random_uuid(),'password',jsonb_build_object('name','Guest1 Display','voter',owner,'proof',repeat('b',64),'newProof',repeat('1',64),'nextRecoveryProof',repeat('2',64)));raise exception using errcode='XX000',message='Organiser reset another password';exception when raise_exception then assert sqlerrm='recovery.invalid';end;
  select revision into rev from amigo.draw_events where id=p;
  begin perform public.amigo_draw_action(p,gen_random_uuid(),'removeVoter',jsonb_build_object('expectedRevision',rev,'voter',ids[1],'confirm',true));raise exception using errcode='XX000',message='Removed after drawing';exception when raise_exception then assert sqlerrm='draw.namesLocked';end;
  begin perform public.amigo_draw_action(p,gen_random_uuid(),'reopen',jsonb_build_object('expectedRevision',rev));raise exception using errcode='XX000',message='Reopened without resetting';exception when raise_exception then assert sqlerrm='draw.resetRequired';end;
  begin perform public.amigo_draw_action(p,gen_random_uuid(),'reset',jsonb_build_object('expectedRevision',rev));raise exception using errcode='XX000',message='Reset without confirmation';exception when raise_exception then assert sqlerrm='draw.resetRequired';end;
  -- Self-service recovery works after drawing and preserves that draw.
  perform set_config('request.jwt.claim.sub',actor_b::text,true);
  perform public.amigo_recovery(p,'draw',gen_random_uuid(),'issue',jsonb_build_object('name','Guest1 Display','voter',ids[1],'proof',repeat('c',64),'nextRecoveryProof',repeat('d',64)));
  result:=public.amigo_recovery(p,'draw',gen_random_uuid(),'reset',jsonb_build_object('name','Guest1 Display','voter',ids[1],'recoveryProof',repeat('d',64),'newProof',repeat('e',64),'nextRecoveryProof',repeat('f',64)));
  assert result#>>'{session,signInName}'='Guest1';
  result:=public.amigo_draw_personal(p,ids[1],repeat('e',64));assert result#>>'{recipient,name}' is not null;
  assert (select count(*)=4 from amigo.draw_pairs where poll_id=p);
  result:=public.amigo_draw_read(p);assert result->'exclusions'='[]'::jsonb;
  begin perform public.amigo_draw_action(p,gen_random_uuid(),'reset',jsonb_build_object('expectedRevision',rev,'confirm',true));raise exception using errcode='XX000',message='Guest reset draw';exception when raise_exception then assert sqlerrm='Ontgrendel eerst de bewerkmodus.';end;
  perform set_config('request.jwt.claim.sub',actor_a::text,true);
  perform public.amigo_draw_action(p,gen_random_uuid(),'reset',jsonb_build_object('expectedRevision',rev,'confirm',true));
  assert not exists(select from amigo.draw_pairs where poll_id=p);
  assert (select phase='open' from amigo.draw_events where id=p);
  assert exists(select from amigo.draw_wishes where poll_id=p and voter=ids[1]);
  select revision into rev from amigo.draw_events where id=p;
  perform public.amigo_draw_action(p,gen_random_uuid(),'releaseClaim',jsonb_build_object('expectedRevision',rev,'voter',ids[1],'confirm',true));
  select id into receiver from amigo.draw_people where poll_id=p and name='Guest1';assert receiver<>ids[1];
  assert exists(select from amigo.draw_exclusions where poll_id=p and a=least(owner,receiver) and b=greatest(owner,receiver));
  assert not exists(select from amigo.recovery_credentials where poll_id=p and subject='voter:'||ids[1]::text);
  assert public.amigo_statistics()=before_stats,'Existing statistics retain their meaning';
  update amigo.draw_events set last_activity_at=now()-interval '91 days' where id=p;
  perform amigo.delete_inactive_polls();
  assert not exists(select from amigo.draw_people where poll_id=p);
  assert not exists(select from amigo.recovery_credentials where poll_id=p);
  assert not exists(select from amigo.draw_receipts where poll_id=p);
 end loop;
end $$;
rollback;
