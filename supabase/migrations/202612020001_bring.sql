-- Independent bring lists; no changes to existing planner/group-vote records.
begin;
create table amigo.bring_lists (
  id uuid primary key,
  title text not null check(length(trim(title))>0),
  description text not null default '',
  organizer_name text not null check(length(trim(organizer_name))>0),
  verifier text not null check(verifier ~ '^[0-9a-f]{64}$'),
  organizer_voter uuid not null,
  closed boolean not null default false,
  revision integer not null default 1,
  last_activity_at timestamptz not null default now()
);
create table amigo.bring_items (
  poll_id uuid references amigo.bring_lists on delete cascade,
  id uuid,
  label text not null check(length(trim(label))>0),
  description text not null default '',
  quantity integer not null check(quantity between 1 and 999),
  position integer not null check(position>=0),
  revision integer not null default 1,
  primary key(poll_id,id)
);
create table amigo.bring_people (
  poll_id uuid references amigo.bring_lists on delete cascade,
  id uuid,
  name text not null check(length(trim(name))>0),
  verifier text not null check(verifier ~ '^[0-9a-f]{64}$'),
  primary key(poll_id,id)
);
create unique index bring_person_names on amigo.bring_people(poll_id,lower(trim(name)));
create table amigo.bring_members (
  poll_id uuid references amigo.bring_lists on delete cascade,
  actor uuid not null,
  organizer boolean not null default false,
  voter uuid,
  primary key(poll_id,actor)
);
create table amigo.bring_claims (
  poll_id uuid,
  voter uuid,
  item uuid,
  quantity integer not null check(quantity between 1 and 999),
  primary key(poll_id,voter,item),
  foreign key(poll_id,voter) references amigo.bring_people on delete cascade,
  foreign key(poll_id,item) references amigo.bring_items on delete cascade
);
create table amigo.bring_receipts (
  actor uuid not null,
  operation uuid not null,
  poll_id uuid not null references amigo.bring_lists on delete cascade,
  kind text not null,
  session jsonb,
  primary key(actor,operation)
);
create index bring_expiry on amigo.bring_lists(last_activity_at);
revoke all on amigo.bring_lists,amigo.bring_items,amigo.bring_people,amigo.bring_members,amigo.bring_claims,amigo.bring_receipts from public,anon,authenticated;

