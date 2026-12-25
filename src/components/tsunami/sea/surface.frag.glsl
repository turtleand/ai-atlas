uniform sampler2D uSlopes;
uniform sampler2D uMirror;
uniform mat4 uMirrorProjection;
uniform float uSeaLoad;
uniform float uLine;
varying vec3 vPoint;
varying vec2 vBase;
varying vec3 vLongNormal;
varying float vCrest;

// Reflect the projected lettering along the displaced wave normal.
// Nothing is baked into the ship's environment or the mirror pass.
uniform sampler2D inkMap;
uniform mat4 printProjection;
uniform vec2 canvasPixels;
uniform float clockAge;
vec3 reflectedHeadline(vec3 ray,float rough){
  float t=clockAge;
  if(t<-.12 || t>3.1)return vec3(0.);
  vec4 clip=printProjection*vec4(ray,0.);
  if(clip.w<=0.)return vec3(0.);
  vec2 p=clip.xy/clip.w*vec2(.5,-.5)+.5;
  if(min(p.x,p.y)<-.02||max(p.x,p.y)>1.02)return vec3(0.);
  p.y+=.05*smoothstep(.02,.71,t)*min(1.,canvasPixels.x/canvasPixels.y);
  vec3 signColor=textureLod(inkMap,vec2(p.x,1.-p.y),4.1+rough).rgb;
  float shine=dot(signColor,vec3(.56,1.,.64));
  float dim=1.-smoothstep(2.21,3.1,t);
  float pulse=exp(-max(t,0.)*4.)*smoothstep(-.105,-.017,t);
  return vec3(.246,.623,1.04)*shine*(.18+1.21*pulse)*dim*smoothstep(-.12,-.03,t);
}

