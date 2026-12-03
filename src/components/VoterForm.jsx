import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { t, message, translateMessage } from '../i18n/index.js';
import { errorMessage } from '../i18n/errors.js';
import { usePlannerAction } from '../data/actions.js';
import { submitVote, votingStatus, watchVoting } from '../data/onlineVoting.js';
import {participantSalt,displayedVoter} from '../data/anonymous.js';
import { voterSession } from '../data/voterSession.js';
import { hashPassword } from '../utils/password.js';
import { parseVotes } from '../utils/votes.js';
import VoteCalendar from './VoteCalendar.jsx';
import CollapsibleSegment from './CollapsibleSegment.jsx';
import ActionFeedback from './ActionFeedback.jsx';
import CharacterCount from './CharacterCount.jsx';
import PersonalDataDownload from './PersonalDataDownload.jsx';
import {TEXT_LIMITS,textLimitError} from '../utils/textLimits.js';

const normalize=name=>name.trim().toLowerCase();
export default function VoterForm({ pollId, dates, participants, session, onSelect, active=true, votingOpen=true, readOnly=false, tool='planner', Ballot=VoteCalendar, ballotProps={}, sectionKey, ballotLabelKey, externallyBusy=false, organizerName='', anonymous=false, anonymityRevision=0, votingRevision=0 }) {
  const [name,setName]=useState(session?.name||'');
  const [password,setPassword]=useState('');
  const [preparing,setPreparing]=useState(false);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [feedback,setFeedback]=useState(null);
  const segment=useRef(null),availability=useRef(null),votePending=useRef(false),timer=useRef(null);
  const action=usePlannerAction('login:'+pollId, result=>{
    segment.current.transitionContent(()=>{onSelect(result.session);setName(result.session.name);setPassword('');},
      ()=>availability.current?.querySelector('.voter-ballot'));
  }, tool);
  const connection=useSyncExternalStore(useCallback(listener=>watchVoting(pollId,listener),[pollId]),useCallback(()=>votingStatus(pollId),[pollId]));
  const [id]=Object.entries(participants).find(([,person])=>normalize(person.name)===normalize(name))||[];
  const knownNames=[organizerName,...Object.values(participants).map(person=>person.name)];
  const existingName=knownNames.find(value=>normalize(value)===normalize(name));
  const nameInputLimit=Math.max(TEXT_LIMITS.name,...knownNames.map(value=>value.length));
  const person=participants[displayedVoter(session)];
  const votingSignedIn=Boolean(session&&person&&(session.anonymityRevision||0)===anonymityRevision);
  const signedIn=votingSignedIn||Boolean(session?.organizer);
  const availabilityOpen=active&&votingOpen&&votingSignedIn&&!readOnly;
  const locked=preparing||action.locked||externallyBusy;
  const myVotes=parseVotes(person?.votesJson);
  const remaining=Object.keys(dates).filter(day=>!myVotes[day]||myVotes[day]==='none').length;
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  useEffect(()=>{if(connection==='ready')setError(current=>current?.key?.startsWith('vote.')?'':current);},[connection]);
  function reset(){
    onSelect(null);
    segment.current.transitionContent(()=>{setName('');setPassword('');setError('');setFeedback(null);},'.voter-credentials input');
  }
  async function signIn(event){
    event.preventDefault();if(locked)return;setError('');
    if(!name.trim()){setError(message('validation.nameRequired'));document.getElementById('voter-name')?.focus();return;}
    // In anonymous mode only the server knows whether this is an existing name.
    // It enforces new-name limits while allowing existing longer login names.
    if(!anonymous&&!existingName&&textLimitError(name,'name')){setError(message('limits.name'));document.getElementById('voter-name')?.focus();return;}
    if(!password){setError(message('validation.passwordRequired'));document.getElementById('voter-password')?.focus();return;}
    setPreparing(true);
    try{
      const salt=anonymous?await participantSalt(pollId,tool,name.trim()):id||crypto.randomUUID();
      const credentials=await voterSession(pollId,salt,password);
      const organizerProof=await hashPassword(pollId,password);
      await action.run(pollId,'signIn',{...credentials,name:name.trim(),organizerProof},result=>{
        const verified={...result.session,...(result.session?.voter&&{proof:result.session.proof||credentials.proof})};
        segment.current.transitionContent(()=>{onSelect(verified);setName(verified.name);setPassword('');},
          ()=>verified.voter&&votingOpen?availability.current?.querySelector('.voter-ballot'):document.querySelector('.voter-credentials button'));
      });
    }catch(err){setError(errorMessage(err));}finally{setPreparing(false);}
  }
  async function castVote(day,value,ballot){
    if(!votingSignedIn||!votingOpen||readOnly||votePending.current)return;
    if(connection!=='ready')return setError(message('vote.connectionRequired'));
    setError('');setFeedback(null);setSaving(true);votePending.current=true;clearTimeout(timer.current);
    timer.current=setTimeout(()=>setFeedback({day,phase:'saving'}),300);
    try{
      const changes=ballot||{[day]:value};
      await submitVote(pollId,{voter:session.voter,publicVoter:displayedVoter(session),proof:session.proof,expectedAnonymityRevision:session.anonymityRevision||0,changes,...(tool==='planner'?{expectedTimes:{[day]:dates[day].time||''}}:{expectedVotingRevision:votingRevision,expectedRevisions:Object.fromEntries(Object.keys(changes).map(id=>[id,dates[id]?.revision]))})},tool);
      clearTimeout(timer.current);setFeedback({day,phase:'saved'});
      timer.current=setTimeout(()=>setFeedback(null),2500);
      return true;
    }catch(err){clearTimeout(timer.current);setFeedback(null);setError(errorMessage(err));return false;}
    finally{votePending.current=false;setSaving(false);}
  }
  return <div className="form">
    <CollapsibleSegment ref={segment} title={t('login.section')} open={active}>
      <form onSubmit={signIn} noValidate aria-busy={locked||undefined}>
        <fieldset className="voter-credentials" disabled={locked}>
          <div className={'access-row'+(!signedIn?' access-row--login':'')}><div className="access-fields">
            {signedIn?<p>{t('login.signedIn')} <strong>{person?.name||session.name}</strong>{session.organizer?t('login.organizerSuffix'):''}.</p>:<>
              <label><span className="access-field-caption">{t('common.name')}{!anonymous&&<CharacterCount value={name} limit={existingName?Math.max(TEXT_LIMITS.name,existingName.length):TEXT_LIMITS.name}/>}</span><input id="voter-name" autoComplete="username" value={name} maxLength={anonymous?undefined:nameInputLimit} onChange={e=>{setName(e.target.value);setPassword('');setError('');action.clearError();}} /></label>
              <label><span className="access-field-caption">{t('common.password')}</span><input id="voter-password" type="password" autoComplete="current-password" value={password}
                aria-describedby="voter-password-help" onChange={e=>{setPassword(e.target.value);setError('');action.clearError();}} /></label>
            </>}
          </div><div className="edit-actions access-actions">
            {signedIn?<button type="button" className="btn-secondary" disabled={saving||locked} onClick={reset}>{t('login.signOut')}</button>
              :<button type="submit" disabled={locked}>{locked?t('login.signingIn'):t('login.signIn')}</button>}
          </div></div>
          {!signedIn&&<p id="voter-password-help" className="field-help">{t(anonymous?'anonymous.login':'login.passwordHelp')}</p>}
        </fieldset>
      </form>
      {signedIn&&anonymous&&<p className="field-help">{t('anonymous.identity')}</p>}
      {signedIn&&<PersonalDataDownload pollId={pollId} tool={tool} session={session} disabled={saving||locked}/>}
      {!signedIn&&<ActionFeedback action={action} login />}
      {!signedIn&&error&&<p role="alert" className="error">{translateMessage(error)}</p>}
    </CollapsibleSegment>
    <div ref={availability} className="voter-availability" data-open={availabilityOpen}>
      <CollapsibleSegment title={t(sectionKey||(tool==='planner'?'vote.section':'group.voteSection'))} open={availabilityOpen}>
        <div className="voter-ballot" role="region" aria-label={t(ballotLabelKey||(tool==='planner'?'vote.availability':'group.preferences'))} tabIndex={-1} aria-busy={saving||connection==='checking'||undefined}>
          <Ballot key={(session?.voter||'guest')+(tool==='group-vote'?':'+votingRevision+':'+anonymityRevision+':'+JSON.stringify(Object.entries(dates).map(([id,option])=>[id,option.revision])):'')} dates={dates} myVotes={myVotes} onVote={castVote} feedback={feedback} remaining={remaining}
            {...ballotProps} disabled={readOnly||connection!=='ready'||saving||ballotProps.disabled} />
        </div>
        {feedback&&<span className="sr-only" role="status">{t(feedback.phase==='saving'?'action.saving':'vote.saved')}</span>}
        {signedIn&&(error?<p role="alert" className="error">{translateMessage(error)}</p>
          :!readOnly&&connection!=='ready'&&connection!=='saving'&&<p role="status" className="description">{t(connection==='checking'?'vote.checking':'vote.connectionRequired')}</p>)}
      </CollapsibleSegment>
    </div>
  </div>;
}
