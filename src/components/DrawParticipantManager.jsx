import React,{useState} from 'react';
import {t} from '../i18n/index.js';
import Button from './Button.jsx';
import ConfirmationDialog from './ConfirmationDialog.jsx';
import ActionFeedback from './ActionFeedback.jsx';
export default function DrawParticipantManager({poll,action,onAction}){
 const [entry,setEntry]=useState(''),[selected,setSelected]=useState(null);
 const person=poll.votes[selected?.id];
 return <div className="organizer-participants draw-participant-manager"><h3>{t('organizer.participants')}</h3>
  <form className="draw-add-person" onSubmit={async event=>{event.preventDefault();if(!entry.trim()||action.locked)return;const result=await onAction('addPerson',{id:crypto.randomUUID(),name:entry.trim()});if(result?.accepted)setEntry('');}}>
   <label className="planner-field"><span className="field-caption">{t('draw.addName')}</span><input id="draw-add-person" value={entry} maxLength={60} disabled={action.locked} onChange={event=>setEntry(event.target.value)}/></label><Button type="submit" disabled={action.locked||!entry.trim()}>{t('draw.addName')}</Button>
  </form>
  {Object.entries(poll.votes).filter(([id])=>id!==poll.organizerVoter).map(([id,row])=><div className="organizer-participant" key={id}><span>{row.name}<small className="description">{t(row.claimed?'draw.claimed':'draw.unclaimed')}</small></span><div className="edit-actions">
   {row.claimed&&<Button variant="secondary" disabled={action.locked} onClick={()=>setSelected({id,kind:'releaseClaim'})}>{t('draw.releaseClaim')}</Button>}
   <Button variant="secondary" disabled={action.locked} onClick={()=>setSelected({id,kind:'removeVoter'})}>{t('common.remove')}</Button>
  </div></div>)}
  <ConfirmationDialog open={Boolean(person)} title={t(selected?.kind==='releaseClaim'?'draw.releaseTitle':'organizer.removeParticipantTitle')} busy={action.locked}
   onCancel={()=>setSelected(null)} onConfirm={async()=>{const result=await onAction(selected.kind,{voter:selected.id,confirm:true});if(result?.accepted)setSelected(null);}}
   feedback={<ActionFeedback action={action}/>} restoreFocus={()=>document.getElementById('edit-title')}>
   <p>{t(selected?.kind==='releaseClaim'?'draw.releaseHelp':'draw.removeHelp',{name:person?.name||''})}</p>
  </ConfirmationDialog>
 </div>;
}
