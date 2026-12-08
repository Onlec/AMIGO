import {itemsTextError} from '../utils/textLimits.js';
import {creationErrors} from '../utils/creation.js';
import React,{useRef,useState} from 'react';
import {t} from '../i18n/index.js';
import {usePlannerAction} from '../data/actions.js';
import {hashPassword} from '../utils/password.js';
import {voterSession,rememberVoterSession} from '../data/voterSession.js';
import {readChoiceDraft,saveChoiceDraft,clearChoiceDraft} from '../data/choiceDraft.js';
import {validChoices} from '../utils/choices.js';
import {toolLink} from '../tools.js';
import ChoiceFields from './ChoiceFields.jsx';
import ChoiceModeField from './ChoiceModeField.jsx';
import ActionFeedback from './ActionFeedback.jsx';
import useCreationDraft from '../data/useCreationDraft.js';
import DraftRecovery from './DraftRecovery.jsx';
import CreationIdentityFields from './CreationIdentityFields.jsx';
import CreationActions from './CreationActions.jsx';
import ResizableSegment from './ResizableSegment.jsx';
import CreationForm from './CreationForm.jsx';
import useAccessExplanation from './useAccessExplanation.jsx';

const empty=()=>({title:'',description:'',organizerName:'',anonymous:false,participating:true,votingMode:'standard',requireAll:false,options:[]});
export default function CreateChoicePage({onCreated}){
  const access=useAccessExplanation();
  const draft=useCreationDraft({empty,read:readChoiceDraft,save:saveChoiceDraft,clear:clearChoiceDraft});
  const {form,setForm}=draft;
  const [password,setPassword]=useState(''),[errors,setErrors]=useState({}),[preparing,setPreparing]=useState(false);
  function created(result,command){draft.complete();rememberVoterSession(command.id,result.session,'group-vote');onCreated(command.id,toolLink(command.id,'group-vote'),'group-vote');}
  const action=usePlannerAction('create',created,'group-vote');
  const resizeSegment=useRef(null);
  const [resetting,setResetting]=useState(false);
  const locked=preparing||action.locked||resetting;
  function change(key,value){setForm(current=>({...current,[key]:value}));setErrors(current=>({...current,[key]:''}));action.clearError();}
  function resetDraft(){
    if(locked)return;
    draft.discardStored();
    const commit=()=>{draft.reset();setPassword('');setErrors({});action.clearError();};
    if(!resizeSegment.current){commit();return;}
    setResetting(true);
    const done=()=>{setResetting(false);requestAnimationFrame(()=>document.getElementById('create-title')?.focus());};
    if(!resizeSegment.current.transitionContent(commit,()=>document.getElementById('create-title'),done))setResetting(false);
  }
  async function submit(event){
    event.preventDefault();if(locked)return;
    const next=creationErrors(form,password);
    if(!validChoices(form.options))next.options=form.options.length<2?'group.twoOptions':'group.optionRequired';
    else if(itemsTextError(form.options))next.options=itemsTextError(form.options);
    setErrors(next);
    if(Object.keys(next).length){
      const first=Object.keys(next)[0],unnamed=form.options.find(option=>!option.label.trim());
      const target=first==='options'
        ? unnamed?document.querySelector(`[data-item-id="${unnamed.id}"] .item-edit`):document.querySelector('#choice-options .item-composer input')
        :document.getElementById({title:'create-title',description:'create-description',organizerName:'create-name',password:'create-password'}[first]);
      target?.focus();return;
    }
    if(!access.allowSubmit(event.currentTarget,{name:form.organizerName.trim(),password,creating:true}))return;
    setPreparing(true);
    try{
      const id=crypto.randomUUID(),proof=await hashPassword(id,password);
      const credentials=form.participating?await voterSession(id,crypto.randomUUID(),password):null;
      await action.run(id,'createPoll',{title:form.title.trim(),description:form.description.trim(),organizerName:form.organizerName.trim(),anonymous:form.anonymous,votingMode:form.votingMode,requireAll:form.requireAll,proof,
        options:form.options.map(option=>({...option,label:option.label.trim(),description:option.description.trim()})),
        ...(credentials&&{voter:credentials.voter,voterProof:credentials.proof})},result=>created(result,{id}));
    }finally{setPreparing(false);}
  }
  return <main className="page planner-page choice-page">
    {access.dialog}
    <div className="lab eyebrow">{t('group.eyebrow')}</div><h1>{t('group.createTitle')}</h1>
    {draft.pending?<DraftRecovery draft={draft.pending} onResume={draft.resume} onReset={resetDraft} action={action}/>:<CreationForm className="form create-planner-form" onSubmit={submit} noValidate aria-busy={locked||undefined}>
      <CreationIdentityFields tool="group-vote" form={form} password={password} errors={errors} disabled={locked} onChange={change} onPasswordChange={setPassword} onError={(field,error)=>setErrors(current=>({...current,[field]:error}))}/>
      <ResizableSegment ref={resizeSegment} title={t('group.optionsSection')} disabled={locked} id="choice-options" tabIndex={-1}>
        <ChoiceModeField value={form.votingMode} requireAll={form.requireAll} onRequireAll={value=>change('requireAll',value)} onChange={value=>{change('votingMode',value);if(!['standard','yes-no'].includes(value))change('requireAll',false);}} disabled={locked}/>
        <ChoiceFields key={draft.revision} options={form.options} onChange={value=>change('options',value)} disabled={locked} invalid={errors.options==='group.optionRequired'}/>
        {errors.options&&errors.options!=='group.optionRequired'&&<p className="error" role="alert">{t(errors.options)}</p>}
      </ResizableSegment>
      <ActionFeedback action={action}/>
      <CreationActions disabled={locked} busy={preparing||action.locked} onReset={resetDraft}/>
    </CreationForm>}
  </main>;
}
