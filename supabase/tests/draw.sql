begin;
do $$
declare p uuid;owner uuid;ids uuid[];mode text;result jsonb;body jsonb;rev integer;op uuid;receiver uuid;counts bigint;before_stats jsonb;
 actor_a uuid:=gen_random_uuid();actor_b uuid:=gen_random_uuid();i integer;failure boolean;
begin
 assert not has_table_privilege('authenticated','amigo.draw_pairs','select');
 assert not has_table_privilege('authenticated','amigo.draw_wishes','select');
 assert not has_function_privilege('anon','public.amigo_draw_personal(uuid,uuid,text)','execute');
 assert not has_function_privilege('authenticated','amigo.draw_assign(uuid)','execute');
 foreach mode in array array['open','roster'] loop
  p:=gen_random_uuid();owner:=gen_random_uuid();ids:=array[gen_random_uuid(),gen_random_uuid(),gen_random_uuid()];
  perform set_config('request.jwt.claim.sub',actor_a::text,true);before_stats:=public.amigo_statistics();
  body:=jsonb_build_object('title','Gifts','description','A secret exchange','organizerName','Owner','proof',repeat('a',64),'voter',owner,'voterProof',repeat('b',64),'mode',mode,'budget','25','giftDate','2026-12-25');
  if mode='roster' then body:=body||jsonb_build_object('names',jsonb_build_array(jsonb_build_object('id',ids[1],'label','Guest1'),jsonb_build_object('id',ids[2],'label','Guest2'),jsonb_build_object('id',ids[3],'label','Guest3')));end if;
  op:=gen_random_uuid();result:=public.amigo_draw_action(p,op,'createPoll',body);
  assert public.amigo_draw_action(p,op,'createPoll',body)=result;
  assert (result#>>'{session,organizer}')::boolean;
  if mode='roster' then
   assert result#>>'{poll,phase}'='drawn','Fixed rosters are ready before claims';
   assert (select count(*)=4 from amigo.draw_pairs where poll_id=p);
   assert (select count(*)=3 from amigo.draw_people where poll_id=p and verifier is null);
   -- The remaining shared regression also checks the explicit reset/setup flow.
   perform public.amigo_draw_action(p,gen_random_uuid(),'reset',jsonb_build_object('expectedRevision',2,'confirm',true));
   select revision into rev from amigo.draw_events where id=p;
   begin perform public.amigo_draw_action(p,gen_random_uuid(),'close',jsonb_build_object('expectedRevision',rev));raise exception using errcode='XX000',message='Unclaimed slots closed';exception when raise_exception then assert sqlerrm='draw.notReady';end;
  end if;
  perform set_config('request.jwt.claim.sub',actor_b::text,true);
  for i in 1..3 loop
   result:=public.amigo_draw_action(p,gen_random_uuid(),'signIn',jsonb_build_object('name','Guest'||i,'voter',ids[i],'proof',repeat('c',64)));
   assert result#>>'{session,voter}'=ids[i]::text;
   perform public.amigo_draw_action(p,gen_random_uuid(),'savePersonal',jsonb_build_object('voter',ids[i],'proof',repeat('c',64),'expectedPersonalRevision',1,'displayName','Guest'||i,'wishlist','PRIVATE WISH '||i));
  end loop;
  begin perform public.amigo_draw_personal(p,ids[1],repeat('b',64));raise exception using errcode='XX000',message='Wrong participant proof accepted';exception when raise_exception then assert sqlerrm='draw.private';end;
  begin perform public.amigo_draw_action(p,gen_random_uuid(),'savePersonal',jsonb_build_object('voter',ids[1],'proof',repeat('c',64),'expectedPersonalRevision',2,'displayName','Guest1 Display','wishlist','PRIVATE WISH 1'));raise exception using errcode='XX000',message='Changed fixed participant name';exception when raise_exception then assert sqlerrm='draw.namesLocked';end;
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
  begin perform public.amigo_recovery(p,'draw',gen_random_uuid(),'password',jsonb_build_object('name','Guest1','voter',owner,'proof',repeat('b',64),'newProof',repeat('1',64),'nextRecoveryProof',repeat('2',64)));raise exception using errcode='XX000',message='Organiser reset another password';exception when raise_exception then assert sqlerrm='recovery.invalid';end;
  select revision into rev from amigo.draw_events where id=p;
  begin perform public.amigo_draw_action(p,gen_random_uuid(),'removeVoter',jsonb_build_object('expectedRevision',rev,'voter',ids[1],'confirm',true));raise exception using errcode='XX000',message='Removed after drawing';exception when raise_exception then assert sqlerrm='draw.namesLocked';end;
  begin perform public.amigo_draw_action(p,gen_random_uuid(),'reopen',jsonb_build_object('expectedRevision',rev));raise exception using errcode='XX000',message='Reopened without resetting';exception when raise_exception then assert sqlerrm='draw.resetRequired';end;
  begin perform public.amigo_draw_action(p,gen_random_uuid(),'reset',jsonb_build_object('expectedRevision',rev));raise exception using errcode='XX000',message='Reset without confirmation';exception when raise_exception then assert sqlerrm='draw.resetRequired';end;
  -- Self-service recovery works after drawing and preserves that draw.
  perform set_config('request.jwt.claim.sub',actor_b::text,true);
  perform public.amigo_recovery(p,'draw',gen_random_uuid(),'issue',jsonb_build_object('name','Guest1','voter',ids[1],'proof',repeat('c',64),'nextRecoveryProof',repeat('d',64)));
  result:=public.amigo_recovery(p,'draw',gen_random_uuid(),'reset',jsonb_build_object('name','Guest1','voter',ids[1],'recoveryProof',repeat('d',64),'newProof',repeat('e',64),'nextRecoveryProof',repeat('f',64)));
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

-- Fixed rosters are ready before the first guest joins. Exclusions, permissions
-- and the matching remain stable while reserved identities claim their names.
do $$
declare p uuid;ids uuid[];op uuid;body jsonb;result jsonb;original_pairs jsonb;participating boolean;i integer;rev integer;
 owner_actor uuid:=gen_random_uuid();guest_actor uuid:=gen_random_uuid();before_created bigint;before_completed bigint;
begin
 foreach participating in array array[true,false] loop
  perform set_config('request.jwt.claim.sub',owner_actor::text,true);
  p:=gen_random_uuid();ids:=array[gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid()];op:=gen_random_uuid();
  body:=jsonb_build_object('title','Ready-to-claim roster','organizerName','Owner','proof',repeat('a',64),'mode','roster',
   'names',jsonb_build_array(jsonb_build_object('id',ids[1],'label','Person1'),jsonb_build_object('id',ids[2],'label','Person2'),jsonb_build_object('id',ids[3],'label','Person3')),
   'exclusions',jsonb_build_array(jsonb_build_array(ids[1],ids[4])));
  if participating then body:=body||jsonb_build_object('voter',ids[4],'voterProof',repeat('b',64));
  else body:=body||jsonb_build_object('names',(body->'names')||jsonb_build_array(jsonb_build_object('id',ids[4],'label','Person4')));end if;
  result:=public.amigo_draw_action(p,op,'createPoll',body);
  assert result#>>'{poll,phase}'='drawn';
  assert public.amigo_draw_action(p,op,'createPoll',body)=result,'Creation receipt does not reroll';
  assert not exists(select from amigo.draw_pairs where poll_id=p and (giver=recipient or (giver=ids[1] and recipient=ids[4]) or (giver=ids[4] and recipient=ids[1])));
  assert (select count(*)=4 and count(distinct recipient)=4 from amigo.draw_pairs where poll_id=p);
  select jsonb_agg(jsonb_build_array(giver,recipient) order by giver) into original_pairs from amigo.draw_pairs where poll_id=p;
  assert not(result->'poll'?'recipient' or result->'poll'?'pairs');
  perform set_config('request.jwt.claim.sub',guest_actor::text,true);
  for i in 1..3 loop
   result:=public.amigo_draw_action(p,gen_random_uuid(),'signIn',jsonb_build_object('name','Person'||i,'voter',ids[i],'proof',repeat('c',64)));
   assert result#>>'{session,voter}'=ids[i]::text;
   result:=public.amigo_draw_personal(p,ids[i],repeat('c',64));
   assert result#>>'{recipient,name}' is not null,'Each guest can view their draw immediately';
   assert original_pairs=(select jsonb_agg(jsonb_build_array(giver,recipient) order by giver) from amigo.draw_pairs where poll_id=p);
  end loop;
  assert exists(select from amigo.draw_people where poll_id=p and id=ids[4] and (participating or verifier is null));
  begin perform public.amigo_draw_action(p,gen_random_uuid(),'signIn',jsonb_build_object('name','Stranger','voter',gen_random_uuid(),'proof',repeat('d',64)));raise exception using errcode='XX000',message='Stranger joined fixed drawn roster';exception when raise_exception then assert sqlerrm='draw.registrationClosed';end;
  perform set_config('request.jwt.claim.sub',owner_actor::text,true);
  select revision into rev from amigo.draw_events where id=p;
  begin perform public.amigo_draw_action(p,gen_random_uuid(),'exclusion',jsonb_build_object('expectedRevision',rev,'a',ids[1],'b',ids[2],'enabled',true));raise exception using errcode='XX000',message='Changed exclusions after drawing';exception when raise_exception then assert sqlerrm='draw.closeFirst';end;
  perform public.amigo_draw_action(p,gen_random_uuid(),'reset',jsonb_build_object('expectedRevision',rev,'confirm',true));
  select revision into rev from amigo.draw_events where id=p;
  perform public.amigo_draw_action(p,gen_random_uuid(),'exclusion',jsonb_build_object('expectedRevision',rev,'a',ids[2],'b',ids[3],'enabled',true));
  select revision into rev from amigo.draw_events where id=p;
  perform public.amigo_draw_action(p,gen_random_uuid(),'draw',jsonb_build_object('expectedRevision',rev,'confirm',true));
  assert (select phase='drawn' from amigo.draw_events where id=p),'Prepared rosters need no registration-close step';
 end loop;
 -- An impossible creation must roll back names, receipts and both counters.
 p:=gen_random_uuid();op:=gen_random_uuid();
 select created,completed into before_created,before_completed from amigo.draw_totals where singleton;
 body:=jsonb_build_object('title','Impossible roster','organizerName','Owner','proof',repeat('a',64),'voter',ids[4],'voterProof',repeat('b',64),'mode','roster',
  'names',jsonb_build_array(jsonb_build_object('id',ids[1],'label','Person1'),jsonb_build_object('id',ids[2],'label','Person2')),
  'exclusions',jsonb_build_array(jsonb_build_array(ids[4],ids[1])));
 begin perform public.amigo_draw_action(p,op,'createPoll',body);raise exception using errcode='XX000',message='Impossible roster created';exception when raise_exception then assert sqlerrm='draw.impossible';end;
 assert not exists(select from amigo.draw_events where id=p);
 assert not exists(select from amigo.draw_receipts where operation=op);
 assert (select created=before_created and completed=before_completed from amigo.draw_totals where singleton);
end $$;
rollback;
