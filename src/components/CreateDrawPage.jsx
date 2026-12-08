import React,{useRef,useState} from 'react';
import {t} from '../i18n/index.js';
import {creationErrors} from '../utils/creation.js';
import {hashPassword} from '../utils/password.js';
import {voterSession,rememberVoterSession} from '../data/voterSession.js';
import {usePlannerAction} from '../data/actions.js';
import {readDrawDraft,saveDrawDraft,clearDrawDraft} from '../data/drawDraft.js';
import {toolLink} from '../tools.js';
import useCreationDraft from '../data/useCreationDraft.js';
import useAccessExplanation from './useAccessExplanation.jsx';
import CreationForm from './CreationForm.jsx';
import CreationIdentityFields from './CreationIdentityFields.jsx';
import CreationActions from './CreationActions.jsx';
import ResizableSegment from './ResizableSegment.jsx';
import DraftRecovery from './DraftRecovery.jsx';
import ActionFeedback from './ActionFeedback.jsx';
import DrawSettings from './DrawSettings.jsx';
import DrawRosterFields from './DrawRosterFields.jsx';
import DrawExclusions from './DrawExclusions.jsx';
const empty=()=>({title:'',description:'',organizerName:'',participating:true,mode:'open',budget:'',giftDate:'',names:[],exclusions:[]});
export default function CreateDrawPage({onCreated}){
 const draft=useCreationDraft({empty,read:readDrawDraft,save:saveDrawDraft,clear:clearDrawDraft}),{form,setForm}=draft;
 const access=useAccessExplanation(),segment=useRef(null);
 const [password,setPassword]=useState(''),[errors,setErrors]=useState({}),[preparing,setPreparing]=useState(false),[resetting,setResetting]=useState(false);
 function created(result,command){draft.complete();rememberVoterSession(command.id,result.session,'draw');onCreated(command.id,toolLink(command.id,'draw'),'draw');}
 const action=usePlannerAction('create',created,'draw'),locked=preparing||action.locked||resetting;
 const change=(key,value)=>{setForm(current=>{
  const next={...current,[key]:value},ids=new Set([...next.names.map(person=>person.id),...(next.participating?['organizer']:[])]);
  return {...next,exclusions:next.exclusions.filter(pair=>pair.every(id=>ids.has(id)))};
 });setErrors(current=>({...current,[key]:'',setup:''}));action.clearError();};
 const people=[...(form.participating&&form.organizerName.trim()?[{id:'organizer',name:form.organizerName.trim()}]:[]),...form.names.map(person=>({id:person.id,name:person.label}))];
 function reset(){
  if(locked)return;draft.discardStored();setResetting(true);
  const commit=()=>{draft.reset();setPassword('');setErrors({});action.clearError();};
  if(!segment.current?.transitionContent(commit,()=>document.getElementById('create-title'),()=>setResetting(false))){commit();setResetting(false);}
 }
 async function submit(event){
  event.preventDefault();if(locked)return;
  const next=creationErrors(form,password),labels=form.names.map(row=>row.label.trim().toLowerCase());
  if(form.budget!==''&&(!Number.isFinite(Number(form.budget))||Number(form.budget)<0||Number(form.budget)>100000))next.setup='draw.invalid';
  if(form.mode==='roster'&&(form.names.length+(form.participating?1:0)<3||form.names.length+(form.participating?1:0)>100))next.setup='draw.minNames';
  if(form.mode==='roster'&&(new Set(labels).size!==labels.length||labels.includes(form.organizerName.trim().toLowerCase())))next.setup='draw.nameTaken';
  setErrors(next);if(Object.keys(next).length){document.getElementById({title:'create-title',description:'create-description',organizerName:'create-name',password:'create-password',setup:'draw-mode'}[Object.keys(next)[0]])?.focus();return;}
  if(!access.allowSubmit(event.currentTarget,{name:form.organizerName.trim(),password,creating:true}))return;setPreparing(true);
  try{
   const id=crypto.randomUUID(),proof=await hashPassword(id,password),credentials=form.participating?await voterSession(id,crypto.randomUUID(),password):null;
   await action.run(id,'createPoll',{title:form.title.trim(),description:form.description.trim(),organizerName:form.organizerName.trim(),proof,mode:form.mode,budget:form.budget,giftDate:form.giftDate,names:form.mode==='roster'?form.names:[],exclusions:form.mode==='roster'?form.exclusions.map(pair=>pair.map(person=>person==='organizer'?credentials.voter:person)):[],...(credentials&&{voter:credentials.voter,voterProof:credentials.proof})},result=>created(result,{id}));
  }finally{setPreparing(false);}
 }
 return <main className="page planner-page draw-page">{access.dialog}<div className="lab eyebrow">{t('draw.eyebrow')}</div><h1>{t('draw.createTitle')}</h1>
  {draft.pending?<DraftRecovery draft={draft.pending} onResume={draft.resume} onReset={reset} action={action}/>:<CreationForm className="form create-planner-form" onSubmit={submit} noValidate aria-busy={locked||undefined}>
   <CreationIdentityFields tool="draw" allowAnonymous={false} form={form} password={password} errors={errors} disabled={locked} onChange={change} onPasswordChange={setPassword} onError={(key,error)=>setErrors(current=>({...current,[key]:error}))}/>
   <ResizableSegment ref={segment} id="draw-setup" title={t('draw.setupSection')} disabled={locked}>
    <DrawSettings value={form} disabled={locked} onChange={change} showHelp/>
    {form.mode==='roster'&&<><DrawRosterFields key={draft.revision} max={form.participating?99:100} names={form.names} onChange={value=>change('names',value)} disabled={locked}/>
     <DrawExclusions people={people} exclusions={form.exclusions} onAdd={(a,b)=>change('exclusions',[...form.exclusions,[a,b]])} onRemove={(a,b)=>change('exclusions',form.exclusions.filter(pair=>!(pair.includes(a)&&pair.includes(b))))} disabled={locked} idPrefix="draw-setup-exclusion"/>
    </>}
    {errors.setup&&<p className="error" role="alert">{t(errors.setup)}</p>}
   </ResizableSegment><ActionFeedback action={action}/><CreationActions disabled={locked} busy={preparing||action.locked} onReset={reset}/>
  </CreationForm>}
 </main>;
}
