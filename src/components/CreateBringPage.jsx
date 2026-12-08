import {itemsTextError} from '../utils/textLimits.js';
import {creationErrors} from '../utils/creation.js';
import React,{useRef,useState} from 'react';
import {t} from '../i18n/index.js';
import {usePlannerAction} from '../data/actions.js';
import {hashPassword} from '../utils/password.js';
import {voterSession,rememberVoterSession} from '../data/voterSession.js';
import {toolLink} from '../tools.js';
import {validBringItems} from '../utils/bring.js';
import BringFields from './BringFields.jsx';
import ActionFeedback from './ActionFeedback.jsx';
import useCreationDraft from '../data/useCreationDraft.js';
import {readBringDraft,saveBringDraft,clearBringDraft} from '../data/bringDraft.js';
import DraftRecovery from './DraftRecovery.jsx';
import CreationIdentityFields from './CreationIdentityFields.jsx';
import CreationActions from './CreationActions.jsx';
import ResizableSegment from './ResizableSegment.jsx';
import CreationForm from './CreationForm.jsx';
import useAccessExplanation from './useAccessExplanation.jsx';

const empty=()=>({title:'',description:'',organizerName:'',anonymous:false,items:[]});
export default function CreateBringPage({onCreated}){
  const access=useAccessExplanation();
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
    const next=creationErrors(form,password);
    if(!validBringItems(form.items))next.items=form.items.length?'bring.itemInvalid':'bring.itemsRequired';
    else if(itemsTextError(form.items))next.items=itemsTextError(form.items);
    setErrors(next);if(Object.keys(next).length){
      const first=Object.keys(next)[0];
      const target=first==='items'?document.querySelector('#bring-items input'):document.getElementById({title:'create-title',description:'create-description',organizerName:'create-name',password:'create-password'}[first]);
      target?.focus();return;
    }
    if(!access.allowSubmit(event.currentTarget,{name:form.organizerName.trim(),password,creating:true}))return;
    setPreparing(true);
    try{
      const id=crypto.randomUUID(),proof=await hashPassword(id,password),credentials=await voterSession(id,crypto.randomUUID(),password);
      await action.run(id,'createPoll',{title:form.title.trim(),description:form.description.trim(),organizerName:form.organizerName.trim(),anonymous:form.anonymous,proof,voter:credentials.voter,voterProof:credentials.proof,
        items:form.items.map(item=>({...item,label:item.label.trim(),description:item.description.trim(),quantity:Number(item.quantity)}))},result=>created(result,{id}));
    }finally{setPreparing(false);}
  }
  return <main className="page planner-page choice-page bring-page">
    {access.dialog}
    <div className="lab eyebrow">{t('bring.eyebrow')}</div><h1>{t('bring.createTitle')}</h1>
    {draft.pending?<DraftRecovery draft={draft.pending} onResume={draft.resume} onReset={resetDraft} action={action}/>:<CreationForm className="form create-planner-form" onSubmit={submit} noValidate aria-busy={locked||undefined}>
      <CreationIdentityFields tool="bring" form={form} password={password} errors={errors} disabled={locked} onChange={change} onPasswordChange={setPassword} onError={(field,error)=>setErrors(current=>({...current,[field]:error}))}/>
      <ResizableSegment ref={resizeSegment} title={t('bring.itemsSection')} disabled={locked} id="bring-items" tabIndex={-1}>
        <BringFields key={draft.revision} items={form.items} disabled={locked} invalid={Boolean(errors.items)} onChange={value=>change('items',value)}/>
        {errors.items&&<p className="error" role="alert">{t(errors.items)}</p>}
      </ResizableSegment>
      <ActionFeedback action={action}/><CreationActions disabled={locked} busy={preparing||action.locked} onReset={resetDraft}/>
    </CreationForm>}
  </main>;
}
