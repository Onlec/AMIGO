const key='amigo-group-vote-v1:create-draft';
export function readChoiceDraft(){try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}}
export function saveChoiceDraft(value){
  const {title='',description='',organizerName='',participating=true,options=[]}=value;
  const safeOptions=options.map(({id,label='',description=''})=>({id,label,description}));
  try{localStorage.setItem(key,JSON.stringify({title,description,organizerName,participating,options:safeOptions}));}catch{}
}
export function clearChoiceDraft(){try{localStorage.removeItem(key);}catch{}}
