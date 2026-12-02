import React from 'react';
import {t} from '../i18n/index.js';
import {newBringItem} from '../utils/bring.js';
import PlannerField from './PlannerField.jsx';

export default function BringFields({items,onChange,disabled=false,invalid=false}){
  const update=(id,key,value)=>onChange(items.map(item=>item.id===id?{...item,[key]:value}:item));
  return <div className="choice-fields bring-fields">
    {items.map((item,index)=><div className="choice-editor" key={item.id}>
      <div className="choice-editor__fields">
        <PlannerField id={'bring-item-'+item.id} label={t('bring.itemNumber',{number:index+1})} value={item.label} disabled={disabled} error={invalid&&!item.label.trim()?'bring.itemInvalid':undefined} onChange={e=>update(item.id,'label',e.target.value)}/>
        <div className="bring-item-details">
          <PlannerField id={'bring-quantity-'+item.id} type="number" min="1" max="999" step="1" label={t('bring.quantity')} value={item.quantity} disabled={disabled} onChange={e=>update(item.id,'quantity',e.target.value)}/>
          <PlannerField id={'bring-description-'+item.id} label={t('create.descriptionOptional')} value={item.description} disabled={disabled} onChange={e=>update(item.id,'description',e.target.value)}/>
        </div>
      </div>
      <button type="button" className="btn-danger choice-remove" disabled={disabled} aria-label={t('bring.removeItem',{number:index+1})} onClick={()=>onChange(items.filter(other=>other.id!==item.id))}>×</button>
    </div>)}
    <div className="edit-actions"><button type="button" className="btn-secondary" disabled={disabled} onClick={()=>onChange([...items,newBringItem()])}>{t('bring.addItem')}</button></div>
  </div>;
}
