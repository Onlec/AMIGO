begin;
-- Supabase's safeupdate extension rejects even singleton-counter updates without
-- a WHERE clause. Patch already-deployed functions without changing any records,
-- permissions, receipts, or pairings. Fresh installations already have the fix.
do $$
declare definition text:=pg_get_functiondef('public.amigo_draw_action(uuid,uuid,text,jsonb)'::regprocedure);
begin
 definition:=replace(definition,
  'update amigo.draw_totals set created=created+1;',
  'update amigo.draw_totals set created=created+1 where singleton;');
 definition:=replace(definition,
  'update amigo.draw_totals set completed=completed+1,paired=paired+(select count(*) from jsonb_each(matching));',
  'update amigo.draw_totals set completed=completed+1,paired=paired+(select count(*) from jsonb_each(matching)) where singleton;');
 definition:=replace(definition,
  'update amigo.draw_totals set resets=resets+1;',
  'update amigo.draw_totals set resets=resets+1 where singleton;');
 execute definition;
end $$;
notify pgrst,'reload schema';
commit;
