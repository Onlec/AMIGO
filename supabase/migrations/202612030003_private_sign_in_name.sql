-- Only verified identity responses and actor-bound receipts carry the login
-- name. Anonymous shared snapshots and result/share rows remain unchanged.
begin;
create or replace function amigo.participant_identity(tool text,p uuid,identity jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare tables text[]:=amigo.tool_tables(tool); enabled boolean; revision integer; owner_name text; person record; masked record;
begin
  if identity is null then return null; end if;
  execute format('select anonymous,anonymity_revision,organizer_name from amigo.%I where id=$1',tables[1]) into enabled,revision,owner_name using p;
  execute format('select id,name from amigo.%I where poll_id=$1 and id=$2',tables[2]) into person using p,(identity->>'voter')::uuid;
  if person.id is not null then
    select a.public_id,a.alias into masked from amigo.participant_aliases a
      where a.tool=participant_identity.tool and a.poll_id=p and a.voter=person.id;
    return identity||jsonb_build_object('name',case when enabled then masked.alias else person.name end,
      'signInName',person.name,'publicVoter',case when enabled then masked.public_id else person.id end,'anonymityRevision',revision);
  end if;
  return identity||jsonb_build_object('voter',null,'publicVoter',null,'proof',null,'anonymityRevision',revision,
    'signInName',case when coalesce((identity->>'organizer')::boolean,false) then owner_name end);
end $$;
revoke all on function amigo.participant_identity(text,uuid,jsonb) from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
