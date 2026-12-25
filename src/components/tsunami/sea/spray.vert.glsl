uniform sampler2D uSlopes;
attribute vec4 seed;
uniform float uPixelHeight;
uniform float uWind;
varying vec4 vTint;
varying vec3 vKind;
varying vec3 vStreak;
void main(){
  vec3 pos=vec3(0.);
  vec3 velocity=vec3(0.);
  float age=fract(seed.y+uTime*(.74+.54*seed.z));
  float opacity=0.;
  float size=0.;
  float mist=step(.78,seed.x);
  float height=0.;
  float emit=0.;
  float ice=.45;
  vec2 front=vec2(-.32,.948);
  if(position.y<.5){
    // Along each oblique crest, heavier droplets trace short parabolas while
    // the finest mist is entrained downwind. Wind comes from the starboard bow.
    float r=mix(4.,53.,pow(position.z,1.39));
    vec2 p=r*vec2(cos(position.x),sin(position.x));
    float drift=mix(1.16,4.1,mist);
    vec2 base=p+age*drift*front+vec2(-.67,.16)*age;
    pos=displaced(base);
    float crest=largeHeight(base);
    float peak=smoothstep(.96,2.69,crest);
    float edge=smoothstep(.6,1.38,crest+textureLod(uSlopes,base/wavePeriod,0.).b);
    float load=.11+.89*uGale;
    emit=(.24+.76*peak)*edge*load;
    float arc=4.*age*(1.-age);
    height=arc*(.081+.83*seed.w*seed.w)*(1.+mist*.8)*emit;
    size=mix(.014+.042*seed.z,.76+seed.z*1.82,mist);
    opacity=emit*arc*mix(.56,.19,mist);
    ice=.45+peak*.43;
  }else if(uTier>1.5&&uTier<3.5){
    vec2 dim=forebeam();
    float side=position.x;
    float run=.015+pow(position.z,1.65)*1.85;
    float v=1.-run;
    float width=(.812+.19*smoothstep(.22,.99,run))*sqrt(sat(1.-square(v+.10)))+.045;
    float bow=exp(-run*2.82);
    float freq=mix(2.12,.98,mist);
    float t=fract(seed.y+uTime*freq*(.74+.67*seed.z));
    age=t;
    float arc=4.*age*(1.-age);
    float sprayScale=dim.y*.38+.55;
    float pulse=smoothstep(-.84,.92,sin(uTime*2.46+sin(uTime*.68)+v*3.2+side)+.28*seed.w);
    float surge=1.-smoothstep(-.44,.8,waveHeight(vec2(0.))-
        waveHeight(oceanSpace(vec2(.0,.80*dim.x))));
    float power=(.18+.82*uGale)*(.31+.47*pulse+.62*surge)*(.33+1.37*bow);
    float dx=(width-.112+age*(.12+(.16+seed.w*.54)*power)+.081*seed.x)*dim.y;
    vec2 p=oceanSpace(vec2(side*dx,v*dim.x-age*(.31+seed.z*.51)*sprayScale));
    pos=displaced(p);
    height=pow(arc,.84)*(.017+seed.w*seed.w*.255*power)*sprayScale*(1.+.16*mist);
    // Exposure follows the lateral jet and the derivative of its
    // ballistic arc. Projected length varies with velocity and depth.
    vec2 jet=oceanSpace(vec2(side*(.12+(.16+seed.w*.54)*power)*dim.y,-(.31+seed.z*.51)*sprayScale));
    float rise=3.36*(1.-2.*t)*height/max(arc,.006);
    velocity=vec3(jet.x,rise,jet.y)*freq*(.74+.67*seed.z)*(1.-mist);
    size=mix(.004+.013*seed.z,.057+.167*seed.w,mist)*sprayScale;
    opacity=arc*mix(.69,.082,mist)*min(1.,power*1.35)*(.15+.85*uGale);
    ice=.61;
  }else if(uTier>3.5){
    // Spray stays at the instrument's own contact points.
    float n=uTier>4.5?6.:3.;
    float a=floor(position.z*n)*2.*pi/n;
    float radial=age*(.13+.31*seed.z);
    vec2 pole=uTier>4.5?vec2(cos(a),sin(a))*2.556:vec2(cos(a+.379),sin(a+.379))*1.124;
    vec2 p=pole+radial*vec2(cos(seed.w*2.*pi),sin(seed.w*2.*pi));
    pos=displaced(p);
    height=sin(age*pi)*(.015+.119*seed.z);
    size=mix(.011+.007*seed.x,.046+seed.z*.193,mist);
    opacity=sin(age*pi)*mix(.31,.029,mist);
    ice=.72;
  }
  pos.y+=height;
  vec4 eye=viewMatrix*vec4(pos,1.);
  float projected=uPixelHeight*.86/max(.5,-eye.z);
  size*=projected;
  opacity*=smoothstep(.2,1.,size)*smoothstep(.29,2.6,-eye.z)*(1.-smoothstep(28.,68.,-eye.z));
  vec3 seaIce=vec3(.16,.29,.43);
  vec3 light=seaIce*ice+uSourceColor*pow(sat(dot(normalize(pos-cameraPosition),uSource)),8.)*.49+uFlash*vec3(.25,.4,.62);
  if(uTier>3.5&&position.y>.5)light+=uTier>4.5?vec3(.67,.24,.035):vec3(.038,.55,.51);
  vTint=vec4(light,opacity*(1.-uUnder));
  vKind=vec3(mist,seed.y,age);
  vec3 motion=mat3(viewMatrix)*velocity;
  vec2 streak=(motion.xy+eye.xy*motion.z/max(.5,-eye.z))*projected*.009;
  streak.y=-streak.y;
  float travel=min(length(streak),size*2.45);
  vStreak=vec3(normalize(streak+vec2(.00001,0.)),1.+travel/max(size,1.));
  gl_PointSize=clamp(size+travel,1.,126.);
  gl_Position=projectionMatrix*eye;
  if(opacity<.001)gl_Position=vec4(2.,2.,2.,1.);
}
