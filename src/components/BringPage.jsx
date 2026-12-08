import React,{useEffect,useMemo,useRef,useState} from 'react';
import {t,translateMessage} from '../i18n/index.js';
import {errorMessage} from '../i18n/errors.js';
import {readLocal,project,watchPoll} from '../data/polls.js';
import {follow,sync,syncStatus,watchStatus} from '../data/sync.js';
import {usePlannerAction,revokeOrganizer} from '../data/actions.js';
import {readVoterSession,rememberVoterSession} from '../data/voterSession.js';
import {toolLink} from '../tools.js';
import {orderedItems,claimedAmount,bringShareText} from '../utils/bring.js';
import CollapsibleSegment from './CollapsibleSegment.jsx';
import {useAnonymousIdentity,displayedVoter} from '../data/anonymous.js';
import VoterForm from './VoterForm.jsx';
import BringClaims from './BringClaims.jsx';
import EditBringPanel from './EditBringPanel.jsx';
import SharePollButton from './SharePollButton.jsx';
import CopyButton from './CopyButton.jsx';
import ActionFeedback from './ActionFeedback.jsx';
import OrganizerUnlock from './OrganizerUnlock.jsx';
import OrganizerParticipants from './OrganizerParticipants.jsx';

export default function BringPage({pollId,share}){
  const [row,setRow]=useState(null),[status,setStatus]=useState(''),[error,setError]=useState(''),[session,setSession]=useState(()=>readVoterSession(pollId,'bring'));
  const [editing,setEditing]=useState(false);
  const [pendingEdit,setPendingEdit]=useState(null);
  const [claimScope,setClaimScope]=useState(null);
  const segment=useRef(null),authorization=useRef(false);
  const poll=useMemo(()=>project(row),[row]);
  useAnonymousIdentity(pollId,'bring',poll,session,next=>{rememberVoterSession(pollId,next,'bring');setSession(next);});
  const authorized=Boolean(session?.organizer&&poll?.organizer);authorization.current=authorized;
  useEffect(()=>{if(!authorized)setEditing(false);},[authorized]);
  function changeMode(next){
    if(next===editing)return;
    setPendingEdit(next);
    const commit=()=>{setEditing(next&&authorization.current);setPendingEdit(null);};
    if(segment.current){if(!segment.current.transitionContent(commit,next?'#edit-title':'button[value="edit"]'))setPendingEdit(null);}else commit();
  }
  const claimContext=JSON.stringify([session?.voter,poll?.anonymityRevision||0,Object.entries(poll?.items||{}).sort(([a],[b])=>a.localeCompare(b)).map(([id,item])=>[id,item.revision,item.quantity])]);
  const action=usePlannerAction('manage:'+pollId,(_result,command)=>{if(command.kind==='claim')setClaimScope(claimContext);else changeMode(false);},'bring');
  const scopedClaim=action.kind==='claim'&&(claimScope===null||claimScope===claimContext);
  const claimFeedback={phase:scopedClaim?(action.status==='busy'?'saving':action.status==='unknown'?'unconfirmed':action.error?'failed':'saved'):'idle',
    error:scopedClaim&&action.error?errorMessage(action.error):null,hasAnswers:Object.values(poll?.claims?.[displayedVoter(session)]||{}).some(quantity=>quantity>0)};
  useEffect(()=>{
    let active=true;
    const refresh=async()=>{try{const next=await readLocal(pollId,'bring');if(active)setRow(next);}catch(err){if(active)setError(errorMessage(err));}};
    const stop=watchPoll(pollId,refresh,'bring'),stopStatus=watchStatus(pollId,()=>setStatus(syncStatus(pollId)));
    refresh();const stopFollow=follow(pollId,'bring');
    return()=>{active=false;stop();stopStatus();stopFollow();};
  },[pollId]);
  function select(next){
    rememberVoterSession(pollId,next,'bring');setSession(next);
    if(!next){action.clearError();setEditing(false);revokeOrganizer(pollId,'bring').catch(err=>setError(errorMessage(err)));}
  }
  async function claim(item,quantity,expectedAmount){
    if(!session?.voter||editing||action.locked||poll.status!=='open')return;
    setClaimScope(claimContext);
    await action.run(pollId,'claim',{voter:session.voter,proof:session.proof,expectedAnonymityRevision:session.anonymityRevision||0,item:item.id,quantity,expectedAmount,expectedRevision:item.revision});
    await sync(pollId,'bring');
  }
  async function manage(kind,body,done){await action.run(pollId,kind,body,done);await sync(pollId,'bring');}
  if(!poll)return <main className="page planner-page" role="status">{translateMessage(error)||(row?.missing?t('bring.deleted'):status?.key==='sync.offline'?t('poll.notCached'):translateMessage(status))||t('poll.loading')}</main>;
  const link=toolLink(pollId,'bring'),items=orderedItems(poll.items);
  const claimsVisible=Boolean(!editing&&poll.status==='open'&&session?.voter&&poll.votes[displayedVoter(session)]&&(session.anonymityRevision||0)===(poll.anonymityRevision||0));
  if(share)return <main className="page planner-page"><h1>{t('bring.ready')}</h1><p>{poll.title}</p><div className="form"><fieldset className="share-link-segment"><legend>{t('share.link')}</legend><div className="planner-fields">
    <label className="planner-field"><span className="field-caption">{t('share.link')}</span><input readOnly type="url" value={link} onFocus={e=>e.target.select()}/></label>
    <div className="edit-actions"><CopyButton text={link} label={t('common.copyLink')}/><a className="btn btn-secondary" href={link}>{t('bring.open')}</a></div>
  </div></fieldset></div></main>;
  return <main className="page planner-page bring-page">
    <div className="lab eyebrow">{t('bring.eyebrow')}</div><div className="poll-heading"><h1>{poll.title}</h1><SharePollButton invitationLink={link} standingText={bringShareText(poll,link)}/></div>
    {poll.description&&<p className="description">{poll.description}</p>}
    {poll.status==='closed'&&<p className="description" role="status">{t('bring.closed')}</p>}
    <VoterForm pollId={pollId} tool="bring" dates={poll.items} participants={poll.votes} organizerName={poll.organizerName} anonymous={poll.anonymous} anonymityRevision={poll.anonymityRevision||0} session={session} onSelect={select} votingOpen={poll.status==='open'} readOnly={editing||pendingEdit===true} externallyBusy={action.locked}
      sectionKey="bring.claimSection" ballotLabelKey="bring.claimHeading" Ballot={BringClaims} ballotProps={{claims:poll.claims,voter:displayedVoter(session),onClaim:claim,saveStatus:claimFeedback,recoveryAction:scopedClaim?action:null,disabled:action.locked||status?.key!=='sync.synced'||!navigator.onLine}}/>
    {!editing&&(action.kind!=='claim'||action.status==='unknown'&&(!claimsVisible||!scopedClaim))&&<ActionFeedback action={action}/>}
    <div className="form poll-results"><CollapsibleSegment title={t('results.section')} open={items.length>0}>
      <div className="bring-overview">{items.map(item=>{
        const used=claimedAmount(poll.claims,item.id),people=Object.entries(poll.claims).filter(([,claims])=>claims[item.id]>0);
        return <article className="bring-overview__item" key={item.id}><div className="bring-overview__heading"><strong>{item.label}</strong><span>{t('bring.coverage',{claimed:used,quantity:item.quantity})}</span></div>
          {item.description&&<p className="description">{item.description}</p>}
          {people.length?<ul>{people.map(([voter,claims])=><li key={voter}><span>{poll.votes[voter]?.name}</span><span>{claims[item.id]}</span></li>)}</ul>:<p className="description">{t('bring.unclaimed')}</p>}
        </article>;
      })}</div>
      {status?.key!=='sync.synced'&&<p className="description poll-results__status" role="status">{translateMessage(status)}</p>}
      {error&&<p className="error" role="alert">{translateMessage(error)}</p>}
    </CollapsibleSegment></div>
    <OrganizerUnlock ref={segment} tool="bring" authorized={authorized} editing={editing} disabled={action.locked} onEdit={()=>changeMode(true)}
      secondaryAction={{value:poll.status==='open'?'close':'reopen',label:t(poll.status==='open'?'bring.close':'bring.reopen'),onClick:()=>manage(poll.status==='open'?'close':'reopen',{})}}>
        <EditBringPanel poll={poll} action={action} onSave={body=>manage('edit',body,()=>changeMode(false))} onCancel={()=>changeMode(false)}
          participants={<OrganizerParticipants participants={poll.votes} organizerId={poll.organizerVoter} tool="bring" action={action} disabled={action.locked} onRemove={voter=>manage('removeVoter',{voter})}/>}/>
    </OrganizerUnlock>
    {authorized&&!editing&&<p className="description retention-note">{t('tools.retention')}</p>}
  </main>;
}
