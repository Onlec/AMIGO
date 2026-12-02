import test from 'node:test';
import assert from 'node:assert/strict';
import {orderedChoices,validChoices,affectedChoiceAnswers,choiceTally,choiceShareText} from '../src/utils/choices.js';
import {saveChoiceDraft,readChoiceDraft,clearChoiceDraft} from '../src/data/choiceDraft.js';
import {toolFor} from '../src/tools.js';
import {setLocale} from '../src/i18n/index.js';
const options={a:{id:'a',label:'Restaurant A',description:'Terrace',position:0,revision:1},b:{id:'b',label:'Restaurant B',description:'',position:1,revision:1}};
const poll={title:'Dinner',options,organizerVoter:'owner',votes:{owner:{name:'Mark',votesJson:'{"a":"yes","b":"maybe"}'},guest:{name:'Guest',votesJson:'{"b":"no","deleted":"yes"}'}}};
test('choices preserve input order and require two nonempty names',()=>{
  assert.deepEqual(orderedChoices({b:options.b,a:options.a}).map(option=>option.id),['a','b']);
  assert.equal(validChoices(orderedChoices(options)),true);
  assert.equal(validChoices([options.a]),false);
  assert.equal(validChoices([options.a,{...options.b,label:' '}]),false);
});
test('changed choice invalidation counts only affected current answers once',()=>{
  assert.equal(affectedChoiceAnswers(poll,[{...options.a,label:'Other'},options.b]),1);
  assert.equal(affectedChoiceAnswers(poll,[options.a,{...options.b,description:'Different'}]),2);
  assert.equal(affectedChoiceAnswers(poll,[{...options.a,label:'Other'},options.b],true),2);
  assert.equal(affectedChoiceAnswers(poll,[options.b]),1);
  assert.deepEqual(choiceTally(options,poll.votes),{a:{yes:1,maybe:0,no:0},b:{yes:0,maybe:1,no:1}});
});
test('group standing counts partial responses and uses text choices in both languages',()=>{
  for(const [locale,word]of [['en-GB','responded'],['nl-BE','gereageerd']]){
    setLocale(locale);const text=choiceShareText({...poll,finalOptionId:'b'},'https://example.test/?vote=id');
    assert.ok(text.includes('2/2 '+word));assert.ok(text.includes('Restaurant B'));assert.ok(text.includes('https://example.test/?vote=id'));
    assert.equal(text.includes('deleted'),false);
  }
  setLocale('en-GB');
});
test('choice drafts and namespaces remain separate from planner secrets and data',()=>{
  const data=new Map();globalThis.localStorage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
  data.set('amigo-planner-live-v1:create-draft','existing');
  saveChoiceDraft({title:'Dinner',password:'secret',proof:'hash',options:[{...options.a,password:'hidden'},options.b]});
  assert.equal(JSON.stringify(readChoiceDraft()).includes('secret'),false);
  assert.equal(JSON.stringify(readChoiceDraft()).includes('hidden'),false);
  assert.equal(JSON.stringify(readChoiceDraft()).includes('hash'),false);
  saveChoiceDraft({options:[options.a,{id:'blank',label:' ',description:''},{id:'note',label:'',description:'Keep this unfinished choice'}]});
  assert.deepEqual(readChoiceDraft().options.map(option=>option.id),['a','note'],'restoring a draft drops untouched blank rows and keeps unfinished content');
  clearChoiceDraft();assert.equal(data.get('amigo-planner-live-v1:create-draft'),'existing');
  assert.notEqual(toolFor('planner').namespace,toolFor('group-vote').namespace);
  delete globalThis.localStorage;
});
