import { HOME_TOOLS } from './catalog.js';
import { t as translate, watchLocale } from '../i18n/index.js';

export function initializeHome(root) {
let frame;
const schedule = callback => { frame = requestAnimationFrame(callback); };
var RM=matchMedia('(prefers-reduced-motion:reduce)').matches,$=function(s){return root.querySelector(s)};
function getTools(){return HOME_TOOLS.map(tool=>[translate(tool.name),translate(tool.description),null,tool.id,tool.route]);}
var T=getTools();
var n=T.length,SL=[0,1,2,1],CX=180,H=190,W=160,CH=103,D=61,WN=W*1.135,TH=7,TL=4.7;
var sv=$('#sv'),pos=0,vel=0,tw=null,drag=null,run=false,cur=-1,selectionTarget=null,listDetailsEngaged=false;
function wrap(x){return((x+n/2)%n+n)%n-n/2}
function idx(){return((Math.round(pos)%n)+n)%n}
function f(x){return Math.round(x*10)/10}
/* Only the printed face changes; card geometry and projection stay untouched. */
const textMeasure=document.createElement('canvas').getContext('2d'),cardContents=new Map();
function textLines(text,size,weight,separator=' '){
  textMeasure.font=weight+' '+size+'px "Space Grotesk"';
  const lines=[];let line='';
  for(const word of text.split(separator)){
    const candidate=line?line+separator+word:word;
    if(line&&textMeasure.measureText(candidate).width>W-24){lines.push(line);line='';}
    for(const letter of (line?separator:'')+word){
      if(line&&textMeasure.measureText(line+letter).width>W-24){lines.push(line);line='';}
      line+=letter;
    }
  }
  if(line)lines.push(line);
  return lines;
}
function content(i){
  if(cardContents.has(i))return cardContents.get(i);
  const title=textLines(T[i][0].toUpperCase(),12.5,700);
  const keywords=textLines(translate('home.keywords.'+T[i][3]),8.5,500,' · ');
  const keywordY=44+(title.length-1)*15+20;
  const printedLines=(lines,y,step)=>lines.map((line,index)=>'<tspan x="12" y="'+(y+index*step)+'">'+esc(line)+'</tspan>').join('');
  const face='<rect x="12" y="11" width="6" height="6" fill="#D21F26"/>'+
    '<text class="tx" x="'+(W-12)+'" y="17" text-anchor="end" font-size="9" font-weight="700">'+String(i+1).padStart(2,'0')+'</text>'+
    '<line class="ln rotary-card-rule" x1="6" x2="6" y1="31" y2="'+(keywordY+(keywords.length-1)*11+3)+'"/>'+
    '<text class="tx rotary-card-title" font-size="12.5" font-weight="700">'+printedLines(title,44,15)+'</text>'+
    '<text class="tx rotary-card-keywords" font-size="8.5" font-weight="500" opacity=".85">'+printedLines(keywords,keywordY,11)+'</text>';
  cardContents.set(i,face);return face;
}
/* Kaart rechtop (boven het scharnier); lv = zichtbaarheid van de tekst */
function up(i,top,lv,w,tk){var x=CX-w/2,s=SL[i%4],tx=x+w*(.05+.357*s),tw=w*.186,th=TH*(w/W)*tk,o='<g data-i="'+i+'">';
  // One continuous outline avoids antialiasing seams at the tab joint.
  o+='<path class="k" d="M'+f(x)+' '+H+'V'+f(top)+(th>.4?'H'+f(tx)+'V'+f(top-th)+'H'+f(tx+tw)+'V'+f(top):'')+'H'+f(x+w)+'V'+H+'Z"/>';
  if(lv>0)o+='<g transform="translate('+f(x)+' '+f(top)+') scale('+(w/W).toFixed(3)+')">'+content(i)+'</g>';
  return o+'</g>'}
/* Kaart die om het scharnier valt: projectie met perspectief. Voorkant (met inhoud) tot de kaart
   van opzij staat, daarna de achterkant (andere tint, leeg). */
var KK=W/280,PP=1500*KK,OY=H-1000*KK,EA=-82*Math.PI/180;
function P(a,x,yl){return [CX+x*PP/(PP-yl*Math.sin(a)),OY+(H+yl*Math.cos(a)-OY)*PP/(PP-yl*Math.sin(a))]}
D=P(EA,0,-CH)[1]-H;WN=2*(P(EA,W/2,-CH)[0]-CX);TL=P(EA,0,-CH-TH)[1]-P(EA,0,-CH)[1];
function flip(i,t){var a=-82*t*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a),s=SL[i%4],fr=t<.573;
  function pr(x,yl){var k=PP/(PP-yl*sa);return [CX+x*k,OY+(H+yl*ca-OY)*k]}
  function pt(q){return f(q[0])+','+f(q[1])}
  var bl=pr(-W/2,0),br=pr(W/2,0),tl=pr(-W/2,-CH),tr=pr(W/2,-CH),x0=-W/2+W*(.05+.357*s),x1=x0+W*.186,
      t1=pr(x0,-CH-TH),t2=pr(x1,-CH-TH),t3=pr(x1,-CH),t4=pr(x0,-CH);
  /* Rond het scharnier staat de kaart van opzij: houd het tabje dan minstens 3 hoog en laat de naad verdwijnen */
  var dyn=t1[1]-t4[1];if(Math.abs(dyn)<3){dyn=(tl[1]<bl[1]?-1:1)*3;t1[1]=t4[1]+dyn;t2[1]=t3[1]+dyn}
  var c=fr?'k':'kb',
      o='<g data-i="'+i+'"><polygon class="'+c+'" points="'+[bl,br,tr,t3,t2,t1,t4,tl].map(pt).join(' ')+'"/>';
  if(fr){var A=(tr[0]-tl[0])/W,B=(tr[1]-tl[1])/W,C=(bl[0]-tl[0])/CH,Dd=(bl[1]-tl[1])/CH;
    o+='<g transform="matrix('+A.toFixed(4)+' '+B.toFixed(4)+' '+C.toFixed(4)+' '+Dd.toFixed(4)+' '+f(tl[0])+' '+f(tl[1])+')">'+content(i)+'</g>'}
  return o+'</g>'}
