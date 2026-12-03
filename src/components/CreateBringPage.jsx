import {TEXT_LIMITS,plannerTextErrors,itemsTextError} from '../utils/textLimits.js';
import React,{useRef,useState} from 'react';
import {t} from '../i18n/index.js';
import {usePlannerAction} from '../data/actions.js';
import {hashPassword} from '../utils/password.js';
import {voterSession,rememberVoterSession} from '../data/voterSession.js';
import {toolLink} from '../tools.js';
import {validBringItems} from '../utils/bring.js';
import PlannerField from './PlannerField.jsx';
import BringFields from './BringFields.jsx';
import ActionFeedback from './ActionFeedback.jsx';
import useCreationDraft from '../data/useCreationDraft.js';
import {readBringDraft,saveBringDraft,clearBringDraft} from '../data/bringDraft.js';
import DraftRecovery from './DraftRecovery.jsx';
import ClearDraftButton from './ClearDraftButton.jsx';
import AnonymousChoice from './AnonymousChoice.jsx';
import ResizableSegment from './ResizableSegment.jsx';
import CreationForm from './CreationForm.jsx';

const empty=()=>({title:'',description:'',organizerName:'',anonymous:false,items:[]});
export default function CreateBringPage({onCreated}){
  const draft=useCreationDraft({empty,read:readBringDraft,save:saveBringDraft,clear:clearBringDraft});
  const {form,setForm}=draft;
  const [password,setPassword]=useState(''),[errors,setErrors]=useState({}),[preparing,setPreparing]=useState(false);
  function created(result,command){draft.complete();rememberVoterSession(command.id,result.session,'bring');onCreated(command.id,toolLink(command.id,'bring'),'bring');}
  const resizeSegment=useRef(null);
  const [resetting,setResetting]=useState(false);
  const action=usePlannerAction('create',created,'bring'),locked=preparing||action.locked||resetting;
  function resetDraft(){
    if(locked)return;
    draft.discardStored();
    const commit=()=>{draft.reset();setPassword('');setErrors({});action.clearError();};
    if(!resizeSegment.current){commit();return;}
    setResetting(true);
    const done=()=>{setResetting(false);requestAnimationFrame(()=>document.getElementById('create-title')?.focus());};
    if(!resizeSegment.current.transitionContent(commit,()=>document.getElementById('create-title'),done))setResetting(false);
  }
  const change=(key,value)=>{setForm(current=>({...current,[key]:value}));setErrors(current=>({...current,[key]:''}));action.clearError();};
  async function submit(event){
    event.preventDefault();if(locked)return;
    const next=plannerTextErrors(form);
    if(!form.title.trim())next.title='validation.titleRequired';
    if(!form.organizerName.trim())next.organizerName='validation.organizerRequired';
    if(!password)next.password='validation.organizerPassword';
    if(!validBringItems(form.items))next.items=form.items.length?'bring.itemInvalid':'bring.itemsRequired';
    else if(itemsTextError(form.items))next.items=itemsTextError(form.items);
    setErrors(next);if(Object.keys(next).length){
      const first=Object.keys(next)[0];
      const target=first==='items'?document.querySelector('#bring-items input'):document.getElementById({title:'create-title',description:'create-description',organizerName:'create-name',password:'create-password'}[first]);
      target?.focus();return;
    }
    setPreparing(true);
    try{
      const id=crypto.randomUUID(),proof=await hashPassword(id,password),credentials=await voterSession(id,crypto.randomUUID(),password);
      await action.run(id,'createPoll',{title:form.title.trim(),description:form.description.trim(),organizerName:form.organizerName.trim(),anonymous:form.anonymous,proof,voter:credentials.voter,voterProof:credentials.proof,
        items:form.items.map(item=>({...item,label:item.label.trim(),description:item.description.trim(),quantity:Number(item.quantity)}))},result=>created(result,{id}));
    }finally{setPreparing(false);}
  }
  return <main className="page planner-page choice-page bring-page">
    <div className="lab eyebrow">{t('bring.eyebrow')}</div><h1>{t('bring.createTitle')}</h1>
    {draft.pending?<DraftRecovery draft={draft.pending} onResume={draft.resume} onReset={resetDraft} action={action}/>:<CreationForm className="form create-planner-form" onSubmit={submit} noValidate aria-busy={locked||undefined}>
      <ResizableSegment className="create-planner-settings" disabled={locked} title={t('create.settings')}><div className="planner-fields">
        <PlannerField id="create-title" limit={TEXT_LIMITS.title} label={t('common.title')} value={form.title} error={errors.title} onChange={e=>change('title',e.target.value)}/>
        <PlannerField id="create-description" limit={TEXT_LIMITS.description} label={t('create.descriptionOptional')} multiline rows={3} value={form.description} onChange={e=>change('description',e.target.value)}/>
        <AnonymousChoice checked={form.anonymous} onChange={value=>change('anonymous',value)}/>
      </div></ResizableSegment>
      <ResizableSegment className="create-planner-organizer" disabled={locked} title={t('create.organizer')}><div className="planner-fields">
        <PlannerField id="create-name" limit={TEXT_LIMITS.name} label={t('create.organizerName')} autoComplete="username" value={form.organizerName} error={errors.organizerName} onChange={e=>change('organizerName',e.target.value)}/>
        <PlannerField id="create-password" label={t('bring.password')} type="password" autoComplete="new-password" help="bring.passwordHelp" value={password} error={errors.password} onChange={e=>{setPassword(e.target.value);setErrors(current=>({...current,password:''}));}}/>
      </div></ResizableSegment>
      <ResizableSegment ref={resizeSegment} title={t('bring.itemsSection')} disabled={locked} id="bring-items" tabIndex={-1}>
        <BringFields key={draft.revision} items={form.items} disabled={locked} invalid={Boolean(errors.items)} onChange={value=>change('items',value)}/>
        {errors.items&&<p className="error" role="alert">{t(errors.items)}</p>}
      </ResizableSegment>
      <ActionFeedback action={action}/><div className="edit-actions planner-page-actions create-actions"><p className="description retention-note">{t('tools.retention')}</p><ClearDraftButton onConfirm={resetDraft} disabled={locked}/><button disabled={locked} type="submit">{t(preparing||action.locked?'action.saving':'bring.create')}</button></div>
    </CreationForm>}
  </main>;
}
