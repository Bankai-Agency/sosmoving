/* ============================================================
   ads-la.js - the interactions of /ads/la-movers, version 3.
   The page's own inline scripts from the client's handoff of 04.12.2026
   (la-movers v3), moved into one file and loaded by the page itself
   (<script defer> at the end of public/pages/ads__la-movers.html).
   Kept as delivered. Three additions, all marked below:
     - the video overlay takes its poster from the card's data-poster (the
       first frame of the clip), falling back to the card picture;
     - the FAQ click also stops propagation, so the site's own accordion
       (sos-main.js, delegated on body) does not handle the same click;
     - the native date field cannot take a past date.
   The carousels are the page's own: the sliders carry data-own-carousel
   and sos-main.js does not start slick on them. Rates live in one place,
   the BASE object of the calculator (section 6).
   ============================================================ */

// ── 1. video reviews overlay (#cro-vbox) ──
// (addition: data-poster)
(function(){var b=document.getElementById("cro-vbox"),v=b.querySelector("video");function c(){v.pause();v.removeAttribute("src");v.load();b.classList.remove("on")}document.addEventListener("click",function(e){var a=e.target.closest("[data-video]");if(a){e.preventDefault();e.stopPropagation();var pi=a.querySelector("img"),po=a.getAttribute("data-poster");if(po||pi)v.poster=po||pi.currentSrc||pi.src;v.preload="metadata";v.src=a.getAttribute("data-video");b.classList.add("on");var cb=b.querySelector("button");if(cb)cb.focus();var p=v.play();if(p&&p.catch)p.catch(function(){});return}if(e.target===b||e.target.closest("#cro-vbox button"))c()},true);document.addEventListener("keydown",function(e){if(e.key==="Escape")c()})})();

// ── 2. FAQ ──
// (addition: e.stopPropagation())
document.addEventListener("click",function(e){var t=e.target.closest(".cro-faq-item .dropdown-toggle");if(!t)return;e.preventDefault();e.stopPropagation();t.closest(".cro-faq-item").classList.toggle("open")},true);

// ── 3. bottom bar on phones (#cro-bbar) ──
(function(){var b=document.getElementById('cro-bbar'),f=document.querySelector('.services-hero-form-block');if(!b)return;if(!f){b.classList.add('on');return}
function u(){b.classList.toggle('on',f.getBoundingClientRect().bottom<80)}addEventListener('scroll',u,{passive:true});addEventListener('resize',u);u();})();

// ── 4. "Get My Free Quote" -> scroll to the form, light up the first empty field ──
document.addEventListener('click',function(e){
 var a=e.target.closest('a[href="#quote"]'); if(!a) return;
 e.preventDefault(); e.stopPropagation();
 var box=document.getElementById('quote'); if(!box) return;
 var form=box.querySelector('form')||box;
 var vis=function(el){return el.offsetParent!==null&&el.type!=='hidden'};
 var fields=[].slice.call(form.querySelectorAll('input,select,textarea')).filter(vis);
 var inp=fields.filter(function(f){return !f.value})[0]||fields[0];
 var dist=Math.abs(box.getBoundingClientRect().top-90);
 box.scrollIntoView({behavior:'smooth',block:window.innerWidth>=992?'center':'start'});
 var near=function(){var t=box.getBoundingClientRect().top;return window.innerWidth>=992?Math.abs(t+box.offsetHeight/2-window.innerHeight/2)<12:Math.abs(t-90)<12;};
 var done=false,it=0,idle=function(){clearTimeout(it);it=setTimeout(function(){if(near())go();},120)},go=function(ev){if(done)return;if(ev&&ev.type==='scrollend'&&!near())return;done=true;window.removeEventListener('scrollend',go);window.removeEventListener('scroll',idle);clearTimeout(it);light();};
 if(dist<40){setTimeout(go,120)}else{if('onscrollend' in window){window.addEventListener('scrollend',go)}else{window.addEventListener('scroll',idle,{passive:true})}setTimeout(go,1400);}
 function light(){
  box.classList.remove('sea-card-flash'); void box.offsetWidth; box.classList.add('sea-card-flash');
  if(inp){if(!window.matchMedia('(pointer:coarse)').matches)inp.focus({preventScroll:true}); inp.classList.add('sea-focus');
   var off=function(){inp.classList.remove('sea-focus');inp.removeEventListener('input',off)};
   inp.addEventListener('input',off); setTimeout(off,2600);}
 }
},true);

