begin;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
do $$
declare p uuid:=gen_random_uuid(); owner uuid:=gen_random_uuid(); guest uuid:=gen_random_uuid(); other uuid:=gen_random_uuid();
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); op uuid:=gen_random_uuid(); login_op uuid; claim_op uuid;
  result jsonb; items jsonb; command jsonb; baseline timestamptz; stats jsonb:=public.amigo_statistics();
begin
  assert not has_table_privilege('authenticated','amigo.bring_claims','select');
  assert not has_table_privilege('authenticated','amigo.bring_people','select');
  assert not has_function_privilege('anon','public.amigo_bring_action(uuid,uuid,text,jsonb)','execute');
  items:=jsonb_build_array(jsonb_build_object('id',a,'label','Bread','quantity',2),jsonb_build_object('id',b,'label','Juice','quantity',3));
  begin
    perform public.amigo_bring_action(p,op,'createPoll',jsonb_build_object('items','[]'::jsonb));assert false,'Need one item';
  exception when raise_exception then assert sqlerrm='bring.itemsRequired';end;
  result:=public.amigo_bring_action(p,op,'createPoll',jsonb_build_object('title','Picnic','description','Park','organizerName','Mark','proof',repeat('a',64),'voter',owner,'voterProof',repeat('b',64),'items',items));
  assert (result->>'accepted')::boolean;
  assert result#>>'{session,voter}'=owner::text;
  assert result#>>'{poll,status}'='open';
  assert public.amigo_bring_action(p,op,'createPoll','{}')=result,'Creation is idempotent';
  assert result->'poll'->'votes'->owner::text->>'name'='Mark';
  assert not (result->'poll'?'verifier');
  assert not ((result->'poll'->'votes'->owner::text)?'verifier');
  assert public.amigo_bring_can_listen('amigo-bring:'||p::text);
  select last_activity_at into baseline from amigo.bring_lists where id=p;
  perform set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
  assert not public.amigo_bring_can_listen('amigo-bring:'||p::text);
  assert not (public.amigo_bring_action_status(p,op)->>'accepted')::boolean;
  result:=public.amigo_bring_read(p);
  assert public.amigo_bring_can_listen('amigo-bring:'||p::text);
  assert not (result->>'organizer')::boolean;
  assert (select last_activity_at from amigo.bring_lists where id=p)=baseline,'Reading never renews retention';
  begin
    perform public.amigo_bring_action(p,gen_random_uuid(),'close','{}');assert false,'Organiser role required';
  exception when raise_exception then assert sqlerrm='Ontgrendel eerst de bewerkmodus.';end;
  perform public.amigo_bring_action(p,gen_random_uuid(),'signIn',jsonb_build_object('name','Guest','voter',guest,'proof',repeat('c',64)));
  begin
    perform public.amigo_bring_action(p,gen_random_uuid(),'signIn',jsonb_build_object('name','Guest','voter',guest,'proof',repeat('d',64)));assert false,'Wrong password';
  exception when raise_exception then assert sqlerrm='Wachtwoord klopt niet.';end;
  command:=jsonb_build_object('voter',guest,'proof',repeat('c',64),'item',a,'quantity',2,'expectedAmount',0,'expectedRevision',1);
  claim_op:=gen_random_uuid();
  result:=public.amigo_bring_action(p,claim_op,'claim',command);
  assert (result->'poll'->'claims'->guest::text->>a::text)::integer=2;
  assert public.amigo_bring_action(p,claim_op,'claim',command)=result,'Retry must not reserve twice';
  begin
    perform public.amigo_bring_action(p,gen_random_uuid(),'claim',command||'{"quantity":1}');assert false,'Stale mobile must not overwrite desktop';
  exception when raise_exception then assert sqlerrm='bring.changed';end;
  begin
    perform public.amigo_bring_action(p,gen_random_uuid(),'claim',command||'{"quantity":-1,"expectedAmount":2}');assert false,'No negative quantities';
  exception when raise_exception then assert sqlerrm='bring.itemInvalid';end;
  perform set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);
  perform public.amigo_bring_action(p,gen_random_uuid(),'signIn',jsonb_build_object('name','Other','voter',other,'proof',repeat('d',64)));
  begin
    perform public.amigo_bring_action(p,gen_random_uuid(),'claim',command||jsonb_build_object('voter',other,'proof',repeat('d',64),'quantity',1));assert false,'Full item cannot be overbooked';
  exception when raise_exception then assert sqlerrm='bring.capacity';end;
  begin
    perform public.amigo_bring_action(p,gen_random_uuid(),'claim',command||'{"quantity":0,"expectedAmount":2}');assert false,'Cannot change another participant even knowing their proof';
  exception when raise_exception then assert sqlerrm='Deze aanmelding is niet geldig. Probeer opnieuw.';end;
  perform set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
  perform public.amigo_bring_action(p,gen_random_uuid(),'claim',command||'{"quantity":1,"expectedAmount":2}');
  perform set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);
  perform public.amigo_bring_action(p,gen_random_uuid(),'claim',command||jsonb_build_object('voter',other,'proof',repeat('d',64),'quantity',1));
  assert (select sum(quantity) from amigo.bring_claims where poll_id=p and item=a)=2;
  perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
  begin
    perform public.amigo_bring_action(p,gen_random_uuid(),'edit',jsonb_build_object('title','Picnic','expectedRevision',1,'items',jsonb_set(items,'{0,quantity}','1')));assert false,'Cannot reduce below reservations';
  exception when raise_exception then assert sqlerrm='bring.quantityBelowClaims';end;
  begin
    perform public.amigo_bring_action(p,gen_random_uuid(),'edit',jsonb_build_object('title','Picnic','expectedRevision',1,'items',jsonb_build_array(items->1)));assert false,'Removing reservations requires confirmation';
  exception when raise_exception then assert sqlerrm='bring.claimedRemoval';end;
  items:=jsonb_set(items,'{0,quantity}','3');
  perform public.amigo_bring_action(p,gen_random_uuid(),'edit',jsonb_build_object('title','Picnic','description','Park','expectedRevision',1,'items',items));
  assert (select revision from amigo.bring_items where poll_id=p and id=a)=2;
  assert (select sum(quantity) from amigo.bring_claims where poll_id=p and item=a)=2,'Changing requested amount retains existing reservations';
  select last_activity_at into baseline from amigo.bring_lists where id=p;
  perform public.amigo_bring_action(p,gen_random_uuid(),'edit',jsonb_build_object('title','Picnic','description','Park','expectedRevision',2,'items',items));
  assert (select last_activity_at from amigo.bring_lists where id=p)=baseline,'Unchanged edits never renew retention';
  assert (select revision from amigo.bring_lists where id=p)=2;
  begin
    perform public.amigo_bring_action(p,gen_random_uuid(),'edit',jsonb_build_object('title','Stale','expectedRevision',1,'items',items));assert false,'Stale editor rejected';
  exception when raise_exception then assert sqlerrm='bring.changed';end;
  perform public.amigo_bring_action(p,gen_random_uuid(),'close','{}');
  perform set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
  begin
    perform public.amigo_bring_action(p,gen_random_uuid(),'claim',command||'{"quantity":0,"expectedAmount":1,"expectedRevision":2}');assert false,'Closed means no releases either';
  exception when raise_exception then assert sqlerrm='bring.closed';end;
  perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
  perform public.amigo_bring_action(p,gen_random_uuid(),'reopen','{}');
  perform public.amigo_bring_action(p,gen_random_uuid(),'removeVoter',jsonb_build_object('voter',other));
  assert not exists(select from amigo.bring_claims where poll_id=p and voter=other);
  assert exists(select from amigo.bring_claims where poll_id=p and voter=guest),'Removing someone preserves other reservations';
  perform public.amigo_bring_lock_organizer(p,gen_random_uuid());
  assert not (public.amigo_bring_action_status(p,op)#>>'{session,organizer}')::boolean,'Old receipt must not restore organiser';
  begin
    perform public.amigo_bring_action(p,gen_random_uuid(),'close','{}');assert false,'Logout revokes database rights';
  exception when raise_exception then assert sqlerrm='Ontgrendel eerst de bewerkmodus.';end;
  begin
    perform public.amigo_bring_action(p,gen_random_uuid(),'signIn',jsonb_build_object('name','Mark','organizerProof',repeat('d',64)));assert false,'Owner needs correct password';
  exception when raise_exception then assert sqlerrm='Wachtwoord klopt niet.';end;
  login_op:=gen_random_uuid();
  result:=public.amigo_bring_action(p,login_op,'signIn',jsonb_build_object('name','Mark','organizerProof',repeat('a',64)));
  assert (result#>>'{session,organizer}')::boolean;
  assert result#>>'{session,proof}'=repeat('b',64),'Original participant credentials survive owner login on another device';
  perform public.amigo_bring_action(p,gen_random_uuid(),'claim',jsonb_build_object('voter',owner,'proof',repeat('b',64),'item',b,'quantity',1,'expectedAmount',0,'expectedRevision',1));
  items:=jsonb_set(jsonb_set(items,'{1,label}','"Orange juice"'),'{1,quantity}','1');
  begin
    perform public.amigo_bring_action(p,gen_random_uuid(),'edit',jsonb_build_object('title','Picnic','expectedRevision',4,'items',items));assert false,'Renaming reserved items requires confirmation';
  exception when raise_exception then assert sqlerrm='bring.claimedRemoval';end;
  perform public.amigo_bring_action(p,gen_random_uuid(),'edit',jsonb_build_object('title','Picnic','expectedRevision',4,'items',items,'confirmRemoval',true,'removedQuantity',1));
  assert not exists(select from amigo.bring_claims where poll_id=p and item=b),'Changed item releases affected reservations';
  assert exists(select from amigo.bring_claims where poll_id=p and item=a),'Unchanged item retains reservations';
  perform public.amigo_bring_action(p,gen_random_uuid(),'edit',jsonb_build_object('title','Picnic','expectedRevision',5,'items',jsonb_build_array(items->1),'confirmRemoval',true,'removedQuantity',1));
  assert not exists(select from amigo.bring_claims where poll_id=p and item=a);
  assert public.amigo_statistics()=stats,'Existing voting statistics must keep their meaning';
  update amigo.bring_lists set last_activity_at=now()-interval '91 days' where id=p;
  perform amigo.delete_inactive_polls();
  assert public.amigo_bring_read(p) is null;
  assert not exists(select from amigo.bring_receipts where poll_id=p);
  assert not exists(select from amigo.bring_people where poll_id=p);
end $$;
rollback;
