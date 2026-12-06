import React,{useId,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {t,translateMessage} from '../i18n/index.js';
import {errorMessage} from '../i18n/errors.js';
import {exportParticipation,downloadPersonalData} from '../data/personalData.js';

export default function PersonalDataDownload({pollId,tool,session,disabled=false}){
  const request=useRef(null);
  const dialog=useRef(null),trigger=useRef(null),heading=useId(),description=useId();
  const [footer,setFooter]=useState(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState(null),[downloaded,setDownloaded]=useState(false);
  useLayoutEffect(()=>{
    // Keep access and cancellation tied to this signed-in participant, while
    // presenting the secondary action alongside the other footer links.
    setFooter(document.getElementById('footer-personal-data'));
    dialog.current?.close();
    setBusy(false);setError(null);setDownloaded(false);
    return()=>{request.current?.abort();request.current=null;};
  },[pollId,tool,session]);
  function cancel(){request.current?.abort();request.current=null;setBusy(false);}
  function close(){cancel();dialog.current.close();}
  function restoreFocus(){requestAnimationFrame(()=>{if(!dialog.current?.open)trigger.current?.focus({preventScroll:true});});}
  function open(){setError(null);setDownloaded(false);trigger.current.focus({preventScroll:true});dialog.current.showModal();}
  async function download(){
    if(request.current||disabled)return;
    const controller=new AbortController();request.current=controller;
    setBusy(true);setError(null);setDownloaded(false);
    try{
      const data=await exportParticipation(pollId,tool,session,controller.signal);
      if(controller.signal.aborted)return;
      downloadPersonalData(data,pollId,tool);setDownloaded(true);
    }catch(err){if(!controller.signal.aborted)setError(errorMessage(err));}
    finally{if(request.current===controller){request.current=null;setBusy(false);}}
  }
  if(!footer)return null;
  return createPortal(<div className="personal-data-download">
    <button ref={trigger} type="button" className="footer-data-button" disabled={disabled||busy} onClick={open} aria-haspopup="dialog">{t('dataExport.footerLink')}</button>
    <dialog ref={dialog} className="personal-data-dialog" aria-labelledby={heading} aria-describedby={description} onCancel={cancel} onClose={restoreFocus}>
      <h2 id={heading}>{t(tool==='draw'?'draw.exportTitle':tool==='planner'?'dataExport.plannerTitle':tool==='group-vote'?'dataExport.voteTitle':'dataExport.bringTitle')}</h2>
      <p id={description}>{t('dataExport.description')}</p>
      {downloaded&&<p className="field-help" role="status">{t('dataExport.downloaded')}</p>}
      {error&&<p className="error" role="alert">{translateMessage(error)}</p>}
      <div className="edit-actions">
        <button type="button" className="btn-secondary data-export-cancel" autoFocus onClick={close}>{t(downloaded?'dataExport.close':'common.cancel')}</button>
        <button type="button" className="data-export-confirm" disabled={disabled||busy||downloaded} onClick={download} aria-busy={busy||undefined}>{t(busy?'dataExport.loading':'dataExport.confirm')}</button>
      </div>
    </dialog>
  </div>,footer);
}
