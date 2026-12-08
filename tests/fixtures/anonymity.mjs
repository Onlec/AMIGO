import {randomUUID} from 'node:crypto';

// Browser contract only; real privacy and transaction rules are tested in SQL.
export function anonymityFixture(state){
  const aliases=new Map();
  const mapping=p=>{
    let rows=aliases.get(p);if(!rows){rows=new Map();aliases.set(p,rows);}
    for(const id of Object.keys(state.polls.get(p)?.votes||{}))if(!rows.has(id))rows.set(id,{publicVoter:randomUUID(),name:['Blue Orange','Red Apple','Green Kiwi','Purple Pear'][rows.size%4]+' '+(1+rows.size)});
    return rows;
  };
  function identity(p,session){
    if(!session)return null;
    const poll=state.polls.get(p),person=poll?.votes[session.voter];
    if(!person)return {...session,voter:null,publicVoter:null,proof:null,signInName:session.organizer?(state.credentials.get(p)?.organizer||poll?.organizerName):null,anonymityRevision:poll?.anonymityRevision||0};
    return {...session,...(poll.anonymous?mapping(p).get(session.voter):{name:person.name,publicVoter:session.voter}),signInName:person.name,anonymityRevision:poll.anonymityRevision||0};
  }
  return {
    identity,
    snapshot(p,poll){
      if(!poll)return poll;
      poll.anonymityRevision??=0;poll.anonymous??=false;
      if(!poll.anonymous)return poll;
      const rows=mapping(p);
      poll.votes=Object.fromEntries(Object.entries(poll.votes).map(([id,value])=>[rows.get(id).publicVoter,{...value,name:rows.get(id).name}]));
      poll.organizerName='';poll.organizerVoter=poll.organizer?rows.get(poll.organizerVoter)?.publicVoter||null:null;
      if(poll.claims)poll.claims=Object.fromEntries(Object.entries(poll.claims).map(([id,claims])=>[rows.get(id).publicVoter,claims]));
      return poll;
    },
    rpc(path,{p,tool,name,voter,proof,body}){
      if(path.endsWith('/amigo_access_preview')){
        const poll=state.polls.get(p),credentials=state.credentials.get(p),normalize=value=>value?.trim().toLowerCase();
        const organizer=tool==='bring'?poll?.organizerName:credentials?.organizer;
        const person=Object.entries(poll?.votes||{}).find(([,row])=>normalize(row.name)===normalize(body.name));
        if(normalize(body.name)===normalize(organizer)){
          if(body.organizerProof!==(tool==='bring'?credentials.organizer:credentials.proof))throw Error('Wachtwoord klopt niet.');
          return {data:{newAccess:false,name:organizer}};
        }
        if(person){if(body.voter!==person[0]||body.proof!==credentials.voters[person[0]])throw Error('Wachtwoord klopt niet.');return {data:{newAccess:false,name:person[1].name}};}
        return {data:{newAccess:true,name:body.name.trim()}};
      }
      if(path.endsWith('/amigo_participant_salt'))return {data:Object.entries(state.polls.get(p)?.votes||{}).find(([,v])=>v.name.trim().toLowerCase()===name.trim().toLowerCase())?.[0]||randomUUID()};
      if(path.endsWith('/amigo_participant_identity'))return {data:state.polls.get(p)?.votes[voter]&&state.credentials.get(p)?.voters[voter]===proof?identity(p,{voter}):null};
    },
    before({p,kind,body}){
      const poll=state.polls.get(p);if(!poll)return;
      if((kind==='claim'||kind==='ballot'||kind==='edit'&&'anonymous'in body)&&(body.expectedAnonymityRevision||0)!==(poll.anonymityRevision||0))throw Error('anonymous.changed');
      if(kind==='edit'&&'anonymous'in body&&body.anonymous!==Boolean(poll.anonymous)&&!body.confirmAnonymityReset)throw Error('anonymous.confirmRequired');
      if(kind==='removeVoter'&&poll.anonymous)body.voter=[...mapping(p)].find(([,alias])=>alias.publicVoter===body.voter)?.[0];
    },
    after({p,kind,body}){
      const poll=state.polls.get(p);
      if(kind==='createPoll'){poll.anonymous=Boolean(body.anonymous);poll.anonymityRevision=0;}
      else if(kind==='edit'&&'anonymous'in body&&body.anonymous!==Boolean(poll.anonymous)){
        poll.anonymous=body.anonymous;poll.anonymityRevision=(poll.anonymityRevision||0)+1;poll.status='open';poll.finalDateId=null;poll.finalOptionId=null;
        for(const person of Object.values(poll.votes))person.votesJson='{}';
        if(poll.claims)poll.claims={};aliases.delete(p);
      }
    },
  };
}
