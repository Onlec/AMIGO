import {TEXT_LIMITS,plannerTextErrors,itemsTextError} from '../utils/textLimits.js';
import React,{useEffect,useRef,useState} from 'react';
import {t} from '../i18n/index.js';
import {usePlannerAction} from '../data/actions.js';
import {hashPassword} from '../utils/password.js';
import {voterSession,rememberVoterSession} from '../data/voterSession.js';
import {toolFor,toolLink} from '../tools.js';
import {validBringItems} from '../utils/bring.js';
import PlannerField from './PlannerField.jsx';
import BringFields from './BringFields.jsx';
import ActionFeedback from './ActionFeedback.jsx';

const draftKey=toolFor('bring').namespace+':draft';
const empty=()=>({title:'',description:'',organizerName:'',items:[]});
function readDraft(){try{const draft=JSON.parse(localStorage.getItem(draftKey));return draft&&Array.isArray(draft.items)?{...draft,items:draft.items.filter(item=>item.label.trim()||item.description.trim()||Number(item.quantity)!==1)}:null;}catch{return null;}}
export default function CreateBringPage({onCreated}){
  const [form,setForm]=useState(()=>readDraft()||empty()),[password,setPassword]=useState(''),[errors,setErrors]=useState({}),[preparing,setPreparing]=useState(false);
  const [restored,setRestored]=useState(()=>Boolean(readDraft()));
  const saved=useRef(false);
  function created(result,command){saved.current=true;try{localStorage.removeItem(draftKey);}catch{}rememberVoterSession(command.id,result.session,'bring');onCreated(command.id,toolLink(command.id,'bring'),'bring');}
  const action=usePlannerAction('create',created,'bring'),locked=preparing||action.locked;
  useEffect(()=>{const persist=()=>{if(!saved.current)try{localStorage.setItem(draftKey,JSON.stringify(form));}catch{}};const timer=setTimeout(persist,250);window.addEventListener('pagehide',persist);return()=>{clearTimeout(timer);window.removeEventListener('pagehide',persist);};},[form]);
  useEffect(()=>{if(restored){const timer=setTimeout(()=>setRestored(false),2500);return()=>clearTimeout(timer);}},[restored]);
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
      await action.run(id,'createPoll',{title:form.title.trim(),description:form.description.trim(),organizerName:form.organizerName.trim(),proof,voter:credentials.voter,voterProof:credentials.proof,
        items:form.items.map(item=>({...item,label:item.label.trim(),description:item.description.trim(),quantity:Number(item.quantity)}))},result=>created(result,{id}));
    }finally{setPreparing(false);}
  }
  return <main className="page planner-page choice-page bring-page">
    <div className="lab eyebrow">{t('bring.eyebrow')}</div><h1>{t('bring.createTitle')}</h1>
    {restored&&<p role="status" className="draft-notice">{t('draft.restored')} <button type="button" className="text-button" disabled={locked} onClick={()=>{localStorage.removeItem(draftKey);setForm(empty());setPassword('');setErrors({});setRestored(false);}}>{t('draft.clear')}</button></p>}
    <form className="form create-planner-form" onSubmit={submit} noValidate aria-busy={locked||undefined}>
      <fieldset className="create-planner-settings" disabled={locked}><legend>{t('create.settings')}</legend><div className="planner-fields">
        <PlannerField id="create-title" limit={TEXT_LIMITS.title} label={t('common.title')} value={form.title} error={errors.title} onChange={e=>change('title',e.target.value)}/>
        <PlannerField id="create-description" limit={TEXT_LIMITS.description} label={t('create.descriptionOptional')} multiline rows={3} value={form.description} onChange={e=>change('description',e.target.value)}/>
      </div></fieldset>
      <fieldset className="create-planner-organizer" disabled={locked}><legend>{t('create.organizer')}</legend><div className="planner-fields">
        <PlannerField id="create-name" limit={TEXT_LIMITS.name} label={t('create.organizerName')} autoComplete="username" value={form.organizerName} error={errors.organizerName} onChange={e=>change('organizerName',e.target.value)}/>
        <PlannerField id="create-password" label={t('bring.password')} type="password" autoComplete="new-password" help="bring.passwordHelp" value={password} error={errors.password} onChange={e=>{setPassword(e.target.value);setErrors(current=>({...current,password:''}));}}/>
      </div></fieldset>
      <fieldset disabled={locked} id="bring-items" tabIndex={-1}><legend>{t('bring.itemsSection')}</legend>
        <BringFields items={form.items} disabled={locked} invalid={Boolean(errors.items)} onChange={value=>change('items',value)}/>
        {errors.items&&<p className="error" role="alert">{t(errors.items)}</p>}
      </fieldset>
      <ActionFeedback action={action}/><div className="edit-actions planner-page-actions create-actions"><p className="description retention-note">{t('tools.retention')}</p><button disabled={locked} type="submit">{t(locked?'action.saving':'bring.create')}</button></div>
    </form>
  </main>;
}
