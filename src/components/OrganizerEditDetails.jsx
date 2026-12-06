import React from 'react';
import {t} from '../i18n/index.js';
import {TEXT_LIMITS} from '../utils/textLimits.js';
import PlannerField from './PlannerField.jsx';
import AnonymousChoice from './AnonymousChoice.jsx';

export default function OrganizerEditDetails({title,description,anonymous,participating,onTitle,onDescription,onAnonymous,onParticipation,disabled,error,allowAnonymous=true,participationLabel=t('create.participate')}){
  return <>
    <PlannerField id="edit-title" limit={TEXT_LIMITS.title} label={t('common.title')} value={title} disabled={disabled}
      error={['validation.titleRequired','limits.title'].includes(error)?error:null} onChange={event=>onTitle(event.target.value)}/>
    <PlannerField id="edit-description" limit={TEXT_LIMITS.description} label={t('common.description')} multiline rows={3} value={description} disabled={disabled}
      error={error==='limits.description'?error:null} onChange={event=>onDescription(event.target.value)}/>
    {onParticipation&&<label className="participation-choice"><input type="checkbox" checked={participating} disabled={disabled} onChange={event=>onParticipation(event.target.checked)}/>{participationLabel}</label>}
    {allowAnonymous&&<AnonymousChoice checked={anonymous} disabled={disabled} onChange={onAnonymous}/>}
  </>;
}
