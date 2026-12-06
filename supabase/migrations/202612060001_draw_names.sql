begin;
create table amigo.draw_events (
 id uuid primary key,title text not null check(length(trim(title)) between 1 and 120),description text not null default '' check(length(description)<=1000),
 organizer_name text not null check(length(trim(organizer_name)) between 1 and 60),verifier text not null check(verifier~'^[0-9a-f]{64}$'),organizer_voter uuid,
 mode text not null check(mode in ('open','roster')),phase text not null default 'open' check(phase in ('open','closed','drawn')),
 budget numeric(10,2) check(budget between 0 and 100000),gift_date date,revision integer not null default 1,draw_revision integer not null default 0,
 anonymous boolean not null default false check(not anonymous),anonymity_revision integer not null default 0,
 last_activity_at timestamptz not null default now()
);
create table amigo.draw_people (
 poll_id uuid references amigo.draw_events on delete cascade,id uuid,name text not null check(length(trim(name)) between 1 and 60),
 display_name text not null check(length(trim(display_name)) between 1 and 60),verifier text check(verifier~'^[0-9a-f]{64}$'),personal_revision integer not null default 1,primary key(poll_id,id)
);
create unique index draw_login_name on amigo.draw_people(poll_id,lower(trim(name)));
create unique index draw_display_name on amigo.draw_people(poll_id,lower(trim(display_name)));
create table amigo.draw_members (poll_id uuid references amigo.draw_events on delete cascade,actor uuid,organizer boolean not null default false,primary key(poll_id,actor));
create table amigo.draw_wishes (poll_id uuid,voter uuid,wishlist text not null default '' check(length(wishlist)<=1000),primary key(poll_id,voter),foreign key(poll_id,voter) references amigo.draw_people on delete cascade);
create table amigo.draw_exclusions (poll_id uuid,a uuid,b uuid,check(a<b),primary key(poll_id,a,b),foreign key(poll_id,a) references amigo.draw_people on delete cascade,foreign key(poll_id,b) references amigo.draw_people on delete cascade);
create table amigo.draw_pairs (poll_id uuid,giver uuid,recipient uuid,check(giver<>recipient),primary key(poll_id,giver),unique(poll_id,recipient),foreign key(poll_id,giver) references amigo.draw_people on delete cascade,foreign key(poll_id,recipient) references amigo.draw_people on delete cascade);
create table amigo.draw_receipts (actor uuid,operation uuid,poll_id uuid references amigo.draw_events on delete cascade,kind text,identity jsonb,primary key(actor,operation));
create table amigo.draw_totals (singleton boolean primary key default true check(singleton),created bigint not null default 0,completed bigint not null default 0,paired bigint not null default 0,resets bigint not null default 0,counted_since timestamptz not null default now());
insert into amigo.draw_totals(singleton) values(true);
revoke all on amigo.draw_events,amigo.draw_people,amigo.draw_members,amigo.draw_wishes,amigo.draw_exclusions,amigo.draw_pairs,amigo.draw_receipts,amigo.draw_totals from public,anon,authenticated;

create or replace function amigo.tool_tables(tool text) returns text[] language plpgsql immutable set search_path='' as $$ begin
 case tool when 'planner' then return array['polls','voters','members','votes','amigo'];when 'group-vote' then return array['choice_polls','choice_voters','choice_members','choice_votes','amigo_choice'];when 'bring' then return array['bring_lists','bring_people','bring_members','bring_claims','amigo_bring'];when 'draw' then return array['draw_events','draw_people','draw_members','draw_wishes','amigo_draw'];else raise exception 'Deze opdracht is niet geldig.';end case;
end $$;

