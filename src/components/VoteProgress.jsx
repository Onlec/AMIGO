import React from 'react';
import { t } from '../i18n/index.js';

export default function VoteProgress({remaining,feedback,tool='planner'}) {
  return <li className="voting-progress">
    <span className="voting-progress__remaining">{remaining>0?t(tool==='planner'?'vote.remaining':'group.remaining',{count:remaining}):t('vote.complete')}</span>
    <span className="voting-save-status" aria-hidden="true">{feedback?t(feedback.phase==='saving'?'action.saving':'vote.saved'):''}</span>
  </li>;
}
