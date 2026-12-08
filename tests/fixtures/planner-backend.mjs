// HTTP contract fixture. Real permissions/transactions are checked in PostgreSQL tests.
import {personalDataRecord} from './personal-data.mjs';
import {recoveryFixture} from './recovery.mjs';
import {anonymityFixture} from './anonymity.mjs';
import { createServer } from 'node:http';
export async function createPlannerBackend(tool='planner') {
  const choice=tool==='group-vote';
  const user='aaaaaaaa-1111-4111-8111-111111111111';
  const state={polls:new Map(),receipts:new Map(),requests:[],votes:[],holdKind:null,releases:[],loseOnce:null,roles:new Map(),credentials:new Map()};
  state.exports=[];state.exportReleases=[];state.holdExport=false;
  const anonymity=anonymityFixture(state);
  const recovery=recoveryFixture(state,anonymity,tool);
  const server=createServer(async(req,res)=>{
    res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Headers','*');res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');res.setHeader('Content-Type','application/json');
    if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
    const path=new URL(req.url,'http://localhost').pathname.replace('/amigo_choice_','/amigo_');
    const send=value=>res.end(JSON.stringify(value));
    const fail=(message,http=400)=>{res.writeHead(http);send({code:http===400?'P0001':'NETWORK',message});};
    if(path==='/auth/v1/signup'){
      const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');const exp=Math.floor(Date.now()/1000)+3600;
      send({access_token:encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:user,exp,role:'authenticated'})+'.fixture',refresh_token:'fixture',token_type:'bearer',expires_in:3600,expires_at:exp,user:{id:user,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}}});return;
    }
    let raw='';for await(const chunk of req)raw+=chunk;const input=raw?JSON.parse(raw):{};
    const {p,operation,kind,body={}}=input;
    try{
      const recovered=recovery.rpc(path,input);
      if(recovered){
        if(state.loseOnce==='recovery.'+kind){state.loseOnce=null;state.recoveryLost=operation;}
        if(kind&&state.recoveryLost===operation)req.socket.destroy();else send(recovered);return;
      }
    }catch(error){state.recoveryError=error.stack;fail(error.message);return;}
    if(path.endsWith('/amigo_export_participation')){
      state.exports.push(input);
      if(state.holdExport)await new Promise(resolve=>state.exportReleases.push(resolve));
      try{send(personalDataRecord(state,input,anonymity.identity));}catch(error){fail(error.message);}return;
    }
    try{const generic=anonymity.rpc(path,input);if(generic){send(generic.data);return;}}catch(error){fail(error.message);return;}
    const snapshot=()=>{const poll=state.polls.get(p);return anonymity.snapshot(p,poll?{...structuredClone(poll),organizer:state.roles.get(p)||false}:null);};
    if(path.endsWith('/amigo_read')){send(snapshot());return;}
    if(path.endsWith('/amigo_lock_organizer')){state.roles.set(p,false);send(null);return;}
    if(path.endsWith('/amigo_action_status')){
      const receipt=state.receipts.get(p+operation);send(receipt?{accepted:true,poll:snapshot(),session:anonymity.identity(p,receipt.session)}: {accepted:false});return;
    }
    if(path.endsWith('/amigo_action')){
      const receipt=state.receipts.get(p+operation);
      if(receipt){send({accepted:true,poll:snapshot(),session:anonymity.identity(p,receipt.session)});return;}
      try{anonymity.before(input);}catch(error){fail(error.message);return;}
      state.requests.push(input);
      if(state.holdKind===kind)await new Promise(resolve=>state.releases.push(resolve));
      const existingPoll=state.polls.get(p);
      if(kind==='edit'&&('votingMode'in body||'requireAll'in body)){
        if((body.expectedVotingRevision||0)!==(existingPoll.votingRevision||0)){fail('group.modeChanged');return;}
        if((body.votingMode!==(existingPoll.votingMode||'standard')||Boolean(body.requireAll)!==Boolean(existingPoll.requireAll))&&!body.confirmVotingReset){fail('group.modeConfirmRequired');return;}
      }
      let identity=null;
      const poll=state.polls.get(p);
      if(kind==='createPoll'){
        const votes={};if(body.voter)votes[body.voter]={name:body.organizerName,votesJson:'{}'};
        state.polls.set(p,{title:body.title,description:body.description,status:'open',finalDateId:null,organizerVoter:body.voter||null,votes,
          votingMode:body.votingMode||'standard',requireAll:Boolean(body.requireAll),votingRevision:0,timesEnabled:body.timesEnabled,defaultTime:body.defaultTime||'',dates:structuredClone(body.dates)});
        if(choice)Object.assign(state.polls.get(p),{finalOptionId:null,votingMode:body.votingMode||'standard',votingRevision:0,requireAll:Boolean(body.requireAll),options:Object.fromEntries(body.options.map((option,position)=>[option.id,{...option,position,revision:1}]))});
        state.credentials.set(p,{organizer:body.organizerName,proof:body.proof,voters:{...(body.voter&&{[body.voter]:body.voterProof})}});state.roles.set(p,true);
        identity={name:body.organizerName,organizer:true,voter:body.voter||null,...(body.voter&&{proof:body.voterProof})};
      }else if(!poll){fail('Prikker niet gevonden.');return;
      }else if(kind==='signIn'){
        const credentials=state.credentials.get(p);
        if(body.name.toLowerCase()===credentials.organizer.toLowerCase()){
          if(body.organizerProof!==credentials.proof){fail('Wachtwoord klopt niet.');return;}
          identity={name:credentials.organizer,organizer:true,voter:poll.organizerVoter,...(poll.organizerVoter&&{proof:credentials.voters[poll.organizerVoter]})};
          state.roles.set(p,true);
        }else{
          const existing=Object.entries(poll.votes).find(([,voter])=>voter.name.toLowerCase()===body.name.toLowerCase());
          if(existing && credentials.voters[existing[0]]!==body.proof){fail('Wachtwoord klopt niet.');return;}
          if(!existing){poll.votes[body.voter]={name:body.name,votesJson:'{}'};credentials.voters[body.voter]=body.proof;}
          identity={name:body.name,organizer:false,voter:existing?.[0]||body.voter,proof:body.proof};state.roles.set(p,false);
        }
      }else if(!state.roles.get(p)){fail('Ontgrendel eerst de bewerkmodus.');return;
      }else if(kind==='edit'){
        if(body.title!==undefined)poll.title=body.title;if(body.description!==undefined)poll.description=body.description;
        const wipe=day=>{for(const person of Object.values(poll.votes)){const answers=JSON.parse(person.votesJson);delete answers[day];person.votesJson=JSON.stringify(answers);}};
        for(const day of body.removed||[]){delete poll.dates[day];wipe(day);}
        for(const day of body.added||[])poll.dates[day]={date:day,time:''};
        if('timesEnabled'in body)poll.timesEnabled=body.timesEnabled;
        if('defaultTime'in body)poll.defaultTime=body.defaultTime;
        for(const [day,info]of Object.entries(poll.dates||{})){
          const time=poll.timesEnabled?(body.times?.[day]??info.time):'';
          if(time!==info.time)wipe(day);info.time=time;
        }
        if(choice&&body.options){
          const next=Object.fromEntries(body.options.map((option,position)=>[option.id,{...option,position,revision:poll.options[option.id]?.revision||1}]));
          for(const [id,option] of Object.entries(poll.options)){
            if(!next[id]||option.label!==next[id].label||option.description!==next[id].description){wipe(id);if(next[id])next[id].revision++;}
          }
          poll.options=next;
        }
        if(body.votingMode&&(body.votingMode!==(poll.votingMode||'standard')||Boolean(body.requireAll)!==Boolean(poll.requireAll))){
          poll.votingMode=body.votingMode;poll.requireAll=Boolean(body.requireAll);poll.votingRevision=(poll.votingRevision||0)+1;poll.status='open';poll.finalDateId=null;if(choice)poll.finalOptionId=null;
          for(const person of Object.values(poll.votes))person.votesJson='{}';
        }
        if(body.organizerParticipation){const own=body.organizerParticipation;
          if(!own.enabled){delete poll.votes[poll.organizerVoter];poll.organizerVoter=null;}
          else if(!poll.organizerVoter){poll.organizerVoter=own.voter;poll.votes[own.voter]={name:state.credentials.get(p).organizer,votesJson:'{}'};state.credentials.get(p).voters[own.voter]=own.proof;}
        }
      }else if(kind==='close'){poll.status='closed';poll.finalDateId=body.day;if(choice)poll.finalOptionId=body.option;
      }else if(kind==='reopen'){poll.status='open';poll.finalDateId=null;if(choice)poll.finalOptionId=null;
      }else if(kind==='removeVoter'){delete poll.votes[body.voter];}
      if(kind==='edit'&&poll.requireAll){
        for(const person of Object.values(poll.votes)){const answers=JSON.parse(person.votesJson);if(Object.keys(choice?poll.options:poll.dates).some(id=>!['yes','maybe','no'].includes(answers[id])))person.votesJson='{}';}
      }
      anonymity.after(input);
      state.receipts.set(p+operation,{session:identity});
      if(state.loseOnce===kind){state.loseOnce=null;fail('Accepted but response lost',503);return;}
      send({accepted:true,poll:snapshot(),session:anonymity.identity(p,identity)});return;
    }
    if(path.endsWith('/amigo_submit_ballot')){
      if(state.holdKind==='ballot')await new Promise(resolve=>state.releases.push(resolve));
      try{anonymity.before({...input,kind:'ballot'});}catch(error){fail(error.message);return;}
      const poll=state.polls.get(p);
      if(!poll||poll.status!=='open'){fail('De prikker is gesloten of verwijderd.');return;}
      if((body.expectedVotingRevision||0)!==(poll.votingRevision||0)){fail('group.modeChanged');return;}
      if(poll.requireAll&&Object.keys(choice?poll.options:poll.dates).some(id=>!['yes','maybe','no'].includes(body.changes[id]))){fail(choice?'group.allRequired':'planner.allRequired');return;}
      if(poll.votingMode==='yes-no'&&Object.values(body.changes).some(value=>!['yes','no','none'].includes(value))){fail('group.modeInvalid');return;}
      if(state.rejectBallotOnce){state.rejectBallotOnce=false;fail('group.modeChanged');return;}
      state.votes.push(input);const person=poll.votes[body.voter];
      if(!person){fail('Deze deelnemer is verwijderd.');return;}
      const answers=JSON.parse(person.votesJson);
      if(choice&&poll.votingMode==='single'&&Object.values(body.changes).includes('yes'))for(const id of Object.keys(answers))delete answers[id];
      for(const [day,value]of Object.entries(body.changes)){
        if(choice?body.expectedRevisions?.[day]!==poll.options[day]?.revision:body.expectedTimes?.[day]!==poll.dates[day].time){fail(choice?'group.optionChanged':'Het tijdstip is gewijzigd. Controleer de datum opnieuw.');return;}
        if(value==='none')delete answers[day];else answers[day]=value;
      }
      person.votesJson=JSON.stringify(answers);
      if(state.loseOnce==='ballot'){state.loseOnce=null;fail('Accepted but response lost',503);return;}
      send(null);return;
    }
    fail('Unknown fixture endpoint',404);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return {state,url:'http://127.0.0.1:'+server.address().port,release(){state.holdKind=null;state.releases.splice(0).forEach(resolve=>resolve());},
    async close(){state.exportReleases.splice(0).forEach(resolve=>resolve());state.releases.splice(0).forEach(resolve=>resolve());server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}};
}
