begin;
-- Read-only preflight: distinguish new temporary access only after checking
-- existing credentials. This also works when public names are anonymous.
create function public.amigo_access_preview(p uuid,tool text,body jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare tables text[]:=amigo.tool_tables(tool);event record;person record;label text:=trim(body->>'name');final_name text;
begin
 if auth.uid() is null then raise exception 'Sessie ontbreekt.';end if;
 if nullif(label,'') is null then raise exception 'Vul je naam in.';end if;
 execute format('select organizer_name,verifier,%I as voter from amigo.%I where id=$1',case tool when 'planner' then 'organizer_voter_id' else 'organizer_voter' end,tables[1]) into event using p;
 if event.organizer_name is null then raise exception 'Prikker niet gevonden.';end if;
 if tool='draw' then
  select d.id,d.name,d.verifier into person from amigo.draw_people d where d.poll_id=p and lower(label) in(lower(trim(d.name)),lower(trim(d.display_name)));
 else execute format('select id,name,verifier from amigo.%I where poll_id=$1 and lower(trim(name))=lower($2)',tables[2]) into person using p,label;end if;
 if lower(label)=lower(trim(event.organizer_name)) or person.id=event.voter then
  if event.verifier is distinct from body->>'organizerProof' then raise exception 'Wachtwoord klopt niet.';end if;
  return jsonb_build_object('newAccess',false,'name',event.organizer_name);
 end if;
 if person.verifier is not null then
  if person.id is distinct from (body->>'voter')::uuid or person.verifier is distinct from body->>'proof' then raise exception 'Wachtwoord klopt niet.';end if;
  return jsonb_build_object('newAccess',false,'name',person.name);
 end if;
 final_name:=case when tool='draw' and person.id is not null then trim(coalesce(body->>'newName',person.name)) else label end;
 if nullif(final_name,'') is null or length(final_name)>60 then raise exception 'limits.name';end if;
 if tool='draw' and person.id is not null and (lower(final_name)=lower(trim(event.organizer_name)) or exists(select from amigo.draw_people d where d.poll_id=p and d.id<>person.id and lower(final_name) in(lower(trim(d.name)),lower(trim(d.display_name))))) then raise exception 'draw.nameTaken';end if;
 return jsonb_build_object('newAccess',true,'name',final_name);
end $$;
revoke all on function public.amigo_access_preview(uuid,text,jsonb) from public,anon;
grant execute on function public.amigo_access_preview(uuid,text,jsonb) to authenticated;

-- A reserved name may be corrected only while it is first claimed. Both the
-- login and public name change together; the salted identity and pairs stay put.
do $$
declare definition text:=pg_get_functiondef('public.amigo_draw_action(uuid,uuid,text,jsonb)'::regprocedure);
begin
 definition:=replace(definition,
  'update amigo.draw_people set verifier=body->>''proof'' where poll_id=p and id=person.id returning * into person;',
  $claim$label:=trim(coalesce(body->>'newName',person.name));
      if nullif(label,'') is null or length(label)>60 then raise exception 'limits.name';end if;
      if lower(label)=lower(trim(event.organizer_name)) or exists(select from amigo.draw_people d where d.poll_id=p and d.id<>person.id and lower(label) in(lower(trim(d.name)),lower(trim(d.display_name)))) then raise exception 'draw.nameTaken';end if;
      update amigo.draw_people set name=label,display_name=label,verifier=body->>'proof' where poll_id=p and id=person.id returning * into person;$claim$);
 definition:=replace(definition,
  'if label<>person.display_name and event.phase<>''open'' and event.mode<>''roster'' then raise exception ''draw.namesLocked'';end if;',
  'if label<>person.display_name then raise exception ''draw.namesLocked'';end if;');
 execute definition;
end $$;
notify pgrst,'reload schema';
commit;
