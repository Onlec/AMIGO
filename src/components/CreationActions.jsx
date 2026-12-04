import React from 'react';
import {t} from '../i18n/index.js';
import ClearDraftButton from './ClearDraftButton.jsx';
import Button from './Button.jsx';

export default function CreationActions({disabled,busy,onReset}){
  return <div className="edit-actions planner-page-actions create-actions">
    <p className="description retention-note">{t('tools.retention')}</p>
    <ClearDraftButton onConfirm={onReset} disabled={disabled}/>
    <Button type="submit" disabled={disabled}>{t(busy?'common.creating':'common.create')}</Button>
  </div>;
}
