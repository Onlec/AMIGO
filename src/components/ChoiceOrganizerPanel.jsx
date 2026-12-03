import React,{useState} from 'react';
import {t} from '../i18n/index.js';
import {orderedChoices,choiceTally} from '../utils/choices.js';
import {VOTE_ICONS,voteLabel} from '../utils/votes.js';
import {ChoiceList} from './ChoiceCards.jsx';
import SegmentedControl from './SegmentedControl.jsx';
import ActionFeedback from './ActionFeedback.jsx';
import OrganizerPanelFrame from './OrganizerPanelFrame.jsx';

export default function ChoiceOrganizerPanel({dates:options,votes,finalDateId,onConfirm,onCancel,action,votingMode='standard'}){
  const [selected,setSelected]=useState(finalDateId||''),[sort,setSort]=useState('order');
  const tally=choiceTally(options,votes);
  const selection=['multiple','single'].includes(votingMode);
  const values=votingMode==='yes-no'?['yes','no']:['yes','maybe','no'];
  const order=orderedChoices(options).sort((a,b)=>(sort==='attendance'?tally[b.id].yes-tally[a.id].yes:0)||a.position-b.position);
  return <OrganizerPanelFrame final title={t(finalDateId?'group.changeChoice':'group.chooseChoice')}>
    <div className="organizer-card-sort"><span>{t('organizer.sort')}</span><SegmentedControl size="small" disabled={action.locked} label={t('organizer.sort')} value={sort} onChange={setSort}
      options={[{value:'order',label:t('group.order')},{value:'attendance',label:t(selection?'group.mostVotes':'organizer.mostYes')}]}/></div>
    <ChoiceList options={options} order={order} renderAction={option=><button type="button" aria-pressed={selected===option.id} disabled={action.locked} onClick={()=>setSelected(option.id)}>{t(selected===option.id?'common.selected':'common.select')}</button>}
      renderSummary={option=>selection?<span className="date-card-tally">{t('group.selectionCount',{count:tally[option.id].yes})}</span>:<span className="date-card-tally" role="img" aria-label={t(votingMode==='yes-no'?'group.yesNoTally':'organizer.tally',votingMode==='yes-no'?{yes:tally[option.id].yes,no:tally[option.id].no}:tally[option.id])}>{values.map(value=><span key={value} title={voteLabel(value)} aria-hidden="true">{tally[option.id][value]} {VOTE_ICONS[value]}</span>)}</span>}/>
    <ActionFeedback action={action}/>
    <div className="edit-actions">{options[selected]&&<p className="organizer-selection-summary" role="status"><span className="date-selection-badge">{options[selected].label}</span></p>}
      <button type="button" disabled={!options[selected]||selected===finalDateId||action.locked} onClick={()=>onConfirm(selected)}>{t(action.locked?'action.saving':'common.confirm')}</button>
      <button type="button" className="btn-secondary" disabled={action.locked} onClick={onCancel}>{t('common.cancel')}</button></div>
  </OrganizerPanelFrame>;
}
