import { injectMotionKit } from './motionKit';

export type BuiltInTemplate = { id: string; name: string; note: string; duration: number; html: string };

const page = (vars: string, body: string, script: string, extraCss = '') => injectMotionKit(`<!doctype html><html><head><meta charset="utf-8"><style>
:root{${vars};--font:Inter,"Segoe UI",system-ui,sans-serif}
html,body{margin:0;width:100%;height:100%;overflow:hidden;background:var(--bg);font-family:var(--font);color:var(--text)}
.stage{position:absolute;inset:0;overflow:hidden}
.center{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 8%}
${extraCss}
</style></head><body><div class="stage" id="stage">${body}</div><script>${script}</script></body></html>`);

const DARK = '--bg:#0b1020;--surface:#151c33;--primary:#4f8cff;--accent:#22e3c4;--text:#eef2ff';
const WARM = '--bg:#fff5e8;--surface:#ffe6c7;--primary:#ff7a45;--accent:#e5391c;--text:#3a1d0c';
const INK = '--bg:#0c0c0e;--surface:#17171b;--primary:#d4a64a;--accent:#f3e2b3;--text:#faf6ea';
const CLEAN = '--bg:#f4f7fb;--surface:#e4ebf5;--primary:#1f5eff;--accent:#00b8a9;--text:#0c1b33';

