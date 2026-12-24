uniform sampler2D uDisplacement;
const float wavePeriod=32.;
float eyeShelter(float r){
  return uCalmRadius>.1?1.-smoothstep(.18,1.08,r/uCalmRadius):0.;
}
vec2 heading(){
  return uTier<1.5?vec2(-.389418,.921061):uTier<2.5?vec2(.564642,.825336):vec2(-.49688,.86782);
}
vec2 forebeam(){return uTier<1.5?vec2(1.85,.76):uTier<2.5?vec2(1.46,.441):vec2(3.53,1.16);}
vec2 aboard(vec2 p){
  vec2 a=heading();
  return vec2(dot(p,vec2(a.y,-a.x)),dot(p,a));
}
vec2 oceanSpace(vec2 p){
  vec2 a=heading();
  return p.x*vec2(a.y,-a.x)+p.y*a;
}
float keelLength(vec2 q){
  vec2 fb=forebeam();
  return length(q/vec2(fb.y,fb.x));
}
float scaleSwell(vec2 p){
  // The keel is supported by the low-frequency swell while
  // progressively shorter gravity waves ride on its shoulders.
  float r=length(p);
  float lee=uTier>3.5?1.-.88*eyeShelter(r):.37+.63*smoothstep(.65,2.45,keelLength(aboard(p)));
  if(uTier<1.5)lee*=.19+.81*smoothstep(2.9,4.4,r);
  return (.45+uGale*.87)*lee;
}
float crossSea(vec2 point,float t){
  // Compact crest groups carry distinct cross-sea and following trains.
  float p=dot(point,vec2(-.41,.91))*.397-t*1.23;
  float q=dot(point,vec2(.5,.866))*.564-t*1.47+1.39;
  float r=dot(point,vec2(-.85,.526))*.761-t*1.70+.76;
  float s=dot(point,vec2(-.16,.987))*.312-t*1.09+2.5;
  float sea=.33*(sin(p)-.18*cos(2.*p))+.173*sin(q)+.112*sin(r)+.27*sin(s);
  float R=length(point);
  float envelope=smoothstep(3.5,14.,R)*(1.-.93*eyeShelter(R));
  return envelope*sea*(.41+1.15*uGale)*1.08;
}
float largeHeight(vec2 p){
  return waveHeight(p)+crossSea(p,uTime);
}
float wakeHeight(vec2 p){
  if(uTier<1.5||uTier>3.5)return 0.;
  vec2 q=aboard(p),dim=forebeam();
  vec2 f=q.yx/dim;
  float behind=.97-f.x;
  float face=abs(f.y)-.82-.65*behind+.68*exp(-behind*behind*3.);
  float bowPressure=exp(-square((abs(f.y)-.43)*2.03)-square((behind-.13)*6.));
  float shoulder=exp(-square((abs(f.y)-.86)*3.2)-square((behind-.63)*2.8));
  return (.12*bowPressure+.071*shoulder)*(.31+uGale*.92)*sqrt(dim.y)+smoothstep(-.12,.28,behind)*(1.-smoothstep(.6,4.4,behind))*exp(-abs(face)*1.43)*
    (.025+.045*uGale)*dim.y*(1.+.5*cos(face*10.+uTime*2.8));
}
vec3 displaced(vec2 p){
  vec4 small=textureLod(uDisplacement,p/wavePeriod,0.);
  float load=scaleSwell(p);
  vec2 q=p+small.zw*load*1.1;
  return vec3(q.x,largeHeight(q)+small.x*load+wakeHeight(q),q.y);
}
