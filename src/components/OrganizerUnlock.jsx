import { t } from '../i18n/index.js';
import React, { forwardRef } from 'react';
import CollapsibleSegment from './CollapsibleSegment.jsx';

const OrganizerUnlock = forwardRef(function OrganizerUnlock({ onEdit, onChooseFinal, onReopen, secondaryAction, disabled=false, finalDateChosen = false, authorized = false, active = true, editing = false, children, overview, actions,tool='planner' }, ref) {
  return (
    <div className="form unlock-form">
      <CollapsibleSegment ref={ref} title={t('organizer.section')} open={active && authorized}>
        {editing ? children : <div className="organizer-controls">
          {overview}
          {finalDateChosen && onReopen && <p className="description">{t(tool==='planner'?'organizer.reopenExplanation':'group.reopenExplanation')}</p>}
          <div className="edit-actions access-actions organizer-actions">
            <button type="button" value="edit" disabled={!authorized||disabled} onClick={onEdit}>{t('common.edit')}</button>
            {onChooseFinal && <button type="button" value="final" className="btn-secondary" disabled={!authorized||disabled} onClick={onChooseFinal}>{t(tool==='planner'?(finalDateChosen?'organizer.changeDate':'organizer.chooseDate'):(finalDateChosen?'group.changeChoice':'group.chooseChoice'))}</button>}
            {secondaryAction&&<button type="button" value={secondaryAction.value} className="btn-secondary" disabled={!authorized||disabled} onClick={secondaryAction.onClick}>{secondaryAction.label}</button>}
            {finalDateChosen && onReopen && <button type="button" value="reopen" className="btn-secondary" disabled={!authorized||disabled} onClick={onReopen}>{t('organizer.reopen')}</button>}
            {actions}
          </div>
        </div>}
      </CollapsibleSegment>
    </div>
  );
});

export default OrganizerUnlock;
