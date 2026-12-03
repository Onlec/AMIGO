import React from 'react';
import {t} from '../i18n/index.js';

export default function ChoiceModeField({value,onChange,disabled=false,id='choice-voting-mode',requireAll=false,onRequireAll,tool='group-vote'}){
  return <div className="choice-mode-settings"><label className="planner-field choice-voting-mode" htmlFor={id}>
    <span className="field-caption">{t('group.votingMode')}</span>
    <select id={id} value={value} disabled={disabled} onChange={event=>onChange(event.target.value)}>
      <option value="standard">{t('group.modeStandard')}</option>
      <option value="yes-no">{t('group.modeYesNo')}</option>
      {tool==='group-vote'&&<option value="multiple">{t('group.modeMultiple')}</option>}
      {tool==='group-vote'&&<option value="single">{t('group.modeSingle')}</option>}
    </select>
  </label>
    {['standard','yes-no'].includes(value)&&<label className="participation-choice choice-require-all"><input type="checkbox" checked={requireAll} disabled={disabled} onChange={event=>onRequireAll(event.target.checked)}/>{t(tool==='planner'?'planner.requireAll':'group.requireAll')}</label>}
  </div>;
}
