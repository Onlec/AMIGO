// Real PostgreSQL behind a local Supabase-shaped HTTP boundary. Never contacts a
// project database; only the pinned PGlite package is downloaded from npm.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,readdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
export async function createDrawBackend(){
 const temporary=await mkdtemp(join(tmpdir(),'amigo-draw-'));
 let database,server;
 try{
  const manifest=await(await fetch('https://registry.npmjs.org/@electric-sql/pglite/0.6.0')).json();
  const archive=Buffer.from(await(await fetch(manifest.dist.tarball)).arrayBuffer());assert.equal('sha512-'+createHash('sha512').update(archive).digest('base64'),manifest.dist.integrity);
  await writeFile(join(temporary,'package.tgz'),archive);execFileSync('tar',['-xzf',join(temporary,'package.tgz'),'-C',temporary]);
  const {PGlite}=await import(pathToFileURL(join(temporary,'package/dist/index.js')));database=await PGlite.create();
  await database.exec(`create role anon;create role authenticated;create schema auth;create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;$$;
   create schema realtime;create table realtime.messages(extension text);create function realtime.topic() returns text language sql as $$select '';$$;create function realtime.send(jsonb,text,text,boolean) returns void language plpgsql as $$begin return;end$$;
   create schema cron;create table cron.job(jobid bigint generated always as identity,jobname text unique,schedule text,command text,active boolean default true);create function cron.schedule(text,text,text) returns bigint language sql as $$insert into cron.job(jobname,schedule,command) values($1,$2,$3) on conflict(jobname) do update set schedule=excluded.schedule,command=excluded.command returning jobid;$$;`);
  for(const name of (await readdir('supabase/migrations')).filter(name=>name.endsWith('.sql')).sort()){
   try{await database.exec((await readFile('supabase/migrations/'+name,'utf8')).replace('create extension if not exists pg_cron with schema pg_catalog;',''));}
   catch(error){throw Error(name+': '+error.message+' '+(error.where||''));}
  }
  const user='aaaaaaaa-1111-4111-8111-111111111111';await database.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
  const state={polls:new Map(),requests:[],loseOnce:null,lost:new Set(),holdKind:null,releases:[],lastError:null,rejectOnce:null};
  const functions={amigo_access_preview:['p','tool','body'],amigo_draw_read:['p'],amigo_draw_action:['p','operation','kind','body'],amigo_draw_action_status:['p','operation'],amigo_draw_personal:['p','voter','proof'],amigo_draw_lock_organizer:['p','operation'],amigo_participant_salt:['p','tool','name'],amigo_participant_identity:['p','tool','voter','proof'],amigo_export_participation:['p','tool','body'],amigo_recovery:['p','tool','operation','kind','body'],amigo_recovery_status:['p','tool','operation']};
  server=createServer(async(req,res)=>{
   res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Headers','*');res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');res.setHeader('Content-Type','application/json');
   if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
   const send=value=>res.end(JSON.stringify(value));
   if(req.url.startsWith('/auth/')){const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url'),exp=Math.floor(Date.now()/1000)+3600;send({access_token:encode({alg:'HS256'})+'.'+encode({sub:user,exp,role:'authenticated'})+'.fixture',refresh_token:'fixture',token_type:'bearer',expires_in:3600,expires_at:exp,user:{id:user,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}}});return;}
   const name=new URL(req.url,'http://localhost').pathname.split('/').pop(),keys=functions[name];if(!keys){res.writeHead(404);send({message:'Not found'});return;}
   let raw='';for await(const chunk of req)raw+=chunk;const input=JSON.parse(raw||'{}');
   try{
    if(input.kind){state.requests.push({...input,kind:name==='amigo_recovery'?'recovery.'+input.kind:input.kind});if(state.holdKind===input.kind)await new Promise(resolve=>state.releases.push(resolve));}
    if(state.rejectOnce&&state.rejectOnce.kind===input.kind){const rejection=state.rejectOnce;state.rejectOnce=null;res.writeHead(400);send({code:rejection.code,message:rejection.message});return;}
    const result=(await database.query('select public.'+name+'('+keys.map((key,index)=>key+'=> $'+(index+1)).join(',')+') as data',keys.map(key=>typeof input[key]==='object'&&input[key]!==null?JSON.stringify(input[key]):input[key]??null))).rows[0].data;
    if(input.p){const snapshot=(await database.query('select public.amigo_draw_read($1) as data',[input.p])).rows[0].data;if(snapshot){snapshot.hasWishes=Number((await database.query('select count(*) as count from amigo.draw_wishes where poll_id=$1',[input.p])).rows[0].count);if(state.polls.has(input.p))Object.assign(state.polls.get(input.p),snapshot);else state.polls.set(input.p,snapshot);}}
    if(input.kind&&(state.loseOnce===input.kind||state.loseOnce==='recovery.'+input.kind)){state.loseOnce=null;state.lost.add(input.operation);}
    if(input.kind&&state.lost.has(input.operation)){req.socket.destroy();return;}send(result);
   }catch(error){state.lastError=error.message+' '+(error.where||'');res.writeHead(400);send({code:error.code||'P0001',message:error.message});}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return {state,database,url:'http://127.0.0.1:'+server.address().port,release(){state.holdKind=null;state.releases.splice(0).forEach(resolve=>resolve());},async close(){state.releases.splice(0).forEach(resolve=>resolve());server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await database.close();await rm(temporary,{recursive:true,force:true,maxRetries:5,retryDelay:200});}};
 }catch(error){if(database)await database.close();await rm(temporary,{recursive:true,force:true,maxRetries:5,retryDelay:200});throw error;}
}
