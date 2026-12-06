const tools=new Set(['planner','group-vote','bring','draw']);
const text=value=>typeof value==='string'?value:null;

// One versioned format for event-scoped exports and later account-scoped bundles.
// Records must come from independently authorised server requests. Never discover
// or merge identities by comparing names, passwords, aliases or browser history.
export function buildPersonalDataExport(records,exportedAt=new Date().toISOString()){
  if(!Array.isArray(records)||!records.length)throw Error('Invalid personal data export');
  return {
    format:'amigo-personal-data',schemaVersion:1,exportedAt,
    events:records.map(record=>{
      if(record?.schemaVersion!==1||!tools.has(record.event?.tool)||!text(record.event?.id)||!text(record.subject?.signInName)||!Array.isArray(record.responses))throw Error('Invalid personal data export');
      const {event,subject}=record;
      const roles=(subject.roles||[]).filter(role=>['organizer','participant'].includes(role));
      const context={id:event.id,tool:event.tool,title:text(event.title),status:text(event.status),anonymous:Boolean(event.anonymous),finalOptionId:text(event.finalOptionId)};
      if(['planner','group-vote'].includes(event.tool))Object.assign(context,{votingMode:text(event.votingMode),requireAll:Boolean(event.requireAll)});
      if(roles.includes('organizer')&&event.createdContent){
        const settings=event.createdContent.settings||{};
        context.createdContent={description:text(event.createdContent.description),settings:event.tool==='planner'
          ?{timesEnabled:Boolean(settings.timesEnabled),defaultTime:text(settings.defaultTime),votingMode:text(settings.votingMode),requireAll:Boolean(settings.requireAll)}
          :event.tool==='group-vote'?{votingMode:text(settings.votingMode),requireAll:Boolean(settings.requireAll)}:event.tool==='draw'?{mode:text(settings.mode),budget:settings.budget==null?null:Number(settings.budget),giftDate:text(settings.giftDate)}:{}};
      }
      return {
        snapshotAt:text(record.snapshotAt),event:context,
        subject:{participantId:text(subject.participantId),signInName:subject.signInName,displayName:text(subject.displayName),roles},
        responses:record.responses.map(response=>event.tool==='planner'
          ?{optionId:text(response.optionId),date:text(response.date),time:text(response.time),answer:text(response.answer)}
          :event.tool==='group-vote'?{optionId:text(response.optionId),label:text(response.label),description:text(response.description),answer:text(response.answer)}
          :event.tool==='draw'?{optionId:text(response.optionId),wishlist:text(response.wishlist)}:{optionId:text(response.optionId),label:text(response.label),description:text(response.description),quantityRequested:Number.isInteger(response.quantityRequested)?response.quantityRequested:null,quantityReserved:Number.isInteger(response.quantityReserved)?response.quantityReserved:null}),
      };
    }),
  };
}
