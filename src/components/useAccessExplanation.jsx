import React,{useId,useRef,useState} from 'react';
import {t} from '../i18n/index.js';
import ConfirmationDialog from './ConfirmationDialog.jsx';

export default function useAccessExplanation(){
  const [open,setOpen]=useState(false),[manual,setManual]=useState(false),[summary,setSummary]=useState(null),[visible,setVisible]=useState(false);
  const approved=useRef(null),pending=useRef(null),focus=useRef(null),passwordId=useId();
  function allowSubmit(form,details){
    const signature=JSON.stringify([details.name,details.password]);
    if(approved.current===signature){approved.current=null;return true;}
    approved.current=null;
    pending.current=form;focus.current=form.querySelector('input[type=password]')||document.activeElement;
    setSummary(details);setManual(false);setVisible(false);setOpen(true);return false;
  }
  function show(trigger){
    pending.current=null;approved.current=null;focus.current=trigger;setSummary(null);setVisible(false);setManual(true);setOpen(true);
  }
  function confirm(){
    approved.current=manual?null:JSON.stringify([summary.name,summary.password]);setOpen(false);setSummary(null);setVisible(false);
    const form=pending.current;pending.current=null;
    // Resubmit through current validation; do not retain a password callback.
    if(form?.isConnected)form.requestSubmit();
  }
  const dialog=<ConfirmationDialog open={open} title={t('accessExplanation.title')} destructive={false} className="access-explanation"
    onCancel={()=>{pending.current=null;approved.current=null;setSummary(null);setVisible(false);setOpen(false);}} onConfirm={confirm} restoreFocus={()=>focus.current}
    confirmLabel={t(manual?'accessExplanation.understood':summary?.creating?'accessExplanation.create':'accessExplanation.continue')} cancelLabel={t(manual?'common.back':'accessExplanation.back')}
    cancelClassName="access-explanation-back" confirmClassName="access-explanation-continue">
    {!manual&&summary&&<div className="access-summary">
      <div><span className="lab">{t('accessExplanation.name')}</span><strong className="access-summary-name">{summary.name}</strong></div>
      <label htmlFor={passwordId}><span className="lab">{t('common.password')}</span><div className="access-summary-password"><input id={passwordId} readOnly autoComplete="off" type={visible?'text':'password'} value={summary.password}/><button type="button" className="btn-secondary" aria-controls={passwordId} aria-pressed={visible} onClick={()=>setVisible(value=>!value)}>{t(visible?'accessExplanation.hidePassword':'accessExplanation.showPassword')}</button></div></label>
    </div>}
    <p>{t('accessExplanation.scope')}</p><p>{t('accessExplanation.keep')}</p>
  </ConfirmationDialog>;
  return {allowSubmit,show,dialog};
}
