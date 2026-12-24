// WebGL 2 renderer. All positions are handled relative to a moving centre (uC), which keeps the
// wrap-around seamless and lets the shader bend the ground away with distance.
import { W, H, CH, NC, meshChunk, delta, B } from './world.js';
import { buildModels, buildPlants, rgb } from './models.js';
import { BONES, Rig } from './tater.js';

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;`;

const LIGHT = `
uniform vec3 uSun, uSunC, uAmbS, uAmbG, uHor, uZen, uGlow; uniform vec2 uFog; uniform highp sampler2DShadow uSh; uniform mat4 uSM; uniform float uShOn;
vec3 sky(vec3 d){ float y=max(d.y,0.); vec3 c=mix(uHor,uZen,pow(y,.42)); float s=max(dot(d,uSun),0.); return c+uGlow*(pow(s,5.)*.22+pow(s,48.)*.5); }
float shade(vec3 p, vec3 n){
  if(uShOn<.5) return 1.;
  vec3 q=(uSM*vec4(p+n*.07+uSun*.05,1.)).xyz*.5+.5; vec2 e=min(q.xy,1.-q.xy); float ed=min(e.x,e.y); if(ed<0.||q.z>1.) return 1.;
  float t=1./float(textureSize(uSh,0).x), s=0.;
  s+=texture(uSh,q+vec3(-.6*t,-.3*t,0.)); s+=texture(uSh,q+vec3(.6*t,.3*t,0.)); s+=texture(uSh,q+vec3(.3*t,-.6*t,0.)); s+=texture(uSh,q+vec3(-.3*t,.6*t,0.));
  return mix(1.,s*.25,smoothstep(0.,.06,ed));
}
vec3 tone(vec3 c){ c*=1.12; c=c*(1.+c*.16)/(1.+c*.62); return pow(clamp(c,0.,1.),vec3(1./2.2)); }
vec3 haze(vec3 c, vec3 rel, vec3 eye){ float f=smoothstep(uFog.x,uFog.y,length(rel.xz)); vec3 d=normalize(vec3(rel.x-eye.x,0.,rel.z-eye.z)+1e-5); return mix(c,sky(d),f*f*(3.-2.*f)); }`;

// Cloud shadows drift over ground and machines alike. uN is the noise texture.
const CLOUDS = `
precision highp sampler3D; uniform sampler3D uN; uniform float uShade;
float cloudy(vec2 w, float t){ return 1.-uShade*smoothstep(.5,.74,texture(uN,vec3(w/64.+t*.0035,.31)).r); }`;

const POINTS = `
uniform vec4 uPL[8]; uniform vec3 uPLC[8]; uniform int uNPL;
vec3 lamps(vec3 p, vec3 n){ vec3 c=vec3(0.); for(int i=0;i<uNPL;i++){ vec3 d=uPL[i].xyz-p; float l=length(d); float a=max(0.,1.-l/uPL[i].w); c+=uPLC[i]*a*a*(.35+.65*max(dot(n,d/max(l,.01)),0.)); } return c; }`;

const VOX_V = `${HEAD}
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in uint aI; layout(location=3) in vec4 aC; layout(location=4) in vec4 aM; layout(location=5) in vec4 aG;
uniform mat4 uVP, uSM; uniform vec3 uOff, uW; uniform float uBend;
out vec3 vR, vW, vL, vN; flat out int vI; out vec4 vC, vM; out vec2 vG;
#ifndef SHADOW
${POINTS}
#endif
void main(){ vec3 p=aP/256.; vec3 r=p+uOff;
#ifdef SHADOW
 gl_Position=uSM*vec4(r,1.);
#else
 vN=aN; vR=r; vW=p+uW; vI=int(aI); vC=vec4(aC.rgb*aC.rgb,aC.a); vM=aM; vG=aG.xy; vL=lamps(r,normalize(aN));
 r.y-=uBend*dot(r.xz,r.xz); gl_Position=uVP*vec4(r,1.);
#endif
}`;

// uN is a small repeating 3D noise: r soft clouds, g cells, b fine grain, a broad patches.
const VOX_F = `${HEAD}
${LIGHT}
${CLOUDS}
uniform sampler3D uG; uniform vec3 uPal[19]; uniform vec3 uEye; uniform float uT, uGrid, uNight; uniform vec4 uScan, uSel;
in vec3 vR, vW, vL, vN; flat in int vI; in vec4 vC, vM; in vec2 vG; out vec4 o;
vec3 lean(vec3 n, vec3 g){ return normalize(n-(g-dot(g,n)*n)); }
float star(vec2 p){ float a=atan(p.x,p.y), r=length(p), s=1.2566; a=mod(a+s*.5,s)-s*.5; vec2 q=r*vec2(sin(abs(a)),cos(a)); vec2 e=vec2(.2245,.309)-vec2(0.,1.); return dot(q-vec2(0.,1.),normalize(vec2(e.y,-e.x)))*-1.; }
void main(){
  vec3 q=vW, N=normalize(vN); float dist=length(vR-uEye), near=1.-smoothstep(14.,46.,dist), fine=1.-smoothstep(5.,20.,dist);
  vec4 n1=texture(uN,q/8.), n2=texture(uN,q/32.), n3=texture(uN,q/2.);
  vec3 c; vec3 slope=(texture(uG,q/8.).rgb-.502)*1.5+(texture(uG,q/2.+.3).rgb-.502)*.8*fine; float grit=.5; if(fine>0.){ grit=mix(.5,texture(uN,q*1.).b*.6+texture(uN,q.zxy*1.9).r*.4,fine); slope+=(texture(uG,q*1.).rgb-.502)*.55*fine; } float em=0., gloss=0., day=vM.w, ao=vC.a; int id=vI;
  if(id==0){
    c=vC.rgb; float steep=1.-smoothstep(.5,.86,N.y);
    // Bare ground: bands of sediment on cliffs, cracks and grain everywhere.
    float y=q.y+(n2.r-.5)*5.+(n1.r-.5)*1.2, band=texture(uN,vec3(.37,y/9.,.61)).a*.65+texture(uN,vec3(.11,y/3.,.23)).b*.35;
    c*=mix(1.,.62+.8*band,steep*.75); { float ch=texture(uN,vec3(q.x,q.y*.55,q.z)/7.+.2).g, ed=smoothstep(.0,.2,ch-texture(uN,vec3(q.x,q.y*.55+.4,q.z)/7.+.2).g+.06); c*=1.+(ed-.4)*.42*steep; } c*=.78+.44*n1.r; float crack=smoothstep(.0,.16,texture(uN,vec3(q.x,q.y*1.6,q.z)/4.+n1.rrr*.06).g);
    slope*=1.+steep*1.1; c*=mix(1.,.72+.28*crack,steep*near); c*=1.+(n3.b-.5)*.2*near+(grit-.5)*.26;
    if(vG.y>.01){ c=mix(c,vec3(.17,.16,.18)*(.7+.6*n1.b),min(1.,vG.y*1.4)); }
    // Turf holds on wherever the slope lets it.
    float turf=smoothstep(.3,.62,vG.x+(n1.r-.5)*.5+(n3.b-.5)*.12)*smoothstep(.43,.66,N.y+(n1.b-.5)*.3+(n2.r-.5)*.12);
    vec3 g=uPal[1]*(.62+.62*n2.a)*(.8+.4*n1.r); g=mix(g,g*vec3(1.35,1.16,.7),smoothstep(.45,.75,n2.r)*.55); g=mix(g,g*vec3(.62,.82,1.12),(1.-smoothstep(.2,.48,n2.r))*.6); g*=1.+(n3.b-.5)*.34*near+(grit-.5)*.34; float edge=turf*(1.-turf)*4.; c=mix(c,g,turf); c*=1.-edge*.22; slope*=1.-turf*.25;
    // Ore: lumps and seams in dark rock.
    float w=vM.x+vM.y+vM.z; if(w>.02){ vec3 oc=(uPal[5]*vM.x+uPal[6]*vM.y+uPal[7]*vM.z)/w; vec4 k=texture(uN,q/4.+(n1.rgb-.5)*.12); float lump=1.-smoothstep(.2,.42,k.g+(1.-w)*.34), rim=smoothstep(.2,.42,k.g)*(1.-smoothstep(.42,.6,k.g));
      vec3 host=uPal[4]*(.7+.7*n1.r); c=mix(c,host,smoothstep(.12,.55,w)); c=mix(c,oc*(.72+.55*n3.b),lump); c*=1.-rim*.35*w; gloss=lump*.8;
      if(near>0.){ vec3 b=q/4.+(n1.rgb-.5)*.12; slope+=near*w*2.6*(1.-smoothstep(.36,.6,k.g))*(k.g-vec3(texture(uN,b-vec3(.02,0,0)).g,texture(uN,b-vec3(0,.02,0)).g,texture(uN,b-vec3(0,0,.02)).g))*-6.; } float cr=vM.z/w; em=lump*cr*(.5+.3*sin(uT*1.2+n1.r*20.)); float tw=pow(max(0.,sin(uT*1.6+k.b*90.+q.x*3.)),22.); c+=oc*lump*tw*.8*near; }
    N=lean(N,slope*near*.9);
  } else {
    vec3 A=abs(vN), f=fract(q); vec2 u=A.y>.5?f.xz:(A.x>.5?f.zy:f.xy); float e=min(min(u.x,1.-u.x),min(u.y,1.-u.y)); c=vC.rgb*(.9+.2*n3.b); N=normalize(vN); slope*=.6;
    if(id==12){ c=uPal[12]*(.93+.1*n1.r); c*=mix(1.,.55,(1.-smoothstep(.015,.05,e))*near); float b=length(abs(u-.5)-.37); c*=mix(1.,.6,(1.-smoothstep(.02,.045,b))*near); float l=abs(u.y-.5); c*=1.-.12*step(l,.012)*near; gloss=.35; }
    if(id==13){ em=.95+.25*smoothstep(.1,.4,e); c=mix(uPal[14],c,smoothstep(.05,.09,e)); em*=smoothstep(.05,.09,e); }
    if(id==16){ // landing pad with painted markings
      vec2 p=q.xz-64.5; float r=length(p); c=uPal[16]*(.62+.3*n1.r+.14*n3.b); c*=mix(1.,.7,(1.-smoothstep(.01,.04,e))*near); float up=step(.5,vN.y), aa=.02+dist*.002;
      float an=atan(p.y,p.x), dash=smoothstep(.0,.06,abs(fract(an*3.8197)-.5)-.12), w8=abs(fract(an*.63662+.5)-.5)*r*1.5708;
      c=mix(c,vec3(1.,.42,.03),up*(1.-smoothstep(.13,.13+aa,abs(r-3.02)))*dash*(.85+.15*n1.b)); c=mix(c,vec3(.02,.33,.32),up*(1.-smoothstep(.05,.05+aa,abs(r-2.66)))); float cv=abs(fract((r+w8*.9)*1.9)-.5); c=mix(c,vec3(1.,.68,.12),up*step(1.72,r)*step(r,2.5)*(1.-smoothstep(.2,.2+aa,w8))*(1.-smoothstep(.12,.16,cv))); }
    if(id==17){ c=uPal[17]*(.6+.7*n1.r)*(.85+.3*n3.b); float row=floor(q.y*2.), k=fract(q.y*2.), s=u.x*4.+floor(n1.a*3.), on=step(.45,fract(sin(row*37.7+floor(s)*11.3+floor(q.x)*5.1+floor(q.z)*7.7)*431.5)); float gl=(1.-smoothstep(.1,.17,abs(fract(s)-.5)))*step(.2,k)*step(k,.8)*on*step(A.y,.5)*step(.12,e); em=gl*(1.1+.4*sin(uT*1.4+q.y*2.)); c=mix(c,vec3(.68,.36,1.),gl); c*=1.-.35*(1.-smoothstep(.02,.07,e)); }
    N=lean(N,slope*near*.3);
  }
  float nl=max(dot(N,uSun),0.), g0=max(dot(normalize(vN),uSun),0.), sh=(g0>0.&&day>.35?shade(vR,normalize(vN)):0.)*cloudy(q.xz,uT);
  vec3 li=uSunC*nl*sh*smoothstep(.35,.75,day)+mix(uAmbG,uAmbS,N.y*.5+.5)*(day*day*.96+.04)+vL*(.8+.2*N.y);
  vec3 v=normalize(uEye-vR); float sp=pow(max(dot(N,normalize(v+uSun)),0.),36.)*gloss;
  vec3 col=c*li*ao+uSunC*sp*sh*.5+c*em;
  if(uScan.w>0.){ float d=length(vR.xz-uScan.xz), k=abs(d-uScan.y); col+=vec3(1.,.95,.8)*uScan.w*(exp(-k*k*1.2)*.9); float w=vM.x+vM.y+vM.z; if(d<uScan.y&&id==0&&w>.1) col+=(uPal[5]*vM.x+uPal[6]*vM.y+uPal[7]*vM.z)*(.35+.35*sin(uT*5.))*min(1.,uScan.w*2.); }
  if(uSel.w>0.){ vec3 d=abs(vR-uSel.xyz); float m=max(d.x,max(d.y*.8,d.z)); col=mix(col,vec3(1.,.93,.75),(1.-smoothstep(.5,.56,m))*(.12+.5*smoothstep(.4,.53,m))*uSel.w); }
  if(uGrid>0.&&vN.y>.35){ vec2 f=fract(q.xz); float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y)); col=mix(col,col*.55+.02,(1.-smoothstep(.015,.05,e))*uGrid*(1.-smoothstep(18.,34.,length(vR.xz)))); }
  float far=1.-smoothstep(uFog.x,uFog.y,length(vR.xz)); o=vec4(tone(haze(col,vR,uEye)),clamp(em*.75+sp*sh*.5,0.,1.)*far);
}`;

const LIQ_V = `${HEAD}
layout(location=0) in uvec4 a; uniform mat4 uVP; uniform vec3 uOff,uW; uniform float uBend,uT; out vec3 vR,vW; out float vD;
void main(){ vec3 p=vec3(a.xyz); vW=p+uW; vD=float(a.w)/64.-.5; vec3 r=p+uOff; r.y-=.1+.04*sin(uT*1.3+vW.x*.6+vW.z*.8); vR=r; r.y-=uBend*dot(r.xz,r.xz); gl_Position=uVP*vec4(r,1.); }`;
const LIQ_F = `${HEAD}
precision highp sampler3D;
${LIGHT}
uniform sampler3D uN; uniform vec3 uCol,uEye; uniform float uT; in vec3 vR,vW; in float vD; out vec4 o;
void main(){ vec3 v=normalize(vR-uEye); vec2 q=vW.xz; vec4 a=texture(uN,vec3(q/8.+uT*.012,uT*.03)), b=texture(uN,vec3(q.yx/4.-uT*.02,uT*.05+.4));
 float near=1.-smoothstep(10.,45.,length(vR-uEye)); vec3 n=normalize(vec3((a.r-.5)*.5+(b.r-.5)*.4,1./(.25+near),(a.a-.5)*.5+(b.a-.5)*.4)); float fr=pow(1.-max(dot(-v,n),0.),4.);
 float deep=smoothstep(-.1,1.8,vD), foam=1.-smoothstep(.0,.3,vD+(a.r-.5)*.35+.05*sin(uT*1.1+q.x)); vec3 base=mix(uCol*1.15+.03,uCol*.45,deep);
 vec3 c=base*(uSunC*max(uSun.y,0.)*shade(vR,vec3(0,1,0))+uAmbS)*(.85+.3*b.r); vec3 rf=sky(reflect(v,n)); float sp=pow(max(dot(reflect(v,n),uSun),0.),220.);
 c=mix(c,rf,.08+fr*.72)+uGlow*sp*4.+uCol*.06; c=mix(c,(uSunC*max(uSun.y,0.)*.45+uAmbS)*.9,foam*.75); o=vec4(tone(haze(c,vR,uEye)),clamp(mix(.55,.93,deep)+fr*.3+foam*.3,0.,1.)); }`;

const MOD_V = `${HEAD}
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=3) in vec2 aX;
layout(location=4) in vec4 iA; layout(location=5) in vec4 iB; layout(location=6) in vec4 iC;
uniform mat4 uVP,uSM,uB[${BONES}]; uniform vec3 uC; uniform float uBend,uT,uWrap,uNight,uCut; flat out float vCut;
out vec3 vR,vN,vC,vL,vP,vO; out vec2 vG; flat out int vPart; out float vAl;
#ifndef SHADOW
${POINTS}
#endif
mat2 R(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
void main(){
  vec3 p=aP,n=aN; int k=int(aX.x+.5); float st=iB.x, g=aX.y, wk=mod(st,2.);
  if(k>=40){ float f=aX.x-40.; int b=int(floor(f+.0005)); float w=clamp(f-float(b),0.,1.); mat4 m=uB[b]; if(w>.002) m=m*(1.-w)+uB[min(b+1,${BONES-1})]*w; p=(m*vec4(p,1.)).xyz; n=normalize(mat3(m)*n); if(g<-.5){ k=19; g=0.; } }
  if(k==1){ float a=uT*7.*st; p.xz=R(a)*p.xz; n.xz=R(a)*n.xz; p.y-=(.06+.05*sin(uT*9.))*st; }
  if(k==2){ float a=uT*2.6*st+iA.x; p.yz=R(a)*(p.yz-vec2(3.23,0.))+vec2(3.23,0.); n.yz=R(a)*n.yz; }
  if(k==3) p.y+=.12*sin(uT*8.)*st;
  if(k==5){ p.xz=R(uT*.9)*p.xz; n.xz=R(uT*.9)*n.xz; p.y+=.1*sin(uT*1.6); }
  if(k==6) p.y*=(.8+.25*sin(uT*43.)+.15*sin(uT*71.))*st;
  if(k==7||k==8){ float a=sin(uT*10.)*.75*wk*(k==7?1.:-1.), y=.62; p.xy=R(a)*(p.xy-vec2(0.,y))+vec2(0.,y); }
  if(k==20||k==21){ float y=1.08, a=sin(uT*10.)*.8*wk*(k==21?1.:-1.); mat2 m=R(a); p.xy=m*(p.xy-vec2(0.,y))+vec2(0.,y); n.xy=m*n.xy; }
  if(k==12){ float d=length((iA.xz-uC.xz)-uWrap*round((iA.xz-uC.xz)/max(uWrap,1.))); p*=(1.-smoothstep(30.,42.,d))*mix(.4,1.,smoothstep(.45,1.5,d)); float a=uT*1.7+iA.x*.9+iA.z*.7; p.xz+=vec2(sin(a),cos(a*.8))*p.y*p.y*.32; }
  if(k==13){ g*=.18+.95*uNight; float a=uT*.7+iA.x; p.xz+=vec2(sin(a),cos(a*1.1))*.006*p.y*p.y; }
  if(k==14||k==15){ float s=k==14?1.:-1., a=sin(uT*2.1+iA.w*3.)*.5*smoothstep(0.,1.2,abs(p.z)); p.y+=abs(p.z)*a; }
  if(k==16){ float w=p.x-.04; p.z+=sin(p.x*4.2-uT*4.5)*.16*w+sin(p.y*3.+uT*2.)*.04*w; p.y-=w*w*.05; n=normalize(vec3(-cos(p.x*4.2-uT*4.5)*.5*w,0.,n.z)); }
  if(k==9) g*=.12+.88*st*(.85+.15*sin(uT*6.));
  vCut=0.; if((k==13||k==25)&&uCut>0.){ vec2 d=iA.xz-uC.xz; d-=uWrap*round(d/max(uWrap,1.)); vCut=uCut*(1.-smoothstep(33.,37.,length(d))); if(vCut>.98) p=vec3(0.); }
  vP=p; vPart=k; vO=aP+fract(iA.xyz*.37)*step(12.5,aX.x)*step(aX.x,25.5)*3.;
  p*=iB.y; p.y+=iB.w>0.?(p.x+.5)*iB.w:-(.5-p.x)*iB.w;
  mat2 m=R(iA.w); p.xz=m*p.xz; n.xz=m*n.xz;
  vec3 r=iA.xyz-uC; r.xz-=uWrap*round(r.xz/max(uWrap,1.)); r+=p;
#ifdef SHADOW
  gl_Position=uSM*vec4(r,1.);
#else
  vR=r; vN=n; vC=aC*iC.rgb; vG=vec2(g,iB.z); vAl=iC.a; vL=lamps(r,n);
  r.y-=uBend*dot(r.xz,r.xz); gl_Position=uVP*vec4(r,1.);
#endif
}`;
const MOD_F = `${HEAD}
${LIGHT}
${CLOUDS}
uniform vec3 uEye,uC; uniform float uT,uSpeed,uGhost; flat in float vCut; in vec3 vR,vN,vC,vL,vP,vO; in vec2 vG; flat in int vPart; in float vAl; out vec4 o;
uniform sampler3D uG; uniform float uMat;
void main(){
  vec3 n=normalize(vN), c=vC;
  if(vCut>0.&&vCut>fract(dot(floor(gl_FragCoord.xy),vec2(.7548,.5698)))) discard;
  float soft=0., ao=1., dv=length(vR-uEye), fine=1.-smoothstep(10.,34.,dv);
  // Surfaces, painted rather than photographed. 1 enamelled metal, 2 plants, 3 stone, 4 cloth and skin.
  if(uMat>.5&&uMat<1.5){ vec4 a=texture(uN,vO*.42), b=texture(uN,vO*1.35+.3); c*=.86+.28*a.r; float rub=smoothstep(.6,.86,b.b*.55+a.a*.5); c=mix(c,c*1.3+.05,rub*.4*fine); c*=1.-.16*smoothstep(.55,.8,texture(uN,vO*.8+.6).r)*fine; ao=mix(.62,1.,smoothstep(-.1,.75,vO.y)); n=normalize(n-(texture(uG,vO*.55).rgb-.502)*.12*fine); }
  if(vPart==13){ vec4 a=texture(uN,vO*.3), b=texture(uN,vO*.62+a.rgb*.09); float leaf=smoothstep(.05,.5,b.g); c*=1.2-.3*leaf+.2*(a.r-.5); n=normalize(n-(texture(uG,vO*.6).rgb-.502)*.85*(.35+.65*fine)); soft=.55; }
  else if(uMat>1.5&&uMat<2.5){ vec4 a=texture(uN,vO*.36); vec4 b=texture(uN,vec3(vO.x,vO.y*.35,vO.z)*1.3); c*=.8+.3*a.r+.16*(b.b-.5)*fine; n=normalize(n-(texture(uG,vO*.7).rgb-.502)*.5*fine); ao=mix(.6,1.,smoothstep(-.3,1.2,vO.y)); }
  if(uMat>4.5&&vPart!=13){ vec3 w=vec3(vO.x,vO.y*.6,vO.z); vec4 a=texture(uN,w*.16), b=texture(uN,w*.55+.2); float chip=smoothstep(.12,.3,texture(uN,w*.19+a.rgb*.03).g); c*=(.84+.34*a.r)*mix(.8,1.04,chip)*(1.+.14*(b.b-.5)*fine); n=normalize(n-(texture(uG,w*.3).rgb-.502)*.7*(.4+.6*fine)); ao=mix(.55,1.,smoothstep(-.3,2.6,vO.y)); }
  if(uMat>2.5&&uMat<3.5){ vec4 a=texture(uN,vO*1.1); c*=.84+.32*a.r; n=normalize(n-(texture(uG,vO*1.6).rgb-.502)*.4*fine); ao=mix(.6,1.,smoothstep(-.1,.35,vO.y)); }
  if(uMat>3.5&&uMat<4.5){ c*=.95+.1*texture(uN,vO*2.2).r; soft=.22; }
  if(vPart==12) { n=normalize(n+vec3(0.,.35,0.)); soft=.5; }
  if(vPart==4||vPart==10||vPart==11){
    float s,w; if(vPart==4){ s=vP.x; w=vP.z; } else { float k=vPart==10?-1.:1.; vec2 d=vec2(.5-vP.x,(k*.5-vP.z)*k); s=atan(d.y,d.x)*.6366; w=length(d)-.5; }
    float ch=fract((s+abs(w)*.55)*2.-uT*uSpeed); c=mix(c,vec3(1.,.44,.02),step(.68,ch)*step(abs(w),.3));
  }
  float nd=dot(n,uSun), nl=max(mix(nd,nd*.5+.5,soft),0.); float cs=uGhost>.5?1.:cloudy(vR.xz+uC.xz,uT), sh=(nl>0.?shade(vR,n):1.)*cs; vec3 li=uSunC*nl*sh+mix(uAmbG,uAmbS,n.y*.5+.5)*ao+vL;
  vec3 v=normalize(uEye-vR); float sp=pow(max(dot(n,normalize(v+uSun)),0.),40.)*.25; float rim=pow(1.-max(dot(n,v),0.),3.)*(uMat>3.5&&uMat<4.5?.34:.2); if(vPart==13||vPart==12){ float bk=pow(max(dot(-v,uSun),0.),3.)*sh; c+=c*vec3(1.1,1.05,.4)*bk*.9; sp=0.; }
  if((uMat>1.5&&uMat<3.5)||uMat>4.5) sp*=.15; vec3 col=c*li+uSunC*sp*nl*sh+uAmbS*rim*ao+c*(vG.x*1.5+vG.y); float a=vAl;
  if(vPart==19){ float fr=1.-abs(dot(n,v)); a=.05+.55*pow(fr,3.)+sp*3.; col=mix(uAmbS*1.3+.1,vec3(1.),sp*2.); }
  float far=1.-smoothstep(uFog.x,uFog.y,length(vR.xz)); o=vec4(tone(haze(col,vR,uEye)),uGhost>.5?clamp(a,0.,1.):clamp(vG.x*.55+vG.y*.5,0.,1.)*far);
}`;

const SKY_V = `${HEAD}
out vec2 vU; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); vU=p; gl_Position=vec4(p,1.,1.); }`;
const SKY_F = `${HEAD}
precision highp sampler3D;
${LIGHT}
uniform sampler3D uN; uniform vec3 uF,uR,uU,uGiant,uGC,uCloud,uRidge,uAur; uniform float uT,uNight; in vec2 vU; out vec4 o;
float h2(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
// Piled-up clouds. Round cells stacked three sizes deep give the puffs; h is how high the bank reaches here.
float puffs(vec3 p, float k){ float a=.42-texture(uN,p).g, b=.42-texture(uN,p*vec3(2.,2.1,1.)+.37).g; return a*.17+b*.075+(k>.5?(.4-texture(uN,p*vec3(5.,5.2,1.)+.71).g)*.03:0.); }
float bank(float az, float el, float s, float k){ float h=texture(uN,vec3(az*2.,.13+s*.31,.4)).r*.62+texture(uN,vec3(az*5.,.4+s*.2,.8)).r*.38; h=smoothstep(.36,.74,h); return h*(.5-s*.2)+.012-el+puffs(vec3(az*5.+s*.4+uT*.0012,el*.8,.2+s*.33),k)*(.45+h); }
float cl(vec2 q){ return texture(uN,vec3(q*.085,uT*.0016)).r*.6+texture(uN,vec3(q*.26+.3,uT*.003+.4)).r*.28+texture(uN,vec3(q*.8,.7)).b*.12; }
void main(){
  vec3 d=normalize(uF+uR*vU.x+uU*vU.y), c=sky(d); float up=smoothstep(.02,.22,d.y), mask=0.; vec2 q=d.xz/(max(d.y,.02)+.12);
  if(uNight>.02&&d.y>0.){ vec3 a=abs(d); vec2 k=a.y>a.x&&a.y>a.z?d.xz/d.y:(a.x>a.z?d.yz/d.x:d.xy/d.z);
    for(int i=0;i<2;i++){ vec2 e=k*(i==0?46.:95.), g=floor(e); float r=h2(g+float(i)*17.); vec2 f=fract(e)-.5-(vec2(h2(g+1.),h2(g+2.))-.5)*.6; float tw=.6+.4*sin(uT*2.+r*90.), st=(1.-smoothstep(0.,i==0?.11:.1,length(f)))*step(i==0?.93:.86,r)*uNight*up*tw; c+=mix(vec3(1.,.86,.7),vec3(.75,.88,1.),h2(g+5.))*st*(i==0?1.8:.8); mask+=st*.35; }
    float mw=texture(uN,vec3(d*.9+.2)).r*texture(uN,vec3(d*2.3)).a; float bd=exp(-pow(dot(d,normalize(vec3(.6,.45,-.3)))*3.2,2.)); c+=vec3(.16,.17,.3)*bd*mw*uNight*up;
    // Ribbons of light on dark nights.
    float w=texture(uN,vec3(q*.045+uT*.0012,.2)).r, rb=exp(-pow((w-.5)*15.,2.))*(.45+.8*texture(uN,vec3(q*.7,uT*.01)).b); c+=mix(uAur,uAur.gbr,smoothstep(.1,.55,d.y))*rb*uNight*smoothstep(.06,.3,d.y)*.42; }
  // The ringed giant this moon goes around.
  vec3 G=normalize(uGiant), X=normalize(cross(G,vec3(.25,1.,.1))), Y=cross(X,G); float rad=.3, gz=dot(d,G);
  if(gz>.5){ vec2 p=vec2(dot(d,X),dot(d,Y))/rad; float r=length(p); vec2 e=vec2(p.x,p.y*3.6); float er=length(e);
    vec3 ls=normalize(vec3(dot(uSun,X),dot(uSun,Y),-dot(uSun,G)*.4+.35)); float rg=(er-1.34)/.76, gaps=smoothstep(.0,.05,rg)*(1.-smoothstep(.95,1.,rg))*(.35+.65*texture(uN,vec3(rg*1.3,.2,.6)).r)*(1.-.75*(smoothstep(.52,.55,rg)-smoothstep(.6,.63,rg)));
    float m=1.-smoothstep(.985,1.,r); vec3 sp=vec3(0.);
    if(r<1.){ vec3 n=vec3(p,sqrt(1.-r*r)); float wv=texture(uN,vec3(p.x*.16+uT*.0008,p.y*.55,.3)).r, b=p.y*8.5+wv*3.2, bands=.74+.26*sin(b)+.12*sin(b*2.7+wv*5.); vec3 tint=mix(uGC,uGC*vec3(1.22,.88,.74)+.03,smoothstep(.45,.7,wv)); float spot=1.-smoothstep(.0,.17,length((p-vec2(-.35,-.28))*vec2(1.,1.9))); float lit=max(dot(n,ls),0.); sp=mix(tint*bands,uGC*vec3(1.35,.85,.7),spot*.7)*(.2+1.3*lit)*(1.-.88*uNight); sp+=uGC*pow(1.-n.z,3.)*.5*lit*(1.-uNight); float rs=length(vec2(p.x,(p.y+.16)*3.6)); sp*=1.-.4*smoothstep(1.3,1.4,rs)*(1.-smoothstep(1.9,2.1,rs))*step(p.y,.05); }
    vec3 base=c; float lm=r<1.?max(dot(vec3(p,sqrt(max(0.,1.-r*r))),ls),0.):0.; c=mix(c,sp+base*.3,mix(.16+.62*smoothstep(.0,.7,lm),.9,uNight)*m*up); if(p.y<0.||r>1.) c=mix(c,uGC*(1.3-.85*uNight)+.12,gaps*up*mix(.42,.62,uNight)); }
  float sd=dot(d,uSun), disc=smoothstep(.9985,.9992,sd)*step(-.03,uSun.y); { vec3 sx=normalize(cross(uSun,vec3(0.,1.,.02))), sy=cross(sx,uSun); float an=atan(dot(d,sy),dot(d,sx)), rr=acos(clamp(sd,-1.,1.)), ray=pow(abs(cos(an*4.+.4)),26.)*.8+pow(abs(cos(an*4.+1.2)),40.)*.45; if(sd>0.) c+=uGlow*(ray*exp(-rr*7.5)*1.5+exp(-rr*rr*160.)*2.2)*step(-.03,uSun.y); } c+=uGlow*disc*14.; mask+=disc+pow(max(sd,0.),30.)*.5*(1.-uNight);
  // High wisps, then two banks of cumulus standing on the horizon.
  if(d.y>.1){ float f=cl(q*.8+uT*.004), k=smoothstep(.56,.8,f)*smoothstep(.1,.45,d.y); c=mix(c,uCloud*1.05,k*.42); mask*=1.-k*.4; }
  if(d.y>-.02&&d.y<.75){ float az=atan(d.z,d.x)*.159155, el=asin(clamp(d.y,-1.,1.)), sa=atan(uSun.z,uSun.x)*.159155, da=sa-az; da-=floor(da+.5); vec2 to=normalize(vec2(da*6.283,max(asin(uSun.y),.1)-el)+1e-4)*.045;
    for(int i=0;i<2;i++){ float S=i==0?1.:0., D=bank(az,el,S,1.); if(D<=-.004) continue; float D2=bank(az+to.x*.159155,el+to.y,S,0.), lit=clamp(.62+(D-D2-to.y*.55)*9.,0.,1.), m=smoothstep(-.004,.006,D), core=smoothstep(.0,.14,D);
      vec3 low=mix(uCloud*uAmbS*1.15+uHor*.12,uHor,.25), hi1=uCloud*(uSunC*.36+uAmbS*.32+.04), cc=mix(low,hi1,lit*(1.-core*.22)); cc=mix(cc,uHor,(S>.5?.42:.16)+.45*(1.-smoothstep(-.01,.1,el))); cc+=uGlow*pow(max(sd,0.),10.)*(1.-core)*1.2; c=mix(c,cc,m); mask*=1.-m*.85; } }
  // Far mountain ranges, washed out by the air.
  if(d.y<.2&&d.y>-.02){ float az=atan(d.z,d.x)*.159155; for(int i=0;i<2;i++){ float o1=float(i)*.37, h=texture(uN,vec3(az*(i==0?2.:3.),.1+o1,.4)).r*.085+texture(uN,vec3(az*(i==0?9.:13.),.3+o1,.2)).r*.036+texture(uN,vec3(az*31.,.5+o1,.6)).b*.007-(i==0?.018:.046); if(i==1){ float pl=texture(uN,vec3(az*7.,.77,.15)).g, tp=texture(uN,vec3(az*3.,.21,.9)).r; h=max(h-.006,(1.-smoothstep(.3,.36,pl))*(.02+.085*tp)); } float in1=1.-smoothstep(h-.0018,h+.0018,d.y), t=clamp(d.y/max(h,.01),0.,1.); vec3 hz=sky(vec3(d.x,0.,d.z)); c=mix(c,mix(hz,mix(uRidge,hz,i==0?.52:.3),smoothstep(.0,.85,t)),in1); mask*=1.-in1; } }
  o=vec4(tone(c),clamp(mask,0.,1.));
}`;

const BEAM_V = `${HEAD}
layout(location=0) in vec2 a; uniform mat4 uVP; uniform vec3 uA,uB,uEye; uniform float uBend,uWid; out vec2 vU;
vec3 bd(vec3 p){ p.y-=uBend*dot(p.xz,p.xz); return p; }
void main(){ vec3 p; if(distance(uA,uB)<.001){ vec3 c=bd(uA), f=normalize(uEye-c), r=normalize(cross(vec3(0,1,0),f)), u=cross(f,r); p=c+(r*a.x+u*a.y)*uWid; vU=a; }
 else { vec3 q=bd(mix(uA,uB,a.y*.5+.5)), s=normalize(cross(uB-uA,uEye-q)); p=q+s*a.x*uWid; vU=vec2(a.x,3.+a.y); } gl_Position=uVP*vec4(p,1.); }`;
const BEAM_F = `${HEAD}
uniform vec4 uCol; in vec2 vU; out vec4 o; void main(){ float k; if(vU.y>1.5){ k=pow(max(0.,1.-abs(vU.x)),2.)*mix(1.,clamp((4.-vU.y)*.6,0.,1.),uCol.a); } else { k=max(0.,1.-length(vU)); k*=k; } o=vec4(uCol.rgb*k,k*.55*max(uCol.r,max(uCol.g,uCol.b))); }`;

// ---- After the scene: glow, sunbeams and grading. The scene's alpha channel says how much each pixel glows.
const FULL_V = `${HEAD}
out vec2 uv; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); uv=p*.5+.5; gl_Position=vec4(p,0.,1.); }`;
const GRAB_F = `${HEAD}
uniform sampler2D uA; uniform vec2 uPx; in vec2 uv; out vec4 o; vec4 g(vec2 k){ vec4 c=texture(uA,uv+k*uPx); return vec4(c.rgb*c.a,c.a); } void main(){ o=(g(vec2(-1,-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1,1)))*.25; }`;
const BLUR_F = `${HEAD}
uniform sampler2D uA; uniform vec2 uPx; in vec2 uv; out vec4 o; void main(){ o=texture(uA,uv)*.227; o+=(texture(uA,uv+uPx*1.385)+texture(uA,uv-uPx*1.385))*.316; o+=(texture(uA,uv+uPx*3.231)+texture(uA,uv-uPx*3.231))*.0703; }`;
const RAYS_F = `${HEAD}
uniform sampler2D uA; uniform vec2 uSunP; in vec2 uv; out vec4 o; void main(){ vec2 d=(uSunP-uv)/18.; vec3 c=vec3(0.); float w=1.; vec2 p=uv; for(int i=0;i<18;i++){ c+=texture(uA,p).rgb*w; w*=.93; p+=d; } o=vec4(c/11.,1.); }`;
const LAST_F = `${HEAD}
uniform sampler2D uA,uB1,uB2,uB3,uRy; uniform float uRays,uT,uSat; in vec2 uv; out vec4 o;
void main(){ vec3 c=texture(uA,uv).rgb, b=texture(uB1,uv).rgb*.5+texture(uB2,uv).rgb*.65+texture(uB3,uv).rgb*.8; c=1.-(1.-c)*(1.-min(b,.92)); c+=texture(uRy,uv).rgb*uRays*(1.-c*.6);
  float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,uSat); c=mix(c,c*c*(3.-2.*c),.24); vec2 k=uv-.5; c*=1.-.42*smoothstep(.3,.85,length(k*vec2(1.,.92))); c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/200.; o=vec4(c,1.); }`;

const ISZ = 12, COVER = ['tuft', 'flower', 'pebble', 'crystals'];

// 64 x 64 x 64 texels of repeating noise, made once and left in texture units 1 and 2. Cheaper and calmer than noise worked out per pixel.
function noiseTexture(gl) {
  const S = 64, d = new Uint8Array(S * S * S * 4); let a = 12345; const rnd = () => { a = (Math.imul(a, 1103515245) + 12345) >>> 0; return (a >>> 8 & 65535) / 65536; };
  const layer = per => { const g = Float32Array.from({ length: per ** 3 }, rnd), T = Array.from({ length: S }, (_, i) => { const f = i * per / S, k = f | 0, t = f - k; return [k, (k + 1) % per, t * t * (3 - 2 * t)]; });
    return (x, y, z) => { const [x0, x1, u] = T[x], [y0, y1, v] = T[y], [z0, z1, w] = T[z], h = (i, j, k) => g[i + per * (j + per * k)], l = (p, q, t) => p + (q - p) * t; return l(l(l(h(x0, y0, z0), h(x1, y0, z0), u), l(h(x0, y1, z0), h(x1, y1, z0), u), v), l(l(h(x0, y0, z1), h(x1, y0, z1), u), l(h(x0, y1, z1), h(x1, y1, z1), u), v), w); }; };
  const A = layer(4), B1 = layer(8), C = layer(16), D = layer(4), E = layer(8), F = layer(32), K = 8, pts = Float32Array.from({ length: K ** 3 * 3 }, rnd), st = v => Math.max(0, Math.min(255, ((v - .5) * 1.75 + .5) * 255));
  for (let z = 0, i = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++, i += 4) {
    let m = 9; const px = x / K, py = y / K, pz = z / K, cx = px | 0, cy = py | 0, cz = pz | 0;
    for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) for (let r = -1; r < 2; r++) { const o = (((cx + p) & 7) + 8 * (((cy + q) & 7) + 8 * ((cz + r) & 7))) * 3, e = cx + p + pts[o] - px, f = cy + q + pts[o + 1] - py, g = cz + r + pts[o + 2] - pz, t = e * e + f * f + g * g; if (t < m) m = t; }
    d[i] = st(A(x, y, z) * .5 + B1(x, y, z) * .3 + C(x, y, z) * .2); d[i + 1] = Math.min(255, Math.sqrt(m) * 255); d[i + 2] = st(F(x, y, z) * .6 + C(z, x, y) * .4); d[i + 3] = st(D(x, y, z) * .65 + E(x, y, z) * .35);
  }
  // Second texture: which way the soft noise slopes, for lighting bumps without pixel stepping.
  const s = new Uint8Array(S * S * S * 4), at = (x, y, z, c) => d[((x & 63) + S * ((y & 63) + S * (z & 63))) * 4 + c];
  for (let z = 0, i = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++, i += 4) { const g = (a, b) => Math.max(0, Math.min(255, 128 + (a - b) * 1.5)); s[i] = g(at(x + 1, y, z, 0), at(x - 1, y, z, 0)); s[i + 1] = g(at(x, y + 1, z, 0), at(x, y - 1, z, 0)); s[i + 2] = g(at(x, y, z + 1, 0), at(x, y, z - 1, 0)); s[i + 3] = 255; }
  [d, s].forEach((data, u) => { gl.activeTexture(gl.TEXTURE1 + u); gl.bindTexture(gl.TEXTURE_3D, gl.createTexture()); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, S, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, data); gl.generateMipmap(gl.TEXTURE_3D); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); });
  gl.activeTexture(gl.TEXTURE0);
}

const METAL = /^(belt|beltL|beltR|drill|smelter|assembler|crate|splitter|solar|wind|ship|flag|tool|plate|frame)$/, MAT = k => METAL.test(k) ? 1 : /^tree/.test(k) ? 2 : /^stone/.test(k) ? 5 : /^(pebble|boulder|relic)$/.test(k) ? 3 : /^(bro|sam|hopper|hand|beast|alien)/.test(k) ? 4 : 0;

export class Renderer {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL 2 is not available');
    this.canvas = canvas;
    const prog = (v, f, d = '') => {
      const p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
        const h = gl.createShader(t); gl.shaderSource(h, s.replace('#version 300 es', '#version 300 es\n' + d)); gl.compileShader(h);
        if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h));
        gl.attachShader(p, h);
      }
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a.replace('[0]', '')] = gl.getUniformLocation(p, a); }
      return { p, u };
    };
    const NOFRAG = `${HEAD}\nvoid main(){}`;
    this.pv = prog(VOX_V, VOX_F); this.pvs = prog(VOX_V, NOFRAG, '#define SHADOW');
    this.pm = prog(MOD_V, MOD_F); this.pms = prog(MOD_V, NOFRAG, '#define SHADOW');
    this.pl = prog(LIQ_V, LIQ_F); this.ps = prog(SKY_V, SKY_F); this.pb = prog(BEAM_V, BEAM_F);
    this.pg = prog(FULL_V, GRAB_F); this.pblur = prog(FULL_V, BLUR_F); this.pr = prog(FULL_V, RAYS_F); this.pz = prog(FULL_V, LAST_F); this.post = true; this.fx = null;

    const quads = 24576, ia = new Uint32Array(quads * 6);
    for (let i = 0; i < quads; i++) ia.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    this.ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ia, gl.STATIC_DRAW);
    this.chunks = Array.from({ length: NC * NC }, () => ({ vao: gl.createVertexArray(), vbo: gl.createBuffer(), lvao: gl.createVertexArray(), lvbo: gl.createBuffer(), n: 0, ln: 0 }));
    for (const c of this.chunks) {
      gl.bindVertexArray(c.vao); gl.bindBuffer(gl.ARRAY_BUFFER, c.vbo); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
      for (let i = 0; i < 6; i++) gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(0, 3, gl.SHORT, false, 24, 0); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 24, 8); gl.vertexAttribIPointer(2, 1, gl.UNSIGNED_BYTE, 24, 11);
      for (let i = 0; i < 3; i++) gl.vertexAttribPointer(3 + i, 4, gl.UNSIGNED_BYTE, true, 24, 12 + i * 4);
      gl.bindVertexArray(c.lvao); gl.bindBuffer(gl.ARRAY_BUFFER, c.lvbo); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
      gl.enableVertexAttribArray(0); gl.vertexAttribIPointer(0, 4, gl.UNSIGNED_BYTE, 4, 0);
    }
    this.models = {}; const src = buildModels(); for (const k in src) this.addModel(k, src[k]);
    // Ground cover never moves, so each chunk keeps its own instance buffers.
    for (const c of this.chunks) { c.cover = {}; for (const k of COVER) { const m = this.models[k], q = c.cover[k] = { vao: gl.createVertexArray(), ib: gl.createBuffer(), n: 0 }; gl.bindVertexArray(q.vao); this.modelAttribs(m.vb, q.ib); } }
    noiseTexture(gl); { const r = new Rig(); r.update(.01, { x: 0, y: 0, z: 0, a: 0, v: 0, ground: false, pose: 'rest', look: [1, .1, .25] }); this.bones = r.m; }
    this.qvao = gl.createVertexArray(); gl.bindVertexArray(this.qvao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.evao = gl.createVertexArray();

    this.shRes = matchMedia('(pointer:coarse)').matches ? 1536 : 2048;
    this.shTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.shTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.shRes, this.shRes);
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    this.shFb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shTex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.coverR = this.shRes < 2000 ? 42 : 50;
    this.scale = 1; this.beams = []; this.shadows = true;
  }

  addModel(k, data) {
    const gl = this.gl, m = this.models[k] = { n: data.length / 11, vao: gl.createVertexArray(), vb: gl.createBuffer(), ib: gl.createBuffer(), mat: MAT(k), bones: null, data: new Float32Array(64 * ISZ), c: 0, g: new Float32Array(16 * ISZ), gc: 0 };
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.bindVertexArray(m.vao); this.modelAttribs(m.vb, m.ib);
  }
  modelAttribs(vb, ib) {
    const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 2, 36]].forEach(([l, s, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, 44, o); });
    gl.bindBuffer(gl.ARRAY_BUFFER, ib); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(4 + i); gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, ISZ * 4, i * 16); gl.vertexAttribDivisor(4 + i, 1); }
  }

  setWorld(w) {
    for (const k in this.models) if (/^(tree|stone)/.test(k)) { const m = this.models[k], gl = this.gl; gl.deleteBuffer(m.vb); gl.deleteBuffer(m.ib); gl.deleteVertexArray(m.vao); delete this.models[k]; }
    const plants = buildPlants(w.pal, w.n % 3); for (const k in plants) this.addModel(k, plants[k]);
    this.w = w; const p = w.pal, L = rgb;
    this.P = { zen: L(p.zen), hor: L(p.hor), giant: L(p.giant), liq: L(p.liq), rock: L(p.rock), cap: L(p.cap), cloud: L(p.cloud) };
    const pal = [[0, 0, 0], L(p.top), L(p.soil), L(p.rock), L(p.deep), L('#a9cdf0'), L('#ff8330'), L('#b26bff'), L('#77737c'), [0, 0, 0], L(p.stalk), L(p.cap), L('#f1efe8'), L('#ffe2a8'), L('#2a2830'), L(p.sand), L('#d9d2c6'), L('#6a6390'), L(p.bloom)];
    this.pal = new Float32Array(pal.flat());
  }
  remesh(limit = 99) {
    const gl = this.gl;
    for (const i of this.w.dirty) {
      if (limit-- <= 0) break;
      this.w.dirty.delete(i);
      const m = meshChunk(this.w, i & 7, i >> 3, this.pal), c = this.chunks[i];
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, c.vbo); gl.bufferData(gl.ARRAY_BUFFER, m.solid, gl.DYNAMIC_DRAW); c.n = m.quads;
      gl.bindBuffer(gl.ARRAY_BUFFER, c.lvbo); gl.bufferData(gl.ARRAY_BUFFER, m.liquid, gl.DYNAMIC_DRAW); c.ln = m.liquads;
      for (const k of COVER) { const q = c.cover[k]; q.n = m.cover[k].length / ISZ; gl.bindBuffer(gl.ARRAY_BUFFER, q.ib); gl.bufferData(gl.ARRAY_BUFFER, m.cover[k], gl.DYNAMIC_DRAW); }
    }
  }

  // Queue a model. rot in radians; ghost instances are drawn see-through at the end.
  put(k, x, y, z, rot = 0, state = 0, scale = 1, em = 0, ramp = 0, r = 1, g = 1, b = 1, a = 1, ghost = false) {
    const m = this.models[k]; let d = ghost ? m.g : m.data, c = ghost ? m.gc : m.c;
    if ((c + 1) * ISZ > d.length) { const t = new Float32Array(d.length * 2); t.set(d); d = t; ghost ? m.g = d : m.data = d; }
    const o = c * ISZ; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = rot; d[o + 4] = state; d[o + 5] = scale; d[o + 6] = em; d[o + 7] = ramp; d[o + 8] = r; d[o + 9] = g; d[o + 10] = b; d[o + 11] = a;
    ghost ? m.gc++ : m.c++;
  }
  beam(a, b, wid, col, fade = 0) { this.beams.push([a, b, wid, col, fade]); }

  resize() {
    const c = this.canvas, d = Math.min(devicePixelRatio || 1, 2) * this.scale, w = Math.max(2, Math.round(c.clientWidth * d)), h = Math.max(2, Math.round(c.clientHeight * d));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  }

  // Buffers for the post stage, rebuilt whenever the canvas changes size.
  targets() {
    const gl = this.gl, w = this.canvas.width, h = this.canvas.height, f = this.fx; if (f && f.w === w && f.h === h) return f;
    if (f) { f.rb.forEach(r => gl.deleteRenderbuffer(r)); f.tex.forEach(t => gl.deleteTexture(t)); f.fbs.forEach(b => gl.deleteFramebuffer(b)); }
    const n = this.fx = { w, h, rb: [], tex: [], fbs: [] }, sm = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    const fb = () => { const b = gl.createFramebuffer(); n.fbs.push(b); gl.bindFramebuffer(gl.FRAMEBUFFER, b); return b; }, rb = (fmt, at) => { const r = gl.createRenderbuffer(); n.rb.push(r); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, sm, fmt, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); };
    const pic = d => { const t = gl.createTexture(), a = Math.max(1, Math.ceil(w / d)), b = Math.max(1, Math.ceil(h / d)); n.tex.push(t); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, a, b); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); const q = fb(); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, fb: q, w: a, h: b }; };
    n.ms = fb(); rb(gl.RGBA8, gl.COLOR_ATTACHMENT0); rb(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT);
    n.src = pic(1); n.lv = [4, 8, 16].map(d => [pic(d), pic(d)]); n.rays = pic(4); gl.activeTexture(gl.TEXTURE0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return n;
  }
  finish(s, VP) {
    const gl = this.gl, f = this.fx; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, f.src.fb); gl.blitFramebuffer(0, 0, f.w, f.h, 0, 0, f.w, f.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.depthMask(false); gl.bindVertexArray(this.evao);
    const pass = (P, to, tex, px, more) => { gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fb : null); gl.viewport(0, 0, to ? to.w : f.w, to ? to.h : f.h); gl.useProgram(P.p); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tex.t); gl.uniform1i(P.u.uA, 3); if (px) gl.uniform2f(P.u.uPx, px[0], px[1]); more?.(P.u); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    f.lv.forEach(([a, b], i) => { const from = i ? f.lv[i - 1][0] : f.src; pass(i ? this.pblur : this.pg, a, from, [1 / from.w, i ? 0 : 1 / from.h]); pass(this.pblur, b, a, [1 / a.w, 0]); pass(this.pblur, a, b, [0, 1 / a.h]); });
    // Beams only when the sun is in or near the picture.
    const l = s.light, z = dot(l, s.f), t = Math.tan(s.fov / 2), R = norm(cross(s.f, s.u)), U = cross(R, s.f), sx = dot(l, R) / (z * t * f.w / f.h) * .5 + .5, sy = dot(l, U) / (z * t) * .5 + .5, k = z > .1 ? Math.max(0, 1 - Math.max(Math.abs(sx - .5), Math.abs(sy - .5)) / 1.1) * (1 - s.night) : 0;
    if (k > 0) pass(this.pr, f.rays, f.lv[0][0], null, u => gl.uniform2f(u.uSunP, sx, sy));
    pass(this.pz, null, f.src, null, u => { [f.lv[0][0], f.lv[1][0], f.lv[2][0], f.rays].forEach((q, i) => { gl.activeTexture(gl.TEXTURE4 + i); gl.bindTexture(gl.TEXTURE_2D, q.t); }); gl.uniform1i(u.uB1, 4); gl.uniform1i(u.uB2, 5); gl.uniform1i(u.uB3, 6); gl.uniform1i(u.uRy, 7); gl.uniform1f(u.uRays, k * 1.1); gl.uniform1f(u.uSat, s.sat ?? 1.14); });
    gl.activeTexture(gl.TEXTURE0); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.depthMask(true);
  }

  lightUniforms(u, s) {
    const gl = this.gl;
    gl.uniform3fv(u.uSun, s.light); gl.uniform3fv(u.uSunC, s.sunC); gl.uniform3fv(u.uAmbS, s.ambS); gl.uniform3fv(u.uAmbG, s.ambG);
    gl.uniform3fv(u.uHor, s.hor); gl.uniform3fv(u.uZen, s.zen); gl.uniform3fv(u.uGlow, s.glow); gl.uniform2fv(u.uFog, s.fog);
    gl.uniformMatrix4fv(u.uSM, false, this.SM); gl.uniform1i(u.uSh, 0); gl.uniform1f(u.uShOn, this.shadows && s.shOn ? 1 : 0);
    if (u.uPL) { gl.uniform1i(u.uNPL, s.nPL); gl.uniform4fv(u.uPL, s.PL); gl.uniform3fv(u.uPLC, s.PLC); }
  }

  drawModels(P, ghost) {
    const gl = this.gl; let last = null;
    for (const k in this.models) {
      const m = this.models[k], c = ghost ? m.gc : m.c; if (!c) continue;
      const b = m.bones || this.bones; if (b !== last) { gl.uniformMatrix4fv(P.u.uB, false, b); last = b; } if (P.u.uMat) gl.uniform1f(P.u.uMat, m.mat);
      gl.bindVertexArray(m.vao);
      if (!m.up || ghost) { gl.bindBuffer(gl.ARRAY_BUFFER, m.ib); gl.bufferData(gl.ARRAY_BUFFER, (ghost ? m.g : m.data).subarray(0, c * ISZ), gl.DYNAMIC_DRAW); m.up = !ghost; }
      gl.drawArraysInstanced(gl.TRIANGLES, 0, m.n, c);
    }
  }

  // s: see main.js frameState()
  draw(s) {
    const gl = this.gl, w = this.w; this.resize();
    const V = view(s.eye, s.f, s.u), asp = this.canvas.width / this.canvas.height;
    const VP = mul(persp(s.fov, asp, .06, 260), V);
    const off = (cx, cz) => [delta(cx * CH + 8 - s.C[0]) - 8, -s.C[1], delta(cz * CH + 8 - s.C[2]) - 8];
    // Sun camera, snapped to whole shadow texels so edges do not crawl as you walk.
    const ext = s.shExt, l = s.light, r = norm(cross([0, 1, .01], l)), u = cross(l, r), tx = 2 * ext / this.shRes;
    const mid = [0, s.shY - s.C[1], 0], dz = 70;
    const snap = v => { const a = dot(s.C, v); return Math.round((a + dot(mid, v)) / tx) * tx - a; };
    this.SM = new Float32Array([r[0] / ext, u[0] / ext, -l[0] / dz, 0, r[1] / ext, u[1] / ext, -l[1] / dz, 0, r[2] / ext, u[2] / ext, -l[2] / dz, 0, -snap(r) / ext, -snap(u) / ext, dot(mid, l) / dz, 1]);
    for (const k in this.models) this.models[k].up = false;
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.depthMask(true);

    if (this.shadows && s.shOn) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFb); gl.viewport(0, 0, this.shRes, this.shRes); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 3);
      gl.useProgram(this.pvs.p); gl.uniformMatrix4fv(this.pvs.u.uSM, false, this.SM);
      for (let i = 0; i < 64; i++) { const c = this.chunks[i], o = off(i & 7, i >> 3); if (!c.n || Math.hypot(o[0] + 8, o[2] + 8) > ext * 1.45 + 12) continue; gl.uniform3fv(this.pvs.u.uOff, o); gl.bindVertexArray(c.vao); gl.drawElements(gl.TRIANGLES, c.n * 6, gl.UNSIGNED_INT, 0); }
      const q = this.pms.u; gl.useProgram(this.pms.p); gl.uniformMatrix4fv(q.uSM, false, this.SM); gl.uniform3fv(q.uC, s.C); gl.uniform1f(q.uT, s.t); gl.uniform1f(q.uWrap, W); gl.uniform1f(q.uNight, s.night); gl.uniform1f(q.uCut, s.cut || 0);
      this.drawModels(this.pms); gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    if (this.post) { const f = this.targets(); gl.bindFramebuffer(gl.FRAMEBUFFER, f.ms); }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.shTex);

    { const { p, u } = this.pv; gl.useProgram(p); this.lightUniforms(u, s);
      gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform1f(u.uBend, s.bend); gl.uniform3fv(u.uPal, this.pal); gl.uniform3fv(u.uEye, s.eye); gl.uniform1f(u.uT, s.t); gl.uniform1f(u.uGrid, s.grid); gl.uniform1f(u.uNight, s.night); gl.uniform4fv(u.uScan, s.scan); gl.uniform4fv(u.uSel, s.sel || [0, 0, 0, 0]); gl.uniform1i(u.uN, 1); gl.uniform1i(u.uG, 2); gl.uniform1f(u.uShade, s.shade);
      this.vis = [];
      for (let i = 0; i < 64; i++) {
        const c = this.chunks[i], o = off(i & 7, i >> 3), cx = o[0] + 8 - s.eye[0], cz = o[2] + 8 - s.eye[2], fl = Math.hypot(s.f[0], s.f[2]);
        if (Math.hypot(o[0] + 8, o[2] + 8) > s.fog[1] + 12) continue;
        if (fl > .75 && (cx * s.f[0] + cz * s.f[2]) / fl < -13) continue;
        this.vis.push([c, o, i]); if (!c.n) continue;
        gl.uniform3fv(u.uOff, o); gl.uniform3f(u.uW, (i & 7) * CH, 0, (i >> 3) * CH); gl.bindVertexArray(c.vao); gl.drawElements(gl.TRIANGLES, c.n * 6, gl.UNSIGNED_INT, 0);
      } }
    { const { p, u } = this.pm; gl.useProgram(p); this.lightUniforms(u, s);
      gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform1f(u.uBend, s.bend); gl.uniform3fv(u.uC, s.C); gl.uniform3fv(u.uEye, s.eye); gl.uniform1f(u.uT, s.t); gl.uniform1f(u.uSpeed, s.beltV); gl.uniform1f(u.uWrap, W);
      gl.uniform1f(u.uNight, s.night); gl.uniform1f(u.uCut, s.cut || 0); gl.uniform1f(u.uGhost, 0); gl.uniform1i(u.uN, 1); gl.uniform1i(u.uG, 2); gl.uniform1f(u.uShade, s.shade);
      this.drawModels(this.pm);
      gl.disable(gl.CULL_FACE); for (const [c, o] of this.vis) { if (Math.hypot(o[0] + 8, o[2] + 8) > this.coverR) continue; for (const k of COVER) { const q = c.cover[k]; if (q.n) { gl.uniform1f(this.pm.u.uMat, this.models[k].mat); gl.bindVertexArray(q.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, this.models[k].n, q.n); } } } gl.enable(gl.CULL_FACE); }
    // Sky fills whatever is still empty.
    { const { p, u } = this.ps; gl.useProgram(p); this.lightUniforms(u, s); gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
      const t = Math.tan(s.fov / 2), R = cross(s.f, s.u); gl.uniform3fv(u.uF, s.f); gl.uniform3fv(u.uR, R.map(v => v * t * asp)); gl.uniform3fv(u.uU, cross(R, s.f).map(v => v * t));
      gl.uniform3fv(u.uGiant, s.giant); gl.uniform3fv(u.uGC, s.giantC); gl.uniform3fv(u.uCloud, s.cloud); gl.uniform1f(u.uT, s.t); gl.uniform1f(u.uNight, s.night); gl.uniform1i(u.uN, 1); gl.uniform3fv(u.uRidge, s.ridge); gl.uniform3fv(u.uAur, s.aur);
      gl.bindVertexArray(this.evao); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LESS); }
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    { const { p, u } = this.pl; gl.useProgram(p); this.lightUniforms(u, s); gl.disable(gl.CULL_FACE);
      gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform1f(u.uBend, s.bend); gl.uniform1i(u.uN, 1); gl.uniform3fv(u.uCol, this.P.liq); gl.uniform3fv(u.uEye, s.eye); gl.uniform1f(u.uT, s.t);
      for (const [c, o, i] of this.vis) if (c.ln) { gl.uniform3fv(u.uOff, o); gl.uniform3f(u.uW, (i & 7) * CH, 0, (i >> 3) * CH); gl.bindVertexArray(c.lvao); gl.drawElements(gl.TRIANGLES, c.ln * 6, gl.UNSIGNED_INT, 0); } }
    gl.useProgram(this.pm.p); gl.enable(gl.CULL_FACE); gl.uniform1f(this.pm.u.uGhost, 1); this.drawModels(this.pm, true); gl.uniform1f(this.pm.u.uGhost, 0); gl.disable(gl.CULL_FACE);
    { const { p, u } = this.pb; gl.useProgram(p); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(this.qvao); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform1f(u.uBend, s.bend); gl.uniform3fv(u.uEye, s.eye);
      for (const [a, b, wd, col, fade] of this.beams) { gl.uniform3fv(u.uA, a); gl.uniform3fv(u.uB, b); gl.uniform1f(u.uWid, wd); gl.uniform4f(u.uCol, col[0], col[1], col[2], fade); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } }
    gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.CULL_FACE);
    if (s.tool) this.drawTool(s, asp);
    if (this.post) this.finish(s, VP);
    this.beams.length = 0; for (const k in this.models) { this.models[k].c = 0; this.models[k].gc = 0; }
  }

  // The hand tool is drawn last, in camera space, over a cleared depth buffer.
  drawTool(s, asp) {
    const gl = this.gl, { p, u } = this.pm; gl.clear(gl.DEPTH_BUFFER_BIT);
    const R = cross(s.f, s.u), U = cross(R, s.f), l = s.light, t = s.tool;
    gl.useProgram(p); this.lightUniforms(u, { ...s, light: [dot(l, R), dot(l, U), -dot(l, s.f)], shOn: false, nPL: 0, fog: [900, 999] });
    gl.uniformMatrix4fv(u.uVP, false, persp(.95, asp, .02, 10)); gl.uniform1f(u.uBend, 0); gl.uniform3f(u.uC, 0, 0, 0); gl.uniform3f(u.uEye, 0, 0, 0); gl.uniform1f(u.uWrap, 0); gl.uniform1f(u.uShade, 0); gl.uniform1f(u.uGhost, 0);
    for (const k in this.models) this.models[k].c = 0;
    const x = Math.min(.74, .4 * asp), y0 = -.56, z0 = -1.42;
    this.put('tool', x + t.x, y0 + t.y, z0 + t.z, -Math.PI / 2 - .14, t.on); this.put('hand', x + t.x, y0 + t.y, z0 + t.z, -Math.PI / 2 - .14, 0);
    for (const k of ['tool', 'hand']) this.models[k].up = false; this.drawModels(this.pm);
  }

  // Small pictures of every buildable thing and item, rendered from the real models.
  icons(list) {
    const c = this.canvas, gl = this.gl, S = 176, out = {}, ow = c.width, oh = c.height; c.width = c.height = S;
    const s = { t: .3, bend: 0, C: [0, 0, 0], light: norm([.5, .9, .75]), sunC: [2.1, 2, 1.85], ambS: [.75, .78, .85], ambG: [.4, .38, .42], hor: [0, 0, 0], zen: [0, 0, 0], glow: [0, 0, 0], fog: [900, 999], shOn: false, nPL: 0, PL: new Float32Array(32), PLC: new Float32Array(24) };
    this.SM = new Float32Array(16); gl.disable(gl.BLEND);
    for (const { key, model, h = 1, tint = [1, 1, 1], zoom = 1, face } of list) {
      const d = 3.4 * zoom, eye = face ? [d * .95, h / 2 + d * .08, d * .3] : [d * .62, h / 2 + d * .55, d * .62], f = norm([-eye[0], h / 2 - eye[1], -eye[2]]);
      const VP = mul(persp(.42, 1, .05, 60), view(eye, f, [0, 1, 0])), shot = [];
      for (const bg of [0, 1]) {
        gl.viewport(0, 0, S, S); gl.clearColor(bg, bg, bg, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
        const { p, u } = this.pm; gl.useProgram(p); this.lightUniforms(u, s); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform1f(u.uBend, 0); gl.uniform3f(u.uC, 0, 0, 0); gl.uniform3fv(u.uEye, eye); gl.uniform1f(u.uT, .3); gl.uniform1f(u.uWrap, 0); gl.uniform1f(u.uCut, 0); gl.uniform1f(u.uNight, 0); gl.uniform1f(u.uGhost, 0); gl.uniform1i(u.uN, 1); gl.uniform1i(u.uG, 2); gl.uniform1f(u.uShade, 0);
        for (const k in this.models) { this.models[k].c = 0; this.models[k].up = false; }
        this.put(model, 0, 0, 0, 0, 1, 1, 0, 0, ...tint); if (model === 'bro') this.put('broSmile', 0, 0, 0); this.drawModels(this.pm);
        const px = new Uint8Array(S * S * 4); gl.readPixels(0, 0, S, S, gl.RGBA, gl.UNSIGNED_BYTE, px); shot.push(px);
      }
      // Alpha comes from comparing the black and white backgrounds.
      const k = document.createElement('canvas'); k.width = k.height = S; const x = k.getContext('2d'), im = x.createImageData(S, S);
      for (let y = 0; y < S; y++) for (let q = 0; q < S; q++) {
        const a = ((S - 1 - y) * S + q) * 4, b = (y * S + q) * 4, al = 255 - (shot[1][a] - shot[0][a]);
        for (let i = 0; i < 3; i++) im.data[b + i] = al ? Math.min(255, shot[0][a + i] * 255 / al) : 0; im.data[b + 3] = al;
      }
      x.putImageData(im, 0, 0); out[key] = k.toDataURL();
    }
    for (const k in this.models) this.models[k].c = 0;
    gl.clearColor(0, 0, 0, 1); c.width = ow; c.height = oh; return out;
  }
}

// ---- Small vector helpers ------------------------------------------------------------------
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export function persp(fov, asp, n, f) { const k = 1 / Math.tan(fov / 2); return new Float32Array([k / asp, 0, 0, 0, 0, k, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); }
export function view(e, f, up) {
  const r = norm(cross(f, up)), u = cross(r, f);
  return new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, e), -dot(u, e), dot(f, e), 1]);
}
export function mul(a, b) { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; }
