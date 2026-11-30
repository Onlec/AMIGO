import { HOME_CATEGORIES, HOME_TOOLS } from './catalog.js';
import { t as translate, watchLocale } from '../i18n/index.js';

export function initializeHome(root) {
let frame;
const schedule = callback => { frame = requestAnimationFrame(callback); };
var RM=matchMedia('(prefers-reduced-motion:reduce)').matches,$=function(s){return root.querySelector(s)};
function getTools(){return HOME_TOOLS.map(tool=>[translate(tool.name),translate(tool.description),translate('home.collection.'+tool.category),tool.id,tool.route,tool.category]);}
var T=getTools();
var n=T.length,SL=[0,1,2,1],CX=180,H=190,W=160,CH=103,D=61,WN=W*1.135,TH=7,TL=4.7;
var sv=$('#sv'),pos=0,vel=0,tw=null,drag=null,run=false,cur=-1;
function wrap(x){return((x+n/2)%n+n)%n-n/2}
function idx(){return((Math.round(pos)%n)+n)%n}
function f(x){return Math.round(x*10)/10}
/* Inhoud van de voorkant, in kaartcoördinaten (0,0 = linksboven) */
function content(i){return '<rect x="9" y="9" width="7" height="7" fill="#D21F26"/>'+
  '<text class="tx" x="'+(W-9)+'" y="16" text-anchor="end" font-size="9" font-weight="700">'+String(i+1).padStart(2,'0')+'</text>'+
  '<line class="ln" x1="10" x2="10" y1="'+(CH-40)+'" y2="'+(CH-10)+'"/>'+
  '<text class="tx" x="18" y="'+(CH-26)+'" font-size="12.5" font-weight="700"'+(T[i][0].length>15?' textLength="132" lengthAdjust="spacingAndGlyphs"':'')+'>'+esc(T[i][0].toUpperCase())+'</text>'+
  '<text class="tx" x="18" y="'+(CH-12)+'" font-size="8.5" font-weight="500" opacity=".85"'+(translate('home.keywords.'+T[i][3]).length>28?' textLength="132" lengthAdjust="spacingAndGlyphs"':'')+'>'+esc(translate('home.keywords.'+T[i][3]))+'</text>'}
/* Kaart rechtop (boven het scharnier); lv = zichtbaarheid van de tekst */
function up(i,top,lv,w,tk){var x=CX-w/2,s=SL[i%4],tx=x+w*(.05+.357*s),tw=w*.186,th=TH*(w/W)*tk,o='<g data-i="'+i+'">';
  o+='<rect class="k" x="'+f(x)+'" y="'+f(top)+'" width="'+f(w)+'" height="'+f(H-top)+'"/>';
  if(th>.4)o+='<rect class="k" x="'+f(tx)+'" y="'+f(top-th)+'" width="'+f(tw)+'" height="'+f(th)+'"/><line class="sm" x1="'+f(tx+1.5)+'" x2="'+f(tx+tw-1.5)+'" y1="'+f(top)+'" y2="'+f(top)+'"/>';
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
      t1=pr(x0,-CH-TH),t2=pr(x1,-CH-TH),t3=pr(x1,-CH),t4=pr(x0,-CH),m1=pr(x0+1.5,-CH),m2=pr(x1-1.5,-CH);
  /* Rond het scharnier staat de kaart van opzij: houd het tabje dan minstens 3 hoog en laat de naad verdwijnen */
  var dyn=t1[1]-t4[1];if(Math.abs(dyn)<3){dyn=(tl[1]<bl[1]?-1:1)*3;t1[1]=t4[1]+dyn;t2[1]=t3[1]+dyn}
  var sw=Math.max(0,Math.min(3,Math.abs(bl[1]-tl[1])-2)),c=fr?'k':'kb',
      o='<g data-i="'+i+'"><polygon class="'+c+'" points="'+pt(bl)+' '+pt(br)+' '+pt(tr)+' '+pt(tl)+'"/><polygon class="'+c+'" points="'+pt(t1)+' '+pt(t2)+' '+pt(t3)+' '+pt(t4)+'"/><line class="'+(fr?'sm':'smb')+'" style="stroke-width:'+f(sw)+'" x1="'+f(m1[0])+'" y1="'+f(m1[1])+'" x2="'+f(m2[0])+'" y2="'+f(m2[1])+'"/>';
  if(fr){var A=(tr[0]-tl[0])/W,B=(tr[1]-tl[1])/W,C=(bl[0]-tl[0])/CH,Dd=(bl[1]-tl[1])/CH;
    o+='<g transform="matrix('+A.toFixed(4)+' '+B.toFixed(4)+' '+C.toFixed(4)+' '+Dd.toFixed(4)+' '+f(tl[0])+' '+f(tl[1])+')">'+content(i)+'</g>'}
  return o+'</g>'}
/* Kaart plat (onder het scharnier), achterkant. dep = diepte, wn = breedte onderrand, tk = tabschaal */
function flat(i,dep,wn,tk){var s=SL[i%4],y=H+dep,a=CX-W/2,b=CX+W/2,c=CX-wn/2,d=CX+wn/2,tx=c+wn*(.05+.357*s),tw=wn*.186,th=TL*(wn/WN)*tk;
  return '<g data-i="'+i+'"><polygon class="kb" points="'+a+','+H+' '+b+','+H+' '+f(d)+','+f(y)+' '+f(c)+','+f(y)+'"/>'+
   (th>.4?'<rect class="kb" x="'+f(tx)+'" y="'+f(y)+'" width="'+f(tw)+'" height="'+f(th)+'"/><line class="smb" x1="'+f(tx+1.5)+'" x2="'+f(tx+tw-1.5)+'" y1="'+f(y)+'" y2="'+f(y)+'"/>':'')+'</g>'}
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
    else{var e=-d-1,dep=e<=1?D-3*e:D-3-11*(e-1),tk2=e>1?Math.max(0,1-(e-1)*1.5):1;
      o+=flat(i,dep,WN*(1-.07*e),tk2)}});
  sv.innerHTML=o;
  for(const card of sv.querySelectorAll('[data-i]')){
    card.setAttribute('role','option');
    card.setAttribute('aria-selected',String(+card.dataset.i===idx()));
    card.setAttribute('aria-label',T[+card.dataset.i][0]);
  }
  var r=idx();
  if(r!==cur){cur=r;$('#rb').textContent=String(r+1).padStart(2,'0');$('#rn').textContent=String(r+1).padStart(2,'0')+' / '+n;$('#rt').textContent=T[r][0];$('#rd').textContent=T[r][1];
    $('#open').disabled=!T[r][4];
    $('#open').textContent=T[r][4]?translate('home.startTool',{tool:T[r][0]}):translate('home.inPreparation');
    updateSelection();
    $('#live').textContent=translate('home.cardPosition',{name:T[r][0],position:r+1,total:n});}}
