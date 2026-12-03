import React from 'react';
import {t} from '../i18n/index.js';
import OrganizerPanelFrame from './OrganizerPanelFrame.jsx';
import ActionFeedback from './ActionFeedback.jsx';

export default function OrganizerEditForm({tool,title,details,settings,notice,children,impact,error,action,blocked=false,confirmation,messages=[],onSubmit,onCancel,participants}){
  const fieldError=['validation.titleRequired','limits.title','limits.description','group.optionRequired'].includes(error);
  return <OrganizerPanelFrame title={title}>
    <form className={'form organizer-edit-form organizer-edit-form--'+tool+(tool==='planner'?'':' choice-edit-form')} onSubmit={onSubmit} noValidate aria-busy={action.locked||undefined}>
      <div className={'organizer-edit-details '+(tool==='planner'?'edit-poll-details planner-fields':'choice-edit-details')}>{details}</div>
      {settings&&<div className="organizer-edit-settings">{settings}</div>}
      {notice}
      <div className="organizer-edit-content">{children}</div>
      {impact&&<p className="description organizer-edit-impact">{impact}</p>}
      {error&&!fieldError&&<p className="error" role="alert">{t(error)}</p>}
      <ActionFeedback action={action}/>
      {confirmation.confirmed&&<div className="organizer-edit-confirmation" role="status">{messages.map((message,index)=><p className="description" key={index}>{message}</p>)}</div>}
      <div className="edit-actions organizer-edit-actions">
        <button type="submit" disabled={action.locked||blocked}>{t(action.locked?'action.saving':confirmation.confirmed?'common.confirm':'common.save')}</button>
        <button type="button" className="btn-secondary" disabled={action.locked} onClick={confirmation.confirmed?confirmation.clear:onCancel}>{t(confirmation.confirmed?'common.back':'common.cancel')}</button>
      </div>
    </form>
    {participants}
  </OrganizerPanelFrame>;
}
