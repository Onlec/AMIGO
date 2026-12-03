import React,{useState} from 'react';
import {t} from '../i18n/index.js';

export default function OrganizerParticipants({participants,organizerId,onRemove,disabled,tool}){
  const [selected,setSelected]=useState(null);
  const entries=Object.entries(participants).filter(([id])=>id!==organizerId);
  if(!entries.length)return null;
  return <div className="organizer-participants">
    <h3>{t('organizer.participants')}</h3>
    {entries.map(([id,person])=><div className="organizer-participant" key={id}><span>{person.name}</span>
      <button type="button" className="btn-secondary" disabled={disabled} onClick={()=>setSelected(id)}>{t('common.remove')}</button>
    </div>)}
    {participants[selected]&&<div className="organizer-remove-confirm">
      <p role="status">{t(tool==='bring'?'bring.confirmRemoval':'organizer.confirmParticipantRemoval',{name:participants[selected].name})}</p>
      <div className="edit-actions"><button type="button" className="btn-danger" disabled={disabled} onClick={()=>onRemove(selected)}>{t('common.confirm')}</button>
        <button type="button" className="btn-secondary" disabled={disabled} onClick={()=>setSelected(null)}>{t('common.cancel')}</button></div>
    </div>}
  </div>;
}
