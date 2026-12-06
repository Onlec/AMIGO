import React,{useEffect,useState} from 'react';
import {t} from '../i18n/index.js';
import Button from './Button.jsx';

export default function DrawExclusions({people,exclusions,onAdd,onRemove,disabled=false,idPrefix='draw-exclusion'}){
 const [a,setA]=useState(''),[b,setB]=useState('');
 useEffect(()=>{if(a&&!people.some(person=>person.id===a))setA('');if(b&&!people.some(person=>person.id===b))setB('');},[people,a,b]);
 const exists=exclusions.some(pair=>pair.includes(a)&&pair.includes(b));
 return <div className="draw-exclusion-editor"><h3>{t('draw.exclusions')}</h3>
  <div className="draw-exclusion-fields">
   <label className="planner-field"><span className="field-caption">{t('draw.personA')}</span><select id={idPrefix+'-a'} value={a} disabled={disabled} onChange={event=>{setA(event.target.value);if(event.target.value===b)setB('');}}><option value="">{t('draw.chooseName')}</option>{people.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
   <label className="planner-field"><span className="field-caption">{t('draw.personB')}</span><select id={idPrefix+'-b'} value={b} disabled={disabled} onChange={event=>setB(event.target.value)}><option value="">{t('draw.chooseName')}</option>{people.filter(person=>person.id!==a).map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
   <Button variant="secondary" disabled={disabled||!a||!b||a===b||exists} onClick={()=>onAdd(a,b)}>{t('draw.exclude')}</Button>
  </div>
  <ul className="draw-exclusions">{exclusions.map(([left,right])=><li key={[left,right].sort().join(':')}><span>{people.find(person=>person.id===left)?.name} ↔ {people.find(person=>person.id===right)?.name}</span><Button variant="secondary" disabled={disabled} onClick={()=>onRemove(left,right)}>{t('common.remove')}</Button></li>)}</ul>
 </div>;
}
