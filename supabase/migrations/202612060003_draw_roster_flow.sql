begin;
-- Fixed rosters are matched as a whole before invitations are shared. Claiming
-- a reserved name never changes the matching, even while others have not joined.
create or replace function amigo.draw_assign(p uuid) returns void language plpgsql set search_path='' as $$
declare event amigo.draw_events;allowed jsonb;matching jsonb:='{}';result jsonb;giver uuid;pair record;total integer;
begin
 select * into event from amigo.draw_events where id=p for update;
 if event.id is null or event.phase='drawn' then raise exception 'draw.resetRequired';end if;
 select count(*) into total from amigo.draw_people where poll_id=p;
 if total<3 or total>100 then raise exception 'draw.minNames';end if;
 if event.mode='open' and exists(select from amigo.draw_people where poll_id=p and verifier is null) then raise exception 'draw.notReady';end if;
 select jsonb_object_agg(g.id,coalesce((select jsonb_agg(r.id order by gen_random_uuid()) from amigo.draw_people r where r.poll_id=p and r.id<>g.id and not exists(select from amigo.draw_exclusions x where x.poll_id=p and x.a=least(g.id,r.id) and x.b=greatest(g.id,r.id))),'[]'::jsonb)) into allowed from amigo.draw_people g where g.poll_id=p;
 for giver in select id from amigo.draw_people where poll_id=p order by gen_random_uuid() loop
  result:=amigo.draw_augment(giver,allowed,matching,'{}'::uuid[]);
  if (result->>'ok')::boolean is distinct from true then raise exception 'draw.impossible';end if;
  matching:=result->'matching';
 end loop;
 for pair in select key,value from jsonb_each_text(matching) loop insert into amigo.draw_pairs values(p,pair.value::uuid,pair.key::uuid);end loop;
 update amigo.draw_events set phase='drawn',draw_revision=draw_revision+1 where id=p;
 update amigo.draw_totals set completed=completed+1,paired=paired+total where singleton;
end $$;
revoke all on function amigo.draw_assign(uuid) from public,anon,authenticated;


