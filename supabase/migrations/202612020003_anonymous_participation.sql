-- Pseudonymous participation shared by all event tools. Real names stay private;
-- passwords and existing registrations survive a change of participation mode.
begin;
alter table amigo.polls add column anonymous boolean not null default false,
  add column anonymity_revision integer not null default 0;
alter table amigo.choice_polls add column anonymous boolean not null default false,
  add column anonymity_revision integer not null default 0;
alter table amigo.bring_lists add column anonymous boolean not null default false,
  add column anonymity_revision integer not null default 0;

-- Public IDs are deliberately unrelated to the UUID used as the password salt.
-- Otherwise a login-name lookup could identify an anonymous row in the overview.
create table amigo.participant_aliases (
  tool text not null check(tool in ('planner','group-vote','bring')),
  poll_id uuid not null,
  voter uuid not null,
  public_id uuid not null default gen_random_uuid(),
  alias text not null,
  primary key(tool,poll_id,voter),
  unique(tool,poll_id,public_id),
  unique(tool,poll_id,alias)
);
revoke all on amigo.participant_aliases from public,anon,authenticated;

create function amigo.tool_tables(tool text) returns text[]
language plpgsql immutable set search_path='' as $$
begin
  case tool
    when 'planner' then return array['polls','voters','members','votes','amigo'];
    when 'group-vote' then return array['choice_polls','choice_voters','choice_members','choice_votes','amigo_choice'];
    when 'bring' then return array['bring_lists','bring_people','bring_members','bring_claims','amigo_bring'];
    else raise exception 'Deze opdracht is niet geldig.';
  end case;
end $$;

create function amigo.assign_participant_alias(tool text,p uuid,v uuid) returns void
language plpgsql set search_path='' as $$
declare
  colours text[]:=array['Blue','Red','Green','Yellow','Purple','Pink','Orange','Silver','Gold','Ivory','Coral','Teal','Indigo','Amber','Violet','Mint','Ruby','Olive','Peach','Turquoise','Crimson','Scarlet','Navy','Lilac'];
  fruits text[]:=array['Apple','Orange','Pear','Banana','Kiwi','Mango','Lemon','Lime','Cherry','Peach','Plum','Apricot','Melon','Grape','Fig','Guava','Papaya','Pineapple','Coconut','Lychee','Nectarine','Clementine','Tangerine','Mandarin','Pomelo','Grapefruit','Persimmon','Quince','Pomegranate','Raspberry','Blueberry','Strawberry','Blackberry','Cranberry','Passionfruit','Dragonfruit','Starfruit','Gooseberry','Mulberry','Date'];
  candidate text; attempt integer:=0;
begin
  if exists(select from amigo.participant_aliases a where a.tool=assign_participant_alias.tool and a.poll_id=p and a.voter=v) then return; end if;
  loop
    candidate:=colours[1+floor(random()*array_length(colours,1))::integer]||' '||fruits[1+floor(random()*array_length(fruits,1))::integer];
    -- Preserve uniqueness even for unusually large groups or repeated collisions.
    if attempt>20 then candidate:=candidate||' '||substr(gen_random_uuid()::text,1,8); end if;
    begin
      insert into amigo.participant_aliases(tool,poll_id,voter,alias) values(tool,p,v,candidate);
      return;
    exception when unique_violation then
      if exists(select from amigo.participant_aliases a where a.tool=assign_participant_alias.tool and a.poll_id=p and a.voter=v) then return; end if;
      attempt:=attempt+1;
    end;
  end loop;
end $$;

create function amigo.participant_alias_trigger() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='DELETE' then
    delete from amigo.participant_aliases where tool=tg_argv[0] and poll_id=old.poll_id and voter=old.id;
    return old;
  end if;
  perform amigo.assign_participant_alias(tg_argv[0],new.poll_id,new.id);
  return new;
end $$;
create trigger participant_alias after insert or delete on amigo.voters for each row execute function amigo.participant_alias_trigger('planner');
create trigger participant_alias after insert or delete on amigo.choice_voters for each row execute function amigo.participant_alias_trigger('group-vote');
create trigger participant_alias after insert or delete on amigo.bring_people for each row execute function amigo.participant_alias_trigger('bring');
select amigo.assign_participant_alias('planner',poll_id,id) from amigo.voters;
select amigo.assign_participant_alias('group-vote',poll_id,id) from amigo.choice_voters;
select amigo.assign_participant_alias('bring',poll_id,id) from amigo.bring_people;

