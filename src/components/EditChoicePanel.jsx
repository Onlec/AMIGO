import {TEXT_LIMITS,textLimitError,itemsTextError} from '../utils/textLimits.js';
import React,{useState} from 'react';
import {t} from '../i18n/index.js';
import {orderedChoices,validChoices,affectedChoiceAnswers} from '../utils/choices.js';
import PlannerField from './PlannerField.jsx';
import ChoiceFields from './ChoiceFields.jsx';
import ChoiceModeField from './ChoiceModeField.jsx';
import AnonymousChoice from './AnonymousChoice.jsx';
import ActionFeedback from './ActionFeedback.jsx';

export default function EditChoicePanel({poll,initiallyParticipating,onSave,onCancel,action}){
  const [original]=useState(poll),[title,setTitle]=useState(poll.title),[description,setDescription]=useState(poll.description);
  const [options,setOptions]=useState(()=>orderedChoices(poll.options)),[participating,setParticipating]=useState(initiallyParticipating);
  const [confirm,setConfirm]=useState(false),[error,setError]=useState('');
  const [anonymous,setAnonymous]=useState(Boolean(poll.anonymous));
  const anonymityChanged=anonymous!==Boolean(original.anonymous);
  const [votingMode,setVotingMode]=useState(poll.votingMode||'standard');
  const [requireAll,setRequireAll]=useState(Boolean(poll.requireAll));
  const modeChanged=votingMode!==(original.votingMode||'standard')||requireAll!==Boolean(original.requireAll);
  const answers=affectedChoiceAnswers(original,options,initiallyParticipating&&!participating);
  const optionsChanged=JSON.stringify(options)!==JSON.stringify(orderedChoices(original.options));
  const locked=action.locked;
  async function submit(event){
    event.preventDefault();if(locked)return;
    if(!title.trim()){setError('validation.titleRequired');document.getElementById('edit-title')?.focus();return;}
    const lengthError=textLimitError(title,'title',original.title)||textLimitError(description,'description',original.description)||itemsTextError(options,original.options);
    if(lengthError){setError(lengthError);return;}
    if(!validChoices(options)){setError(options.length<2?'group.twoOptions':'group.optionRequired');return;}
    if((modeChanged||anonymityChanged||answers>0||(initiallyParticipating&&!participating))&&!confirm){setConfirm(true);return;}
    await onSave({votingMode,requireAll,expectedVotingRevision:original.votingRevision||0,confirmVotingReset:confirm,anonymous,expectedAnonymityRevision:original.anonymityRevision||0,confirmAnonymityReset:confirm,title:title.trim(),description:description.trim(),...(optionsChanged&&{options:options.map(option=>({id:option.id,label:option.label.trim(),description:option.description.trim()}))}),
      ...(participating!==initiallyParticipating&&{participating})});
  }
  return <section className="organizer-panel"><h2>{t('group.edit')}</h2>
    <form className="form choice-edit-form" onSubmit={submit} noValidate aria-busy={locked||undefined}>
      <div className="choice-edit-details">
      <PlannerField id="edit-title" limit={TEXT_LIMITS.title} label={t('common.title')} value={title} disabled={locked} onChange={e=>{setTitle(e.target.value);setError('');setConfirm(false);}}/>
      <PlannerField id="edit-description" limit={TEXT_LIMITS.description} label={t('common.description')} multiline rows={3} value={description} disabled={locked} onChange={e=>{setDescription(e.target.value);setConfirm(false);}}/>
      <label className="participation-choice"><input type="checkbox" checked={participating} disabled={locked} onChange={e=>{setParticipating(e.target.checked);setConfirm(false);}}/>{t('create.participate')}</label>
      <AnonymousChoice checked={anonymous} disabled={locked} onChange={value=>{setAnonymous(value);setConfirm(false);}}/>
      </div>
      <ChoiceModeField id="edit-voting-mode" value={votingMode} requireAll={requireAll} onRequireAll={value=>{setRequireAll(value);setConfirm(false);}} disabled={locked} onChange={value=>{setVotingMode(value);if(!['standard','yes-no'].includes(value))setRequireAll(false);setConfirm(false);}}/>
      {poll.status==='closed'&&<p className="description">{t('group.reopenFirst')}</p>}
      <ChoiceFields options={options} disabled={locked||poll.status==='closed'} invalid={error==='group.optionRequired'} onChange={value=>{setOptions(value);setConfirm(false);setError('');}}/>
      {answers>0&&<p className="description">{t('group.impact',{count:answers})}</p>}
      {confirm&&<p className="description" role="status">{t(anonymityChanged?'anonymous.reset':modeChanged?'group.modeReset':'edit.confirmDestructive')}</p>}
      {error&&error!=='group.optionRequired'&&<p className="error" role="alert">{t(error)}</p>}<ActionFeedback action={action}/>
      <div className="edit-actions"><button type="submit" disabled={locked}>{t(locked?'action.saving':confirm?'common.confirm':'common.save')}</button>
        <button type="button" className="btn-secondary" disabled={locked} onClick={confirm?()=>setConfirm(false):onCancel}>{t(confirm?'common.back':'common.cancel')}</button></div>
    </form>
  </section>;
}
