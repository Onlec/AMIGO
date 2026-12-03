import {editorTextError} from '../utils/textLimits.js';
import React, { useState } from 'react';
import { t } from '../i18n/index.js';
import { formatDay } from '../utils/dates.js';
import { normalizedDates, hasMissingTimes, affectedAnswers } from '../utils/planner.js';
import MonthCalendar from './MonthCalendar.jsx';
import DateTimeFields from './DateTimeFields.jsx';
import ChoiceModeField from './ChoiceModeField.jsx';
import OrganizerEditForm from './OrganizerEditForm.jsx';
import OrganizerEditDetails from './OrganizerEditDetails.jsx';
import useEditConfirmation from './useEditConfirmation.js';

export default function EditPollPanel({ poll, initiallyParticipating=false, onSave, onCancel, action,participants }) {
  const [original]=useState(poll);
  const [title,setTitle]=useState(original.title);
  const [description,setDescription]=useState(original.description);
  const [dates,setDates]=useState(original.dates);
  const [enabled,setEnabled]=useState(original.timesEnabled ?? Object.values(original.dates).some(info=>info.time));
  const [defaultTime,setDefaultTime]=useState(original.defaultTime || '');
  const [participating,setParticipating]=useState(initiallyParticipating);
  const [error,setError]=useState('');
  const [anonymous,setAnonymous]=useState(Boolean(poll.anonymous));
  const anonymityChanged=anonymous!==Boolean(original.anonymous);
  const [votingMode,setVotingMode]=useState(original.votingMode||'standard');
  const [requireAll,setRequireAll]=useState(Boolean(original.requireAll));
  const modeChanged=votingMode!==(original.votingMode||'standard')||requireAll!==Boolean(original.requireAll);
  const locked=action.locked;
  const datesLocked=poll.status==='closed';
  const nextDates=normalizedDates(dates,enabled);
  const removed=Object.keys(original.dates).filter(day=>!dates[day]);
  const added=Object.keys(dates).filter(day=>!original.dates[day]);
  const changed=Object.keys(dates).filter(day=>original.dates[day] && (original.dates[day].time || '')!==nextDates[day].time);
  const dateDirty=removed.length || added.length || changed.length || enabled!==(original.timesEnabled ?? Object.values(original.dates).some(info=>info.time)) || defaultTime!==(original.defaultTime || '');
  const answers=affectedAnswers(poll,removed,changed,initiallyParticipating&&!participating,Object.keys(dates));
  const confirmation=useEditConfirmation({title,description,dates,enabled,defaultTime,participating,anonymous,votingMode,requireAll,answers,revision:poll.anonymityRevision,votingRevision:poll.votingRevision});
  const confirm=confirmation.confirmed;
  const changes={added,removed,anonymous,expectedAnonymityRevision:original.anonymityRevision||0,confirmAnonymityReset:confirm};
  Object.assign(changes,{votingMode,requireAll,expectedVotingRevision:original.votingRevision||0,confirmVotingReset:confirm});
  if (title.trim()!==original.title) changes.title=title.trim();
  if (description.trim()!==original.description) changes.description=description.trim();
  if (participating!==initiallyParticipating) changes.participating=participating;
  if (dateDirty) Object.assign(changes,{timesEnabled:enabled,defaultTime:enabled?defaultTime:'',times:Object.fromEntries(Object.entries(nextDates).map(([day,info])=>[day,info.time]))});
  function updateDates(next) {
    setDates(next);
    setError(current=>current==='validation.oneDate'&&!Object.keys(next).length?current:current==='times.required'&&hasMissingTimes(next,enabled)?current:'');
  }
  function toggle(day) {
    if (datesLocked || locked) return;
    const next={...dates};
    if(next[day])delete next[day];else next[day]={date:day,time:enabled?defaultTime:''};
    updateDates(next);
  }
  async function submit(event) {
    event.preventDefault();
    if(locked)return;
    const detailError=editorTextError(title,description,original);
    if(detailError){setError(detailError);document.getElementById(detailError==='limits.description'?'edit-description':'edit-title')?.focus();return;}
    if(!Object.keys(dates).length)return setError('validation.oneDate');
    if(dateDirty && hasMissingTimes(dates,enabled))return setError('times.required');
    if((dateDirty||modeChanged) && datesLocked)return setError('organizer.reopenForDates');
    if((modeChanged || anonymityChanged || answers>0 || (initiallyParticipating&&!participating)) && !confirm){confirmation.request();return;}
    await onSave(changes);
  }
  const messages=[anonymityChanged&&t('anonymous.reset'),modeChanged&&t('planner.modeReset')].filter(Boolean);
  if(!messages.length)messages.push(t('edit.confirmDestructive'));
  return <OrganizerEditForm tool="planner" title={t('organizer.edit')} action={action} onSubmit={submit} onCancel={onCancel} error={error} confirmation={confirmation} messages={messages} participants={participants} anonymityChanged={anonymityChanged}
    details={<OrganizerEditDetails title={title} description={description} anonymous={anonymous} participating={participating} onTitle={value=>{setTitle(value);setError('');}} onDescription={value=>{setDescription(value);setError('');}} onAnonymous={setAnonymous} onParticipation={setParticipating} disabled={locked} error={error}/>}
    settings={<ChoiceModeField tool="planner" id="edit-voting-mode" value={votingMode} requireAll={requireAll} onRequireAll={setRequireAll} onChange={setVotingMode} disabled={locked||datesLocked}/>}
    notice={datesLocked&&<p className="description">{t('organizer.datesLocked')}</p>}
    impact={(removed.length>0||answers>0||(initiallyParticipating&&!participating))?t('edit.impact',{dates:removed.length,answers})+(initiallyParticipating&&!participating?' '+t('organizer.removeOwnVotes'):''):null}>
      <div className="edit-poll-layout">
      <div className="edit-poll-calendar" role="group" aria-label={t('organizer.possibleDates')}>
        <MonthCalendar disabled={locked||datesLocked} initialMonthFrom={Object.keys(original.dates).sort()[0]} renderDay={(day,number)=><button type="button" disabled={locked||datesLocked}
          aria-label={formatDay(day)} aria-pressed={Boolean(dates[day])} className={'calendar-day-button '+(dates[day]?'is-selected':'')} onClick={()=>toggle(day)}>{number}</button>} />
      </div>
      <div className="edit-poll-times">
      <DateTimeFields dates={dates} onChange={updateDates} enabled={enabled} onEnabled={value=>{setEnabled(value);if(!value)setError(current=>current==='times.required'?'':current);}} defaultTime={defaultTime}
        onDefaultTime={setDefaultTime} disabled={locked||datesLocked} />
      </div>
      </div>
  </OrganizerEditForm>;
}
