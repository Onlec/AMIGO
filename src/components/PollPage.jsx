import { t, message, translateMessage } from '../i18n/index.js';
import { errorMessage, isLoginNotice } from '../i18n/errors.js';
import { formatProposal } from '../utils/dates.js';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { project, readLocal, watchPoll } from '../data/polls.js';
import { usePlannerAction, revokeOrganizer } from '../data/actions.js';
import ActionFeedback from './ActionFeedback.jsx';
import { follow, syncStatus, watchStatus } from '../data/sync.js';
import { readVoterSession, rememberVoterSession } from '../data/voterSession.js';
import {useAnonymousIdentity,displayedVoter} from '../data/anonymous.js';
import VoterForm from './VoterForm.jsx';
import VoteGrid from './VoteGrid.jsx';
import OrganizerPanel from './OrganizerPanel.jsx';
import OrganizerUnlock from './OrganizerUnlock.jsx';
import OrganizerParticipants from './OrganizerParticipants.jsx';
import EditPollPanel from './EditPollPanel.jsx';
import CopyButton from './CopyButton.jsx';
import SharePollButton from './SharePollButton.jsx';
import CollapsibleSegment from './CollapsibleSegment.jsx';
import Confetti from './Confetti.jsx';
import ChoiceCards from './ChoiceCards.jsx';
import ChoiceOrganizerPanel from './ChoiceOrganizerPanel.jsx';
import EditChoicePanel from './EditChoicePanel.jsx';
import { toolLink } from '../tools.js';
import { choiceShareText } from '../utils/choices.js';
import { buildShareText } from '../utils/votes.js';

