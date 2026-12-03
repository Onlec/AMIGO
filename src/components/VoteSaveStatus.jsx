import React from 'react';
import {t} from '../i18n/index.js';
import {voteSaveState} from '../utils/voteSaveState.js';
import SaveFeedback from './SaveFeedback.jsx';

const states=['ready','saving','saved','unconfirmed','failed','offline','offlineUnsaved','checking','unavailable','required','unsaved'];
export default function VoteSaveStatus({status,requiredRemaining=0,dirty=false,total=0,requiredKey='vote.save.required'}){
  const state=voteSaveState({...status,requiredRemaining,dirty});
  const label=value=>value==='required'?requiredKey:'vote.save.'+value;
  const details=status?.error&&!['vote.connectionRequired','vote.unconfirmed'].includes(status.error.key)?status.error:null;
  return <SaveFeedback state={state} className="vote-save-feedback" statusClassName="voting-save-status" text={t(label(state),{count:requiredRemaining})}
    measureTexts={states.map(value=>t(label(value),{count:total}))} error={details}/>;
}
