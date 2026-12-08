import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { t, message, translateMessage } from '../i18n/index.js';
import { errorMessage,loginRejection } from '../i18n/errors.js';
import {previewAccess} from '../data/accessPreview.js';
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
import FieldCaption from './FieldCaption.jsx';
import PersonalDataDownload from './PersonalDataDownload.jsx';
import RecoveryAccess from './RecoveryAccess.jsx';
import useAccessExplanation from './useAccessExplanation.jsx';
import {TEXT_LIMITS,textLimitError} from '../utils/textLimits.js';

const normalize=name=>name.trim().toLowerCase();
export default function VoterForm({ pollId, dates, participants, session, onSelect, active=true, votingOpen=true, readOnly=false, tool='planner', Ballot=VoteCalendar, ballotProps={}, sectionKey, ballotLabelKey, externallyBusy=false, organizerName='', anonymous=false, anonymityRevision=0, votingRevision=0,nameOptions=null,ballotKey=null }) {
  const access=useAccessExplanation();
  const [name,setName]=useState(session?.name||'');
  const [password,setPassword]=useState('');
  const [claimName,setClaimName]=useState(''),[claimError,setClaimError]=useState('');
  const [preparing,setPreparing]=useState(false);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [saveAttempt,setSaveAttempt]=useState(null);
  const segment=useRef(null),availability=useRef(null),votePending=useRef(false);
  const action=usePlannerAction('login:'+pollId, result=>{
    segment.current.transitionContent(()=>{onSelect(result.session);setName(result.session.name);setPassword('');},
      ()=>availability.current?.querySelector('.voter-ballot'));
  }, tool);
  const connection=useSyncExternalStore(useCallback(listener=>watchVoting(pollId,listener),[pollId]),useCallback(()=>votingStatus(pollId),[pollId]));
  const [id]=Object.entries(participants).find(([,person])=>normalize(person.name)===normalize(name))||[];
  const claiming=tool==='draw'&&Boolean(nameOptions)&&Boolean(id)&&participants[id].claimed===false;
  const knownNames=[organizerName,...Object.values(participants).map(person=>person.name)];
  const existingName=knownNames.find(value=>normalize(value)===normalize(name));
  const nameInputLimit=Math.max(TEXT_LIMITS.name,...knownNames.map(value=>value.length));
  const person=participants[displayedVoter(session)];
  const votingSignedIn=Boolean(session&&person&&(session.anonymityRevision||0)===anonymityRevision);
  const signedIn=votingSignedIn||Boolean(session?.organizer);
  const signInName=session?.signInName||(anonymous&&session?.voter?null:person?.name||session?.name);
  const availabilityOpen=active&&votingOpen&&votingSignedIn&&!readOnly;
  const locked=preparing||action.locked||externallyBusy;
  const nameError=['validation.nameRequired','limits.name'].includes(error?.key)?error:null;
  const passwordError=error?.key==='validation.passwordRequired'?error:null;
  const myVotes=parseVotes(person?.votesJson);
  const saveScope=JSON.stringify([tool,pollId,session?.voter,anonymityRevision,votingRevision,Object.entries(dates).sort(([a],[b])=>a.localeCompare(b)).map(([id,option])=>[id,option.revision,option.time])]);
  const attempt=saveAttempt?.scope===saveScope?saveAttempt:null;
  const savedAnswers=JSON.stringify(myVotes);
  const {saveStatus:ballotSaveStatus,...otherBallotProps}=ballotProps;
  useEffect(()=>{
    // A lost response is only confirmed by a fresh read matching the submitted
    // answers. Reconnection alone must not turn a rejected change into "saved".
    if(connection==='ready'&&attempt?.phase==='unconfirmed'&&Object.entries(attempt.changes).every(([id,value])=>(myVotes[id]||'none')===value)){
      setSaveAttempt(current=>current?.scope===saveScope?{...current,phase:'saved'}:current);setError('');
    }
  },[connection,saveScope,attempt,savedAnswers]);
  function reset(){
    onSelect(null);
    segment.current.transitionContent(()=>{setName('');setClaimName('');setClaimError('');setPassword('');setError('');setSaveAttempt(null);},'.voter-credentials input');
  }
  async function signIn(event){
    event.preventDefault();if(locked)return;setError('');setClaimError('');const form=event.currentTarget;
    if(!name.trim()){setError(message('validation.nameRequired'));document.getElementById('voter-name')?.focus();return;}
    // In anonymous mode only the server knows whether this is an existing name.
    // It enforces new-name limits while allowing existing longer login names.
    if(!anonymous&&!existingName&&textLimitError(name,'name')){setError(message('limits.name'));document.getElementById('voter-name')?.focus();return;}
    if(!password){setError(message('validation.passwordRequired'));document.getElementById('voter-password')?.focus();return;}
    if(claiming&&(!claimName.trim()||textLimitError(claimName,'name'))){setClaimError(!claimName.trim()?'validation.nameRequired':'limits.name');document.getElementById('voter-claim-name')?.focus();return;}
    setPreparing(true);
    try{
      const salt=anonymous||tool==='draw'?await participantSalt(pollId,tool,name.trim()):id||crypto.randomUUID();
      const credentials=await voterSession(pollId,salt,password);
      const organizerProof=await hashPassword(pollId,password);
      const body={...credentials,name:name.trim(),organizerProof,...(claiming&&{newName:claimName.trim()})};
      const preview=await previewAccess(pollId,tool,body);
      if(preview.newAccess&&!access.allowSubmit(form,{name:preview.name,password}))return;
      await action.run(pollId,'signIn',body,result=>{
        const verified={...result.session,...(result.session?.voter&&{proof:result.session.proof||credentials.proof})};
        segment.current.transitionContent(()=>{onSelect(verified);setName(verified.name);setPassword('');},
          ()=>verified.voter&&votingOpen?availability.current?.querySelector('.voter-ballot'):document.querySelector('.voter-credentials button'));
      });
    }catch(err){setError(loginRejection(errorMessage(err)));}finally{setPreparing(false);}
  }
  async function castVote(day,value,ballot){
    if(!votingSignedIn||!votingOpen||readOnly||votePending.current)return;
    const changes=ballot||{[day]:value};
    if(connection!=='ready'){setError(message('vote.connectionRequired'));setSaveAttempt({scope:saveScope,phase:'failed',changes});return false;}
    setError('');setSaveAttempt({scope:saveScope,phase:'saving',changes});setSaving(true);votePending.current=true;
    try{
      await submitVote(pollId,{voter:session.voter,publicVoter:displayedVoter(session),proof:session.proof,expectedAnonymityRevision:session.anonymityRevision||0,changes,expectedVotingRevision:votingRevision,...(tool==='planner'?{expectedTimes:Object.fromEntries(Object.keys(changes).map(id=>[id,dates[id]?.time||'']))}:{expectedRevisions:Object.fromEntries(Object.keys(changes).map(id=>[id,dates[id]?.revision]))})},tool);
      setSaveAttempt({scope:saveScope,phase:'saved',changes});
      return true;
    }catch(err){const detail=errorMessage(err);setError(detail);setSaveAttempt({scope:saveScope,phase:detail.key==='vote.unconfirmed'?'unconfirmed':'failed',changes});return false;}
    finally{votePending.current=false;setSaving(false);}
  }
  return <div className="form">
    {access.dialog}
    <CollapsibleSegment ref={segment} title={t('login.section')} open={active}>
      <form onSubmit={signIn} noValidate aria-busy={locked||undefined}>
        <fieldset className="voter-credentials" disabled={locked}>
          <div className={'access-row'+(!signedIn?' access-row--login':'')+(claiming?' access-row--claim':'')}><div className="access-fields">
            {signedIn?<p>{signInName?<>{t('login.signedIn')} <strong>{signInName}</strong></>:t('login.signedInWithoutName')}{session.organizer?t('login.organizerSuffix'):''}.</p>:<>
              <label htmlFor="voter-name"><FieldCaption className="access-field-caption" label={t(nameOptions?'draw.whichName':'common.name')} labelId="voter-name-label" error={nameError?translateMessage(nameError):null} errorId="voter-name-error">{!anonymous&&!nameOptions&&<CharacterCount value={name} limit={existingName?Math.max(TEXT_LIMITS.name,existingName.length):TEXT_LIMITS.name}/>}</FieldCaption>{nameOptions?<select id="voter-name" value={name} aria-labelledby="voter-name-label" aria-invalid={Boolean(nameError)||undefined} aria-describedby={nameError?'voter-name-error':undefined} onChange={e=>{setName(e.target.value);setClaimName(e.target.value);setClaimError('');setPassword('');setError('');action.clearError();}}><option value="">{t('draw.chooseName')}</option>{nameOptions.map(value=><option key={value} value={value}>{value}</option>)}</select>:<input id="voter-name" autoComplete="username" value={name} maxLength={anonymous?undefined:nameInputLimit}
                aria-labelledby="voter-name-label" aria-invalid={Boolean(nameError)||undefined} aria-describedby={nameError?'voter-name-error':undefined} onChange={e=>{setName(e.target.value);setPassword('');setError('');action.clearError();}} />}</label>
              {claiming&&<label htmlFor="voter-claim-name"><FieldCaption className="access-field-caption" label={t('draw.claimName')} labelId="voter-claim-name-label" error={claimError?t(claimError):null} errorId="voter-claim-name-error"/><input id="voter-claim-name" autoComplete="username" value={claimName} maxLength={TEXT_LIMITS.name} aria-labelledby="voter-claim-name-label" aria-invalid={Boolean(claimError)||undefined} aria-describedby={'voter-claim-name-help'+(claimError?' voter-claim-name-error':'')} onChange={event=>{setClaimName(event.target.value);setClaimError('');setError('');}}/><span className="field-help" id="voter-claim-name-help">{t('draw.claimNameHelp')}</span></label>}
              <label htmlFor="voter-password"><FieldCaption className="access-field-caption" label={t('common.password')} labelId="voter-password-label" error={passwordError?translateMessage(passwordError):null} errorId="voter-password-error"/><input id="voter-password" type="password" autoComplete="current-password" value={password}
                aria-labelledby="voter-password-label" aria-invalid={Boolean(passwordError)||undefined} aria-describedby={'voter-password-help'+(passwordError?' voter-password-error':'')} onChange={e=>{setPassword(e.target.value);setError('');action.clearError();}} /></label>
            </>}
          </div><div className="edit-actions access-actions">
            {signedIn?<button type="button" className="btn-secondary" disabled={saving||locked} onClick={reset}>{t('login.signOut')}</button>
              :<button type="submit" disabled={locked}>{locked?t('login.signingIn'):t('login.signIn')}</button>}
          </div></div>
        </fieldset>
      </form>
      {!signedIn&&<div id="voter-password-help" className="login-help">
        <p className="field-help login-help__measure" aria-hidden="true">{t(anonymous?'anonymous.login':'login.passwordHelp')}</p>
        <div className="login-help__content">
          {action.error?<ActionFeedback action={action} login />
            :error&&!nameError&&!passwordError?<ActionFeedback action={{error:{localizationKey:error.key}}} login/>
            :<p className="field-help">{t(anonymous?'anonymous.login':'login.passwordHelp')}</p>}
        </div>
      </div>}
      {signedIn&&anonymous&&person?.name&&<p className="field-help anonymous-voting-name">{t('anonymous.votingAs')} <strong>{person.name}</strong>.</p>}
      {signedIn&&tool==='draw'&&person?.name&&person.name!==signInName&&<p className="field-help">{t('draw.displayAs')} <strong>{person.name}</strong>.</p>}
      <RecoveryAccess pollId={pollId} tool={tool} session={signedIn?session:null} name={signedIn?signInName||'':name} disabled={saving||locked}
        onRecovered={next=>{onSelect(next);setName(next.name||'');setPassword('');setError('');setSaveAttempt(null);}}/>
      {signedIn&&<PersonalDataDownload pollId={pollId} tool={tool} session={session} disabled={saving||locked}/>}
    </CollapsibleSegment>
    <div ref={availability} className="voter-availability" data-open={availabilityOpen}>
      <CollapsibleSegment title={t(sectionKey||(tool==='planner'?'vote.section':'group.voteSection'))} open={availabilityOpen}>
        <div className="voter-ballot" role="region" aria-label={t(ballotLabelKey||(tool==='planner'?'vote.availability':'group.preferences'))} tabIndex={-1} aria-busy={saving||connection==='checking'||undefined}>
          <Ballot key={ballotKey??(session?.voter||'guest')+':'+saveScope} dates={dates} myVotes={myVotes} onVote={castVote}
            saveStatus={{saving,phase:attempt?.phase||'idle',connection,hasAnswers:Object.keys(myVotes).some(id=>dates[id]),error:attempt?error:null,...ballotSaveStatus}}
            {...otherBallotProps} disabled={readOnly||connection!=='ready'||saving||ballotProps.disabled} />
        </div>
      </CollapsibleSegment>
    </div>
  </div>;
}
