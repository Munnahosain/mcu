/* Kinetic FX effect library. Every effect is a GLSL function `vec3 fx(vec2 uv)` driven by up to 6 sliders.
   All motion is built from the loop phase (u_phase, 0..2π) with whole-number multiples, so every effect loops seamlessly. */

export type FxParam = { key: string; label: string; min: number; max: number; step: number; def: number };
export type FxEffect = { id: string; name: string; family: string; params: FxParam[]; glsl: string };

const p = (key: string, label: string, min: number, max: number, def: number, step = 0.01): FxParam => ({ key, label, min, max, step, def });
const cyc = (key = "cycles", label = "Cycles per loop", def = 1) => p(key, label, 1, 6, def, 1);

export const PRELUDE = `
precision highp float;
varying vec2 v_uv;
uniform sampler2D u_tex;
uniform vec2 u_res;
uniform vec2 u_texRes;
uniform float u_phase;
uniform float u_p[6];
uniform float u_mix;
uniform float u_bright;
uniform float u_contrast;
uniform float u_sat;
uniform float u_grain;
uniform float u_vig;
uniform float u_seed;
const float PI = 3.14159265;
const float TAU = 6.2831853;

float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<4;i++){ v+=a*noise(p); p=p*2.03+17.1; a*=.5; } return v; }
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
float aspect(){ return u_res.x/u_res.y; }
vec2 asp(vec2 uv){ return (uv-.5)*vec2(aspect(),1.); }
vec2 unasp(vec2 a){ return a/vec2(aspect(),1.)+.5; }
vec2 cover(vec2 uv){
  float ra=u_res.x/u_res.y, ta=u_texRes.x/u_texRes.y;
  vec2 s = ra>ta ? vec2(1., ta/ra) : vec2(ra/ta, 1.);
  return (uv-.5)*s+.5;
}
vec3 T(vec2 uv){ vec2 c=cover(uv); c=1.-abs(mod(c,2.)-1.); return texture2D(u_tex,c).rgb; }
vec3 hueRot(vec3 c, float a){ const mat3 m=mat3(.299,.299,.299,.587,.587,.587,.114,.114,.114);
  float cs=cos(a), sn=sin(a);
  mat3 r=mat3(.299+.701*cs+.168*sn,.299-.299*cs-.328*sn,.299-.3*cs+1.25*sn,
              .587-.587*cs+.33*sn,.587+.413*cs+.035*sn,.587-.588*cs-1.05*sn,
              .114-.114*cs-.497*sn,.114-.114*cs+.292*sn,.114+.886*cs-.203*sn);
  return clamp(r*c,0.,1.); }
float luma(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
`;

export const EPILOGUE = `
void main(){
  vec2 uv = v_uv;
  vec3 base = T(uv);
  vec3 col = mix(base, fx(uv), u_mix);
  col = (col-.5)*u_contrast+.5; col *= u_bright;
  float l = luma(col); col = mix(vec3(l), col, u_sat);
  vec2 q = uv-.5; col *= 1. - u_vig*smoothstep(.25,.85,length(q*vec2(aspect(),1.)));
  col += (hash(uv*u_res+u_seed+floor(u_phase*20.))-.5)*u_grain*.35;
  gl_FragColor = vec4(clamp(col,0.,1.),1.);
}`;

