import React from 'react';
import { t } from '../i18n/index.js';
import CharacterCount from './CharacterCount.jsx';
export default function PlannerField({ id, label, value, onChange, error, help, multiline = false, limit, ...props }) {
  const Input = multiline ? 'textarea' : 'input';
  return <label className="planner-field" htmlFor={id}>
    <span className="field-caption">{label}<CharacterCount value={value} limit={limit}/></span>
    <Input id={id} value={value} onChange={onChange} maxLength={limit} {...props} aria-invalid={Boolean(error) || undefined}
      aria-describedby={error || help ? id + '-help' : undefined} />
    {(error || help) && <span className={'field-help' + (error ? ' error' : '')}>
      {help&&<span className="field-help__measure" aria-hidden="true">{t(help)}</span>}
      <span id={id + '-help'} className="field-help__message" role={error ? 'alert' : undefined}>{t(error || help)}</span>
    </span>}
  </label>;
}
