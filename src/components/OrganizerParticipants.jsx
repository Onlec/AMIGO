import React,{useRef,useState} from 'react';
import {t} from '../i18n/index.js';
import ActionFeedback from './ActionFeedback.jsx';
import ConfirmationDialog from './ConfirmationDialog.jsx';
import Button from './Button.jsx';

export default function OrganizerParticipants({participants,organizerId,onRemove,disabled,tool,action}){
  const [selected,setSelected]=useState(null);
  const trigger=useRef(null);
  const entries=Object.entries(participants).filter(([id])=>id!==organizerId);
  const person=selected!==organizerId&&participants[selected],open=Boolean(person);
  return <>{entries.length>0&&<div className="organizer-participants">
    <h3>{t('organizer.participants')}</h3>
    {entries.map(([id,person])=><div className="organizer-participant" key={id}><span>{person.name}</span>
      <Button variant="secondary" disabled={disabled} aria-haspopup="dialog" onClick={event=>{trigger.current=event.currentTarget;trigger.current.focus({preventScroll:true});setSelected(id);}}>{t('common.remove')}</Button>
    </div>)}
  </div>}
    <ConfirmationDialog open={open} title={t('organizer.removeParticipantTitle')} className="organizer-remove-confirm" busy={disabled} blocked={!person}
      onCancel={()=>setSelected(null)} onConfirm={()=>onRemove(selected)} restoreFocus={()=>trigger.current?.isConnected?trigger.current:document.getElementById('edit-title')}
      feedback={action?.kind==='removeVoter'&&<ActionFeedback action={action}/>} cancelClassName="participant-remove-cancel" confirmClassName="participant-remove-confirm">
      <p>{person&&t(tool==='bring'?'bring.confirmRemoval':'organizer.confirmParticipantRemoval',{name:person.name})}</p>
    </ConfirmationDialog>
  </>;
}
