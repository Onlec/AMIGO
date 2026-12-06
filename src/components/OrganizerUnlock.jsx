import { t } from '../i18n/index.js';
import React, { forwardRef } from 'react';
import CollapsibleSegment from './CollapsibleSegment.jsx';

const OrganizerUnlock = forwardRef(function OrganizerUnlock({ onEdit, onChooseFinal, onReopen, secondaryAction, disabled=false, finalDateChosen = false, authorized = false, active = true, editing = false, children, overview,tool='planner' }, ref) {
  return (
    <div className="form unlock-form">
      <CollapsibleSegment ref={ref} title={t('organizer.section')} open={active && authorized}>
        {editing ? children : <>
          <div className="edit-actions access-actions organizer-actions">
            <button type="button" value="edit" disabled={!authorized||disabled} onClick={onEdit}>{t('common.edit')}</button>
            {onChooseFinal && <button type="button" value="final" className="btn-secondary" disabled={!authorized||disabled} onClick={onChooseFinal}>{t(tool==='planner'?(finalDateChosen?'organizer.changeDate':'organizer.chooseDate'):(finalDateChosen?'group.changeChoice':'group.chooseChoice'))}</button>}
            {secondaryAction&&<button type="button" value={secondaryAction.value} className="btn-secondary" disabled={!authorized||disabled} onClick={secondaryAction.onClick}>{secondaryAction.label}</button>}
          </div>
          {finalDateChosen && onReopen && <div className="organizer-reopen">
            <p className="description">{t(tool==='planner'?'organizer.reopenExplanation':'group.reopenExplanation')}</p>
            <button type="button" value="reopen" className="btn-secondary" disabled={!authorized||disabled} onClick={onReopen}>{t('organizer.reopen')}</button>
          </div>}
          {overview}
        </>}
      </CollapsibleSegment>
    </div>
  );
});

export default OrganizerUnlock;
