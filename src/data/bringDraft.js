import {toolFor} from '../tools.js';
const key=toolFor('bring').namespace+':draft';
export function readBringDraft(){
  try{
    const value=JSON.parse(localStorage.getItem(key));
    return value&&Array.isArray(value.items)?{...value,items:value.items.filter(item=>item.label.trim()||item.description.trim()||Number(item.quantity)!==1)}:null;
  }catch{return null;}
}
export function saveBringDraft({title='',description='',organizerName='',anonymous=false,items=[]}){
  const safeItems=items.map(({id,label='',description='',quantity=1})=>({id,label,description,quantity}));
  try{localStorage.setItem(key,JSON.stringify({title,description,organizerName,anonymous,items:safeItems}));}catch{}
}
export function clearBringDraft(){try{localStorage.removeItem(key);}catch{}}
