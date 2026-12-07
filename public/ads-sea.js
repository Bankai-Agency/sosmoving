/* ============================================================
   ads-sea.js - the interactions of /ads/long-distance-movers-seattle-portland.
   The page's own inline scripts from the client's handoff of 03.12.2026
   ("Seattle LD", approved by Anton), moved into one file and loaded by the
   page itself (<script defer> at the end of
   public/pages/ads__long-distance-movers-seattle-portland.html).
   Kept as delivered. Three additions, all marked below:
     - the video overlay takes its poster from the card's data-poster (the
       first frame of the clip), falling back to the card picture;
     - the FAQ click also stops propagation, so the site's own accordion
       (sos-main.js, delegated on body) does not handle the same click;
     - the native date field cannot take a past date (as on /ads/la-movers).
   The carousels are the page's own: the sliders carry data-own-carousel
   and sos-main.js does not start slick on them.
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

// ── 4. "Get My Free Quote" -> scroll to the form, focus the first empty field ──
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
 var done=false, go=function(ev){if(done)return;if(ev&&ev.type==='scrollend'&&!near())return;done=true;window.removeEventListener('scrollend',go);light();};
 if(dist<40){setTimeout(go,120)}else{window.addEventListener('scrollend',go);setTimeout(go,1400);}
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

// ── 6. price calculator ──
(function(){
 var root=document.getElementById('price-calculator'); if(!root) return;
 var rate=6, cf=document.getElementById('sea-cf'), n={stairs:0,heavy:0};
 var out=document.getElementById('sea-cf-out'), tot=document.getElementById('sea-total'), br=document.getElementById('sea-break'), note=null;
 var fmt=function(v){return '$'+Math.round(v).toLocaleString('en-US')};
 var tt=document.getElementById('sea-top-total'), td=document.getElementById('sea-top-d');
 var still=window.matchMedia('(prefers-reduced-motion: reduce)').matches, tickOn=false;
 function tick(el){if(still||!tickOn)return;el.classList.remove('sea-tick');void el.offsetWidth;el.classList.add('sea-tick');}
 function show(v){var t=fmt(v),ch=tot.textContent!==t;tot.textContent=t;tt.textContent=t;if(ch){tick(tot);tick(tt);}}
 function calc(){
  var v=+cf.value, bill=Math.max(500,v), base=bill*rate, ex=0, lines=[];
  cf.style.setProperty('--p',((v-cf.min)/(cf.max-cf.min)*100)+'%');
  out.textContent=v.toLocaleString('en-US')+' cu ft'; 
  lines.push(bill.toLocaleString('en-US')+' cu ft × $'+rate+' = '+fmt(base));
  if(n.stairs){ex+=75*n.stairs;lines.push('Stairs: '+n.stairs+' × $75');}
  if(n.heavy){ex+=150*n.heavy;lines.push('Heavy items: '+n.heavy+' × $150');}
  root.querySelectorAll('.sea-chip input:checked').forEach(function(c){
   var name=c.nextElementSibling.firstChild.textContent.trim();
   if(c.dataset.percf){ex+=v;lines.push(name+': '+fmt(v));} else {ex+=+c.dataset.add;lines.push(name+': $'+c.dataset.add);}
  });
  if(ex)lines.push('Extras: '+fmt(ex));
  br.textContent=lines.join('\n'); show(base+ex); document.getElementById('sea-mini').textContent=fmt(base+ex);
  td.textContent=bill.toLocaleString('en-US')+' cu ft × $'+rate+(ex?' + extras '+fmt(ex):'');
 }
 root.querySelectorAll('.sea-zone').forEach(function(z){z.addEventListener('click',function(){
  root.querySelectorAll('.sea-zone').forEach(function(o){o.classList.remove('is-on');o.setAttribute('aria-checked','false')});
  z.classList.add('is-on');z.setAttribute('aria-checked','true');rate=+z.dataset.rate;tickOn=true;calc();tickOn=false;});});
 cf.addEventListener('input',calc);
 root.querySelectorAll('.sea-cnt button').forEach(function(b){b.addEventListener('click',function(){
  var k=b.dataset.k;n[k]=Math.max(0,Math.min(9,n[k]+(+b.dataset.d)));document.getElementById('sea-n-'+k).textContent=n[k];tickOn=true;calc();tickOn=false;});});
 root.querySelectorAll('.sea-chip input').forEach(function(c){c.addEventListener('change',function(){tickOn=true;calc();tickOn=false;})});
 var nav=document.querySelector('.navbar');
 function navTop(){var on=nav&&!nav.classList.contains('sea-nav-off')&&/fixed|sticky/.test(getComputedStyle(nav).position);document.documentElement.style.setProperty('--sea-top',on?nav.offsetHeight+'px':'0px');}
 if(nav&&window.MutationObserver){new MutationObserver(navTop).observe(nav,{attributes:true,attributeFilter:['class']});}
 navTop(); window.addEventListener('resize',navTop,{passive:true});
 calc();
})();

// ── 7. Move date: today or later (addition, as on /ads/la-movers) ──
(function(){var d=new Date(),iso=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
 document.querySelectorAll('input[type="date"][name="field_date"]').forEach(function(el){if(!el.min)el.min=iso;});})();
