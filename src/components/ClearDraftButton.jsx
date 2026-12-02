import React,{useId,useRef} from 'react';
import {t} from '../i18n/index.js';

export default function ClearDraftButton({onConfirm,disabled=false,label='draft.clearAll'}){
  const dialog=useRef(null),heading=useId(),message=useId();
  return <>
    <button type="button" className="btn-secondary clear-draft" disabled={disabled} onClick={()=>dialog.current.showModal()}>{t(label)}</button>
    <dialog ref={dialog} className="draft-confirm" aria-labelledby={heading} aria-describedby={message}>
      <h2 id={heading}>{t('draft.confirmTitle')}</h2><p id={message}>{t('draft.confirmMessage')}</p>
      <div className="edit-actions">
        <button type="button" className="btn-secondary draft-reset-cancel" onClick={()=>dialog.current.close()}>{t('common.cancel')}</button>
        <button type="button" className="btn-danger draft-reset-confirm" disabled={disabled} onClick={()=>{if(!disabled){dialog.current.close();onConfirm();}}}>{t('draft.clear')}</button>
      </div>
    </dialog>
  </>;
}