/* Kaart plat (onder het scharnier), achterkant. dep = diepte, wn = breedte onderrand, tk = tabschaal */
function flat(i,dep,wn,tk){var s=SL[i%4],y=H+dep,a=CX-W/2,b=CX+W/2,c=CX-wn/2,d=CX+wn/2,tx=c+wn*(.05+.357*s),tw=wn*.186,th=TL*(wn/WN)*tk;
  return '<g data-i="'+i+'"><path class="kb" d="M'+a+' '+H+'H'+b+'L'+f(d)+' '+f(y)+(th>.4?'H'+f(tx+tw)+'V'+f(y+th)+'H'+f(tx)+'V'+f(y):'')+'H'+f(c)+'Z"/></g>'}
/* Beugels met schuivende streepjes */
function rails(p){var y0=H-24,hh=48,pitch=12,off=((p*12)%hh+hh)%hh,o='';
  [-1,1].forEach(function(sd){var x=CX+sd*(W/2+12),x0=CX+sd*(W/2);
    o+='<path class="ln" d="M'+x0+' '+y0+'H'+x+'V'+(y0+hh)+'H'+x0+'"/>';
    for(var m=0;m<4;m++){var ty=y0+((m*pitch+off)%hh);if(ty<y0+2||ty>y0+hh-2)continue;o+='<line class="ln" x1="'+x+'" x2="'+(x-sd*7)+'" y1="'+f(ty)+'" y2="'+f(ty)+'"/>'}});
  return o}
function render(){
  var p=pos,o='',L=[];
  for(var i=0;i<n;i++){var d=wrap(i-p);if(d>-3.3&&d<3.3)L.push([i,d])}
  L.sort(function(a,b){var ka=a[1]>0?100-a[1]:(a[1]>-1?200:a[1]+50),kb=b[1]>0?100-b[1]:(b[1]>-1?200:b[1]+50);return ka-kb});
  o+=rails(p);
  L.forEach(function(e){var i=e[0],d=e[1];
    if(d>=0){var w=W*(1-.065*d),top=d<=1?H-CH-4.5*d:(d<=2?H-CH-4.5+(d-1):H-CH-3.5+10*(d-2)),tk=d>2?Math.max(0,1-(d-2)*1.5):1;
      o+=up(i,top,1,w,tk)}
    else if(d>-1)o+=flip(i,-d);
    else{var e=-d-1,dep=e<=1?D-6*e:D-6-11*(e-1),tk2=e>1?Math.max(0,1-(e-1)*1.5):1;
      o+=flat(i,dep,WN*(1-.07*e),tk2)}});
  sv.innerHTML=o;
  for(const card of sv.querySelectorAll('[data-i]')){
    card.setAttribute('role','option');
    card.setAttribute('aria-selected',String(+card.dataset.i===idx()));
    card.setAttribute('aria-label',T[+card.dataset.i][0]);
  }
  var r=selectionTarget===null?idx():selectionTarget;
  if(r!==cur){cur=r;$('#rn').textContent=String(r+1).padStart(2,'0')+' / '+n;$('#rd').textContent=T[r][1];
    $('#open').disabled=!T[r][4];
    $('#open').setAttribute('aria-label',translate('home.startTool',{tool:T[r][0]}));
    $('#selected-tool-name').textContent=T[r][0];
    updateSelection();
    $('#live').textContent=translate('home.cardPosition',{name:T[r][0],position:r+1,total:n});}}
