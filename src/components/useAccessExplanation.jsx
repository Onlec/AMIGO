import React,{useRef,useState} from 'react';
import {t} from '../i18n/index.js';
import {accessExplanationHidden,rememberAccessExplanation} from '../data/accessExplanation.js';
import ConfirmationDialog from './ConfirmationDialog.jsx';

export default function useAccessExplanation(){
  const [open,setOpen]=useState(false),[manual,setManual]=useState(false),[hidden,setHidden]=useState(false);
  const approved=useRef(false),pending=useRef(null),focus=useRef(null);
  function allowSubmit(form){
    if(approved.current||accessExplanationHidden())return true;
    pending.current=form;focus.current=form.querySelector('input[type=password]')||document.activeElement;
    setManual(false);setHidden(false);setOpen(true);return false;
  }
  function show(trigger){
    pending.current=null;focus.current=trigger;setManual(true);setHidden(accessExplanationHidden());setOpen(true);
  }
  function confirm(){
    rememberAccessExplanation(hidden);approved.current=true;setOpen(false);
    const form=pending.current;pending.current=null;
    // Resubmit through current validation; do not retain a password callback.
    if(form?.isConnected)form.requestSubmit();
  }
  const dialog=<ConfirmationDialog open={open} title={t('accessExplanation.title')} destructive={false} className="access-explanation"
    onCancel={()=>{pending.current=null;setOpen(false);}} onConfirm={confirm} restoreFocus={()=>focus.current}
    confirmLabel={t(manual?'accessExplanation.understood':'accessExplanation.continue')} cancelLabel={t(manual?'common.back':'accessExplanation.back')}
    cancelClassName="access-explanation-back" confirmClassName="access-explanation-continue">
    <p>{t('accessExplanation.scope')}</p><p>{t('accessExplanation.keep')}</p>
    <label className="participation-choice"><input type="checkbox" checked={hidden} onChange={event=>setHidden(event.target.checked)}/>{t('accessExplanation.hide')}</label>
  </ConfirmationDialog>;
  return {allowSubmit,show,dialog};
}
