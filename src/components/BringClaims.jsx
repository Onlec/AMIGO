import React,{useState} from 'react';
import {t} from '../i18n/index.js';
import {orderedItems,claimedAmount} from '../utils/bring.js';
import BringSaveStatus from './BringSaveStatus.jsx';

function Item({item,claims,voter,disabled,onClaim,onDraft}){
  const mine=Number(claims[voter]?.[item.id]||0),used=claimedAmount(claims,item.id),available=item.quantity-used;
  const [amount,setAmount]=useState(mine||1);
  return <article className="date-card bring-card" data-item={item.id}>
    <div className="choice-card__content"><strong>{item.label}</strong>
      {item.description&&<p className="description">{item.description}</p>}
    </div>
    <div className="bring-card__summary">
      <p className="description bring-card__status">{t('bring.coverage',{claimed:used,quantity:item.quantity})} · {t(available>0?'bring.remaining':'bring.full',{count:available})}</p>
      {mine>0&&<p className="bring-mine">{t('bring.yours',{count:mine})}</p>}
    </div>
    <div className="bring-claim-actions">
      {(available>0||mine>0)&&<form onSubmit={event=>{event.preventDefault();onClaim(item,Number(amount),mine);}}>
        <label className="bring-amount"><span>{t('bring.quantity')}</span><input aria-label={t('bring.amountFor',{item:item.label})} type="number" min="1" max={available+mine} step="1" value={amount} disabled={disabled} onChange={e=>{setAmount(e.target.value);onDraft(e.target.value);}}/></label>
        <button type="submit" disabled={disabled||!Number.isInteger(Number(amount))||Number(amount)<1||Number(amount)>available+mine||Number(amount)===mine}>{t(mine?'common.save':'bring.take')}</button>
      </form>}
      {mine>0&&<button type="button" className="text-button" disabled={disabled} onClick={()=>onClaim(item,0,mine)}>{t('bring.release')}</button>}
    </div>
  </article>;
}
export default function BringClaims({dates:items,claims,voter,disabled,onClaim,saveStatus,recoveryAction}){
  const [drafts,setDrafts]=useState({});
  const dirty=Object.values(items).some(item=>{const draft=drafts[item.id],mine=Number(claims[voter]?.[item.id]||0);return draft&&draft.revision===item.revision&&draft.expectedAmount===mine&&draft.amount!==mine;});
  return <>
    <div className="choice-cards bring-cards">{orderedItems(items).map(item=><Item key={item.id+':'+item.revision+':'+(claims[voter]?.[item.id]||0)} item={item} claims={claims} voter={voter} disabled={disabled} onClaim={onClaim}
      onDraft={amount=>setDrafts(current=>({...current,[item.id]:{amount:amount.trim()===''?null:Number(amount),expectedAmount:Number(claims[voter]?.[item.id]||0),revision:item.revision}}))}/>)}</div>
    <BringSaveStatus status={{...saveStatus,dirty,phase:dirty&&saveStatus?.phase==='saved'?'idle':saveStatus?.phase}} action={recoveryAction}/>
  </>;
}