/* Eén veermodel voor alle beweging: scrollen, slepen, toetsen en knoppen lopen allemaal naar een doel (tg)
   met een kritisch gedempte veer. De snelheid blijft behouden, dus er is nooit een stilstand vlak voor het eindpunt. */
var tg=pos,last=0,wt=null,OM=12;
function kick(){if(!run){run=true;last=performance.now();schedule(loop)}}
function goTo(v){tg=v;kick()}
function goIdx(i){var r=Math.round(tg);tg=r+wrap(i-r);kick()}
function loop(t){
  var dt=Math.min(.033,(t-last)/1000);last=t;
  if(RM){pos=tg;vel=0}
  else if(!drag){vel+=(OM*OM*(tg-pos)-2*OM*vel)*dt;pos+=vel*dt}
  render();
  if(drag||Math.abs(tg-pos)>.0004||Math.abs(vel)>.003)schedule(loop);else{pos=tg;vel=0;run=false;render()}}
var acc=0,at=null;
/* Eén klik van het scrollwiel = precies één kaart. Een trackpad (kleine deltas) telt op tot een kaart. */
sv.addEventListener('wheel',function(e){e.preventDefault();
  var dy=e.deltaY,r=Math.round(tg);
  if(e.deltaMode===1||Math.abs(dy)>=50){acc=0;if(dy)goTo(r+(dy>0?1:-1));return}
  acc+=dy;clearTimeout(at);at=setTimeout(function(){acc=0},250);
  var k=Math.trunc(acc/60);if(k){k=Math.max(-2,Math.min(2,k));acc-=k*60;goTo(r+k)}},{passive:false});
sv.addEventListener('pointerdown',function(e){if(e.button>0)return;clearTimeout(wt);vel=0;tg=pos;drag={y:e.clientY,p:pos,moved:false,id:e.pointerId,t:performance.now(),v:0};kick()});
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
  else if(e.key==='Home'){e.preventDefault();goIdx(0)}else if(e.key==='End'){e.preventDefault();goIdx(n-1)}else if(e.key==='Enter'||e.key===' '){e.preventDefault();openTool(idx())}});
