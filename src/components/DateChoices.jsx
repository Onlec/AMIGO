import { t } from '../i18n/index.js';
import React, { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import MonthCalendar from './MonthCalendar.jsx';
import SegmentedControl from './SegmentedControl.jsx';
import { useSegmentTransition } from './CollapsibleSegment.jsx';

import { formatDay, formatTime, formatProposal } from '../utils/dates.js';

const viewOptions = () => [
  {
    value: 'cards', label: t('view.cards'),
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" />
    </svg>,
  },
  {
    value: 'calendar', label: t('view.calendar'),
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="5" width="18" height="16" rx="1" /><path d="M3 11h18M8 3v5M16 3v5" />
    </svg>,
  },
];

function watchView(notify) {
  window.addEventListener('storage', notify);
  window.addEventListener('amigo-view-change', notify);
  return () => {
    window.removeEventListener('storage', notify);
    window.removeEventListener('amigo-view-change', notify);
  };
}

function readView() {
  return localStorage.getItem('amigo-date-view') === 'calendar' ? 'calendar' : 'cards';
}

const wideScreenQuery='(min-width: 720px)';
function watchWideScreen(notify) {
  const media=window.matchMedia(wideScreenQuery);
  media.addEventListener('change',notify);
  return ()=>media.removeEventListener('change',notify);
}
const readWideScreen=()=>window.matchMedia(wideScreenQuery).matches;

export default function DateChoices({ dates, firstUnanswered, renderCard, renderCardMeta, renderCardSummary, renderDay, legend, showUnansweredJump = false, cardOrder, cardToolbar }) {
  const days = Object.keys(dates).sort();
  const cardDays = cardOrder || days;
  const preferredView = useSyncExternalStore(watchView, readView);
  const wideScreen = useSyncExternalStore(watchWideScreen, readWideScreen);
  const view = wideScreen?'calendar':preferredView;
  const [jump, setJump] = useState(null);
  const calendar = useRef(null);
  const transitionContent = useSegmentTransition();
  useLayoutEffect(() => {
    if (jump) calendar.current?.querySelector(`[data-day="${jump.day}"] button`)?.focus();
  }, [jump]);

  function changeView(next) {
    if (next === view) return;
    const commit = () => {
      setJump(null);
      localStorage.setItem('amigo-date-view', next);
      window.dispatchEvent(new Event('amigo-view-change'));
    };
    if (transitionContent) transitionContent(commit, '.date-view-actions [aria-checked="true"]');
    else commit();
  }

  const cards = (compact=false) => <div className="date-choices__cards"><ul className={'date-cards'+(compact?' date-cards--compact':'')}>
    {cardDays.map(day => {
      const meta=renderCardMeta?.(day);
      return <li key={day} data-day={day}>
        <strong className={renderCardSummary?'date-card-heading':undefined}>
          <span title={compact?formatDay(day,true):undefined}>{compact?formatProposal(day,dates[day].time):formatDay(day,true)}</span>{renderCardSummary?.(day)}
        </strong>
        {renderCard(day)}
        {((!compact&&dates[day].time)||meta)&&<div className="date-card-meta">
          {!compact&&dates[day].time&&<span>{formatTime(dates[day].time)}</span>}{meta}
        </div>}
      </li>;
    })}
  </ul></div>;

  return (
    <div className="date-choices" data-view={view}>
      <div className="date-choices__toolbar">
        {legend}
        {cardToolbar && <div className={view==='calendar'?'date-choices__calendar-sort':'date-choices__card-sort'}>{cardToolbar}</div>}
        {!wideScreen && <div className="date-view-actions">
          <SegmentedControl label={t('view.label')} options={viewOptions()} value={view} onChange={changeView} iconOnly size="small" />
        </div>}
      </div>
      <div className="date-choices__panels">
        {view === 'calendar' ? (
          <div ref={calendar} className="date-choices__calendar">
            <div className="date-choices__calendar-main">
            <MonthCalendar key={jump?.count || 0} proposedDays={days}
              initialMonthFrom={jump?.day || firstUnanswered || days[0]}
              renderDay={(day, number) => dates[day] ? renderDay(day, number) : <span className="calendar-day-plain">{number}</span>} />
            {showUnansweredJump && firstUnanswered && (
              <div className="date-view-actions date-jump-actions">
                <button type="button" className="btn-secondary" aria-label={t('view.firstUnanswered')} onClick={() =>
                  setJump({ day: firstUnanswered, count: (jump?.count || 0) + 1 })
                }>{t('view.jump')}</button>
              </div>
            )}
            </div>
            {cards(true)}
          </div>
        ) : (
          cards()
        )}
      </div>
    </div>
  );
}