export default function PollPage({ pollId, share, tool='planner' }) {
  const isChoice=tool==='group-vote';
  const finalKey=isChoice?'finalOptionId':'finalDateId';
  const Editor=isChoice?EditChoicePanel:EditPollPanel;
  const FinalPicker=isChoice?ChoiceOrganizerPanel:OrganizerPanel;
  const finalDateRef = useRef(null);
  const pageRef = useRef(null);
  const organizerSegment = useRef(null);
  const currentAuthorization = useRef(false);
  const [celebration, setCelebration] = useState(null);
  const [row, setRow] = useState(null);
  const [status, setStatus] = useState('');
  const [storageError, setStorageError] = useState('');
  const action = usePlannerAction('manage:'+pollId, result => {
    if(isChoice && result.session){rememberVoterSession(pollId,result.session,tool);setSession(result.session);}
    changeMode('view');
  }, tool);
  useEffect(() => {
    let live = true;
    async function refresh() {
      try {
        const next = await readLocal(pollId, tool);
        if (live) setRow(next);
      } catch (err) {
        if (live) setStorageError(message('error.localStorage', { detail: errorMessage(err) }));
      }
    }
    const stopLocal = watchPoll(pollId, refresh, tool);
    const stopStatus = watchStatus(pollId, () => setStatus(syncStatus(pollId)));
    refresh();
    const stopFollowing = follow(pollId, tool);
    return () => { live = false; stopLocal(); stopStatus(); stopFollowing(); };
  }, [pollId, tool]);

  const poll = useMemo(() => project(row), [row]);
  const dates = poll?.[isChoice?'options':'dates'] || {};
  const votes = poll?.votes || {};
  const [session, setSession] = useState(() => readVoterSession(pollId, tool));
  useAnonymousIdentity(pollId,tool,poll,session,next=>{rememberVoterSession(pollId,next,tool);setSession(next);});
  const voterId = votes[displayedVoter(session)] ? displayedVoter(session) : null;
  const organizerVoterId = poll?.organizerVoter || null;
  const [mode, setMode] = useState('view');
  const [pendingMode,setPendingMode]=useState(null);
  const [organizerSignedOut, setOrganizerSignedOut] = useState(false);
  const organizerAuthorized = Boolean(session?.organizer && poll?.organizer) && !organizerSignedOut;
  currentAuthorization.current = organizerAuthorized;
  const editing = mode === 'edit' || mode === 'final';

  function changeMode(next) {
    if(next===mode)return;
    setPendingMode(next);
    const commit=()=>{setMode(next==='view'||currentAuthorization.current?next:'view');setPendingMode(null);};
    const focus=next==='edit'?'#edit-title':next==='final'
      ?'.organizer-panel .date-cards button:not(:disabled), .organizer-panel .calendar-day-button:not(:disabled)'
      :mode==='final'?'button[value="final"]':'button[value="edit"]';
    if(organizerSegment.current){if(!organizerSegment.current.transitionContent(commit,focus))setPendingMode(null);}
    else commit();
  }

  useEffect(() => {
    if (!celebration || !poll) return;
    if (poll[finalKey] !== celebration.day) {
      setCelebration(null);
      return;
    }
    if (celebration.phase !== 'waiting' || mode !== 'view' || poll[finalKey] !== celebration.day) return;
    let cancelled = false;
    let frame;
    const nextFrame = () => new Promise(resolve => { frame = requestAnimationFrame(resolve); });
    const transitions = () => [...(pageRef.current?.querySelectorAll('.collapsible-segment__body') || [])]
      .flatMap(node => node.getAnimations()).filter(animation => ['running', 'pending'].includes(animation.playState));
    async function revealAfterClosing() {
      // Allow React, ResizeObserver and the browser to start every height transition.
      await nextFrame();
      await nextFrame();
      while (!cancelled) {
        const active = transitions();
        if (active.length) await Promise.allSettled(active.map(animation => animation.finished));
        await nextFrame();
        if (cancelled) return;
        if (!transitions().length && (!pageRef.current?.dataset.segmentSequence || pageRef.current.dataset.segmentSequence === 'idle')) {
          setCelebration(current => current && { ...current, phase: 'revealed' });
          return;
        }
      }
    }
    revealAfterClosing();
    return () => { cancelled = true; cancelAnimationFrame(frame); };
  }, [celebration, mode, poll, row]);

  useLayoutEffect(() => {
    if (celebration?.phase !== 'revealed') return;
    finalDateRef.current?.scrollIntoView({ behavior: 'instant', block: 'center' });
    finalDateRef.current?.focus({ preventScroll: true });
  }, [celebration]);

  async function confirmFinalDate(day) {
    return action.run(pollId, 'close', isChoice?{option:day,expectedRevision:dates[day]?.revision}:{day}, async result => {
      setRow(await readLocal(pollId, tool)); changeMode('view');
      if (result.poll?.[finalKey] === day) setCelebration({day,phase:'waiting',operation:crypto.randomUUID()});
    });
  }
  const selectVoter = useCallback(next => {
    rememberVoterSession(pollId, next, tool);
    setSession(next);
    if (next?.organizer) setOrganizerSignedOut(false);
    if (!next) {
      setMode('view');
      if (organizerAuthorized || editing) {
        setOrganizerSignedOut(true);
        revokeOrganizer(pollId, tool).catch(err => setStorageError(message('error.logout', { detail: errorMessage(err) })));
      }
    }
  }, [pollId, organizerAuthorized, editing, tool]);

  useEffect(() => {
    if (!session?.organizer || !poll || poll.anonymous || (session.anonymityRevision||0)!==(poll.anonymityRevision||0)) return;
    const ownId = poll.organizerVoter;
    const credentials = session.participation;
    if (ownId && credentials?.voter === ownId && session.voter !== ownId) {
      const next = { ...session, ...credentials };
      rememberVoterSession(pollId, next, tool);
      setSession(next);
    } else if (!ownId && session.voter && !poll.votes[session.voter]) {
      const next = { ...session, voter: null, proof: undefined,
        participation: session.participation || { voter: session.voter, proof: session.proof } };
      rememberVoterSession(pollId, next, tool);
      setSession(next);
    }
  }, [poll, session, pollId]);

  async function savePoll(changes) {
    if (!('participating' in changes)) return action.run(pollId, 'edit', changes, () => changeMode('view'));
    const { participating, ...details } = changes;
    let credentials = session.participation || (session.voter && session.proof
      ? { voter: session.voter, proof: session.proof } : null);
    if (!credentials) credentials = {
      voter: crypto.randomUUID(),
      proof: Array.from(crypto.getRandomValues(new Uint8Array(32)), value => value.toString(16).padStart(2, '0')).join(''),
    };
    const next = { ...session, participation: credentials };
    return action.run(pollId, 'edit', { ...details, organizerParticipation: {
      ...credentials, voter: participating ? credentials.voter : organizerVoterId || credentials.voter,
      name: session.name || votes[session.voter]?.name, enabled: participating,
    } }, () => {rememberVoterSession(pollId,next,tool);setSession(next);changeMode('view');});
  }

  function save(kind, body) {
    return action.run(pollId, kind, body, () => { if(kind==='reopen')setCelebration(null); });
  }

  const notices = (row?.notices || []).filter(notice => !isLoginNotice(notice, row?.loginResults));
  if (!poll) {
    const statusText = row?.missing ? t(isChoice?'group.deleted':'poll.deleted')
      : status?.key === 'sync.offline' ? t('poll.notCached') : translateMessage(status);
    return <div className="page" role="status">{translateMessage(storageError || notices.at(-1)) || statusText || t('poll.loading')}</div>;
  }

  if (share) {
    const link = toolLink(pollId, tool);
    return (
      <main className="page planner-page">
        <h1>{t(isChoice?'group.ready':'share.heading')}</h1>
        <p>{poll.title}</p>
        <div className="form">
          <fieldset className="share-link-segment">
            <legend>{t('share.link')}</legend>
            <div className="planner-fields">
              <label className="planner-field"><span className="field-caption">{t('share.link')}</span><input readOnly type="url" value={link} onFocus={e => e.target.select()} /></label>
              <div className="edit-actions">
                <CopyButton text={link} label={t('common.copyLink')} />
                <a className="btn btn-secondary" href={link}>{t(session?.voter?'share.voteNow':isChoice?'group.open':'share.openPoll')}</a>
              </div>
            </div>
          </fieldset>
        </div>
      </main>
    );
  }

  const hasDates = Object.keys(dates).length > 0;
  const showBallot = hasDates && poll.status === 'open';
  const hasVoters = Object.keys(votes).length > 0;
  const finalDate = poll[finalKey] ? dates[poll[finalKey]] : null;

  return (
    <div ref={pageRef} className="page planner-page">
      <div className="lab eyebrow">{t(isChoice?'group.eyebrow':'poll.eyebrow')}</div>
      <div className="poll-heading">
        <h1>{poll.title}</h1>
        <SharePollButton invitationLink={toolLink(pollId,tool)} standingText={isChoice?choiceShareText(poll,toolLink(pollId,tool)):buildShareText(poll,dates,votes,toolLink(pollId,tool))} />
      </div>
      {poll.description && <p className="description">{poll.description}</p>}

      {poll.status === 'closed' && finalDate && !['saving', 'waiting'].includes(celebration?.phase) && (
        <div className="final-date-block">
          {celebration?.phase === 'revealed' && <Confetti key={celebration.operation} originRef={finalDateRef} />}
          <p ref={finalDateRef} tabIndex={-1} className={'final-date' + (celebration?.phase === 'revealed' ? ' final-date--reveal' : '')}>
            {isChoice?t('group.finalChoice',{option:finalDate.label}):t('poll.finalDate', { date: formatProposal(finalDate.date, finalDate.time, true) })}
          </p>
        </div>
      )}

      <VoterForm pollId={pollId} dates={dates} participants={votes} organizerName={poll.organizerName||''}
        anonymous={poll.anonymous} anonymityRevision={poll.anonymityRevision||0} session={session} onSelect={selectVoter} votingOpen={showBallot} readOnly={editing||(pendingMode!==null&&pendingMode!=='view')} tool={tool} ballotProps={{votingMode:poll.votingMode||'standard',requireAll:Boolean(poll.requireAll)}} votingRevision={poll.votingRevision||0} {...(isChoice&&{Ballot:ChoiceCards})} />

      <div className="form poll-results">
        <CollapsibleSegment title={t('results.section')} open={hasDates && Boolean(hasVoters || storageError || notices.length)}>
          <div className="vote-grid-scroll" role="region" aria-label={t('results.heading')} tabIndex={0}>
            <VoteGrid tool={tool} votingMode={poll.votingMode||'standard'}
              dates={dates}
              votes={votes}
              finalDateId={poll[finalKey]}
              currentVoterId={voterId}
            />
          </div>
          {status && status.key !== 'sync.synced' && <p role="status" className="description poll-results__status">{translateMessage(status)}</p>}
          {storageError && <p role="alert" className="error">{translateMessage(storageError)}</p>}
          {notices.map((notice, index) => <p role="alert" className="error" key={index}>{t('poll.rejected', { detail: translateMessage(notice) })}</p>)}
        </CollapsibleSegment>
      </div>

      <OrganizerUnlock ref={organizerSegment} tool={tool} editing={editing} authorized={organizerAuthorized} disabled={action.locked}
        finalDateChosen={Boolean(poll[finalKey])}
        onReopen={() => { if (organizerAuthorized) save('reopen', {}); }}
        onEdit={() => changeMode('edit')} onChooseFinal={hasDates ? () => changeMode('final') : null}>
        {mode === 'edit' && (
          <Editor poll={poll} action={action} initiallyParticipating={Boolean(organizerVoterId)} onSave={savePoll}
            participants={<OrganizerParticipants participants={votes} organizerId={organizerVoterId} tool={tool} action={action} disabled={action.locked} onRemove={voter => { if (organizerAuthorized) save('removeVoter', { voter }); }} />}
            onCancel={() => changeMode('view')} />
        )}
        {mode === 'final' && (
          <FinalPicker votingMode={poll.votingMode||'standard'} action={action} dates={dates} votes={votes} finalDateId={poll[finalKey]} onConfirm={confirmFinalDate}
            onCancel={() => changeMode('view')} />
        )}
      </OrganizerUnlock>
      {organizerAuthorized && !editing && <><ActionFeedback action={action} /><p className="description retention-note">{t("tools.retention")}</p></>}

    </div>
  );
}
