const key='amigo-draw-v1:draft';
export function readDrawDraft(){try{const value=JSON.parse(localStorage.getItem(key));return value&&Array.isArray(value.names)?{...value,exclusions:Array.isArray(value.exclusions)?value.exclusions:[]}:null;}catch{return null;}}
export function saveDrawDraft({title='',description='',organizerName='',participating=true,mode='open',budget='',giftDate='',names=[],exclusions=[]}){
 try{localStorage.setItem(key,JSON.stringify({title,description,organizerName,participating,mode,budget,giftDate,names:names.map(({id,label})=>({id,label})),exclusions:exclusions.map(pair=>pair.slice(0,2))}));}catch{}
}
export function clearDrawDraft(){try{localStorage.removeItem(key);}catch{}}
