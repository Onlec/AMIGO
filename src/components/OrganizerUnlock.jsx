import { t } from '../i18n/index.js';
import React, { forwardRef } from 'react';
import CollapsibleSegment from './CollapsibleSegment.jsx';

const OrganizerUnlock = forwardRef(function OrganizerUnlock({ onEdit, onChooseFinal, onReopen, finalDateChosen = false, authorized = false, active = true, editing = false, children, tool='planner' }, ref) {
  return (
    <div className="form unlock-form">
      <CollapsibleSegment ref={ref} title={t('organizer.section')} open={active && authorized}>
        {editing ? children : <>
          <div className="edit-actions access-actions organizer-actions">
            <button type="button" value="edit" disabled={!authorized} onClick={onEdit}>{t('common.edit')}</button>
            {onChooseFinal && <button type="button" value="final" className="btn-secondary" disabled={!authorized} onClick={onChooseFinal}>{t(tool==='planner'?(finalDateChosen?'organizer.changeDate':'organizer.chooseDate'):(finalDateChosen?'group.changeChoice':'group.chooseChoice'))}</button>}
          </div>
          {finalDateChosen && onReopen && <div className="organizer-reopen">
            <p className="description">{t(tool==='planner'?'organizer.reopenExplanation':'group.reopenExplanation')}</p>
            <button type="button" value="reopen" className="btn-secondary" disabled={!authorized} onClick={onReopen}>{t('organizer.reopen')}</button>
          </div>}
        </>}
      </CollapsibleSegment>
    </div>
  );
});

export default OrganizerUnlock;