float lampTrace(vec2 p,vec2 point,float width,float reach,float grain){
  vec2 ray=normalize(cameraPosition.xz-point+.0001);
  vec2 diff=p-point;
  float along=dot(diff,ray),across=dot(diff,vec2(-ray.y,ray.x));
  float smear=(across+(grain-.5)*width*2.)/width/(1.+.35*abs(along));
  return exp(-smear*smear*1.45)*smoothstep(-.5,.15,along)*(1.-smoothstep(0.,reach,along));
}
vec3 reflectShip(vec3 p,vec3 reflected,vec3 view,vec2 small,bool sheltered){
  // A projected reflection of the real, articulated fleet. Perturb the
  // intersection at the virtual hull plane, never the source geometry.
  vec3 vp=vec3(p.x,uLine,p.z);
  vec4 h=uMirrorProjection*vec4(vp,1.);
  vec2 tex=h.xy/h.w*.5+.5;
  float scale=sheltered?.25:.48;
  float depth=length(p.xz);
  vec2 dist=vec2(dot(small,vec2(view.z,-view.x)), dot(small,view.xz));
  tex+=scale*vec2(.45,1.)*dist*clamp(depth*.43,.01,1.);
  float edge=min(min(tex.x,1.-tex.x),min(tex.y,1.-tex.y));
  vec4 proj=texture2D(uMirror,tex);
  float influence=smoothstep(0.,.025,edge)*(1.-smoothstep(5.5,17.,depth));
  vec3 dark=max(proj.rgb,vec3(0.));
  return reflected*(1.-proj.a*influence)+dark*influence;
}
void main(){
  vec3 delta=cameraPosition-vPoint;
  float distanceCam=length(delta);
  vec3 view=delta/distanceCam;
  vec2 p=vPoint.xz;
  float radius=length(p);
  vec2 onBoat=aboard(p);
  float wakeMask=1.-step(3.5,uTier);
  float around=keelLength(onBoat);
  float shadow=exp(-square(around)*.72)*wakeMask;
  float shelter=eyeShelter(radius);
  float weather=.33+.67*uGale;
  float area=length(dFdx(p))+length(dFdy(p));
  float fine=1.-smoothstep(.042,.28,area);
  float medium=1.-smoothstep(.24,1.45,area);
  vec2 axis=vec2(-.41,.91);
  vec2 wind=vec2(dot(p,vec2(axis.y,-axis.x)),dot(p,axis));
  vec2 flow=wind*.053-vec2(.006,.011)*uTime;
  vec3 billow=texture2D(uNoise,flow).rgb;
  vec2 warp=(billow.bg-.45)*.082;
  vec3 f1=texture2D(uNoise,wind*.16+warp-vec2(-.025,.049)*uTime).rgb;
  vec3 f2=texture2D(uNoise,wind*.43+warp*.42-vec2(.019,.045)*uTime).rgb;
  vec4 s=texture2D(uSlopes,vBase/wavePeriod);
  vec4 ripple=texture2D(uSlopes,(p+warp*.55)*.111+vec2(.006,-.032)*uTime);
  vec4 cap=texture2D(uSlopes,(p+warp*.083)*.421+vec2(.016,-.162)*uTime);
  float gust=mix(.72,1.2,billow.g);
  vec2 small=s.xy*.72*medium+gust*(ripple.xy*.32*fine+cap.xy*.16*fine);
  small*= (.57+.48*uGale)*(1.-.78*shelter);
  vec3 base=normalize(vLongNormal);
  vec3 normal=normalize(base-vec3(small.x,0.,small.y));
  if(!gl_FrontFacing) normal=-normal;
  vec3 ray=reflect(-view,normal);
  vec3 sky=radiance(normalize(vec3(ray.x,max(.008,ray.y),ray.z)),1.8+.8*(1.-fine));
  sky=mix(sky,horizonColor(ray)*.17,smoothstep(-.025,.29,-ray.y));
  sky+=reflectedHeadline(ray,1.-fine);
  sky=reflectShip(vPoint,sky,view,small,shelter>.3);
  float ndv=sat(dot(normal,view));
  float fresnel=.023+.977*pow(1.-ndv,5.);
  float beam=sat(dot(ray,uSource));
  float lobe=.5*pow(beam,43.)+2.6*pow(beam,428.)+9.*pow(beam,1540.);
  lobe*=.57;
  vec3 deep=vec3(.0012,.0052,.012);
  vec3 jade=vec3(.005,.039,.066);
  float slope=sat(.31-.61*dot(base.xz,uSource.xz)+vPoint.y*.068+.12*(f1.b-.5));
  float transmission=pow(sat(dot(view,-uSource)),2.);
  float thin=smoothstep(.1,1.65,vPoint.y+.24*s.z);
  float light=slope*slope+.24*slope+thin*(.13+transmission*.53);
  vec3 body=deep+jade*light;
  // Shadowed troughs and subsurface transmission on steep, backlit faces.
  body*=1.-.87*shadow;
  float glare=(.055+.72*fresnel)*(.38+.62*medium);
  vec3 color=mix(body,sky,fresnel*.91+.039);
  color+=uSourceColor*lobe*glare;
  color+=uFlash*vec3(.41,.56,.85)*(.015+pow(sat(dot(ray,uFlashDirection)),51.)*(.17+.51*fresnel));

  // Breaking occurs on compressed leading faces. Bubbles outlive the lip
  // and travel with the surface, leaving raked streaks to leeward.
  float compression=.59*s.z+.24*ripple.z+.13*s.w;
  float lace=f1.r*.58+f2.r*.36+f1.g*.31;
  float streak=f1.g*.71+billow.b*.46;
  float chop=compression*.73+vCrest*.46+streak*.39+lace*.27;
  float comb=smoothstep(.93-uGale*.21,1.27-uGale*.17,chop);
  float froth=smoothstep(.44,.95,lace)*(smoothstep(.61,.93,chop)*.83+thin*.19);
  float residue=smoothstep(.42,1.,f2.r*.42+f1.r*.42+billow.g*.29)*smoothstep(.24,.66,streak+.18*s.z);
  float foam=(comb*.92+froth*.51+residue*.32)*weather*1.04*(1.-shelter*.96)*(.45+.55*medium);
  float plume=smoothstep(.19,.74,billow.b*.48+f1.r*.65+f2.g*.29);
  float rolling=smoothstep(.64,2.94,vPoint.y)*(.32+.71*vCrest)*(.68+.32*s.z);
  float windrow=smoothstep(.36,.89,f1.r+.28*f1.g-.33*small.y);
  foam+=rolling*(.51*plume+.24*windrow)*uGale*(1.-shelter);
  float contact=0.;
  float shelterDark=1.;
  if(uTier<3.5 && radius<23.){
    vec2 dims=forebeam();
    vec2 q=onBoat/dims.yx;
    float run=1.-q.y;
    float width=(.81+.21*smoothstep(.21,.95,run))*sqrt(sat(1.-square(q.y+.093)))+.044;
    float irregular=.29*(f2.b-.5)+.38*(f1.b-.5);
    float edge=abs(q.x)-width+irregular;
    float band=exp(-abs(edge)*5.4)*(1.-smoothstep(.89,1.12,abs(q.y)));
    float vTrail=abs(q.x)-.57-run*.81+.47*exp(-run*run*7.)+irregular;
    float aft=smoothstep(-.09,.37,run)*(1.-smoothstep(1.2,4.96,run));
    float flowLine=abs(q.x)+irregular*.58;
    vec3 streams=texture2D(uNoise,vec2(q.x*.37+irregular*.19,q.y*.15+uTime*.22)).rgb;
    vec3 head=texture2D(uNoise,onBoat*vec2(.94,.63)+irregular*.163+vec2(.01,.26)*uTime).rgb;
    float granular=smoothstep(.07,.68,head.r*.65+head.g*.55+f2.r*.32-.105);
    float shade=exp(-abs(edge-.018)*7.)*(1.-smoothstep(.85,1.12,abs(q.y)));
    float lipShine=smoothstep(.05,.65,head.b*.32+.73*streams.r+f1.r*.34);
    shelterDark=1.-.57*shade-.18*shadow;
    if(uTier<1.5)shelterDark=mix(shelterDark,1.,.39);
    float wash=exp(-abs(vTrail)*2.15)*aft;
    float wake=pow(sat(cos(vTrail*13.-run*2.+f1.g*5.+uTime*1.42)),4.)*wash;
    float broken=1.-smoothstep(.32,1.05,flowLine/(1.+max(0.,run-2.)*.39));
    float prop=smoothstep(1.83,2.17,run)*(1.-smoothstep(2.18,5.3,run))*broken;
    float leeway=smoothstep(.22,1.06,run)*(1.-smoothstep(1.,3.98,run));
    float washLace=(streams.r*.59+streams.b*.32+f2.r*.65);
    float prow=exp(-square(run*6.)-square(q.x*1.52));
    if(uTier<1.5){
      band*=.78;
      for(int i=0;i<3;i++){
        vec2 center=i==0?vec2(1.45,-.464):i==1?vec2(-1.37,-1.775):vec2(1.41,1.47);
        float a=i==0?-.62:i==1?.59:-.95;
        vec2 f=mat2(cos(a),sin(a),-sin(a),cos(a))*(onBoat-center);
        float r=length(f/vec2(i==0?.24:.15,i==0?1.20:i==1?.68:.49));
        band+=.67*exp(-abs(r-1.+irregular)*3.6);
        color*=1.-.32*exp(-r*r);
      }
      wash=0.;wake=0.;prop=0.;prow=0.;
    }
    float sideSteam=exp(-abs(edge-.16)*4.)*leeway*washLace;
    contact=band*(.32+1.05*washLace)+(.56*wash+prop*.85+.72*wake)*washLace+prow*.73+sideSteam*.38;
    contact*=granular*(.69+lipShine*.5);
    if(uTier<1.5){
      // Disturbance under the open ribs and along the floating splinters.
      float eddy=smoothstep(.13,.67,streams.r+f1.g*.7-head.r*.29);
      float hull=length((onBoat-vec2(-.45,.16))/vec2(.78,1.86));
      contact=contact*.83+eddy*(.34+uGale*.54)*exp(-square((hull-.91)*4.25))
        *(.93*f2.r+f1.g*.73+head.g*.53);
    }
    foam+=contact*(.48+.55*weather);
    color*=1.-.28*shadow;
    float lantern=0.;
    if(uTier<1.5)lantern+=lampTrace(p,oceanSpace(vec2(.34,.66)),.14,2.12,f2.g)*.63;
    if(uTier>1.5&&uTier<2.5) lantern+=lampTrace(p,oceanSpace(vec2(-.28,-1.35)),.14,1.92,f2.g);
    if(uTier>2.5){
      lantern+=lampTrace(p,oceanSpace(vec2(-.89,2.1)),.22,3.35,f2.g);
      lantern+=lampTrace(p,oceanSpace(vec2(.89,2.1)),.22,3.35,f1.g);
      lantern+=lampTrace(p,oceanSpace(vec2(.0,-2.64)),.36,2.76,f1.g);
    }
    color+=vec3(1.,.36,.074)*lantern*smoothstep(.34,.78,f1.g+small.y*.68)*.63;
  }
  if(uTier>3.5&&radius<uCalmRadius*1.8){
    float end=step(4.5,uTier);
    vec3 core=mix(vec3(.017,.56,.49),vec3(.97,.43,.092),end);
    float d=radius/uCalmRadius;
    float angle=atan(p.y,p.x+.001);
    float radial=radius*4.6-uTime*1.28+small.x*4.6;
    float wave=pow(.5+.5*sin(radial),9.);
    float aligned=.33+.67*square(cos(angle*3.-uTime*.13));
    color+=core*(.049+wave*.039)*shelter*aligned;
    for(int j=0;j<3;j++){
      float theta=float(j)*2.094395+.415;
      float r=length(p-vec2(cos(theta),sin(theta))*1.155)+.012*small.y;
      color+=core*(1.-end)*(.38*exp(-r*5.)+.078*pow(.5+.5*sin(r*22.-uTime*2.),8.)*exp(-r*2.));
    }
    color+=core*.36*lampTrace(p,vec2(0.),.61,8.,f2.g)*shelter*(.4+.75*f1.g);
    for(int i=0;i<6;i++){
      float a=float(i)*pi/3.;
      vec2 site=vec2(cos(a),sin(a))*2.556;
      float radialD=length(p-site)+.023*small.y;
      color+=core*end*(.65*exp(-radialD*6.)+.095*pow(.5+.5*sin(radialD*22.-uTime*2.),8.)*exp(-radialD*1.92));
    }
    float seam=exp(-square((d-.92)*7.))*smoothstep(.27,.84,f1.r+thin*.41);
    foam+=seam*(.19+.16*uSeaLoad);
    color+=core*seam*.078;
  }
  float tip=sat(.46+dot(normal,uSource)*.4+.3*thin);
  vec3 white=vec3(.135,.208,.287);
  white*=.67+.58*tip;
  white+=uSourceColor*.15*tip*sat(.29+transmission);
  white+=vec3(.19,.27,.38)*uFlash;
  color=mix(color,white,sat(foam)*(.76+.22*sat(f2.g+.41)));
  color=(color+white*contact*.068)*shelterDark;
  float fog=1.-exp(-positive(distanceCam-6.)*(.005+.007*uGale));
  vec3 mist=horizonColor(-view);
  mist+=uFlash*vec3(.048,.077,.126);
  float curtain=smoothstep(70.,207.,distanceCam);
  vec3 air=radiance(normalize(vec3(-view.x,.003,-view.z)),3.);
  color=mix(color,mix(mist,air,curtain),fog);
  color=mix(color,air,smoothstep(155.,342.,distanceCam));
  if(!gl_FrontFacing) color*=vec3(.25,.49,.61);
  color=mix(color,vec3(.002,.022,.03),uUnder*(1.-exp(-.23*distanceCam)));
  gl_FragColor=vec4(color,1.);
}
