import { t } from '../i18n/index.js';
import React from 'react';
import DateChoices from './DateChoices.jsx';
import SegmentedControl from './SegmentedControl.jsx';
import VoteProgress from './VoteProgress.jsx';
import VoteSaveStatus from './VoteSaveStatus.jsx';
import useRatingBallot from './useRatingBallot.js';
import { VOTE_ICONS, voteLabel, nextVoteValue } from '../utils/votes.js';

import { formatDay, formatTime } from '../utils/dates.js';
const getAnswerOptions = values => values.map(value => ({
  value, label: voteLabel(value), icon: VOTE_ICONS[value], status: value,
}));

export default function VoteCalendar({ dates, myVotes, onVote, disabled = false, saveStatus,votingMode='standard',requireAll=false }) {
  const {answers,values,missing,dirty,retry,choose,retrySave}=useRatingBallot({options:dates,myVotes,onVote,votingMode,requireAll});
  const answerOptions = getAnswerOptions(values);
  const unanswered = Object.keys(dates).sort().find(day => !values.includes(answers[day]));
  const legend = (
    <ul className="vote-legend" aria-label={t('vote.legend')}>
        {answerOptions.map(option => <li key={option.value}>
          <span className={'vote-legend__swatch vote-legend__swatch--' + option.value} aria-hidden="true" />
          {option.label}
        </li>)}
        <li><span className="vote-legend__swatch vote-legend__swatch--none" aria-hidden="true" />{t('vote.unanswered')}</li>
        {!requireAll && <VoteProgress remaining={missing} />}
    </ul>
  );
  return <>
      {requireAll&&missing>0&&<p className="description planner-required-help">{t('planner.requiredHelp')}</p>}
      <DateChoices dates={dates} firstUnanswered={unanswered} legend={legend} showUnansweredJump renderCard={day => (
        <SegmentedControl label={t('vote.forDate', { date: formatDay(day) })} variant="status" allowDeselect={!requireAll} iconOnly disabled={disabled}
          options={answerOptions} value={answers[day] || 'none'} onChange={value => choose(day, value || 'none')} />
      )} renderDay={(day, number) => {
        const value = answers[day] || 'none';
        return (
          <button type="button" disabled={disabled} className={'calendar-day-button calendar-day-button--vote vote-' + value}
            aria-label={[formatDay(day), formatTime(dates[day].time), value === 'none' ? t('vote.unanswered') : voteLabel(value)].filter(Boolean).join(' ')}
            onClick={() => choose(day, nextVoteValue(value,votingMode,requireAll))}>
            <span>{number}</span>
            {dates[day].time && <small>{formatTime(dates[day].time)}</small>}
            <span className="calendar-day-vote" aria-hidden="true">{VOTE_ICONS[value]}</span>
          </button>
        );
      }} />
      {retry&&<button type="button" className="btn-secondary" disabled={disabled} onClick={retrySave}>{t('group.retryAnswers')}</button>}
      <VoteSaveStatus status={saveStatus} total={Object.keys(dates).length} requiredRemaining={requireAll?missing:0} dirty={dirty} requiredKey="planner.requiredRemaining"/>
  </>;
}
