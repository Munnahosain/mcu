window.Engine=(function(){var ctx,SC=1;
var cl=function(x){return Math.max(0,Math.min(1,x))};
var rnd=function(x){x=Math.sin(x*127.1)*43758.5453;return x-Math.floor(x)};
var SG=window.Intl&&Intl.Segmenter?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
function seg(t){return SG?Array.from(SG.segment(t),function(s){return s.segment}):Array.from(t)}
function esc(s){return String(s).replace(/[&<>]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;'}[c]})}
var E={out:function(t){return 1-Math.pow(1-t,3)},back:function(t){return 1+2.70158*Math.pow(t-1,3)+1.70158*Math.pow(t-1,2)},
elastic:function(t){return t===0||t===1?t:Math.pow(2,-10*t)*Math.sin((t*10-.75)*2*Math.PI/3)+1},
bounce:function(t){var n=7.5625,d=2.75;if(t<1/d)return n*t*t;if(t<2/d)return n*(t-=1.5/d)*t+.75;if(t<2.5/d)return n*(t-=2.25/d)*t+.9375;return n*(t-=2.625/d)*t+.984375}};
var EZ={none:function(t){return t},smooth:function(t){return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2},power:function(t){return t*t*t},expo:function(t){return t>=1?1:1-Math.pow(2,-10*t)},over:function(t){return E.back(t)}};
function ez(L,u){return (EZ[L.ez]||EZ.none)(u)}
function acc(L){return L.acc||'#ff4d8d'}
var TP={
fadeUp:{c:'Basic',n:'Fade Up',st:.05,d:.6,f:function(u){var e=E.out(u);return{dy:(1-e)*50,a:e}}},
pop:{c:'Basic',n:'Pop',st:.04,d:.6,f:function(u){return{s:E.back(u),a:cl(u*4)}}},
type:{c:'Basic',n:'Typewriter',st:.07,d:.01,f:function(u){return{a:u>0?1:0}}},
zoom:{c:'Basic',n:'Zoom Down',st:.05,d:.6,f:function(u){var e=E.out(u);return{s:1+(1-e)*3,a:e}}},
blur:{c:'Dynamic',n:'Blur Reveal',st:.05,d:.7,f:function(u){var e=E.out(u);return{b:(1-e)*14,a:e,s:1+(1-e)*.3}}},
spin:{c:'Dynamic',n:'Spin In',st:.06,d:.7,f:function(u){var e=E.back(u);return{r:(1-e)*Math.PI*2,s:e,a:cl(u*3)}}},
drop:{c:'Dynamic',n:'Bounce Drop',st:.06,d:.8,f:function(u){return{dy:-(1-E.bounce(u))*260,a:cl(u*5)}}},
elastic:{c:'Dynamic',n:'Elastic',st:.05,d:1,f:function(u){return{s:E.elastic(u),a:cl(u*5)}}},
flip:{c:'Dynamic',n:'Flip Up',st:.05,d:.7,f:function(u){return{sy:E.back(u),a:cl(u*4)}}},
wave:{c:'Dynamic',n:'Wave (loop)',st:.05,d:.5,f:function(u,i,n,t){return{a:cl(u*3),dy:Math.sin(t*5+i*.6)*14*u}}},
glitch:{c:'Dynamic',n:'Glitch',st:.03,d:.9,f:function(u,i,n,t){var h=rnd(i*13+Math.floor(t*24));return{dx:(h-.5)*40*(1-u),dy:(rnd(h*99)-.5)*10*(1-u),a:u<=0?0:(u<1&&h>.7?.3:1)}}},
underline:{c:'Special',n:'Underline',st:.04,d:.5,f:function(u){var e=E.out(u);return{dy:(1-e)*30,a:e}},
 deco:function(L,lt,tot){var u=E.out(cl((lt-.7)/.6)),y=L.size*.62;ctx.strokeStyle=acc(L);ctx.lineCap='round';ctx.lineWidth=L.size*.08;ctx.beginPath();ctx.moveTo(-tot/2,y);ctx.lineTo(-tot/2+tot*u,y);ctx.stroke()}},
highlight:{c:'Special',n:'Highlight',st:.03,d:.4,f:function(u){return{a:cl(u*4),s:E.back(u)}},
 pre:function(L,lt,tot){var u=E.out(cl(lt/.7));ctx.fillStyle=acc(L);ctx.fillRect(-tot/2-14,-L.size*.55,(tot+28)*u,L.size*1.1)}},
count:{c:'Special',n:'Counter',st:0,d:.01,mono:1,f:function(u){return{a:cl(u*10)}},
 txt:function(L,lt){var to=parseFloat(String(L.text).replace(/[^\d.]/g,''))||0;return Math.round(to*E.out(cl(lt/1.6))).toLocaleString('en-US')}}
};
var SP={
pop:{c:'Entrance',n:'Pop',d:.6,f:function(u){return{s:E.back(u)}}},
spin:{c:'Entrance',n:'Spin In',d:.8,f:function(u){var e=E.back(u);return{s:e,r:(1-e)*Math.PI*2}}},
slide:{c:'Entrance',n:'Slide In',d:.7,f:function(u){return{dx:-(1-E.out(u))*700,a:cl(u*3)}}},
drop:{c:'Entrance',n:'Bounce Drop',d:.9,f:function(u){return{dy:-(1-E.bounce(u))*400}}},
elastic:{c:'Entrance',n:'Elastic',d:1,f:function(u){return{s:E.elastic(u)}}},
draw:{c:'Draw',n:'Draw Outline',d:1.2,f:function(u){return{draw:E.out(u)}}},
ripple:{c:'Draw',n:'Ripple',d:.5,ripple:1,f:function(u){return{s:E.back(u)}}},
pulse:{c:'Loop',n:'Pulse',d:.5,f:function(u,i,n,t){return{s:E.back(u)*(1+.08*Math.sin(t*5))}}},
float:{c:'Loop',n:'Float',d:.5,f:function(u,i,n,t){return{s:E.out(u),dy:Math.sin(t*3)*14,r:Math.sin(t*2)*.1}}},
spinloop:{c:'Loop',n:'Spin Loop',d:.5,f:function(u,i,n,t){return{s:E.back(u),r:t*1.5}}}
};
var PER={circle:6.28,square:8,round:7.7,tri:5.2,star:9.5,ring:6.28};
function path(s,r){ctx.beginPath();
 if(s==='circle'||s==='ring')ctx.arc(0,0,r,0,7);
 else if(s==='square')ctx.rect(-r,-r,2*r,2*r);
 else if(s==='round'){var q=r*.35;ctx.moveTo(-r+q,-r);ctx.arcTo(r,-r,r,r,q);ctx.arcTo(r,r,-r,r,q);ctx.arcTo(-r,r,-r,-r,q);ctx.arcTo(-r,-r,r,-r,q);ctx.closePath()}
 else if(s==='tri'){for(var k=0;k<3;k++){var a=-Math.PI/2+k*2.0944;ctx[k?'lineTo':'moveTo'](Math.cos(a)*r,Math.sin(a)*r)}ctx.closePath()}
 else{for(var j=0;j<10;j++){var b=-Math.PI/2+j*Math.PI/5,m=j%2?r*.45:r;ctx[j?'lineTo':'moveTo'](Math.cos(b)*m,Math.sin(b)*m)}ctx.closePath()}}
function D(o){return Object.assign({dx:0,dy:0,s:1,sy:1,r:0,a:1,b:0,draw:1},o)}
function drawText(L,lt){var P=TP[L.preset]||TP.pop;ctx.save();ctx.font='800 '+L.size+'px Inter,system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
 var txt=P.txt?P.txt(L,lt):L.text,ch=L.unit==='word'&&!P.txt?txt.split(/(\s+)/).filter(Boolean):seg(txt),w0=ctx.measureText('0').width,
 w=ch.map(function(c){return P.mono&&/\d/.test(c)?w0:ctx.measureText(c).width}),tot=w.reduce(function(a,b){return a+b},0),x=-tot/2,k=L.unit==='word'?1.5:1;
 L._w=tot;L._h=L.size;L._tot=(ch.length-1)*P.st*k+P.d;
 if(P.pre)P.pre(L,lt,tot);
 ctx.fillStyle=L.color;
 ch.forEach(function(c,i){var u=ez(L,cl((lt-i*P.st*k)/P.d)),o=D(P.f(u,i,ch.length,lt));
  if(o.a>.001){ctx.save();ctx.globalAlpha*=o.a;ctx.translate(x+w[i]/2+o.dx,o.dy);ctx.rotate(o.r);ctx.scale(o.s,o.s*o.sy);if(o.b>.1)ctx.filter='blur('+o.b*SC+'px)';ctx.fillText(c,0,0);ctx.restore()}
  x+=w[i]});
 if(P.deco)P.deco(L,lt,tot);ctx.restore()}
function drawShape(L,lt){var P=SP[L.preset]||SP.pop,u=ez(L,cl(lt/P.d)),o=D(P.f(u,0,1,lt)),r=L.size,s=L.shape;L._w=L._h=r*2;L._tot=P.d;
 ctx.fillStyle=ctx.strokeStyle=L.color;ctx.lineJoin=ctx.lineCap='round';
 if(P.ripple){for(var k=0;k<3;k++){var p=((lt*.7)+k/3)%1;ctx.save();ctx.globalAlpha*=(1-p)*.8;ctx.lineWidth=6;ctx.scale(1+p*1.6,1+p*1.6);path(s,r);ctx.stroke();ctx.restore()}}
 ctx.globalAlpha*=o.a;ctx.translate(o.dx,o.dy);ctx.rotate(o.r);ctx.scale(o.s,o.s);
 ctx.lineWidth=s==='ring'?r*.18:Math.max(5,r*.07);
 if(o.draw<1){ctx.setLineDash([PER[s]*r*o.draw,1e5]);path(s,r);ctx.stroke();ctx.setLineDash([]);if(s!=='ring'){ctx.globalAlpha*=cl((o.draw-.6)*2.5);path(s,r);ctx.fill()}}
 else{path(s,r);s==='ring'?ctx.stroke():ctx.fill()}}
function al(c,a){return c+('0'+Math.round(Math.max(0,Math.min(1,a))*255).toString(16)).slice(-2)}
function wv(v,m){return((v%m)+m)%m}
var BP={
flow:{c:'Gradient',n:'Gradient Flow',f:function(o){for(var i=0;i<4;i++){var x=480+Math.cos(o.th+i*1.7)*280,y=270+Math.sin(o.th+i*2.3)*150,r=(380+i*30)*o.s,g=ctx.createRadialGradient(x,y,0,x,y,r),c=[o.c2,o.c3,o.c2,o.c3][i];g.addColorStop(0,al(c,.85));g.addColorStop(1,al(c,0));ctx.fillStyle=g;ctx.fillRect(0,0,960,540)}}},
aurora:{c:'Gradient',n:'Aurora',f:function(o){ctx.globalCompositeOperation='lighter';for(var i=0;i<5;i++){var c=i%2?o.c3:o.c2,g=ctx.createLinearGradient(0,120,0,420),x,y;g.addColorStop(0,al(c,0));g.addColorStop(.5,al(c,.26));g.addColorStop(1,al(c,0));ctx.fillStyle=g;ctx.beginPath();for(x=0;x<=960;x+=8){y=270+(i-2)*45+Math.sin(x*.006*o.s+o.th+i*1.3)*70+Math.sin(x*.013+o.th*2+i)*30;x?ctx.lineTo(x,y-60):ctx.moveTo(x,y-60)}for(x=960;x>=0;x-=8){y=270+(i-2)*45+Math.sin(x*.006*o.s+o.th+i*1.3)*70+Math.sin(x*.013+o.th*2+i)*30;ctx.lineTo(x,y+60)}ctx.closePath();ctx.fill()}}},
waves:{c:'Gradient',n:'Waves',f:function(o){var g=ctx.createLinearGradient(0,0,0,540);g.addColorStop(0,o.c1);g.addColorStop(1,al(o.c2,.5));ctx.fillStyle=g;ctx.fillRect(0,0,960,540);for(var i=0;i<5;i++){ctx.fillStyle=al(i%2?o.c3:o.c2,.16+i*.07);ctx.beginPath();ctx.moveTo(0,540);for(var x=0;x<=960;x+=8)ctx.lineTo(x,230+i*50+Math.sin(x*.008*o.s*(1+i*.2)+o.th*(i%2?1:-1)+i)*(22+i*6));ctx.lineTo(960,540);ctx.closePath();ctx.fill()}}},
bokeh:{c:'Particles',n:'Bokeh',f:function(o){for(var i=0;i<26;i++){var r=(16+rnd(i+50)*46)*o.s,hh=540+4*r,m=1+Math.floor(rnd(i+3)*2),y=wv(rnd(i+9)*hh-m*o.u*hh,hh)-2*r,x=rnd(i)*960,c=i%2?o.c3:o.c2,g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,al(c,.5));g.addColorStop(.7,al(c,.18));g.addColorStop(1,al(c,0));ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill()}}},
dots:{c:'Particles',n:'Particles',f:function(o){for(var i=0;i<120;i++){var m=1+Math.floor(rnd(i+3)*2),y=wv(rnd(i+9)*560-m*o.u*560,560)-10,x=rnd(i)*960+Math.sin(o.th+rnd(i+2)*6.28)*14,r=(1+rnd(i+5)*2.4)*o.s,a=.25+.55*(.5+.5*Math.sin(o.th*2+rnd(i+7)*6.28));ctx.fillStyle=al(i%3?(i%2?o.c2:o.c3):'#ffffff',a);ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill()}}},
lines:{c:'Geometric',n:'Diagonal Lines',f:function(o){var sp=60*o.s,off=wv(o.u*2*sp,2*sp);ctx.translate(480,270);ctx.rotate(-.5);for(var k=-40;k<40;k++){ctx.fillStyle=al(k%2?o.c2:o.c3,k%2?.22:.12);ctx.fillRect(k*sp+off,-900,sp*.35,1800)}}},
rings:{c:'Geometric',n:'Radial Pulse',f:function(o){var g=ctx.createRadialGradient(480,270,0,480,270,620);g.addColorStop(0,al(o.c2,.25));g.addColorStop(1,al(o.c1,0));ctx.fillStyle=g;ctx.fillRect(0,0,960,540);for(var i=0;i<8;i++){var p=wv(i/8+o.u,1);ctx.strokeStyle=al(i%2?o.c3:o.c2,(1-p)*.7);ctx.lineWidth=(2+p*6)*o.s;ctx.beginPath();ctx.arc(480,270,p*620,0,7);ctx.stroke()}}},
shapes:{c:'Geometric',n:'Floating Shapes',f:function(o){ctx.lineJoin='round';for(var i=0;i<14;i++){var n=3+Math.floor(rnd(i+4)*4),r=(26+rnd(i+6)*60)*o.s,x=rnd(i)*960,y=rnd(i+1)*540+Math.sin(o.th+rnd(i+2)*6.28)*28,a=rnd(i+8)*6.28+(i%2?1:-1)*o.th,c=i%2?o.c3:o.c2;ctx.strokeStyle=al(c,.55);ctx.fillStyle=al(c,.07);ctx.lineWidth=2*o.s;ctx.beginPath();for(var k=0;k<n;k++){var b=a+k*6.283/n;ctx[k?'lineTo':'moveTo'](x+Math.cos(b)*r,y+Math.sin(b)*r)}ctx.closePath();ctx.fill();ctx.stroke()}}}
};
function drawBg(L,t){var P=BP[L.preset]||BP.flow,per=L.loop||6,kc=Math.max(1,Math.round(L.speed||1));ctx.save();ctx.fillStyle=L.color||'#0b1220';ctx.fillRect(0,0,960,540);P.f({th:6.283185307*kc*t/per,u:kc*t/per,s:(L.size||100)/100,c1:L.color||'#0b1220',c2:L.acc||'#7c5cff',c3:L.c3||'#22d3ee'});ctx.restore();L._w=960;L._h=540}
function frame(c,layers,T,bg,sel,showSel,pxs){ctx=c;SC=pxs||1;ctx.save();
 if(bg){ctx.fillStyle=bg;ctx.fillRect(0,0,960,540);var g=ctx.createRadialGradient(480,200,0,480,270,620);g.addColorStop(0,'rgba(255,255,255,.10)');g.addColorStop(1,'rgba(0,0,0,.38)');ctx.fillStyle=g;ctx.fillRect(0,0,960,540)}
 layers.forEach(function(L){var raw=T-L.start;if(L.type==='bg'){ctx.save();drawBg(L,T);ctx.restore();return}if(raw<0||raw>L.dur)return;
  ctx.save();ctx.translate(L.x,L.y);
  var lt=raw*L.speed,r=L.dur-raw,od=L.od==null?.4:L.od,al=1;if(r<od){if(L.out==='rev'&&L._tot)lt=Math.min(lt,L._tot*r/od);else if(L.out!=='none')al=cl(r/od)}ctx.globalAlpha=al;
  L.type==='text'?drawText(L,lt):drawShape(L,lt);ctx.restore()});
 var S=layers[sel];if(showSel&&S&&S._w){ctx.strokeStyle='#47E49E';ctx.setLineDash([6,5]);ctx.lineWidth=2;ctx.strokeRect(S.x-S._w/2-8,S.y-S._h/2-8,S._w+16,S._h+16)}
 ctx.restore();SC=1}
function thumb(c,type,L,t){ctx=c;SC=.25;c.setTransform(1,0,0,1,0,0);c.fillStyle='#09100B';c.fillRect(0,0,240,135);c.save();c.scale(.25,.25);c.translate(480,270);type==='text'?drawText(L,t):type==='bg'?(c.translate(-480,-270),drawBg(L,t)):drawShape(L,t);c.restore();SC=1}
function exportHTML(layers,bg,src){var data=JSON.stringify(layers).replace(/</g,'\\u003c');
 return '<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:transparent}canvas{display:block}</style></head><body><canvas id="c"></canvas><script>'+src+';var LAYERS='+data+',BG='+JSON.stringify(bg)+';var c=document.getElementById("c"),d=window.devicePixelRatio||1;c.width=1280*d;c.height=720*d;c.style.width="1280px";c.style.height="720px";var x=c.getContext("2d");window.seek=function(t){x.setTransform(d*4/3,0,0,d*4/3,0,0);x.clearRect(0,0,960,540);Engine.frame(x,LAYERS,t,BG,-1,false,d*4/3)};window.seek(0);</scr'+'ipt></body></html>'}
return{TP:TP,SP:SP,BP:BP,frame:frame,thumb:thumb,exportHTML:exportHTML}})();
