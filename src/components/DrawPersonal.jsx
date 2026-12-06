import React,{useEffect,useRef,useState} from 'react';
import {t,translateMessage} from '../i18n/index.js';
import {errorMessage} from '../i18n/errors.js';
import {connect,rpc} from '../data/backend.js';
import PlannerField from './PlannerField.jsx';
import Button from './Button.jsx';
import ActionFeedback from './ActionFeedback.jsx';
import SaveFeedback from './SaveFeedback.jsx';

export default function DrawPersonal({pollId,poll,session,onSave,action,disabled}){
 const [personal,setPersonal]=useState(null),[name,setName]=useState(''),[wish,setWish]=useState(''),[revealed,setRevealed]=useState(false),[error,setError]=useState(null),[retry,setRetry]=useState(0);
 const edited=useRef(false),loaded=useRef(false),editingRevision=useRef(null);
 useEffect(()=>{setRevealed(false);},[poll.drawRevision]);
 useEffect(()=>{
  let active=true;
  async function load(){
   if(!navigator.onLine||!session?.voter)return;
   try{await connect();const result=await rpc('amigo_draw_personal',{p:pollId,voter:session.voter,proof:session.proof});
    if(active){setPersonal(result);setError(null);if(!edited.current||!loaded.current){setName(result.displayName);setWish(result.wishlist);loaded.current=true;}}
   }catch(err){if(active){setError(errorMessage(err));setPersonal(null);}}
  }
  load();return()=>{active=false;};
 },[pollId,session?.voter,session?.proof,poll.revision,poll.drawRevision,retry,disabled]);
 if(!session?.voter)return null;
 const dirty=personal&&(name!==personal.displayName||wish!==personal.wishlist),ownAction=action.kind==='savePersonal';
 const state=!navigator.onLine?'offline':ownAction&&action.status==='unknown'?'unconfirmed':ownAction&&action.status==='busy'?'saving':ownAction&&action.error?'failed':dirty?'unsaved':personal?'saved':'ready';
 async function save(event){event.preventDefault();if(!personal||disabled||!name.trim())return;
  const result=await onSave('savePersonal',{voter:session.voter,proof:session.proof,displayName:name.trim(),wishlist:wish,expectedPersonalRevision:editingRevision.current??personal.personalRevision});
  if(result?.accepted){edited.current=false;editingRevision.current=null;setRetry(value=>value+1);}
 }
 return <div className="draw-personal">
  {error&&<div><p className="error" role="alert">{translateMessage(error)}</p><Button variant="secondary" disabled={disabled} onClick={()=>setRetry(value=>value+1)}>{t('action.retry')}</Button></div>}
  {poll.phase==='drawn'&&<div className="draw-reveal"><div className="edit-actions"><Button variant="secondary" className="draw-reveal-button" disabled={disabled||!personal} onClick={()=>setRevealed(value=>!value)} aria-expanded={revealed}>{t(revealed?'draw.hideRecipient':'draw.revealRecipient')}</Button></div>
   {revealed&&!disabled&&personal?.drawRevision===poll.drawRevision&&personal.recipient&&<article className="draw-recipient" aria-live="polite"><span className="lab">{t('draw.youGiveTo')}</span><h2>{personal.recipient.name}</h2><p>{personal.recipient.wishlist||t('draw.noWishlist')}</p></article>}
  </div>}
  {personal&&<form onSubmit={save} className="draw-profile-form" noValidate>
   <PlannerField id="draw-display-name" label={t('draw.displayName')} value={name} limit={60} disabled={disabled||(poll.phase!=='open'&&poll.mode!=='roster')} onChange={event=>{if(!edited.current)editingRevision.current=personal.personalRevision;edited.current=true;setName(event.target.value);}}/>
   <PlannerField id="draw-wishlist" label={t('draw.wishlist')} help="draw.wishlistHelp" multiline rows={4} limit={1000} value={wish} disabled={disabled} onChange={event=>{if(!edited.current)editingRevision.current=personal.personalRevision;edited.current=true;setWish(event.target.value);}}/>
   <div className="edit-actions"><Button type="submit" disabled={disabled||!dirty||!name.trim()}>{t('common.save')}</Button></div>
  </form>}
  <SaveFeedback state={state} text={t('draw.save.'+state)} measureTexts={['offline','unconfirmed','saving','failed','unsaved','saved','ready'].map(value=>t('draw.save.'+value))}/>
  {ownAction&&<ActionFeedback action={action}/>}
  {edited.current&&personal&&(editingRevision.current!==personal.personalRevision||(ownAction&&action.error))&&dirty&&<Button variant="secondary" disabled={disabled} onClick={()=>{edited.current=false;editingRevision.current=null;setRetry(value=>value+1);}}>{t('draw.reloadPersonal')}</Button>}
 </div>;
}
