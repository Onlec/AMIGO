// HTTP representation of the export contract. SQL tests enforce actual rights.
export function personalDataRecord(state,{p,tool,body},identity){
  const poll=state.polls.get(p),credentials=state.credentials.get(p);
  if(!poll)throw Error('dataExport.missing');
  const voter=body.voter,person=poll.votes[voter];
  if(voter?(!person||credentials.voters[voter]!==body.proof):!state.roles.get(p))throw Error('dataExport.signInRequired');
  const owner=!voter||voter===poll.organizerVoter;
  const name=voter?person.name:tool==='bring'?poll.organizerName:credentials.organizer;
  const event={id:p,tool,title:poll.title,status:poll.status,anonymous:Boolean(poll.anonymous),finalOptionId:poll.finalDateId||poll.finalOptionId||null};
  if(tool==='group-vote')Object.assign(event,{votingMode:poll.votingMode||'standard',requireAll:Boolean(poll.requireAll)});
  if(owner)event.createdContent={description:poll.description,settings:tool==='planner'?{timesEnabled:poll.timesEnabled,defaultTime:poll.defaultTime}:tool==='group-vote'?{votingMode:poll.votingMode||'standard',requireAll:Boolean(poll.requireAll)}:{}};
  const entries=Object.entries(poll[tool==='planner'?'dates':tool==='bring'?'items':'options']);
  entries.sort(tool==='planner'?([a],[b])=>a.localeCompare(b):([,a],[,b])=>a.position-b.position);
  const votes=JSON.parse(person?.votesJson||'{}');
  return {schemaVersion:1,snapshotAt:new Date().toISOString(),event,
    subject:{participantId:voter||null,signInName:name,displayName:voter?identity(p,{voter}).name:name,roles:owner?(voter?['participant','organizer']:['organizer']):['participant']},
    responses:entries.map(([id,option])=>tool==='planner'?{optionId:id,date:id,time:option.time,answer:votes[id]||null}
      :tool==='group-vote'?{optionId:id,label:option.label,description:option.description,answer:votes[id]||null}
      :{optionId:id,label:option.label,description:option.description,quantityRequested:option.quantity,quantityReserved:poll.claims[voter]?.[id]||0}),
  };
}
