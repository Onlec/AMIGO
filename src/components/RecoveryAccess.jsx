import React,{useEffect,useId,useRef,useState} from 'react';
import {t,translateMessage} from '../i18n/index.js';
import {errorMessage} from '../i18n/errors.js';
import {usePlannerAction} from '../data/actions.js';
import {recoveryRequest} from '../data/recovery.js';
import Button from './Button.jsx';
import PlannerField from './PlannerField.jsx';
import CopyButton from './CopyButton.jsx';
import ActionFeedback from './ActionFeedback.jsx';
import useAccessExplanation from './useAccessExplanation.jsx';

export default function RecoveryAccess({pollId,tool,session,name='',onRecovered,disabled=false}){
  const access=useAccessExplanation();
  const [open,setOpen]=useState(false),[loginName,setLoginName]=useState(name),[code,setCode]=useState(''),[password,setPassword]=useState(''),[repeat,setRepeat]=useState('');
  const [savedCode,setSavedCode]=useState(''),[notice,setNotice]=useState(''),[preparing,setPreparing]=useState(false);
  const dialog=useRef(null),trigger=useRef(null),heading=useId(),description=useId();
  const finish=(result,nextCode)=>{
    setOpen(true);setPassword('');setRepeat('');setCode('');
    if(result.expired){setNotice('recovery.expired');return;}
    if(result.session)onRecovered(result.session);
    setSavedCode(nextCode||'');setNotice(nextCode?'':'recovery.codeLost');
  };
  const action=usePlannerAction('recovery:'+pollId,result=>finish(result,null),tool);
  const busy=preparing||action.locked;
  useEffect(()=>{if(action.status==='unknown')setOpen(true);},[action.status]);
  useEffect(()=>{if(savedCode)dialog.current?.querySelector('.recovery-generated-code')?.focus({preventScroll:true});},[savedCode]);
  useEffect(()=>{
    if(open&&!dialog.current.open)dialog.current.showModal();
    else if(!open&&dialog.current.open){dialog.current.close();trigger.current?.focus({preventScroll:true});}
  },[open]);
  function close(){if(busy)return;setOpen(false);setSavedCode('');setCode('');setPassword('');setRepeat('');setNotice('');}
  async function submit(kind){
    if(busy||disabled)return;setNotice('');action.clearError();
    if(!navigator.onLine){setNotice('action.onlineRequired');return;}
    if(!loginName.trim()){setNotice('validation.nameRequired');return;}
    if(kind!=='issue'&&(!password||password!==repeat)){setNotice('recovery.passwordMismatch');return;}
    setPreparing(true);
    try{
      const {body,nextCode}=await recoveryRequest(pollId,tool,{kind,name:loginName,session,code,password});
      await action.run(pollId,'recovery.'+kind,body,result=>finish(result,nextCode));
    }catch(error){setNotice(errorMessage(error));}finally{setPreparing(false);}
  }
  function download(){
    const text=`AMIGO\n${new URL(location.href).origin}${new URL(location.href).pathname}?${new URLSearchParams(location.search).toString()}\n${loginName}\n\n${savedCode}\n`;
    const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'})),link=document.createElement('a');
    link.href=url;link.download='amigo-recovery-'+tool+'-'+pollId+'.txt';link.hidden=true;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <div className="recovery-access">
    {access.dialog}
    <button ref={trigger} type="button" className="text-button recovery-open" disabled={disabled||Boolean(session&&!name)} aria-haspopup="dialog"
      onClick={()=>{setLoginName(name);setOpen(true);}}>{t(session?'recovery.manage':'recovery.forgot')}</button>
    <dialog ref={dialog} className="draft-confirm recovery-dialog" aria-labelledby={heading} aria-describedby={description} aria-busy={busy||undefined}
      onCancel={event=>{event.preventDefault();close();}}>
      <h2 id={heading}>{t(savedCode?'recovery.saveTitle':session?'recovery.manage':'recovery.title')}</h2>
      <p id={description}>{t(savedCode?'recovery.saveHelp':session?'recovery.sessionHelp':'recovery.help')}</p>
      <button type="button" className="text-button access-explanation-open" disabled={busy} onClick={event=>access.show(event.currentTarget)}>{t('accessExplanation.reopen')}</button>
      {savedCode?<>
        <label className="planner-field"><span>{t('recovery.code')}</span><input className="recovery-generated-code" autoComplete="off" spellCheck={false} readOnly value={savedCode} onFocus={event=>event.target.select()}/></label>
        <div className="edit-actions"><CopyButton text={savedCode}/><Button variant="secondary" className="recovery-download" onClick={download}>{t('recovery.download')}</Button></div>
        <Button className="recovery-done" onClick={close}>{t('recovery.done')}</Button>
      </>:<>
        <form className="recovery-form" onSubmit={event=>{event.preventDefault();submit(session?'password':'reset');}} noValidate>
          <PlannerField id={heading+'-name'} label={t('common.name')} value={loginName} disabled={busy||Boolean(session)} autoComplete="username" onChange={event=>setLoginName(event.target.value)}/>
          {!session&&<PlannerField id={heading+'-code'} label={t('recovery.code')} value={code} disabled={busy} autoComplete="off" onChange={event=>setCode(event.target.value)}/>}
          <PlannerField id={heading+'-password'} label={t('recovery.newPassword')} value={password} type="password" autoComplete="new-password" disabled={busy} onChange={event=>setPassword(event.target.value)}/>
          <PlannerField id={heading+'-repeat'} label={t('recovery.repeatPassword')} value={repeat} type="password" autoComplete="new-password" disabled={busy} onChange={event=>setRepeat(event.target.value)}/>
          <div className="edit-actions"><Button variant="secondary" disabled={busy} onClick={close}>{t('common.cancel')}</Button><Button type="submit" disabled={busy||disabled}>{t(busy?'action.saving':'recovery.changePassword')}</Button></div>
        </form>
        {session&&<div className="recovery-code-option"><p>{t('recovery.rotateHelp')}</p><Button variant="secondary" className="recovery-generate" disabled={busy||disabled} onClick={()=>submit('issue')}>{t('recovery.generate')}</Button></div>}
      </>}
      {notice&&<p className="error" role="alert">{typeof notice==='string'?t(notice):translateMessage(notice)}</p>}
      <ActionFeedback action={action}/>
    </dialog>
  </div>;
}
