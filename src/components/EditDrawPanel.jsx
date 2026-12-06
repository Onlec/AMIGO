import React,{useState} from 'react';
import {t} from '../i18n/index.js';
import {editorTextError} from '../utils/textLimits.js';
import {hashPassword} from '../utils/password.js';
import OrganizerEditForm from './OrganizerEditForm.jsx';
import OrganizerEditDetails from './OrganizerEditDetails.jsx';
import DrawSettings from './DrawSettings.jsx';
import DrawParticipantManager from './DrawParticipantManager.jsx';
import useEditConfirmation from './useEditConfirmation.js';
export default function EditDrawPanel({poll,pollId,action,onAction,onCancel,onSaved}){
 const [original]=useState(poll),[value,setValue]=useState({...poll,budget:poll.budget??'',participating:Boolean(poll.organizerVoter)}),[error,setError]=useState('');
 const confirmation=useEditConfirmation(value),change=(key,next)=>{setValue(current=>({...current,[key]:next}));setError('');};
 async function submit(event){
  event.preventDefault();if(action.locked)return;
  const invalid=editorTextError(value.title,value.description,original);if(invalid){setError(invalid);return;}
  if(value.budget!==''&&(!Number.isFinite(Number(value.budget))||Number(value.budget)<0||Number(value.budget)>100000)){setError('draw.invalid');document.getElementById('draw-budget')?.focus();return;}
  if(original.organizerVoter&&!value.participating&&!confirmation.confirmed){confirmation.request();return;}
  const credentials=!original.organizerVoter&&value.participating?{voter:crypto.randomUUID(),voterProof:await hashPassword(pollId,crypto.randomUUID())}:{};
  const result=await onAction('edit',{expectedRevision:original.revision,title:value.title,description:value.description,budget:value.budget,giftDate:value.giftDate,mode:value.mode,participating:value.participating,...credentials});if(result?.accepted)onSaved(result.session);
 }
 return <OrganizerEditForm tool="draw" title={t('draw.edit')} action={action} error={error} confirmation={confirmation} messages={[t('draw.removeSelfConfirm')]} onSubmit={submit} onCancel={onCancel}
  details={<OrganizerEditDetails title={value.title} description={value.description} allowAnonymous={false} participationLabel={t('draw.participate')} participating={value.participating} onTitle={next=>change('title',next)} onDescription={next=>change('description',next)} {...(poll.phase==='open'&&{onParticipation:next=>change('participating',next)})} disabled={action.locked} error={error}/>}
  settings={<DrawSettings value={value} onChange={change} disabled={action.locked} modeLocked={poll.phase!=='open'}/>}
  notice={poll.phase!=='open'&&<p className="description">{t('draw.namesLockedHelp')}</p>}
  participants={poll.phase==='open'&&<DrawParticipantManager poll={poll} action={action} onAction={onAction}/>}/>
}
