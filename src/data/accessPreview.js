import {connect,rpc} from './backend.js';
export async function previewAccess(p,tool,body){
 if(!navigator.onLine)throw Object.assign(new Error('action.onlineRequired'),{localizationKey:'action.onlineRequired'});
 await connect();
 return rpc('amigo_access_preview',{p,tool,body});
}
