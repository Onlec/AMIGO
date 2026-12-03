import React from 'react';
import {t} from '../i18n/index.js';
import {voteSaveState} from '../utils/voteSaveState.js';
import SaveFeedback from './SaveFeedback.jsx';
import ActionRecovery from './ActionRecovery.jsx';

const states=['ready','saving','saved','unconfirmed','failed','offline','offlineUnsaved','checking','unavailable','unsaved'];
export default function BringSaveStatus({status={},action}){
  const state=voteSaveState(status);
  const details=status?.error&&!['action.unknown','action.notConfirmed','action.onlineRequired'].includes(status.error.key)?status.error:null;
  return <SaveFeedback state={state} className="bring-save-feedback" statusClassName="bring-save-status" text={t('bring.save.'+state)}
    measureTexts={states.map(value=>t('bring.save.'+value))} error={details}>
    <ActionRecovery action={action}/>
  </SaveFeedback>;
}
