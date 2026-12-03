-- Read-only exports of one authenticated participation. This does not link
-- identities across events or introduce a global account/profile.
begin;
create function public.amigo_export_participation(p uuid,tool text,body jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  tables text[]:=amigo.tool_tables(tool); event_row record; person record;
  participant_id uuid:=(body->>'voter')::uuid; owner boolean:=false; allowed boolean;
  display_name text; subject jsonb; context jsonb; configuration jsonb; responses jsonb;
begin
  if auth.uid() is null then raise exception 'dataExport.signInRequired'; end if;
  -- All content mutations take the event row lock too. The snapshot cannot mix
  -- an old answer with a newly edited option or a newly assigned alias.
  execute format('select title,description,organizer_name,anonymous,%s as owner_id,%s as closed,%s as final_id from amigo.%I where id=$1 for share',
    case tool when 'planner' then 'organizer_voter_id' else 'organizer_voter' end,
    case tool when 'planner' then 'final_date is not null' when 'group-vote' then 'final_option is not null' else 'closed' end,
    case tool when 'planner' then 'final_date::text' when 'group-vote' then 'final_option::text' else 'null::text' end,
    tables[1]) into event_row using p;
  if event_row.title is null then raise exception 'dataExport.missing'; end if;
  if participant_id is not null then
    execute format('select id,name from amigo.%I where poll_id=$1 and id=$2 and verifier=$3',tables[2]) into person using p,participant_id,body->>'proof';
    if person.id is null then raise exception 'dataExport.signInRequired'; end if;
    owner:=person.id=event_row.owner_id;
    display_name:=person.name;
    if event_row.anonymous then
      select a.alias into display_name from amigo.participant_aliases a where a.tool=amigo_export_participation.tool and a.poll_id=p and a.voter=person.id;
    end if;
    subject:=jsonb_build_object('participantId',person.id,'signInName',person.name,'displayName',display_name,
      'roles',case when owner then jsonb_build_array('participant','organizer') else jsonb_build_array('participant') end);
  else
    -- An organiser who opted out of participation has no participant proof.
    -- Only the current, server-authorised organiser session can export that profile.
    execute format('select exists(select from amigo.%I where poll_id=$1 and actor=$2 and organizer)',tables[3]) into allowed using p,auth.uid();
    if not allowed then raise exception 'dataExport.signInRequired'; end if;
    owner:=true;
    subject:=jsonb_build_object('participantId',null,'signInName',event_row.organizer_name,'displayName',event_row.organizer_name,'roles',jsonb_build_array('organizer'));
  end if;

  context:=jsonb_build_object('id',p,'tool',tool,'title',event_row.title,'status',case when event_row.closed then 'closed' else 'open' end,
    'anonymous',event_row.anonymous,'finalOptionId',event_row.final_id);
  if tool='planner' then
    select coalesce(jsonb_agg(jsonb_build_object('optionId',d.day,'date',d.day,'time',coalesce(to_char(d.clock,'HH24:MI'),''),'answer',v.value) order by d.day),'[]'::jsonb)
      into responses from amigo.dates d left join amigo.votes v on v.poll_id=d.poll_id and v.day=d.day and v.voter=participant_id where d.poll_id=p;
    if owner then
      select jsonb_build_object('timesEnabled',times_enabled,'defaultTime',coalesce(to_char(default_time,'HH24:MI'),'')) into configuration from amigo.polls where id=p;
    end if;
  elsif tool='group-vote' then
    select coalesce(jsonb_agg(jsonb_build_object('optionId',o.id,'label',o.label,'description',o.description,'answer',v.value) order by o.position,o.id),'[]'::jsonb)
      into responses from amigo.choice_options o left join amigo.choice_votes v on v.poll_id=o.poll_id and v.option_id=o.id and v.voter=participant_id where o.poll_id=p;
    select context||jsonb_build_object('votingMode',voting_mode,'requireAll',require_all) into context from amigo.choice_polls where id=p;
    if owner then select jsonb_build_object('votingMode',voting_mode,'requireAll',require_all) into configuration from amigo.choice_polls where id=p; end if;
  else
    select coalesce(jsonb_agg(jsonb_build_object('optionId',i.id,'label',i.label,'description',i.description,'quantityRequested',i.quantity,'quantityReserved',coalesce(c.quantity,0)) order by i.position,i.id),'[]'::jsonb)
      into responses from amigo.bring_items i left join amigo.bring_claims c on c.poll_id=i.poll_id and c.item=i.id and c.voter=participant_id where i.poll_id=p;
    if owner then configuration:='{}'::jsonb; end if;
  end if;
  if owner then
    context:=context||jsonb_build_object('createdContent',jsonb_build_object('description',event_row.description,'settings',configuration));
  end if;
  -- Explicit field lists: never serialise private table rows, verifiers, actor IDs,
  -- receipts, access tokens, another participant's name, or another person's votes.
  return jsonb_build_object('schemaVersion',1,'snapshotAt',statement_timestamp(),'event',context,'subject',subject,'responses',responses);
end $$;
revoke all on function public.amigo_export_participation(uuid,text,jsonb) from public,anon;
grant execute on function public.amigo_export_participation(uuid,text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
