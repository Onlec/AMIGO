import {editorTextError,itemsTextError} from '../utils/textLimits.js';
import React,{useState} from 'react';
import {t} from '../i18n/index.js';
import {orderedItems,validBringItems,claimedAmount} from '../utils/bring.js';
import BringFields from './BringFields.jsx';
import OrganizerEditForm from './OrganizerEditForm.jsx';
import OrganizerEditDetails from './OrganizerEditDetails.jsx';
import useEditConfirmation from './useEditConfirmation.js';

export default function EditBringPanel({poll,action,onSave,onCancel,participants}){
  const [original]=useState(poll),[title,setTitle]=useState(poll.title),[description,setDescription]=useState(poll.description),[items,setItems]=useState(()=>orderedItems(poll.items));
  const [error,setError]=useState('');
  const [anonymous,setAnonymous]=useState(Boolean(poll.anonymous));
  const anonymityChanged=anonymous!==Boolean(original.anonymous);
  const stale=poll.revision!==original.revision;
  const removed=orderedItems(poll.items).filter(item=>!items.some(next=>next.id===item.id&&next.label.trim()===item.label&&next.description.trim()===item.description)).reduce((count,item)=>count+claimedAmount(poll.claims,item.id),0);
  const confirmation=useEditConfirmation({title,description,items,anonymous,removed,revision:poll.revision,anonymityRevision:poll.anonymityRevision});
  const confirmed=confirmation.confirmed;
  async function submit(event){
    event.preventDefault();if(action.locked||stale)return;
    const lengthError=editorTextError(title,description,original)||itemsTextError(items,original.items);
    if(lengthError==='validation.titleRequired')document.getElementById('edit-title')?.focus();
    if(lengthError)return setError(lengthError);
    if(!validBringItems(items))return setError(items.length?'bring.itemInvalid':'bring.itemsRequired');
    if(items.some(item=>item.label.trim()===poll.items[item.id]?.label&&item.description.trim()===poll.items[item.id]?.description&&Number(item.quantity)<claimedAmount(poll.claims,item.id)))return setError('bring.quantityBelowClaims');
    if((removed>0||anonymityChanged)&&!confirmed){confirmation.request();return;}
    await onSave({anonymous,expectedAnonymityRevision:original.anonymityRevision||0,confirmAnonymityReset:confirmed,title:title.trim(),description:description.trim(),expectedRevision:original.revision,removedQuantity:removed,confirmRemoval:confirmed,items:items.map(item=>({...item,label:item.label.trim(),description:item.description.trim(),quantity:Number(item.quantity)}))});
  }
  return <OrganizerEditForm tool="bring" title={t('bring.edit')} action={action} blocked={stale} onSubmit={submit} onCancel={onCancel} error={error} confirmation={confirmation} anonymityChanged={anonymityChanged}
    messages={[t(anonymityChanged?'anonymous.reset':'edit.confirmDestructive')]} participants={participants}
    details={<OrganizerEditDetails title={title} description={description} anonymous={anonymous} onTitle={value=>{setTitle(value);setError('');}} onDescription={value=>{setDescription(value);setError('');}} onAnonymous={setAnonymous} disabled={action.locked} error={error}/>}
    notice={stale&&<p role="status" className="description">{t('bring.editChanged')}</p>}
    impact={removed>0?t('bring.removeImpact',{count:removed}):null}>
    <BringFields items={items} disabled={action.locked} invalid={Boolean(error)} onChange={value=>{setItems(value);setError('');}}/>
  </OrganizerEditForm>;
}
