import React from 'react';
import {t} from '../i18n/index.js';

export default function AnonymousChoice({checked,onChange,disabled=false}){
  return <div className="anonymous-choice">
    <label className="participation-choice"><input type="checkbox" checked={Boolean(checked)} disabled={disabled} onChange={event=>onChange(event.target.checked)}/>{t('anonymous.label')}</label>
    {checked&&<p className="field-help">{t('anonymous.help')}</p>}
  </div>;
}
