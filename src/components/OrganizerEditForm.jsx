import React,{useRef} from 'react';
import {t} from '../i18n/index.js';
import OrganizerPanelFrame from './OrganizerPanelFrame.jsx';
import ActionFeedback from './ActionFeedback.jsx';
import ConfirmationDialog from './ConfirmationDialog.jsx';
import Button from './Button.jsx';

export default function OrganizerEditForm({tool,title,details,settings,notice,children,impact,error,action,blocked=false,confirmation,messages=[],onSubmit,onCancel,participants,anonymityChanged=false}){
  const form=useRef(null);
  const modal=anonymityChanged&&confirmation.confirmed;
  const fieldError=['validation.titleRequired','limits.title','limits.description','group.optionRequired'].includes(error);
  return <OrganizerPanelFrame title={title}>
    <form ref={form} className={'form organizer-edit-form organizer-edit-form--'+tool+(tool==='planner'?'':' choice-edit-form')} onSubmit={onSubmit} noValidate aria-busy={action.locked||undefined}>
      <div className={'organizer-edit-details '+(tool==='planner'?'edit-poll-details planner-fields':'choice-edit-details')}>{details}</div>
      {settings&&<div className="organizer-edit-settings">{settings}</div>}
      {notice}
      <div className="organizer-edit-content">{children}</div>
      {impact&&<p className="description organizer-edit-impact">{impact}</p>}
      {error&&!fieldError&&<p className="error" role="alert">{t(error)}</p>}
      {!modal&&<ActionFeedback action={action}/>}
      {confirmation.confirmed&&!anonymityChanged&&<div className="organizer-edit-confirmation" role="status">{messages.map((message,index)=><p className="description" key={index}>{message}</p>)}</div>}
      <div className="edit-actions organizer-edit-actions">
        <Button type="submit" disabled={action.locked||blocked}>{t(action.locked?'action.saving':confirmation.confirmed?'common.confirm':'common.save')}</Button>
        <Button variant="secondary" disabled={action.locked} onClick={confirmation.confirmed?confirmation.clear:onCancel}>{t(confirmation.confirmed?'common.back':'common.cancel')}</Button>
      </div>
    </form>
    <ConfirmationDialog open={modal} title={t('anonymous.confirmChange')} className="anonymity-confirm" busy={action.locked} blocked={blocked}
      onCancel={confirmation.clear} onConfirm={()=>form.current.requestSubmit()} restoreFocus={()=>form.current?.querySelector('button[type=submit]')}
      feedback={<ActionFeedback action={action}/>} cancelClassName="anonymity-cancel" confirmClassName="anonymity-confirm-save">
      {messages.map((message,index)=><p key={index}>{message}</p>)}{impact&&<p>{impact}</p>}
    </ConfirmationDialog>
    {participants}
  </OrganizerPanelFrame>;
}
