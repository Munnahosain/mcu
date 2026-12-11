// Small animation toolkit injected into every generated scene as window.MCU, so the AI spends its output on design.
export const MOTION_KIT_SOURCE = `(function(){
var clamp=function(v,a,b){return Math.min(b,Math.max(a,v))};
var p=function(t,a,b){return b>a?clamp((t-a)/(b-a),0,1):(t>=b?1:0)};
var ease={
 linear:function(x){return x},
 inQuad:function(x){return x*x},
 outQuad:function(x){return 1-(1-x)*(1-x)},
 outCubic:function(x){return 1-Math.pow(1-x,3)},
 outQuart:function(x){return 1-Math.pow(1-x,4)},
 outExpo:function(x){return x>=1?1:1-Math.pow(2,-10*x)},
 inOutCubic:function(x){return x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2},
 inOutSine:function(x){return -(Math.cos(Math.PI*x)-1)/2},
 outBack:function(x){var c1=1.70158,c3=c1+1;return 1+c3*Math.pow(x-1,3)+c1*Math.pow(x-1,2)},
 outElastic:function(x){if(x<=0)return 0;if(x>=1)return 1;return Math.pow(2,-10*x)*Math.sin((x*10-.75)*(2*Math.PI)/3)+1}
};
var lerp=function(a,b,k){return a+(b-a)*k};
var rng=function(seed){var a=(seed>>>0)||1;return function(){a=(a+0x6D2B79F5)|0;var t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296}};
var tween=function(t,start,dur,easing){return (easing||ease.outCubic)(p(t,start,start+dur))};
var stagger=function(i,gap,base){return (base||0)+i*gap};
var splitText=function(el,mode){var text=el.textContent||'';el.textContent='';var parts=mode==='words'?text.split(/(\\s+)/):Array.from(text);var out=[];parts.forEach(function(part){if(/^\\s+$/.test(part)){el.appendChild(document.createTextNode(part));return}var s=document.createElement('span');s.textContent=part;s.style.display='inline-block';s.style.willChange='transform,opacity';el.appendChild(s);out.push(s)});return out};
var draw=function(path,k){var len=path.getTotalLength?path.getTotalLength():100;path.style.strokeDasharray=len;path.style.strokeDashoffset=len*(1-clamp(k,0,1))};
var place=function(el,x,y,scale,rot,opacity){el.style.transform='translate('+x+'px,'+y+'px) scale('+(scale==null?1:scale)+') rotate('+(rot||0)+'deg)';if(opacity!=null)el.style.opacity=opacity};
var loop=function(t,period,phase){return ((t/period)+(phase||0))%1};
var wave=function(t,period,phase){return Math.sin((t/period+(phase||0))*Math.PI*2)};
var grain=function(opacity){var d=document.createElement('div');d.style.cssText='position:absolute;inset:0;pointer-events:none;mix-blend-mode:overlay;opacity:'+(opacity==null?.12:opacity)+';background-image:url("data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns=\\'http://www.w3.org/2000/svg\\' width=\\'160\\' height=\\'160\\'><filter id=\\'n\\'><feTurbulence type=\\'fractalNoise\\' baseFrequency=\\'.9\\' numOctaves=\\'2\\' seed=\\'3\\'/></filter><rect width=\\'100%\\' height=\\'100%\\' filter=\\'url(#n)\\'/></svg>')+'")';return d};
var param=function(k,d){var v=window.__mcuParams&&window.__mcuParams[k];return v==null?d:Number(v)};
window.MCU={param:param,clamp:clamp,p:p,progress:p,ease:ease,lerp:lerp,rng:rng,tween:tween,stagger:stagger,splitText:splitText,draw:draw,place:place,loop:loop,wave:wave,grain:grain,
 easeOutExpo:ease.outExpo,easeInOutCubic:ease.inOutCubic,easeOutBack:ease.outBack};
})();`;

const KIT_TAG = /<script data-mcu-kit>[\s\S]*?<\/script>\s*/gi;
export const stripMotionKit = (html: string) => html.replace(KIT_TAG, '');
export function injectMotionKit(html: string) {
  const clean = stripMotionKit(html);
  const tag = `<script data-mcu-kit>${MOTION_KIT_SOURCE}</script>`;
  if (/<head\b[^>]*>/i.test(clean)) return clean.replace(/<head\b[^>]*>/i, (m) => `${m}${tag}`);
  if (/<html\b[^>]*>/i.test(clean)) return clean.replace(/<html\b[^>]*>/i, (m) => `${m}<head>${tag}</head>`);
  return `${tag}${clean}`;
}
