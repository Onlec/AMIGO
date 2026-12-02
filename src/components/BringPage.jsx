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

export default function BringPage({pollId,share}){
  const [row,setRow]=useState(null),[status,setStatus]=useState(''),[error,setError]=useState(''),[session,setSession]=useState(()=>readVoterSession(pollId,'bring'));
  const [editing,setEditing]=useState(false),[remove,setRemove]=useState(null);
  const segment=useRef(null),authorization=useRef(false);
  const poll=useMemo(()=>project(row),[row]);
  useAnonymousIdentity(pollId,'bring',poll,session,next=>{rememberVoterSession(pollId,next,'bring');setSession(next);});
  const authorized=Boolean(session?.organizer&&poll?.organizer);authorization.current=authorized;
  useEffect(()=>{if(!authorized){setEditing(false);setRemove(null);}},[authorized]);
  function changeMode(next){
    if(next===editing)return;
    segment.current?.transitionContent(()=>{setEditing(next&&authorization.current);setRemove(null);},next?'#edit-title':'button[value="edit"]');
  }
  const action=usePlannerAction('manage:'+pollId,()=>changeMode(false),'bring');
  useEffect(()=>{
    let active=true;
    const refresh=async()=>{try{const next=await readLocal(pollId,'bring');if(active)setRow(next);}catch(err){if(active)setError(errorMessage(err));}};
    const stop=watchPoll(pollId,refresh,'bring'),stopStatus=watchStatus(pollId,()=>setStatus(syncStatus(pollId)));
    refresh();const stopFollow=follow(pollId,'bring');
    return()=>{active=false;stop();stopStatus();stopFollow();};
  },[pollId]);
  function select(next){
    rememberVoterSession(pollId,next,'bring');setSession(next);
    if(!next){setEditing(false);setRemove(null);revokeOrganizer(pollId,'bring').catch(err=>setError(errorMessage(err)));}
  }
  async function claim(item,quantity,expectedAmount){
    if(!session?.voter||editing||poll.status!=='open')return;
    await action.run(pollId,'claim',{voter:session.voter,proof:session.proof,expectedAnonymityRevision:session.anonymityRevision||0,item:item.id,quantity,expectedAmount,expectedRevision:item.revision});
    await sync(pollId,'bring');
  }
  async function manage(kind,body,done){await action.run(pollId,kind,body,done);await sync(pollId,'bring');}
  if(!poll)return <main className="page planner-page" role="status">{translateMessage(error)||(row?.missing?t('bring.deleted'):status?.key==='sync.offline'?t('poll.notCached'):translateMessage(status))||t('poll.loading')}</main>;
  const link=toolLink(pollId,'bring'),items=orderedItems(poll.items);
  if(share)return <main className="page planner-page"><h1>{t('bring.ready')}</h1><p>{poll.title}</p><div className="form"><fieldset className="share-link-segment"><legend>{t('share.link')}</legend><div className="planner-fields">
    <label className="planner-field"><span className="field-caption">{t('share.link')}</span><input readOnly type="url" value={link} onFocus={e=>e.target.select()}/></label>
    <div className="edit-actions"><CopyButton text={link} label={t('common.copyLink')}/><a className="btn btn-secondary" href={link}>{t('bring.open')}</a></div>
  </div></fieldset></div></main>;
  return <main className="page planner-page bring-page">
    <div className="lab eyebrow">{t('bring.eyebrow')}</div><div className="poll-heading"><h1>{poll.title}</h1><SharePollButton poll={poll} invitationLink={link} standingText={bringShareText(poll,link)}/></div>
    {poll.description&&<p className="description">{poll.description}</p>}
    {poll.status==='closed'&&<p className="description" role="status">{t('bring.closed')}</p>}
    <VoterForm pollId={pollId} tool="bring" dates={poll.items} participants={poll.votes} organizerName={poll.organizerName} anonymous={poll.anonymous} anonymityRevision={poll.anonymityRevision||0} session={session} onSelect={select} votingOpen={poll.status==='open'} readOnly={editing} externallyBusy={action.locked}
      sectionKey="bring.claimSection" ballotLabelKey="bring.claimHeading" Ballot={BringClaims} ballotProps={{claims:poll.claims,voter:displayedVoter(session),onClaim:claim,disabled:action.locked||status?.key!=='sync.synced'||!navigator.onLine}}/>
    {!editing&&<ActionFeedback action={action}/>}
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
    <div className="form unlock-form"><CollapsibleSegment ref={segment} title={t('organizer.section')} open={authorized}>
      {editing?<>
        <EditBringPanel poll={poll} action={action} onSave={body=>manage('edit',body,()=>changeMode(false))} onCancel={()=>changeMode(false)}/>
        {Object.keys(poll.votes).some(id=>id!==poll.organizerVoter)&&<div className="bring-members"><h3>{t('bring.participants')}</h3>
          {Object.entries(poll.votes).filter(([id])=>id!==poll.organizerVoter).map(([id,person])=><div className="bring-member" key={id}><span>{person.name}</span><button type="button" className="btn-secondary" disabled={action.locked} onClick={()=>setRemove(id)}>{t('bring.removeParticipant')}</button></div>)}
          {remove&&<div className="bring-remove-confirm"><p>{t('bring.confirmRemoval',{name:poll.votes[remove]?.name||''})}</p><div className="edit-actions"><button type="button" className="btn-danger" disabled={action.locked} onClick={()=>manage('removeVoter',{voter:remove},()=>setRemove(null))}>{t('common.confirm')}</button><button type="button" className="btn-secondary" disabled={action.locked} onClick={()=>setRemove(null)}>{t('common.cancel')}</button></div></div>}
        </div>}
      </>:<div className="edit-actions access-actions organizer-actions"><button type="button" value="edit" disabled={action.locked} onClick={()=>changeMode(true)}>{t('common.edit')}</button><button type="button" className="btn-secondary" disabled={action.locked} onClick={()=>manage(poll.status==='open'?'close':'reopen',{})}>{t(poll.status==='open'?'bring.close':'bring.reopen')}</button></div>}
    </CollapsibleSegment></div>
    {authorized&&!editing&&<p className="description retention-note">{t('tools.retention')}</p>}
  </main>;
}
