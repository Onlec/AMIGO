import React,{useLayoutEffect,useRef,useState} from 'react';
import {t,translateMessage} from '../i18n/index.js';
import {errorMessage} from '../i18n/errors.js';
import {exportParticipation,downloadPersonalData} from '../data/personalData.js';

export default function PersonalDataDownload({pollId,tool,session,disabled=false}){
  const request=useRef(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState(null),[downloaded,setDownloaded]=useState(false);
  useLayoutEffect(()=>{
    setBusy(false);setError(null);setDownloaded(false);
    return()=>{request.current?.abort();request.current=null;};
  },[pollId,tool,session]);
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
  return <div className="personal-data-download">
    <button type="button" className="text-button" disabled={disabled||busy} onClick={download} aria-busy={busy||undefined}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></svg>
      {t(busy?'dataExport.loading':'dataExport.button')}
    </button>
    {downloaded&&<span className="field-help" role="status">{t('dataExport.downloaded')}</span>}
    {error&&<p className="error" role="alert">{translateMessage(error)}</p>}
  </div>;
}
