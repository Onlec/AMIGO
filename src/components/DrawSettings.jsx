import React from 'react';
import {t} from '../i18n/index.js';
import PlannerField from './PlannerField.jsx';
export default function DrawSettings({value,onChange,disabled=false,modeLocked=false,showHelp=false}){
 return <div className="draw-settings">
  <label className="planner-field"><span className="field-caption">{t('draw.registration')}</span><select id="draw-mode" value={value.mode} disabled={disabled||modeLocked} onChange={event=>onChange('mode',event.target.value)}><option value="open">{t('draw.openMode')}</option><option value="roster">{t('draw.rosterMode')}</option></select>{showHelp&&<span className="field-help">{t(value.mode==='roster'?'draw.rosterModeHelp':'draw.openModeHelp')}</span>}</label>
  <PlannerField id="draw-budget" label={t('draw.budget')} type="number" min="0" max="100000" step="0.01" value={value.budget??''} disabled={disabled} onChange={event=>onChange('budget',event.target.value)}/>
  <PlannerField id="draw-gift-date" label={t('draw.giftDate')} type="date" value={value.giftDate||''} disabled={disabled} onChange={event=>onChange('giftDate',event.target.value)}/>
 </div>;
}
