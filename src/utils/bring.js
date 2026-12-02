import {t} from '../i18n/index.js';

export const newBringItem=()=>({id:crypto.randomUUID(),label:'',description:'',quantity:1});
export const orderedItems=items=>Object.values(items||{}).sort((a,b)=>a.position-b.position);
export const validBringItems=items=>Array.isArray(items)&&items.length>0&&items.every(item=>item.label.trim()&&Number.isInteger(Number(item.quantity))&&Number(item.quantity)>0&&Number(item.quantity)<=999);
export const claimedAmount=(claims,itemId,except)=>Object.entries(claims||{}).reduce((sum,[voter,items])=>sum+(voter===except?0:Number(items[itemId]||0)),0);
export function bringShareText(poll,link){
  return [poll.title,...orderedItems(poll.items).map(item=>{
    const names=Object.entries(poll.claims||{}).filter(([,items])=>items[item.id]>0).map(([voter,items])=>`${poll.votes[voter]?.name||''} (${items[item.id]})`).join(', ');
    return `${item.label}: ${claimedAmount(poll.claims,item.id)}/${item.quantity}${names?' — '+names:''}`;
  }),t('bring.joinLink',{link})].join('\n');
}
