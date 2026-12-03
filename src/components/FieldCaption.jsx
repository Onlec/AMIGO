import React from 'react';

export default function FieldCaption({label,labelId,error,errorId,className='field-caption',children}){
  return <span className={className}>
    <span id={labelId} className="field-caption__label">{label}</span>
    {error?<span id={errorId} className="field-caption__error" role="alert">{error}</span>:children}
  </span>;
}
