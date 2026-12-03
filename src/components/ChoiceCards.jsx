import React,{useEffect,useId,useState} from 'react';
import { t } from '../i18n/index.js';
import { orderedChoices } from '../utils/choices.js';
import { VOTE_ICONS, voteLabel } from '../utils/votes.js';
import SegmentedControl from './SegmentedControl.jsx';
import VoteProgress from './VoteProgress.jsx';
import VoteSaveStatus from './VoteSaveStatus.jsx';

export function ChoiceList({options,order,renderAction,renderSummary}){
  return <ul className="date-cards choice-cards">{(order||orderedChoices(options)).map(option=><li className="date-card choice-card" key={option.id}>
    <div className="choice-card__content"><div className="choice-card__heading"><strong>{option.label}</strong>{renderSummary?.(option)}</div>
      {option.description&&<p className="description">{option.description}</p>}</div>
    <div className="choice-card__action">{renderAction?.(option)}</div>
  </li>)}</ul>;
}
export default function ChoiceCards({dates:options,myVotes,onVote,disabled,remaining,votingMode='standard',requireAll=false,saveStatus}){
  const group=useId();
  const [draft,setDraft]=useState(null),[retry,setRetry]=useState(false);
  const saved=JSON.stringify(myVotes);
  useEffect(()=>{setDraft(null);setRetry(false);},[saved]);
  const answers=requireAll?(draft||myVotes):myVotes;
  const values=votingMode==='yes-no'?['yes','no']:['yes','maybe','no'];
  const missing=requireAll?Object.keys(options).filter(id=>!values.includes(answers[id])).length:remaining;
  async function choose(id,value){
    if(!requireAll)return onVote(id,value);
    const next={...answers,[id]:value};setDraft(next);setRetry(false);
    if(Object.keys(options).some(option=>!values.includes(next[option])))return;
    const changes=Object.fromEntries(Object.keys(options).map(option=>[option,next[option]]));
    setRetry(await onVote(id,value,changes)!==true);
  }
  if(['multiple','single'].includes(votingMode)){
    const single=votingMode==='single',selected=orderedChoices(options).filter(option=>myVotes[option.id]==='yes');
    return <>
      <div className="choice-selection-help"><p className="description">{t(single?'group.chooseOne':'group.chooseMultiple')}</p>
        {single&&selected.length>0&&<button type="button" className="text-button" disabled={disabled} onClick={()=>onVote(selected[0].id,'none')}>{t('group.clearSelection')}</button>}
      </div>
      <ul className="date-cards choice-cards" role={single?'radiogroup':'group'} aria-label={t('group.preferences')}>{orderedChoices(options).map(option=><li className="date-card choice-card choice-card--selection" key={option.id}>
        <label className="choice-selection"><input type={single?'radio':'checkbox'} name={single?group:undefined} checked={myVotes[option.id]==='yes'} disabled={disabled}
          onChange={event=>onVote(option.id,event.target.checked?'yes':'none')}/>
          <span className="choice-card__content"><strong>{option.label}</strong>{option.description&&<span className="description">{option.description}</span>}</span>
        </label>
      </li>)}</ul>
      <VoteSaveStatus status={saveStatus} total={Object.keys(options).length}/>
    </>;
  }
  return <>
    {requireAll&&missing>0&&<p className="description choice-required-help">{t('group.requiredHelp')}</p>}
    <ul className="vote-legend" aria-label={t('vote.legend')}>{[...values,'none'].map(value=><li key={value}>
      <span className={'vote-legend__swatch vote-legend__swatch--'+value} aria-hidden="true"/>{value==='none'?t('vote.unanswered'):voteLabel(value)}</li>)}
      {!requireAll&&<VoteProgress remaining={missing} tool="group-vote" />}
    </ul>
    <ChoiceList options={options} renderAction={option=><>
      <SegmentedControl label={t('group.voteFor',{option:option.label})} variant="status" allowDeselect={!requireAll} iconOnly disabled={disabled}
        options={values.map(value=>({value,label:voteLabel(value),icon:VOTE_ICONS[value],status:value}))}
        value={answers[option.id]||'none'} onChange={value=>choose(option.id,value||'none')} />
    </>} />
    {retry&&<button type="button" className="btn-secondary" disabled={disabled} onClick={()=>{const id=Object.keys(options)[0];choose(id,answers[id]);}}>{t('group.retryAnswers')}</button>}
    <VoteSaveStatus status={saveStatus} requiredRemaining={requireAll?missing:0} dirty={requireAll&&Object.keys(options).some(id=>(answers[id]||'none')!==(myVotes[id]||'none'))} total={Object.keys(options).length}/>
  </>;
}
