-- Per-event self-service recovery. No organiser can recover another identity.
begin;
create table amigo.recovery_credentials (
  tool text not null, poll_id uuid not null, subject text not null,
  code_hash text not null check(code_hash ~ '^[0-9a-f]{64}$'),
  generation uuid not null default gen_random_uuid(),
  primary key(tool,poll_id,subject)
);
create table amigo.recovery_receipts (
  actor uuid not null, operation uuid not null, tool text not null, poll_id uuid not null,
  subject text not null, voter uuid, generation uuid not null, kind text not null, request_hash text not null,
  primary key(actor,operation),
  foreign key(tool,poll_id,subject) references amigo.recovery_credentials on delete cascade
);
revoke all on amigo.recovery_credentials,amigo.recovery_receipts from public,anon,authenticated;

create function public.amigo_recovery_status(p uuid,tool text,operation uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare tables text[]:=amigo.tool_tables(tool); receipt amigo.recovery_receipts; current_generation uuid;
  snapshot jsonb; identity jsonb; person record; allowed boolean; owner boolean;
begin
  if auth.uid() is null then raise exception 'Sessie ontbreekt.'; end if;
  -- Match the lock order of all other content changes.
  execute format('select 1 from amigo.%I where id=$1 for update',tables[1]) using p;
  select * into receipt from amigo.recovery_receipts r where r.actor=auth.uid() and r.operation=amigo_recovery_status.operation and r.poll_id=p and r.tool=amigo_recovery_status.tool;
  if not found then return jsonb_build_object('accepted',false); end if;
  select c.generation into current_generation from amigo.recovery_credentials c where c.tool=receipt.tool and c.poll_id=p and c.subject=receipt.subject;
  execute format('select public.%I($1)',tables[5]||'_read') into snapshot using p;
  owner:=receipt.subject='organizer';
  if receipt.generation is distinct from current_generation then return jsonb_build_object('accepted',true,'poll',snapshot,'expired',true); end if;
  if receipt.kind<>'issue' then
    if owner then
      execute format('select exists(select from amigo.%I where poll_id=$1 and actor=$2 and organizer)',tables[3]) into allowed using p,auth.uid();
      if not allowed then return jsonb_build_object('accepted',true,'poll',snapshot,'expired',true); end if;
    end if;
    execute format('select id,name,verifier from amigo.%I where poll_id=$1 and id=$2',tables[2]) into person using p,receipt.voter;
    if not owner and person.id is null then return jsonb_build_object('accepted',true,'poll',snapshot,'expired',true); end if;
    identity:=amigo.participant_identity(tool,p,jsonb_build_object('voter',person.id,'name',person.name,'proof',person.verifier,'organizer',owner));
  end if;
  return jsonb_build_object('accepted',true,'poll',snapshot,'session',identity);
end $$;

create function public.amigo_recovery(p uuid,tool text,operation uuid,kind text,body jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare tables text[]:=amigo.tool_tables(tool); event_row record; person record; receipt amigo.recovery_receipts;
  owner boolean; allowed boolean; subject_key text; target uuid; generation uuid:=gen_random_uuid();
  code_hash text; request_hash text:=encode(sha256(convert_to(body::text,'UTF8')),'hex');
begin
  if auth.uid() is null then raise exception 'Sessie ontbreekt.'; end if;
  if operation is null or kind not in ('issue','reset','password') then raise exception 'recovery.invalid'; end if;
  perform pg_advisory_xact_lock(hashtextextended('recovery:'||auth.uid()::text||operation::text,0));
  execute format('select organizer_name,verifier,%I as voter from amigo.%I where id=$1 for update',
    case tool when 'planner' then 'organizer_voter_id' else 'organizer_voter' end,tables[1]) into event_row using p;
  if event_row.organizer_name is null then raise exception 'recovery.invalid'; end if;
  select * into receipt from amigo.recovery_receipts r where r.actor=auth.uid() and r.operation=amigo_recovery.operation;
  if found then
    if receipt.poll_id<>p or receipt.tool<>tool or receipt.kind<>kind or receipt.request_hash<>request_hash then raise exception 'recovery.invalid'; end if;
    return public.amigo_recovery_status(p,tool,operation);
  end if;
  if nullif(trim(body->>'name'),'') is null then raise exception 'recovery.invalid'; end if;
  owner:=lower(trim(body->>'name'))=lower(trim(event_row.organizer_name));
  if owner then target:=event_row.voter;
  else
    execute format('select id from amigo.%I where poll_id=$1 and lower(trim(name))=lower(trim($2))',tables[2]) into target using p,body->>'name';
    if target is null then raise exception 'recovery.invalid'; end if;
  end if;
  subject_key:=case when owner then 'organizer' else 'voter:'||target::text end;
  execute format('select id,verifier from amigo.%I where poll_id=$1 and id=$2',tables[2]) into person using p,target;
  if kind='reset' then
    if coalesce(body->>'recoveryProof','') !~ '^[0-9a-f]{64}$' or body->>'recoveryProof'=body->>'nextRecoveryProof' then raise exception 'recovery.invalid'; end if;
    select c.code_hash into code_hash from amigo.recovery_credentials c where c.tool=amigo_recovery.tool and c.poll_id=p and c.subject=subject_key;
    if code_hash is null or body->>'recoveryProof' is null or code_hash<>encode(sha256(convert_to(body->>'recoveryProof','UTF8')),'hex') then raise exception 'recovery.invalid'; end if;
  else
    if owner then
      execute format('select exists(select from amigo.%I where poll_id=$1 and actor=$2 and organizer)',tables[3]) into allowed using p,auth.uid();
    else allowed:=person.id=(body->>'voter')::uuid and person.verifier=body->>'proof'; end if;
    if allowed is distinct from true then raise exception 'recovery.invalid'; end if;
  end if;
  if coalesce(body->>'nextRecoveryProof','') !~ '^[0-9a-f]{64}$' then raise exception 'recovery.invalid'; end if;
  if kind<>'issue' then
    if target is not null and (body->>'voter')::uuid is distinct from target then raise exception 'recovery.invalid'; end if;
    if target is not null and coalesce(body->>'newProof','') !~ '^[0-9a-f]{64}$' then raise exception 'recovery.invalid'; end if;
    if owner and coalesce(body->>'newOrganizerProof','') !~ '^[0-9a-f]{64}$' then raise exception 'recovery.invalid'; end if;
    if (owner and event_row.verifier=body->>'newOrganizerProof') or (target is not null and person.verifier=body->>'newProof') then raise exception 'recovery.differentPassword'; end if;
    if target is not null then execute format('update amigo.%I set verifier=$3 where poll_id=$1 and id=$2',tables[2]) using p,target,body->>'newProof'; end if;
    if owner then
      execute format('update amigo.%I set verifier=$2 where id=$1',tables[1]) using p,body->>'newOrganizerProof';
      execute format('update amigo.%I set organizer=false where poll_id=$1',tables[3]) using p;
    end if;
    if tool='bring' then
      execute 'update amigo.bring_members set voter=null where poll_id=$1 and voter=$2' using p,target;
      insert into amigo.bring_members values(p,auth.uid(),owner,target) on conflict(poll_id,actor) do update set organizer=excluded.organizer,voter=excluded.voter;
    else
      execute format('insert into amigo.%I values($1,$2,$3) on conflict(poll_id,actor) do update set organizer=excluded.organizer',tables[3]) using p,auth.uid(),owner;
    end if;
  end if;
  insert into amigo.recovery_credentials values(tool,p,subject_key,encode(sha256(convert_to(body->>'nextRecoveryProof','UTF8')),'hex'),generation)
    on conflict on constraint recovery_credentials_pkey do update set code_hash=excluded.code_hash,generation=excluded.generation;
  insert into amigo.recovery_receipts values(auth.uid(),operation,tool,p,subject_key,target,generation,kind,request_hash);
  execute format('update amigo.%I set last_activity_at=clock_timestamp() where id=$1',tables[1]) using p;
  perform realtime.send('{}'::jsonb,'changed',case tool when 'planner' then 'amigo:' when 'group-vote' then 'amigo-choice:' else 'amigo-bring:' end||p::text,true);
  return public.amigo_recovery_status(p,tool,operation);
end $$;

create function amigo.clean_recovery() returns trigger language plpgsql set search_path='' as $$
begin
  if tg_argv[1]='event' then delete from amigo.recovery_credentials where tool=tg_argv[0] and poll_id=old.id;
  else delete from amigo.recovery_credentials where tool=tg_argv[0] and poll_id=old.poll_id and subject='voter:'||old.id::text; end if;
  return old;
end $$;
do $$ declare tool text; tables text[]; begin
  foreach tool in array array['planner','group-vote','bring'] loop
    tables:=amigo.tool_tables(tool);
    execute format('create trigger clean_recovery after delete on amigo.%I for each row execute function amigo.clean_recovery(%L,%L)',tables[1],tool,'event');
    execute format('create trigger clean_recovery after delete on amigo.%I for each row execute function amigo.clean_recovery(%L,%L)',tables[2],tool,'person');
  end loop;
end $$;
revoke all on function amigo.clean_recovery() from public,anon,authenticated;
revoke all on function public.amigo_recovery(uuid,text,uuid,text,jsonb),public.amigo_recovery_status(uuid,text,uuid) from public,anon;
grant execute on function public.amigo_recovery(uuid,text,uuid,text,jsonb),public.amigo_recovery_status(uuid,text,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