export const BUILT_IN_TEMPLATES: BuiltInTemplate[] = [
  {
    id: 'title-reveal', name: 'Title reveal', note: 'Big headline with a rule and subtitle', duration: 5,
    html: page(DARK,
      `<div class="glow" id="glow"></div><div class="center"><h1 id="t1" data-mcu-id="title">Your Title Here</h1><div class="rule" id="rule"></div><p id="t2" data-mcu-id="subtitle">A short supporting line</p></div>`,
      `var h=document.getElementById('t1'),sub=document.getElementById('t2'),rule=document.getElementById('rule'),glow=document.getElementById('glow');
var words=MCU.splitText(h,'words');
window.seek=function(t){
 glow.style.opacity=.55+MCU.wave(t,4)*.15;glow.style.transform='translate('+(MCU.wave(t,6)*40)+'px,'+(MCU.wave(t,5,.25)*30)+'px) scale('+(1+MCU.p(t,0,5)*.15)+')';
 words.forEach(function(w,i){var k=MCU.tween(t,.3+i*.18,.9,MCU.ease.outExpo);w.style.opacity=k;w.style.transform='translateY('+((1-k)*60)+'px)';});
 rule.style.transform='scaleX('+MCU.tween(t,1.1,.9,MCU.ease.outExpo)+')';
 var s=MCU.tween(t,1.5,.8,MCU.ease.outCubic);sub.style.opacity=s;sub.style.transform='translateY('+((1-s)*24)+'px)';
 var out=MCU.p(t,4.4,5);document.getElementById('stage').style.opacity=1-out*.0;
};window.seek(0);`,
      `h1{margin:0;font-size:11vmin;line-height:1.05;font-weight:800;letter-spacing:-.02em}.rule{width:18vmin;height:.7vmin;margin:3vmin 0;background:linear-gradient(90deg,var(--primary),var(--accent));transform-origin:left center;transform:scaleX(0)}p{margin:0;font-size:3.4vmin;opacity:.8}.glow{position:absolute;left:50%;top:50%;width:70vmin;height:70vmin;margin:-35vmin;border-radius:50%;background:radial-gradient(circle,var(--primary),transparent 65%);filter:blur(30px);opacity:.5}`),
  },
  {
    id: 'sale-promo', name: 'Sale promo', note: 'Offer with a bold percentage and call to action', duration: 5,
    html: page(WARM,
      `<div class="burst" id="burst"></div><div class="center"><div id="kicker" data-mcu-id="kicker">Limited time</div><div id="big" data-mcu-id="offer">50% OFF</div><div id="cta" data-mcu-id="cta">Shop now</div></div>`,
      `var kicker=document.getElementById('kicker'),big=document.getElementById('big'),cta=document.getElementById('cta'),burst=document.getElementById('burst');
window.seek=function(t){
 burst.style.transform='translate(-50%,-50%) rotate('+(t*12)+'deg) scale('+(.6+MCU.tween(t,0,1.2,MCU.ease.outBack)*.4)+')';
 var a=MCU.tween(t,.2,.7,MCU.ease.outCubic);kicker.style.opacity=a;kicker.style.letterSpacing=(1.2-a*.8+.3)+'vmin';
 var b=MCU.tween(t,.5,1,MCU.ease.outBack);big.style.opacity=Math.min(1,b*2);big.style.transform='scale('+(.3+b*.7)+') rotate('+((1-b)*-6)+'deg)';
 var c=MCU.tween(t,1.6,.7,MCU.ease.outBack);cta.style.opacity=Math.min(1,c*2);cta.style.transform='translateY('+((1-c)*40)+'px) scale('+(1+MCU.wave(t,1.2)*.03*MCU.p(t,2.4,2.6))+')';
};window.seek(0);`,
      `#kicker{font-size:3.4vmin;font-weight:700;text-transform:uppercase;color:var(--accent)}#big{font-size:22vmin;line-height:1;font-weight:900;color:var(--primary);margin:2vmin 0}#cta{background:var(--text);color:var(--bg);padding:2.2vmin 5vmin;border-radius:10vmin;font-size:3.6vmin;font-weight:700}.burst{position:absolute;left:50%;top:50%;width:120vmin;height:120vmin;border-radius:50%;background:repeating-conic-gradient(var(--surface) 0 10deg,transparent 10deg 20deg);opacity:.9}`),
  },
  {
    id: 'lower-third', name: 'Lower third', note: 'Name and role bar over transparent background', duration: 5,
    html: page(CLEAN,
      `<div class="bar" id="bar"><div class="accent" id="acc"></div><div class="txt"><div id="name" data-mcu-id="name">Full Name</div><div id="role" data-mcu-id="role">Role or Company</div></div></div>`,
      `var bar=document.getElementById('bar'),acc=document.getElementById('acc'),nm=document.getElementById('name'),role=document.getElementById('role');
document.documentElement.style.background='transparent';document.body.style.background='transparent';
window.seek=function(t){
 var i=MCU.tween(t,.2,.9,MCU.ease.outExpo),o=MCU.tween(t,4.2,.6,MCU.ease.inOutCubic);
 var k=i*(1-o);bar.style.clipPath='inset(0 '+((1-k)*100)+'% 0 0)';acc.style.transform='scaleY('+MCU.tween(t,.1,.5,MCU.ease.outCubic)+')';
 nm.style.transform='translateX('+((1-MCU.tween(t,.5,.8,MCU.ease.outExpo))*-30)+'px)';role.style.opacity=MCU.tween(t,.9,.6);
};window.seek(0);`,
      `.bar{position:absolute;left:6%;bottom:10%;display:flex;background:var(--bg);box-shadow:0 1.5vmin 4vmin rgba(0,0,0,.25);border-radius:1vmin;overflow:hidden}.accent{width:1.4vmin;background:linear-gradient(var(--primary),var(--accent));transform-origin:bottom}.txt{padding:2vmin 4vmin 2vmin 3vmin}#name{font-size:4.4vmin;font-weight:800}#role{font-size:2.6vmin;color:var(--primary);margin-top:.6vmin}`),
  },
  {
    id: 'number-counter', name: 'Number counter', note: 'Counting figure with a progress ring and label', duration: 5,
    html: page(DARK,
      `<div class="center"><svg id="ring" viewBox="0 0 200 200"><circle cx="100" cy="100" r="86" class="track"/><circle id="arc" cx="100" cy="100" r="86" class="arc"/></svg><div id="num" data-mcu-id="figure">0</div><div id="lab" data-mcu-id="label">Happy customers</div></div>`,
      `var arc=document.getElementById('arc'),num=document.getElementById('num'),lab=document.getElementById('lab'),ring=document.getElementById('ring');
var target=12500;
window.seek=function(t){
 var k=MCU.tween(t,.4,3,MCU.ease.outQuart);MCU.draw(arc,k*.82);ring.style.transform='rotate(-90deg) scale('+(.9+MCU.tween(t,0,.8,MCU.ease.outBack)*.1)+')';
 num.textContent=Math.round(target*k).toLocaleString('en-US');num.style.opacity=MCU.tween(t,.2,.5);
 var l=MCU.tween(t,1.2,.8,MCU.ease.outCubic);lab.style.opacity=l;lab.style.transform='translateY('+((1-l)*20)+'px)';
};window.seek(0);`,
      `#ring{position:absolute;width:62vmin;height:62vmin;left:50%;top:50%;margin:-31vmin}.track{fill:none;stroke:var(--surface);stroke-width:8}.arc{fill:none;stroke:var(--accent);stroke-width:8;stroke-linecap:round}#num{position:relative;font-size:13vmin;font-weight:800;font-variant-numeric:tabular-nums}#lab{position:relative;font-size:3.2vmin;opacity:.8;margin-top:1vmin}`),
  },
  {
    id: 'quote-card', name: 'Quote card', note: 'Quote with a large mark and author line', duration: 6,
    html: page(INK,
      `<div class="center"><div id="mark">“</div><div id="quote" data-mcu-id="quote">Design is not just what it looks like. Design is how it works.</div><div id="line"></div><div id="by" data-mcu-id="author">Author Name</div></div>`,
      `var q=document.getElementById('quote'),mark=document.getElementById('mark'),line=document.getElementById('line'),by=document.getElementById('by');
var words=MCU.splitText(q,'words');
window.seek=function(t){
 var m=MCU.tween(t,0,1,MCU.ease.outBack);mark.style.opacity=m*.9;mark.style.transform='scale('+(.5+m*.5)+')';
 words.forEach(function(w,i){var k=MCU.tween(t,.6+i*.12,.6,MCU.ease.outCubic);w.style.opacity=k;w.style.transform='translateY('+((1-k)*24)+'px)';w.style.filter='blur('+((1-k)*6)+'px)';});
 var e=.6+words.length*.12+.6;line.style.transform='scaleX('+MCU.tween(t,e,.8,MCU.ease.outExpo)+')';by.style.opacity=MCU.tween(t,e+.3,.7);
};window.seek(0);`,
      `#mark{font-size:24vmin;line-height:.6;color:var(--primary);font-family:Georgia,serif;height:10vmin}#quote{font-size:5.6vmin;line-height:1.3;font-weight:600;max-width:80%;font-family:Georgia,serif}#line{width:12vmin;height:.4vmin;background:var(--primary);margin:4vmin 0 2vmin;transform-origin:center;transform:scaleX(0)}#by{font-size:2.8vmin;letter-spacing:.3vmin;text-transform:uppercase;color:var(--accent)}`),
  },
  {
    id: 'shapes-intro', name: 'Shapes intro', note: 'Geometric shapes assemble around a title', duration: 5,
    html: page(CLEAN,
      `<div id="shapes"></div><div class="center"><h1 id="t" data-mcu-id="title">Brand Intro</h1></div>`,
      `var wrap=document.getElementById('shapes'),title=document.getElementById('t'),r=MCU.rng(7),cols=['var(--primary)','var(--accent)','var(--surface)'],items=[];
for(var i=0;i<14;i++){var d=document.createElement('div');d.className='s';var size=6+r()*14;d.style.cssText='width:'+size+'vmin;height:'+size+'vmin;left:'+(r()*100)+'%;top:'+(r()*100)+'%;background:'+cols[i%3]+';border-radius:'+(i%3===0?'50%':i%3===1?'12%':'0')+';';wrap.appendChild(d);items.push({el:d,rot:r()*180,dx:(r()-.5)*60,dy:(r()-.5)*60,at:r()*1.2});}
window.seek=function(t){
 items.forEach(function(s){var k=MCU.tween(t,s.at,1,MCU.ease.outBack);s.el.style.opacity=Math.min(1,k*1.5);s.el.style.transform='translate('+(s.dx*(1-k)+MCU.wave(t,4,s.at)*10)+'vmin,'+(s.dy*(1-k))+'vmin) rotate('+(s.rot*(1-k)+t*8)+'deg) scale('+k+')';});
 var k=MCU.tween(t,1.4,1,MCU.ease.outExpo);title.style.opacity=k;title.style.transform='scale('+(.85+k*.15)+')';
};window.seek(0);`,
      `h1{margin:0;font-size:12vmin;font-weight:900;color:var(--text);background:var(--bg);padding:1vmin 4vmin;border-radius:2vmin}.s{position:absolute;opacity:0}`),
  },
];