-- Generic recovery may access only the same private identity, never pairs.
alter function amigo.participant_identity(text,uuid,jsonb) rename to participant_identity_before_draw;
do $$ begin execute replace(pg_get_functiondef('amigo.participant_identity_before_draw(text,uuid,jsonb)'::regprocedure),'participant_identity.','participant_identity_before_draw.');end $$;
create function amigo.participant_identity(tool text,p uuid,identity jsonb) returns jsonb language plpgsql set search_path='' as $$
declare person amigo.draw_people;owner_name text;
begin
 if tool<>'draw' then return amigo.participant_identity_before_draw(tool,p,identity);end if;
 if identity is null then return null;end if;
 select * into person from amigo.draw_people where poll_id=p and id=(identity->>'voter')::uuid;
 select organizer_name into owner_name from amigo.draw_events where id=p;
 return identity||jsonb_build_object('name',coalesce(person.display_name,owner_name),'signInName',coalesce(person.name,owner_name),'voter',person.id,'publicVoter',person.id,'anonymityRevision',0);
end $$;
revoke all on function amigo.participant_identity_before_draw(text,uuid,jsonb),amigo.participant_identity(text,uuid,jsonb) from public,anon,authenticated;
create or replace function public.amigo_participant_salt(p uuid,tool text,name text) returns uuid language plpgsql security definer set search_path='' as $$
declare tables text[]:=amigo.tool_tables(tool);salt uuid;
begin
 if auth.uid() is null then raise exception 'Sessie ontbreekt.';end if;
 if nullif(trim(name),'') is null then raise exception 'Vul je naam in.';end if;
 if tool='draw' then select d.id into salt from amigo.draw_people d where d.poll_id=p and lower(trim(amigo_participant_salt.name)) in (lower(trim(d.name)),lower(trim(d.display_name)));
 else execute format('select id from amigo.%I where poll_id=$1 and lower(trim(name))=lower(trim($2))',tables[2]) into salt using p,name;end if;
 return coalesce(salt,gen_random_uuid());
end $$;

