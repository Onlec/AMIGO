export const normalizeRecoveryCode=code=>code.replace(/[\s-]/g,'').toLowerCase();
export function newRecoveryCode(){
  return Array.from(crypto.getRandomValues(new Uint8Array(32)),byte=>byte.toString(16).padStart(2,'0')).join('').toUpperCase().match(/.{4}/g).join('-');
}
export async function recoveryProof(id,tool,code){
  const raw=normalizeRecoveryCode(code);
  if(!/^[a-f0-9]{64}$/.test(raw))throw Object.assign(new Error('recovery.invalid'),{localizationKey:'recovery.invalid'});
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('amigo-recovery/'+tool+'/'+id+'/'+raw));
  return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
}
