import React from 'react';
import { t } from '../i18n/index.js';
import PlannerField from './PlannerField.jsx';

export const newChoice=()=>({id:crypto.randomUUID(),label:'',description:''});
export default function ChoiceFields({options,onChange,disabled=false,invalid=false}){
  function update(id,key,value){onChange(options.map(option=>option.id===id?{...option,[key]:value}:option));}
  return <div className="choice-fields">
    {options.map((option,index)=><div className="choice-editor" key={option.id}>
      <div className="choice-editor__fields">
        <PlannerField id={'choice-'+option.id} label={t('group.optionNumber',{number:index+1})} value={option.label} disabled={disabled} error={invalid&&!option.label.trim()?'group.optionRequired':undefined} onChange={e=>update(option.id,'label',e.target.value)} />
        <PlannerField id={'choice-description-'+option.id} label={t('group.optionDescription')} value={option.description} disabled={disabled} onChange={e=>update(option.id,'description',e.target.value)} />
      </div>
      <button type="button" className="btn-danger choice-remove" disabled={disabled} onClick={()=>onChange(options.filter(item=>item.id!==option.id))} aria-label={t('group.removeOption',{number:index+1})}>×</button>
    </div>)}
    <div className="edit-actions"><button type="button" className="btn-secondary" disabled={disabled} onClick={()=>onChange([...options,newChoice()])}>{t('group.addOption')}</button></div>
  </div>;
}
