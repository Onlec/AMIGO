-- A second independent event tool. Existing date links/data remain intact.
begin;

create table amigo.choice_polls (
  id uuid primary key,
  title text not null check(length(trim(title))>0),
  description text not null default '',
  organizer_name text not null check(length(trim(organizer_name))>0),
  verifier text not null check(verifier ~ '^[0-9a-f]{64}$'),
  organizer_voter uuid,
  final_option uuid,
  last_activity_at timestamptz not null default now()
);
create table amigo.choice_options (
  poll_id uuid references amigo.choice_polls on delete cascade,
  id uuid,
  label text not null check(length(trim(label))>0),
  description text not null default '',
  position integer not null check(position>=0),
  revision integer not null default 1 check(revision>0),
  primary key(poll_id,id)
);
create table amigo.choice_members (
  poll_id uuid references amigo.choice_polls on delete cascade,
  actor uuid not null,
  organizer boolean not null default false,
  primary key(poll_id,actor)
);
create table amigo.choice_voters (
  poll_id uuid references amigo.choice_polls on delete cascade,
  id uuid,
  name text not null check(length(trim(name))>0),
  verifier text not null check(verifier ~ '^[0-9a-f]{64}$'),
  primary key(poll_id,id)
);
create unique index choice_voter_names on amigo.choice_voters(poll_id,lower(trim(name)));
create table amigo.choice_votes (
  poll_id uuid,
  voter uuid,
  option_id uuid,
  value text not null check(value in ('yes','maybe','no','none')),
  primary key(poll_id,voter,option_id),
  foreign key(poll_id,voter) references amigo.choice_voters on delete cascade,
  foreign key(poll_id,option_id) references amigo.choice_options on delete cascade
);
create table amigo.choice_receipts (
  actor uuid not null,
  operation uuid not null,
  poll_id uuid not null references amigo.choice_polls on delete cascade,
  kind text not null,
  session jsonb,
  primary key(actor,operation)
);
create index choice_expiry on amigo.choice_polls(last_activity_at);
revoke all on amigo.choice_polls,amigo.choice_options,amigo.choice_members,amigo.choice_voters,
  amigo.choice_votes,amigo.choice_receipts from public,anon,authenticated;

