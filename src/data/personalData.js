import {client,connect,rpc} from './backend.js';
import {flushLogout} from './actions.js';
import {buildPersonalDataExport} from '../utils/personalData.js';

const failure=key=>Object.assign(new Error(key),{localizationKey:key});
export async function exportParticipation(id,tool,session,signal){
  const controller=new AbortController();
  const abort=()=>controller.abort();
  signal?.addEventListener('abort',abort,{once:true});
  if(signal?.aborted)abort();
  let timer;
  const check=()=>{
    if(controller.signal.aborted)throw new DOMException('Aborted','AbortError');
    if(!navigator.onLine||!client)throw failure('dataExport.onlineRequired');
  };
  const work=async()=>{
    check();
    if(!session||(session.voter&&!session.proof)||(!session.voter&&!session.organizer))throw failure('dataExport.signInRequired');
    await connect();check();await flushLogout(id,tool);check();
    // Use fresh private server data; never export the public overview or cached rows.
    const record=await rpc('amigo_export_participation',{p:id,tool,body:{voter:session.voter||null,proof:session.proof||null}},controller.signal);
    check();
    return buildPersonalDataExport([record]);
  };
  try{
    const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(failure('dataExport.failed'));},10000);});
    return await Promise.race([work(),deadline]);
  }finally{
    clearTimeout(timer);controller.abort();signal?.removeEventListener('abort',abort);
  }
}

export function downloadPersonalData(document,id,tool){
  const blob=new Blob([JSON.stringify(document,null,2)+'\n'],{type:'application/json;charset=utf-8'});
  const url=URL.createObjectURL(blob),link=window.document.createElement('a');
  link.href=url;link.download=`amigo-my-data-${tool}-${id}.json`;link.hidden=true;
  window.document.body.append(link);link.click();link.remove();
  // Keep the object URL alive long enough for the browser to start the download.
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
