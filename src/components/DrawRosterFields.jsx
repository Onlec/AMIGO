import React,{useState} from 'react';
import {t} from '../i18n/index.js';
import Button from './Button.jsx';
export default function DrawRosterFields({names,onChange,disabled,max=99}){
 const [entry,setEntry]=useState('');
 function add(){if(!entry.trim()||disabled||names.length>=max)return;onChange([...names,{id:crypto.randomUUID(),label:entry.trim()}]);setEntry('');}
 return <div className="item-builder draw-roster-fields"><div className="item-builder__composer"><div className="item-composer" onKeyDown={event=>{if(event.key==='Enter'&&!event.nativeEvent.isComposing){event.preventDefault();event.stopPropagation();add();}}}>
  <label className="planner-field"><span className="field-caption">{t('draw.addName')}</span><input id="draw-name-entry" value={entry} maxLength={60} disabled={disabled} onChange={event=>setEntry(event.target.value)}/></label>
  <Button iconOnly variant="secondary" className="item-add" disabled={disabled||!entry.trim()||names.length>=max} aria-label={t('draw.addName')} onClick={add}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></Button>
 </div><p className="field-help">{t('draw.rosterHelp')}</p></div><div className="item-builder__list"><ul className="item-list">{names.map((person,index)=><li className="item-list-row" key={person.id}><span className="item-list-number">{String(index+1).padStart(2,'0')}</span><span className="item-list-content">{person.label}</span><Button variant="secondary" iconOnly className="item-icon-button" disabled={disabled} aria-label={t('draw.removeName',{name:person.label})} onClick={()=>onChange(names.filter(row=>row.id!==person.id))}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></Button></li>)}</ul></div></div>;
}
