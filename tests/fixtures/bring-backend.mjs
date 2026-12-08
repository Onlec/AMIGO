// HTTP contract fixture; PostgreSQL tests enforce the actual transaction/permission rules.
import {personalDataRecord} from './personal-data.mjs';
import {recoveryFixture} from './recovery.mjs';
import {anonymityFixture} from './anonymity.mjs';
import {createServer} from 'node:http';
export async function createBringBackend(){
  const user='aaaaaaaa-1111-4111-8111-111111111111';
  const state={polls:new Map(),credentials:new Map(),roles:new Map(),receipts:new Map(),requests:[],loseOnce:null,holdKind:null,releases:[]};
  state.exports=[];state.exportReleases=[];state.holdExport=false;
  const anonymity=anonymityFixture(state);
  const recovery=recoveryFixture(state,anonymity,'bring');
  const server=createServer(async(req,res)=>{
    res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Headers','*');res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');res.setHeader('Content-Type','application/json');
    if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
    const path=new URL(req.url,'http://localhost').pathname;
    const send=value=>res.end(JSON.stringify(value));
    const fail=(message,code=400)=>{res.writeHead(code);send({code:code===400?'P0001':'NETWORK',message});};
    if(path==='/auth/v1/signup'){
      const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url'),exp=Math.floor(Date.now()/1000)+3600;
      send({access_token:encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:user,exp,role:'authenticated'})+'.fixture',refresh_token:'fixture',token_type:'bearer',expires_in:3600,expires_at:exp,user:{id:user,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}}});return;
    }
    let raw='';for await(const chunk of req)raw+=chunk;
    const input=raw?JSON.parse(raw):{}, {p,operation,kind,body={}}=input;
    try{
      const recovered=recovery.rpc(path,input);
      if(recovered){
        if(state.loseOnce==='recovery.'+kind){state.loseOnce=null;state.recoveryLost=operation;}
        if(kind&&state.recoveryLost===operation)req.socket.destroy();else send(recovered);return;
      }
    }catch(error){fail(error.message);return;}
    if(path.endsWith('/amigo_export_participation')){
      state.exports.push(input);
      if(state.holdExport)await new Promise(resolve=>state.exportReleases.push(resolve));
      try{send(personalDataRecord(state,input,anonymity.identity));}catch(error){fail(error.message);}return;
    }
    try{const generic=anonymity.rpc(path,input);if(generic){send(generic.data);return;}}catch(error){fail(error.message);return;}
    const snapshot=()=>{const poll=state.polls.get(p);return anonymity.snapshot(p,poll?{...structuredClone(poll),organizer:state.roles.get(p)||false}:null);};
    const receipt=()=>{const found=state.receipts.get(p+operation);return found?{accepted:true,poll:snapshot(),session:anonymity.identity(p,found.session?{...found.session,organizer:state.roles.get(p)||false}:null)}:{accepted:false};};
    if(path.endsWith('/amigo_bring_read')){send(snapshot());return;}
    if(path.endsWith('/amigo_bring_lock_organizer')){state.roles.set(p,false);send(null);return;}
    if(path.endsWith('/amigo_bring_action_status')){send(receipt());return;}
    if(!path.endsWith('/amigo_bring_action')){fail('Unknown fixture endpoint',404);return;}
    if(state.receipts.has(p+operation)){send(receipt());return;}
    try{anonymity.before(input);}catch(error){fail(error.message);return;}
      state.requests.push(input);
    if(state.holdKind===kind)await new Promise(resolve=>state.releases.push(resolve));
    let identity=null;
    const poll=state.polls.get(p),credentials=state.credentials.get(p);
    if(kind==='createPoll'){
      state.polls.set(p,{title:body.title,description:body.description,organizerName:body.organizerName,organizerVoter:body.voter,status:'open',revision:1,
        items:Object.fromEntries(body.items.map((item,position)=>[item.id,{...item,position,revision:1}])),votes:{[body.voter]:{name:body.organizerName,votesJson:'{}'}},claims:{}});
      state.credentials.set(p,{organizer:body.proof,voters:{[body.voter]:body.voterProof}});state.roles.set(p,true);
      identity={name:body.organizerName,organizer:true,voter:body.voter,proof:body.voterProof};
    }else if(!poll){fail('bring.closed');return;}
    else if(kind==='signIn'){
      const entry=Object.entries(poll.votes).find(([,v])=>v.name.trim().toLowerCase()===body.name.trim().toLowerCase());
      const owner=poll.organizerName.toLowerCase()===body.name.trim().toLowerCase();
      if(owner?body.organizerProof!==credentials.organizer:entry&&body.proof!==credentials.voters[entry[0]]){fail('Wachtwoord klopt niet.');return;}
      if(!owner&&!entry&&poll.status!=='open'){fail('bring.closed');return;}
      const voter=owner?poll.organizerVoter:entry?.[0]||body.voter;
      if(!poll.votes[voter]){poll.votes[voter]={name:body.name,votesJson:'{}'};credentials.voters[voter]=body.proof;}
      state.roles.set(p,owner);identity={name:poll.votes[voter].name,voter,proof:credentials.voters[voter],organizer:owner};
    }else if(kind==='claim'){
      if(state.rejectClaimOnce){state.rejectClaimOnce=false;fail('bring.changed');return;}
      if(poll.status!=='open'){fail('bring.closed');return;}
      if(!poll.votes[body.voter]||credentials.voters[body.voter]!==body.proof){fail('Deze aanmelding is niet geldig. Probeer opnieuw.');return;}
      if(poll.items[body.item]?.revision!==body.expectedRevision||(poll.claims[body.voter]?.[body.item]||0)!==body.expectedAmount){fail('bring.changed');return;}
      const used=Object.entries(poll.claims).reduce((sum,[voter,items])=>sum+(voter===body.voter?0:items[body.item]||0),0);
      if(used+body.quantity>poll.items[body.item].quantity){fail('bring.capacity');return;}
      poll.claims[body.voter]??={};if(body.quantity)poll.claims[body.voter][body.item]=body.quantity;else delete poll.claims[body.voter][body.item];
    }else{
      if(!state.roles.get(p)){fail('Ontgrendel eerst de bewerkmodus.');return;}
      if(kind==='edit'){
        if(body.expectedRevision!==poll.revision){fail('bring.changed');return;}
        const next=Object.fromEntries(body.items.map((item,position)=>[item.id,{...item,position,revision:(poll.items[item.id]?.revision||0)+1}]));
        for(const claims of Object.values(poll.claims))for(const item of Object.keys(claims))if(!next[item]||next[item].label!==poll.items[item].label||next[item].description!==poll.items[item].description)delete claims[item];
        poll.items=next;poll.title=body.title;poll.description=body.description;poll.revision++;
      }else if(kind==='close'||kind==='reopen'){poll.status=kind==='close'?'closed':'open';poll.revision++;}
      else if(kind==='removeVoter'){delete poll.votes[body.voter];delete poll.claims[body.voter];}
      else {fail('Onbekende wijziging.');return;}
    }
    anonymity.after(input);
      state.receipts.set(p+operation,{session:identity});
    if(state.loseOnce===kind){state.loseOnce=null;fail('Accepted but response lost',503);return;}
    send(receipt());
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return {state,url:'http://127.0.0.1:'+server.address().port,release(){state.holdKind=null;state.releases.splice(0).forEach(resolve=>resolve());},async close(){state.releases.splice(0).forEach(resolve=>resolve());state.exportReleases.splice(0).forEach(resolve=>resolve());server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}};
}
