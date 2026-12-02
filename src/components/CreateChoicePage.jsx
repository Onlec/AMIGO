import {TEXT_LIMITS,plannerTextErrors,itemsTextError} from '../utils/textLimits.js';
import React,{useEffect,useRef,useState} from 'react';
import {t} from '../i18n/index.js';
import {usePlannerAction} from '../data/actions.js';
import {hashPassword} from '../utils/password.js';
import {voterSession,rememberVoterSession} from '../data/voterSession.js';
import {readChoiceDraft,saveChoiceDraft,clearChoiceDraft} from '../data/choiceDraft.js';
import {validChoices} from '../utils/choices.js';
import {toolLink} from '../tools.js';
import PlannerField from './PlannerField.jsx';
import ChoiceFields from './ChoiceFields.jsx';
import ActionFeedback from './ActionFeedback.jsx';

const empty=()=>({title:'',description:'',organizerName:'',participating:true,options:[]});
export default function CreateChoicePage({onCreated}){
  const [form,setForm]=useState(()=>readChoiceDraft()||empty());
  const [password,setPassword]=useState(''),[errors,setErrors]=useState({}),[preparing,setPreparing]=useState(false);
  const [restored,setRestored]=useState(()=>{
    const draft=readChoiceDraft();
    return Boolean(draft&&(draft.title||draft.description||draft.organizerName||draft.options?.some(option=>option.label||option.description)));
  });
  const saved=useRef(false);
  function created(result,command){saved.current=true;clearChoiceDraft();rememberVoterSession(command.id,result.session,'group-vote');onCreated(command.id,toolLink(command.id,'group-vote'),'group-vote');}
  const action=usePlannerAction('create',created,'group-vote');
  const locked=preparing||action.locked;
  function change(key,value){setForm(current=>({...current,[key]:value}));setErrors(current=>({...current,[key]:''}));action.clearError();}
  useEffect(()=>{
    const persist=()=>{if(!saved.current)saveChoiceDraft(form);};
    const timer=setTimeout(persist,250);window.addEventListener('pagehide',persist);
    return()=>{clearTimeout(timer);window.removeEventListener('pagehide',persist);};
  },[form]);
  useEffect(()=>{if(restored){const timer=setTimeout(()=>setRestored(false),2500);return()=>clearTimeout(timer);}},[restored]);
  async function submit(event){
    event.preventDefault();if(locked)return;
    const next=plannerTextErrors(form);
    if(!form.title.trim())next.title='validation.titleRequired';
    if(!form.organizerName.trim())next.organizerName='validation.organizerRequired';
    if(!password)next.password='validation.organizerPassword';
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
    setPreparing(true);
    try{
      const id=crypto.randomUUID(),proof=await hashPassword(id,password);
      const credentials=form.participating?await voterSession(id,crypto.randomUUID(),password):null;
      await action.run(id,'createPoll',{title:form.title.trim(),description:form.description.trim(),organizerName:form.organizerName.trim(),proof,
        options:form.options.map(option=>({...option,label:option.label.trim(),description:option.description.trim()})),
        ...(credentials&&{voter:credentials.voter,voterProof:credentials.proof})},result=>created(result,{id}));
    }finally{setPreparing(false);}
  }
  return <main className="page planner-page choice-page">
    <div className="lab eyebrow">{t('group.eyebrow')}</div><h1>{t('group.createTitle')}</h1>
    {restored&&<p role="status" className="draft-notice">{t('draft.restored')} <button type="button" className="text-button" disabled={locked} onClick={()=>{clearChoiceDraft();setForm(empty());setPassword('');setErrors({});setRestored(false);}}>{t('draft.clear')}</button></p>}
    <form className="form create-planner-form" onSubmit={submit} noValidate aria-busy={locked||undefined}>
      <fieldset className="create-planner-settings" disabled={locked}><legend>{t('create.settings')}</legend><div className="planner-fields">
        <PlannerField id="create-title" limit={TEXT_LIMITS.title} label={t('common.title')} value={form.title} onChange={e=>change('title',e.target.value)} error={errors.title} />
        <PlannerField id="create-description" limit={TEXT_LIMITS.description} label={t('create.descriptionOptional')} multiline rows={3} value={form.description} onChange={e=>change('description',e.target.value)} />
      </div></fieldset>
      <fieldset className="create-planner-organizer" disabled={locked}><legend>{t('create.organizer')}</legend><div className="planner-fields">
        <PlannerField id="create-name" limit={TEXT_LIMITS.name} label={t('create.organizerName')} autoComplete="username" value={form.organizerName} onChange={e=>change('organizerName',e.target.value)} error={errors.organizerName} />
        <PlannerField id="create-password" label={t('group.password')} type="password" autoComplete="new-password" value={password} help="group.passwordHelp" error={errors.password} onChange={e=>{setPassword(e.target.value);setErrors(current=>({...current,password:''}));}} />
        <label className="participation-choice"><input type="checkbox" checked={form.participating} onChange={e=>change('participating',e.target.checked)}/>{t('create.participate')}</label>
      </div></fieldset>
      <fieldset disabled={locked} id="choice-options" tabIndex={-1}><legend>{t('group.optionsSection')}</legend>
        <ChoiceFields options={form.options} onChange={value=>change('options',value)} disabled={locked} invalid={errors.options==='group.optionRequired'}/>
        {errors.options&&errors.options!=='group.optionRequired'&&<p className="error" role="alert">{t(errors.options)}</p>}
      </fieldset>
      <ActionFeedback action={action}/>
      <div className="edit-actions planner-page-actions create-actions">
        <p className="description retention-note">{t('tools.retention')}</p>
        <button disabled={locked} type="submit">{t(locked?'action.saving':'group.create')}</button>
      </div>
    </form>
  </main>;
}
