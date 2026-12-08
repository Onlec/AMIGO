import React,{useEffect,useMemo,useRef,useState} from 'react';
import {t,translateMessage,formatNumber} from '../i18n/index.js';
import {formatDay} from '../utils/dates.js';
import {errorMessage} from '../i18n/errors.js';
import {readLocal,project,watchPoll} from '../data/polls.js';
import {follow,syncStatus,watchStatus} from '../data/sync.js';
import {usePlannerAction,revokeOrganizer} from '../data/actions.js';
import {readVoterSession,rememberVoterSession} from '../data/voterSession.js';
import {toolLink} from '../tools.js';
import VoterForm from './VoterForm.jsx';
import DrawPersonal from './DrawPersonal.jsx';
import SharePollButton from './SharePollButton.jsx';
import CopyButton from './CopyButton.jsx';
import CollapsibleSegment from './CollapsibleSegment.jsx';
import OrganizerUnlock from './OrganizerUnlock.jsx';
import EditDrawPanel from './EditDrawPanel.jsx';
import ConfirmationDialog from './ConfirmationDialog.jsx';
import ActionFeedback from './ActionFeedback.jsx';
import Button from './Button.jsx';
import DrawExclusions from './DrawExclusions.jsx';
export default function DrawPage({pollId,share}){
 const [row,setRow]=useState(null),[session,setSession]=useState(()=>readVoterSession(pollId,'draw')),[status,setStatus]=useState(''),[error,setError]=useState(null),[mode,setMode]=useState('view'),[confirmation,setConfirmation]=useState(null);
 const segment=useRef(null),authorization=useRef(false),poll=useMemo(()=>project(row),[row]);
 const [pendingMode,setPendingMode]=useState(null);
 const authorized=Boolean(session?.organizer&&poll?.organizer);authorization.current=authorized;
 function changeMode(next){
  setPendingMode(next);
  const commit=()=>{setMode(next==='edit'&&authorization.current?'edit':'view');setPendingMode(null);};
  if(segment.current){if(!segment.current.transitionContent(commit,next==='edit'?'#edit-title':'button[value=edit]'))setPendingMode(null);}else commit();
 }
 const action=usePlannerAction('manage:'+pollId,()=>{setConfirmation(null);changeMode('view');},'draw');
 useEffect(()=>{
  let active=true;const refresh=async()=>{try{const next=await readLocal(pollId,'draw');if(active)setRow(next);}catch(err){if(active)setError(errorMessage(err));}};
  const stop=watchPoll(pollId,refresh,'draw'),stopStatus=watchStatus(pollId,()=>setStatus(syncStatus(pollId)));refresh();const stopFollow=follow(pollId,'draw');
  return()=>{active=false;stop();stopStatus();stopFollow();};
 },[pollId]);
 useEffect(()=>{if(!authorized){setMode('view');setConfirmation(null);}},[authorized]);
 function select(next){rememberVoterSession(pollId,next,'draw');setSession(next);if(!next){setMode('view');setConfirmation(null);revokeOrganizer(pollId,'draw').catch(err=>setError(errorMessage(err)));}}
 function run(kind,body={}){return action.run(pollId,kind,{expectedRevision:poll.revision,...body});}
 if(!poll)return <main className="page planner-page" role="status">{translateMessage(error)||translateMessage(status)||t('poll.loading')}</main>;
 const link=toolLink(pollId,'draw'),people=Object.entries(poll.votes),ready=people.length>=3&&people.every(([,person])=>person.claimed),editing=mode==='edit';
 const standing=[poll.title,t('draw.phase.'+poll.phase),people.map(([,person])=>person.name).join(', '),link].join('\n');
 if(share)return <main className="page planner-page"><div className="lab eyebrow">{t('draw.eyebrow')}</div><h1>{t('draw.ready')}</h1><p className="description">{poll.title}</p><div className="form"><fieldset className="share-link-segment"><legend>{t('share.link')}</legend><div className="planner-fields"><label className="planner-field"><span className="field-caption">{t('share.link')}</span><input readOnly type="url" value={link} onFocus={event=>event.target.select()}/></label><div className="edit-actions"><CopyButton text={link} label={t('common.copyLink')}/><a className="btn btn-secondary" href={link}>{t('draw.open')}</a></div></div></fieldset></div></main>;
 return <main className="page planner-page draw-page"><div className="lab eyebrow">{t('draw.eyebrow')}</div><div className="poll-heading"><h1>{poll.title}</h1><SharePollButton invitationLink={link} standingText={standing}/></div>
  {poll.description&&<p className="description">{poll.description}</p>}
  <p className="description draw-event-status">{t('draw.phase.'+poll.phase)}{poll.budget!==null&&<> · {formatNumber(Number(poll.budget),{style:'currency',currency:'EUR'})}</>}{poll.giftDate&&<> · {formatDay(poll.giftDate)}</>}</p>
  <VoterForm pollId={pollId} tool="draw" dates={poll.votes} participants={poll.votes} organizerName={poll.organizerName} session={session} onSelect={select} readOnly={editing||pendingMode==='edit'} votingOpen sectionKey="draw.personalSection" ballotLabelKey="draw.personalHeading" externallyBusy={action.locked}
   nameOptions={poll.mode==='roster'?[...people.map(([,person])=>person.name),...(!poll.organizerVoter?[poll.organizerName]:[])]:null}
   Ballot={DrawPersonal} ballotKey={(session?.voter||'guest')+':'+session?.proof} ballotProps={{pollId,poll,session,onSave:run,action,disabled:action.locked||status?.key!=='sync.synced'||!navigator.onLine}}/>
  <div className="form poll-results"><CollapsibleSegment title={t('results.section')} open={people.length>0}><ul className="draw-roster">{people.map(([id,person])=><li key={id}><strong>{person.name}{id===session?.voter?t('results.you'):''}</strong><span className="description">{t(person.claimed?'draw.claimed':'draw.unclaimed')}</span></li>)}</ul>{status?.key!=='sync.synced'&&<p className="description poll-results__status" role="status">{translateMessage(status)}</p>}{error&&<p className="error" role="alert">{translateMessage(error)}</p>}</CollapsibleSegment></div>
  <OrganizerUnlock ref={segment} tool="draw" authorized={authorized} editing={editing} disabled={action.locked} onEdit={()=>changeMode('edit')}
   actions={poll.phase==='open'&&poll.mode==='open'?<Button value="close" disabled={action.locked||!ready} onClick={()=>setConfirmation({kind:'close',revision:poll.revision})}>{t('draw.close')}</Button>:poll.phase==='drawn'?<Button value="reset" variant="secondary" disabled={action.locked} onClick={()=>setConfirmation({kind:'reset',revision:poll.revision})}>{t('draw.reset')}</Button>:<><Button value="draw" disabled={action.locked||people.length<3} onClick={()=>setConfirmation({kind:'draw',revision:poll.revision})}>{t('draw.start')}</Button>{poll.phase==='closed'&&<Button value="reopen" variant="secondary" disabled={action.locked} onClick={()=>run('reopen')}>{t('draw.reopen')}</Button>}</>}
   overview={authorized&&(poll.phase!=='drawn'||(action.error&&action.kind!=='savePersonal'&&!confirmation))&&<div className="draw-management">
   {poll.phase==='open'&&poll.mode==='open'?<p className="description">{t(ready?'draw.closeHelp':'draw.waitHelp')}</p>:poll.phase==='closed'||poll.phase==='open'?<>
    {poll.mode==='roster'&&poll.phase==='open'&&<p className="description">{t('draw.rosterPrepareHelp')}</p>}
    <DrawExclusions people={people.map(([id,person])=>({id,name:person.name}))} exclusions={poll.exclusions} onAdd={(a,b)=>run('exclusion',{a,b,enabled:true})} onRemove={(a,b)=>run('exclusion',{a,b,enabled:false})} disabled={action.locked}/>
   </>:null}
   {action.kind!=='savePersonal'&&!confirmation&&<ActionFeedback action={action}/>}
  </div>}>
   <EditDrawPanel key={pollId+':'+mode} poll={poll} pollId={pollId} action={action} onAction={run} onCancel={()=>changeMode('view')} onSaved={identity=>{if(identity)select(identity);changeMode('view');}}/>
  </OrganizerUnlock>
  <ConfirmationDialog open={Boolean(confirmation)} title={t('draw.confirm.'+(confirmation?.kind||'close'))} destructive={confirmation?.kind==='reset'} busy={action.locked} onCancel={()=>setConfirmation(null)}
   onConfirm={async()=>{const result=await action.run(pollId,confirmation.kind,{expectedRevision:confirmation.revision,confirm:true});if(result?.accepted)setConfirmation(null);}} feedback={<ActionFeedback action={action}/>} restoreFocus={()=>document.querySelector('.organizer-actions button[value="'+(confirmation?.kind||'edit')+'"]')||document.querySelector('.organizer-actions button')}>
   <p>{t('draw.confirmHelp.'+(confirmation?.kind||'close'))}</p>
  </ConfirmationDialog>
  {authorized&&!editing&&<p className="description retention-note">{t('tools.retention')}</p>}
 </main>;
}
