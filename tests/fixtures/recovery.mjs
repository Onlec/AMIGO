import {createHash,randomUUID} from 'node:crypto';
const hash=text=>createHash('sha256').update(text).digest('hex');
// HTTP/UI contract only. The PostgreSQL suite checks actual permissions/locking.
export function recoveryFixture(state,anonymity,tool){
  const codes=new Map(),receipts=new Map();
  const snapshot=p=>anonymity.snapshot(p,{...structuredClone(state.polls.get(p)),organizer:state.roles.get(p)||false});
  function status(input){
    const receipt=receipts.get(input.p+input.operation);
    if(!receipt)return {accepted:false};
    const expired=codes.get(receipt.key)?.generation!==receipt.generation;
    return {accepted:true,poll:snapshot(input.p),...(expired?{expired:true}:{session:receipt.session&&anonymity.identity(input.p,receipt.session)})};
  }
  return {rpc(path,input){
    if(path.endsWith('/amigo_recovery_status'))return status(input);
    if(!path.endsWith('/amigo_recovery'))return null;
    const {p,operation,kind,body}=input,poll=state.polls.get(p),credentials=state.credentials.get(p);
    state.requests.push({...input,kind:'recovery.'+kind});
    if(receipts.has(p+operation))return status(input);
    const entry=Object.entries(poll.votes).find(([,person])=>person.name.trim().toLowerCase()===body.name.trim().toLowerCase());
    const ownerName=tool==='bring'?poll.organizerName:credentials.organizer;
    const owner=body.name.trim().toLowerCase()===ownerName.toLowerCase();
    const voter=owner?poll.organizerVoter:entry?.[0],key=p+(owner?'organizer':voter);
    if(!owner&&!entry)throw Error('recovery.invalid');
    if(kind==='reset'?codes.get(key)?.proof!==hash(body.recoveryProof||''):owner?!state.roles.get(p):credentials.voters[voter]!==body.proof)throw Error('recovery.invalid');
    let session=null;
    if(kind!=='issue'){
      if(owner?(tool==='bring'?credentials.organizer:credentials.proof)===body.newOrganizerProof:credentials.voters[voter]===body.newProof)throw Error('recovery.differentPassword');
      if(voter)credentials.voters[voter]=body.newProof;
      if(owner){if(tool==='bring')credentials.organizer=body.newOrganizerProof;else credentials.proof=body.newOrganizerProof;}
      state.roles.set(p,owner);
      session={name:owner?ownerName:entry[1].name,voter:voter||null,proof:voter?body.newProof:null,organizer:owner};
    }
    const generation=randomUUID();codes.set(key,{proof:hash(body.nextRecoveryProof),generation});
    receipts.set(p+operation,{key,generation,session});return status(input);
  }};
}
