import {TEXT_LIMITS,plannerTextErrors} from '../utils/textLimits.js';
import React, { useRef, useState } from 'react';
import { t } from '../i18n/index.js';
import { usePlannerAction } from '../data/actions.js';
import { readDraft, saveDraft, clearDraft } from '../data/draft.js';
import { hashPassword } from '../utils/password.js';
import { rememberVoterSession, voterSession } from '../data/voterSession.js';
import { normalizedDates, hasMissingTimes } from '../utils/planner.js';
import MonthCalendar from './MonthCalendar.jsx';
import PlannerField from './PlannerField.jsx';
import DateTimeFields from './DateTimeFields.jsx';
import ActionFeedback from './ActionFeedback.jsx';
import useCreationDraft from '../data/useCreationDraft.js';
import DraftRecovery from './DraftRecovery.jsx';
import ClearDraftButton from './ClearDraftButton.jsx';
import AnonymousChoice from './AnonymousChoice.jsx';
import ChoiceModeField from './ChoiceModeField.jsx';
import ResizableSegment from './ResizableSegment.jsx';
import CreationForm from './CreationForm.jsx';

const empty = () => ({ title:'', description:'', organizerName:'',anonymous:false, participating:true, votingMode:'standard',requireAll:false,selectedDates:{}, timesEnabled:false, defaultTime:'' });
export default function CreatePollPage({ onCreated }) {
  const draft=useCreationDraft({empty,read:readDraft,save:saveDraft,clear:clearDraft});
  const {form,setForm}=draft;
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [preparing, setPreparing] = useState(false);
  const action = usePlannerAction('create', (result,command) => {
    draft.complete();rememberVoterSession(command.id,result.session);
    onCreated(command.id,new URL('?poll='+command.id,location.href).href);
  });
  const resizeSegment=useRef(null);
  const [resetting,setResetting]=useState(false);
  const locked=preparing||action.locked||resetting;
  const change = (key, value) => {
    setForm(current => ({ ...current, [key]: value }));
    setErrors(current => {
      const next={...current};
      if((key==='title'||key==='organizerName') && value.trim())next[key]='';
      if(key==='selectedDates' && next.selectedDates){
        next.selectedDates=!Object.keys(value).length?'validation.oneDate':hasMissingTimes(value,form.timesEnabled)?'times.required':'';
      }
      if(key==='timesEnabled' && !value && Object.keys(form.selectedDates).length)next.selectedDates='';
      return next;
    }); action.clearError();
  };
  function toggleDate(day) {
    const dates = { ...form.selectedDates };
    if (dates[day]) delete dates[day]; else dates[day] = { time: form.timesEnabled ? form.defaultTime : '' };
    change('selectedDates', dates);
  }
  async function submit(event) {
    event.preventDefault();
    if (locked) return;
    const invalid = plannerTextErrors(form);
    if (!form.title.trim()) invalid.title='validation.titleRequired';
    if (!form.organizerName.trim()) invalid.organizerName='validation.organizerRequired';
    if (!password) invalid.password='validation.organizerPassword';
    if (!Object.keys(form.selectedDates).length) invalid.selectedDates='validation.oneDate';
    else if (hasMissingTimes(form.selectedDates, form.timesEnabled)) invalid.selectedDates='times.required';
    setErrors(invalid);
    if (Object.keys(invalid).length) {
      document.getElementById({title:'create-title',description:'create-description',organizerName:'create-name',password:'create-password',selectedDates:'create-dates'}[Object.keys(invalid)[0]])?.focus();
      return;
    }
    setPreparing(true);
    try {
      const id=crypto.randomUUID();
      const proof=await hashPassword(id,password);
      const credentials=form.participating ? await voterSession(id,crypto.randomUUID(),password) : null;
      await action.run(id,'createPoll',{
        title:form.title.trim(),description:form.description.trim(),organizerName:form.organizerName.trim(),anonymous:form.anonymous,proof,
        dates:normalizedDates(form.selectedDates,form.timesEnabled),timesEnabled:form.timesEnabled,votingMode:form.votingMode,requireAll:form.requireAll,
        defaultTime:form.timesEnabled ? form.defaultTime : '',
        ...(credentials && {voter:credentials.voter,voterProof:credentials.proof}),
      }, result => {
        draft.complete();
        rememberVoterSession(id,result.session);
        onCreated(id,new URL('?poll='+id,location.href).href);
      });
    } finally { setPreparing(false); }
  }
  function resetDraft(){
    if(locked)return;
    draft.discardStored();
    const commit=()=>{draft.reset();setPassword('');setErrors({});action.clearError();};
    if(!resizeSegment.current){commit();return;}
    setResetting(true);
    const done=()=>{setResetting(false);requestAnimationFrame(()=>document.getElementById('create-title')?.focus());};
    if(!resizeSegment.current.transitionContent(commit,()=>document.getElementById('create-title'),done))setResetting(false);
  }
  return <div className="page planner-page">
    <div className="lab eyebrow">{t('create.eyebrow')}</div><h1>{t('create.heading')}</h1>
    {draft.pending?<DraftRecovery draft={draft.pending} onResume={draft.resume} onReset={resetDraft} action={action}/>:<CreationForm onSubmit={submit} className="form create-planner-form" noValidate aria-busy={locked || undefined}>
      <ResizableSegment className="create-planner-settings" disabled={locked} title={t('create.settings')}><div className="planner-fields">
        <PlannerField id="create-title" limit={TEXT_LIMITS.title} label={t('common.title')} value={form.title} onChange={e=>change('title',e.target.value)} error={errors.title}
          onBlur={()=>{if(!form.title.trim())setErrors(current=>({...current,title:'validation.titleRequired'}));}} placeholder={t('create.exampleTitle')} />
        <PlannerField id="create-description" limit={TEXT_LIMITS.description} label={t('create.descriptionOptional')} multiline rows={3} value={form.description} onChange={e=>change('description',e.target.value)} />
        <AnonymousChoice checked={form.anonymous} onChange={value=>change('anonymous',value)}/>
      </div></ResizableSegment>
      <ResizableSegment className="create-planner-organizer" disabled={locked} title={t('create.organizer')}><div className="planner-fields">
        <PlannerField id="create-name" limit={TEXT_LIMITS.name} label={t('create.organizerName')} autoComplete="username" value={form.organizerName} onChange={e=>change('organizerName',e.target.value)} error={errors.organizerName}
          onBlur={()=>{if(!form.organizerName.trim())setErrors(current=>({...current,organizerName:'validation.organizerRequired'}));}} />
        <PlannerField id="create-password" label={t('login.plannerPassword')} type="password" autoComplete="new-password" value={password} help="login.organizerHelp" error={errors.password}
          onChange={e=>{setPassword(e.target.value);if(e.target.value)setErrors(current=>({...current,password:''}));}}
          onBlur={()=>{if(!password)setErrors(current=>({...current,password:'validation.organizerPassword'}));}} />
        <label className="participation-choice"><input type="checkbox" checked={form.participating} onChange={e=>change('participating',e.target.checked)} />{t('create.participate')}</label>
      </div></ResizableSegment>
      <ResizableSegment ref={resizeSegment} title={t('create.dates')} disabled={locked} id="create-dates" tabIndex={-1}>
        <ChoiceModeField tool="planner" id="planner-voting-mode" value={form.votingMode} requireAll={form.requireAll} onRequireAll={value=>change('requireAll',value)} onChange={value=>change('votingMode',value)} disabled={locked}/>
        <div className="create-planner-dates">
          <MonthCalendar key={draft.revision} renderDay={(day,number)=><button type="button" className={'calendar-day-button '+(form.selectedDates[day]?'is-selected':'')} aria-pressed={Boolean(form.selectedDates[day])} onClick={()=>toggleDate(day)}>{number}</button>} />
          <div className="create-planner-selection">
            <p className="selected-dates-label">{Object.keys(form.selectedDates).length ? t('create.selectedCount',{count:Object.keys(form.selectedDates).length}) : t('validation.oneDate')}</p>
            <DateTimeFields key={draft.revision} dates={form.selectedDates} onChange={dates=>change('selectedDates',dates)} enabled={form.timesEnabled} onEnabled={value=>change('timesEnabled',value)}
              defaultTime={form.defaultTime} onDefaultTime={value=>change('defaultTime',value)} disabled={locked} />
            {errors.selectedDates && <p className="error" role="alert">{t(errors.selectedDates)}</p>}
          </div>
        </div>
      </ResizableSegment>
      <ActionFeedback action={action} />
      <div className="edit-actions planner-page-actions create-actions">
        <p className="description retention-note">{t('tools.retention')}</p>
        <ClearDraftButton onConfirm={resetDraft} disabled={locked}/>
        <button type="submit" disabled={locked}>{preparing||action.locked?t('common.creating'):t('common.create')}</button>
      </div>
    </CreationForm>}
  </div>;
}
