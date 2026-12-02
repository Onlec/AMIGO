import { parseVotes } from './votes.js';
import { t } from '../i18n/index.js';

export const orderedChoices = options => Object.values(options).sort((a,b)=>a.position-b.position);
export const validChoices = options => options.length>=2 && options.every(option=>option.label.trim());
export function affectedChoiceAnswers(poll, options, removeOwn=false) {
  const next=new Map(options.map(option=>[option.id,option]));
  const affected=new Set(Object.values(poll.options).filter(option=>{
    const value=next.get(option.id);
    return !value || value.label.trim()!==option.label || value.description.trim()!==option.description;
  }).map(option=>option.id));
  return Object.entries(poll.votes).reduce((count,[id,voter])=>{
    const answers=Object.entries(parseVotes(voter.votesJson)).filter(([option,value])=>poll.options[option]&&['yes','maybe','no'].includes(value));
    const incomplete=poll.requireAll&&answers.filter(([option])=>next.has(option)&&!affected.has(option)).length!==options.length;
    return count+answers.filter(([option])=>incomplete||affected.has(option)||(removeOwn&&id===poll.organizerVoter)).length;
  },0);
}
export function choiceTally(options,votes) {
  return Object.fromEntries(Object.keys(options).map(id=>[id,Object.fromEntries(['yes','maybe','no'].map(value=>[value,Object.values(votes).filter(voter=>parseVotes(voter.votesJson)[id]===value).length]))]));
}
export function choiceShareText(poll,link) {
  const people=Object.values(poll.votes);
  const responded=people.filter(person=>Object.entries(parseVotes(person.votesJson)).some(([id,value])=>poll.options[id]&&['yes','maybe','no'].includes(value)));
  const tally=choiceTally(poll.options,poll.votes);
  return [t('share.progress',{title:poll.title,voted:responded.length,total:people.length}),'',
    ...orderedChoices(poll.options).map(option=>`${option.label} — ${['multiple','single'].includes(poll.votingMode)?t('group.selectionCount',{count:tally[option.id].yes}):poll.votingMode==='yes-no'?`${tally[option.id].yes} ✓ · ${tally[option.id].no} ✕`:`${tally[option.id].yes} ✓ · ${tally[option.id].maybe} ? · ${tally[option.id].no} ✕`}${poll.finalOptionId===option.id?' · '+t('group.finalLabel'):''}`),'',
    responded.map(person=>person.name).join(', '),t('group.join')+': '+link].join('\n');
}
