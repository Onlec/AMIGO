import React,{useEffect,useId,useRef} from 'react';
import {t} from '../i18n/index.js';
import OrganizerPanelFrame from './OrganizerPanelFrame.jsx';
import ActionFeedback from './ActionFeedback.jsx';

export default function OrganizerEditForm({tool,title,details,settings,notice,children,impact,error,action,blocked=false,confirmation,messages=[],onSubmit,onCancel,participants,anonymityChanged=false}){
  const form=useRef(null),dialog=useRef(null),heading=useId(),description=useId();
  const modal=anonymityChanged&&confirmation.confirmed;
  useEffect(()=>{
    if(modal&&!dialog.current.open)dialog.current.showModal();
    else if(!modal&&dialog.current.open){dialog.current.close();form.current.querySelector('button[type=submit]')?.focus({preventScroll:true});}
  },[modal]);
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
        <button type="submit" disabled={action.locked||blocked}>{t(action.locked?'action.saving':confirmation.confirmed?'common.confirm':'common.save')}</button>
        <button type="button" className="btn-secondary" disabled={action.locked} onClick={confirmation.confirmed?confirmation.clear:onCancel}>{t(confirmation.confirmed?'common.back':'common.cancel')}</button>
      </div>
    </form>
    <dialog ref={dialog} className="draft-confirm anonymity-confirm" aria-labelledby={heading} aria-describedby={description} aria-busy={action.locked||undefined}
      onCancel={event=>{event.preventDefault();if(!action.locked)confirmation.clear();}}>
      <h2 id={heading}>{t('anonymous.confirmChange')}</h2>
      <div id={description}>{messages.map((message,index)=><p key={index}>{message}</p>)}{impact&&<p>{impact}</p>}</div>
      {modal&&<ActionFeedback action={action}/>}
      <div className="edit-actions">
        <button type="button" className="btn-secondary anonymity-cancel" disabled={action.locked} onClick={confirmation.clear}>{t('common.cancel')}</button>
        <button type="button" className="btn-danger anonymity-confirm-save" disabled={action.locked||blocked} onClick={()=>form.current.requestSubmit()}>{t(action.locked?'action.saving':'common.confirm')}</button>
      </div>
    </dialog>
    {participants}
  </OrganizerPanelFrame>;
}