create or replace function public.amigo_draw_action(p uuid,operation uuid,kind text,body jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare event amigo.draw_events;person amigo.draw_people;owner boolean;identity jsonb;entry jsonb;target uuid;other uuid;total integer;op amigo.draw_receipts;
 label text;changed boolean:=false;preserved jsonb;neighbour uuid;
begin
 if auth.uid() is null then raise exception 'Sessie ontbreekt.';end if;
 perform pg_advisory_xact_lock(hashtextextended('draw:'||auth.uid()::text||operation::text,0));
 select * into op from amigo.draw_receipts where actor=auth.uid() and draw_receipts.operation=amigo_draw_action.operation;
 if found then if op.poll_id<>p or op.kind<>kind then raise exception 'draw.invalid';end if;return public.amigo_draw_action_status(p,operation);end if;
 if kind='createPoll' then
  if coalesce(body->>'proof','') !~ '^[0-9a-f]{64}$' then raise exception 'draw.invalid';end if;
  insert into amigo.draw_events(id,title,description,organizer_name,verifier,organizer_voter,mode,budget,gift_date)
   values(p,trim(body->>'title'),trim(coalesce(body->>'description','')),trim(body->>'organizerName'),body->>'proof',(body->>'voter')::uuid,coalesce(body->>'mode','open'),nullif(body->>'budget','')::numeric,nullif(body->>'giftDate','')::date) returning * into event;
  if event.organizer_voter is not null then
   if coalesce(body->>'voterProof','') !~ '^[0-9a-f]{64}$' then raise exception 'draw.invalid';end if;
   insert into amigo.draw_people values(p,event.organizer_voter,event.organizer_name,event.organizer_name,body->>'voterProof');end if;
  if event.mode='roster' then
   if jsonb_array_length(coalesce(body->'names','[]'))+(case when event.organizer_voter is null then 0 else 1 end)>100 then raise exception 'draw.limit';end if;
   for entry in select value from jsonb_array_elements(coalesce(body->'names','[]')) loop
    label:=trim(entry->>'label');if lower(label)=lower(event.organizer_name) then raise exception 'draw.ownerReserved';end if;
    insert into amigo.draw_people values(p,(entry->>'id')::uuid,label,label,null);
   end loop;
   if jsonb_typeof(coalesce(body->'exclusions','[]'::jsonb))<>'array' then raise exception 'draw.invalid';end if;
   for entry in select value from jsonb_array_elements(coalesce(body->'exclusions','[]'::jsonb)) loop
    target:=least((entry->>0)::uuid,(entry->>1)::uuid);other:=greatest((entry->>0)::uuid,(entry->>1)::uuid);
    if target is null or other is null or target=other then raise exception 'draw.invalid';end if;
    insert into amigo.draw_exclusions values(p,target,other) on conflict do nothing;
   end loop;
   perform amigo.draw_assign(p);
  end if;
  insert into amigo.draw_members values(p,auth.uid(),true);
  identity:=jsonb_build_object('voter',event.organizer_voter,'proof',body->>'voterProof','organizer',true);
  update amigo.draw_totals set created=created+1 where singleton;changed:=true;
 else
  select * into event from amigo.draw_events where id=p for update;if not found then raise exception 'draw.missing';end if;
  select organizer into owner from amigo.draw_members where poll_id=p and actor=auth.uid();
  if kind='signIn' then
   select * into person from amigo.draw_people where poll_id=p and lower(trim(body->>'name')) in (lower(trim(name)),lower(trim(display_name)));
   if lower(trim(body->>'name'))=lower(event.organizer_name) or person.id=event.organizer_voter then
    if event.verifier is distinct from body->>'organizerProof' then raise exception 'Wachtwoord klopt niet.';end if;owner:=true;
    select * into person from amigo.draw_people where poll_id=p and id=event.organizer_voter;
   else
    owner:=false;
    if person.verifier is not null then
     if person.id is distinct from (body->>'voter')::uuid or person.verifier is distinct from body->>'proof' then raise exception 'Wachtwoord klopt niet.';end if;
    else
     if event.phase<>'open' and not(event.mode='roster' and event.phase='drawn' and person.id is not null) then raise exception 'draw.registrationClosed';end if;
     if person.id is null and event.mode='roster' then raise exception 'draw.chooseName';end if;
     if coalesce(body->>'proof','') !~ '^[0-9a-f]{64}$' then raise exception 'draw.invalid';end if;
     if person.id is null then
      select count(*) into total from amigo.draw_people where poll_id=p;if total>=100 then raise exception 'draw.limit';end if;
      insert into amigo.draw_people values(p,(body->>'voter')::uuid,trim(body->>'name'),trim(body->>'name'),body->>'proof') returning * into person;
     else
      if person.id is distinct from (body->>'voter')::uuid then raise exception 'draw.invalid';end if;
      update amigo.draw_people set verifier=body->>'proof' where poll_id=p and id=person.id returning * into person;
     end if;changed:=true;
    end if;
   end if;
   insert into amigo.draw_members values(p,auth.uid(),owner) on conflict(poll_id,actor) do update set organizer=excluded.organizer;
   identity:=jsonb_build_object('voter',person.id,'proof',person.verifier,'organizer',owner);
  elsif kind='lockOrganizer' then update amigo.draw_members set organizer=false where poll_id=p and actor=auth.uid();
  elsif kind='savePersonal' then
   select * into person from amigo.draw_people where poll_id=p and id=(body->>'voter')::uuid and verifier=body->>'proof';
   if person.id is null then raise exception 'draw.private';end if;
   if coalesce((body->>'expectedPersonalRevision')::integer,-1)<>person.personal_revision then raise exception 'draw.changed';end if;
   label:=trim(body->>'displayName');
   if label is null or length(label) not between 1 and 60 or length(coalesce(body->>'wishlist',''))>1000 then raise exception 'draw.invalid';end if;
   if label<>person.display_name and event.phase<>'open' and event.mode<>'roster' then raise exception 'draw.namesLocked';end if;
   if exists(select from amigo.draw_people where poll_id=p and id<>person.id and lower(label) in (lower(trim(name)),lower(trim(display_name)))) or (person.id is distinct from event.organizer_voter and lower(label)=lower(event.organizer_name)) then raise exception 'draw.nameTaken';end if;
   changed:=label<>person.display_name or coalesce((select wishlist from amigo.draw_wishes where poll_id=p and voter=person.id),'')<>coalesce(body->>'wishlist','');
   update amigo.draw_people set display_name=label,personal_revision=personal_revision+case when changed then 1 else 0 end where poll_id=p and id=person.id;
   insert into amigo.draw_wishes values(p,person.id,coalesce(body->>'wishlist','')) on conflict(poll_id,voter) do update set wishlist=excluded.wishlist;
  else
   if owner is distinct from true then raise exception 'Ontgrendel eerst de bewerkmodus.';end if;
   if coalesce((body->>'expectedRevision')::integer,-1)<>event.revision then raise exception 'draw.changed';end if;
   case kind
    when 'edit' then
     if coalesce(body->>'mode',event.mode)<>event.mode and event.phase<>'open' then raise exception 'draw.namesLocked';end if;
     if body?'participating' and coalesce((body->>'participating')::boolean,false)<>(event.organizer_voter is not null) then
      if event.phase<>'open' then raise exception 'draw.namesLocked';end if;
      if (body->>'participating')::boolean then
       select count(*) into total from amigo.draw_people where poll_id=p;if total>=100 then raise exception 'draw.limit';end if;
       if coalesce(body->>'voterProof','') !~ '^[0-9a-f]{64}$' then raise exception 'draw.invalid';end if;
       insert into amigo.draw_people values(p,(body->>'voter')::uuid,event.organizer_name,event.organizer_name,body->>'voterProof') returning * into person;
       update amigo.draw_events set organizer_voter=person.id where id=p;
      else delete from amigo.draw_people where poll_id=p and id=event.organizer_voter;update amigo.draw_events set organizer_voter=null where id=p;end if;
      select * into person from amigo.draw_people where poll_id=p and id=(select organizer_voter from amigo.draw_events where id=p);
      identity:=jsonb_build_object('voter',person.id,'proof',person.verifier,'organizer',true);
     end if;
     update amigo.draw_events set title=trim(body->>'title'),description=trim(coalesce(body->>'description','')),budget=nullif(body->>'budget','')::numeric,gift_date=nullif(body->>'giftDate','')::date,mode=coalesce(body->>'mode',mode) where id=p;changed:=true;
    when 'addPerson' then
     if event.phase<>'open' then raise exception 'draw.namesLocked';end if;
     select count(*) into total from amigo.draw_people where poll_id=p;if total>=100 then raise exception 'draw.limit';end if;
     label:=trim(body->>'name');
     if lower(label)=lower(event.organizer_name) or exists(select from amigo.draw_people where poll_id=p and lower(label) in(lower(name),lower(display_name))) then raise exception 'draw.nameTaken';end if;
     insert into amigo.draw_people values(p,(body->>'id')::uuid,label,label,null);changed:=true;
    when 'removeVoter' then
     if event.phase<>'open' or (body->>'voter')::uuid=event.organizer_voter or (body->>'confirm')::boolean is distinct from true then raise exception 'draw.namesLocked';end if;
     delete from amigo.draw_people where poll_id=p and id=(body->>'voter')::uuid;changed:=found;
    when 'releaseClaim' then
     if event.phase<>'open' or (body->>'voter')::uuid=event.organizer_voter or (body->>'confirm')::boolean is distinct from true then raise exception 'draw.namesLocked';end if;
     select * into person from amigo.draw_people where poll_id=p and id=(body->>'voter')::uuid;
     if not found then raise exception 'draw.invalid';end if;
     select coalesce(jsonb_agg(case when a=person.id then b else a end),'[]'::jsonb) into preserved from amigo.draw_exclusions where poll_id=p and person.id in(a,b);
     target:=gen_random_uuid();
     -- Rotate the password salt too. Reusing the same plaintext password must
     -- never revive a former claimant's proof or recovery receipt.
     delete from amigo.draw_people where poll_id=p and id=person.id;
     insert into amigo.draw_people values(p,target,person.name,person.display_name,null);
     for neighbour in select value::uuid from jsonb_array_elements_text(preserved) loop insert into amigo.draw_exclusions values(p,least(target,neighbour),greatest(target,neighbour));end loop;
     changed:=true;
    when 'close' then
     select count(*) into total from amigo.draw_people where poll_id=p;
     if event.phase<>'open' or total<3 or exists(select from amigo.draw_people where poll_id=p and verifier is null) then raise exception 'draw.notReady';end if;
     update amigo.draw_events set phase='closed' where id=p;changed:=true;
    when 'reopen' then
     if event.phase<>'closed' then raise exception 'draw.resetRequired';end if;
     update amigo.draw_events set phase='open' where id=p;changed:=true;
    when 'exclusion' then
     if event.phase<>'closed' and not(event.mode='roster' and event.phase='open') then raise exception 'draw.closeFirst';end if;
     target:=least((body->>'a')::uuid,(body->>'b')::uuid);other:=greatest((body->>'a')::uuid,(body->>'b')::uuid);
     if (body->>'enabled')::boolean then insert into amigo.draw_exclusions values(p,target,other) on conflict do nothing;else delete from amigo.draw_exclusions where poll_id=p and a=target and b=other;end if;changed:=found;
    when 'draw' then
     if (event.phase<>'closed' and not(event.mode='roster' and event.phase='open')) or (body->>'confirm')::boolean is distinct from true then raise exception 'draw.closeFirst';end if;
     perform amigo.draw_assign(p);changed:=true;
    when 'reset' then
     if event.phase<>'drawn' or (body->>'confirm')::boolean is distinct from true then raise exception 'draw.resetRequired';end if;
     delete from amigo.draw_pairs where poll_id=p;update amigo.draw_events set phase='open',draw_revision=draw_revision+1 where id=p;
     update amigo.draw_totals set resets=resets+1 where singleton;changed:=true;
    else raise exception 'draw.invalid';end case;
  end if;
 end if;
 if changed then update amigo.draw_events set revision=revision+1,last_activity_at=clock_timestamp() where id=p;end if;
 insert into amigo.draw_receipts values(auth.uid(),operation,p,kind,identity);
 perform realtime.send('{}'::jsonb,'changed','amigo-draw:'||p::text,true);
 return public.amigo_draw_action_status(p,operation);
end $$;

notify pgrst,'reload schema';
commit;
