import * as THREE from 'three';
import { R, H0 } from './layout.js';
export const VOL = { min: [-80, -1.5, -80], cell: 1.7, n: [712, 30, 92] };
const V2 = () => new THREE.Vector4();
export const U = {
  uTime: { value: 0 }, uVolA: { value: null }, uVolB: { value: null }, uAlb: { value: null }, uNrm: { value: null }, uNoise: { value: null },
  uMoonDir: { value: new THREE.Vector3() }, uMoonCol: { value: new THREE.Vector3(.150, .215, .365) }, uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() },
  uRefl: { value: 0 }, uFwP: { value: [V2(), V2(), V2(), V2()] }, uFwC: { value: [V2(), V2(), V2(), V2()] }, uRes: { value: new THREE.Vector2(1080, 1920) }, uVolGain: { value: 1 },
};
export const COMMON = `
precision highp float; precision highp sampler3D; precision highp sampler2DArray;
uniform float uTime,uRefl,uVolGain; uniform sampler3D uVolA,uVolB; uniform sampler2D uShadow,uNoise; uniform mat4 uShadowM; uniform vec3 uMoonDir,uMoonCol; uniform vec4 uFwP[4],uFwC[4]; uniform vec2 uRes;
const float CR=${R.toFixed(1)}, CH=${H0.toFixed(8)};
vec3 curveCoord(vec3 p){ float r=length(p.xz); return vec3((atan(-p.z,-p.x)-CH)*CR,p.y,CR-r); }
vec3 volUV(vec3 c){ return (c-vec3(${VOL.min.map(v => v.toFixed(1)).join(',')}))/(vec3(${VOL.n.map(v => v.toFixed(1)).join(',')})*${VOL.cell.toFixed(2)}); }
vec3 sq(vec3 c){ return c*c*(.7+.3*c); }
vec3 skyCol(vec3 d){ float h=max(d.y,0.); vec3 c=mix(vec3(.0115,.021,.050),vec3(.0022,.0052,.0165),pow(h,.42)); float m=max(dot(d,uMoonDir),0.); c+=vec3(.05,.065,.10)*pow(m,6.)*.16+vec3(.20,.22,.25)*pow(m,60.)*.05; return c; }
vec3 cityGlow(vec3 d,vec3 camP){ float ww=dot(normalize(d.xz),normalize(camP.xz)); return vec3(.105,.042,.0135)*exp(-max(d.y,0.)*6.5)*smoothstep(-.35,.8,ww)*(1.-smoothstep(25.,120.,camP.y)*.72); }
vec3 fogApply(vec3 col,vec3 P,vec3 camP){ vec3 d=P-camP; float L=length(d); d/=L; vec3 c=curveCoord(camP+d*min(L,260.)*.75);
  float dens=.00115*(.55+.75*exp(-max(P.y,0.)*.03)); float f=1.-exp(-pow(L*dens,1.25)); float warm=exp(-abs(c.z+14.)/75.)*exp(-max(c.y,0.)/42.)*smoothstep(-90.,20.,c.x)*smoothstep(1120.,1000.,c.x)*smoothstep(1300.,500.,L);
  vec3 fd=normalize(vec3(d.x,max(d.y,.004),d.z)); f=max(f,smoothstep(700.,1700.,L)); return mix(col,skyCol(fd)+cityGlow(fd,camP)*smoothstep(150.,900.,L)+vec3(.115,.046,.013)*warm,f); }
`;
export const LIGHT = `
float shadowAt(vec3 P,vec3 N){ vec4 q=uShadowM*vec4(P+N*.10,1.); vec3 s=q.xyz*.5+.5; if(any(lessThan(s,vec3(0.)))||any(greaterThan(s,vec3(1.)))) return 1.; float r=0.; vec2 e=1.4/vec2(textureSize(uShadow,0)); float a=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)*6.283; vec2 k=vec2(cos(a),sin(a));
  r+=step(s.z-.0006,texture(uShadow,s.xy+k*e).r); r+=step(s.z-.0006,texture(uShadow,s.xy-k*e).r); r+=step(s.z-.0006,texture(uShadow,s.xy+vec2(-k.y,k.x)*e*1.6).r); r+=step(s.z-.0006,texture(uShadow,s.xy-vec2(-k.y,k.x)*e*1.6).r); return r*.25; }
float ggx(vec3 N,vec3 V,vec3 L,float a){ vec3 H=normalize(V+L); float nh=max(dot(N,H),0.),nl=max(dot(N,L),0.),nv=max(dot(N,V),.05); float a2=a*a,d=nh*nh*(a2-1.)+1.; float D=a2/(3.1416*d*d); float k=a*.5; float G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.); return D*G*nl; }
// Full light rig: moon + shadow, baked lamp field (diffuse + directional spec), sky, firework light
vec3 lightSurface(vec3 P,vec3 N,vec3 V,vec3 alb,float rough,float metal,float ao,float self){
  vec3 c=curveCoord(P); vec3 uv=volUV(c+vec3(0.)); vec3 lamp=vec3(0.),ld=vec3(0.,.4,.3); 
  if(all(greaterThan(uv,vec3(0.)))&&all(lessThan(uv,vec3(1.)))){ vec3 q=uv+ (vec3(dot(N,vec3(sin(CH+c.x/CR),0.,-cos(CH+c.x/CR))),N.y,dot(N,vec3(cos(CH+c.x/CR),0.,sin(CH+c.x/CR))))*1.0)/(vec3(${VOL.n.map(v => v.toFixed(1)).join(',')})*${VOL.cell.toFixed(2)}); lamp=texture(uVolA,q).rgb; ld=texture(uVolB,q).xyz; }
  float fl=.94+.10*(texture(uNoise,vec2(c.x*.013+uTime*.21,c.y*.02+uTime*.13)).r-.5)*2.; lamp*=fl*uVolGain;
  lamp+=self*vec3(1.,.55,.2)*.30;
  float dl=length(ld); vec3 l=ld/max(dl,1e-3); float hh=CH+c.x/CR; vec3 Lw=l.x*vec3(sin(hh),0.,-cos(hh))+vec3(0.,l.y,0.)+l.z*vec3(cos(hh),0.,sin(hh));
  float nl=dot(N,Lw); vec3 F0=mix(vec3(.04),alb,metal); vec3 dif=alb*(1.-metal); vec3 o=vec3(0.);
  o+=dif*lamp*(max(nl*.75+.25,0.)*dl*1.25+(1.-dl)*.55+.10)*ao;
  float a=max(rough*rough,.03); float nv=max(dot(N,V),0.); vec3 F=F0+(max(vec3(1.-rough),F0)-F0)*pow(1.-nv,5.);
  o+=F*lamp*ggx(N,V,Lw,max(a,.12))*dl*1.6;
  if(rough<.55||metal>.5){ vec3 Rr=reflect(-V,N); vec3 rc=curveCoord(P+Rr*4.5); vec3 ru=volUV(rc); vec3 e=skyCol(Rr)*(Rr.y>0.?1.:.35); if(all(greaterThan(ru,vec3(0.)))&&all(lessThan(ru,vec3(1.)))) e+=texture(uVolA,ru).rgb*uVolGain*.42*(.6+.8*texture(uNoise,Rr.xy*1.7+Rr.z).g); o+=F*e*ao*(1.-rough*.6)*(metal>.5?1.6:1.); }
  float ml=max(dot(N,uMoonDir),0.); if(ml>0.){ float s=uRefl>.5?1.:shadowAt(P,N); o+=(dif*ml+F*min(ggx(N,V,uMoonDir,max(a,.1)),4.)*.9)*uMoonCol*s; }
  o+=dif*mix(vec3(.007,.007,.010),vec3(.015,.023,.046),N.y*.5+.5)*ao;
  for(int i=0;i<4;i++){ if(uFwC[i].w<=0.) continue; vec3 d=uFwP[i].xyz-P; float q=dot(d,d); o+=dif*uFwC[i].rgb*uFwC[i].w*(max(dot(N,d)/sqrt(q),0.)*.8+.2)/(q+900.); }
  return o; }
`;