/* Eén veermodel voor alle beweging: scrollen, slepen, toetsen en knoppen lopen allemaal naar een doel (tg)
   met een kritisch gedempte veer. De snelheid blijft behouden, dus er is nooit een stilstand vlak voor het eindpunt. */
var tg=pos,last=0,wt=null,OM=12,followList=false;
function kick(){if(!run){run=true;last=performance.now();schedule(loop)}}
function stopListFollow(){
  if(!followList)return;
  followList=false;
  const list=$('.home-directory__body');
  list.scrollTo({top:list.scrollTop,behavior:'instant'});
}
function goTo(v,fromButton=false,target=null){if(!fromButton)stopListFollow();followList=fromButton;selectionTarget=target;tg=v;kick()}
function goIdx(i,fromList=false){var r=Math.round(tg);if(fromList)listDetailsEngaged=true;goTo(r+wrap(i-r),false,fromList?i:null);if(fromList){render();updateSelection()}}
function loop(t){
  var dt=Math.min(.033,(t-last)/1000);last=t;
  if(RM){pos=tg;vel=0}
  else if(!drag){vel+=(OM*OM*(tg-pos)-2*OM*vel)*dt;pos+=vel*dt}
  render();
  if(drag||Math.abs(tg-pos)>.0004||Math.abs(vel)>.003)schedule(loop);else{pos=tg;vel=0;run=false;selectionTarget=null;render()}}
var acc=0,at=null;
/* Eén klik van het scrollwiel = precies één kaart. Een trackpad (kleine deltas) telt op tot een kaart. */
sv.addEventListener('wheel',function(e){e.preventDefault();
  selectionTarget=null;
  stopListFollow();
  var dy=e.deltaY,r=Math.round(tg);
  if(e.deltaMode===1||Math.abs(dy)>=50){acc=0;if(dy)goTo(r+(dy>0?1:-1));return}
  acc+=dy;clearTimeout(at);at=setTimeout(function(){acc=0},250);
  var k=Math.trunc(acc/60);if(k){k=Math.max(-2,Math.min(2,k));acc-=k*60;goTo(r+k)}},{passive:false});
sv.addEventListener('pointerdown',function(e){if(e.button>0)return;selectionTarget=null;stopListFollow();clearTimeout(wt);vel=0;tg=pos;drag={y:e.clientY,p:pos,moved:false,id:e.pointerId,t:performance.now(),v:0};kick()});
sv.addEventListener('pointermove',function(e){if(!drag)return;var dy=e.clientY-drag.y;
  if(Math.abs(dy)>5&&!drag.moved){drag.moved=true;try{sv.setPointerCapture(drag.id)}catch(x){}}
  var np=drag.p+dy/52,now=performance.now(),dtm=(now-drag.t)/1000;
  if(dtm>0)drag.v=drag.v*.6+((np-pos)/dtm)*.4;drag.t=now;pos=np;tg=np});
sv.addEventListener('pointerup',function(e){if(!drag)return;var m=drag.moved,d=drag;drag=null;
  if(!m){var g=document.elementFromPoint(e.clientX,e.clientY),h=g&&g.closest&&g.closest('[data-i]');
    if(h){var hi=+h.dataset.i;if(hi!==idx()){goIdx(hi)}else openTool(hi);return}tg=Math.round(pos);kick();return}
  vel=performance.now()-d.t>80?0:Math.max(-8,Math.min(8,d.v));tg=Math.round(pos+vel*.18);kick()});
sv.addEventListener('keydown',function(e){var r=Math.round(tg);
  if(e.key==='ArrowUp'||e.key==='ArrowLeft'){e.preventDefault();goTo(r-1)}
  else if(e.key==='ArrowDown'||e.key==='ArrowRight'){e.preventDefault();goTo(r+1)}
  else if(e.key==='Home'){e.preventDefault();goIdx(0)}else if(e.key==='End'){e.preventDefault();goIdx(n-1)}else if(e.key==='Enter'||e.key===' '){e.preventDefault();openTool(cur)}});
