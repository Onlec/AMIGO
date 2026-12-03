import React from 'react';
import {t} from '../i18n/index.js';

export default function ActionRecovery({action}){
  if(action?.status!=='unknown')return null;
  return <div className="edit-actions">
    <button type="button" className="btn-secondary" onClick={action.check}>{t('action.check')}</button>
    {action.retryAllowed&&<button type="button" onClick={action.retry}>{t('action.retry')}</button>}
  </div>;
}
