import React,{useEffect,useId,useRef,useState} from 'react';
import {t} from '../i18n/index.js';
import ActionFeedback from './ActionFeedback.jsx';

export default function OrganizerParticipants({participants,organizerId,onRemove,disabled,tool,action}){
  const [selected,setSelected]=useState(null);
  const dialog=useRef(null),trigger=useRef(null),heading=useId(),message=useId();
  const entries=Object.entries(participants).filter(([id])=>id!==organizerId);
  const person=selected!==organizerId&&participants[selected],open=Boolean(person);
  useEffect(()=>{
    if(open&&!dialog.current.open)dialog.current.showModal();
    else if(!open&&dialog.current.open){
      dialog.current.close();
      (trigger.current?.isConnected?trigger.current:document.getElementById('edit-title'))?.focus({preventScroll:true});
    }
  },[open]);
  return <>{entries.length>0&&<div className="organizer-participants">
    <h3>{t('organizer.participants')}</h3>
    {entries.map(([id,person])=><div className="organizer-participant" key={id}><span>{person.name}</span>
      <button type="button" className="btn-secondary" disabled={disabled} aria-haspopup="dialog" onClick={event=>{trigger.current=event.currentTarget;trigger.current.focus({preventScroll:true});setSelected(id);}}>{t('common.remove')}</button>
    </div>)}
  </div>}
    <dialog ref={dialog} className="draft-confirm organizer-remove-confirm" aria-labelledby={heading} aria-describedby={message} aria-busy={disabled||undefined}
      onCancel={event=>{event.preventDefault();if(!disabled)setSelected(null);}}>
      <h2 id={heading}>{t('organizer.removeParticipantTitle')}</h2>
      <p id={message}>{person&&t(tool==='bring'?'bring.confirmRemoval':'organizer.confirmParticipantRemoval',{name:person.name})}</p>
      {open&&action?.kind==='removeVoter'&&<ActionFeedback action={action}/>}
      <div className="edit-actions">
        <button type="button" className="btn-secondary participant-remove-cancel" disabled={disabled} onClick={()=>setSelected(null)}>{t('common.cancel')}</button>
        <button type="button" className="btn red participant-remove-confirm" disabled={disabled||!person} onClick={()=>onRemove(selected)}>{t(disabled?'action.saving':'common.confirm')}</button>
      </div>
    </dialog>
  </>;
}
