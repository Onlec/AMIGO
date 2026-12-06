// A browser-profile preference only: no names, credentials or event identities.
export const ACCESS_EXPLANATION_KEY='amigo-access-explanation-v1';
export function accessExplanationHidden(){
  try{return localStorage.getItem(ACCESS_EXPLANATION_KEY)==='hidden';}catch{return false;}
}
export function rememberAccessExplanation(hidden){
  try{if(hidden)localStorage.setItem(ACCESS_EXPLANATION_KEY,'hidden');else localStorage.removeItem(ACCESS_EXPLANATION_KEY);}catch{/* Continue even when browser storage is unavailable. */}
}