// ── 5. carousels with arrows and drag, "Read more" in reviews, header hides on scroll down ──
(function(){
 var ARW='<svg viewBox="0 0 19 19" fill="none"><path d="M15.4 9.4H2.7M11 14.4l4.8-4.8a.3.3 0 000-.4L11 4.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
 document.querySelectorAll('section.is-have-slider .slider').forEach(function(sc){
  var row=sc.parentElement; row.classList.add('sea-row');
  function mk(dir){var b=document.createElement('button');b.type='button';b.className='sea-arr '+(dir<0?'prev':'next');
   b.setAttribute('aria-label',dir<0?'Previous':'Next');b.innerHTML=ARW;if(dir<0)b.firstChild.style.transform='scaleX(-1)';
   b.addEventListener('click',function(){var s=sc.querySelector('.slide');sc.scrollBy({left:dir*(s?s.getBoundingClientRect().width:300),behavior:'smooth'});});
   row.appendChild(b);return b;}
  var p=mk(-1),n=mk(1);
  function upd(){p.classList.toggle('sea-off',sc.scrollLeft<4);n.classList.toggle('sea-off',sc.scrollLeft+sc.clientWidth>=sc.scrollWidth-4);}
  sc.addEventListener('scroll',upd,{passive:true});window.addEventListener('resize',upd);upd();setTimeout(upd,800);
  var down=false,moved=false,x0=0,l0=0;
  sc.addEventListener('pointerdown',function(e){if(e.pointerType!=='mouse'||e.button!==0)return;down=true;moved=false;x0=e.clientX;l0=sc.scrollLeft;});
  window.addEventListener('pointermove',function(e){if(!down)return;var dx=e.clientX-x0;if(!moved&&Math.abs(dx)>6){moved=true;sc.classList.add('sea-drag');}if(moved){sc.scrollLeft=l0-dx;e.preventDefault();}});
  window.addEventListener('pointerup',function(){if(!down)return;down=false;if(moved){sc.classList.remove('sea-drag');var s=sc.querySelector('.slide'),w=s?s.getBoundingClientRect().width:300;sc.scrollTo({left:Math.round(sc.scrollLeft/w)*w,behavior:'smooth'});}});
  window.addEventListener('click',function(e){if(moved&&sc.contains(e.target)){e.preventDefault();e.stopImmediatePropagation();moved=false;}},true);
  sc.addEventListener('dragstart',function(e){e.preventDefault();});
 });
 (document.fonts&&document.fonts.ready||Promise.resolve()).then(function(){document.querySelectorAll('.reviews-item .reviews-review-text').forEach(function(t){
  if(t.scrollHeight<=t.clientHeight+2) return;
  var b=document.createElement('button');b.type='button';b.className='sea-more';b.textContent='Read more';
  b.addEventListener('click',function(){var o=t.classList.toggle('sea-open');b.textContent=o?'Show less':'Read more';});
  t.insertAdjacentElement('afterend',b);
 });});
 var nav=document.querySelector('.navbar'); if(!nav) return;
 var ly=Math.max(0,window.scrollY),tick=false;
 function hdr(){tick=false;var y=window.scrollY,max=document.documentElement.scrollHeight-window.innerHeight;
  if(y<0||y>max)return;
  if(y>200&&y>ly+4) nav.classList.add('sea-nav-off');
  else if(y<ly-4||y<=200) nav.classList.remove('sea-nav-off');
  ly=y;}
 window.addEventListener('scroll',function(){if(!tick){tick=true;requestAnimationFrame(hdr);}},{passive:true});
 document.addEventListener('click',function(e){if(e.target.closest('a[href="#"]'))e.preventDefault();});
})();

