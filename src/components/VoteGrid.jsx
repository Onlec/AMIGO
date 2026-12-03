import { t } from '../i18n/index.js';
import { formatProposal } from '../utils/dates.js';
import React, { useState } from 'react';
import { voteLabel, VOTE_ICONS, parseVotes } from '../utils/votes.js';

function sortDateEntries(dates) {
  return Object.entries(dates).sort(([a], [b]) => a.localeCompare(b));
}

// Alleen-lezen overzicht van wie wat stemde. Het aanpassen van je eigen stem
// gebeurt via <VoteCalendar>; `canManage` (enkel waar voor de ontgrendelde
// organisator in de bewerkmodus) voegt een kolom toe om deelnemers te verwijderen.
export default function VoteGrid({ dates, votes, currentVoterId, finalDateId, canManage, onRemoveVoter, tool='planner',votingMode='standard' }) {
  const [removing,setRemoving]=useState(null);
  const dateEntries = tool==='planner'?sortDateEntries(dates):Object.entries(dates).sort((a,b)=>a[1].position-b[1].position);
  const voterEntries = Object.entries(votes);

  return (
    <table className="vote-grid" style={{'--vote-option-count':dateEntries.length,'--vote-option-min-width':tool==='planner'?'10rem':'8rem','--vote-action-width':canManage?'10rem':'0px'}}>
      <colgroup>
        <col className="vote-grid__name" />
        {dateEntries.length>0&&<col span={dateEntries.length} />}
        {canManage&&<col className="vote-grid__actions" />}
      </colgroup>
      <thead>
        <tr>
          <th>{t('common.name')}</th>
          {dateEntries.map(([dateId, info]) => (
            <th key={dateId} scope="col" className={dateId === finalDateId ? 'chosen-column' : undefined}>
              {tool==='planner'?formatProposal(info.date, info.time):<span className="choice-column-heading" title={info.label} tabIndex={0}>{info.label}</span>}
              {dateId === finalDateId && <strong className="chosen-label">{t(tool==='planner'?'results.finalDate':'group.finalLabel')}</strong>}
            </th>
          ))}
          {canManage && <th />}
        </tr>
      </thead>
      <tbody>
        {voterEntries.map(([voterId, voter]) => {
          const myVotes = parseVotes(voter.votesJson);
          const isMe = voterId === currentVoterId;
          return (
            <tr key={voterId} className={isMe ? 'my-row' : ''}>
              <td>
                {voter.name}
                {isMe ? t('results.you') : ''}
              </td>
              {dateEntries.map(([dateId]) => {
                const value = myVotes[dateId] || 'none';
                const selection=tool==='group-vote'&&['multiple','single'].includes(votingMode);
                const label = selection?t(value==='yes'?'group.selected':'group.notSelected'):value === 'none' ? t('vote.unanswered') : voteLabel(value);
                return <td key={dateId} className={dateId === finalDateId ? 'chosen-column' : undefined}>
                  <span role="img" aria-label={label} title={label}>{VOTE_ICONS[value]}</span>
                </td>;
              })}
              {canManage && (
                <td>
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={() => setRemoving(voterId)}
                    aria-label={t('results.removeVoter', { name: voter.name })}
                  >
                    ✕
                  </button>
                  {removing===voterId && <div className="remove-voter-confirm">
                    <span>{t('results.removeVoter',{name:voter.name})}?</span>
                    <button type="button" onClick={()=>{onRemoveVoter(voterId);setRemoving(null);}}>{t('common.confirm')}</button>
                    <button type="button" className="btn-secondary" onClick={()=>setRemoving(null)}>{t('common.cancel')}</button>
                  </div>}
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