create function public.amigo_bring_read(p uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sessie ontbreekt.'; end if;
  if not exists(select from amigo.bring_lists where id=p) then return null; end if;
  insert into amigo.bring_members(poll_id,actor) values(p,auth.uid()) on conflict do nothing;
  return (select jsonb_build_object('title',title,'description',description,'organizerName',organizer_name,
    'organizerVoter',organizer_voter,'revision',revision,'status',case when closed then 'closed' else 'open' end,
    'organizer',exists(select from amigo.bring_members where poll_id=p and actor=auth.uid() and organizer),
    'items',coalesce((select jsonb_object_agg(id,jsonb_build_object('id',id,'label',label,'description',description,'quantity',quantity,'position',position,'revision',revision)) from amigo.bring_items where poll_id=p),'{}'::jsonb),
    'votes',coalesce((select jsonb_object_agg(id,jsonb_build_object('name',name,'votesJson','{}')) from amigo.bring_people where poll_id=p),'{}'::jsonb),
    'claims',coalesce((select jsonb_object_agg(voter,amounts) from (select voter,jsonb_object_agg(item,quantity) amounts from amigo.bring_claims where poll_id=p group by voter) c),'{}'::jsonb)) from amigo.bring_lists where id=p);
end $$;

create function public.amigo_bring_action_status(p uuid,operation uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare receipt amigo.bring_receipts; snapshot jsonb; identity jsonb;
begin
  if auth.uid() is null then raise exception 'Sessie ontbreekt.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('bring:'||auth.uid()::text||operation::text,0));
  select * into receipt from amigo.bring_receipts r where r.actor=auth.uid() and r.operation=amigo_bring_action_status.operation and r.poll_id=p;
  if not found then return jsonb_build_object('accepted',false); end if;
  snapshot:=public.amigo_bring_read(p);identity:=receipt.session;
  if identity is not null then
    identity:=identity||jsonb_build_object('organizer',coalesce((snapshot->>'organizer')::boolean,false));
    if not exists(select from amigo.bring_people where poll_id=p and id=(identity->>'voter')::uuid) then identity:=identity||jsonb_build_object('voter',null,'proof',null);end if;
  end if;
  return jsonb_build_object('accepted',true,'poll',snapshot,'session',identity);
end $$;

create function public.amigo_bring_action(p uuid,operation uuid,kind text,body jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor_id uuid:=auth.uid(); current_list amigo.bring_lists; person amigo.bring_people; selected_item amigo.bring_items;
  identity jsonb; accepted jsonb; entry jsonb; ordinal bigint; is_owner boolean; amount integer; mine integer; used integer; items_changed boolean;
begin
  if actor_id is null then raise exception 'Sessie ontbreekt.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('bring:'||actor_id::text||operation::text,0));
  accepted:=public.amigo_bring_action_status(p,operation);
  if (accepted->>'accepted')::boolean then
    if not exists(select from amigo.bring_receipts r where r.actor=actor_id and r.operation=amigo_bring_action.operation and r.kind=amigo_bring_action.kind) then raise exception 'Deze opdracht is niet geldig.';end if;
    return accepted;
  end if;
  if exists(select from amigo.bring_receipts r where r.actor=actor_id and r.operation=amigo_bring_action.operation) then raise exception 'Deze opdracht is niet geldig.';end if;
  if kind in ('createPoll','edit') then
    if jsonb_typeof(body->'items') is distinct from 'array' or jsonb_array_length(body->'items')<1 then raise exception 'bring.itemsRequired';end if;
    if (select count(distinct value->>'id') from jsonb_array_elements(body->'items'))<>jsonb_array_length(body->'items') then raise exception 'Deze opdracht is niet geldig.';end if;
    for entry in select value from jsonb_array_elements(body->'items') loop
      if nullif(trim(entry->>'label'),'') is null or coalesce(entry->>'quantity','') !~ '^[0-9]{1,3}$' then raise exception 'bring.itemInvalid';end if;
      if (entry->>'quantity')::integer not between 1 and 999 then raise exception 'bring.itemInvalid';end if;
    end loop;
  end if;
  if kind='createPoll' then
    insert into amigo.bring_lists(id,title,description,organizer_name,verifier,organizer_voter)
      values(p,trim(body->>'title'),coalesce(body->>'description',''),trim(body->>'organizerName'),body->>'proof',(body->>'voter')::uuid);
    insert into amigo.bring_people values(p,(body->>'voter')::uuid,trim(body->>'organizerName'),body->>'voterProof');
    insert into amigo.bring_members values(p,actor_id,true,(body->>'voter')::uuid);
    for entry,ordinal in select value,ordinality from jsonb_array_elements(body->'items') with ordinality loop
      insert into amigo.bring_items(poll_id,id,label,description,quantity,position) values(p,(entry->>'id')::uuid,trim(entry->>'label'),coalesce(entry->>'description',''),(entry->>'quantity')::integer,ordinal-1);
    end loop;
    identity:=jsonb_build_object('name',trim(body->>'organizerName'),'organizer',true,'voter',body->>'voter','proof',body->>'voterProof');
  else
    -- Serialise every mutation of one list, including claims on different items.
    select * into current_list from amigo.bring_lists where id=p for update;
    if not found then raise exception 'bring.closed';end if;
    if kind='signIn' then
      if nullif(trim(body->>'name'),'') is null then raise exception 'Vul je naam in.';end if;
      is_owner:=lower(trim(body->>'name'))=lower(trim(current_list.organizer_name));
      select * into person from amigo.bring_people where poll_id=p and lower(trim(name))=lower(trim(body->>'name'));
      if is_owner then
        if current_list.verifier is distinct from body->>'organizerProof' then raise exception 'Wachtwoord klopt niet.';end if;
      elsif person.id is not null then
        if person.id is distinct from (body->>'voter')::uuid or person.verifier is distinct from body->>'proof' then raise exception 'Wachtwoord klopt niet.';end if;
      else
        if current_list.closed then raise exception 'bring.closed';end if;
        insert into amigo.bring_people values(p,(body->>'voter')::uuid,trim(body->>'name'),body->>'proof') returning * into person;
        update amigo.bring_lists set last_activity_at=clock_timestamp() where id=p;
      end if;
      insert into amigo.bring_members values(p,actor_id,is_owner,person.id) on conflict(poll_id,actor) do update set organizer=excluded.organizer,voter=excluded.voter;
      identity:=jsonb_build_object('name',person.name,'organizer',is_owner,'voter',person.id,'proof',person.verifier);
    elsif kind='lockOrganizer' then
      update amigo.bring_members set organizer=false,voter=null where poll_id=p and actor=actor_id;
    elsif kind='claim' then
      if current_list.closed then raise exception 'bring.closed';end if;
      if not exists(select from amigo.bring_people v join amigo.bring_members m on m.poll_id=v.poll_id and m.voter=v.id
        where v.poll_id=p and v.id=(body->>'voter')::uuid and v.verifier=body->>'proof' and m.actor=actor_id) then raise exception 'Deze aanmelding is niet geldig. Probeer opnieuw.';end if;
      if coalesce(body->>'quantity','') !~ '^[0-9]{1,3}$' then raise exception 'bring.itemInvalid';end if;
      amount:=(body->>'quantity')::integer;
      select * into selected_item from amigo.bring_items where poll_id=p and id=(body->>'item')::uuid;
      if not found or selected_item.revision is distinct from (body->>'expectedRevision')::integer then raise exception 'bring.changed';end if;
      select coalesce(sum(quantity),0)::integer into used from amigo.bring_claims where poll_id=p and item=selected_item.id and voter<>(body->>'voter')::uuid;
      select coalesce((select quantity from amigo.bring_claims where poll_id=p and item=selected_item.id and voter=(body->>'voter')::uuid),0) into mine;
      if mine is distinct from (body->>'expectedAmount')::integer then raise exception 'bring.changed';end if;
      if used+amount>selected_item.quantity then raise exception 'bring.capacity';end if;
      if amount=0 then delete from amigo.bring_claims where poll_id=p and item=selected_item.id and voter=(body->>'voter')::uuid;
      else insert into amigo.bring_claims values(p,(body->>'voter')::uuid,selected_item.id,amount) on conflict(poll_id,voter,item) do update set quantity=excluded.quantity;end if;
      if mine<>amount then update amigo.bring_lists set last_activity_at=clock_timestamp() where id=p;end if;
    else
      if not exists(select from amigo.bring_members where poll_id=p and actor=actor_id and organizer) then raise exception 'Ontgrendel eerst de bewerkmodus.';end if;
      case kind
        when 'edit' then
          if current_list.revision is distinct from (body->>'expectedRevision')::integer then raise exception 'bring.changed';end if;
          select exists(
            (select id,label,description,quantity,position::bigint from amigo.bring_items where poll_id=p except
              select (value->>'id')::uuid,trim(value->>'label'),coalesce(value->>'description',''),(value->>'quantity')::integer,ordinality-1 from jsonb_array_elements(body->'items') with ordinality)
            union all
            (select (value->>'id')::uuid,trim(value->>'label'),coalesce(value->>'description',''),(value->>'quantity')::integer,ordinality-1 from jsonb_array_elements(body->'items') with ordinality except
              select id,label,description,quantity,position::bigint from amigo.bring_items where poll_id=p)
          ) into items_changed;
          for entry in select value from jsonb_array_elements(body->'items') loop
            if exists(select from amigo.bring_items where poll_id=p and id=(entry->>'id')::uuid and (label,description) is not distinct from (trim(entry->>'label'),coalesce(entry->>'description','')))
              and (entry->>'quantity')::integer<(select coalesce(sum(quantity),0) from amigo.bring_claims where poll_id=p and item=(entry->>'id')::uuid) then raise exception 'bring.quantityBelowClaims';end if;
          end loop;
          select coalesce(sum(c.quantity),0)::integer into used from amigo.bring_claims c where c.poll_id=p and not exists(
            select from jsonb_array_elements(body->'items') e join amigo.bring_items i on i.poll_id=p and i.id=(e.value->>'id')::uuid
              where i.id=c.item and (i.label,i.description) is not distinct from (trim(e.value->>'label'),coalesce(e.value->>'description','')));
          if used>0 and (body->>'confirmRemoval')::boolean is distinct from true then raise exception 'bring.claimedRemoval';end if;
          if used is distinct from coalesce((body->>'removedQuantity')::integer,0) then raise exception 'bring.changed';end if;
          delete from amigo.bring_items where poll_id=p and id not in(select (value->>'id')::uuid from jsonb_array_elements(body->'items'));
          for entry,ordinal in select value,ordinality from jsonb_array_elements(body->'items') with ordinality loop
            if exists(select from amigo.bring_items where poll_id=p and id=(entry->>'id')::uuid and (label,description) is distinct from (trim(entry->>'label'),coalesce(entry->>'description',''))) then
              delete from amigo.bring_claims where poll_id=p and item=(entry->>'id')::uuid;
            end if;
            insert into amigo.bring_items(poll_id,id,label,description,quantity,position) values(p,(entry->>'id')::uuid,trim(entry->>'label'),coalesce(entry->>'description',''),(entry->>'quantity')::integer,ordinal-1)
              on conflict(poll_id,id) do update set label=excluded.label,description=excluded.description,quantity=excluded.quantity,position=excluded.position,
                revision=amigo.bring_items.revision+case when (amigo.bring_items.label,amigo.bring_items.description,amigo.bring_items.quantity) is distinct from (excluded.label,excluded.description,excluded.quantity) then 1 else 0 end;
          end loop;
          if items_changed or (current_list.title,current_list.description) is distinct from (trim(body->>'title'),coalesce(body->>'description','')) then
            update amigo.bring_lists set title=trim(body->>'title'),description=coalesce(body->>'description',''),revision=revision+1,last_activity_at=clock_timestamp() where id=p;
          end if;
        when 'close','reopen' then
          update amigo.bring_lists set closed=(kind='close'),revision=revision+1,last_activity_at=clock_timestamp() where id=p and closed is distinct from (kind='close');
        when 'removeVoter' then
          if current_list.organizer_voter=(body->>'voter')::uuid then raise exception 'Deze opdracht is niet geldig.';end if;
          delete from amigo.bring_people where poll_id=p and id=(body->>'voter')::uuid;
          if found then update amigo.bring_lists set last_activity_at=clock_timestamp() where id=p;end if;
          update amigo.bring_members set voter=null where poll_id=p and voter=(body->>'voter')::uuid;
        else raise exception 'Onbekende wijziging.';
      end case;
    end if;
  end if;
  insert into amigo.bring_receipts values(actor_id,operation,p,kind,identity);
  perform realtime.send('{}'::jsonb,'changed','amigo-bring:'||p::text,true);
  return public.amigo_bring_action_status(p,operation);
end $$;

create function public.amigo_bring_lock_organizer(p uuid,operation uuid) returns void
language plpgsql security definer set search_path='' as $$
begin perform public.amigo_bring_action(p,operation,'lockOrganizer','{}');end $$;
create function public.amigo_bring_can_listen(topic text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from amigo.bring_members where actor=auth.uid() and 'amigo-bring:'||poll_id::text=topic);
$$;
create policy amigo_bring_receive on realtime.messages for select to authenticated using(extension='broadcast' and public.amigo_bring_can_listen(realtime.topic()));
revoke all on function public.amigo_bring_read(uuid),public.amigo_bring_action(uuid,uuid,text,jsonb),public.amigo_bring_action_status(uuid,uuid),public.amigo_bring_lock_organizer(uuid,uuid),public.amigo_bring_can_listen(text) from public,anon;
grant execute on function public.amigo_bring_read(uuid),public.amigo_bring_action(uuid,uuid,text,jsonb),public.amigo_bring_action_status(uuid,uuid),public.amigo_bring_lock_organizer(uuid,uuid),public.amigo_bring_can_listen(text) to authenticated;
create or replace function amigo.delete_inactive_polls() returns integer
language plpgsql security definer set search_path='' as $$
declare total integer; choices integer; lists integer;
begin
  delete from amigo.polls where last_activity_at<=now()-interval '90 days';get diagnostics total=row_count;
  delete from amigo.choice_polls where last_activity_at<=now()-interval '90 days';get diagnostics choices=row_count;
  delete from amigo.bring_lists where last_activity_at<=now()-interval '90 days';get diagnostics lists=row_count;
  return total+choices+lists;
end $$;
revoke all on function amigo.delete_inactive_polls() from public,anon,authenticated;
notify pgrst, 'reload schema';
commit;