const RAW: FxEffect[] = [
  {
    id: "ripple", name: "Water ripple", family: "Distort",
    params: [p("amount", "Amount", 0, 1, 0.45), p("freq", "Ring density", 2, 40, 16, 1), p("x", "Centre X", 0, 1, 0.5), p("y", "Centre Y", 0, 1, 0.5), p("decay", "Falloff", 0, 6, 1.6), cyc("speed", "Speed", 2)],
    glsl: `vec3 fx(vec2 uv){ vec2 a=asp(uv)-asp(vec2(u_p[2],u_p[3])); float d=length(a);
      float w=sin(d*u_p[1]-u_phase*floor(u_p[5]))*exp(-d*u_p[4])*u_p[0]*.05;
      return T(uv + normalize(a+1e-5)*w); }`,
  },
  {
    id: "wave", name: "Wave warp", family: "Distort",
    params: [p("amount", "Amount", 0, 1, 0.4), p("freq", "Frequency", 1, 30, 8, 0.5), p("angle", "Direction", 0, 360, 90, 1), p("sway", "Cross wave", 0, 1, 0.35), cyc("speed", "Speed", 1)],
    glsl: `vec3 fx(vec2 uv){ float an=radians(u_p[2]); vec2 dir=vec2(cos(an),sin(an)); vec2 nrm=vec2(-dir.y,dir.x);
      float s=floor(u_p[4]);
      float w=sin(dot(asp(uv),dir)*u_p[1]+u_phase*s)*u_p[0]*.04 + sin(dot(asp(uv),nrm)*u_p[1]*.7-u_phase*s)*u_p[3]*u_p[0]*.03;
      return T(uv + nrm*w + dir*w*.4); }`,
  },
  {
    id: "liquid", name: "Liquid flow", family: "Distort",
    params: [p("amount", "Amount", 0, 1, 0.5), p("scale", "Scale", 0.5, 8, 2.4, 0.1), p("flow", "Flow radius", 0, 2, 0.8), p("detail", "Detail", 0, 1, 0.6), p("split", "Colour split", 0, 1, 0.15)],
    glsl: `vec3 fx(vec2 uv){ vec2 a=asp(uv)*u_p[1]; vec2 c=vec2(cos(u_phase),sin(u_phase))*u_p[2];
      vec2 q=vec2(fbm(a+c), fbm(a+c.yx+7.3)); float n=mix(noise(a+c),fbm(a*1.5+q*2.),u_p[3]);
      vec2 off=(q-.5)*u_p[0]*.25 + (n-.5)*u_p[0]*.1; float s=u_p[4]*.02;
      return vec3(T(uv+off*(1.+s*10.)).r, T(uv+off).g, T(uv+off*(1.-s*10.)).b); }`,
  },
  {
    id: "haze", name: "Heat haze", family: "Distort",
    params: [p("amount", "Amount", 0, 1, 0.35), p("scale", "Scale", 2, 40, 14, 0.5), p("rise", "Rise", 0, 1, 0.6), cyc("speed", "Speed", 1)],
    glsl: `vec3 fx(vec2 uv){ float s=floor(u_p[3]); vec2 a=vec2(uv.x*aspect(),uv.y)*u_p[1];
      float n=noise(a+vec2(0.,-u_phase*s*u_p[2]*1.5))+noise(a*1.7+vec2(5.2,u_phase*0.));
      float m=sin(a.y*.7+u_phase*s)*.5+.5;
      return T(uv+vec2((n-1.)*u_p[0]*.03*(.5+m),(noise(a+3.1)-.5)*u_p[0]*.01)); }`,
  },
  {
    id: "swirl", name: "Swirl", family: "Distort",
    params: [p("amount", "Twist", 0, 6, 2.2), p("radius", "Radius", 0.1, 1.4, 0.7), p("x", "Centre X", 0, 1, 0.5), p("y", "Centre Y", 0, 1, 0.5), p("pulse", "Pulse", 0, 1, 0.8)],
    glsl: `vec3 fx(vec2 uv){ vec2 c=asp(vec2(u_p[2],u_p[3])); vec2 a=asp(uv)-c; float d=length(a);
      float k=smoothstep(u_p[1],0.,d); float ang=k*k*u_p[0]*mix(1.,sin(u_phase),u_p[4]);
      a=rot(ang)*a; return T(unasp(a+c)); }`,
  },
  {
    id: "lens", name: "Lens bulge", family: "Distort",
    params: [p("amount", "Strength", -1, 1, 0.6), p("radius", "Radius", 0.1, 1.5, 0.8), p("x", "Centre X", 0, 1, 0.5), p("y", "Centre Y", 0, 1, 0.5), p("pulse", "Pulse", 0, 1, 0.7)],
    glsl: `vec3 fx(vec2 uv){ vec2 c=asp(vec2(u_p[2],u_p[3])); vec2 a=asp(uv)-c; float d=length(a)/u_p[1];
      float k=u_p[0]*mix(1.,sin(u_phase)*.5+.5,u_p[4]); float f=d<1.?pow(d,1.+k)/max(d,1e-4):1.;
      return T(unasp(c+a*f)); }`,
  },
  {
    id: "kaleido", name: "Kaleidoscope", family: "Pattern",
    params: [p("seg", "Segments", 2, 16, 6, 1), p("zoom", "Zoom", 0.3, 3, 1, 0.01), p("spin", "Rotation", 0, 1, 0.5), p("x", "Centre X", 0, 1, 0.5), p("y", "Centre Y", 0, 1, 0.5), cyc("speed", "Speed", 1)],
    glsl: `vec3 fx(vec2 uv){ vec2 a=asp(uv)-asp(vec2(u_p[3],u_p[4])); float r=length(a); float an=atan(a.y,a.x)+u_phase*floor(u_p[5])*u_p[2]*.5;
      float s=TAU/floor(u_p[0]); an=mod(an,s); an=abs(an-s*.5); vec2 b=vec2(cos(an),sin(an))*r/u_p[1];
      return T(unasp(b*.9)); }`,
  },
  {
    id: "mirror", name: "Mirror slide", family: "Pattern",
    params: [p("tiles", "Tiles", 1, 8, 3, 1), p("slide", "Offset", 0, 1, 0.5), p("angle", "Angle", 0, 180, 0, 1), p("flip", "Flip alternate", 0, 1, 1, 1), cyc("speed", "Speed", 1)],
    glsl: `vec3 fx(vec2 uv){ vec2 a=uv-.5; a=rot(radians(u_p[2]))*a; float n=floor(u_p[0]); a.x=a.x*n+u_p[1]*n+u_phase/TAU*floor(u_p[4])*2.;
      float id=floor(a.x+.5); float f=fract(a.x+.5); if(u_p[3]>.5 && mod(id,2.)!=0.) f=1.-f; a.x=f-.5; a.x/=n*0.5+.5-.5*n+n*.0;
      a=rot(-radians(u_p[2]))*a; return T(a+.5); }`,
  },
  {
    id: "crystal", name: "Crystal mosaic", family: "Pattern",
    params: [p("cells", "Cells", 4, 60, 18, 1), p("jitter", "Jitter", 0, 1, 0.8), p("edge", "Edge light", 0, 1, 0.35), p("drift", "Drift", 0, 1, 0.4)],
    glsl: `vec3 fx(vec2 uv){ vec2 a=vec2(uv.x*aspect(),uv.y)*u_p[0]; vec2 ip=floor(a); float best=9.; vec2 bc=vec2(0.); float second=9.;
      for(int j=-1;j<=1;j++){ for(int i=-1;i<=1;i++){ vec2 g=ip+vec2(float(i),float(j)); vec2 r=vec2(hash(g),hash(g+7.1));
        vec2 o=.5+.5*sin(u_phase+TAU*r)*u_p[3]; vec2 cell=g+mix(vec2(.5),o,u_p[1]); float d=length(a-cell);
        if(d<best){ second=best; best=d; bc=cell; } else if(d<second){ second=d; } } }
      vec3 c=T(vec2(bc.x/aspect(),bc.y)/u_p[0]); float e=smoothstep(0.,.18,second-best); return mix(c+u_p[2]*.5,c,e); }`,
  },
  {
    id: "pixel", name: "Pixel pulse", family: "Pattern",
    params: [p("min", "Smallest block", 1, 40, 2, 1), p("max", "Largest block", 2, 120, 40, 1), p("round", "Round blocks", 0, 1, 0), cyc("speed", "Pulses per loop", 1)],
    glsl: `vec3 fx(vec2 uv){ float k=.5-.5*cos(u_phase*floor(u_p[3])); float size=mix(u_p[0],max(u_p[0],u_p[1]),k);
      vec2 g=vec2(size/u_res.x,size/u_res.y); vec2 cell=floor(uv/g)*g+g*.5; vec3 c=T(cell);
      if(u_p[2]>.5){ vec2 f=(uv-cell)/g; c*=smoothstep(.55,.4,length(f)); } return c; }`,
  },
  {
    id: "halftone", name: "Halftone", family: "Pattern",
    params: [p("size", "Dot size", 4, 40, 12, 1), p("contrast", "Contrast", 0.4, 3, 1.3), p("angle", "Angle", 0, 90, 35, 1), p("colour", "Keep colour", 0, 1, 0.7), p("pulse", "Breathe", 0, 1, 0.5)],
    glsl: `vec3 fx(vec2 uv){ vec2 px=uv*u_res; float s=u_p[0]; vec2 r=rot(radians(u_p[2]))*px; vec2 cell=(floor(r/s)+.5)*s;
      vec2 cuv=(rot(-radians(u_p[2]))*cell)/u_res; vec3 c=T(cuv); float l=pow(luma(c),1./u_p[1]);
      float rad=s*.62*sqrt(1.-l+.02)*mix(1.,.75+.25*sin(u_phase),u_p[4]); float d=length(r-cell);
      float m=smoothstep(rad+1.,rad-1.,d); vec3 ink=mix(vec3(.04),c*1.1,u_p[3]); return mix(vec3(.96),ink,m); }`,
  },
  {
    id: "glitch", name: "Digital glitch", family: "Retro",
    params: [p("amount", "Amount", 0, 1, 0.6), p("slices", "Slices", 4, 60, 18, 1), p("split", "RGB split", 0, 1, 0.5), p("steps", "Jumps per loop", 2, 24, 8, 1), p("scan", "Scanlines", 0, 1, 0.2), p("block", "Block noise", 0, 1, 0.25)],
    glsl: `vec3 fx(vec2 uv){ float st=floor(u_phase/TAU*floor(u_p[3])+.5); float row=floor(uv.y*floor(u_p[1]));
      float r=hash(vec2(row,st+u_seed)); float on=step(1.-u_p[0]*.6,hash(vec2(row*.37,st)));
      float sh=(r-.5)*u_p[0]*.25*on; float sp=u_p[2]*.02*(on*.8+.2);
      vec2 b=floor(uv*vec2(14.,9.)); float bl=step(1.-u_p[5]*.12,hash(b+st));
      vec3 c=vec3(T(uv+vec2(sh+sp,0.)).r, T(uv+vec2(sh,0.)).g, T(uv+vec2(sh-sp,0.)).b);
      c=mix(c,c.gbr*1.1,bl); c*=1.-u_p[4]*.35*step(.5,fract(uv.y*u_res.y*.5)); return c; }`,
  },
  {
    id: "chroma", name: "Chromatic drift", family: "Retro",
    params: [p("amount", "Amount", 0, 1, 0.5), p("angle", "Angle", 0, 360, 0, 1), p("radial", "Radial", 0, 1, 0.6), p("spin", "Spin angle", 0, 1, 0.7), cyc("speed", "Speed", 1)],
    glsl: `vec3 fx(vec2 uv){ float an=radians(u_p[1])+u_phase*floor(u_p[4])*u_p[3]; vec2 d=vec2(cos(an),sin(an));
      vec2 a=asp(uv); vec2 o=mix(d,normalize(a+1e-5),u_p[2])*u_p[0]*.02*(.6+.4*sin(u_phase*floor(u_p[4])));
      return vec3(T(uv+o).r,T(uv).g,T(uv-o).b); }`,
  },
  {
    id: "vhs", name: "VHS tape", family: "Retro",
    params: [p("wobble", "Wobble", 0, 1, 0.5), p("bleed", "Colour bleed", 0, 1, 0.5), p("noise", "Tape noise", 0, 1, 0.4), p("track", "Tracking bar", 0, 1, 0.6), p("fade", "Washed colour", 0, 1, 0.3)],
    glsl: `vec3 fx(vec2 uv){ float y=uv.y;
      float pos=fract(-u_phase/TAU); float tb=smoothstep(.08,0.,abs(y-pos))*u_p[3];
      float w=(noise(vec2(y*40.,floor(u_phase*3.)))-.5)*.012*u_p[0] + tb*.03*(hash(vec2(y*300.,floor(u_phase*5.)))-.5);
      vec2 p2=vec2(uv.x+w,uv.y); float b=u_p[1]*.012;
      vec3 c=vec3(T(p2+vec2(b,0.)).r,T(p2).g,T(p2-vec2(b,0.)).b);
      float n=hash(uv*u_res+floor(u_phase*12.))*u_p[2]*.35; c+=n*(.4+tb);
      float l=luma(c); c=mix(c,vec3(l)*vec3(1.05,1.,.92),u_p[4]*.5)*(1.-.12*u_p[4]); c+=tb*.12; return c; }`,
  },
  {
    id: "crt", name: "CRT screen", family: "Retro",
    params: [p("lines", "Scanlines", 60, 600, 240, 1), p("strength", "Line strength", 0, 1, 0.45), p("curve", "Curvature", 0, 1, 0.35), p("flicker", "Flicker", 0, 1, 0.25), p("mask", "RGB mask", 0, 1, 0.4)],
    glsl: `vec3 fx(vec2 uv){ vec2 c=uv*2.-1.; c*=1.+dot(c,c)*u_p[2]*.18; vec2 q=c*.5+.5; if(q.x<0.||q.x>1.||q.y<0.||q.y>1.) return vec3(0.);
      vec3 col=T(q); float sl=.5+.5*sin(q.y*u_p[0]*PI+u_phase*2.); col*=1.-u_p[1]*(1.-sl)*.6;
      float m=mod(floor(q.x*u_res.x),3.); vec3 mk=vec3(m<1.?1.:.55,m>=1.&&m<2.?1.:.55,m>=2.?1.:.55); col*=mix(vec3(1.),mk*1.25,u_p[4]*.6);
      col*=1.-u_p[3]*.08*(.5+.5*sin(u_phase*3.)); col*=1.-.4*smoothstep(.8,1.1,length(c)); return col; }`,
  },
  {
    id: "bloom", name: "Glow bloom", family: "Light",
    params: [p("intensity", "Intensity", 0, 2, 0.9), p("radius", "Radius", 1, 40, 14, 0.5), p("threshold", "Threshold", 0, 1, 0.45), p("pulse", "Pulse", 0, 1, 0.6), p("tint", "Warm tint", 0, 1, 0.2)],
    glsl: `vec3 fx(vec2 uv){ vec3 base=T(uv); vec3 acc=vec3(0.); float rad=u_p[1]*(1.+.35*u_p[3]*sin(u_phase))/u_res.y; float tw=0.;
      for(int i=0;i<16;i++){ float a=float(i)*2.39996; float r=sqrt(float(i)+.5)/4.; vec2 o=vec2(cos(a),sin(a))*r*rad*4.; vec3 s=T(uv+o);
        float w=1.-r/1.2; vec3 b=max(s-u_p[2],0.)/(1.-u_p[2]+.001); acc+=b*w; tw+=w; }
      acc/=tw; acc*=mix(vec3(1.),vec3(1.12,1.,.82),u_p[4]); return base+acc*u_p[0]*(1.+.4*u_p[3]*sin(u_phase)); }`,
  },
  {
    id: "zoomblur", name: "Radial pulse", family: "Light",
    params: [p("strength", "Strength", 0, 1, 0.5), p("x", "Centre X", 0, 1, 0.5), p("y", "Centre Y", 0, 1, 0.5), p("glow", "Brighten", 0, 1, 0.25), cyc("speed", "Pulses per loop", 1)],
    glsl: `vec3 fx(vec2 uv){ vec2 c=vec2(u_p[1],u_p[2]); vec2 d=uv-c; float k=(.5-.5*cos(u_phase*floor(u_p[4])))*u_p[0]*.25+u_p[0]*.03;
      vec3 acc=vec3(0.); for(int i=0;i<18;i++){ float t=float(i)/17.; acc+=T(c+d*(1.-k*t)); } acc/=18.; return acc*(1.+u_p[3]*k*4.); }`,
  },
  {
    id: "shine", name: "Light sweep", family: "Light",
    params: [p("width", "Band width", 0.02, 0.6, 0.18), p("intensity", "Intensity", 0, 2, 0.9), p("angle", "Angle", 0, 180, 28, 1), p("soft", "Softness", 0, 1, 0.5), p("tint", "Warm tint", 0, 1, 0.25)],
    glsl: `vec3 fx(vec2 uv){ vec3 c=T(uv); float an=radians(u_p[2]); vec2 d=vec2(cos(an),sin(an)); float pos=dot(asp(uv),d);
      float travel=mix(-1.3,1.3,fract(u_phase/TAU)); float x=pos-travel; float band=exp(-pow(x/(u_p[0]*mix(.4,1.2,u_p[3])),2.));
      vec3 hl=mix(vec3(1.),vec3(1.,.9,.7),u_p[4]); return c*(1.+band*.25)+hl*band*u_p[1]*(.25+luma(c)*.6); }`,
  },
  {
    id: "neon", name: "Neon edges", family: "Light",
    params: [p("edge", "Edge strength", 0, 4, 1.8), p("glow", "Glow", 0, 1, 0.6), p("hue", "Hue", 0, 360, 190, 1), p("cycle", "Hue cycle", 0, 1, 0.5), p("keep", "Keep image", 0, 1, 0.2)],
    glsl: `vec3 fx(vec2 uv){ vec2 e=1./u_res; float tl=luma(T(uv+vec2(-e.x,e.y))), t=luma(T(uv+vec2(0.,e.y))), tr=luma(T(uv+e)),
      l=luma(T(uv+vec2(-e.x,0.))), r=luma(T(uv+vec2(e.x,0.))), bl=luma(T(uv-e)), b=luma(T(uv-vec2(0.,e.y))), br=luma(T(uv+vec2(e.x,-e.y)));
      float gx=-tl-2.*l-bl+tr+2.*r+br, gy=-tl-2.*t-tr+bl+2.*b+br; float g=clamp(length(vec2(gx,gy))*u_p[0],0.,1.);
      vec3 hc=hueRot(vec3(1.,.15,.35),radians(u_p[2])+u_phase*u_p[3]); vec3 o=hc*g*(1.+u_p[1]*2.)+hc*smoothstep(0.,1.,g)*.3;
      return T(uv)*u_p[4]*.6+o; }`,
  },
  {
    id: "hue", name: "Colour cycle", family: "Colour",
    params: [p("amount", "Range", 0, 1, 1), p("sat", "Saturation boost", 0, 1, 0.2), p("sweep", "Gradient sweep", 0, 1, 0.5), cyc("speed", "Cycles", 1)],
    glsl: `vec3 fx(vec2 uv){ vec3 c=T(uv); float a=u_phase*floor(u_p[3])+uv.x*u_p[2]*TAU*.5; vec3 h=hueRot(c,a*u_p[0]);
      float l=luma(h); return mix(vec3(l),h,1.+u_p[1]); }`,
  },
  {
    id: "duotone", name: "Duotone shift", family: "Colour",
    params: [p("hueA", "Shadow hue", 0, 360, 250, 1), p("hueB", "Light hue", 0, 360, 25, 1), p("shift", "Hue travel", 0, 180, 70, 1), p("contrast", "Contrast", 0.5, 2.5, 1.2), p("keep", "Keep original", 0, 1, 0.1)],
    glsl: `vec3 fx(vec2 uv){ vec3 c=T(uv); float l=clamp((luma(c)-.5)*u_p[3]+.5,0.,1.); float s=sin(u_phase)*radians(u_p[2]);
      vec3 a=hueRot(vec3(.8,.15,.2),radians(u_p[0])+s)*.45; vec3 b=hueRot(vec3(1.,.8,.4),radians(u_p[1])-s);
      return mix(mix(a,b,l),c,u_p[4]); }`,
  },
  {
    id: "kenburns", name: "Slow zoom & pan", family: "Camera",
    params: [p("zoom", "Zoom", 0, 0.6, 0.18), p("pan", "Pan", 0, 0.3, 0.08), p("sway", "Tilt", 0, 6, 1.2, 0.1), p("breath", "Breathe", 0, 1, 0.6), p("dir", "Pan direction", 0, 360, 20, 1)],
    glsl: `vec3 fx(vec2 uv){ float z=1.+u_p[0]*(.5-.5*cos(u_phase))*(1.-u_p[3]*.0)+u_p[3]*.02*sin(u_phase*2.);
      float an=radians(u_p[4]); vec2 off=vec2(cos(an),sin(an))*u_p[1]*sin(u_phase)*.5; vec2 a=uv-.5;
      a=rot(radians(u_p[2])*sin(u_phase))*a/z+off; return T(a+.5); }`,
  },
  {
    id: "quake", name: "Earthquake", family: "Heavy",
    params: [p("power", "Power", 0, 1.5, 1), cyc("freq", "Shake speed", 3), p("split", "RGB split", 0, 1, 0.6), p("zoom", "Zoom punch", 0, 1, 0.5), p("blur", "Motion blur", 0, 1, 0.6)],
    glsl: `vec3 fx(vec2 uv){ float t=u_phase*floor(u_p[1]); float env=.55+.45*sin(u_phase);
      vec2 sh=vec2(sin(t*5.)+.6*sin(t*11.+1.), cos(t*7.)+.6*cos(t*13.+2.))*u_p[0]*.022*env;
      float z=1.+u_p[3]*.14*abs(sin(t*2.))*env; vec2 a=(uv-.5)/z+.5+sh; vec2 d=vec2(u_p[2]*.018*env,0.); vec2 bd=normalize(sh+1e-5)*u_p[4]*.03*env;
      vec3 acc=vec3(0.); for(int i=0;i<7;i++){ float k=float(i)/6.-.5; vec2 o=bd*k; acc+=vec3(T(a+o+d).r,T(a+o).g,T(a+o-d).b); } return acc/7.; }`,
  },
  {
    id: "tunnel", name: "Vortex tunnel", family: "Heavy",
    params: [p("depth", "Depth", 0.2, 3, 1.2), p("twist", "Twist", 0, 3, 0.8), p("tiles", "Segments", 1, 10, 3, 1), cyc("speed", "Speed", 1), p("x", "Centre X", 0, 1, 0.5), p("y", "Centre Y", 0, 1, 0.5)],
    glsl: `vec3 fx(vec2 uv){ vec2 a=asp(uv)-asp(vec2(u_p[4],u_p[5])); float r=length(a); float an=atan(a.y,a.x);
      float inv=1./(r+.12); vec2 q=vec2(an/TAU*floor(u_p[2])+u_p[1]*inv*.12*sin(u_phase)+.0, inv*u_p[0]*.35+u_phase/TAU*floor(u_p[3]));
      vec3 c=T(fract(q)); float fade=smoothstep(0.,.4,r); return c*fade+vec3(1.,.9,.8)*(1.-fade)*.15; }`,
  },
  {
    id: "megaglitch", name: "Mega glitch", family: "Heavy",
    params: [p("blocks", "Block size", 6, 60, 20, 1), p("amount", "Amount", 0, 1, 0.8), p("shift", "Shift", 0, 1, 0.8), cyc("jumps", "Jumps per loop", 10), p("split", "RGB split", 0, 1, 0.8), p("corrupt", "Colour corrupt", 0, 1, 0.6)],
    glsl: `vec3 fx(vec2 uv){ float N=floor(u_p[3])*2.; float k=floor(fract(u_phase/TAU)*N);
      vec2 cell=floor(uv*vec2(u_p[0]*.6,u_p[0])); float h=hash(cell+k*7.3); float on=step(1.-u_p[1]*.55,h);
      float row=floor(uv.y*u_p[0]*3.); float rh=hash(vec2(row,k*3.1)); float ron=step(1.-u_p[1]*.4,rh);
      float dx=(hash(cell.yy+k)-.5)*u_p[2]*.5*on+(hash(vec2(row,k))-.5)*u_p[2]*.35*ron; vec2 a=uv+vec2(dx,0.);
      float sp=u_p[4]*.05*max(on,ron); vec3 c=vec3(T(a+vec2(sp,0.)).r,T(a).g,T(a-vec2(sp,0.)).b);
      float cr=step(1.-u_p[5]*.5,hash(cell*1.7+k))*on; if(cr>.5){ c=(hash(cell+k)>.5)?c.bgr:(1.-c); } return c; }`,
  },
  {
    id: "shatter", name: "Shatter", family: "Heavy",
    params: [p("cells", "Shards", 4, 40, 12, 1), p("push", "Blast", 0, 1.5, 0.7), p("rot", "Spin", 0, 3, 1), p("crack", "Cracks", 0, 1, 0.7), p("gap", "Gap light", 0, 1, 0.2)],
    glsl: `vec3 fx(vec2 uv){ vec2 a=vec2(uv.x*aspect(),uv.y)*u_p[0]; vec2 ip=floor(a); float best=9.,second=9.; vec2 bc=vec2(0.); vec2 bg=vec2(0.);
      for(int j=-1;j<=1;j++){ for(int i=-1;i<=1;i++){ vec2 g=ip+vec2(float(i),float(j)); vec2 cell=g+.5+(vec2(hash(g),hash(g+7.1))-.5)*.9; float d=length(a-cell);
        if(d<best){ second=best; best=d; bc=cell; bg=g; } else if(d<second){ second=d; } } }
      float p=.5-.5*cos(u_phase); vec2 dir=normalize(bc-vec2(.5*aspect(),.5)*u_p[0]+1e-4); float ang=(hash(bg+3.3)-.5)*u_p[2]*3.*p;
      vec2 src=bc+rot(ang)*(a-bc)-dir*u_p[1]*p*(.6+hash(bg)*.8)*1.6; vec3 c=T(vec2(src.x/aspect(),src.y)/u_p[0]);
      float e=smoothstep(0.,.09,second-best); return mix(vec3(u_p[4]*.6),c,mix(1.,e,u_p[3]*(.35+.65*p))); }`,
  },
  {
    id: "smear", name: "Speed streaks", family: "Heavy",
    params: [p("len", "Length", 0, 1, 0.6), p("angle", "Angle", 0, 360, 0, 1), p("freq", "Streak density", 4, 90, 30, 1), p("bright", "Highlight pull", 0, 1, 0.6), p("pulse", "Pulse", 0, 1, 0.5)],
    glsl: `vec3 fx(vec2 uv){ float an=radians(u_p[1]); vec2 d=vec2(cos(an),sin(an)); vec2 n2=vec2(-d.y,d.x);
      float lane=dot(asp(uv),n2)*u_p[2]; float nz=.35+.65*noise(vec2(lane,floor(lane)*1.7+sin(u_phase)*.5)); float k=u_p[0]*.45*nz*(1.-u_p[4]*.5+u_p[4]*.5*sin(u_phase));
      vec3 acc=vec3(0.); vec3 mx=T(uv); for(int i=0;i<18;i++){ float t=float(i)/17.; vec3 s=T(uv-d*k*t/vec2(aspect(),1.)*1.); acc+=s; mx=max(mx,s*(1.-t*.4)); }
      acc/=18.; return mix(acc,mx,u_p[3]); }`,
  },
  {
    id: "melt", name: "Melt", family: "Heavy",
    params: [p("melt", "Melt", 0, 1.5, 1), p("width", "Drip width", 2, 60, 14, 1), p("wobble", "Wobble", 0, 1, 0.5), p("heat", "Heat glow", 0, 1, 0.35), cyc("speed", "Wobble speed", 2)],
    glsl: `vec3 fx(vec2 uv){ float s=floor(u_p[4]); float p=.5-.5*cos(u_phase);
      float dr=noise(vec2(uv.x*u_p[1],1.))+.5*noise(vec2(uv.x*u_p[1]*2.7,5.)); float drip=u_p[0]*.45*p*dr*(.4+.6*uv.y);
      float wob=sin(uv.y*14.+u_phase*s)*u_p[2]*.02*p*(1.-uv.y*.3); vec2 a=vec2(uv.x+wob,uv.y+drip); vec3 c=T(a);
      float h=u_p[3]*p*smoothstep(0.,.5,drip)*1.2; return c+vec3(.9,.35,.05)*h*(.4+luma(c)); }`,
  },
  {
    id: "blast", name: "Explosion blast", family: "Heavy",
    params: [p("power", "Power", 0, 1.5, 1), p("flash", "Flash", 0, 1, 0.6), p("shock", "Shockwave", 0, 1, 0.7), p("split", "RGB split", 0, 1, 0.5), cyc("cycles", "Blasts per loop", 1), p("x", "Centre X", 0, 1, 0.5)],
    glsl: `vec3 fx(vec2 uv){ vec2 c=vec2(u_p[5],.5); float n=floor(u_p[4]); float e=pow(.5-.5*cos(u_phase*n),3.); vec2 d=uv-c; float r=length(asp(uv)-asp(c));
      float rr=fract(u_phase/TAU*n)*1.5; float ring=exp(-pow((r-rr)/.07,2.))*u_p[2]; vec2 dd=d+normalize(d+1e-5)*ring*.06;
      float k=u_p[0]*e*.5; vec3 acc=vec3(0.); for(int i=0;i<20;i++){ float t=float(i)/19.; vec2 s=c+dd*(1.-k*t); vec2 sp=d*u_p[3]*.05*e*t; acc+=vec3(T(s+sp).r,T(s).g,T(s-sp).b); }
      acc/=20.; acc+=vec3(1.,.8,.55)*u_p[1]*e*e*(.6+.8*exp(-r*3.)); acc+=vec3(1.,.9,.7)*ring*.25; return acc; }`,
  },
  {
    id: "prism", name: "Prism burst", family: "Heavy",
    params: [p("amount", "Dispersion", 0, 1.5, 0.9), p("mode", "Radial / linear", 0, 1, 0.6), p("angle", "Angle", 0, 360, 30, 1), p("x", "Centre X", 0, 1, 0.5), p("y", "Centre Y", 0, 1, 0.5), cyc("cycles", "Pulses", 1)],
    glsl: `vec3 fx(vec2 uv){ vec2 c=vec2(u_p[3],u_p[4]); vec2 rd=uv-c; float an=radians(u_p[2]); vec2 ld=vec2(cos(an),sin(an))*.5; vec2 dir=mix(ld,rd,u_p[1]);
      float amt=u_p[0]*.22*(.65+.35*sin(u_phase*floor(u_p[5]))); vec3 acc=vec3(0.); vec3 ws=vec3(0.);
      for(int i=0;i<10;i++){ float t=float(i)/9.; vec3 w=.5+.5*cos(TAU*(t+vec3(0.,.33,.67))); acc+=T(uv+dir*(t-.5)*amt)*w; ws+=w; }
      return acc/ws*1.05; }`,
  },
  {
    id: "strobe", name: "Strobe punch", family: "Heavy",
    params: [p("flashes", "Flashes per loop", 1, 12, 4, 1), p("sharp", "Sharpness", 0, 1, 0.6), p("invert", "Invert", 0, 1, 0.5), p("flash", "Flash", 0, 1, 0.6), p("split", "RGB split", 0, 1, 0.5), p("punch", "Contrast punch", 0, 1, 0.6)],
    glsl: `vec3 fx(vec2 uv){ float n=floor(u_p[0]); float pl=pow(.5+.5*cos(u_phase*n),1.+u_p[1]*10.); vec2 sp=vec2(u_p[4]*.04*pl,0.);
      vec3 c=vec3(T(uv+sp).r,T(uv).g,T(uv-sp).b); c=mix(c,1.-c,pl*u_p[2]); c=(c-.5)*(1.+pl*u_p[5]*2.5)+.5; return c+pl*u_p[3]*.9; }`,
  },
  {
    id: "blackhole", name: "Black hole", family: "Heavy",
    params: [p("pull", "Gravity", 0, 1.5, 1), p("twist", "Twist", 0, 2, 1), p("size", "Core size", 0.05, 0.6, 0.22), p("glow", "Ring glow", 0, 1.5, 0.8), p("x", "Centre X", 0, 1, 0.5), p("y", "Centre Y", 0, 1, 0.5)],
    glsl: `vec3 fx(vec2 uv){ vec2 c=asp(vec2(u_p[4],u_p[5])); vec2 a=asp(uv)-c; float r=length(a); float br=1.+.12*sin(u_phase);
      float ang=u_p[1]*3.2*exp(-r*3.5)*(.8+.2*sin(u_phase)); float sc=1.+u_p[0]*3.5*exp(-r*4.5)*br; vec3 col=T(unasp(c+rot(ang)*a*sc));
      float core=u_p[2]*br; float dark=smoothstep(core*.8,core*1.15,r); float ring=exp(-pow((r-core*1.25)/(.03+core*.12),2.));
      vec3 rc=hueRot(vec3(1.,.62,.25),u_phase*0.+atan(a.y,a.x)*.0)*(.6+.4*sin(atan(a.y,a.x)*2.+u_phase)); return col*dark+rc*ring*u_p[3]; }`,
  },
  {
    id: "pixelstorm", name: "Pixel storm", family: "Heavy",
    params: [p("size", "Block size", 2, 120, 44, 1), p("scatter", "Scatter", 0, 4, 1.6), p("pulse", "Size pulse", 0, 1, 0.8), p("levels", "Colour levels", 2, 16, 7, 1), cyc("jumps", "Re-scatter per loop", 6)],
    glsl: `vec3 fx(vec2 uv){ float sz=max(2.,u_p[0]*(1.-u_p[2]*(.5-.5*cos(u_phase)))); vec2 cell=floor(uv*u_res/sz); vec2 q=(cell+.5)*sz/u_res;
      float k=floor(fract(u_phase/TAU)*floor(u_p[4])*2.); vec2 j=(vec2(hash(cell+k),hash(cell+k+3.7))-.5)*u_p[1]*sz/u_res*2.; vec3 c=T(q+j);
      float lv=floor(u_p[3]); return floor(c*lv+.5)/lv; }`,
  },
  {
    id: "echo", name: "Echo trails", family: "Heavy",
    params: [p("dist", "Distance", 0, 1.5, 0.7), p("spread", "Time spread", 0, 3.1, 1.3), p("zoom", "Zoom", 0, 1, 0.5), p("hue", "Hue shift", 0, 1, 0.5), p("fade", "Trail fade", 0, 1, 0.55), p("angle", "Angle", 0, 360, 30, 1)],
    glsl: `vec3 fx(vec2 uv){ vec2 dir=vec2(cos(radians(u_p[5])),sin(radians(u_p[5]))); vec3 acc=T(uv); vec3 res=acc;
      for(int i=1;i<9;i++){ float t=float(i)/8.; float s=sin(u_phase-t*u_p[1]); vec2 o=dir*u_p[0]*.14*t*s; float z=1.+u_p[2]*.25*t*(.5+.5*sin(u_phase*1.-t*u_p[1]));
        vec3 c=hueRot(T((uv-.5)/z+.5+o),t*u_p[3]*3.); float w=pow(1.-t,1.+u_p[4]*3.)*.9; res=1.-(1.-res)*(1.-c*w); } return res; }`,
  },
];

/** Heavy effects first, the rest keep their order. */
export const EFFECTS: FxEffect[] = [...RAW.filter((e) => e.family === "Heavy"), ...RAW.filter((e) => e.family !== "Heavy")];

export const EFFECT_MAP: Record<string, FxEffect> = Object.fromEntries(EFFECTS.map((e) => [e.id, e]));
export const FAMILIES = Array.from(new Set(EFFECTS.map((e) => e.family)));

export const buildFragment = (e: FxEffect) => `${PRELUDE}\n${e.glsl}\n${EPILOGUE}`;
