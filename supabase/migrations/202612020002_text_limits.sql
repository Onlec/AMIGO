-- Validate future writes without rewriting or rejecting unchanged existing text.
begin;
create function amigo.text_units(value text) returns integer
language sql immutable strict set search_path='' as $$
  select coalesce(sum(case when ascii(character)>65535 then 2 else 1 end),0)::integer
  from regexp_split_to_table(value,'') parts(character) where character<>'';
$$;
create function amigo.enforce_text_limits() returns trigger
language plpgsql set search_path='' as $$
declare previous jsonb; proposed jsonb; offset_index integer; field_index integer;
  next_value text; old_value text; maximum integer; next_size integer; old_size integer;
begin
  if TG_OP='UPDATE' then previous:=to_jsonb(OLD);else previous:='{}'::jsonb;end if;
  proposed:=to_jsonb(NEW);
  -- Item RPCs use INSERT ... ON CONFLICT UPDATE. Its INSERT trigger runs
  -- before PostgreSQL resolves the conflict, so read the existing item first.
  if TG_OP='INSERT' and TG_TABLE_NAME in ('choice_options','bring_items') then
    execute format('select to_jsonb(stored) from %I.%I stored where poll_id=$1 and id=$2 for update',TG_TABLE_SCHEMA,TG_TABLE_NAME)
      into previous using (proposed->>'poll_id')::uuid,(proposed->>'id')::uuid;
    previous:=coalesce(previous,'{}'::jsonb);
  end if;
  for field_index in 0..(TG_NARGS/3-1) loop
    offset_index:=field_index*3;
    next_value:=coalesce(proposed->>TG_ARGV[offset_index],'');
    old_value:=coalesce(previous->>TG_ARGV[offset_index],'');
    maximum:=TG_ARGV[offset_index+1]::integer;
    -- Votes and reservations update activity timestamps, not these texts.
    -- UTF-8 byte length is also a cheap sufficient bound for ordinary input.
    if next_value is not distinct from old_value or octet_length(next_value)<=maximum then continue;end if;
    next_size:=amigo.text_units(next_value);
    if next_size<=maximum then continue;end if;
    old_size:=amigo.text_units(old_value);
    if next_size>=old_size then
      raise exception using message=TG_ARGV[offset_index+2];
    end if;
  end loop;
  return NEW;
end $$;

create trigger poll_text_limits before insert or update on amigo.polls for each row execute function amigo.enforce_text_limits(
  'title','120','limits.title','description','1000','limits.description','organizer_name','60','limits.name');
create trigger choice_poll_text_limits before insert or update on amigo.choice_polls for each row execute function amigo.enforce_text_limits(
  'title','120','limits.title','description','1000','limits.description','organizer_name','60','limits.name');
create trigger bring_list_text_limits before insert or update on amigo.bring_lists for each row execute function amigo.enforce_text_limits(
  'title','120','limits.title','description','1000','limits.description','organizer_name','60','limits.name');
create trigger voter_text_limits before insert or update on amigo.voters for each row execute function amigo.enforce_text_limits('name','60','limits.name');
create trigger choice_voter_text_limits before insert or update on amigo.choice_voters for each row execute function amigo.enforce_text_limits('name','60','limits.name');
create trigger bring_person_text_limits before insert or update on amigo.bring_people for each row execute function amigo.enforce_text_limits('name','60','limits.name');
create trigger choice_option_text_limits before insert or update on amigo.choice_options for each row execute function amigo.enforce_text_limits(
  'label','120','limits.item','description','500','limits.note');
create trigger bring_item_text_limits before insert or update on amigo.bring_items for each row execute function amigo.enforce_text_limits(
  'label','120','limits.item','description','500','limits.note');
revoke all on function amigo.text_units(text),amigo.enforce_text_limits() from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
