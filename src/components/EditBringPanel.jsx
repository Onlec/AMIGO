import {TEXT_LIMITS,textLimitError,itemsTextError} from '../utils/textLimits.js';
import React,{useState} from 'react';
import {t} from '../i18n/index.js';
import {orderedItems,validBringItems,claimedAmount} from '../utils/bring.js';
import PlannerField from './PlannerField.jsx';
import BringFields from './BringFields.jsx';
import ActionFeedback from './ActionFeedback.jsx';

export default function EditBringPanel({poll,action,onSave,onCancel}){
  const [original]=useState(poll),[title,setTitle]=useState(poll.title),[description,setDescription]=useState(poll.description),[items,setItems]=useState(()=>orderedItems(poll.items));
  const [error,setError]=useState(''),[confirmed,setConfirmed]=useState(null);
  const stale=poll.revision!==original.revision;
  const removed=orderedItems(poll.items).filter(item=>!items.some(next=>next.id===item.id&&next.label.trim()===item.label&&next.description.trim()===item.description)).reduce((count,item)=>count+claimedAmount(poll.claims,item.id),0);
  async function submit(event){
    event.preventDefault();if(action.locked||stale)return;
    if(!title.trim())return setError('validation.titleRequired');
    const lengthError=textLimitError(title,'title',original.title)||textLimitError(description,'description',original.description)||itemsTextError(items,original.items);
    if(lengthError)return setError(lengthError);
    if(!validBringItems(items))return setError(items.length?'bring.itemInvalid':'bring.itemsRequired');
    if(items.some(item=>item.label.trim()===poll.items[item.id]?.label&&item.description.trim()===poll.items[item.id]?.description&&Number(item.quantity)<claimedAmount(poll.claims,item.id)))return setError('bring.quantityBelowClaims');
    if(removed>0&&confirmed!==removed){setConfirmed(removed);return;}
    await onSave({title:title.trim(),description:description.trim(),expectedRevision:original.revision,removedQuantity:removed,confirmRemoval:confirmed===removed,items:items.map(item=>({...item,label:item.label.trim(),description:item.description.trim(),quantity:Number(item.quantity)}))});
  }
  return <section className="organizer-panel"><h2>{t('bring.edit')}</h2><form className="form choice-edit-form" onSubmit={submit} noValidate aria-busy={action.locked||undefined}>
    <div className="choice-edit-details">
      <PlannerField id="edit-title" limit={TEXT_LIMITS.title} label={t('common.title')} value={title} disabled={action.locked} onChange={e=>setTitle(e.target.value)}/>
      <PlannerField id="edit-description" limit={TEXT_LIMITS.description} label={t('common.description')} multiline rows={3} value={description} disabled={action.locked} onChange={e=>setDescription(e.target.value)}/>
    </div>
    <BringFields items={items} disabled={action.locked} invalid={Boolean(error)} onChange={value=>{setItems(value);setConfirmed(null);setError('');}}/>
    {confirmed&&<p role="status" className="description">{t('bring.removeImpact',{count:removed})}</p>}
    {stale&&<p role="status" className="description">{t('bring.editChanged')}</p>}
    {error&&<p role="alert" className="error">{t(error)}</p>}<ActionFeedback action={action}/>
    <div className="edit-actions"><button type="submit" disabled={action.locked||stale}>{t(action.locked?'action.saving':confirmed?'common.confirm':'common.save')}</button><button type="button" className="btn-secondary" disabled={action.locked} onClick={confirmed?()=>setConfirmed(null):onCancel}>{t(confirmed?'common.back':'common.cancel')}</button></div>
  </form></section>;
}
