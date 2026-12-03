import React from 'react';
import {translateMessage} from '../i18n/index.js';

export default function SaveFeedback({state,text,measureTexts,error,className='',statusClassName='',children}){
  return <div className={'save-feedback '+className} data-state={state}>
    <div className="save-feedback__line">
      <div className="save-feedback__measure" aria-hidden="true">{measureTexts.map((value,index)=><span key={index}>{value}</span>)}</div>
      <span className={'save-status '+statusClassName} role="status" aria-live="polite" aria-atomic="true">{text}</span>
    </div>
    {error&&<p className="error" role="alert">{translateMessage(error)}</p>}
    {children}
  </div>;
}
