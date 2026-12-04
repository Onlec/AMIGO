import {participantSalt} from './anonymous.js';
import {hashPassword} from '../utils/password.js';
import {newRecoveryCode,recoveryProof} from '../utils/recovery.js';
export async function recoveryRequest(id,tool,{kind,name,session,code,password}){
  const nextCode=newRecoveryCode(),nextRecoveryProof=await recoveryProof(id,tool,nextCode);
  const body={name:name.trim(),nextRecoveryProof,...(session&&{voter:session.voter,proof:session.proof})};
  if(kind==='reset')body.recoveryProof=await recoveryProof(id,tool,code);
  if(kind!=='issue'){
    body.voter=await participantSalt(id,tool,name.trim());
    body.newProof=await hashPassword(id+'/voter/'+body.voter,password);
    body.newOrganizerProof=await hashPassword(id,password);
  }
  return {body,nextCode};
}
