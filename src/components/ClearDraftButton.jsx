import React,{useRef,useState} from 'react';
import {t} from '../i18n/index.js';
import ConfirmationDialog from './ConfirmationDialog.jsx';
import Button from './Button.jsx';

export default function ClearDraftButton({onConfirm,disabled=false,label='draft.clearAll'}){
  const [open,setOpen]=useState(false),trigger=useRef(null);
  return <>
    <Button ref={trigger} variant="secondary" className="clear-draft" disabled={disabled} aria-haspopup="dialog" onClick={()=>setOpen(true)}>{t(label)}</Button>
    <ConfirmationDialog open={open} title={t('draft.confirmTitle')} blocked={disabled} onCancel={()=>setOpen(false)} restoreFocus={()=>trigger.current}
      onConfirm={()=>{if(!disabled){setOpen(false);onConfirm();}}} confirmLabel={t('draft.clear')} cancelClassName="draft-reset-cancel" confirmClassName="draft-reset-confirm">
      <p>{t('draft.confirmMessage')}</p>
    </ConfirmationDialog>
  </>;
}
