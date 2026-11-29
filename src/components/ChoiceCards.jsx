import React from 'react';
import { t } from '../i18n/index.js';
import { orderedChoices } from '../utils/choices.js';
import { VOTE_ICONS, voteLabel } from '../utils/votes.js';
import SegmentedControl from './SegmentedControl.jsx';

export function ChoiceList({options,order,renderAction,renderSummary}){
  return <ul className="date-cards choice-cards">{(order||orderedChoices(options)).map(option=><li className="date-card choice-card" key={option.id}>
    <div className="choice-card__content"><div className="choice-card__heading"><strong>{option.label}</strong>{renderSummary?.(option)}</div>
      {option.description&&<p className="description">{option.description}</p>}</div>
    <div className="choice-card__action">{renderAction?.(option)}</div>
  </li>)}</ul>;
}
export default function ChoiceCards({dates:options,myVotes,onVote,disabled,feedback,remaining,complete}){
  return <>
    <ul className="vote-legend" aria-label={t('vote.legend')}>{['yes','maybe','no','none'].map(value=><li key={value}>
      <span className={'vote-legend__swatch vote-legend__swatch--'+value} aria-hidden="true"/>{value==='none'?t('vote.unanswered'):voteLabel(value)}</li>)}
      <li className="voting-progress">{remaining>0?t('group.remaining',{count:remaining}):complete?t('vote.complete'):<span role="img" aria-label={t('vote.complete')}>✓</span>}</li>
    </ul>
    <ChoiceList options={options} renderAction={option=><>
      <SegmentedControl label={t('group.voteFor',{option:option.label})} variant="status" allowDeselect iconOnly disabled={disabled}
        options={['yes','maybe','no'].map(value=>({value,label:voteLabel(value),icon:VOTE_ICONS[value],status:value}))}
        value={myVotes[option.id]||'none'} onChange={value=>onVote(option.id,value||'none')} />
      {feedback?.day===option.id&&<span className="vote-local-feedback">{feedback.phase==='saving'?t('action.saving'):'✓'}</span>}
    </>} />
  </>;
}
