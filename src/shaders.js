export const windowVert = /* glsl */`
attribute vec4 aB;   // x, z, 樓寬, 日序
attribute vec4 aW;   // 窗序, 分鐘, 光, 類型
attribute float aHit;
uniform float uDay, uMirror, uTime, uWater, uFloor, uBase, uFilter;
varying vec2 vUv; varying vec4 vW; varying float vHit, vDist, vNew;
void main(){
  float f=floor(aW.x/12.), r=aW.x-f*12., s=floor(r/3.+.001), c=r-s*3.;
  float g=clamp((uDay-aB.w)/5.,0.,1.); g=1.-pow(1.-g,3.);
  vNew=1.-clamp((uDay-aB.w)/9.,0.,1.);
  float cell=aB.z/3.;
  // 命中的窗在遠處放大，整座城看得到
  float big=uFilter>1.5&&aHit>.5?max(1.,distance(cameraPosition,vec3(aB.x,0.,aB.y))*.03):1.;
  vec3 p=vec3((c-1.)*cell+position.x*cell*.64*big, uBase+(f+.5)*uFloor+position.y*uFloor*.6*big, aB.z*.5+.006*big);
  float a=s*1.5707963; float ca=cos(a), sa=sin(a);
  p=vec3(p.x*ca+p.z*sa, p.y*g, -p.x*sa+p.z*ca);
  if(g<=0.) p*=0.;
  p.x+=aB.x; p.z+=aB.y;
  if(uMirror>.5){ p.y=2.*uWater-p.y; p.x+=sin(p.y*5.+uTime*1.3+p.z)*.05*(1.+(uWater-p.y)*.25); }
  vec4 mv=viewMatrix*vec4(p,1.); vDist=-mv.z;
  vUv=uv; vW=aW; vHit=aHit; gl_Position=projectionMatrix*mv;
}`;
export const windowFrag = /* glsl */`
uniform vec3 uCol[16]; uniform vec3 uFog, uGlass;
uniform float uClock, uNight, uAll, uFilter, uPerson, uFogN, uFogF; uniform float uMirror;
varying vec2 vUv; varying vec4 vW; varying float vHit, vDist, vNew;
void main(){
  vec3 c=uCol[int(vW.z+.5)];
  float d=mod(uClock-vW.y+1440.,1440.);
  float lit=d<55.?1.:exp(-(d-55.)/85.);
  lit=mix(max(lit,.07),.85,uAll);
  lit=max(lit,vNew*1.2);
  float flash=(1.-uAll)*step(abs(vW.w-1.),.1)*exp(-d/2.5);
  if(uFilter>.5){
    float on=uFilter<1.5?step(abs(vW.z-uPerson),.1):vHit;
    lit=mix(.015,1.15,on); flash=0.;
  }
  vec3 night=mix(uGlass,c*1.95,lit)+flash*vec3(2.6);
  vec3 day=mix(uGlass,c*.92,clamp(lit*1.1+.12,0.,1.))+flash*.8;
  vec3 col=mix(day,night,uNight);
  if(uMirror>.5) col*=.75;
  col=mix(col,uFog,smoothstep(uFogN,uFogF,vDist)*.9);
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export const skyVert = `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
export const skyFrag = /* glsl */`
uniform vec3 uTop,uHor,uSun,uGlow; uniform float uNight; varying vec3 vP;
float h(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
void main(){
  vec3 d=normalize(vP); float y=max(d.y,0.);
  vec3 c=mix(uHor,uTop,pow(max(y,1e-4),.48));
  float s=max(dot(d,uSun),0.);
  c+=uGlow*(pow(s,6.)*.35+pow(s,90.)*.5);
  vec3 g=floor(d*150.); float st=step(.9985,h(g))*(1.-smoothstep(0.,.45,length(fract(d*150.)-.5)));
  c+=st*uNight*smoothstep(.08,.4,d.y)*.9;
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export const waterVert = `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
export const waterFrag = /* glsl */`
uniform vec3 uDeep,uHor; uniform float uTime; varying vec3 vW;
void main(){
  vec3 v=cameraPosition-vW; float dist=length(v); v/=dist;
  float fr=pow(clamp(1.-v.y,0.,1.),2.5);
  float r=sin(vW.x*2.1+uTime*.7+sin(vW.z*1.3+uTime*.4)*1.4)*sin(vW.z*3.3-uTime*.9+vW.x*.5);
  vec3 c=mix(uDeep,uHor,clamp(fr*.75+r*.035*(1.-smoothstep(15.,90.,dist)),0.,1.));
  float far=smoothstep(60.,170.,dist);
  c=mix(c,uHor,far);
  gl_FragColor=vec4(c,mix(mix(.9,.5,fr),1.,far));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
