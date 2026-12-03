import React from 'react';
import { t } from '../i18n/index.js';
import CharacterCount from './CharacterCount.jsx';
import FieldCaption from './FieldCaption.jsx';
export default function PlannerField({ id, label, value, onChange, error, help, multiline = false, inlineError=!multiline, limit, ...props }) {
  const Input = multiline ? 'textarea' : 'input';
  const captionError=inlineError&&error;
  const helpError=!captionError&&error;
  const descriptions=[captionError&&id+'-error',(help||helpError)&&id+'-help'].filter(Boolean).join(' ');
  return <label className="planner-field" htmlFor={id}>
    <FieldCaption label={label} labelId={id+'-label'} error={captionError?t(error):null} errorId={id+'-error'}><CharacterCount value={value} limit={limit}/></FieldCaption>
    <Input id={id} value={value} onChange={onChange} maxLength={limit} {...props} aria-invalid={Boolean(error) || undefined}
      aria-labelledby={id+'-label'} aria-describedby={descriptions||undefined} />
    {(helpError || help) && <span className={'field-help' + (helpError ? ' error' : '')}>
      {help&&<span className="field-help__measure" aria-hidden="true">{t(help)}</span>}
      <span id={id + '-help'} className="field-help__message" role={helpError ? 'alert' : undefined}>{t(helpError || help)}</span>
    </span>}
  </label>;
}
