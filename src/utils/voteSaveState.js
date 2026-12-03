export function voteSaveState({saving,phase='idle',connection,requiredRemaining=0,dirty=false,hasAnswers=false}){
  if(saving||phase==='saving')return 'saving';
  if(phase==='unconfirmed')return 'unconfirmed';
  if(phase==='failed')return connection==='offline'?'offlineUnsaved':'failed';
  if(connection==='offline')return dirty?'offlineUnsaved':'offline';
  if(connection==='checking')return 'checking';
  if(connection!=='ready')return 'unavailable';
  if(requiredRemaining>0)return 'required';
  if(dirty&&phase!=='saved')return 'unsaved';
  if(phase==='saved'||hasAnswers)return 'saved';
  return 'ready';
}
