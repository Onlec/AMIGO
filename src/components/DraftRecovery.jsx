import React from 'react';
import {t} from '../i18n/index.js';
import ClearDraftButton from './ClearDraftButton.jsx';
import ActionFeedback from './ActionFeedback.jsx';

export default function DraftRecovery({draft,onResume,onReset,action}){
  return <section className="draft-recovery" aria-label={t('draft.found')}>
    <h2>{t('draft.found')}</h2>
    {draft.title&&<p className="draft-recovery__title">{draft.title}</p>}
    <div className="edit-actions">
      <button type="button" className="resume-draft" onClick={onResume}>{t('draft.continue')}</button>
      <ClearDraftButton label="draft.startNew" onConfirm={onReset} disabled={action.locked}/>
    </div>
    <ActionFeedback action={action}/>
  </section>;
}