$('#pv').onclick=function(){goTo(Math.round(tg)-1)};$('#nx').onclick=function(){goTo(Math.round(tg)+1)};

/* Direct selection and the rotary use the same selected tool. */
function updateSelection(){
  for(const button of root.querySelectorAll('[data-tool-index]'))button.setAttribute(button.tagName==='A'?'aria-current':'aria-pressed',String(+button.dataset.toolIndex===idx()));
  for(const button of root.querySelectorAll('[data-home-category]'))button.setAttribute('aria-pressed',String(button.dataset.homeCategory===HOME_TOOLS[idx()].indexCategory));
  if(matchMedia('(min-width:900px)').matches){
    const list=$('.home-directory__body'),active=root.querySelector('[data-tool-index="'+idx()+'"]');
    if(list&&active){const bounds=list.getBoundingClientRect(),card=active.getBoundingClientRect();if(card.top<bounds.top)list.scrollTop-=bounds.top-card.top;else if(card.bottom>bounds.bottom)list.scrollTop+=card.bottom-bounds.bottom;}
  }
}
for(const button of root.querySelectorAll('[data-home-category]'))button.onclick=function(){goIdx(HOME_TOOLS.findIndex(tool=>tool.indexCategory===button.dataset.homeCategory));};
const directory=$('#alle-tools');
const desktopIndex=matchMedia('(min-width:900px)');
let mobileDirectoryOpen=directory.open;
function fitDirectory(){directory.open=desktopIndex.matches||mobileDirectoryOpen;directory.querySelector('summary').tabIndex=desktopIndex.matches?-1:0;$('#show-all-tools').setAttribute('aria-expanded',String(directory.open));updateSelection();}
desktopIndex.addEventListener('change',fitDirectory);fitDirectory();
function showDirectory(){directory.open=true;$('#show-all-tools').setAttribute('aria-expanded','true');}
$('#show-all-tools').onclick=function(){showDirectory();directory.scrollIntoView({behavior:RM?'instant':'smooth',block:'start'});};
root.querySelector('.top a[href="#alle-tools"]').onclick=showDirectory;
directory.addEventListener('toggle',()=>{if(desktopIndex.matches&&!directory.open){fitDirectory();return;}if(!desktopIndex.matches)mobileDirectoryOpen=directory.open;$('#show-all-tools').setAttribute('aria-expanded',String(directory.open));});
function renderGrid(){
  var g='';
  for(const category of HOME_CATEGORIES){
    g+='<div class="home-tool-group" role="group" aria-labelledby="tools-'+category+'"><h3 id="tools-'+category+'">'+esc(translate('home.indexCategory.'+category))+'</h3>';
    T.forEach(function(t,i){if(HOME_TOOLS[i].indexCategory!==category)return;
      const tag=t[4]?'a':'button';
      g+='<'+tag+(t[4]?' href="'+t[4]+'"':' type="button" aria-controls="rt rd"')+' class="home-tool-option" data-tool-index="'+i+'"><span class="home-tool-option__number" aria-hidden="true">'+String(i+1).padStart(2,'0')+'</span><span class="home-tool-option__name">'+esc(t[0])+'</span><span class="home-tool-option__status">'+esc(translate(t[4]?'home.available':'home.inPreparation'))+'</span></'+tag+'>';
    });
    g+='</div>';
  }
  $('#grid').innerHTML=g;updateSelection();
  for(const button of root.querySelectorAll('button[data-tool-index]'))button.onclick=function(){
    goIdx(+button.dataset.toolIndex);
    root.querySelector('.home-tool-preview').scrollIntoView({behavior:RM?'instant':'smooth',block:'start'});
  };
}
renderGrid();
$('#open').onclick=function(){openTool(idx())};
function openTool(i){if(T[i][4])location.href=T[i][4]}
/* ---------- Hulpfuncties ---------- */
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function updateTitle(){document.title=translate('home.documentTitle');}
render();updateTitle();
const stopLocale=watchLocale(()=>{T=getTools();cur=-1;render();renderGrid();updateTitle();});
return()=>{stopLocale();desktopIndex.removeEventListener('change',fitDirectory);cancelAnimationFrame(frame);clearTimeout(at);clearTimeout(wt);};
}