create function public.amigo_draw_read(p uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare event amigo.draw_events;owner boolean;
begin
 if auth.uid() is null then raise exception 'Sessie ontbreekt.';end if;
 select * into event from amigo.draw_events where id=p for share;if not found then return null;end if;
 insert into amigo.draw_members values(p,auth.uid(),false) on conflict do nothing;
 select organizer into owner from amigo.draw_members where poll_id=p and actor=auth.uid();
 return jsonb_build_object('title',event.title,'description',event.description,'organizerName',event.organizer_name,'organizerVoter',event.organizer_voter,'organizer',owner,
  'mode',event.mode,'phase',event.phase,'status',case when event.phase='open' then 'open' else 'closed' end,'budget',event.budget,'giftDate',event.gift_date,'revision',event.revision,'drawRevision',event.draw_revision,'anonymous',false,'anonymityRevision',0,
  'votes',coalesce((select jsonb_object_agg(id,jsonb_build_object('name',display_name,'claimed',verifier is not null,'votesJson','{}')) from amigo.draw_people where poll_id=p),'{}'::jsonb),
  'exclusions',case when owner then coalesce((select jsonb_agg(jsonb_build_array(a,b) order by a,b) from amigo.draw_exclusions where poll_id=p),'[]'::jsonb) else '[]'::jsonb end);
end $$;
create function public.amigo_draw_action_status(p uuid,operation uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare r amigo.draw_receipts;identity jsonb;person amigo.draw_people;owner boolean;
begin
 if auth.uid() is null then raise exception 'Sessie ontbreekt.';end if;
 select * into r from amigo.draw_receipts where actor=auth.uid() and draw_receipts.operation=amigo_draw_action_status.operation and poll_id=p;
 if not found then return jsonb_build_object('accepted',false);end if;
 identity:=r.identity;
 if identity is not null then
  select organizer into owner from amigo.draw_members where poll_id=p and actor=auth.uid();
  select * into person from amigo.draw_people where poll_id=p and id=(identity->>'voter')::uuid and verifier=identity->>'proof';
  if person.id is null and not(coalesce(owner,false) and coalesce((identity->>'organizer')::boolean,false)) then identity:=null;
  else identity:=amigo.participant_identity('draw',p,identity||jsonb_build_object('organizer',coalesce(owner,false)));end if;
 end if;
 return jsonb_build_object('accepted',true,'poll',public.amigo_draw_read(p),'session',identity);
end $$;

-- Randomised augmenting-path matching finds a valid perfect matching whenever
-- one exists. Random UUID ordering is not claimed to sample all matchings uniformly.
create function amigo.draw_augment(giver uuid,allowed jsonb,matching jsonb,seen uuid[]) returns jsonb language plpgsql set search_path='' as $$
declare recipient uuid;previous uuid;result jsonb;
begin
 for recipient in select value::uuid from jsonb_array_elements_text(allowed->giver::text) loop
  if recipient=any(seen) then continue;end if;seen:=array_append(seen,recipient);
  previous:=(matching->>recipient::text)::uuid;
  if previous is null then return jsonb_build_object('ok',true,'matching',matching||jsonb_build_object(recipient,giver),'seen',to_jsonb(seen));end if;
  result:=amigo.draw_augment(previous,allowed,matching,seen);
  select coalesce(array_agg(value::uuid),'{}'::uuid[]) into seen from jsonb_array_elements_text(result->'seen');
  if (result->>'ok')::boolean then return jsonb_build_object('ok',true,'matching',(result->'matching')||jsonb_build_object(recipient,giver),'seen',to_jsonb(seen));end if;
 end loop;
 return jsonb_build_object('ok',false,'matching',matching,'seen',to_jsonb(seen));
end $$;

create function public.amigo_draw_personal(p uuid,voter uuid,proof text) returns jsonb language plpgsql security definer set search_path='' as $$
declare event amigo.draw_events;person amigo.draw_people;recipient jsonb;
begin
 if auth.uid() is null then raise exception 'Sessie ontbreekt.';end if;
 select * into event from amigo.draw_events where id=p for share;
 select * into person from amigo.draw_people where poll_id=p and id=amigo_draw_personal.voter and verifier=amigo_draw_personal.proof;
 if person.id is null then raise exception 'draw.private';end if;
 if event.phase='drawn' then
  select jsonb_build_object('name',d.display_name,'wishlist',coalesce(w.wishlist,'')) into recipient
   from amigo.draw_pairs pairs join amigo.draw_people d on d.poll_id=pairs.poll_id and d.id=pairs.recipient
   left join amigo.draw_wishes w on w.poll_id=d.poll_id and w.voter=d.id where pairs.poll_id=p and pairs.giver=amigo_draw_personal.voter;
 end if;
 return jsonb_build_object('displayName',person.display_name,'wishlist',coalesce((select wishlist from amigo.draw_wishes w where w.poll_id=p and w.voter=person.id),''),'personalRevision',person.personal_revision,'recipient',recipient,'drawRevision',event.draw_revision);
end $$;

create function public.amigo_draw_action(p uuid,operation uuid,kind text,body jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare event amigo.draw_events;person amigo.draw_people;owner boolean;identity jsonb;entry jsonb;target uuid;other uuid;total integer;op amigo.draw_receipts;
 label text;changed boolean:=false;allowed jsonb;matching jsonb:='{}';result jsonb;giver uuid;row record;preserved jsonb;neighbour uuid;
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
     if event.phase<>'open' then raise exception 'draw.registrationClosed';end if;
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
   if label<>person.display_name and event.phase<>'open' then raise exception 'draw.namesLocked';end if;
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
     if event.phase<>'closed' then raise exception 'draw.closeFirst';end if;
     target:=least((body->>'a')::uuid,(body->>'b')::uuid);other:=greatest((body->>'a')::uuid,(body->>'b')::uuid);
     if (body->>'enabled')::boolean then insert into amigo.draw_exclusions values(p,target,other) on conflict do nothing;else delete from amigo.draw_exclusions where poll_id=p and a=target and b=other;end if;changed:=found;
    when 'draw' then
     if event.phase<>'closed' or (body->>'confirm')::boolean is distinct from true then raise exception 'draw.closeFirst';end if;
     select jsonb_object_agg(g.id,coalesce((select jsonb_agg(r.id order by gen_random_uuid()) from amigo.draw_people r where r.poll_id=p and r.id<>g.id and not exists(select from amigo.draw_exclusions x where x.poll_id=p and x.a=least(g.id,r.id) and x.b=greatest(g.id,r.id))),'[]'::jsonb)) into allowed from amigo.draw_people g where g.poll_id=p;
     for giver in select id from amigo.draw_people where poll_id=p order by gen_random_uuid() loop
      result:=amigo.draw_augment(giver,allowed,matching,'{}'::uuid[]);
      if (result->>'ok')::boolean is distinct from true then raise exception 'draw.impossible';end if;matching:=result->'matching';
     end loop;
     for row in select key,value from jsonb_each_text(matching) loop insert into amigo.draw_pairs values(p,row.value::uuid,row.key::uuid);end loop;
     update amigo.draw_events set phase='drawn',draw_revision=draw_revision+1 where id=p;
     update amigo.draw_totals set completed=completed+1,paired=paired+(select count(*) from jsonb_each(matching)) where singleton;changed:=true;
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
create function public.amigo_draw_lock_organizer(p uuid,operation uuid) returns void language plpgsql security definer set search_path='' as $$ begin perform public.amigo_draw_action(p,operation,'lockOrganizer','{}');end $$;
create function public.amigo_draw_can_listen(topic text) returns boolean language sql stable security definer set search_path='' as $$ select exists(select from amigo.draw_members where actor=auth.uid() and 'amigo-draw:'||poll_id::text=topic);$$;
create policy amigo_draw_receive on realtime.messages for select to authenticated using(extension='broadcast' and public.amigo_draw_can_listen(realtime.topic()));
create trigger clean_recovery after delete on amigo.draw_events for each row execute function amigo.clean_recovery('draw','event');
create trigger clean_recovery after delete on amigo.draw_people for each row execute function amigo.clean_recovery('draw','person');
create or replace function amigo.delete_inactive_polls() returns integer language plpgsql security definer set search_path='' as $$
declare total integer;amount integer;begin
 delete from amigo.polls where last_activity_at<=now()-interval '90 days';get diagnostics total=row_count;
 delete from amigo.choice_polls where last_activity_at<=now()-interval '90 days';get diagnostics amount=row_count;total:=total+amount;
 delete from amigo.bring_lists where last_activity_at<=now()-interval '90 days';get diagnostics amount=row_count;total:=total+amount;
 delete from amigo.draw_events where last_activity_at<=now()-interval '90 days';get diagnostics amount=row_count;return total+amount;end $$;
revoke all on function amigo.draw_augment(uuid,jsonb,jsonb,uuid[]),amigo.delete_inactive_polls() from public,anon,authenticated;
revoke all on function public.amigo_draw_read(uuid),public.amigo_draw_action(uuid,uuid,text,jsonb),public.amigo_draw_action_status(uuid,uuid),public.amigo_draw_personal(uuid,uuid,text),public.amigo_draw_lock_organizer(uuid,uuid),public.amigo_draw_can_listen(text) from public,anon;
grant execute on function public.amigo_draw_read(uuid),public.amigo_draw_action(uuid,uuid,text,jsonb),public.amigo_draw_action_status(uuid,uuid),public.amigo_draw_personal(uuid,uuid,text),public.amigo_draw_lock_organizer(uuid,uuid),public.amigo_draw_can_listen(text) to authenticated;

alter function public.amigo_export_participation(uuid,text,jsonb) rename to export_before_draw;
alter function public.export_before_draw(uuid,text,jsonb) set schema amigo;
do $$ begin execute replace(pg_get_functiondef('amigo.export_before_draw(uuid,text,jsonb)'::regprocedure),'amigo_export_participation.','export_before_draw.');end $$;
revoke all on function amigo.export_before_draw(uuid,text,jsonb) from public,anon,authenticated;
create function public.amigo_export_participation(p uuid,tool text,body jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare event amigo.draw_events;person amigo.draw_people;owner boolean;subject jsonb;context jsonb;
begin
 if tool<>'draw' then return amigo.export_before_draw(p,tool,body);end if;
 if auth.uid() is null then raise exception 'dataExport.signInRequired';end if;
 select * into event from amigo.draw_events where id=p for share;if not found then raise exception 'dataExport.missing';end if;
 if body->>'voter' is not null then
  select * into person from amigo.draw_people where poll_id=p and id=(body->>'voter')::uuid and verifier=body->>'proof';
  if person.id is null then raise exception 'dataExport.signInRequired';end if;owner:=person.id=event.organizer_voter;
 else
  select organizer into owner from amigo.draw_members where poll_id=p and actor=auth.uid();
  if owner is distinct from true then raise exception 'dataExport.signInRequired';end if;
 end if;
 subject:=jsonb_build_object('participantId',person.id,'signInName',coalesce(person.name,event.organizer_name),'displayName',coalesce(person.display_name,event.organizer_name),
  'roles',case when owner then case when person.id is null then '["organizer"]'::jsonb else '["organizer","participant"]'::jsonb end else '["participant"]'::jsonb end);
 context:=jsonb_build_object('id',p,'tool',tool,'title',event.title,'status',event.phase,'anonymous',false,'finalOptionId',null);
 if owner then context:=context||jsonb_build_object('createdContent',jsonb_build_object('description',event.description,'settings',jsonb_build_object('mode',event.mode,'budget',event.budget,'giftDate',event.gift_date)));end if;
 -- Deliberately exclude every giver/recipient relationship, including the owner's.
 return jsonb_build_object('schemaVersion',1,'snapshotAt',statement_timestamp(),'event',context,'subject',subject,
  'responses',case when person.id is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object('optionId',person.id,'wishlist',coalesce((select wishlist from amigo.draw_wishes where poll_id=p and voter=person.id),''))) end);
end $$;
revoke all on function public.amigo_export_participation(uuid,text,jsonb) from public,anon;
grant execute on function public.amigo_export_participation(uuid,text,jsonb) to authenticated;
-- Display-name changes must not strand a saved recovery code. Normalise only
-- this tool's own public alias; the original verifier checks remain in force.
alter function public.amigo_recovery(uuid,text,uuid,text,jsonb) rename to recovery_before_draw;
alter function public.recovery_before_draw(uuid,text,uuid,text,jsonb) set schema amigo;
do $$ begin execute replace(pg_get_functiondef('amigo.recovery_before_draw(uuid,text,uuid,text,jsonb)'::regprocedure),'amigo_recovery.','recovery_before_draw.');end $$;
revoke all on function amigo.recovery_before_draw(uuid,text,uuid,text,jsonb) from public,anon,authenticated;
create function public.amigo_recovery(p uuid,tool text,operation uuid,kind text,body jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare canonical text;
begin
 if tool='draw' then
  select d.name into canonical from amigo.draw_people d where d.poll_id=p and lower(trim(body->>'name')) in(lower(trim(d.name)),lower(trim(d.display_name)));
  if canonical is not null then body:=body||jsonb_build_object('name',canonical);end if;
 end if;
 return amigo.recovery_before_draw(p,tool,operation,kind,body);
end $$;
revoke all on function public.amigo_recovery(uuid,text,uuid,text,jsonb) from public,anon;
grant execute on function public.amigo_recovery(uuid,text,uuid,text,jsonb) to authenticated;
notify pgrst,'reload schema';
notify pgrst,'reload schema';
commit;
