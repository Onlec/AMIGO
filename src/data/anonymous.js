import {useEffect,useRef,useState} from 'react';
import {connect,rpc} from './backend.js';

// Credential salts never appear in anonymous public snapshots. Public participant IDs
// are separate random identifiers, so looking up a login name cannot identify a row.
export async function participantSalt(p,tool,name){
  await connect();
  return rpc('amigo_participant_salt',{p,tool,name});
}

export const displayedVoter=session=>session?.publicVoter||session?.voter;

export function useAnonymousIdentity(p,tool,poll,session,onSelect){
  const [retry,setRetry]=useState(0);
  const nameLookup=useRef(null);
  const revision=poll?.anonymityRevision||0;
  const credentials=session?.voter?session:session?.participation;
  const present=Boolean(poll?.votes?.[displayedVoter(session)]);
  const ownerAdded=Boolean(session?.organizer&&!session.voter&&credentials?.voter&&poll?.organizerVoter);
  const nameKey=[tool,p,credentials?.voter,revision].join(':');
  const needsName=Boolean(poll?.anonymous&&credentials?.voter&&!session?.signInName&&nameLookup.current!==nameKey);
  useEffect(()=>{
    if(!poll||!credentials?.voter||!session)return;
    // A newer identity may arrive before the corresponding realtime snapshot.
    if((session.anonymityRevision||0)>revision)return;
    if((session.anonymityRevision||0)===revision&&!ownerAdded&&(!session.voter||present)&&!needsName)return;
    let active=true,timer;
    async function refresh(){
      try{
        await connect();
        const identity=await rpc('amigo_participant_identity',{p,tool,voter:credentials.voter,proof:credentials.proof});
        if(active){
          nameLookup.current=nameKey;
          onSelect({...session,...(identity?{...identity,proof:credentials.proof}:{voter:null,publicVoter:null,proof:null,anonymityRevision:revision}),
            ...(session.organizer&&{participation:identity||!poll.organizerVoter?{voter:credentials.voter,proof:credentials.proof}:null})});
        }
      }catch{
        // Keep the ballot closed until this participant's new identity is confirmed.
        if(active)timer=setTimeout(()=>setRetry(value=>value+1),5000);
      }
    }
    refresh();
    return()=>{active=false;clearTimeout(timer);};
  },[p,tool,revision,session,retry,Boolean(poll),present,ownerAdded,needsName]);
}