function stepButton(direction){
  stopListFollow();
  const controls=$('.ctl');
  if(!desktopIndex.matches&&controls.getBoundingClientRect().top<=(parseFloat(getComputedStyle(controls).top)||0)+1)listDetailsEngaged=true;
  const target=Math.round(tg)+direction;
  goTo(target,true,(target%n+n)%n);render();
}
function revealSelectedTool(){
  const list=$('.home-directory__body'),tool=root.querySelector('[data-tool-index="'+cur+'"]');
  if(!desktopIndex.matches){if(listDetailsEngaged)tool.parentElement.scrollIntoView({block:'nearest',behavior:RM?'instant':'smooth'});return;}
  const bounds=list.getBoundingClientRect(),row=tool.parentElement.getBoundingClientRect();
  let top=list.scrollTop;
  if(row.top<bounds.top)top+=row.top-bounds.top;
  else if(row.bottom>bounds.bottom)top+=row.bottom-bounds.bottom;
  if(top!==list.scrollTop)list.scrollTo({top,behavior:RM?'instant':'smooth'});
}
$('#pv').onclick=function(){stepButton(-1)};$('#nx').onclick=function(){stepButton(1)};

/* Direct selection and the rotary use the same selected tool. */
function updateSelection(){
  const selected=cur<0?idx():cur;
  for(const button of root.querySelectorAll('[data-tool-index]')){
    const active=+button.dataset.toolIndex===selected,expanded=active&&listDetailsEngaged&&!desktopIndex.matches;
    const detail=button.parentElement.querySelector('.home-tool-details');
    button.setAttribute('aria-pressed',String(active));
    button.setAttribute('aria-expanded',String(expanded));
    button.setAttribute('aria-controls',desktopIndex.matches?'sv rd':detail.id);
    button.parentElement.dataset.open=String(expanded);
    detail.setAttribute('aria-hidden',String(!expanded));detail.inert=!expanded;
  }
  $('#open').setAttribute('aria-describedby',desktopIndex.matches||!listDetailsEngaged?'rd':'tool-details-'+T[selected][3]);
  if(followList)revealSelectedTool();
}
const desktopIndex=matchMedia('(min-width:900px)');
const directoryBody=$('.home-directory__body');
directoryBody.addEventListener('wheel',stopListFollow,{passive:true});
function fitDirectoryRows(){
  const scrollTop=directoryBody.scrollTop;
  directoryBody.style.removeProperty('--home-list-row-height');
  if(!desktopIndex.matches)return;
  const rows=[...root.querySelectorAll('.home-tool-entry')];
  if(!rows.length)return;
  directoryBody.classList.add('home-directory__body--measure');
  const naturalHeight=Math.max(...rows.map(row=>row.getBoundingClientRect().height));
  directoryBody.classList.remove('home-directory__body--measure');
  const height=directoryBody.getBoundingClientRect().height;
  const count=Math.max(1,Math.floor(height/naturalHeight));
  directoryBody.style.setProperty('--home-list-row-height',height/count+'px');
  directoryBody.scrollTop=scrollTop;
}
const directorySize=new ResizeObserver(fitDirectoryRows);
directorySize.observe(directoryBody);
function changeIndexLayout(){updateSelection();fitDirectoryRows();}
desktopIndex.addEventListener('change',changeIndexLayout);
function renderGrid(){
  var g='';
    T.forEach(function(t,i){
      g+='<div class="home-tool-entry" role="listitem"><button type="button" class="home-tool-option" data-tool-index="'+i+'"><span class="home-tool-option__number" aria-hidden="true">'+String(i+1).padStart(2,'0')+'</span><span class="home-tool-option__name">'+esc(t[0])+'</span><span class="home-tool-option__keywords">'+esc(translate('home.keywords.'+t[3]))+'</span></button><div class="home-tool-details" id="tool-details-'+t[3]+'" aria-hidden="true" inert><div><p>'+esc(t[1])+'</p></div></div></div>';
    });
  $('#grid').innerHTML=g;updateSelection();fitDirectoryRows();
  for(const button of root.querySelectorAll('button[data-tool-index]'))button.onclick=function(){
    goIdx(+button.dataset.toolIndex,true);
  };
}
renderGrid();
$('#open').onclick=function(){openTool(cur)};
function openTool(i){if(T[i][4])location.href=T[i][4]}
/* ---------- Hulpfuncties ---------- */
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function updateTitle(){document.title=translate('home.documentTitle');}
render();updateTitle();
let disposed=false;
document.fonts.ready.then(()=>{if(!disposed){cardContents.clear();render();fitDirectoryRows();}});
const stopLocale=watchLocale(()=>{T=getTools();cardContents.clear();cur=-1;render();renderGrid();updateTitle();});
return()=>{disposed=true;stopLocale();directorySize.disconnect();desktopIndex.removeEventListener('change',changeIndexLayout);cancelAnimationFrame(frame);clearTimeout(at);clearTimeout(wt);};
}
