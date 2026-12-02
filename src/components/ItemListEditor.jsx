import React,{useEffect,useRef,useState} from 'react';
import {t} from '../i18n/index.js';
import PlannerField from './PlannerField.jsx';
import CharacterCount from './CharacterCount.jsx';
import {TEXT_LIMITS,itemTextError} from '../utils/textLimits.js';

const Icon=({name})=><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">{name==='add'?<path d="M12 5v14M5 12h14"/>:name==='edit'?<path d="m15 4 5 5M4 20l5-1L20 8a3.5 3.5 0 0 0-5-5L4 14z"/>:name==='confirm'?<path d="m5 12 4 4L19 6"/>:name==='note'?<path d="M4 6h16M4 12h16M4 18h10"/>:<path d="m6 6 12 12M18 6 6 18"/>}</svg>;

export default function ItemListEditor({items,onChange,disabled=false,invalid=false,kind='choice'}){
  const bring=kind==='bring',prefix=bring?'bring':'group';
  const [label,setLabel]=useState(''),[quantity,setQuantity]=useState(1),[editing,setEditing]=useState(null),[draft,setDraft]=useState(null),[note,setNote]=useState(false),[error,setError]=useState('');
  const root=useRef(null),entryInput=useRef(null),editInput=useRef(null),current=useRef(null);
  const entryDisabled=disabled||Boolean(editing);
  current.current={label,editing};
  const validQuantity=value=>Number.isInteger(Number(value))&&Number(value)>=1&&Number(value)<=999;
  useEffect(()=>{
    const form=root.current.closest('form');
    // The surrounding create/save form must never silently discard unfinished input.
    const guard=event=>{
      if(event.target!==form)return;
      if(!current.current.label.trim()&&!current.current.editing)return;
      event.preventDefault();event.stopPropagation();
      setError(current.current.editing?'items.finishEdit':'items.finishEntry');
      (current.current.editing?editInput:entryInput).current?.focus();
    };
    form?.addEventListener('submit',guard,true);
    return()=>form?.removeEventListener('submit',guard,true);
  },[]);
  function add(){
    if(disabled||!label.trim()||(bring&&!validQuantity(quantity)))return;
    const lengthError=itemTextError({label,description:''});if(lengthError){setError(lengthError);return;}
    onChange([...items,{id:crypto.randomUUID(),label:label.trim(),description:'',...(bring&&{quantity:Number(quantity)})}]);
    setLabel('');setQuantity(1);setError('');entryInput.current?.focus();
  }
  function edit(item){setEditing(item.id);setDraft({...item});setNote(false);setError('');}
  function cancel(){
    const id=editing;
    setEditing(null);setDraft(null);setError('');
    requestAnimationFrame(()=>root.current?.querySelector(`[data-item-id="${id}"] .item-edit`)?.focus({preventScroll:true}));
  }
  function save(){
    if(disabled)return;
    if(!draft.label.trim()||(bring&&!validQuantity(draft.quantity))){setError(bring?'bring.itemInvalid':'group.optionRequired');return;}
    const lengthError=itemTextError(draft,items.find(item=>item.id===editing));if(lengthError){setError(lengthError);return;}
    onChange(items.map(item=>item.id===editing?{...draft,label:draft.label.trim(),description:draft.description.trim(),...(bring&&{quantity:Number(draft.quantity)})}:item));
    cancel();
  }
  function enter(event,callback){
    if(event.key!=='Enter'||event.nativeEvent.isComposing||event.target.tagName!=='INPUT')return;
    event.preventDefault();event.stopPropagation();callback();
  }
  return <div ref={root} className={'choice-fields item-builder'+(bring?' bring-fields':'')}>
    <div className="item-builder__composer">
      <div className={'item-composer'+(bring?' item-composer--quantity':'')} onKeyDown={event=>enter(event,add)}>
        <label className="planner-field" htmlFor={kind+'-entry-label'}><span className="field-caption">{t(bring?'bring.addItem':'group.addOption')}<CharacterCount value={label} limit={TEXT_LIMITS.item}/></span>
          <input ref={entryInput} id={kind+'-entry-label'} value={label} maxLength={TEXT_LIMITS.item} placeholder={t(prefix+'.'+(bring?'itemPlaceholder':'optionPlaceholder'))} disabled={entryDisabled} onChange={event=>{setLabel(event.target.value);setError('');}}/>
        </label>
        {bring&&<PlannerField id="bring-entry-quantity" label={t('bring.quantity')} type="number" min="1" max="999" step="1" value={quantity} disabled={entryDisabled} onChange={event=>{setQuantity(event.target.value);setError('');}}/>}
        <button type="button" className="btn-secondary item-add item-icon-button" disabled={entryDisabled||!label.trim()||(bring&&!validQuantity(quantity))} aria-label={t(bring?'bring.addItem':'group.addOption')} title={t(bring?'bring.addItem':'group.addOption')} onClick={add}><Icon name="add"/></button>
      </div>
      {error&&!editing&&<p role="alert" className="error item-builder__error">{t(error)}</p>}
    </div>
    <div className="item-builder__list">
      <div className="field-caption item-list-heading">{t(bring?'bring.list':'group.list')} <span>{items.length}</span></div>
      {!items.length&&<p className="description item-list-empty">{t('items.empty')}</p>}
      <ol className="item-list" aria-label={t(bring?'bring.list':'group.list')}>
        {items.map((item,index)=><li className={'item-list-row'+(editing===item.id?' item-list-row--editing':'')} data-item-id={item.id} key={item.id}>
          <span className="item-list-number" aria-hidden="true">{String(index+1).padStart(2,'0')}</span>
          {editing===item.id?<div className="item-list-edit" onKeyDown={event=>{if(event.key==='Escape'&&!event.nativeEvent.isComposing){event.preventDefault();event.stopPropagation();cancel();}else enter(event,save);}}>
            <div className={'item-edit-fields'+(bring?' item-edit-fields--quantity':'')}>
              <div className="item-inline-name">
                <label className="item-inline-field"><span className="sr-only">{t(bring?'bring.itemNumber':'group.optionNumber',{number:index+1})}</span><input ref={editInput} autoFocus value={draft.label} maxLength={TEXT_LIMITS.item} disabled={disabled} onChange={event=>{setDraft({...draft,label:event.target.value});setError('');}}/><CharacterCount value={draft.label} limit={TEXT_LIMITS.item}/></label>
                <button type="button" className="text-button item-note" disabled={disabled} title={t(item.description?'items.editNote':'items.addNote')} aria-label={t(item.description?'items.editNote':'items.addNote')} aria-expanded={note} onClick={()=>setNote(value=>!value)}><Icon name="note"/></button>
              </div>
              {bring&&<label className="item-inline-field"><span className="sr-only">{t('bring.quantity')}</span><input id={'bring-quantity-'+item.id} type="number" min="1" max="999" step="1" value={draft.quantity} disabled={disabled} onChange={event=>{setDraft({...draft,quantity:event.target.value});setError('');}}/></label>}
            </div>
            <div className="item-list-actions"><button type="button" className="btn-secondary item-icon-button item-edit-save" disabled={disabled} title={t('common.save')} aria-label={t('common.save')} onClick={save}><Icon name="confirm"/></button><button type="button" className="btn-secondary item-icon-button item-edit-cancel" disabled={disabled} title={t('common.cancel')} aria-label={t('common.cancel')} onClick={cancel}><Icon name="remove"/></button></div>
            {(note||item.description||error)&&<div className="item-inline-extra">
              {note?<PlannerField id={'item-description-'+item.id} label={t('create.descriptionOptional')} multiline rows={2} limit={TEXT_LIMITS.note} value={draft.description} disabled={disabled} onChange={event=>{setDraft({...draft,description:event.target.value});setError('');}}/>
                :item.description&&<p className="description">{item.description}</p>}
              {error&&error!=='items.finishEntry'&&<p className="error item-builder__error" role="alert">{t(error)}</p>}
            </div>}
          </div>:<>
            <div className="item-list-content"><span className="item-list-label">{item.label||t('items.unnamed')}</span>{bring&&<span className="item-list-quantity">× {item.quantity}</span>}
              {item.description&&<p className="description">{item.description}</p>}
              {invalid&&(!item.label.trim()||(bring&&!validQuantity(item.quantity)))&&<p role="alert" className="error">{t(bring?'bring.itemInvalid':'group.optionRequired')}</p>}
            </div>
            <div className="item-list-actions"><button type="button" className="btn-secondary item-edit item-icon-button" disabled={entryDisabled} aria-label={t('items.edit',{item:item.label||t('items.unnamed')})} onClick={()=>edit(item)}><Icon name="edit"/></button>
              <button type="button" className="btn-secondary item-remove item-icon-button" disabled={entryDisabled} aria-label={t(bring?'bring.removeItem':'group.removeOption',{number:index+1})} onClick={()=>{onChange(items.filter(other=>other.id!==item.id));setError('');entryInput.current?.focus();}}><Icon name="remove"/></button></div>
          </>}
        </li>)}
      </ol>
    </div>
  </div>;
}
