import React,{useEffect,useId,useRef} from 'react';
import {t} from '../i18n/index.js';
import Button from './Button.jsx';

export default function ConfirmationDialog({open,title,children,onConfirm,onCancel,restoreFocus,busy=false,blocked=false,feedback,
  confirmLabel=t('common.confirm'),cancelLabel=t('common.cancel'),destructive=true,className='',cancelClassName='',confirmClassName=''}){
  const dialog=useRef(null),heading=useId(),description=useId();
  const restore=useRef(restoreFocus);restore.current=restoreFocus;
  useEffect(()=>{
    const node=dialog.current;
    if(open&&!node.open)node.showModal();
    else if(!open&&node.open){node.close();restore.current?.()?.focus({preventScroll:true});}
  },[open]);
  return <dialog ref={dialog} className={'draft-confirm confirmation-dialog '+className} aria-labelledby={heading} aria-describedby={description}
    aria-busy={busy||undefined} onCancel={event=>{event.preventDefault();if(!busy)onCancel();}}>
    <h2 id={heading}>{title}</h2><div id={description}>{children}</div>
    {open&&feedback}
    <div className="edit-actions">
      <Button variant="secondary" className={cancelClassName} disabled={busy} onClick={onCancel}>{cancelLabel}</Button>
      <Button variant={destructive?'danger':'primary'} className={confirmClassName} disabled={busy||blocked} onClick={onConfirm}>{busy?t('action.saving'):confirmLabel}</Button>
    </div>
  </dialog>;
}