create function public.amigo_choice_read(p uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sessie ontbreekt.'; end if;
  if not exists(select from amigo.choice_polls where id=p) then return null; end if;
  insert into amigo.choice_members(poll_id,actor) values(p,auth.uid()) on conflict do nothing;
  return (select jsonb_build_object('title',title,'description',description,'organizerName',organizer_name,
    'organizerVoter',organizer_voter,'finalOptionId',final_option,'status',case when final_option is null then 'open' else 'closed' end,
    'organizer',exists(select from amigo.choice_members where poll_id=p and actor=auth.uid() and organizer),
    'options',coalesce((select jsonb_object_agg(id,jsonb_build_object('id',id,'label',label,'description',description,
      'position',position,'revision',revision)) from amigo.choice_options where poll_id=p),'{}'::jsonb),
    'votes',coalesce((select jsonb_object_agg(v.id,jsonb_build_object('name',v.name,'votesJson',
      coalesce((select jsonb_object_agg(option_id,value)::text from amigo.choice_votes where poll_id=p and voter=v.id),'{}')))
      from amigo.choice_voters v where v.poll_id=p),'{}'::jsonb)) from amigo.choice_polls where id=p);
end $$;

create function public.amigo_choice_action_status(p uuid, operation uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare receipt amigo.choice_receipts; snapshot jsonb; identity jsonb;
begin
  if auth.uid() is null then raise exception 'Sessie ontbreekt.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('choice:'||auth.uid()::text||operation::text,0));
  select * into receipt from amigo.choice_receipts r where r.actor=auth.uid() and r.operation=amigo_choice_action_status.operation and r.poll_id=p;
  if not found then return jsonb_build_object('accepted',false); end if;
  snapshot:=public.amigo_choice_read(p); identity:=receipt.session;
  if identity is not null then
    identity:=identity||jsonb_build_object('organizer',coalesce((snapshot->>'organizer')::boolean,false));
    if not exists(select from amigo.choice_voters where poll_id=p and id=(identity->>'voter')::uuid) then
      identity:=identity||jsonb_build_object('voter',null,'proof',null);
    end if;
  end if;
  return jsonb_build_object('accepted',true,'poll',snapshot,'session',identity);
end $$;

create function public.amigo_choice_action(p uuid, operation uuid, kind text, body jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor_id uuid:=auth.uid(); current_poll amigo.choice_polls; person amigo.choice_voters;
  identity jsonb; accepted jsonb; item jsonb; ordinal bigint; owner uuid; is_owner boolean;
  options_changed boolean; changed_count integer:=0;
begin
  if actor_id is null then raise exception 'Sessie ontbreekt.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('choice:'||actor_id::text||operation::text,0));
  accepted:=public.amigo_choice_action_status(p,operation);
  if (accepted->>'accepted')::boolean then
    if not exists(select from amigo.choice_receipts r where r.actor=actor_id and r.operation=amigo_choice_action.operation and r.kind=amigo_choice_action.kind)
      then raise exception 'Deze opdracht is niet geldig.'; end if;
    return accepted;
  end if;
  if exists(select from amigo.choice_receipts r where r.actor=actor_id and r.operation=amigo_choice_action.operation) then raise exception 'Deze opdracht is niet geldig.'; end if;
  if kind='createPoll' then
    if jsonb_typeof(body->'options') is distinct from 'array' or jsonb_array_length(body->'options')<2 then raise exception 'group.twoOptions'; end if;
    if (select count(distinct value->>'id') from jsonb_array_elements(body->'options'))<>jsonb_array_length(body->'options') then raise exception 'Deze opdracht is niet geldig.'; end if;
    insert into amigo.choice_polls(id,title,description,organizer_name,verifier)
      values(p,trim(body->>'title'),coalesce(body->>'description',''),trim(body->>'organizerName'),body->>'proof');
    for item,ordinal in select value,ordinality from jsonb_array_elements(body->'options') with ordinality loop
      insert into amigo.choice_options(poll_id,id,label,description,position)
        values(p,(item->>'id')::uuid,trim(item->>'label'),coalesce(item->>'description',''),ordinal-1);
    end loop;
    owner:=(body->>'voter')::uuid;
    if owner is not null then
      insert into amigo.choice_voters values(p,owner,trim(body->>'organizerName'),body->>'voterProof');
      update amigo.choice_polls set organizer_voter=owner where id=p;
    end if;
    insert into amigo.choice_members values(p,actor_id,true);
    identity:=jsonb_build_object('name',trim(body->>'organizerName'),'organizer',true,'voter',owner,'proof',body->>'voterProof');
  else
    select * into current_poll from amigo.choice_polls where id=p for update;
    if not found then raise exception 'group.missing'; end if;
    if kind='signIn' then
      if nullif(trim(body->>'name'),'') is null then raise exception 'Vul je naam in.'; end if;
      is_owner:=lower(trim(body->>'name'))=lower(trim(current_poll.organizer_name));
      select * into person from amigo.choice_voters where poll_id=p and lower(trim(name))=lower(trim(body->>'name'));
      if is_owner then
        if current_poll.verifier is distinct from body->>'organizerProof' then raise exception 'Wachtwoord klopt niet.'; end if;
        if current_poll.organizer_voter is not null then
          select * into person from amigo.choice_voters where poll_id=p and id=current_poll.organizer_voter;
        end if;
      elsif person.id is not null then
        if person.id is distinct from (body->>'voter')::uuid or person.verifier is distinct from body->>'proof' then raise exception 'Wachtwoord klopt niet.'; end if;
      else
        if current_poll.final_option is not null then raise exception 'group.closed'; end if;
        insert into amigo.choice_voters values(p,(body->>'voter')::uuid,trim(body->>'name'),body->>'proof') returning * into person;
        update amigo.choice_polls set last_activity_at=clock_timestamp() where id=p;
      end if;
      insert into amigo.choice_members values(p,actor_id,is_owner) on conflict(poll_id,actor) do update set organizer=excluded.organizer;
      identity:=jsonb_build_object('name',case when is_owner then current_poll.organizer_name else person.name end,
        'organizer',is_owner,'voter',case when is_owner then current_poll.organizer_voter else person.id end,
        'proof',person.verifier);
    elsif kind='lockOrganizer' then
      update amigo.choice_members set organizer=false where poll_id=p and actor=actor_id;
    else
      if not exists(select from amigo.choice_members where poll_id=p and actor=actor_id and organizer) then raise exception 'Ontgrendel eerst de bewerkmodus.'; end if;
      case kind
        when 'edit' then
          if body ? 'options' then
            if jsonb_typeof(body->'options') is distinct from 'array' or jsonb_array_length(body->'options')<2 then raise exception 'group.twoOptions'; end if;
            if (select count(distinct value->>'id') from jsonb_array_elements(body->'options'))<>jsonb_array_length(body->'options') then raise exception 'Deze opdracht is niet geldig.'; end if;
            -- Compare actual option contents/order, not the presence of a form field.
            select exists(
              (select id,label,description,position::bigint from amigo.choice_options where poll_id=p except
               select (value->>'id')::uuid,trim(value->>'label'),coalesce(value->>'description',''),ordinality-1 from jsonb_array_elements(body->'options') with ordinality)
              union all
              (select (value->>'id')::uuid,trim(value->>'label'),coalesce(value->>'description',''),ordinality-1 from jsonb_array_elements(body->'options') with ordinality except
               select id,label,description,position::bigint from amigo.choice_options where poll_id=p)
            ) into options_changed;
            if options_changed and current_poll.final_option is not null then raise exception 'group.reopenFirst'; end if;
            -- Deletes and invalidation are atomic with the revised labels.
            delete from amigo.choice_options where poll_id=p and id not in(select (value->>'id')::uuid from jsonb_array_elements(body->'options'));
            get diagnostics changed_count=row_count;
            for item,ordinal in select value,ordinality from jsonb_array_elements(body->'options') with ordinality loop
              if exists(select from amigo.choice_options where poll_id=p and id=(item->>'id')::uuid
                and (label,description) is distinct from (trim(item->>'label'),coalesce(item->>'description',''))) then
                delete from amigo.choice_votes where poll_id=p and option_id=(item->>'id')::uuid;
              end if;
              insert into amigo.choice_options(poll_id,id,label,description,position)
                values(p,(item->>'id')::uuid,trim(item->>'label'),coalesce(item->>'description',''),ordinal-1)
                on conflict(poll_id,id) do update set label=excluded.label,description=excluded.description,position=excluded.position,
                  revision=amigo.choice_options.revision+case when (amigo.choice_options.label,amigo.choice_options.description)
                    is distinct from (excluded.label,excluded.description) then 1 else 0 end;
            end loop;
          end if;
          if body ? 'organizerParticipation' then
            owner:=current_poll.organizer_voter;
            if (body->'organizerParticipation'->>'enabled')::boolean then
              if owner is null then
                if current_poll.final_option is not null then raise exception 'group.closed'; end if;
                owner:=(body->'organizerParticipation'->>'voter')::uuid;
                insert into amigo.choice_voters values(p,owner,current_poll.organizer_name,body->'organizerParticipation'->>'proof');
              end if;
            else
              delete from amigo.choice_voters where poll_id=p and id=owner;owner:=null;
            end if;
            update amigo.choice_polls set organizer_voter=owner where id=p;
            identity:=jsonb_build_object('name',current_poll.organizer_name,'organizer',true,'voter',owner,
              'proof',(select verifier from amigo.choice_voters where poll_id=p and id=owner));
          end if;
          update amigo.choice_polls set title=coalesce(trim(body->>'title'),title),description=coalesce(body->>'description',description),
            last_activity_at=case when options_changed or body ? 'organizerParticipation' or (title,description)
              is distinct from (coalesce(trim(body->>'title'),title),coalesce(body->>'description',description)) then clock_timestamp() else last_activity_at end where id=p;
        when 'close' then
          if not exists(select from amigo.choice_options where poll_id=p and id=(body->>'option')::uuid and revision=(body->>'expectedRevision')::integer) then raise exception 'group.optionChanged'; end if;
          update amigo.choice_polls set final_option=(body->>'option')::uuid,last_activity_at=case when final_option is distinct from (body->>'option')::uuid then clock_timestamp() else last_activity_at end where id=p;
        when 'reopen' then
          update amigo.choice_polls set final_option=null,last_activity_at=case when final_option is not null then clock_timestamp() else last_activity_at end where id=p;
        when 'removeVoter' then
          delete from amigo.choice_voters where poll_id=p and id=(body->>'voter')::uuid;
          if found then update amigo.choice_polls set organizer_voter=case when organizer_voter=(body->>'voter')::uuid then null else organizer_voter end,last_activity_at=clock_timestamp() where id=p; end if;
        else raise exception 'Onbekende wijziging.';
      end case;
    end if;
  end if;
  insert into amigo.choice_receipts values(actor_id,operation,p,kind,identity);
  perform realtime.send('{}'::jsonb,'changed','amigo-choice:'||p::text,true);
  return public.amigo_choice_action_status(p,operation);
end $$;

create function public.amigo_choice_lock_organizer(p uuid, operation uuid) returns void
language plpgsql security definer set search_path='' as $$
begin perform public.amigo_choice_action(p,operation,'lockOrganizer','{}'); end $$;

create function public.amigo_choice_submit_ballot(p uuid, operation uuid, body jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare item record; changed boolean:=false; current_poll amigo.choice_polls;
begin
  if auth.uid() is null then raise exception 'Sessie ontbreekt.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('choice:'||auth.uid()::text||operation::text,0));
  if exists(select from amigo.choice_receipts r where actor=auth.uid() and r.operation=amigo_choice_submit_ballot.operation) then
    if not exists(select from amigo.choice_receipts r where actor=auth.uid() and r.operation=amigo_choice_submit_ballot.operation and poll_id=p and kind='ballot') then raise exception 'Deze opdracht is niet geldig.'; end if;
    return;
  end if;
  select * into current_poll from amigo.choice_polls where id=p for update;
  if not found or current_poll.final_option is not null then raise exception 'group.closed'; end if;
  if body->>'submissionMode' is distinct from 'online' then raise exception 'Vernieuw de pagina om online te stemmen.'; end if;
  if not exists(select from amigo.choice_voters where poll_id=p and id=(body->>'voter')::uuid and verifier=body->>'proof') then raise exception 'Deze aanmelding is niet geldig. Probeer opnieuw.'; end if;
  if jsonb_typeof(body->'changes') is distinct from 'object' or body->'changes'='{}'::jsonb then raise exception 'Vul je beschikbaarheid in.'; end if;
  for item in select * from jsonb_each_text(body->'changes') loop
    if not exists(select from amigo.choice_options where poll_id=p and id=item.key::uuid and revision=(body->'expectedRevisions'->>item.key)::integer) then raise exception 'group.optionChanged'; end if;
    insert into amigo.choice_votes values(p,(body->>'voter')::uuid,item.key::uuid,item.value)
      on conflict(poll_id,voter,option_id) do update set value=excluded.value where amigo.choice_votes.value is distinct from excluded.value;
    changed:=changed or found;
  end loop;
  if changed then update amigo.choice_polls set last_activity_at=clock_timestamp() where id=p; end if;
  insert into amigo.choice_receipts values(auth.uid(),operation,p,'ballot',null);
  perform realtime.send('{}'::jsonb,'changed','amigo-choice:'||p::text,true);
end $$;

create function public.amigo_choice_can_listen(topic text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from amigo.choice_members where actor=auth.uid() and 'amigo-choice:'||poll_id::text=topic);
$$;
create policy amigo_choice_receive on realtime.messages for select to authenticated
  using(extension='broadcast' and public.amigo_choice_can_listen(realtime.topic()));

revoke all on function public.amigo_choice_read(uuid),public.amigo_choice_action(uuid,uuid,text,jsonb),
  public.amigo_choice_action_status(uuid,uuid),public.amigo_choice_lock_organizer(uuid,uuid),
  public.amigo_choice_submit_ballot(uuid,uuid,jsonb),public.amigo_choice_can_listen(text) from public,anon;
grant execute on function public.amigo_choice_read(uuid),public.amigo_choice_action(uuid,uuid,text,jsonb),
  public.amigo_choice_action_status(uuid,uuid),public.amigo_choice_lock_organizer(uuid,uuid),
  public.amigo_choice_submit_ballot(uuid,uuid,jsonb),public.amigo_choice_can_listen(text) to authenticated;

-- Existing planners receive at least a fresh 90-day window. Read/login does not extend it.
update amigo.polls set last_activity_at=greatest(last_activity_at,now());
create or replace function amigo.delete_inactive_polls() returns integer
language plpgsql security definer set search_path='' as $$
declare total integer; choices integer;
begin
  delete from amigo.polls where last_activity_at<=now()-interval '90 days';get diagnostics total=row_count;
  delete from amigo.choice_polls where last_activity_at<=now()-interval '90 days';get diagnostics choices=row_count;
  return total+choices;
end $$;
revoke all on function amigo.delete_inactive_polls() from public,anon,authenticated;
commit;
