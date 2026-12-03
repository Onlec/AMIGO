import React from 'react';
import {t,translateMessage} from '../i18n/index.js';
import {voteSaveState} from '../utils/voteSaveState.js';

const states=['ready','saving','saved','unconfirmed','failed','offline','offlineUnsaved','checking','unavailable','required','unsaved'];
export default function VoteSaveStatus({status,requiredRemaining=0,dirty=false,total=0}){
  const state=voteSaveState({...status,requiredRemaining,dirty});
  const details=status?.error&&!['vote.connectionRequired','vote.unconfirmed'].includes(status.error.key)?status.error:null;
  return <div className="vote-save-feedback" data-state={state}>
    <div className="vote-save-feedback__line">
      <div className="vote-save-feedback__measure" aria-hidden="true">{states.map(value=><span key={value}>{t('vote.save.'+value,{count:total})}</span>)}</div>
      <span className="voting-save-status" role="status" aria-live="polite" aria-atomic="true">{t('vote.save.'+state,{count:requiredRemaining})}</span>
    </div>
    {details&&<p className="error" role="alert">{translateMessage(details)}</p>}
  </div>;
}
