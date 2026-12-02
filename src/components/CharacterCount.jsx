import React from 'react';
import {t} from '../i18n/index.js';

export default function CharacterCount({value,limit}){
  if(!limit)return null;
  const count=String(value??'').length,visible=count>=Math.ceil(limit*.8);
  return <span className="character-count" data-visible={visible} data-over={count>limit} aria-hidden={!visible}
    aria-label={visible?t('limits.counter',{count,limit}):undefined}
    style={{minInlineSize:(String(Math.max(count,limit)).length+String(limit).length+3)+'ch'}}>{count} / {limit}</span>;
}
