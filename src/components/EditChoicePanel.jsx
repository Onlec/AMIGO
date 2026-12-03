import {editorTextError,itemsTextError} from '../utils/textLimits.js';
import React,{useState} from 'react';
import {t} from '../i18n/index.js';
import {orderedChoices,validChoices,affectedChoiceAnswers} from '../utils/choices.js';
import ChoiceFields from './ChoiceFields.jsx';
import ChoiceModeField from './ChoiceModeField.jsx';
import OrganizerEditForm from './OrganizerEditForm.jsx';
import OrganizerEditDetails from './OrganizerEditDetails.jsx';
import useEditConfirmation from './useEditConfirmation.js';

export default function EditChoicePanel({poll,initiallyParticipating,onSave,onCancel,action,participants}){
  const [original]=useState(poll),[title,setTitle]=useState(poll.title),[description,setDescription]=useState(poll.description);
  const [options,setOptions]=useState(()=>orderedChoices(poll.options)),[participating,setParticipating]=useState(initiallyParticipating);
  const [error,setError]=useState('');
  const [anonymous,setAnonymous]=useState(Boolean(poll.anonymous));
  const anonymityChanged=anonymous!==Boolean(original.anonymous);
  const [votingMode,setVotingMode]=useState(poll.votingMode||'standard');
  const [requireAll,setRequireAll]=useState(Boolean(poll.requireAll));
  const modeChanged=votingMode!==(original.votingMode||'standard')||requireAll!==Boolean(original.requireAll);
  const answers=affectedChoiceAnswers(poll,options,initiallyParticipating&&!participating);
  const optionsChanged=JSON.stringify(options)!==JSON.stringify(orderedChoices(original.options));
  const confirmation=useEditConfirmation({title,description,options,participating,anonymous,votingMode,requireAll,answers,revision:poll.anonymityRevision,votingRevision:poll.votingRevision});
  const confirm=confirmation.confirmed;
  const locked=action.locked;
  async function submit(event){
    event.preventDefault();if(locked)return;
    const lengthError=editorTextError(title,description,original)||itemsTextError(options,original.options);
    if(lengthError==='validation.titleRequired')document.getElementById('edit-title')?.focus();
    if(lengthError){setError(lengthError);return;}
    if(!validChoices(options)){setError(options.length<2?'group.twoOptions':'group.optionRequired');return;}
    if((modeChanged||anonymityChanged||answers>0||(initiallyParticipating&&!participating))&&!confirm){confirmation.request();return;}
    await onSave({votingMode,requireAll,expectedVotingRevision:original.votingRevision||0,confirmVotingReset:confirm,anonymous,expectedAnonymityRevision:original.anonymityRevision||0,confirmAnonymityReset:confirm,title:title.trim(),description:description.trim(),...(optionsChanged&&{options:options.map(option=>({id:option.id,label:option.label.trim(),description:option.description.trim()}))}),
      ...(participating!==initiallyParticipating&&{participating})});
  }
  const messages=[anonymityChanged&&t('anonymous.reset'),modeChanged&&t('group.modeReset')].filter(Boolean);
  if(!messages.length)messages.push(t('edit.confirmDestructive'));
  return <OrganizerEditForm tool="group-vote" title={t('group.edit')} action={action} onSubmit={submit} onCancel={onCancel} error={error} confirmation={confirmation} messages={messages} participants={participants} anonymityChanged={anonymityChanged}
    details={<OrganizerEditDetails title={title} description={description} anonymous={anonymous} participating={participating} onTitle={value=>{setTitle(value);setError('');}} onDescription={value=>{setDescription(value);setError('');}} onAnonymous={setAnonymous} onParticipation={setParticipating} disabled={locked} error={error}/>}
    settings={<ChoiceModeField id="edit-voting-mode" value={votingMode} requireAll={requireAll} onRequireAll={setRequireAll} disabled={locked} onChange={value=>{setVotingMode(value);if(!['standard','yes-no'].includes(value))setRequireAll(false);}}/>}
    notice={poll.status==='closed'&&<p className="description">{t('group.reopenFirst')}</p>}
    impact={answers>0?t('group.impact',{count:answers}):null}>
    <ChoiceFields options={options} disabled={locked||poll.status==='closed'} invalid={error==='group.optionRequired'} onChange={value=>{setOptions(value);setError('');}}/>
  </OrganizerEditForm>;
}