create function amigo.anonymous_snapshot(tool text,p uuid,snapshot jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare tables text[]:=amigo.tool_tables(tool); enabled boolean; revision integer; people jsonb; claims jsonb; owner uuid;
begin
  if snapshot is null then return null; end if;
  execute format('select anonymous,anonymity_revision from amigo.%I where id=$1',tables[1]) into enabled,revision using p;
  snapshot:=snapshot||jsonb_build_object('anonymous',enabled,'anonymityRevision',revision);
  if not enabled then return snapshot; end if;
  select coalesce(jsonb_object_agg(a.public_id,entry.value||jsonb_build_object('name',a.alias)),'{}'::jsonb) into people
    from jsonb_each(snapshot->'votes') entry join amigo.participant_aliases a
      on a.tool=anonymous_snapshot.tool and a.poll_id=p and a.voter=entry.key::uuid;
  select a.public_id into owner from amigo.participant_aliases a
    where a.tool=anonymous_snapshot.tool and a.poll_id=p and a.voter=(snapshot->>'organizerVoter')::uuid;
  snapshot:=snapshot||jsonb_build_object('votes',people,'organizerName','',
    -- Identifying which alias is the organiser would defeat anonymity for them.
    'organizerVoter',case when (snapshot->>'organizer')::boolean then owner end);
  if snapshot ? 'claims' then
    select coalesce(jsonb_object_agg(a.public_id,entry.value),'{}'::jsonb) into claims
      from jsonb_each(snapshot->'claims') entry join amigo.participant_aliases a
        on a.tool=anonymous_snapshot.tool and a.poll_id=p and a.voter=entry.key::uuid;
    snapshot:=snapshot||jsonb_build_object('claims',claims);
  end if;
  return snapshot;
end $$;

create function amigo.participant_identity(tool text,p uuid,identity jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare tables text[]:=amigo.tool_tables(tool); enabled boolean; revision integer; person record; masked record;
begin
  if identity is null then return null; end if;
  execute format('select anonymous,anonymity_revision from amigo.%I where id=$1',tables[1]) into enabled,revision using p;
  execute format('select id,name from amigo.%I where poll_id=$1 and id=$2',tables[2]) into person using p,(identity->>'voter')::uuid;
  if person.id is not null then
    select a.public_id,a.alias into masked from amigo.participant_aliases a
      where a.tool=participant_identity.tool and a.poll_id=p and a.voter=person.id;
    return identity||jsonb_build_object('name',case when enabled then masked.alias else person.name end,
      'publicVoter',case when enabled then masked.public_id else person.id end,'anonymityRevision',revision);
  end if;
  return identity||jsonb_build_object('voter',null,'publicVoter',null,'proof',null,'anonymityRevision',revision);
end $$;

-- Resolves only a password salt, never the public ID or assigned alias. New and
-- existing names have the same response shape; the password check is still required.
create function public.amigo_participant_salt(p uuid,tool text,name text) returns uuid
language plpgsql security definer set search_path='' as $$
declare tables text[]:=amigo.tool_tables(tool); salt uuid;
begin
  if auth.uid() is null then raise exception 'Sessie ontbreekt.'; end if;
  if nullif(trim(name),'') is null then raise exception 'Vul je naam in.'; end if;
  execute format('select id from amigo.%I where poll_id=$1 and lower(trim(name))=lower(trim($2))',tables[2]) into salt using p,name;
  return coalesce(salt,gen_random_uuid());
end $$;

create function public.amigo_participant_identity(p uuid,tool text,voter uuid,proof text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare tables text[]:=amigo.tool_tables(tool); allowed boolean;
begin
  if auth.uid() is null then raise exception 'Sessie ontbreekt.'; end if;
  execute format('select exists(select from amigo.%I where poll_id=$1 and id=$2 and verifier=$3)',tables[2]) into allowed using p,voter,proof;
  if not allowed then return null; end if;
  return amigo.participant_identity(tool,p,jsonb_build_object('voter',voter));
end $$;

create function amigo.anonymity_action(tool text,p uuid,operation uuid,kind text,body jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  tables text[]:=amigo.tool_tables(tool); accepted jsonb; result jsonb; current_mode boolean; revision integer;
  target_mode boolean; change_mode boolean:=false; authorized boolean; target uuid; person record;
begin
  if auth.uid() is null then raise exception 'Sessie ontbreekt.'; end if;
  -- The outer lock covers the mode change and receipt creation as one transaction.
  perform pg_advisory_xact_lock(hashtextextended('anonymous:'||tool||auth.uid()::text||operation::text,0));
  execute format('select public.%I($1,$2)',tables[5]||'_action_status') into accepted using p,operation;
  if (accepted->>'accepted')::boolean then
    -- Let the original dispatcher check receipt-kind reuse without reapplying a toggle.
    execute format('select amigo.%I($1,$2,$3,$4)',tables[5]||'_action_before_anonymity') into result using p,operation,kind,body;
    return result;
  end if;
  if kind<>'createPoll' then
    execute format('select anonymous,anonymity_revision from amigo.%I where id=$1 for update',tables[1]) into current_mode,revision using p;
    if kind='edit' and body ? 'anonymous' then
      if coalesce((body->>'expectedAnonymityRevision')::integer,0) is distinct from revision then raise exception 'anonymous.changed'; end if;
      target_mode:=(body->>'anonymous')::boolean;
      if target_mode is null then raise exception 'Deze opdracht is niet geldig.'; end if;
      change_mode:=target_mode is distinct from current_mode;
      if change_mode then
        execute format('select exists(select from amigo.%I where poll_id=$1 and actor=$2 and organizer)',tables[3]) into authorized using p,auth.uid();
        if not authorized then raise exception 'Ontgrendel eerst de bewerkmodus.'; end if;
        if (body->>'confirmAnonymityReset')::boolean is distinct from true then raise exception 'anonymous.confirmRequired'; end if;
      end if;
    end if;
    if kind='claim' and coalesce((body->>'expectedAnonymityRevision')::integer,0) is distinct from revision then raise exception 'anonymous.changed'; end if;
    if kind='removeVoter' and current_mode then
      select a.voter into target from amigo.participant_aliases a where a.tool=anonymity_action.tool and a.poll_id=p and a.public_id=(body->>'voter')::uuid;
      if target is null then raise exception 'Deze deelnemer is verwijderd.'; end if;
      body:=body||jsonb_build_object('voter',target);
    end if;
  end if;
  execute format('select amigo.%I($1,$2,$3,$4)',tables[5]||'_action_before_anonymity') into result using p,operation,kind,body;
  if kind='createPoll' then
    execute format('update amigo.%I set anonymous=$2 where id=$1',tables[1]) using p,coalesce((body->>'anonymous')::boolean,false);
  elsif change_mode then
    execute format('delete from amigo.%I where poll_id=$1',tables[4]) using p;
    execute format('update amigo.%I set anonymous=$2,anonymity_revision=anonymity_revision+1,last_activity_at=clock_timestamp(),%s where id=$1',tables[1],
      case tool when 'planner' then 'final_date=null' when 'group-vote' then 'final_option=null' else 'closed=false,revision=revision+1' end) using p,target_mode;
    -- Never allow matching a newly anonymous participant to a previous named row.
    delete from amigo.participant_aliases a where a.tool=anonymity_action.tool and a.poll_id=p;
    for person in execute format('select id from amigo.%I where poll_id=$1',tables[2]) using p loop
      perform amigo.assign_participant_alias(tool,p,person.id);
    end loop;
  end if;
  execute format('select public.%I($1,$2)',tables[5]||'_action_status') into result using p,operation;
  return result;
end $$;

-- Keep the existing action/statistics implementations and receipts. Wrappers
-- always return a fresh sanitised snapshot, including recovered old receipts.
do $migration$
declare tool text; tables text[]; prefix text; source text;
begin
  foreach tool in array array['planner','group-vote','bring'] loop
    tables:=amigo.tool_tables(tool);prefix:=tables[5];
    execute format('alter function public.%I(uuid) rename to %I',prefix||'_read',prefix||'_read_before_anonymity');
    execute format('alter function public.%I(uuid) set schema amigo',prefix||'_read_before_anonymity');
    execute format('revoke all on function amigo.%I(uuid) from public,anon,authenticated',prefix||'_read_before_anonymity');
    execute format('create function public.%I(p uuid) returns jsonb language sql security definer set search_path='''' as %L',prefix||'_read',
      format('select amigo.anonymous_snapshot(%L,p,amigo.%I(p));',tool,prefix||'_read_before_anonymity'));

    execute format('alter function public.%I(uuid,uuid) rename to %I',prefix||'_action_status',prefix||'_status_before_anonymity');
    execute format('alter function public.%I(uuid,uuid) set schema amigo',prefix||'_status_before_anonymity');
    select pg_get_functiondef(to_regprocedure(format('amigo.%I(uuid,uuid)',prefix||'_status_before_anonymity'))) into source;
    source:=replace(source,prefix||'_action_status.',prefix||'_status_before_anonymity.');
    execute source;
    execute format('revoke all on function amigo.%I(uuid,uuid) from public,anon,authenticated',prefix||'_status_before_anonymity');
    execute format('create function public.%I(p uuid,operation uuid) returns jsonb language sql security definer set search_path='''' as %L',prefix||'_action_status',
      format('select result||case when result->''session'' is not null and result->''session''<>''null''::jsonb then jsonb_build_object(''session'',amigo.participant_identity(%L,p,result->''session'')) else ''{}''::jsonb end from (select amigo.%I(p,operation) result) r;',tool,prefix||'_status_before_anonymity'));

    execute format('alter function public.%I(uuid,uuid,text,jsonb) rename to %I',prefix||'_action',prefix||'_action_before_anonymity');
    execute format('alter function public.%I(uuid,uuid,text,jsonb) set schema amigo',prefix||'_action_before_anonymity');
    select pg_get_functiondef(to_regprocedure(format('amigo.%I(uuid,uuid,text,jsonb)',prefix||'_action_before_anonymity'))) into source;
    source:=replace(source,prefix||'_action.',prefix||'_action_before_anonymity.');
    execute source;
    execute format('revoke all on function amigo.%I(uuid,uuid,text,jsonb) from public,anon,authenticated',prefix||'_action_before_anonymity');
    execute format('create function public.%I(p uuid,operation uuid,kind text,body jsonb) returns jsonb language sql security definer set search_path='''' as %L',prefix||'_action',
      format('select amigo.anonymity_action(%L,p,operation,kind,body);',tool));

    execute format('revoke all on function public.%I(uuid),public.%I(uuid,uuid),public.%I(uuid,uuid,text,jsonb) from public,anon',prefix||'_read',prefix||'_action_status',prefix||'_action');
    execute format('grant execute on function public.%I(uuid),public.%I(uuid,uuid),public.%I(uuid,uuid,text,jsonb) to authenticated',prefix||'_read',prefix||'_action_status',prefix||'_action');
    if tool<>'bring' then
      execute format('alter function public.%I(uuid,uuid,jsonb) rename to %I',prefix||'_submit_ballot',prefix||'_ballot_before_anonymity');
      execute format('alter function public.%I(uuid,uuid,jsonb) set schema amigo',prefix||'_ballot_before_anonymity');
      select pg_get_functiondef(to_regprocedure(format('amigo.%I(uuid,uuid,jsonb)',prefix||'_ballot_before_anonymity'))) into source;
      source:=replace(source,prefix||'_submit_ballot.',prefix||'_ballot_before_anonymity.');
      execute source;
      execute format('revoke all on function amigo.%I(uuid,uuid,jsonb) from public,anon,authenticated',prefix||'_ballot_before_anonymity');
      execute format('create function public.%I(p uuid,operation uuid,body jsonb) returns void language plpgsql security definer set search_path='''' as %L',prefix||'_submit_ballot',
        format('declare revision integer; begin if auth.uid() is null then raise exception ''Sessie ontbreekt.''; end if; select anonymity_revision into revision from amigo.%I where id=p for update; if coalesce((body->>''expectedAnonymityRevision'')::integer,0) is distinct from revision then raise exception ''anonymous.changed''; end if; perform amigo.%I(p,operation,body); end;',tables[1],prefix||'_ballot_before_anonymity'));
      execute format('revoke all on function public.%I(uuid,uuid,jsonb) from public,anon',prefix||'_submit_ballot');
      execute format('grant execute on function public.%I(uuid,uuid,jsonb) to authenticated',prefix||'_submit_ballot');
    end if;
  end loop;
end $migration$;

-- These lower-level planner mutations bypass the public-ID translation. They
-- remain callable by the SECURITY DEFINER dispatcher, not by an organiser client.
revoke all on function public.amigo_apply(uuid,uuid,text,jsonb),public.amigo_edit(uuid,uuid,jsonb),public.amigo_sign_in(uuid,uuid,jsonb) from public,anon,authenticated;
revoke all on function amigo.tool_tables(text),amigo.assign_participant_alias(text,uuid,uuid),amigo.participant_alias_trigger(),
  amigo.anonymous_snapshot(text,uuid,jsonb),amigo.participant_identity(text,uuid,jsonb),amigo.anonymity_action(text,uuid,uuid,text,jsonb) from public,anon,authenticated;
revoke all on function public.amigo_participant_salt(uuid,text,text),public.amigo_participant_identity(uuid,text,uuid,text) from public,anon;
grant execute on function public.amigo_participant_salt(uuid,text,text),public.amigo_participant_identity(uuid,text,uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
