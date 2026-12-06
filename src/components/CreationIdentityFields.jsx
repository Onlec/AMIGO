import React from 'react';
import {t} from '../i18n/index.js';
import {TEXT_LIMITS} from '../utils/textLimits.js';
import ResizableSegment from './ResizableSegment.jsx';
import PlannerField from './PlannerField.jsx';
import AnonymousChoice from './AnonymousChoice.jsx';

export default function CreationIdentityFields({tool='planner',form,password,errors,disabled,onChange,onPasswordChange,onError,allowAnonymous=true}){
  const required=(key,value,error)=>{if(key==='password'?!value:!value.trim())onError(key,error);};
  return <>
    <ResizableSegment className="create-planner-settings" disabled={disabled} title={t('create.settings')}><div className="planner-fields">
      <PlannerField id="create-title" limit={TEXT_LIMITS.title} label={t('common.title')} value={form.title} error={errors.title}
        onChange={event=>onChange('title',event.target.value)} onBlur={()=>required('title',form.title,'validation.titleRequired')} placeholder={tool==='planner'?t('create.exampleTitle'):undefined}/>
      <PlannerField id="create-description" limit={TEXT_LIMITS.description} label={t('create.descriptionOptional')} multiline rows={3} value={form.description} error={errors.description} onChange={event=>onChange('description',event.target.value)}/>
      {allowAnonymous&&<AnonymousChoice checked={form.anonymous} onChange={value=>onChange('anonymous',value)}/>}
    </div></ResizableSegment>
    <ResizableSegment className="create-planner-organizer" disabled={disabled} title={t('create.organizer')}><div className="planner-fields">
      <PlannerField id="create-name" limit={TEXT_LIMITS.name} label={t('common.name')} autoComplete="username" value={form.organizerName} error={errors.organizerName}
        onChange={event=>onChange('organizerName',event.target.value)} onBlur={()=>required('organizerName',form.organizerName,'validation.organizerRequired')}/>
      <PlannerField id="create-password" label={t('common.password')} type="password" autoComplete="new-password" value={password} error={errors.password}
        help={tool==='draw'?'draw.passwordHelp':tool==='bring'?'bring.passwordHelp':tool==='group-vote'?'group.passwordHelp':'login.organizerHelp'}
        onChange={event=>{onPasswordChange(event.target.value);onError('password','');}} onBlur={()=>required('password',password,'validation.organizerPassword')}/>
      {tool!=='bring'&&<label className="participation-choice"><input type="checkbox" checked={form.participating} onChange={event=>onChange('participating',event.target.checked)}/>{t(tool==='draw'?'draw.participate':'create.participate')}</label>}
    </div></ResizableSegment>
  </>;
}