// ── 6. price calculator (rates: the BASE object), calc_summary, dataLayer events ──
(function(){
 var root=document.getElementById('price-calculator'); if(!root) return;
 var BASE={la:{sun:{cash:119,card:129},fri:{cash:129,card:139}},oc:{sun:{cash:139,card:149},fri:{cash:149,card:159}}};
 var FORM_SIZE={room:'1',studio:'2',s1:'3',l1:'4',s2:'5',l2:'6',h2:'8',h3:'9',h4:'10'};
 var st={zone:'la',day:'sun',pay:'cash',movers:2}, cur=387, custom=false;
 var $=function(id){return document.getElementById(id)};
 var tt=$('la-top-total'),td=$('la-top-d'),hr=$('sea-cf'),hout=$('la-h-out'),tot=$('sea-total'),br=$('sea-break'),mini=$('sea-mini'),size=$('la-size'),hint=$('la-hint'),lab=$('la-total-label'),sr=$('la-sr');
 var fmt=function(v){return '$'+Math.round(v).toLocaleString('en-US')};
 var shown=387,raf=0,still=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 var dl=window.dataLayer=window.dataLayer||[],started=false,chg=0,srt=0;
 function ev(name){dl.push({event:name,calc_zone:st.zone,calc_day:st.day,calc_pay:st.pay,calc_size:size.value,calc_movers:st.movers,calc_hours:+hr.value,calc_total:custom?'custom':Math.round(cur)});}
 function touched(){if(!started){started=true;ev('calc_start');}clearTimeout(chg);chg=setTimeout(function(){ev('calc_change')},800);}
 var tickOn=false;
 function tick(el){if(still||!tickOn)return;el.classList.remove('la-tick');void el.offsetWidth;el.classList.add('la-tick');}
 function show(v){var t=fmt(v),ch=tot.textContent!==t;tot.textContent=t;tt.textContent=t;if(ch){tick(tot);tick(tt);}shown=v;}
 function hrs(h){var w=Math.floor(h),m=Math.round((h-w)*60);return w+(w===1?' hour':' hours')+(m?' '+m+' min':'');}
 function pick(k,v){root.querySelectorAll('.la-seg[data-k="'+k+'"] button').forEach(function(b){var on=b.dataset.v===String(v);
  b.classList.toggle('is-on',on);b.setAttribute('aria-checked',on?'true':'false');b.tabIndex=on?0:-1;});st[k]=k==='movers'?+v:v;}
 function summary(){return custom?'4+ bedroom home: custom quote':(size.options[size.selectedIndex].text+', '+st.movers+' movers, '+hrs(+hr.value)+', '+
   (st.zone==='la'?'LA':'Valley/OC/IE')+', '+(st.day==='sun'?'Sun-Thu':'Fri-Sat')+', '+st.pay+': '+fmt(cur));}
 function calc(){
  var h=+hr.value,rate=BASE[st.zone][st.day][st.pay]+40*(st.movers-2),labor=rate*h;
  custom=size.value==='h4'; cur=labor+30;
  hr.style.setProperty('--p',((h-hr.min)/(hr.max-hr.min)*100)+'%');
  hout.textContent=hrs(h); hr.setAttribute('aria-valuetext',hrs(h));
  if(custom){cancelAnimationFrame(raf);lab.textContent='4+ bedroom home';tot.textContent='Custom quote';mini.textContent='Custom quote';tt.textContent='Custom quote';td.textContent='4+ bedrooms: 5+ movers, priced on the call';
   br.textContent='These homes usually need 5 or more movers, so we price them on the call.';}
  else{lab.textContent=h===3?'Minimum for 3 hours':'Estimated price';
   br.textContent='$'+rate+'/hr × '+(h%1?h.toFixed(2).replace(/0$/,''):h)+' hrs = '+fmt(labor)+'\n+ $30 gas fee';
   show(cur);mini.textContent=fmt(cur);td.textContent=st.movers+' movers · '+hrs(h).replace(' hours',' hrs').replace(' hour',' hr')+' · $'+rate+'/hr + $30 gas';}
  document.querySelectorAll('input.la-calc-summary').forEach(function(i){if(started)i.value=summary();});
  clearTimeout(srt);srt=setTimeout(function(){sr.textContent=custom?'Custom quote for 4+ bedroom homes':lab.textContent+': '+fmt(cur);},500);
 }
 root.querySelectorAll('.la-seg').forEach(function(g){
  g.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;pick(g.dataset.k,b.dataset.v);touched();tickOn=true;calc();tickOn=false;});
  g.addEventListener('keydown',function(e){var k=e.key,d=(k==='ArrowRight'||k==='ArrowDown')?1:(k==='ArrowLeft'||k==='ArrowUp')?-1:0;if(!d)return;
   e.preventDefault();var bs=[].slice.call(g.querySelectorAll('button')),i=bs.indexOf(g.querySelector('button.is-on')),n=bs[(i+d+bs.length)%bs.length];
   pick(g.dataset.k,n.dataset.v);n.focus();touched();calc();});
 });
 function sz(user){var o=size.options[size.selectedIndex];hint.textContent=o.dataset.hint;pick('movers',o.dataset.m);if(user)touched();calc();}
 size.addEventListener('change',function(){tickOn=true;sz(true);tickOn=false;});
 var nav=document.querySelector('.navbar');
 function navTop(){var on=nav&&!nav.classList.contains('sea-nav-off')&&/fixed|sticky/.test(getComputedStyle(nav).position);document.documentElement.style.setProperty('--la-top',on?nav.offsetHeight+'px':'0px');}
 if(nav&&window.MutationObserver){new MutationObserver(navTop).observe(nav,{attributes:true,attributeFilter:['class']});}navTop();hr.addEventListener('input',function(){touched();calc();});
 window.addEventListener('click',function(e){   // window capture: runs before the #quote handler, which stops propagation
  if(!e.target.closest||!e.target.closest('#price-calculator .sea-calc-cta'))return;
  ev('calc_cta_click');
  var v=FORM_SIZE[size.value];
  document.querySelectorAll('select[name="move_size"],select#move_size,select#move_size-2').forEach(function(s){if(!s.value&&v)s.value=v;});
  document.querySelectorAll('input.la-calc-summary').forEach(function(i){i.value=summary();});
 },true);
 sz(false);
})();

// ── 7. Move date: today or later (addition, as on the live page) ──
(function(){var d=new Date(),iso=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
 document.querySelectorAll('input[type="date"][name="field_date"]').forEach(function(el){if(!el.min)el.min=iso;});})();
